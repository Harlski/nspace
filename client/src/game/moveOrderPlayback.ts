import {
  DEFAULT_PATH_TICK_MS,
  PATH_ARRIVE_EPS,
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

/** Blocks as playback reads them. Without `revision` every sample replays the walk. */
export type PlaybackBlocks = ReadonlyMap<string, TerrainProps> & {
  readonly revision?: number;
};

/** A walk simulated up to a whole number of ticks, so the next frame can go on from there. */
type WalkCursor = {
  path: PathWaypoint[];
  startX: number;
  startY: number;
  startZ: number;
  startAtMs: number;
  speed: number;
  placed: PlaybackBlocks;
  revision: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  ticks: number;
  nextWaypoint: number;
  pose: PathMovePose;
};

const walkCursors = new WeakMap<MoveOrderWire, WalkCursor>();

/**
 * One slice of `stepHumanAlongPath` (pathPosition.ts) that moves an index along the path
 * instead of shifting a copy of it. Keep the arithmetic the same as there: both sides of the
 * connection must land on the same position. Returns the index of the next waypoint.
 */
function stepAlongPathByIndex(
  pose: PathMovePose,
  path: readonly PathWaypoint[],
  nextWaypoint: number,
  dt: number,
  speed: number,
  bounds: PathMoveBounds,
  placed: PlaybackBlocks
): number {
  let i = nextWaypoint;
  while (true) {
    const goal = path[i];
    if (!goal) {
      pose.vx = 0;
      pose.vz = 0;
      return i;
    }
    const gy = waypointWorldY(goal.layer, goal.x, goal.z, placed);
    const dx = goal.x - pose.x;
    const dy = gy - pose.y;
    const dz = goal.z - pose.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (dist < PATH_ARRIVE_EPS) {
      pose.x = goal.x;
      pose.z = goal.z;
      pose.y = gy;
      pose.vx = 0;
      pose.vz = 0;
      i++;
      continue;
    }
    const t = Math.min(1, (speed * dt) / dist);
    pose.x = Math.max(bounds.minX, Math.min(bounds.maxX, pose.x + dx * t));
    pose.y = pose.y + dy * t;
    pose.z = Math.max(bounds.minZ, Math.min(bounds.maxZ, pose.z + dz * t));
    pose.vx = (dx / dist) * speed;
    pose.vz = (dz / dist) * speed;
    return i;
  }
}

/**
 * Where a walk is at `nowMs`: the same position as replaying the whole order from its start
 * in {@link DEFAULT_PATH_TICK_MS} slices (`poseAlongPathAtTime`), which is what the server does.
 *
 * The slices already walked are kept per order, so a frame only adds the newest ones. Anything
 * a replay would see differently starts the walk over: the clock stepping back, a block edit
 * (waypoint heights change the timing), new room bounds, or a changed order.
 */
export function remotePoseFromMoveOrder(args: {
  order: MoveOrderWire;
  startY: number;
  nowMs: number;
  bounds: PathMoveBounds;
  placed: PlaybackBlocks;
}): { pose: PathMovePose; pathRemaining: number } {
  const { order, startY, bounds, placed } = args;
  const { path, speed } = order;
  const elapsed = Math.max(0, args.nowMs - order.startAtMs);
  const revision = placed.revision;

  let c = walkCursors.get(order);
  if (
    !c ||
    revision === undefined ||
    c.revision !== revision ||
    c.placed !== placed ||
    c.ticks * DEFAULT_PATH_TICK_MS > elapsed ||
    c.path !== path ||
    c.startX !== order.startX ||
    c.startY !== startY ||
    c.startZ !== order.startZ ||
    c.startAtMs !== order.startAtMs ||
    c.speed !== speed ||
    c.minX !== bounds.minX ||
    c.maxX !== bounds.maxX ||
    c.minZ !== bounds.minZ ||
    c.maxZ !== bounds.maxZ
  ) {
    c = {
      path,
      startX: order.startX,
      startY,
      startZ: order.startZ,
      startAtMs: order.startAtMs,
      speed,
      placed,
      revision: revision ?? -1,
      minX: bounds.minX,
      maxX: bounds.maxX,
      minZ: bounds.minZ,
      maxZ: bounds.maxZ,
      ticks: 0,
      nextWaypoint: 0,
      pose: { x: order.startX, y: startY, z: order.startZ, vx: 0, vz: 0 },
    };
    walkCursors.set(order, c);
  }
  while (elapsed - c.ticks * DEFAULT_PATH_TICK_MS >= DEFAULT_PATH_TICK_MS) {
    c.nextWaypoint = stepAlongPathByIndex(
      c.pose,
      path,
      c.nextWaypoint,
      DEFAULT_PATH_TICK_MS / 1000,
      speed,
      bounds,
      placed
    );
    c.ticks++;
  }

  // The part-tick up to now is only for this sample: the next one starts from the whole tick.
  const pose = { ...c.pose };
  let nextWaypoint = c.nextWaypoint;
  const restMs = elapsed - c.ticks * DEFAULT_PATH_TICK_MS;
  if (restMs > 0) {
    nextWaypoint = stepAlongPathByIndex(
      pose,
      path,
      nextWaypoint,
      restMs / 1000,
      speed,
      bounds,
      placed
    );
  }
  return { pose, pathRemaining: path.length - nextWaypoint };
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

/** The clock goes by the fastest message of this long. */
const CLOCK_MEMORY_MS = 5_000;
/** A change of the clock is spread over time: it runs this much faster or slower at most. */
const CLOCK_DRIFT = 0.1;
/** Further off than this it is another clock, not a slow message. */
const CLOCK_JUMP_MS = 1500;
/** The first messages of a room wait behind its download: a faster one counts at once. */
const CLOCK_SETTLE_MS = 3000;

/**
 * Server time for Path Playback, from the `serverNowMs` stamps on messages.
 *
 * A message that was held up on the way makes the server's time look earlier than it is. When every
 * stamp sets the clock, all walks stop for as long as that message was late, and then rush. The
 * message that travelled fastest is closest to the truth, so only that one counts.
 */
export class PlaybackClock {
  /** `serverNow - localNow` of recent messages, falling: the first one is the fastest message. */
  private samples: { at: number; offset: number }[] = [];
  private offset: number | null = null;
  private startedAt = 0;
  private movedAt = 0;

  reset(): void {
    this.samples = [];
    this.offset = null;
  }

  note(serverNowMs: number, localNowMs: number): void {
    const offset = serverNowMs - localNowMs;
    while (this.samples.length > 0 && this.samples.at(-1)!.offset <= offset) this.samples.pop();
    this.samples.push({ at: localNowMs, offset });
    while (this.samples[0]!.at < localNowMs - CLOCK_MEMORY_MS) this.samples.shift();
    const target = this.samples[0]!.offset;
    if (this.offset === null) this.startedAt = localNowMs;
    if (
      this.offset === null ||
      localNowMs - this.startedAt < CLOCK_SETTLE_MS ||
      Math.abs(target - this.offset) > CLOCK_JUMP_MS
    ) {
      this.offset = target;
      this.movedAt = localNowMs;
    }
  }

  /** Server time now; the local time before the first stamp. */
  now(localNowMs: number): number {
    if (this.offset === null) return localNowMs;
    const most = Math.max(0, localNowMs - this.movedAt) * CLOCK_DRIFT;
    const left = this.samples[0]!.offset - this.offset;
    this.offset += Math.max(-most, Math.min(most, left));
    this.movedAt = Math.max(this.movedAt, localNowMs);
    return localNowMs + this.offset;
  }
}

/** Lengths along one path, plus the last answer (each frame asks again about the last one). */
type PathLengths = {
  /** `null` when the path was measured without a start point. */
  startX: number | null;
  startZ: number | null;
  count: number;
  xs: Float64Array;
  zs: Float64Array;
  /** `tail[i]` = path length from point i to the end. */
  tail: Float64Array;
  lastX: number;
  lastZ: number;
  lastRemaining: number;
};

/** Paths are copied when a move order arrives and never edited afterwards. */
const pathLengths = new WeakMap<PathWaypoint[], PathLengths>();

function measurePath(path: PathWaypoint[], start: PlaybackPose | null): PathLengths {
  const known = pathLengths.get(path);
  if (
    known &&
    known.startX === (start ? start.x : null) &&
    known.startZ === (start ? start.z : null) &&
    known.count === path.length
  ) {
    return known;
  }
  const offset = start ? 1 : 0;
  const n = path.length + offset;
  const xs = new Float64Array(n);
  const zs = new Float64Array(n);
  if (start) {
    xs[0] = start.x;
    zs[0] = start.z;
  }
  path.forEach((w, i) => {
    xs[i + offset] = w.x;
    zs[i + offset] = w.z;
  });
  const tail = new Float64Array(n);
  for (let i = n - 2; i >= 0; i--) {
    tail[i] = tail[i + 1]! + Math.hypot(xs[i + 1]! - xs[i]!, zs[i + 1]! - zs[i]!);
  }
  const lengths: PathLengths = {
    startX: start ? start.x : null,
    startZ: start ? start.z : null,
    count: path.length,
    xs,
    zs,
    tail,
    lastX: NaN,
    lastZ: NaN,
    lastRemaining: 0,
  };
  pathLengths.set(path, lengths);
  return lengths;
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
  const m = measurePath(path, start ?? null);
  const { xs, zs, tail } = m;
  const n = xs.length;
  if (n === 0) return 0;
  if (n === 1) return Math.hypot(xs[0]! - from.x, zs[0]! - from.z);
  if (m.lastX === from.x && m.lastZ === from.z) return m.lastRemaining;
  let bestOff = Infinity;
  // Squared, with room for rounding: skips the exact distance for segments that cannot win.
  let skipAbove = Infinity;
  let bestRemaining = tail[0]!;
  for (let i = 0; i < n - 1; i++) {
    const ax = xs[i]!;
    const az = zs[i]!;
    const bx = xs[i + 1]!;
    const bz = zs[i + 1]!;
    const dx = bx - ax;
    const dz = bz - az;
    const len2 = dx * dx + dz * dz;
    let t = 0;
    if (len2 > 1e-12) {
      t = ((from.x - ax) * dx + (from.z - az) * dz) / len2;
      t = Math.max(0, Math.min(1, t));
    }
    const qx = ax + dx * t;
    const qz = az + dz * t;
    const ox = from.x - qx;
    const oz = from.z - qz;
    if (ox * ox + oz * oz > skipAbove) continue;
    const off = Math.hypot(ox, oz);
    // Strict `<`: on ties (shared vertices) keep the earlier segment.
    if (off < bestOff - 1e-9) {
      bestOff = off;
      skipAbove = off * off * (1 + 1e-9);
      bestRemaining = Math.hypot(bx - qx, bz - qz) + tail[i + 1]!;
    }
  }
  m.lastX = from.x;
  m.lastZ = from.z;
  m.lastRemaining = bestRemaining;
  return bestRemaining;
}

export function poseIsBehindAlongPath(
  last: PlaybackPose,
  candidate: PlaybackPose,
  path: PathWaypoint[],
  eps = PATH_ARRIVE_EPS,
  start?: PlaybackPose | null
): boolean {
  // `last` first: it was the previous frame's candidate, so its answer is still at hand.
  const lastRemaining = remainingAlongPath(last, path, start);
  return remainingAlongPath(candidate, path, start) > lastRemaining + eps;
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
