import {
  PATH_ARRIVE_EPS,
  poseAlongPathAtTime,
  type PathMoveBounds,
  type PathMovePose,
  type PathWaypoint,
} from "./pathPosition.js";
import { waypointWorldY, type TerrainProps } from "./grid.js";

export type MoveOrderWire = {
  address: string;
  path: PathWaypoint[];
  startX: number;
  startZ: number;
  startAtMs: number;
  speed: number;
  serverNowMs?: number;
  walkId?: number;
};

export type PlaybackPose = { x: number; z: number };

export type PoseHeartbeatPlayerWire = {
  address: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  walkId: number;
  walking: boolean;
  serverNowMs: number;
};

export type PlaybackHold = {
  pose: PlaybackPose;
  path: PathWaypoint[];
  startX: number;
  startZ: number;
  walkId?: number;
};

export function remotePoseFromMoveOrder(args: {
  order: MoveOrderWire;
  startY: number;
  nowMs: number;
  bounds: PathMoveBounds;
  placed: ReadonlyMap<string, TerrainProps>;
}): { pose: PathMovePose; pathRemaining: number } {
  const result = poseAlongPathAtTime({
    startPose: {
      x: args.order.startX,
      y: args.startY,
      z: args.order.startZ,
      vx: 0,
      vz: 0,
    },
    pathQueue: args.order.path.map((w) => ({ ...w })),
    startAtMs: args.order.startAtMs,
    nowMs: args.nowMs,
    bounds: args.bounds,
    waypointY: (layer, gx, gz) => waypointWorldY(layer, gx, gz, args.placed),
    speed: args.order.speed,
  });
  return {
    pose: result.pose,
    pathRemaining: result.pathQueue.length,
  };
}

export function moveOrderPlaybackActive(args: {
  pathRemaining: number;
  pose: PlaybackPose;
  path: PathWaypoint[];
}): boolean {
  if (args.pathRemaining > 0) return true;
  const finalWp = args.path[args.path.length - 1];
  if (!finalWp) return false;
  return (
    Math.hypot(args.pose.x - finalWp.x, args.pose.z - finalWp.z) >
    PATH_ARRIVE_EPS
  );
}

/** True when Path Playback has reached the walk destination and the order can drop. */
export function moveOrderPlaybackFinished(args: {
  pathRemaining: number;
  pose: PlaybackPose;
  path: PathWaypoint[];
  /** Optional click goal tile; when set, drain requires reaching it too. */
  clickGoal?: { x: number; z: number } | null;
}): boolean {
  if (moveOrderPlaybackActive(args)) return false;
  if (args.clickGoal) {
    return (
      Math.hypot(
        args.pose.x - args.clickGoal.x,
        args.pose.z - args.clickGoal.z
      ) <= PATH_ARRIVE_EPS
    );
  }
  return true;
}

/** Map a local sample onto server time using the last stamped `serverNowMs`. */
export function playbackNowMs(args: {
  localNowMs: number;
  serverNowMs?: number;
  recvLocalMs?: number;
}): number {
  if (
    args.serverNowMs == null ||
    !Number.isFinite(args.serverNowMs) ||
    args.recvLocalMs == null ||
    !Number.isFinite(args.recvLocalMs)
  ) {
    return args.localNowMs;
  }
  return args.localNowMs + (args.serverNowMs - args.recvLocalMs);
}

/**
 * Distance left to walk from `from` to the end of the path, measured along the path.
 *
 * `from` is projected onto the polyline (`start` → waypoints) and the remainder is summed
 * from that point. An earlier version allowed a straight jump from `from` to any later
 * waypoint; on a route that loops back near its own start that made the start look almost
 * finished, so every real step forward read as "behind" and Path Playback froze until the
 * walk passed the loop (the avatar then jumped to the end).
 */
export function remainingAlongPath(
  from: PlaybackPose,
  path: PathWaypoint[],
  start?: PlaybackPose | null
): number {
  const pts: PlaybackPose[] = start ? [start, ...path] : [...path];
  if (pts.length === 0) return 0;
  if (pts.length === 1) return Math.hypot(pts[0]!.x - from.x, pts[0]!.z - from.z);
  // tail[i] = path length from pts[i] to the end.
  const tail = new Array<number>(pts.length).fill(0);
  for (let i = pts.length - 2; i >= 0; i--) {
    tail[i] =
      tail[i + 1]! +
      Math.hypot(pts[i + 1]!.x - pts[i]!.x, pts[i + 1]!.z - pts[i]!.z);
  }
  let bestOff = Infinity;
  let bestRemaining = tail[0]!;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len2 = dx * dx + dz * dz;
    let t = 0;
    if (len2 > 1e-12) {
      t = ((from.x - a.x) * dx + (from.z - a.z) * dz) / len2;
      t = Math.max(0, Math.min(1, t));
    }
    const qx = a.x + dx * t;
    const qz = a.z + dz * t;
    const off = Math.hypot(from.x - qx, from.z - qz);
    // Strict `<`: on ties (shared vertices) keep the earlier segment.
    if (off < bestOff - 1e-9) {
      bestOff = off;
      bestRemaining = Math.hypot(b.x - qx, b.z - qz) + tail[i + 1]!;
    }
  }
  return bestRemaining;
}

export function poseIsBehindAlongPath(
  last: PlaybackPose,
  candidate: PlaybackPose,
  path: PathWaypoint[],
  eps = PATH_ARRIVE_EPS,
  start?: PlaybackPose | null
): boolean {
  return (
    remainingAlongPath(candidate, path, start) >
    remainingAlongPath(last, path, start) + eps
  );
}

export function shouldAdoptSnapshotPose(args: {
  playbackActive: boolean;
  behind: boolean;
  intentionalSnap: boolean;
  walkIdChanged?: boolean;
  walkingFlag?: boolean;
}): boolean {
  if (args.walkIdChanged) return true;
  // Lagged walking=false after Path Playback has already drained must not rewind
  // the visual (camera follows selfMesh). Mid-walk abort still snaps when behind.
  if (args.walkingFlag === false) {
    if (args.behind && !args.playbackActive) return false;
    return true;
  }
  if (args.intentionalSnap) return true;
  if (args.playbackActive) return false;
  if (args.behind) return false;
  return true;
}

export type PlaybackWalkIdentity = Pick<
  MoveOrderWire,
  "path" | "startX" | "startZ" | "walkId"
>;

export function walkIdIncreased(
  lastWalkId: number | undefined,
  nextWalkId: number | undefined
): boolean {
  if (nextWalkId == null || lastWalkId == null) return false;
  return nextWalkId > lastWalkId;
}

/** Same walk session (redirect/reissue), not a new click-to-walk. */
export function playbackSameWalk(
  last: PlaybackHold | null | undefined,
  order: PlaybackWalkIdentity
): boolean {
  if (!last) return false;
  if (last.walkId != null && order.walkId != null) {
    return last.walkId === order.walkId;
  }
  if (last.startX !== order.startX || last.startZ !== order.startZ) return false;
  if (last.path.length !== order.path.length) return false;
  for (let i = 0; i < last.path.length; i++) {
    const a = last.path[i]!;
    const b = order.path[i]!;
    if (a.x !== b.x || a.z !== b.z || a.layer !== b.layer) return false;
  }
  return true;
}

export function shouldAdvancePlaybackSample(args: {
  last: PlaybackHold | null | undefined;
  candidatePose: PlaybackPose;
  order: PlaybackWalkIdentity;
}): boolean {
  if (!args.last) return true;
  if (!playbackSameWalk(args.last, args.order)) return true;
  return !poseIsBehindAlongPath(
    args.last.pose,
    args.candidatePose,
    args.order.path,
    PATH_ARRIVE_EPS,
    { x: args.order.startX, z: args.order.startZ }
  );
}

export function shouldAdoptReplacementMoveOrder(args: {
  last: PlaybackHold | null | undefined;
  candidatePose: PlaybackPose;
  order: PlaybackWalkIdentity;
}): boolean {
  if (!args.last) return true;
  if (walkIdIncreased(args.last.walkId, args.order.walkId)) return true;
  return !poseIsBehindAlongPath(
    args.last.pose,
    args.candidatePose,
    args.last.path,
    PATH_ARRIVE_EPS,
    { x: args.last.startX, z: args.last.startZ }
  );
}
