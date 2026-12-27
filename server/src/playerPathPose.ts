import {
  DEFAULT_PATH_MOVE_SPEED,
  DEFAULT_PATH_TICK_MS,
  poseAlongPathAtTime,
  type PathMoveBounds,
  type PathMovePose,
  type PathTileCrossing,
  type PathWaypoint,
  type WaypointYFn,
} from "./pathPosition.js";
import { MOVE_ORDER_BROADCAST } from "./moveOrderBroadcast.js";

/**
 * Analytic path pose for gameplay authority while move-order rollout is active.
 *
 * Consumed from `rooms.ts` via `playerPoseNow`, range/adjacency helpers, and
 * optional tick skip ({@link ANALYTIC_PATH_SKIP_STEPPING}).
 *
 * Call sites: World Cup ball kicks, teleporter tile, gate auto-walk, block claims,
 * build/mine/floor range checks. Tile-walked achievements and canvas claims use
 * tick `arrivedTiles` (stepped or analytic when skip-stepping is on).
 *
 * Still stepped: NPC fake players, worldcup pitch free-move.
 */

/** Active path session: immutable start state for analytic pose at `nowMs`. */
export type ConnPathMoveState = {
  startAtMs: number;
  startPose: PathMovePose;
  /** Waypoints at path start (matches conn.pathQueue when the walk began). */
  pathQueue: PathWaypoint[];
  /** Count of {@link PathTileCrossing} already emitted to achievements / canvas. */
  tilesEmitted: number;
  /** Path Playback speed for this walk (defaults to {@link DEFAULT_PATH_MOVE_SPEED}). */
  speed?: number;
  /** Where the walk had got to when it was last read; see {@link resolveConnPathMoveAt}. */
  cursor?: PathCursor;
};

/** A walk after a number of whole ticks, with everything outside the walk that those ticks used. */
type PathCursor = {
  ticks: number;
  pose: PathMovePose;
  pathQueue: PathWaypoint[];
  arrivedTiles: PathTileCrossing[];
  tickMs: number;
  speed: number;
  bounds: PathMoveBounds;
  /** Height of each waypoint reached so far, and of the one being walked to. */
  waypointYs: number[];
};

/**
 * When on, grid path walkers skip per-tick `advanceAlongPathHuman` and rely on analytic pose
 * (requires {@link ConnPathMoveState} on active walks). Rollout ties to move-order broadcast.
 */
export const ANALYTIC_PATH_SKIP_STEPPING =
  process.env.ANALYTIC_PATH_SKIP_STEPPING === "1" || MOVE_ORDER_BROADCAST;

export function snapshotPathMoveBegin(args: {
  player: { x: number; y: number; z: number; vx: number; vz: number };
  pathQueue: PathWaypoint[];
  startAtMs: number;
  speed?: number;
}): ConnPathMoveState | null {
  if (args.pathQueue.length === 0) return null;
  return {
    startAtMs: args.startAtMs,
    startPose: {
      x: args.player.x,
      y: args.player.y,
      z: args.player.z,
      vx: args.player.vx,
      vz: args.player.vz,
    },
    pathQueue: args.pathQueue.map((w) => ({ ...w })),
    tilesEmitted: 0,
    speed: args.speed,
  };
}

function cursorStillHolds(
  cursor: PathCursor,
  path: readonly PathWaypoint[],
  now: Pick<PathCursor, "ticks" | "tickMs" | "speed" | "bounds">,
  waypointY: WaypointYFn
): boolean {
  const { bounds } = cursor;
  return (
    cursor.ticks <= now.ticks &&
    cursor.tickMs === now.tickMs &&
    cursor.speed === now.speed &&
    bounds.minX === now.bounds.minX &&
    bounds.maxX === now.bounds.maxX &&
    bounds.minZ === now.bounds.minZ &&
    bounds.maxZ === now.bounds.maxZ &&
    cursor.waypointYs.every((y, i) => y === waypointY(path[i]!.layer, path[i]!.x, path[i]!.z))
  );
}

/**
 * Pose of the walk at `nowMs`, exactly as {@link poseAlongPathAtTime} from its start gives it.
 * Goes on from the last read, so the cost does not grow with the distance walked. When the bounds
 * or a block under the walked part changed since, the walk is replayed from the start.
 */
export function resolveConnPathMoveAt(args: {
  state: ConnPathMoveState;
  nowMs: number;
  bounds: PathMoveBounds;
  waypointY: WaypointYFn;
  speed?: number;
  tickMs?: number;
}): {
  pose: PathMovePose;
  pathQueue: PathWaypoint[];
  arrivedTiles: PathTileCrossing[];
} {
  const { state, bounds, waypointY } = args;
  const speed = args.speed ?? state.speed ?? DEFAULT_PATH_MOVE_SPEED;
  const tickMs = args.tickMs ?? DEFAULT_PATH_TICK_MS;
  const elapsedMs = Math.max(0, args.nowMs - state.startAtMs);
  const ticks = Math.floor(elapsedMs / tickMs);
  const walkOn = (
    from: { pose: PathMovePose; pathQueue: PathWaypoint[] },
    ms: number
  ): ReturnType<typeof poseAlongPathAtTime> =>
    poseAlongPathAtTime({
      startPose: from.pose,
      pathQueue: from.pathQueue,
      startAtMs: 0,
      nowMs: ms,
      bounds,
      waypointY,
      speed,
      tickMs,
    });

  let cursor = state.cursor;
  if (!cursor || !cursorStillHolds(cursor, state.pathQueue, { ticks, tickMs, speed, bounds }, waypointY)) {
    cursor = {
      ticks: 0,
      pose: state.startPose,
      pathQueue: state.pathQueue,
      arrivedTiles: [],
      tickMs,
      speed,
      bounds: { ...bounds },
      waypointYs: [],
    };
    state.cursor = cursor;
  }
  if (cursor.ticks < ticks) {
    const next = walkOn(cursor, (ticks - cursor.ticks) * tickMs);
    cursor.ticks = ticks;
    cursor.pose = next.pose;
    cursor.pathQueue = next.pathQueue;
    cursor.arrivedTiles.push(...next.arrivedTiles);
    const reached = state.pathQueue.length - next.pathQueue.length;
    for (const w of state.pathQueue.slice(cursor.waypointYs.length, reached + 1)) {
      cursor.waypointYs.push(waypointY(w.layer, w.x, w.z));
    }
  }
  const now = walkOn(cursor, elapsedMs - ticks * tickMs);
  return { ...now, arrivedTiles: [...cursor.arrivedTiles, ...now.arrivedTiles] };
}

/** Pose at `nowMs` for gameplay authority (ball kick, range checks, teleporter tile, …). */
export function gameplayPoseFromConn(args: {
  player: { x: number; y: number; z: number; vx: number; vz: number };
  pathQueue: PathWaypoint[];
  pathMove: ConnPathMoveState | null | undefined;
  nowMs: number;
  bounds: PathMoveBounds;
  waypointY: WaypointYFn;
}): PathMovePose {
  if (!args.pathMove || args.pathQueue.length === 0) {
    return {
      x: args.player.x,
      y: args.player.y,
      z: args.player.z,
      vx: args.player.vx,
      vz: args.player.vz,
    };
  }
  return resolveConnPathMoveAt({
    state: args.pathMove,
    nowMs: args.nowMs,
    bounds: args.bounds,
    waypointY: args.waypointY,
  }).pose;
}

export function applyPoseToPlayer(
  player: { x: number; y: number; z: number; vx: number; vz: number },
  pose: PathMovePose
): void {
  player.x = pose.x;
  player.y = pose.y;
  player.z = pose.z;
  player.vx = pose.vx;
  player.vz = pose.vz;
}

/** Copy analytic pose onto an outgoing player snapshot without mutating `conn.player`. */
export function overlayGameplayPose<
  T extends { x: number; y: number; z: number; vx: number; vz: number },
>(player: T, pose: PathMovePose): T {
  return {
    ...player,
    x: pose.x,
    y: pose.y,
    z: pose.z,
    vx: pose.vx,
    vz: pose.vz,
  };
}

/** Wire `moveOrder` start xz from analytic pose, never lagged `conn.player`. */
export function moveOrderStartFromGameplay(
  args: Parameters<typeof gameplayPoseFromConn>[0]
): { startX: number; startZ: number } {
  const pose = gameplayPoseFromConn(args);
  return { startX: pose.x, startZ: pose.z };
}

/**
 * Apply analytic path pose to live player state; returns tile crossings not yet emitted.
 * Used when {@link ANALYTIC_PATH_SKIP_STEPPING} replaces stepped simulation.
 */
export function tickAnalyticPathHuman(args: {
  player: PathMovePose;
  pathQueue: PathWaypoint[];
  pathMove: ConnPathMoveState;
  nowMs: number;
  bounds: PathMoveBounds;
  waypointY: WaypointYFn;
}): {
  changed: boolean;
  arrivedTiles: PathTileCrossing[];
  newArrivedTiles: PathTileCrossing[];
} {
  const resolved = resolveConnPathMoveAt({
    state: args.pathMove,
    nowMs: args.nowMs,
    bounds: args.bounds,
    waypointY: args.waypointY,
  });
  const prevX = args.player.x;
  const prevZ = args.player.z;
  args.player.x = resolved.pose.x;
  args.player.y = resolved.pose.y;
  args.player.z = resolved.pose.z;
  args.player.vx = resolved.pose.vx;
  args.player.vz = resolved.pose.vz;
  args.pathQueue.length = 0;
  args.pathQueue.push(...resolved.pathQueue);
  const newArrivedTiles = resolved.arrivedTiles.slice(args.pathMove.tilesEmitted);
  args.pathMove.tilesEmitted = resolved.arrivedTiles.length;
  if (args.pathQueue.length === 0) {
    args.pathMove.tilesEmitted = 0;
  }
  const changed =
    Math.abs(prevX - args.player.x) > 1e-9 ||
    Math.abs(prevZ - args.player.z) > 1e-9 ||
    args.player.vx !== 0 ||
    args.player.vz !== 0 ||
    newArrivedTiles.length > 0;
  return {
    changed,
    arrivedTiles: resolved.arrivedTiles,
    newArrivedTiles,
  };
}
