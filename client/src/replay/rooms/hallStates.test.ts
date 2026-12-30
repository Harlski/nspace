import { describe, expect, it } from "vitest";
import type { HallRun } from "../../connected/hallTypes.js";
import { newsOf } from "../../connected/worlds/shared/news.js";
import type { Change } from "../api.js";
import { HallStates, hallStates, ownOf } from "./hallStates.js";

type Who = { a: string; h: number[]; out: null; down: number };
const who = (a: string, ...h: number[]): Who => ({ a, h, out: null, down: 0 });
const run = (t: number, more: object = {}, view: object = {}): HallRun =>
  ({ id: 1, game: "slide", mode: "together", phase: "go", leftMs: 0, players: [{ address: "ADA", points: 0 }, { address: "BOB", points: 0 }], view: { t, heard: 0, who: [who("ADA", 0, 0, 1, 1)], ...view }, ...more }) as unknown as HallRun;
const whole = (at: number, n: number | undefined, r: HallRun, own?: object[]): Change => [at, { type: "hallRun", ...(n !== undefined && { n }), run: r, ...(own && { own }) } as unknown as Change[1]];
const news = (at: number, n: number, was: HallRun, is: HallRun): Change => [at, { type: "hallNews", n, news: newsOf({ run: was }, { run: is }) } as unknown as Change[1]];

describe("the games of the hall in a recording", () => {
  const [a, b, c, d] = [run(0), run(100, { players: [{ address: "ADA", points: 5 }, { address: "BOB", points: 0 }] }), run(200, {}, { lost: { ADA: 1 } }), run(300, { phase: "over" })];

  it("puts them together from the first state and what was new since", () => {
    const { states } = new HallStates([whole(1000, 0, a), news(1100, 1, a, b), news(1200, 2, b, c), news(1300, 3, c, d)]);
    expect(states.map((s) => s.at)).toEqual([1000, 1100, 1200, 1300]);
    expect(states.map((s) => s.run)).toEqual([a, b, c, d]);
  });

  it("takes nothing twice, and does not make things up when something is missing", () => {
    // A stretch that begins in the middle says all of it, and then once more what came at the same time.
    expect(new HallStates([whole(1100, 1, b), news(1100, 1, a, b), news(1200, 2, b, c)]).states.map((s) => s.run)).toEqual([b, c]);
    const gap = new HallStates([whole(1000, 0, a), news(1200, 2, b, c), news(1300, 3, c, d), whole(1400, 3, d), news(1500, 4, d, a)]).states;
    expect(gap.map((s) => [s.at, s.run])).toEqual([[1000, a], [1400, d], [1500, a]]);
  });

  it("reads those from before there were news, and leaves out a game that is no longer there", () => {
    expect(new HallStates([whole(1000, undefined, a), whole(1100, undefined, b)]).states.map((s) => s.run)).toEqual([a, b]);
    expect(new HallStates([whole(1000, 0, run(0, { game: "long-gone" }))]).states).toEqual([]);
  });

  it("knows a hop before the state that has it, so nobody stops on the way", () => {
    const first = run(100, {}, { who: [who("ADA", 0, 0, 1, 1)] });
    const second = run(200, {}, { who: [who("ADA", 0, 0, 1, 1, 150, 90, 2, 1, 210, 90, 3, 1)] });
    const far = run(9000, {}, { who: [who("ADA", 210, 90, 3, 1, 8900, 90, 4, 1)] });
    const all = new HallStates([whole(1000, 0, first), news(1100, 1, first, second), news(9900, 2, second, far)]);
    expect(all.next(0, "ADA", [0, 0, 1, 1])).toEqual([150, 90, 2, 1, 210, 90, 3, 1]);
    expect(all.next(1, "ADA", [0, 0, 1, 1, 150, 90, 2, 1, 210, 90, 3, 1])).toEqual([8900, 90, 4, 1]);
    expect(all.next(2, "BOB", [])).toEqual([]);
    // At 150 on the clock of the run, which is 1050 in the recording.
    expect([all.hopIn(0, "ADA", 1000, 1049), all.hopIn(0, "ADA", 1049, 1050), all.hopIn(0, "ADA", 1050, 1100), all.hopIn(0, "BOB", 0, 9000)]).toEqual([false, true, false, false]);
  });

  it("has what only one player was told, and what they did when they did it", () => {
    const { states, acts, cheers } = new HallStates([
      whole(1000, 0, a, [{ a: "ADA", view: { look: 7 } }]),
      [1150, { type: "hallAct", address: "ADA", act: { a: "want", at: 60 } }],
      [1160, { type: "hallAct", address: "BOB", act: { a: "pick", at: 99_999 } }],
      [1200, { type: "hallCheer", cheer: 2, address: "EVE" }],
    ] as unknown as Change[]);
    expect(ownOf(states[0]!, "A D A")).toEqual({ a: "ADA", view: { look: 7 } });
    expect(ownOf(states[0]!, "BOB")).toBeUndefined();
    expect(acts.map((x) => [x.address, x.at])).toEqual([["ADA", 1060], ["BOB", 1160]]);
    expect(cheers).toEqual([{ at: 1200, cheer: 2, address: "EVE" }]);
  });

  it("knows who still looks at the end of a game when the next one is on the floor", () => {
    const next = run(0, { id: 2, players: [{ address: "ADA" }] });
    const all = new HallStates([whole(1000, 0, d), whole(7000, 1, run(0, { id: 0, phase: "choose", players: [] })), [8000, { type: "hallAct", address: "ADA", act: { a: "left", run: 1 } } as never], whole(9000, 2, next), [9500, { type: "hallAct", address: "BOB", act: { a: "left", run: 1 } } as never]]);
    expect(all.acts).toEqual([]);
    const seen = (i: number, t: number): number[] => ["ADA", "BOB", "EVE", ""].map((a) => all.onScreen(i, t, a));
    expect([seen(0, 1500), seen(1, 7500), seen(1, 8000), seen(2, 9200), seen(2, 9500)]).toEqual([[0, 0, 0, 0], [0, 0, 1, 1], [1, 0, 1, 1], [2, 0, 2, 2], [2, 2, 2, 2]]);
    expect([all.hasLeft(1, "ADA", 7999), all.hasLeft(1, "ADA", 8000), all.hasLeft(2, "ADA", 9000)]).toEqual([false, true, false]);
  });

  it("counts the ends they have seen before", () => {
    const lines = [whole(1000, 0, d), whole(2000, 1, run(0, { id: 2 })), whole(3000, 2, run(0, { id: 2, phase: "over", players: [{ address: "BOB" }] })), whole(4000, 3, run(0, { id: 3 }))];
    const all = hallStates(lines);
    expect(hallStates(lines)).toBe(all);
    expect([all.endsBefore(3, "ADA"), all.endsBefore(3, "BOB"), all.endsBefore(0, "ADA")]).toEqual([1, 2, 0]);
    expect(all.firstOf(2)).toBe(1);
  });
});
