import { beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import type { HallRun } from "../hallTypes.js";
import type { Dir, Hop, Tile } from "./shared/hops.js";
import { WorldGame, nextTo, type Told, type WorldKit } from "./world.js";

vi.mock("@nspace/i18n", () => ({ t: (k: string) => k }));

/** How much time has passed for whatever moves softly, picture by picture. */
class Plain extends WorldGame {
  readonly passed: number[] = [];
  protected readonly walks: boolean = false;
  protected begin(): void {}
  protected draw(): void {
    this.passed.push(this.dt);
  }
  protected finale(): void {}
}

const run = (t: number, id = 1): HallRun => ({ id, game: "slide", mode: "alone", phase: "go", leftMs: 0, players: [], view: { t, heard: 0, who: [] } satisfies Told }) as unknown as HallRun;

function setup(recorded: boolean): { game: Plain; stage: { w: number; h: number }; kit: WorldKit } {
  const stage = { scene: new THREE.Scene(), w: 800, h: 600, still: false, tilt: { yaw: 0, pitch: 0 }, target: { x: 0, y: 0, z: 0, dist: 20 }, insets: {}, sky: { frame: () => {} } };
  const kit = { stage, ear: { reset: () => {} }, steer: { on: false, turns: false, forget: () => {} }, act: () => {}, watched: false, recorded, ends: () => 0 };
  return { game: new Plain(kit as unknown as WorldKit), stage, kit: kit as unknown as WorldKit };
}

describe("a world of a game", () => {
  beforeEach(() => vi.stubGlobal("matchMedia", () => ({ matches: false })));

  it("is at rest after a jump in a recording, and moves softly while it runs", () => {
    const { game, stage } = setup(true);
    game.take(run(5000), 5000);
    for (const now of [5010, 5026, 5042]) game.frame(now);
    expect(game.passed[0]).toBeGreaterThan(5000);
    expect(game.passed.slice(1)).toEqual([16, 16]);
    // Far ahead, stopped there, and back again.
    for (const now of [9000, 9000, 8000]) game.frame(now);
    expect(game.passed.slice(3).map((ms) => ms > 5000)).toEqual([true, false, true]);
    // The window got another size while nothing moved.
    stage.w = 500;
    game.frame(8000);
    expect(game.passed.at(-1)).toBeGreaterThan(5000);
    // Another run, in the same moment.
    game.take(run(200, 2), 8010);
    game.frame(8010);
    expect(game.passed.at(-1)).toBeGreaterThan(5000);
  });

  it("never jumps for whoever plays, however long a picture took", () => {
    const { game } = setup(false);
    game.take(run(0), 0);
    for (const now of [16, 1000, 1016]) game.frame(now);
    expect(game.passed).toEqual([16, 100, 16]);
  });

  it("a recording lets them push off when they did, and not when the server had heard of it", () => {
    class Walks extends Plain {
      protected override readonly walks = true;
      readonly made: number[] = [];
      protected override leads(from: Tile, dir: Dir): Tile & { ms: number } {
        return { ...nextTo(from, dir), ms: 100 };
      }
      protected override hopped(hop: Hop): void {
        this.made.push(hop.at);
      }
      protected override figure(): never {
        return { reset: () => {}, walk: () => {}, show: () => {}, dispose: () => {} } as never;
      }
      get on(): number[] {
        const { x, z } = this.track.tile(this.t);
        return [x, z];
      }
    }
    const game = new Walks(setup(true).kit);
    const say = (t: number, h: number[], next: number[]): void => {
      game.take({ ...run(t), players: [{ address: "ME", name: "", me: true, out: false, points: 0, gained: 0 }], view: { t, heard: 0, who: [{ a: "ME", h, next, out: null, down: 0 }] } as unknown as HallRun["view"] }, 1000 + t);
    };
    // One step to the right, then the server puts them somewhere else, and one more step.
    say(0, [-1000, 0, 0, 0], [50, 100, 1, 0, 300, 0, 5, 5, 420, 100, 5, 4]);
    game.frame(1040);
    expect([game.made, game.on]).toEqual([[], [0, 0]]);
    game.frame(1060);
    expect(game.made).toEqual([50]);
    game.frame(1160);
    expect(game.on).toEqual([1, 0]);
    // The server says the same a moment later: nothing happens twice.
    say(200, [-1000, 0, 0, 0, 50, 100, 1, 0], [300, 0, 5, 5, 420, 100, 5, 4]);
    game.frame(1210);
    game.frame(1310);
    expect([game.made, game.on]).toEqual([[50], [1, 0]]);
    say(330, [50, 100, 1, 0, 300, 0, 5, 5], [420, 100, 5, 4]);
    for (const now of [1335, 1430, 1530]) game.frame(now);
    expect([game.made, game.on]).toEqual([[50, 420], [5, 4]]);
  });
});
