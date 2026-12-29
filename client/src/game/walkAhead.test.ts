import { describe, expect, it } from "vitest";
import { sameRoute, WalkAhead, type ServerSelf } from "./walkAhead.js";

const wp = (x: number, z = 0) => ({ x, z, layer: 0 as const });
const east = (from: number, to: number) =>
  Array.from({ length: to - from }, (_, i) => wp(from + 1 + i));
const at = (x: number, z = 0) => ({ x, y: 0, z });
const FRAME_MS = 10;

/** An avatar at 0 and a server that is told about the click `lateMs` later. */
function walker() {
  const ahead = new WalkAhead(() => ({
    bounds: { minX: -50, maxX: 50, minZ: -50, maxZ: 50 },
    placed: new Map(),
  }));
  const server: ServerSelf = { pose: at(0), walking: false, walk: null };
  let now = 1000;
  let shown = at(0);
  let biggest = 0;
  const run = (ms: number, each: () => void = () => {}) => {
    for (let t = 0; t < ms; t += FRAME_MS) {
      now += FRAME_MS;
      each();
      if (!ahead.active) continue;
      const p = ahead.step(server, now);
      biggest = Math.max(biggest, Math.hypot(p.x - shown.x, p.z - shown.z));
      shown = { ...p };
    }
    return shown;
  };
  return {
    ahead,
    server,
    run,
    click: (path: ReturnType<typeof east>, seq = 1) =>
      ahead.start({ address: "me", path, speed: 5 }, shown, seq, now),
    answer: (walkId?: number, seq = 1) => ahead.answer({ type: "moveAck", seq, walkId }, server, now),
    /** The longest way the avatar went in one frame. */
    biggest: () => biggest,
  };
}

describe("WalkAhead", () => {
  it("walks before the answer and goes on when the server agrees", () => {
    const w = walker();
    w.click(east(0, 6));
    expect(w.run(400).x).toBeCloseTo(2, 0);
    w.server.walk = { walkId: 7, path: east(0, 6), startX: 0, startZ: 0 };
    w.server.walking = true;
    expect(w.answer(7)).toBe(true);
    expect(w.run(1000).x).toBeCloseTo(6, 0);
    w.server.walking = false;
    w.server.pose = at(6);
    expect(w.run(100).x).toBe(6);
    expect(w.ahead.active).toBe(false);
    expect(w.biggest()).toBeLessThan(0.06);
  });

  it("slides back when the server refuses the click", () => {
    const w = walker();
    w.click(east(0, 6));
    w.run(400);
    expect(w.answer()).toBe(false);
    expect(w.run(600)).toEqual(at(0));
    expect(w.biggest()).toBeLessThan(0.2);
  });

  it("slides over to another route of the server", () => {
    const w = walker();
    w.click(east(0, 4));
    w.run(300);
    const theirs = [wp(0, 1), wp(1, 1), wp(2, 1), wp(3, 1), wp(4, 1), wp(4, 0)];
    w.server.walk = { walkId: 7, path: theirs, startX: 0, startZ: 0 };
    w.server.walking = true;
    w.answer(7);
    expect(w.run(400).z).toBeCloseTo(1, 1);
    expect(w.biggest()).toBeLessThan(0.2);
  });

  it("goes on where the server's route comes closest, when the server has to walk back first", () => {
    const w = walker();
    w.click([wp(0, 1), wp(0, 2), wp(0, 3), wp(0, 4), wp(0, 5)]);
    w.run(500);
    // The click came late: the server walked on to 2 before it turned, and takes another street.
    const theirs = [wp(1), wp(1, 1), wp(1, 2), wp(1, 3), wp(1, 4), wp(1, 5), wp(0, 5)];
    w.server.walk = { walkId: 7, path: theirs, startX: 2, startZ: 0 };
    w.server.walking = true;
    w.answer(7);
    const over = w.run(300);
    expect(over.x).toBeCloseTo(1, 1);
    expect(over.z).toBeGreaterThan(3.5);
    expect(w.biggest()).toBeLessThan(0.12);
  });

  it("goes on at the speed of the server", () => {
    const w = walker();
    w.click(east(0, 8));
    w.run(400);
    w.server.walk = { walkId: 7, path: east(0, 8), startX: 0, startZ: 0, speed: 2.5 };
    w.server.walking = true;
    w.answer(7);
    expect(w.run(1200).x).toBeCloseTo(5, 0);
    expect(w.biggest()).toBeLessThan(0.06);
  });

  it("slides back to where the server stopped the walk on the way", () => {
    const w = walker();
    w.click(east(0, 8));
    w.server.walk = { walkId: 7, path: east(0, 8), startX: 0, startZ: 0 };
    w.server.walking = true;
    w.answer(7);
    w.run(1000);
    w.server.walk = null;
    w.server.walking = false;
    w.server.pose = at(3);
    expect(w.run(600)).toEqual(at(3));
    expect(w.biggest()).toBeLessThan(0.25);
  });

  it("waits after 1.5 seconds without an answer, then goes on from there", () => {
    const w = walker();
    w.click(east(0, 20));
    w.run(1500);
    const waits = w.run(10).x;
    expect(waits).toBeCloseTo(7.5, 0);
    expect(w.run(3000).x).toBe(waits);
    w.server.walk = { walkId: 7, path: east(0, 20), startX: 0, startZ: 0 };
    w.server.walking = true;
    w.answer(7);
    expect(w.run(1000).x).toBeCloseTo(waits + 5, 0);
    expect(w.biggest()).toBeLessThan(0.06);
  });

  it("slides back smoothly from as far ahead as it can be", () => {
    const w = walker();
    w.click(east(0, 20));
    w.run(1600);
    w.answer();
    expect(w.run(900)).toEqual(at(0));
    // 7.5 tiles, at 15 tiles a second at most.
    expect(w.biggest()).toBeLessThan(0.16);
  });

  it("only the answer to the last click counts", () => {
    const w = walker();
    w.click(east(0, 6), 1);
    w.run(200);
    w.click([wp(1), wp(0), wp(-1), wp(-2)], 2);
    w.run(100);
    w.server.walk = { walkId: 7, path: east(0, 6), startX: 0, startZ: 0 };
    w.server.walking = true;
    w.answer(7, 1);
    w.run(500);
    w.server.walk = { walkId: 8, path: [wp(1), wp(0), wp(-1), wp(-2)], startX: 1, startZ: 0 };
    w.answer(8, 2);
    expect(w.run(1000).x).toBe(-2);
    expect(w.biggest()).toBeLessThan(0.06);
  });

  it("forgets everything when the server moves the player elsewhere", () => {
    const w = walker();
    w.click(east(0, 6));
    w.run(200);
    w.ahead.reset();
    expect(w.ahead.active).toBe(false);
    expect(w.answer(7)).toBe(true);
    expect(w.ahead.active).toBe(false);
  });
});

describe("sameRoute", () => {
  const route = (startX: number, ...xs: number[]) => ({ startX, startZ: 0, path: xs.map((x) => wp(x)) });

  it("is the same when one of the two started a little further along it", () => {
    expect(sameRoute(route(0, 1, 2, 3), route(0, 1, 2, 3))).toBe(true);
    expect(sameRoute(route(0, 1, 2, 3), route(1.2, 2, 3))).toBe(true);
    expect(sameRoute(route(1.2, 2, 3), route(0, 1, 2, 3))).toBe(true);
  });

  it("is another one when the way or the goal differs, or it starts elsewhere", () => {
    expect(sameRoute(route(0, 1, 2, 3), route(0, 1, 2))).toBe(false);
    expect(sameRoute(route(0, 1, 2, 3), route(0, 1, 5, 3))).toBe(false);
    expect(sameRoute(route(0, 1, 2, 3), route(8, 3))).toBe(false);
  });
});
