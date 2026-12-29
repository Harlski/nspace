import { describe, expect, it } from "vitest";
import type { Change } from "./api.js";
import { linesUntil, staysOf } from "./gameReplay.js";
import type { Mark, SessionReplay } from "./api.js";
import { Timeline } from "./timeline.js";

const people = (...who: string[]) => ({ people: who.map((address, i) => ({ ref: `p${i + 1}`, address, displayName: address, here: true, points: 0 })) });
const whole = (t: number, hall: string, ...who: string[]): Change => [t, { type: "addonHall", hall, addonId: "x", version: "1.0.0", marks: [], game: { now: t }, ...people(...who) }] as unknown as Change;
const news = (t: number, hall: string, what: object = {}): Change => [t, { type: "addonHallNews", hall, ...what }] as unknown as Change;
const other = (t: number): Change => [t, { type: "signboards" }] as unknown as Change;

const SHOWN: Change[] = [
  whole(0, "h1", "ANN"),
  other(50),
  news(100, "h1", { game: { now: 100 } }),
  news(200, "h1", people("ANN", "BOB")),
  whole(300, "h2", "CAT"),
  news(400, "h1", people("BOB")),
  news(400, "h2", people("CAT", "ANN")),
  whole(1000, "h1", "BOB"),
  news(1100, "h2", { game: { now: 1100 } }),
  news(1200, "h2", people("CAT")),
];

describe("staysOf", () => {
  it("follows somebody from hall to hall", () => {
    expect(staysOf(SHOWN, "ANN")).toEqual([{ t: 0, hall: "h1" }, { t: 400, hall: null }, { t: 400, hall: "h2" }, { t: 1200, hall: null }]);
    expect(staysOf(SHOWN, "BOB")).toEqual([{ t: 200, hall: "h1" }]);
    expect(staysOf(SHOWN, "nobody")).toEqual([]);
  });
  it("finds a wallet that is written with spaces", () => {
    expect(staysOf([whole(0, "h1", "NQ07 AAAA BBBB")], "NQ07AAAABBBB")).toHaveLength(1);
  });
  it("does not let go of them when the hall that they left is told late", () => {
    const shown = [whole(0, "h1", "ANN"), whole(100, "h2", "ANN"), news(150, "h1", people())];
    expect(staysOf(shown, "ANN")).toEqual([{ t: 0, hall: "h1" }, { t: 100, hall: "h2" }]);
  });
});

describe("linesUntil", () => {
  it("starts from the last time that all of the hall was written down", () => {
    expect(linesUntil(SHOWN, "h1", 250)).toEqual({ whole: 0, news: [2, 3] });
    expect(linesUntil(SHOWN, "h1", 5000)).toEqual({ whole: 7, news: [] });
    expect(linesUntil(SHOWN, "h2", 1150)).toEqual({ whole: 4, news: [6, 8] });
    expect(linesUntil(SHOWN, "h2", 250)).toBeNull();
  });
});

describe("a visit with a game in it", () => {
  const timeline = (marks: Mark[]): Timeline =>
    new Timeline({ session: { startedAt: 0, endedAt: 300_000, lastAt: 300_000 } as SessionReplay["session"], rooms: [{ roomId: "hub", t0: 0, t1: 300_000 }], playback: { walks: [], marks, heat: {} } });
  const mark = (t: number, kind: string): Mark => ({ t, k: "play", kind, roomId: "hub" }) as Mark;

  it("skips what comes before and after it, and nothing of the game", () => {
    const tl = timeline([mark(60_000, "community_game_start"), mark(180_000, "community_game_end")]);
    expect(tl.advance(0, 16, true)).toBe(59_000);
    expect(tl.advance(100_000, 16, true)).toBe(100_016);
    expect(tl.advance(200_000, 16, true)).toBe(300_000);
  });
  it("goes on to the end while they are still in it", () => {
    expect(timeline([mark(60_000, "community_game_start")]).advance(250_000, 16, true)).toBe(250_016);
  });
});
