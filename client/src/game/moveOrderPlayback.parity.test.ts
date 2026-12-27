import { describe, expect, it, vi } from "vitest";
import { waypointWorldY, type TerrainProps } from "./grid.js";
import {
  poseIsBehindAlongPath,
  remainingAlongPath,
  remotePoseFromMoveOrder,
  shouldAdvancePlaybackSample,
  type MoveOrderWire,
  type PlaybackBlocks,
  type PlaybackHold,
  type PlaybackPose,
} from "./moveOrderPlayback.js";
import { PATH_ARRIVE_EPS, poseAlongPathAtTime, type PathWaypoint } from "./pathPosition.js";
import { PlacedObjectMap } from "./placedObjectMap.js";

/**
 * Walk playback keeps its progress between frames. Everyone must still be drawn exactly where
 * replaying the whole order from its start puts them, which is what the server computes. These
 * tests compare every sample with that replay, bit for bit.
 */

const BOUNDS = { minX: -40, maxX: 40, minZ: -40, maxZ: 40 };
const STEPS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]] as const;

/** Seeded, so a failure can be run again. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function replay(order: MoveOrderWire, startY: number, nowMs: number, placed: PlaybackBlocks, bounds = BOUNDS) {
  const r = poseAlongPathAtTime({
    startPose: { x: order.startX, y: startY, z: order.startZ, vx: 0, vz: 0 },
    pathQueue: order.path,
    startAtMs: order.startAtMs,
    nowMs,
    bounds,
    waypointY: (layer, x, z) => waypointWorldY(layer, x, z, placed),
    speed: order.speed,
  });
  return { pose: r.pose, pathRemaining: r.pathQueue.length };
}

/** `remainingAlongPath` before path lengths were kept. */
function measureRemaining(from: PlaybackPose, path: PathWaypoint[], start: PlaybackPose | null): number {
  const pts: PlaybackPose[] = start ? [start, ...path] : [...path];
  if (pts.length === 0) return 0;
  if (pts.length === 1) return Math.hypot(pts[0]!.x - from.x, pts[0]!.z - from.z);
  const tail = new Array<number>(pts.length).fill(0);
  for (let i = pts.length - 2; i >= 0; i--) {
    tail[i] = tail[i + 1]! + Math.hypot(pts[i + 1]!.x - pts[i]!.x, pts[i + 1]!.z - pts[i]!.z);
  }
  let bestOff = Infinity;
  let best = tail[0]!;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len2 = dx * dx + dz * dz;
    let t = 0;
    if (len2 > 1e-12) t = Math.max(0, Math.min(1, ((from.x - a.x) * dx + (from.z - a.z) * dz) / len2));
    const qx = a.x + dx * t;
    const qz = a.z + dz * t;
    const off = Math.hypot(from.x - qx, from.z - qz);
    if (off < bestOff - 1e-9) {
      bestOff = off;
      best = Math.hypot(b.x - qx, b.z - qz) + tail[i + 1]!;
    }
  }
  return best;
}

function randomOrder(rand: () => number, startAtMs: number, integerClock: boolean): MoveOrderWire {
  let x = Math.floor(rand() * 20) - 10;
  let z = Math.floor(rand() * 20) - 10;
  const startX = x + rand() - 0.5;
  const startZ = z + rand() - 0.5;
  const path: PathWaypoint[] = [];
  const n = 1 + Math.floor(rand() * 45);
  for (let i = 0; i < n; i++) {
    const [dx, dz] = STEPS[Math.floor(rand() * STEPS.length)]!;
    x += dx;
    z += dz;
    path.push({ x, z, layer: rand() < 0.3 ? 1 : 0 });
  }
  return {
    address: "NQ97 TEST",
    path,
    startX,
    startZ,
    startAtMs: integerClock ? startAtMs : startAtMs + rand(),
    speed: rand() < 0.8 ? 5 : 3.7,
    walkId: Math.floor(rand() * 1000),
  };
}

const block = (rand: () => number): TerrainProps =>
  ({ passable: rand() < 0.1, half: rand() < 0.3, quarter: rand() < 0.2, ramp: rand() < 0.1 }) as TerrainProps;

/** Many random walks: on a busy machine they can take longer than the default 5 s. */
vi.setConfig({ testTimeout: 60_000 });

describe("walk playback matches a full replay", () => {
  it("on every frame, through block edits, clock corrections and new bounds", () => {
    let samples = 0;
    for (let seed = 1; seed <= 250; seed++) {
      const rand = rng(seed);
      const placed = new PlacedObjectMap<TerrainProps>() as PlacedObjectMap<TerrainProps> & PlaybackBlocks;
      const order = randomOrder(rand, 1_000_000, seed % 2 === 0);
      let bounds = BOUNDS;
      const startY = rand() < 0.3 ? 0.82 : 0;
      let now = order.startAtMs - 60;
      const end = order.startAtMs + order.path.length * 420;
      while (now < end) {
        now += seed % 2 === 0 ? 1 + Math.floor(rand() * 40) : rand() * 40;
        const r = rand();
        const w = order.path[Math.floor(rand() * order.path.length)]!;
        // Someone builds or removes a block on the route, ahead of or behind the walker.
        if (r < 0.03) placed.set(`${w.x},${w.z},0`, block(rand));
        else if (r < 0.045) placed.delete(`${w.x},${w.z},0`);
        // A server time stamp moves the playback clock, forwards or back.
        else if (r < 0.065) now += Math.floor((rand() - 0.5) * 600);
        else if (r < 0.07) bounds = { ...BOUNDS, maxX: 5 + Math.floor(rand() * 35) };
        // The tab was in the background.
        else if (r < 0.075) now += 3000;
        const got = remotePoseFromMoveOrder({ order, startY, nowMs: now, bounds, placed });
        const want = replay(order, startY, now, placed, bounds);
        if (JSON.stringify(got) !== JSON.stringify(want)) {
          expect({ seed, now, ...got }).toEqual({ seed, now, ...want });
        }
        samples++;
      }
    }
    expect(samples).toBeGreaterThan(50_000);
  });

  it("when the same player is redirected mid-walk", () => {
    const rand = rng(77);
    const placed = new PlacedObjectMap<TerrainProps>() as PlacedObjectMap<TerrainProps> & PlaybackBlocks;
    let now = 1_000_000;
    let order = randomOrder(rand, now, true);
    for (let i = 0; i < 4000; i++) {
      now += 16;
      if (rand() < 0.02) {
        const at = remotePoseFromMoveOrder({ order, startY: 0, nowMs: now, bounds: BOUNDS, placed }).pose;
        order = { ...randomOrder(rand, now, true), startX: at.x, startZ: at.z };
      }
      expect(remotePoseFromMoveOrder({ order, startY: 0, nowMs: now, bounds: BOUNDS, placed })).toEqual(
        replay(order, 0, now, placed)
      );
    }
  });

  it("when an order is changed in place, or blocks come in a plain Map", () => {
    const placed = new Map<string, TerrainProps>();
    const order = randomOrder(rng(5), 0, true);
    const check = (nowMs: number, startY = 0) =>
      expect(remotePoseFromMoveOrder({ order, startY, nowMs, bounds: BOUNDS, placed })).toEqual(
        replay(order, startY, nowMs, placed)
      );
    check(700);
    placed.set(`${order.path[0]!.x},${order.path[0]!.z},0`, { passable: false, half: false, quarter: false } as TerrainProps);
    check(900);
    order.startX += 0.25;
    check(1000);
    order.startAtMs += 300;
    check(1400);
    order.speed = 4;
    check(1500, 0.41);
    order.path = order.path.slice(0, 3);
    check(1600, 0.41);
  });

  it("does not give one sample's pose to the next caller to edit", () => {
    const order = randomOrder(rng(9), 0, true);
    const placed = new PlacedObjectMap<TerrainProps>() as PlacedObjectMap<TerrainProps> & PlaybackBlocks;
    const a = remotePoseFromMoveOrder({ order, startY: 0, nowMs: 400, bounds: BOUNDS, placed });
    a.pose.x = 999;
    expect(remotePoseFromMoveOrder({ order, startY: 0, nowMs: 400, bounds: BOUNDS, placed })).toEqual(
      replay(order, 0, 400, placed)
    );
  });
});

describe("distance along the path matches measuring it afresh", () => {
  it("for poses on, off and between the segments, with and without a start", () => {
    for (let seed = 1; seed <= 300; seed++) {
      const rand = rng(seed);
      const o = randomOrder(rand, 0, true);
      const start = { x: o.startX, z: o.startZ };
      for (let i = 0; i < 60; i++) {
        const w = o.path[Math.floor(rand() * o.path.length)]!;
        const spread = i % 3 === 0 ? 0 : i % 3 === 1 ? 1 : 12;
        const from = { x: w.x + (rand() - 0.5) * spread, z: w.z + (rand() - 0.5) * spread };
        for (const s of [start, null]) {
          expect(remainingAlongPath(from, o.path, s)).toBe(measureRemaining(from, o.path, s));
        }
      }
    }
    expect(remainingAlongPath({ x: 1, z: 1 }, [])).toBe(0);
  });

  it("so each frame takes the same decision to move on or hold still", () => {
    let held = 0;
    let moved = 0;
    for (let seed = 1; seed <= 150; seed++) {
      const rand = rng(seed);
      const placed = new PlacedObjectMap<TerrainProps>() as PlacedObjectMap<TerrainProps> & PlaybackBlocks;
      const order = randomOrder(rand, 0, true);
      const start = { x: order.startX, z: order.startZ };
      let last: PlaybackHold | null = null;
      for (let now = 0; now < order.path.length * 300; now += 16) {
        // Late time stamps pull the clock back now and then.
        const at = rand() < 0.1 ? now - rand() * 400 : now;
        const { pose } = remotePoseFromMoveOrder({ order, startY: 0, nowMs: at, bounds: BOUNDS, placed });
        const candidate = { x: pose.x, z: pose.z };
        const go = shouldAdvancePlaybackSample({ last, candidatePose: candidate, order });
        const want: boolean =
          !last ||
          !(measureRemaining(candidate, order.path, start) >
            measureRemaining(last.pose, order.path, start) + PATH_ARRIVE_EPS);
        expect(go).toBe(want);
        if (last) expect(poseIsBehindAlongPath(last.pose, candidate, order.path, PATH_ARRIVE_EPS, start)).toBe(!want);
        if (go) {
          moved++;
          last = { pose: candidate, path: order.path, startX: order.startX, startZ: order.startZ, walkId: order.walkId };
        } else held++;
      }
    }
    expect(moved).toBeGreaterThan(10_000);
    expect(held).toBeGreaterThan(100);
  });
});
