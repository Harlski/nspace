import assert from "node:assert/strict";
import { describe, expect, it } from "vitest";
import {
  moveOrderPlaybackActive,
  moveOrderPlaybackFinished,
  PlaybackClock,
  playbackSameWalk,
  remotePoseFromMoveOrder,
  remainingAlongPath,
  shouldAdvancePlaybackSample,
  shouldAdoptReplacementMoveOrder,
  shouldAdoptSnapshotPose,
  type MoveOrderWire,
  type PlaybackHold,
} from "./moveOrderPlayback.js";

const OPEN_BOUNDS = {
  minX: -1000,
  maxX: 1000,
  minZ: -1000,
  maxZ: 1000,
};

const EMPTY_PLACED = new Map();

describe("remotePoseFromMoveOrder", () => {
  it("walks a straight segment from server-owned startAtMs", () => {
    const order: MoveOrderWire = {
      address: "NQ97 TEST",
      path: [{ x: 5, z: 0, layer: 0 }],
      startX: 0,
      startZ: 0,
      startAtMs: 1_000_000,
      speed: 5,
    };

    const mid = remotePoseFromMoveOrder({
      order,
      startY: 0,
      nowMs: order.startAtMs + 500,
      bounds: OPEN_BOUNDS,
      placed: EMPTY_PLACED,
    });
    assert.ok(mid.pose.x > 2 && mid.pose.x < 3);
    assert.equal(mid.pathRemaining, 1);

    const done = remotePoseFromMoveOrder({
      order,
      startY: 0,
      nowMs: order.startAtMs + 1100,
      bounds: OPEN_BOUNDS,
      placed: EMPTY_PLACED,
    });
    expect(done.pathRemaining).toBe(0);
    assert.ok(Math.abs(done.pose.x - 5) <= 0.05);
  });

  it("reports playback active until the path queue is drained", () => {
    expect(
      moveOrderPlaybackActive({
        pathRemaining: 1,
        pose: { x: 0, z: 0 },
        path: [{ x: 5, z: 0, layer: 0 }],
      })
    ).toBe(true);
    expect(
      moveOrderPlaybackFinished({
        pathRemaining: 0,
        pose: { x: 5, z: 0 },
        path: [{ x: 5, z: 0, layer: 0 }],
      })
    ).toBe(true);
  });

  it("keeps playback active after an intermediate waypoint when the queue drains early", () => {
    const path = [
      { x: 1, z: 0, layer: 0 },
      { x: 2, z: 0, layer: 0 },
    ];
    expect(
      moveOrderPlaybackActive({
        pathRemaining: 0,
        pose: { x: 1, z: 0 },
        path,
      })
    ).toBe(true);
    expect(
      moveOrderPlaybackFinished({
        pathRemaining: 0,
        pose: { x: 1, z: 0 },
        path,
      })
    ).toBe(false);
  });

  it("walks a single straight-line pitch waypoint", () => {
    const order: MoveOrderWire = {
      address: "NQ97 TEST",
      path: [{ x: 8, z: 3, layer: 0 }],
      startX: 0,
      startZ: 0,
      startAtMs: 2_000_000,
      speed: 5,
    };
    const mid = remotePoseFromMoveOrder({
      order,
      startY: 0,
      nowMs: order.startAtMs + 800,
      bounds: OPEN_BOUNDS,
      placed: EMPTY_PLACED,
    });
    assert.ok(mid.pathRemaining === 1);
    assert.ok(Math.hypot(mid.pose.x, mid.pose.z) > 3);
  });
});

describe("shouldAdoptSnapshotPose", () => {
  it("holds last playback after drain when the snapshot is behind along the path", () => {
    expect(
      shouldAdoptSnapshotPose({
        playbackActive: false,
        behind: true,
        intentionalSnap: false,
      })
    ).toBe(false);
  });

  it("still snaps on an intentional jump", () => {
    expect(
      shouldAdoptSnapshotPose({
        playbackActive: false,
        behind: false,
        intentionalSnap: true,
      })
    ).toBe(true);
  });

  it("does not let snapshots own pose while Path Playback is active", () => {
    expect(
      shouldAdoptSnapshotPose({
        playbackActive: true,
        behind: false,
        intentionalSnap: false,
      })
    ).toBe(false);
  });

  it("treats mid-walk walking=false as an implicit abort even when behind", () => {
    expect(
      shouldAdoptSnapshotPose({
        playbackActive: true,
        behind: true,
        intentionalSnap: false,
        walkingFlag: false,
      })
    ).toBe(true);
  });

  it("does not rewind after drain on a lagged walking=false that is behind", () => {
    expect(
      shouldAdoptSnapshotPose({
        playbackActive: false,
        behind: true,
        intentionalSnap: false,
        walkingFlag: false,
      })
    ).toBe(false);
  });

  it("treats an increased walkId as forward catch-up", () => {
    expect(
      shouldAdoptSnapshotPose({
        playbackActive: true,
        behind: true,
        intentionalSnap: false,
        walkIdChanged: true,
      })
    ).toBe(true);
  });
});

describe("Path Playback walk identity", () => {
  const hold: PlaybackHold = {
    pose: { x: 10, z: 0 },
    path: [{ x: 15, z: 0, layer: 0 }],
    startX: 0,
    startZ: 0,
    walkId: 1,
  };
  const sameOrder: MoveOrderWire = {
    address: "NQ97 TEST",
    path: [{ x: 15, z: 0, layer: 0 }],
    startX: 0,
    startZ: 0,
    startAtMs: 1,
    speed: 5,
    walkId: 1,
  };
  const newOrder: MoveOrderWire = {
    address: "NQ97 TEST",
    path: [{ x: 0, z: 5, layer: 0 }],
    startX: 10,
    startZ: 0,
    startAtMs: 2,
    speed: 5,
    walkId: 2,
  };

  it("recognizes same walk vs a new redirect", () => {
    expect(playbackSameWalk(hold, sameOrder)).toBe(true);
    expect(playbackSameWalk(hold, newOrder)).toBe(false);
  });

  it("accepts a new walk even when the last hold is ahead on the old path", () => {
    expect(
      shouldAdoptReplacementMoveOrder({
        last: hold,
        candidatePose: { x: 10, z: 0 },
        order: newOrder,
      })
    ).toBe(true);
  });

  it("advances samples on a new walk using the new path geometry", () => {
    expect(
      shouldAdvancePlaybackSample({
        last: hold,
        candidatePose: { x: 10, z: 1 },
        order: newOrder,
      })
    ).toBe(true);
  });

  it("still rejects a stale reissue behind the hold on the same walk", () => {
    expect(
      shouldAdoptReplacementMoveOrder({
        last: hold,
        candidatePose: { x: 0, z: 0 },
        order: sameOrder,
      })
    ).toBe(false);
  });

  it("adopts a reverse click when walkId increases even if the pose is behind on the old path", () => {
    expect(
      shouldAdoptReplacementMoveOrder({
        last: hold,
        candidatePose: { x: 0, z: 0 },
        order: { ...newOrder, startX: 0, startZ: 0, walkId: 2 },
      })
    ).toBe(true);
  });
});

describe("multi-waypoint Path Playback", () => {
  const OPEN = {
    minX: -1000,
    maxX: 1000,
    minZ: -1000,
    maxZ: 1000,
  };
  const EMPTY = new Map();

  it("walks two straight tiles without stalling after the first waypoint", () => {
    const order: MoveOrderWire = {
      address: "NQ97 TEST",
      path: [
        { x: 1, z: 0, layer: 0 },
        { x: 2, z: 0, layer: 0 },
      ],
      startX: 0,
      startZ: 0,
      startAtMs: 1_000_000,
      speed: 5,
    };
    let hold: PlaybackHold | null = null;
    let target = { x: 0, z: 0 };
    const xs: number[] = [];
    for (let dt = 0; dt <= 500; dt += 25) {
      const { pose, pathRemaining } = remotePoseFromMoveOrder({
        order,
        startY: 0,
        nowMs: order.startAtMs + dt,
        bounds: OPEN,
        placed: EMPTY,
      });
      const candidate = { x: pose.x, z: pose.z };
      if (
        shouldAdvancePlaybackSample({
          last: hold,
          candidatePose: candidate,
          order,
        })
      ) {
        target = candidate;
        hold = {
          pose: candidate,
          path: order.path,
          startX: order.startX,
          startZ: order.startZ,
        };
      }
      xs.push(target.x);
    }
    for (let i = 1; i < xs.length; i++) {
      expect(xs[i]! + 1e-6).toBeGreaterThanOrEqual(xs[i - 1]!);
    }
    expect(xs[xs.length - 1]!).toBeGreaterThan(1.9);
  });

  it("walks an L-shaped two-tile path without stalling at the corner", () => {
    const order: MoveOrderWire = {
      address: "NQ97 TEST",
      path: [
        { x: 0, z: 1, layer: 0 },
        { x: 1, z: 1, layer: 0 },
      ],
      startX: 0,
      startZ: 0,
      startAtMs: 2_000_000,
      speed: 5,
    };
    let hold: PlaybackHold | null = null;
    let target = { x: 0, z: 0 };
    const progress: number[] = [];
    for (let dt = 0; dt <= 500; dt += 25) {
      const { pose } = remotePoseFromMoveOrder({
        order,
        startY: 0,
        nowMs: order.startAtMs + dt,
        bounds: OPEN,
        placed: EMPTY,
      });
      const candidate = { x: pose.x, z: pose.z };
      if (
        shouldAdvancePlaybackSample({
          last: hold,
          candidatePose: candidate,
          order,
        })
      ) {
        target = candidate;
        hold = {
          pose: candidate,
          path: order.path,
          startX: order.startX,
          startZ: order.startZ,
        };
      }
      progress.push(target.x + target.z);
    }
    for (let i = 1; i < progress.length; i++) {
      expect(progress[i]! + 1e-6).toBeGreaterThanOrEqual(progress[i - 1]!);
    }
    expect(progress[progress.length - 1]!).toBeGreaterThan(1.9);
  });

  it("simulation does not drain the queue before the final waypoint on a two-tile walk", () => {
    const order: MoveOrderWire = {
      address: "NQ97 TEST",
      path: [
        { x: 1, z: 0, layer: 0 },
        { x: 2, z: 0, layer: 0 },
      ],
      startX: 0,
      startZ: 0,
      startAtMs: 1_000_000,
      speed: 5,
    };
    for (let dt = 0; dt < 450; dt += 1) {
      const { pose, pathRemaining } = remotePoseFromMoveOrder({
        order,
        startY: 0,
        nowMs: order.startAtMs + dt,
        bounds: OPEN,
        placed: EMPTY,
      });
      if (pathRemaining === 0) {
        expect(pose.x).toBeGreaterThan(1.9);
        return;
      }
    }
    expect.fail("walk never finished");
  });
});

describe("Path Playback on a route that loops back near its start", () => {
  // Start at (0,0), walk up, across and back down, ending beside the start tile.
  const path = [
    ...[1, 2, 3, 4, 5].map((z) => ({ x: 0, z, layer: 0 as const })),
    ...[1, 2, 3].map((x) => ({ x, z: 5, layer: 0 as const })),
    ...[4, 3, 2, 1, 0].map((z) => ({ x: 3, z, layer: 0 as const })),
    ...[2, 1].map((x) => ({ x, z: 0, layer: 0 as const })),
  ];
  const order = { path, startX: 0, startZ: 0, walkId: 7 };

  it("measures remaining distance along the path, not by shortcut", () => {
    expect(remainingAlongPath({ x: 0, z: 0 }, path, { x: 0, z: 0 })).toBeCloseTo(15);
    expect(remainingAlongPath({ x: 0, z: 2.5 }, path, { x: 0, z: 0 })).toBeCloseTo(12.5);
    expect(remainingAlongPath({ x: 2, z: 0 }, path, { x: 0, z: 0 })).toBeCloseTo(1);
  });

  it("advances every sample instead of freezing after the first step", () => {
    const pts = [{ x: 0, z: 0 }, ...path];
    let last: PlaybackHold | null = null;
    for (let i = 0; i < pts.length - 1; i++) {
      for (const f of [0, 0.25, 0.5, 0.75]) {
        const a = pts[i]!;
        const b = pts[i + 1]!;
        const pose = { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f };
        expect(
          shouldAdvancePlaybackSample({ last, candidatePose: pose, order })
        ).toBe(true);
        last = { pose, path, startX: 0, startZ: 0, walkId: 7 };
      }
    }
  });

  it("still refuses a real step backwards", () => {
    const last: PlaybackHold = {
      pose: { x: 3, z: 3 },
      path,
      startX: 0,
      startZ: 0,
      walkId: 7,
    };
    expect(
      shouldAdvancePlaybackSample({ last, candidatePose: { x: 0, z: 4 }, order })
    ).toBe(false);
  });
});

describe("PlaybackClock", () => {
  /** The server's clock is 1000 s ahead; `lateMs` is how long the message was on its way. */
  const AHEAD = 1_000_000;
  const heard = (clock: PlaybackClock, sentAt: number, lateMs: number): void =>
    clock.note(sentAt + AHEAD, sentAt + lateMs);
  /** One message every 200 ms, 100 ms on its way, for the first 5 s. */
  function settled(): PlaybackClock {
    const clock = new PlaybackClock();
    for (let t = 0; t < 5000; t += 200) heard(clock, t, 100);
    return clock;
  }

  it("is the local clock until the server has said something", () => {
    expect(new PlaybackClock().now(5000)).toBe(5000);
  });

  it("does not stop or rush when one message is held up", () => {
    const clock = settled();
    expect(clock.now(5100)).toBe(5000 + AHEAD);
    heard(clock, 5200, 700);
    expect(clock.now(5900)).toBe(5800 + AHEAD);
    heard(clock, 5850, 100);
    expect(clock.now(5950)).toBe(5850 + AHEAD);
  });

  it("follows a connection that stays slower, evenly and never backwards", () => {
    const clock = settled();
    let last = clock.now(5000);
    for (let t = 5000; t < 25_000; t += 50) {
      if (t % 200 === 0) heard(clock, t - 400, 400);
      const now = clock.now(t);
      if (t > 5000) {
        expect(now - last).toBeGreaterThanOrEqual(45);
        expect(now - last).toBeLessThanOrEqual(55);
      }
      last = now;
    }
    expect(last).toBe(24_950 - 400 + AHEAD);
  });

  it("corrects a first message that waited behind the room's download at once", () => {
    const clock = new PlaybackClock();
    heard(clock, 0, 1200);
    expect(clock.now(1200)).toBe(AHEAD);
    heard(clock, 1300, 100);
    expect(clock.now(1400)).toBe(1300 + AHEAD);
  });

  it("goes over to another clock at once", () => {
    const clock = settled();
    clock.note(9_000_000, 6000);
    expect(clock.now(6000)).toBe(9_000_000);
  });
});
