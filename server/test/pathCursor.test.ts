import assert from "node:assert/strict";
import test from "node:test";

import { poseAlongPathAtTime, type PathWaypoint } from "../src/pathPosition.js";
import {
  gameplayPoseFromConn,
  resolveConnPathMoveAt,
  snapshotPathMoveBegin,
  tickAnalyticPathHuman,
} from "../src/playerPathPose.js";

function seeded(seed: number): () => number {
  let s = seed;
  return () => (s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff;
}

/** A walk over floor and block tops, read the way the room reads it, while the world changes. */
function walkAndCompare(seed: number, worldChanges: boolean): number {
  const rnd = seeded(seed);
  const pathQueue: PathWaypoint[] = [];
  let x = 0;
  let z = 0;
  const length = 1 + Math.floor(rnd() * 60);
  while (pathQueue.length < length) {
    if (rnd() < 0.5) x += rnd() < 0.8 ? 1 : -1;
    else z += rnd() < 0.8 ? 1 : -1;
    pathQueue.push({ x, z, layer: rnd() < 0.4 ? 1 : 0 });
  }
  const heights = new Map<string, number>();
  const waypointY = (layer: 0 | 1, gx: number, gz: number): number =>
    layer === 0 ? 0 : (heights.get(`${gx},${gz}`) ?? 0.82);
  let bounds = { minX: -15, maxX: 60, minZ: -15, maxZ: 60 };
  const player = { x: 0.13, y: 0, z: -0.2, vx: 0, vz: 0 };
  const startAtMs = 1_000_000;
  const speed = 5 * (1 + (seed % 3) * 0.3);
  const pathMove = snapshotPathMoveBegin({ player, pathQueue, startAtMs, speed })!;
  const startPose = { ...player };
  const live = pathQueue.map((w) => ({ ...w }));
  const fresh = (nowMs: number): ReturnType<typeof poseAlongPathAtTime> =>
    poseAlongPathAtTime({ startPose, pathQueue, startAtMs, nowMs, bounds, waypointY, speed });

  let now = startAtMs;
  let tilesSeen = 0;
  let reads = 0;
  while (live.length > 0) {
    if (worldChanges && rnd() < 0.15) {
      const w = pathQueue[Math.floor(rnd() * pathQueue.length)]!;
      heights.set(`${w.x},${w.z}`, [0, 0.41, 0.82][Math.floor(rnd() * 3)]!);
    }
    if (worldChanges && rnd() < 0.02) bounds = { ...bounds, maxX: 10 + Math.floor(rnd() * 50) };
    now += Math.floor(rnd() * 130);
    const want = fresh(now);
    const tick = tickAnalyticPathHuman({ player, pathQueue: live, pathMove, nowMs: now, bounds, waypointY });
    assert.deepEqual(player, want.pose);
    assert.deepEqual(live, want.pathQueue);
    assert.deepEqual(tick.arrivedTiles, want.arrivedTiles);
    assert.deepEqual(tick.newArrivedTiles, want.arrivedTiles.slice(tilesSeen));
    tilesSeen = want.arrivedTiles.length;
    // Snapshots and range checks read a little later; the next tick may then be earlier than that.
    const later = now + Math.floor(rnd() * 70);
    if (live.length > 0) {
      assert.deepEqual(
        gameplayPoseFromConn({ player, pathQueue: live, pathMove, nowMs: later, bounds, waypointY }),
        fresh(later).pose
      );
    }
    if (++reads > 2_000) break; // Bounds that cut the path off: the walk never ends, as before.
  }
  return reads;
}

test("reading a walk step by step gives the same as replaying it from the start", () => {
  let reads = 0;
  for (let seed = 1; seed <= 100; seed++) reads += walkAndCompare(seed, false);
  assert.ok(reads > 1_000);
});

test("the same holds when blocks under the path or the room bounds change on the way", () => {
  for (let seed = 1; seed <= 100; seed++) walkAndCompare(seed, true);
});

test("a tick looks only at new steps, however far the walk is", () => {
  const pathQueue: PathWaypoint[] = Array.from({ length: 200 }, (_, i) => ({ x: i + 1, z: 0, layer: 0 }));
  const player = { x: 0, y: 0, z: 0, vx: 0, vz: 0 };
  const state = snapshotPathMoveBegin({ player, pathQueue, startAtMs: 0 })!;
  let steps = 0;
  // A step reads the height of the waypoint ahead; checking the walked part reads the others.
  const read = (nowMs: number): number => {
    steps = 0;
    const ahead = Math.floor((nowMs / 1000) * 5);
    resolveConnPathMoveAt({
      state,
      nowMs,
      bounds: { minX: -300, maxX: 300, minZ: -300, maxZ: 300 },
      waypointY: (_layer, gx) => (gx >= ahead && steps++, 0),
    });
    return steps;
  };
  for (let t = 50; t < 39_000; t += 50) assert.ok(read(t) <= 6, `${read(t)} at ${t}`);
});
