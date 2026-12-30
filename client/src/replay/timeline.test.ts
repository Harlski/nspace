import { describe, expect, it } from "vitest";
import type { Mark, SessionReplay, Walk } from "./api.js";
import { eventRows } from "./describe.js";
import { alongWalk, clock, Timeline } from "./timeline.js";

function walk(t0: number, t1: number, pts: number[], roomId = "hub"): Walk {
  return { t0, t1, roomId, source: "route", pts };
}

function timeline(opts: { walks?: Walk[]; marks?: Mark[]; rooms?: SessionReplay["rooms"]; end?: number }): Timeline {
  const end = opts.end ?? 100_000;
  return new Timeline({
    session: { startedAt: 0, endedAt: end, lastAt: end } as SessionReplay["session"],
    rooms: opts.rooms ?? [{ roomId: "hub", t0: 0, t1: end }],
    playback: { walks: opts.walks ?? [], marks: opts.marks ?? [], heat: {} },
  });
}

const spot = (p: { x: number; z: number } | null): [number, number] | null => p && [p.x, p.z];

describe("alongWalk", () => {
  // 4 east, then 2 south.
  const w = walk(0, 1, [0, 0, 0, 4, 0, 0, 4, 2, 1]);
  it("goes round the corner by distance", () => {
    expect(spot(alongWalk(w, 0))).toEqual([0, 0]);
    expect(spot(alongWalk(w, 0.5))).toEqual([3, 0]);
    expect(spot(alongWalk(w, 5 / 6))).toEqual([4, 1]);
    expect(spot(alongWalk(w, 1))).toEqual([4, 2]);
  });
  it("knows the level at both ends of the stretch", () => {
    const p = alongWalk(w, 5 / 6);
    expect([p.from.layer, p.to.layer]).toEqual([0, 1]);
    expect(p.f).toBeCloseTo(0.5);
  });
});

describe("poseAt", () => {
  it("is on the walk, then where it ended, whatever order times are asked in", () => {
    const tl = timeline({ walks: [walk(1000, 2000, [0, 0, 0, 5, 0, 0]), walk(4000, 5000, [5, 0, 0, 5, 5, 0])] });
    expect(spot(tl.poseAt(4500))).toEqual([5, 2.5]);
    expect(spot(tl.poseAt(1500))).toEqual([2.5, 0]);
    expect(spot(tl.poseAt(3000))).toEqual([5, 0]);
    expect(tl.poseAt(3000)!.walk).toBeNull();
    // Before the first walk they stood where it starts.
    expect(spot(tl.poseAt(0))).toEqual([0, 0]);
    expect(spot(tl.poseAt(99_000))).toEqual([5, 5]);
  });

  it("does not carry a position into another room", () => {
    const tl = timeline({
      rooms: [{ roomId: "a", t0: 0, t1: 5000 }, { roomId: "b", t0: 5000, t1: 9000 }, { roomId: "a", t0: 9000, t1: 100_000 }],
      walks: [walk(1000, 2000, [0, 0, 0, 5, 0, 0], "a"), walk(6000, 7000, [1, 1, 0, 2, 1, 0], "b")],
    });
    expect(spot(tl.poseAt(5500))).toEqual([1, 1]);
    // Back in the first room, and never moved again.
    expect(tl.poseAt(20_000)).toBeNull();
  });

  it("moves with a teleport", () => {
    const tl = timeline({
      walks: [walk(1000, 2000, [0, 0, 0, 5, 0, 0])],
      marks: [{ t: 3000, k: "arrive", roomId: "hub", x: 20, z: 20 }],
    });
    expect(spot(tl.poseAt(2500))).toEqual([5, 0]);
    expect(spot(tl.poseAt(3000))).toEqual([20, 20]);
  });
});

describe("advance", () => {
  const tl = timeline({ walks: [walk(10_000, 12_000, [0, 0, 0, 5, 0, 0]), walk(50_000, 51_000, [5, 0, 0, 0, 0, 0])] });
  it("jumps over stretches where nothing happens", () => {
    expect(tl.advance(0, 100, true)).toBe(9000);
    expect(tl.advance(11_000, 100, true)).toBe(11_100);
    expect(tl.advance(14_450, 100, true)).toBe(49_000);
    expect(tl.advance(60_000, 100, true)).toBe(100_000);
  });
  it("plays every second when asked to, and stops at the end", () => {
    expect(tl.advance(0, 100, false)).toBe(100);
    expect(tl.advance(99_990, 100, false)).toBe(100_000);
  });
  it("lets a game in the Experience Hall run, in which nobody walks, and its end", () => {
    const hall = timeline({ marks: [{ t: 10_000, k: "event", kind: "hall_start", text: "Began color call alone" }, { t: 40_000, k: "event", kind: "hall_end", text: "Finished a game of color call with 30 points" }] as unknown as Mark[] });
    expect(hall.advance(25_000, 100, true)).toBe(25_100);
    expect(hall.advance(47_000, 100, true)).toBe(47_100);
    expect(hall.advance(49_000, 100, true)).toBe(100_000);
  });
  it("never goes back", () => {
    let t = 0;
    for (let i = 0; i < 500; i++) {
      const next = tl.advance(t, 640, true);
      expect(next).toBeGreaterThanOrEqual(t);
      t = next;
    }
    expect(t).toBe(100_000);
  });
});

describe("snags", () => {
  const marks: Mark[] = [
    { t: 1000, k: "click", roomId: "hub", x: 0, z: 0 },
    { t: 2000, k: "blocked", roomId: "hub", x: 1, z: 1 },
    { t: 3000, k: "mine", roomId: "hub" },
    { t: 4000, k: "repeat", roomId: "hub", x: 2, z: 2, n: 3 },
  ];
  const tl = timeline({ marks });
  it("are found forwards and backwards", () => {
    expect(tl.snagAfter(0)?.t).toBe(2000);
    expect(tl.snagAfter(2000)?.t).toBe(4000);
    expect(tl.snagAfter(4000)).toBeNull();
    expect(tl.snagBefore(4000)?.t).toBe(2000);
    expect(tl.snagBefore(2000)).toBeNull();
  });
  it("are listed apart from what the player did", () => {
    expect(eventRows("snags", marks, tl.rooms).map((r) => r.t)).toEqual([2000, 4000]);
    expect(eventRows("did", marks, tl.rooms).map((r) => r.t)).toEqual([3000]);
  });
});

it("rooms are listed even when the log has no arrivals, and an arrival is not listed twice", () => {
  const rooms = [{ roomId: "a", t0: 0, t1: 10 }, { roomId: "b", t0: 10, t1: 20 }];
  const marks: Mark[] = [
    { t: 10, k: "arrive", roomId: "b", x: 0, z: 0, fromRoomId: "a" },
    { t: 15, k: "arrive", roomId: "b", x: 5, z: 5 },
  ];
  expect(eventRows("rooms", marks, rooms)).toEqual([
    { t: 0, text: "Started here", roomId: "a" },
    { t: 10, text: "Entered", roomId: "b" },
    { t: 15, text: "Teleported", roomId: "b" },
  ]);
});

it("clock", () => {
  expect([0, 65_000, 3_845_000].map(clock)).toEqual(["0:00", "1:05", "1:04:05"]);
});

it("knows how often they had seen the end of a game in a row", () => {
  const mark = (t: number, kind: string, game: string): Mark => ({ t, k: "event", kind, text: `A game of ${game}` }) as unknown as Mark;
  const tl = timeline({ marks: [mark(1, "hall_start", "slide"), mark(2, "hall_end", "slide"), mark(3, "hall_start", "blend in"), mark(4, "hall_end", "blend in"), mark(5, "hall_start", "blend in"), mark(6, "hall_end", "blend in"), mark(7, "hall_start", "blend in")] });
  expect([tl.hallEndsBefore("blend-in", 8), tl.hallEndsBefore("blend-in", 5), tl.hallEndsBefore("slide", 8), tl.hallEndsBefore("slide", 2.5)]).toEqual([2, 1, 0, 1]);
});
