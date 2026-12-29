import { beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { glyphBoxes, hasGlyph, layoutVoxelText } from "./font.js";
import { VoxelTextLayer } from "./layer.js";
import {
  GLYPH_H,
  GLYPH_W,
  sanitizeVoxelTextContent,
  voxelTextTiles,
  type VoxelTextSpec,
} from "./spec.js";
import { createVoxelTextPanel, type VoxelTextPanelHandlers } from "./panel.js";
import { VoxelTextStore, fieldsOf } from "./store.js";
import type { VoxelTextCommand } from "../net/ws.js";

function spec(over: Partial<VoxelTextSpec> = {}): VoxelTextSpec {
  return {
    id: "a",
    roomId: "hub",
    text: "HI",
    x: 0,
    y: 1,
    z: 0,
    yawDeg: 0,
    unit: 0.1,
    letterSpacing: 1,
    color: 0xffffff,
    color2: 0xffffff,
    fill: "solid",
    emissive: 0xffffff,
    emissiveIntensity: 0.1,
    motion: "none",
    motionAmp: 0.2,
    motionSpeed: 1,
    facing: "fixed",
    ownerAddress: "ME",
    ownerName: "Me",
    createdAt: 0,
    updatedAt: 0,
    ...over,
  };
}

describe("voxel font", () => {
  it("draws every character the server accepts", () => {
    const chars = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 !?.,'\"-+:;/&#@()*<>=%$_~♥★←→↑↓"];
    expect(chars.filter((c) => !hasGlyph(c))).toEqual([]);
    expect(sanitizeVoxelTextContent(chars.join("").slice(0, 24))).toHaveLength(24);
  });

  it("covers each glyph with boxes that never overlap or leave the cell", () => {
    for (const ch of "ABEKMQRSW8#@&★♥") {
      const seen = new Set<string>();
      for (const [c, r, w, h] of glyphBoxes(ch)) {
        expect(c + w).toBeLessThanOrEqual(GLYPH_W);
        expect(r + h).toBeLessThanOrEqual(GLYPH_H);
        for (let x = c; x < c + w; x++) {
          for (let y = r; y < r + h; y++) {
            expect(seen.has(`${x},${y}`)).toBe(false);
            seen.add(`${x},${y}`);
          }
        }
      }
    }
    // "E": three bars and a stem.
    expect(glyphBoxes("E").reduce((n, b) => n + b[2] * b[3], 0)).toBe(18);
  });

  it("centers lines and puts the last one at the bottom", () => {
    const boxes: number[][] = [];
    layoutVoxelText("I\nAAA", 1, (x, y, w, h, letter) => boxes.push([x, y, w, h, letter]));
    const first = boxes.filter((b) => b[4] === 0);
    const second = boxes.filter((b) => b[4]! > 0);
    expect(Math.min(...first.map((b) => b[1]!))).toBe(GLYPH_H + 2);
    expect(Math.min(...second.map((b) => b[1]!))).toBe(0);
    expect(Math.min(...second.map((b) => b[0]!))).toBe(-17 / 2);
  });
});

describe("VoxelTextLayer", () => {
  const camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 100);
  camera.position.set(20, 20, 20);
  camera.lookAt(0, 0, 0);

  const boxCount = (l: VoxelTextLayer): number =>
    (l.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount;

  it("keeps a whole room in one mesh and grows as needed", () => {
    const layer = new VoxelTextLayer();
    layer.setAll(Array.from({ length: 200 }, (_, i) => spec({ id: `t${i}`, text: "HELLO WORLD", x: i })));
    layer.update(0.016, camera, false);
    const perText = [..."HELLO WORLD"].reduce((n, c) => n + glyphBoxes(c).length, 0);
    expect(boxCount(layer)).toBe(200 * perText);
    expect(layer.mesh.children).toHaveLength(0);
    layer.setAll([]);
    layer.update(0.016, camera, false);
    expect(boxCount(layer)).toBe(0);
    expect(layer.mesh.visible).toBe(false);
  });

  it("moves and recolors without laying the letters out again", () => {
    const layer = new VoxelTextLayer();
    layer.set(spec());
    layer.update(0.016, camera, false);
    const version = () => layer.mesh.geometry.getAttribute("aVtBox") as THREE.InstancedBufferAttribute;
    const before = version().version;
    layer.set(spec({ x: 3, color: 0xff0000, motion: "wave" }));
    layer.update(0.016, camera, false);
    expect(version().version).toBe(before);
    layer.set(spec({ text: "HO" }));
    layer.update(0.016, camera, false);
    expect(version().version).toBeGreaterThan(before);
  });

  it("asks for frames only while something moving is on screen", () => {
    const layer = new VoxelTextLayer();
    layer.set(spec());
    expect(layer.update(0.016, camera, false)).toBe(false);
    layer.set(spec({ motion: "float" }));
    expect(layer.update(0.016, camera, false)).toBe(true);
    expect(layer.update(0.016, camera, true)).toBe(false);
    layer.set(spec({ motion: "float", x: 500 }));
    expect(layer.update(0.016, camera, false)).toBe(false);
  });

  it("picks the nearest text, turned or flat", () => {
    const layer = new VoxelTextLayer();
    layer.set(spec({ id: "far", z: -2 }));
    layer.set(spec({ id: "near", z: 0 }));
    const ray = new THREE.Ray(new THREE.Vector3(0, 1.3, 10), new THREE.Vector3(0, 0, -1));
    expect(layer.pick(ray)?.id).toBe("near");
    expect(layer.pick(ray, (s) => s.id !== "near")?.id).toBe("far");
    layer.setAll([spec({ yawDeg: 90 })]);
    const beside = new THREE.Ray(new THREE.Vector3(0.4, 1.3, 10), new THREE.Vector3(0, 0, -1));
    expect(layer.pick(beside)).toBeNull();
    layer.setAll([spec({ facing: "flat", y: 0.05 })]);
    const down = new THREE.Ray(new THREE.Vector3(0.4, 5, 0.3), new THREE.Vector3(0, -1, 0));
    expect(layer.pick(down)?.id).toBe("a");
  });
});

describe("voxelTextTiles", () => {
  it("follows the length of the text, and its depth when flat", () => {
    const wide = spec({ text: "AAAAAAAAAA", unit: 0.1 });
    expect(voxelTextTiles(wide).map((t) => t.x).sort((a, b) => a - b)).toEqual([-3, -2, -1, 0, 1, 2, 3]);
    expect(new Set(voxelTextTiles(wide).map((t) => t.z)).size).toBe(1);
    const flat = spec({ text: "A\nA\nA", unit: 0.2, facing: "flat" });
    expect(new Set(voxelTextTiles(flat).map((t) => t.z)).size).toBeGreaterThan(3);
  });
});

describe("VoxelTextStore", () => {
  let sent: VoxelTextCommand[];
  let online: boolean;
  let errors: string[];
  let given: string[];
  let renamed: [string, string][];
  let store: VoxelTextStore;
  const me = { roomId: "hub", address: "ME", name: "Me" };

  beforeEach(() => {
    vi.useFakeTimers();
    sent = [];
    online = true;
    errors = [];
    given = [];
    renamed = [];
    store = new VoxelTextStore(
      new VoxelTextLayer(),
      (c) => {
        if (online) sent.push(c);
        return online;
      },
      {
        onChange: () => {},
        onError: (code, _id, restored) => {
          errors.push(code);
          if (restored) given.push(restored.text);
        },
        onRenamed: (a, b) => renamed.push([a, b]),
        onRemoved: () => {},
      }
    );
    store.reset([spec()]);
    return () => vi.useRealTimers();
  });

  it("shows edits at once and sends them in batches", () => {
    store.edit("a", { x: 1 });
    store.edit("a", { x: 2 });
    store.edit("a", { z: 5 });
    expect(store.get("a")).toMatchObject({ x: 2, z: 5 });
    expect(sent).toHaveLength(0);
    vi.advanceTimersByTime(200);
    expect(sent).toEqual([{ type: "updateVoxelText", ref: 1, id: "a", fields: { x: 2, z: 5 } }]);
  });

  it("keeps unsent changes on top of other players' updates", () => {
    store.edit("a", { x: 2 });
    store.applyDelta([spec({ x: 9, color: 0x123456 })], []);
    expect(store.get("a")).toMatchObject({ x: 2, color: 0x123456 });
  });

  it("falls back to the server's version when an edit is refused", () => {
    store.edit("a", { text: "NOPE" });
    store.flush("a");
    store.applyResult(1, { code: "profanity" });
    expect(store.get("a")?.text).toBe("HI");
    expect(errors).toEqual(["profanity"]);
  });

  it("carries edits made while a new text is still being placed", () => {
    const id = store.place(spec({ text: "NEW" }), me)!;
    store.edit(id, { x: 7 });
    store.applyResult(1, { spec: spec({ id: "real", text: "NEW" }) });
    expect(renamed).toEqual([[id, "real"]]);
    expect(store.get("real")?.x).toBe(7);
    expect(sent.at(-1)).toMatchObject({ type: "updateVoxelText", id: "real", fields: { x: 7 } });
  });

  it("removes a new text that is deleted before the server answers", () => {
    const id = store.place(spec({ text: "NEW" }), me)!;
    store.remove(id);
    expect(sent).toHaveLength(1);
    store.applyResult(1, { spec: spec({ id: "real", text: "NEW" }) });
    expect(sent.at(-1)).toMatchObject({ type: "removeVoxelText", id: "real" });
    store.applyDelta([spec({ id: "real", text: "NEW" })], []);
    expect(store.get("real")).toBeNull();
  });

  it("undoes moves, deletions and placements", () => {
    store.edit("a", { x: 4 });
    vi.advanceTimersByTime(2000);
    store.edit("a", { x: 8 });
    store.undo(me);
    expect(store.get("a")?.x).toBe(4);
    store.undo(me);
    expect(store.get("a")?.x).toBe(0);
    store.remove("a");
    expect(store.list()).toHaveLength(0);
    store.undo(me);
    expect(store.list().map((s) => s.text)).toEqual(["HI"]);
    expect(store.canUndo).toBe(false);
  });

  it("changes nothing for others while offline, and says so", () => {
    online = false;
    store.edit("a", { x: 3 });
    store.flush("a");
    expect(store.get("a")?.x).toBe(0);
    expect(store.place(spec(), me)).toBeNull();
    expect(errors).toEqual(["offline", "offline"]);
  });

  it("gives the words of a text back that never reached the server", () => {
    store.place(spec({ text: "LOST", x: 4 }), me);
    store.place(spec({ text: "THERE", x: 9 }), me);
    // The second one did arrive; only its answer got lost.
    store.comeBack([spec(), spec({ id: "real", text: "THERE", x: 9 })]);
    expect(given).toEqual(["LOST"]);
    expect(store.list().map((s) => s.text)).toEqual(["HI", "THERE"]);
  });

  it("sends a change again that got no answer before the connection was lost", () => {
    store.edit("a", { text: "NEW" });
    store.flush("a");
    store.edit("a", { x: 3 });
    store.comeBack([spec()]);
    expect(store.get("a")).toMatchObject({ text: "NEW", x: 3 });
    vi.advanceTimersByTime(600);
    expect(sent.at(-1)).toMatchObject({ id: "a", fields: { text: "NEW", x: 3 } });
    expect(sent).toHaveLength(2);
  });

  it("does not bring back a text that is gone when the player returns", () => {
    store.edit("a", { x: 3 });
    store.comeBack([]);
    vi.advanceTimersByTime(600);
    expect(store.list()).toHaveLength(0);
    expect(sent).toHaveLength(0);
  });
});

describe("axis sliders", () => {
  const plain = { sign: 1, angle: 0 } as const;
  const setup = (compact: boolean) => {
    const host = document.createElement("div");
    document.body.replaceChildren(host);
    const match = vi.spyOn(window, "matchMedia").mockImplementation(
      (q: string) =>
        ({
          matches: compact && q.includes("max-width"),
          addEventListener: () => {},
          removeEventListener: () => {},
        }) as unknown as MediaQueryList
    );
    const steps: [string, number][] = [];
    const handlers = new Proxy({} as VoxelTextPanelHandlers, {
      get: (_t, key) => (key === "onStep" ? (a: string, d: number) => steps.push([a, d]) : () => {}),
    });
    const panel = createVoxelTextPanel(host, handlers);
    match.mockRestore();
    const show = (selectedId: string | null): void =>
      panel.render({
        visible: true,
        selectedId,
        fields: { ...fieldsOf(spec()), text: "HI" },
        height: 1,
        isAdmin: false,
        snap: false,
        canUndo: false,
        rows: [],
        mineCount: 0,
        mineCap: null,
        dragging: false,
        axes: { x: plain, y: { sign: 1, angle: -90 }, z: { sign: -1, angle: -30 } },
      });
    return { host, show, steps, moving: () => host.classList.contains("hud--voxel-text-alone") };
  };

  it("step the way they point on screen, not the way the axis counts", () => {
    const { host, show, steps } = setup(false);
    show("a");
    for (const axis of ["x", "z"]) {
      const track = host.querySelector(`.vtext__axis--${axis} .vtext__axis-track`)!;
      track.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    }
    expect(steps).toEqual([["x", 1], ["z", -1]]);
  });

  it("replace the panel on phones only while a text is selected", () => {
    const phone = setup(true);
    phone.show(null);
    expect(phone.moving()).toBe(false);
    phone.show("a");
    expect(phone.moving()).toBe(true);
    phone.show(null);
    expect(phone.moving()).toBe(false);
    const desktop = setup(false);
    desktop.show("a");
    expect(desktop.moving()).toBe(false);
  });
});
