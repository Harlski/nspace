import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import type { HallRun } from "../hallTypes.js";
import { Track, keyOf, packHops, type Dir, type Tile } from "./shared/hops.js";
import { PLAIN, STEP_MS, leads, type RoadTile } from "./shared/road.js";
import { Steer } from "./steer.js";
import { WorldGame, nextTo, type Told, type WorldKit } from "./world.js";

vi.mock("@nspace/i18n", () => ({ t: (k: string) => k }));

const CODES = ["KeyW", "KeyD", "KeyS", "KeyA"] as const;
/** Three tiles ahead, two to the right, and then ahead again. */
const ROAD: Dir[] = [0, 0, 0, 1, 1, 0, 0];
const CORNER: Tile = { x: 0, z: -3 };

class Road extends WorldGame {
  private readonly tiles = new Map<string, RoadTile>();
  protected override readonly corners = true;
  protected begin(): void {
    let at: Tile = { x: 0, z: 0 };
    for (const d of [null, ...ROAD]) {
      if (d !== null) at = nextTo(at, d);
      this.tiles.set(keyOf(at.x, at.z), { ...at, kind: PLAIN, falls: 0, turn: 0 });
    }
  }
  protected draw(): void {}
  protected finale(): void {}
  protected override leads(from: Tile, dir: Dir, at: number): (Tile & { ms: number }) | null {
    return leads((x, z) => this.tiles.get(keyOf(x, z)), from, nextTo({ x: 0, z: 0 }, dir), at);
  }
  protected override figure(): never {
    return { reset: () => {}, walk: () => {}, show: () => {}, dispose: () => {}, put: () => {} } as never;
  }
}

type Press = { at: number; code: string; down: boolean };
/** Plays these presses. The server hears of every hop `slow` ms later, and what it says takes as long. */
function play(presses: Press[], slow: number, late: number): Array<Tile & { at: number }> {
  let now = 0;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  const canvas = document.createElement("canvas");
  const stage = { canvas, scene: new THREE.Scene(), w: 800, h: 600, still: false, tilt: { yaw: 0, pitch: 0 }, target: { x: 0, y: 0, z: 0, dist: 20 }, insets: {}, sky: { frame: () => {} } } as never;
  const steer = new Steer(stage, { tap: () => {}, touched: () => {} });
  const server = new Track({ x: 0, z: 0 });
  const post: Array<{ at: number; does: () => void }> = [];
  const made: Array<Tile & { at: number }> = [];
  let heard = 0;
  let at: Tile = { x: 0, z: 0 };
  const act = (m: object): void => {
    const { d, at: starts, n } = m as { d: Dir; at: number; n: number };
    at = nextTo(at, d);
    const to = at;
    made.push({ ...to, at: starts });
    post.push({ at: now + slow, does: () => { server.add(to, starts, STEP_MS); heard = n; } });
  };
  const game = new Road({ stage, ear: { reset: () => {} }, steer, act, watched: false, recorded: false, ends: () => 0 } as unknown as WorldKit);
  const news = (): void => {
    const view: Told = { t: now, heard, who: [{ a: "ME", h: packHops(server, now - 1200), out: null, down: 0 }] };
    const run = { id: 1, game: "long-run", mode: "alone", phase: "go", leftMs: 0, players: [{ address: "ME", name: "", me: true, out: false, points: 0, gained: 0 }], view } as unknown as HallRun;
    post.push({ at: now + slow, does: () => game.take(run, now) });
  };
  for (; now < 1800; now++) {
    if (now % 90 === 0) news();
    for (const p of post.filter((k) => k.at <= now)) {
      post.splice(post.indexOf(p), 1);
      p.does();
    }
    for (const p of presses) if (p.at === now) window.dispatchEvent(new KeyboardEvent(p.down ? "keydown" : "keyup", { code: p.code }));
    if (now % 16 === late) game.frame(now);
  }
  steer.dispose();
  return made;
}

describe("a corner on a narrow way", () => {
  beforeEach(() => vi.stubGlobal("matchMedia", () => ({ matches: false })));
  afterEach(() => vi.restoreAllMocks());

  it("is taken, whether they press for it early or late, and whatever they do with the other key", () => {
    const START = 400;
    const wrong: string[] = [];
    for (const slow of [0, 100]) for (const late of [0, 7]) for (const tap of [40, 250]) {
      for (const old of ["held", "let go before", "let go after"] as const) {
        for (let early = 250; early >= -100; early -= 25) {
          const press = START + 3 * STEP_MS - early;
          const lets = old === "held" ? 1700 : old === "let go before" ? press - 80 : press + 60;
          const made = play([
            { at: START, code: CODES[0], down: true },
            { at: lets, code: CODES[0], down: false },
            { at: press, code: CODES[1], down: true },
            { at: press + tap, code: CODES[1], down: false },
          ], slow, late);
          const i = made.findIndex((h) => h.x === CORNER.x && h.z === CORNER.z);
          const next = made[i + 1];
          const waited = next ? next.at - made[i]!.at - STEP_MS : -1;
          if (next?.x !== 1 || next.z !== -3 || waited > Math.max(0, -early) + 34) wrong.push(`${old}, ${early} ms before, for ${tap} ms, line ${slow}/${late}: ${made.map((h) => `${h.x},${h.z}@${h.at}`).join(" ")}`);
        }
      }
    }
    expect(wrong).toEqual([]);
  }, 20_000);
});
