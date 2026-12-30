// @vitest-environment happy-dom
/** Into a game through its banner: the hexagon, the leap, and what the banner shows. */
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Game } from "../game/Game.js";
import { GameBanners, hopShare, slotX } from "./banner.js";
import { closerBox } from "./closeUp.js";
import { placeFaces } from "./gameWorld.js";
import { coverRadius, FLY_MS, GONE_MS, GROW_MS, hexPath, POP_MS } from "./hexWindow.js";
import { arc, createLeaps, LEAP_MS } from "./leap.js";
import type { BannerGame } from "./hallBanners.js";
import { FALL_MS } from "./passage.js";
import { HallDoor, type Way } from "./hallDoor.js";
import { isGamesMsg, type PlaceBoard, type PlaceGuest } from "./types.js";

const inside = (path: string, x: number, y: number): boolean => {
  // Each corner as two lines, through the middle of its curve.
  const p = [...path.matchAll(/[ML]([\d.-]+) ([\d.-]+)Q([\d.-]+) ([\d.-]+) ([\d.-]+) ([\d.-]+)/g)].flatMap((m) => {
    const [ax, ay, cx, cy, bx, by] = m.slice(1).map(Number) as [number, number, number, number, number, number];
    return [[ax, ay], [(ax + 2 * cx + bx) / 4, (ay + 2 * cy + by) / 4], [bx, by]] as const;
  });
  return p.every(([ax, ay], i) => {
    const [bx, by] = p[(i + 1) % p.length]!;
    return (bx - ax) * (y - ay) - (by - ay) * (x - ax) >= 0;
  });
};

describe("the hexagon", () => {
  it("covers every window from every point, and not much more than that", () => {
    for (const [w, h] of [[390, 844], [844, 390], [360, 600], [1280, 720], [820, 1180]] as const)
      for (const at of [{ x: 0, y: 0 }, { x: w / 2, y: h / 2 }, { x: w, y: h * 0.3 }]) {
        const r = coverRadius(at, w, h);
        const path = hexPath(at, r);
        for (const [x, y] of [[0, 0], [w, 0], [0, h], [w, h]] as const) expect(inside(path, x, y), `${w}x${h} from ${at.x},${at.y}: ${x},${y}`).toBe(true);
        expect(r).toBeLessThan(2.2 * Math.max(w, h));
      }
  });

  it("has six round corners around its middle", () => {
    const path = hexPath({ x: 50, y: 60 }, 40);
    expect(path.match(/Q/g)).toHaveLength(6);
    expect([inside(path, 50, 60), inside(path, 85, 60), inside(path, 92, 60), inside(path, 50, 98)]).toEqual([true, true, false, false]);
  });
});

it("goes closer to a point, which stays where it is", () => {
  const box = closerBox({ left: -10, right: 10, top: 6, bottom: -6 }, 4, 3, 2);
  expect(box).toEqual({ left: -3, right: 7, top: 4.5, bottom: -1.5 });
  const share = (b: typeof box, x: number) => (x - b.left) / (b.right - b.left);
  expect(share(box, 4)).toBeCloseTo(0.7);
  expect(share({ left: -10, right: 10, top: 6, bottom: -6 }, 4)).toBeCloseTo(0.7);
});

it("shows low jumps too, and the people from the middle to both sides", () => {
  expect([hopShare(0), hopShare(0.25), hopShare(1), hopShare(9), hopShare(-1)]).toEqual([0, 0.5, 1, 1, 0]);
  const at = [0, 1, 2, 3, 4, 5, 6, 7].map(slotX);
  expect(new Set(at).size).toBe(8);
  expect(Math.max(...at.map(Math.abs))).toBeLessThan(1.83 - 0.05);
});

it("shows you first, then whoever got furthest", () => {
  const people = [3, 90, 40, 7, 60, 1].map((points, i) => ({ ref: `p${i}`, address: `W${i}`, name: `N${i}`, here: true, points })) as unknown as PlaceGuest[];
  const f = placeFaces(people, "p5");
  expect([f.shown.map((p) => p.ref), f.more]).toEqual([["p5", "p1", "p4", "p2"], 2]);
});

it("takes every message about games", () => {
  expect(["addonState", "addonLeap", "addonWhatever"].every((type) => isGamesMsg({ type }))).toBe(true);
  expect(["welcome", "billboards"].some((type) => isGamesMsg({ type }))).toBe(false);
});

it("writes a row for each mark, below the name of the game", () => {
  let texts: [string, number][] = [];
  const g = new Proxy({} as Record<string, unknown>, {
    get: (o, k: string) => (k === "fillText" ? (text: string, _x: number, y: number) => texts.push([text, y]) : k === "measureText" ? () => ({ width: 100 }) : (o[k] ?? (() => {}))),
    set: (o, k: string, v) => ((o[k] = v), true),
  });
  const canvas = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(g as never);
  const game = { addFrameHook: () => () => {}, requestRenderFor: () => {} } as unknown as Game;
  let addon: BannerGame | undefined = { id: "g", icon: "🤸", tenths: true, sheet: "" };
  const playable = vi.fn(() => true);
  const banners = new GameBanners({ game, entry: () => addon, playable, title: () => "Jump", picture: () => new Promise(() => {}) });
  const root = new THREE.Group();
  root.userData.billboardMesh = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial());
  const off = banners.mount("one", "g", root);
  /** What is written when there are these marks, and how far down. Nothing: it is as it was. */
  const rows = (...points: number[]) => {
    texts = [];
    banners.sync([{ addonId: "g", people: [], best: points.map((p, i) => ({ address: `WALLET-${i}`, name: `N${i}`, points: p, ever: true })) } satisfies PlaceBoard]);
    return texts;
  };
  const only = (list: [string, number][]) => list.map(([text]) => text);
  expect(only(rows(342))).toEqual(["Jump", "🤸", "34.2"]);
  const two = rows(342, 124_000);
  expect(only(two)).toEqual(["Jump", "🤸", "34.2", "12.4 km"]);
  expect(two[3]![1] - two[2]![1]).toBeGreaterThan(88);
  expect(two[3]![1]).toBeLessThan(576 / 2);
  expect(rows(342, 124_000)).toEqual([]);
  expect(only(rows(342, 125_000))).toEqual(["Jump", "🤸", "34.2", "12.5 km"]);
  expect(only(rows())).toEqual(["Jump", "🤸"]);
  expect([banners.at({ x: 0, y: -1.5, z: 1 })?.id, banners.gameOf("one")]).toEqual(["one", "g"]);
  playable.mockReturnValue(false);
  expect(banners.at({ x: 0, y: -1.5, z: 1 }), "to look at, not to go in").toBeNull();
  const text = (): THREE.Texture => (root.userData.billboardMat as THREE.ShaderMaterial).uniforms.uText!.value;
  expect(text()).toBe(root.userData.billboardPreview);
  addon = undefined;
  banners.sync();
  expect(text(), "closed: without its name").not.toBe(root.userData.billboardPreview);
  off();
  banners.dispose();
  canvas.mockRestore();
});

it("between two banners: the one in front of them, or the one they tap", () => {
  const canvas = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(new Proxy({}, { get: (_, k) => (k === "measureText" ? () => ({ width: 100 }) : () => {}), set: () => true }) as never);
  const game = { addFrameHook: () => () => {}, requestRenderFor: () => {} } as unknown as Game;
  const banners = new GameBanners({ game, entry: (id) => ({ id, icon: "🤸", tenths: true, sheet: "" }), playable: () => true, title: (id) => id, picture: () => new Promise(() => {}) });
  for (const [id, z] of [["far", 0], ["near", 3]] as const) {
    const root = new THREE.Group();
    root.position.z = z;
    root.userData.billboardMesh = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial());
    root.add(root.userData.billboardMesh);
    root.updateMatrixWorld(true);
    banners.mount(id, "g", root);
  }
  const at = (z: number, only?: string) => banners.at({ x: 0, y: -1.5, z }, only)?.id;
  expect([at(0.5), at(1.5), at(2.5), at(4.5)]).toEqual(["far", "far", "near", "near"]);
  expect([at(1.5, "near"), at(1.5, "far"), at(4.5, "far")], "within reach of one that is not the closest").toEqual(["near", "far", undefined]);
  banners.dispose();
  canvas.mockRestore();
});

describe("the way into a game that is played in a room, and out of it", () => {
  let said: string[] = [];
  let door: HallDoor;
  let spot: { x: number; y: number; size: number } | null | undefined;
  const pass = (ms: number): void => void vi.advanceTimersByTime(ms);
  const from = { x: 100, y: 100 };
  const comeIn = (): Way => ({ in: { from: () => from, inMs: 500, seen: null }, title: "Color Call", face: new Promise(() => {}) });
  const make = (way: Way): HallDoor => {
    const say = (what: string) => (): void => void said.push(what);
    return (door = new HallDoor(document.body, { home: () => from, arrived: say("arrived"), spot: () => spot, down: say("down"), shown: say("shown"), landed: say("landed"), done: say("done") }, way));
  };
  const FULL = 500 + POP_MS + GROW_MS + 34;
  beforeEach(() => {
    said = [];
    spot = { x: 300, y: 200, size: 40 };
    vi.useFakeTimers();
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  });
  afterEach(() => {
    door?.destroy();
    vi.restoreAllMocks();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("in: the room changes only once nothing of it can be seen, and shows its name until then", () => {
    make(comeIn());
    expect([door.comesIn, door.msUntilClosed()]).toEqual([true, FULL]);
    expect(door.root.textContent).toContain("Color Call");
    pass(FULL);
    expect([door.msUntilClosed(), door.root.dataset.curtain]).toEqual([0, "shut"]);
    door.roomShown(true);
    expect(said).toEqual(["arrived"]);
    pass(40);
    expect([said, door.comesIn, door.root.dataset.curtain]).toEqual([["arrived"], false, "lands"]);
    pass(FALL_MS + 130);
    door.roomShown(true);
    expect(said, "they stand where the game has them").toEqual(["arrived", "down", "done"]);
  });

  it("in: waits for the picture of the game, but not for good", () => {
    spot = undefined;
    make(comeIn());
    pass(FULL);
    door.roomShown(true);
    pass(1000);
    expect([said, door.root.dataset.curtain]).toEqual([["arrived"], "shut"]);
    pass(1750 + FALL_MS);
    expect(said).toEqual(["arrived", "down", "done"]);
  });

  it("goes back to the banner when they do not get in, or when no room comes", () => {
    make(comeIn());
    pass(100);
    door.reveal();
    expect(said, "nothing covers the room yet").toEqual(["landed", "done"]);
    door.destroy();
    said = [];
    make(comeIn());
    pass(700);
    door.reveal();
    expect(said).toEqual(["shown"]);
    pass(FLY_MS + GONE_MS);
    expect(said).toEqual(["shown", "landed", "done"]);
    door.destroy();
    said = [];
    make(comeIn());
    pass(20_000);
    expect(said).toEqual(["shown", "landed", "done"]);
  });

  it("out: what was there flies back to the banner once the other room is there", () => {
    const still = document.createElement("div");
    make({ still });
    expect([door.comesIn, door.root.contains(still)]).toEqual([false, true]);
    pass(60);
    expect(door.msUntilClosed()).toBe(0);
    door.roomShown(false);
    pass(FLY_MS);
    expect(said).toEqual(["shown", "landed"]);
    door.destroy();
    pass(5000);
    expect([said, document.querySelector(".game-world--door")]).toEqual([["shown", "landed"], null]);
  });
});

describe("the leap", () => {
  const A = "WALLET-A";
  let now = 0;
  let group: THREE.Group | null;
  let body: THREE.Sprite;
  let tag: THREE.Sprite;
  let hooks: (() => boolean)[] = [];
  const to = (): THREE.Vector3 => new THREE.Vector3(2, 1.5, -1);
  const pass = (ms: number): void => {
    for (const end = now + ms; now < end; ) {
      now = Math.min(end, now + 16);
      for (const h of [...hooks]) h();
    }
  };
  const world = (): THREE.Vector3 => body.position.clone().add(group!.position);
  const game = {
    getAvatarIdenticonSprite: () => (group ? body : null),
    getAvatarWorldPosition: () => (group ? { x: group.position.x, y: group.position.y, z: group.position.z } : null),
    avatarIdenticonDiameter: () => 0.8,
    requestRenderFor: () => {},
    addFrameHook: (h: () => boolean) => (hooks.push(h), () => void (hooks = hooks.filter((x) => x !== h))),
  } as unknown as Game;
  const arrive = (x: number, z: number): void => {
    group = new THREE.Group();
    group.position.set(x, 0, z);
    body = new THREE.Sprite(new THREE.SpriteMaterial());
    body.position.y = 0.4;
    body.scale.set(0.8, 0.8, 1);
    tag = new THREE.Sprite(new THREE.SpriteMaterial());
    group.add(body, tag);
  };
  beforeEach(() => {
    now = 0;
    hooks = [];
    vi.spyOn(performance, "now").mockImplementation(() => now);
    arrive(2, 1);
  });
  afterEach(() => vi.restoreAllMocks());

  it("flies in an arc from one point to the other", () => {
    const [from, end] = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(4, 2, 0)];
    expect(arc(from, end, 0, 1).toArray()).toEqual([0, 0, 0]);
    expect(arc(from, end, 1, 1).toArray()).toEqual([4, 2, 0]);
    expect(arc(from, end, 0.5, 1).toArray()).toEqual([2, 2, 0]);
  });

  it("in: bends the knees at once, flies without the name, and is gone in the picture", () => {
    const landed = vi.fn();
    const done = vi.fn();
    const leaps = createLeaps(game, landed);
    leaps.into(A, to, done);
    pass(80);
    expect(body.scale.y).toBeLessThan(0.75);
    expect(tag.layers.mask).toBe(1);
    pass(300);
    expect([tag.layers.mask, group!.visible, done.mock.calls.length]).toEqual([0, true, 0]);
    expect(world().y).toBeGreaterThan(1);
    pass(LEAP_MS - 380 + 20);
    expect([group!.visible, done.mock.calls.length, leaps.busy(A)]).toEqual([false, 1, true]);
  });

  it("out: only once they are in the room again, and whole when they stand", () => {
    const landed = vi.fn();
    const splash = vi.fn();
    const leaps = createLeaps(game, landed);
    group = null;
    leaps.out(A, to, splash);
    pass(400);
    expect(splash).not.toHaveBeenCalled();
    arrive(3, 1);
    pass(32);
    expect(splash).toHaveBeenCalledOnce();
    expect(world().distanceTo(to())).toBeLessThan(0.4);
    expect(tag.layers.mask).toBe(0);
    pass(560);
    expect(landed).toHaveBeenCalledWith(A);
    pass(300);
    expect([group!.visible, tag.layers.mask, body.position.toArray(), body.scale.toArray(), body.material.rotation, leaps.busy(A), hooks.length]).toEqual([true, 1, [0, 0.4, 0], [0.8, 0.8, 1], 0, false, 0]);
  });

  it("refused in the air: turns around there, without rings", () => {
    const [splash, begun] = [vi.fn(), vi.fn()];
    const leaps = createLeaps(game, () => {});
    leaps.into(A, to, splash);
    pass(300);
    const at = world();
    leaps.out(A, to, begun);
    pass(16);
    expect(world().distanceTo(at)).toBeLessThan(0.5);
    pass(1000);
    expect([splash.mock.calls.length, begun.mock.calls.length, group!.visible, tag.layers.mask, leaps.busy(A)]).toEqual([0, 0, true, 1, false]);
  });

  it("refused once they are in the picture: comes out with the name", () => {
    const leaps = createLeaps(game, () => {});
    leaps.into(A, to, () => {});
    pass(700);
    leaps.hide(A, to, true);
    pass(500);
    expect(group!.visible).toBe(false);
    leaps.out(A, to, () => {});
    pass(1200);
    expect([group!.visible, tag.layers.mask, leaps.busy(A)]).toEqual([true, 1, false]);
  });

  it("comes out again when the room never let them go, and never without the banner", () => {
    const leaps = createLeaps(game, () => {});
    leaps.into(A, to, () => {});
    pass(1000);
    expect(group!.visible).toBe(false);
    pass(5000);
    expect([group!.visible, leaps.busy(A)]).toEqual([true, false]);
    let there: THREE.Vector3 | null = to();
    leaps.into(A, () => there, () => {});
    pass(300);
    there = null;
    pass(32);
    expect([group!.visible, tag.layers.mask, leaps.busy(A)]).toEqual([true, 1, false]);
  });
});
