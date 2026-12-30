import { beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import type { HallRun } from "../../connected/hallTypes.js";
import type { Game } from "../../game/Game.js";
import { HallPart } from "./hall.js";
import type { Change } from "../api.js";
import type { Eye } from "./part.js";

vi.mock("@nspace/i18n", () => ({ t: (k: string, v?: object) => (v ? `${k} ${Object.values(v).join("/")}` : k) }));

const names: Record<string, string> = { ADA: "Ada", BOB: "Bob" };
const eye = (subject: string): Eye => ({ subject, nameOf: (a) => names[a.replace(/ /g, "")] ?? "", wildsZone: 0 });
const player = (address: string, more = {}) => ({ address, name: "", me: false, out: false, points: 0, gained: 0, ...more });
const run = (more: Partial<HallRun>, view: Partial<HallRun["view"]> = {}): HallRun => ({
  id: 1, game: "color-call", mode: "together", phase: "go", leftMs: 0,
  players: [player("ADA"), player("BOB")],
  view: { round: 1, kind: "call", step: "move", leftMs: 3000, totalMs: 3000, call: 1, cells: "1".repeat(81), fell: [], again: false, ...view },
  ...more,
});
const row = (address: string, place: number, points: number) => ({ address, name: "", place, points, left: false, me: false, steps: 0, tile: null });
const together = run({ phase: "over", results: { dropped: false, trail: [1], record: false, standing: null, rows: [row("ADA", 1, 140), row("BOB", 2, 0)] } });
const alone = (more: Partial<HallRun>, view = {}): HallRun => run({ mode: "alone", players: [player("ADA", { points: 140 })], ...more }, view);
const aloneOver = alone({ phase: "over", results: { dropped: false, trail: [1], record: true, standing: { points: 140, place: 1, of: 30 }, rows: [row("ADA", 1, 140)] } });

function setup() {
  document.body.innerHTML = "";
  const world = new THREE.Scene();
  const bodies = new Map(["ADA", "BOB"].map((a) => {
    const body = new THREE.Sprite();
    new THREE.Group().add(body);
    return [a, body];
  }));
  const game = {
    getRoomId: () => "xp-1", getSelfPosition: () => null, requestRenderFor: () => {},
    overlayView: () => ({ scene: world, bufferHeight: 900, camera: { top: 9, bottom: -9, zoom: 1 }, requestAmbientFrame: () => {} }),
    getAvatarIdenticonSprite: (a: string) => bodies.get(a) ?? null, avatarIdenticonDiameter: () => 1, getWorldScreenPosition: () => null,
  } as unknown as Game;
  const part = new HallPart(game, document.body);
  const over = document.querySelector<HTMLElement>(".cwx-over")!;
  const bar = document.querySelector<HTMLElement>(".cwx-alone")!;
  return {
    part, over, bar,
    tell: (...lines: [number, HallRun][]) => part.clear({ shown: lines.map(([at, run]): Change => [at, { type: "hallRun", run } as never]) }),
    said: () => over.querySelector(".cwx-over__said")!.textContent,
    points: () => bar.querySelector<HTMLElement>(".cwm-points")!,
    left: () => bar.querySelector<HTMLElement>(".cww-time")!.style.getPropertyValue("--left"),
  };
}

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
});

describe("a game of the Experience Hall", () => {
  it("shows what the player had over the game, on the clock of the recording", () => {
    const { part, bar, tell, points, left } = setup();
    part.draw(0, eye("ADA"));
    expect(bar.hidden).toBe(true);
    tell([1000, run({ players: [player("ADA", { points: 140 }), player("BOB", { out: true })] })]);
    part.draw(1000, eye("ADA"));
    expect([bar.hidden, points().textContent, left()]).toEqual([false, "140", "1.0000"]);
    expect([...bar.querySelectorAll(".cwm-people li")].map((li) => [li.className, li.textContent])).toEqual([["is-me", "Ada140"], ["is-out", "Bob0"]]);
    part.draw(2500, eye("ADA"));
    expect(left()).toBe("0.5000");
    // Back in time, and the room without anybody whose eyes it is seen with: nobody's points.
    part.draw(1750, eye(""));
    expect([left(), points().hidden]).toEqual(["0.7500", true]);
    expect(bar.querySelector(".is-me")).toBeNull();
    // Whoever only watched saw it like that too.
    part.draw(1760, eye("EVE"));
    expect(points().hidden).toBe(true);
  });

  it("ends as it ended for whoever is watched, however their wallet is written", () => {
    const { part, over, bar, tell, said } = setup();
    tell([1000, run({})], [2000, together]);
    part.draw(2000, eye("A D A"));
    expect([over.hidden, bar.hidden]).toEqual([false, true]);
    expect(said()).toMatch(/^hall\.over\.won\. .*1\. Ada, hall\.points 140\. 2\. Bob, hall\.points 0\.$/);
    part.draw(2100, eye("BOB"));
    expect(said()).toMatch(/^hall\.over\.place 2\./);
    // Nobody in particular reads who won.
    part.draw(2100, eye(""));
    expect(said()).toMatch(/^hall\.won Ada\./);
  });

  it("leaves out a game that is no longer there", () => {
    const { part, over, bar, tell } = setup();
    tell([1000, { ...together, game: "long-gone" as never }]);
    part.draw(1000, eye("ADA"));
    expect([over.hidden, bar.hidden, part.plays]).toEqual([true, true, false]);
  });

  it("says so when a game cannot be drawn any more, and goes on with the next one", () => {
    const { part, bar, tell } = setup();
    vi.spyOn(console, "error").mockImplementation(() => {});
    tell([1000, { ...run({}), view: {} as never }], [5000, run({ id: 2 })]);
    part.draw(1000, eye("ADA"));
    part.draw(1100, eye("ADA"));
    expect(console.error).toHaveBeenCalledTimes(1);
    expect([part.ready, part.plays, bar.hidden, part.board()]).toEqual([true, false, true, "The game has changed since then, so this run cannot be shown any more."]);
    part.draw(5000, eye("ADA"));
    expect([part.plays, bar.hidden, part.board()]).toEqual([true, false, ""]);
  });

  it("alone it is about the one who plays, whoever looks", () => {
    const { part, tell, said } = setup();
    tell([1000, aloneOver]);
    part.draw(1000, eye(""));
    expect(said()).toMatch(/^hall\.points 140\..* hall\.over\.record\. hall\.place 1\/30\. hall\.round/);
  });

  it("goes up to the clouds when they are gone, and back down in time when somebody jumps back", () => {
    const { part, over, bar, tell } = setup();
    tell([1000, alone({})], [4000, alone({}, { step: "drop", cells: "x".repeat(81), fell: ["ADA"], leftMs: 1000, totalMs: 1000 })]);
    part.draw(4000, eye("ADA"));
    expect(over.hidden).toBe(true);
    part.draw(6000, eye("ADA"));
    expect(over.hidden).toBe(false);
    part.draw(1500, eye("ADA"));
    expect([over.hidden, bar.hidden]).toEqual([true, false]);
    // Straight into the fall, without what came before.
    part.draw(6000, eye("ADA"));
    expect(over.hidden).toBe(false);
  });

  it("a new go takes the picture away, and a jump far ahead shows only what is there", () => {
    const { part, over, tell, said } = setup();
    const rounds = Array.from({ length: 30 }, (_, i): [number, HallRun] => [13_000 + i * 100, run({ id: 2 }, { round: i })]);
    tell([1000, together], [9000, run({ id: 2, phase: "ready", leftMs: 4000 })], ...rounds, [17_000, { ...together, id: 2 }]);
    part.draw(1000, eye("ADA"));
    part.draw(8500, eye("ADA"));
    part.draw(9000, eye("ADA"));
    expect(over.classList.contains("is-gone")).toBe(true);
    part.draw(10_400, eye("ADA"));
    part.draw(11_800, eye("ADA"));
    expect(over.hidden).toBe(true);
    // One moment after the other is a jump, so the run is worked through from its beginning.
    do part.draw(16_000, eye("ADA"));
    while (!part.ready);
    expect(over.hidden).toBe(true);
    // That can take longer than one picture may.
    do part.draw(17_000, eye("BOB"));
    while (!part.ready);
    expect(said()).toMatch(/^hall\.over\.place 2\./);
  });

  it("leaves the end on the screen of whoever still looks at it, while others play again", () => {
    const { part, over, bar } = setup();
    const again = run({ id: 2, players: [player("ADA"), player("EVE")] });
    part.clear({ shown: [[1000, run({})], [2000, together], [8000, again], [8600, again], [9000, { a: "left", run: 1 }], [9100, again]].map(([at, m]): Change => [at as number, ("a" in (m as object) ? { type: "hallAct", address: "BOB", act: m } : { type: "hallRun", run: m }) as never]) });
    const seen = (t: number, who: string): boolean[] => {
      do part.draw(t, eye(who));
      while (!part.ready);
      return [!over.hidden && !over.classList.contains("is-gone"), !bar.hidden];
    };
    expect([seen(2500, "BOB"), seen(8500, "BOB"), seen(8900, "BOB")]).toEqual([[true, false], [true, false], [true, false]]);
    // Then they see the others play, as somebody in the lobby.
    expect(seen(9000, "BOB")[1]).toBe(true);
    expect(bar.querySelector(".is-me")).toBeNull();
    expect(seen(8500, "ADA")).toEqual([false, true]);
  });

  it("goes on in the next stretch of a recording as if there was none", () => {
    const { part, bar, tell, points } = setup();
    const gained = run({ players: [player("ADA", { points: 140 }), player("BOB")] });
    tell([1000, gained]);
    part.draw(2000, eye("ADA"));
    const before = bar.innerHTML;
    tell([2000, gained], [2500, gained]);
    part.draw(2016, eye("ADA"));
    expect(points().textContent).toBe("140");
    expect(bar.innerHTML.replace(/--left: [\d.]+/g, "")).toBe(before.replace(/--left: [\d.]+/g, ""));
    // Another recording without any game.
    tell();
    part.draw(2032, eye("ADA"));
    expect([bar.hidden, part.plays, part.covers]).toEqual([true, false, false]);
  });

  it("brings up the emojis of those who watched, also after a jump into the middle of one", () => {
    const { part } = setup();
    part.clear({ shown: [[1000, { type: "hallRun", run: run({}) } as never], [2000, { type: "hallCheer", cheer: 0, address: "EVE" }], [2100, { type: "hallCheer", cheer: 1, address: "EVE" }]] });
    const rain = document.querySelector(".cwx-rain")!;
    const seen = (t: number, who = "ADA"): number => {
      part.draw(t, eye(who));
      return rain.childElementCount;
    };
    expect([seen(1900), seen(2050), seen(3000), seen(9000), seen(2050), seen(2060, "EVE")]).toEqual([0, 1, 2, 0, 1, 0]);
  });
});
