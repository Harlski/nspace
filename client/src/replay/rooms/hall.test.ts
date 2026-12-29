import { beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import type { HallRun } from "../../connected/hallTypes.js";
import type { Game } from "../../game/Game.js";
import { HallPart } from "./hall.js";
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
const aloneOver = alone({ phase: "over", results: { dropped: false, trail: [1], record: true, standing: { points: 140, place: 1, of: 3 }, rows: [row("ADA", 1, 140)] } });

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
  part.clear();
  const over = document.querySelector<HTMLElement>(".cwx-over")!;
  return {
    part, over,
    tell: (...lines: [number, HallRun][]) => {
      for (const [at, r] of lines) part.take({ type: "hallRun", run: r } as never, at);
    },
    said: () => over.querySelector(".cwx-over__said")!.textContent,
  };
}

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
});

describe("a game of the Experience Hall", () => {
  it("says what the player read, on the clock of the recording", () => {
    const { part, tell } = setup();
    expect(part.board(0, eye("ADA"))).toBe("");
    tell([1000, run({ players: [player("ADA", { points: 140 }), player("BOB", { out: true })] })]);
    part.draw(1000, eye("ADA"));
    expect(part.board(1000, eye("ADA"))).toContain("hall.game.color-call");
    expect(part.board(1000, eye("ADA"))).toMatch(/0:03 · hall\.left 1 · hall\.points 140$/);
    expect(part.board(2500, eye("ADA"))).toContain("0:02");
    // The room without anybody whose eyes it is seen with: nobody's points.
    part.draw(2500, eye(""));
    expect(part.board(2500, eye(""))).not.toContain("hall.points");
  });

  it("ends as it ended for whoever is watched, however their wallet is written", () => {
    const { part, over, tell, said } = setup();
    tell([1000, run({})], [2000, together]);
    part.draw(2000, eye("A D A"));
    expect([over.hidden, part.board(2000, eye("A D A"))]).toEqual([false, ""]);
    expect(said()).toMatch(/^hall\.over\.won\. .*1\. Ada, hall\.points 140\. 2\. Bob, hall\.points 0\.$/);
    part.draw(2100, eye("BOB"));
    expect(said()).toMatch(/^hall\.over\.place 2\./);
    // Nobody in particular reads who won.
    part.draw(2100, eye(""));
    expect(said()).toMatch(/^Ada\./);
  });

  it("leaves out a game that is no longer there", () => {
    const { part, over, tell } = setup();
    tell([1000, { ...together, game: "long-gone" as never }]);
    part.draw(1000, eye("ADA"));
    expect([over.hidden, part.board(1000, eye("ADA"))]).toEqual([true, ""]);
  });

  it("alone it is about the one who plays, whoever looks", () => {
    const { part, tell, said } = setup();
    tell([1000, aloneOver]);
    part.draw(1000, eye(""));
    expect(said()).toContain("hall.points 140. hall.over.record. hall.place 1/3.");
  });

  it("goes up to the clouds when they are gone, and back down in time when somebody jumps back", () => {
    const { part, over, tell } = setup();
    const lines: [number, HallRun][] = [[1000, alone({})], [4000, alone({}, { step: "drop", cells: "x".repeat(81), fell: ["ADA"], leftMs: 1000, totalMs: 1000 })]];
    tell(...lines);
    part.draw(4000, eye("ADA"));
    expect(over.hidden).toBe(true);
    part.draw(6000, eye("ADA"));
    expect(over.hidden).toBe(false);
    part.clear();
    expect(over.hidden).toBe(true);
    tell(lines[0]!);
    part.draw(1500, eye("ADA"));
    expect([over.hidden, part.board(1500, eye("ADA"))]).toEqual([true, expect.stringContaining("0:03")]);
  });

  it("a new go takes the picture away, and a jump far ahead shows only what is there", () => {
    const { part, over, tell, said } = setup();
    tell([1000, together]);
    part.draw(1000, eye("ADA"));
    tell([9000, run({ id: 2, phase: "ready", leftMs: 4000 })]);
    part.draw(9000, eye("ADA"));
    expect(over.classList.contains("is-gone")).toBe(true);
    part.draw(12_000, eye("ADA"));
    expect(over.hidden).toBe(true);
    for (let i = 0; i < 30; i++) tell([13_000 + i * 100, run({ id: 2 }, { round: i })]);
    part.draw(16_000, eye("ADA"));
    expect(over.hidden).toBe(true);
    tell([17_000, together]);
    part.draw(17_000, eye("BOB"));
    expect(said()).toMatch(/^hall\.over\.place 2\./);
  });
});
