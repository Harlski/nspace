import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import type { HallRun } from "../hallTypes.js";
import { Track, WAYS, packHops, type Dir, type Tile } from "./shared/hops.js";
import { STEP_MS, type Wave } from "./shared/tide.js";
import overboard from "./overboard.js";
import { Steer } from "./steer.js";
import { nextTo, type WorldKit } from "./world.js";

vi.mock("@nspace/i18n", () => ({ t: (k: string) => k }));

const BEACH = { w: 7, d: 11 };
const FROM: Tile = { x: 3, z: 8 };
type Swipe = { at: number; dir: Dir; /** The finger stays down for so long. */ stays?: number };

/** Swipes on a phone. The server hears of every hop `slow` ms later, and what it says takes as long. */
function play(swipes: Swipe[], rafts: number[], slow = 60, ms = 3200): Tile {
  let now = 0;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  const canvas = document.createElement("canvas");
  const stage = {
    canvas, scene: new THREE.Scene(), w: 390, h: 760, still: true, tilt: { yaw: 0, pitch: 0 }, target: { x: 0, y: 0, z: 0, dist: 20 }, side: new THREE.Vector3(1, 0, 0), insets: {},
    sky: { frame: () => {}, turn: () => {} }, aim: () => {}, fit: () => ({}), follow: () => {}, identicon: () => null,
  } as never;
  const steer = new Steer(stage, { tap: () => {}, touched: () => {} });
  const server = new Track(FROM);
  const post: Array<{ at: number; does: () => void }> = [];
  let heard = 0;
  let at = FROM;
  const act = (m: object): void => {
    const { d, at: starts, n } = m as { d: Dir; at: number; n: number };
    const to = (at = nextTo(at, d));
    post.push({ at: now + slow, does: () => { server.add(to, starts, STEP_MS); heard = n; } });
  };
  const game = overboard.make({ game: "overboard", stage, ear: new Proxy({}, { get: () => () => false }), steer, act, watched: false, recorded: false, ends: () => 0 } as unknown as WorldKit);
  const waves: Wave[] = [{ n: 0, from: 100, at: 60_000, places: rafts }];
  const news = (): void => {
    const view = { t: now, heard, who: [{ a: "ME", h: packHops(server, now - 1200), out: null, down: 0 }], beach: BEACH, waves, done: -1, full: 3, lives: [{ a: "ME", left: 3 }], crabs: [], wet: [], dizzy: [] };
    const run = { id: 1, game: "overboard", mode: "alone", phase: "go", leftMs: 0, players: [{ address: "ME", name: "", me: true, out: false, points: 0, gained: 0 }], view } as unknown as HallRun;
    post.push({ at: now + slow, does: () => game.take(run, now) });
  };
  const touch = (type: string, x: number, y: number): void => void canvas.dispatchEvent(Object.assign(new MouseEvent(type, { clientX: x, clientY: y, button: type === "pointermove" ? -1 : 0 }), { pointerId: 1, pointerType: "touch" }));
  for (; now < ms; now++) {
    if (now % 90 === 0) news();
    for (const p of post.filter((k) => k.at <= now)) {
      post.splice(post.indexOf(p), 1);
      p.does();
    }
    for (const { at: when, dir, stays = 40 } of swipes) {
      if (now === when) touch("pointerdown", 200, 400);
      if (now === when + 20) touch("pointermove", 200 + 40 * WAYS[dir]!.x, 400 + 40 * WAYS[dir]!.z);
      if (now === when + 20 + stays) touch("pointerup", 200 + 40 * WAYS[dir]!.x, 400 + 40 * WAYS[dir]!.z);
    }
    if (now % 16 === 0) game.frame(now);
  }
  steer.dispose();
  return { x: at.x, z: at.z };
}

describe("swipes on the beach", () => {
  beforeEach(() => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  });
  afterEach(() => vi.restoreAllMocks());

  it("two of them lead to a raft, however fast the second one comes", () => {
    const wrong: string[] = [];
    for (const raft of [{ x: 4, z: 5 }, { x: 0, z: 2 }, { x: 6, z: 7 }, { x: 2, z: 10 }]) for (const wait of [70, 130, 260, 500, 1100]) for (const slow of [20, 120]) for (const first of ["along", "across"]) {
      const [up, side]: [Dir, Dir] = [raft.z < FROM.z ? 0 : 2, raft.x > FROM.x ? 1 : 3];
      const [one, two] = first === "along" ? [up, side] : [side, up];
      const end = play([{ at: 400, dir: one }, { at: 400 + wait, dir: two }], [raft.x, raft.z], slow);
      if (end.x !== raft.x || end.z !== raft.z) wrong.push(`${raft.x},${raft.z} ${first} first, ${wait} ms, line ${slow}: ${end.x},${end.z}`);
    }
    expect(wrong).toEqual([]);
  }, 30_000);

  it("one goes on until they are level with a raft, or at the edge, and a raft stops them", () => {
    expect(play([{ at: 400, dir: 0 }], [6, 3])).toEqual({ x: 3, z: 3 });
    expect(play([{ at: 400, dir: 0 }], [3, 2, 3, 1])).toEqual({ x: 3, z: 2 });
    expect(play([{ at: 400, dir: 3 }], [6, 3])).toEqual({ x: 0, z: 8 });
    expect(play([{ at: 400, dir: 0 }], [3, 2, 6, 5]), "the one ahead of them counts for more").toEqual({ x: 3, z: 2 });
    expect(play([{ at: 400, dir: 0 }, { at: 700, dir: 1 }], [3, 1, 6, 5]), "unless they turn").toEqual({ x: 6, z: 5 });
    expect(play([{ at: 400, dir: 0 }, { at: 1700, dir: 0 }], [6, 5, 1, 2]), "and the next one goes on from there").toEqual({ x: 3, z: 2 });
  });

  it("a finger that stays down goes on past that, and stops where it is lifted", () => {
    const end = play([{ at: 400, dir: 0, stays: 760 }], [6, 7, 1, 1]);
    expect(end.x).toBe(3);
    expect(end.z).toBeLessThan(6);
    expect(end.z).toBeGreaterThan(1);
  });
});
