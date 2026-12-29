import { beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import type { BlockStyleProps } from "../game/blockStyle.js";
import type { Game, GameOverlayView } from "../game/Game.js";
import { mountHolidayDressing } from "./index.js";
import { HolidayLayer, treeLightPositions } from "./layer.js";
import { type PlacedBlock, isFoliageColor, planHolidayDressing } from "./plan.js";
import { holidayPreviewOverride } from "./theme.js";

const TRUNK = 0xffa00a;
const LEAF = 0x478724;

function block(x: number, z: number, y: number, props: Partial<BlockStyleProps>): PlacedBlock {
  return {
    x,
    z,
    y,
    meta: { passable: false, half: false, quarter: false, hex: false, pyramid: false, sphere: false, ramp: false, rampDir: 0, colorRgb: LEAF, ...props } as BlockStyleProps,
  };
}

const pine = (x: number, z: number): PlacedBlock[] => [
  block(x, z, 0, { hex: true, hexRadiusScale: 0.25, colorRgb: TRUNK }),
  block(x, z, 1, { pyramid: true, pyramidBaseScale: 1.4 }),
  block(x, z, 2, { pyramid: true, pyramidBaseScale: 1.05, colorRgb: 0x4caf50 }),
];

const lit = (blocks: PlacedBlock[]): string[] =>
  planHolidayDressing(blocks).trees.filter((t) => t.lit).map((t) => `${t.x},${t.z}`).sort();

describe("planHolidayDressing", () => {
  it("lights a small group of pines whole, like the four around the fountain", () => {
    expect(lit([...pine(-1, 0), ...pine(1, 0), ...pine(0, -1), ...pine(0, 1)])).toHaveLength(4);
  });

  it("lights only one tree of a dense wood", () => {
    const wood: PlacedBlock[] = [];
    for (let x = 0; x < 8; x += 2) for (let z = 0; z < 8; z += 2) wood.push(...pine(x, z));
    expect(planHolidayDressing(wood).trees).toHaveLength(16);
    expect(lit(wood)).toHaveLength(1);
  });

  it("chooses the same trees in any block order and whatever is loaded far away", () => {
    const near = [...pine(3, 4), ...pine(9, 2), ...pine(5, 11)];
    expect(lit([...near].reverse())).toEqual(lit(near));
    expect(lit([...near, ...pine(300, 300)]).filter((k) => k !== "300,300")).toEqual(lit(near));
  });

  it("puts snow on top of a half block turned on its side", () => {
    const [tree] = planHolidayDressing([
      block(0, 0, 0, { hex: true, colorRgb: TRUNK }),
      block(0, 0, 1, {}),
      block(0, 0, 2, { half: true, cubeRotX: 1 } as Partial<BlockStyleProps>),
    ]).trees;
    // 0.82 tall and 0.41 deep instead of the other way round, turned about its center.
    expect(tree!.topY).toBeCloseTo(1.64 + 0.205 + 0.41);
    expect(tree!.faces[0]!.halfZ).toBeCloseTo(0.205);
    expect(tree!.faces).toHaveLength(2); // and on the shoulders below it
  });

  it("strings lights on long raised walls only", () => {
    const wall = (n: number, y: number): PlacedBlock[] =>
      Array.from({ length: n }, (_, x) => block(x, 0, y, { colorRgb: 0x9c27b0 }));
    expect(planHolidayDressing(wall(6, 2)).edges).toHaveLength(1);
    expect(planHolidayDressing(wall(3, 2)).edges).toHaveLength(0);
    expect(planHolidayDressing(wall(6, 0)).edges).toHaveLength(0);
  });

  it("knows leaves from neon blocks", () => {
    expect(isFoliageColor(LEAF)).toBe(true);
    expect(isFoliageColor(0x4caf50)).toBe(true);
    for (const c of [0x43ff0a, 0x0aff93, 0xffce0a, 0xf8fafc, 0x5b6b8c]) {
      expect(isFoliageColor(c)).toBe(false);
    }
  });
});

describe("HolidayLayer", () => {
  it("keeps tree lights on the tree's own tile", () => {
    const [tree] = planHolidayDressing(pine(5, 5)).trees;
    for (const p of treeLightPositions(tree!)) {
      expect(Math.abs(p.x - 5)).toBeLessThan(0.5);
      expect(Math.abs(p.z - 5)).toBeLessThan(0.5);
      expect(p.y).toBeLessThan(tree!.topY);
    }
  });

  it("removes everything it placed when the season ends, and is never pickable", () => {
    const layer = new HolidayLayer();
    const empty = layer.group.children.length;
    layer.setState({ theme: "christmas", fireworks: false });
    layer.setPlan(planHolidayDressing(pine(0, 0)));
    expect(layer.group.children.length).toBeGreaterThan(empty);
    const ray = new THREE.Raycaster(new THREE.Vector3(0, 10, 0), new THREE.Vector3(0, -1, 0));
    expect(ray.intersectObject(layer.group, true)).toHaveLength(0);
    layer.setState(null);
    expect(layer.group.children.length).toBe(empty);
  });
});

describe("mountHolidayDressing", () => {
  let hooks: Set<(dt: number, now: number) => boolean>;
  let scene: THREE.Scene;
  let view: () => GameOverlayView;
  let game: Game;

  beforeEach(() => {
    hooks = new Set();
    scene = new THREE.Scene();
    const blocks = new Map(pine(0, 0).map((b) => [`${b.x},${b.z},${b.y}`, b.meta]));
    const camera = new THREE.OrthographicCamera(-10, 10, 10, -10);
    view = () => ({
      roomId: "hub",
      scene,
      camera,
      lookAt: new THREE.Vector3(),
      bufferHeight: 900,
      settled: true,
      warp: null,
      built: true,
      blocksSig: "1",
      residentChunks: new Set(["0,0"]),
      blockKeysInChunk: (ck) => (ck === "0,0" ? new Set(blocks.keys()) : new Set()),
      block: (k) => blocks.get(k),
      requestFrame: () => {},
      requestAmbientFrame: () => {},
    });
    game = {
      overlayView: () => view(),
      addFrameHook: (fn: (dt: number, now: number) => boolean) => {
        hooks.add(fn);
        return () => hooks.delete(fn);
      },
    } as unknown as Game;
  });

  const frame = (now: number): void => hooks.forEach((h) => h(0.016, now));

  it("does nothing out of season or in rooms that never dress up", async () => {
    const h = mountHolidayDressing(game);
    h.show(null);
    h.show(undefined);
    await vi.dynamicImportSettled();
    expect(hooks.size).toBe(0);
    expect(scene.children).toHaveLength(0);
  });

  it("comes and goes with the server's word and leaves no trace", async () => {
    const h = mountHolidayDressing(game);
    h.show({ theme: "christmas", fireworks: false });
    await vi.waitFor(() => expect(hooks.size).toBe(1));
    frame(1000);
    expect(scene.children[0]!.visible).toBe(true);
    h.show(null);
    expect(hooks.size).toBe(0);
    expect(scene.children).toHaveLength(0);
  });

  it("asks for every frame only while fireworks fly", async () => {
    const asked = { full: 0, slow: 0 };
    const before = view;
    view = () => ({
      ...before(),
      requestFrame: () => void asked.full++,
      requestAmbientFrame: () => void asked.slow++,
    });
    const h = mountHolidayDressing(game);
    const run = (from: number): typeof asked => {
      Object.assign(asked, { full: 0, slow: 0 });
      for (let i = 0; i < 10; i++) frame(from + i * 16);
      return asked;
    };
    h.show({ theme: "new-year", fireworks: false });
    await vi.waitFor(() => expect(hooks.size).toBe(1));
    frame(1000);
    expect(run(2000)).toEqual({ full: 0, slow: 10 });
    h.show({ theme: "new-year", fireworks: true });
    // The first rocket goes up after half a second and is over after three.
    for (let i = 0; i < 60; i++) frame(3000 + i * 16);
    expect(run(4000)).toEqual({ full: 10, slow: 0 });
    h.destroy();
  });

  it("keeps the last room's decorations until the ring has taken them", async () => {
    const h = mountHolidayDressing(game);
    h.show({ theme: "christmas", fireworks: false });
    await vi.waitFor(() => expect(hooks.size).toBe(1));
    frame(1000);
    const old = scene.children[0]!;
    const placed = old.children.length;
    const before = view;
    const warp = {
      seq: 1,
      elapsedMs: -1,
      from: { x: 0, z: 0 },
      shift: { x: 7, y: 0, z: 0 },
      mix: 0,
      maxDist: 10,
      spreadMs: 900,
      leadMs: 170,
    };
    view = () => ({ ...before(), roomId: "chamber", settled: false, warp });
    h.show(null); // the next room is not dressed up
    frame(1016);
    expect(scene.children).toContain(old);
    expect(old.visible).toBe(true);
    expect(old.children).toHaveLength(placed);
    expect(new THREE.Vector3().setFromMatrixPosition(old.matrix).x).toBe(7);
    view = () => ({ ...before(), roomId: "chamber" });
    frame(3000);
    expect(scene.children).toHaveLength(0);
    expect(hooks.size).toBe(0);
  });

  it("switches itself off on an error instead of breaking the frame", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const h = mountHolidayDressing(game);
    h.show({ theme: "christmas", fireworks: false });
    await vi.waitFor(() => expect(hooks.size).toBe(1));
    const good = view;
    view = () => ({ ...good(), blockKeysInChunk: () => { throw new Error("boom"); } });
    expect(() => frame(1000)).not.toThrow();
    expect(hooks.size).toBe(0);
    expect(scene.children).toHaveLength(0);
    warn.mockRestore();
  });
});

describe("holidayPreviewOverride", () => {
  it("reads the address", () => {
    expect(holidayPreviewOverride("?holiday=christmas")).toEqual({ theme: "christmas", fireworks: false });
    expect(holidayPreviewOverride("?holiday=fireworks")?.fireworks).toBe(true);
    expect(holidayPreviewOverride("?holiday=off")).toBeNull();
    expect(holidayPreviewOverride("?room=hub")).toBeUndefined();
  });
});
