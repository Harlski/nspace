import {
  remotePoseFromMoveOrder,
  type MoveOrderWire,
  type PlaybackBlocks,
} from "./moveOrderPlayback.js";
import type { PathMoveBounds, PathWaypoint } from "./pathPosition.js";

/** The answer to a `moveTo` with a `seq`, only sent to the player who clicked. */
export type MoveAckWire = {
  type: "moveAck";
  seq: number;
  /** The walk that the click started. Not there: it started none. */
  walkId?: number;
};

/** The avatar stops and waits this long after a click that has no answer. */
const MAX_LEAD_MS = 1500;
/** How far along a walk of the server the avatar can go on from where it is. */
export const SKIP_MAX_MS = 1700;
/** Time to slide over to where the server has the player: longer for the rare long ways. */
const SLIDE_MS = 260;
const SLIDE_MS_PER_TILE = 100;
/** Further than the avatar can be ahead, it was moved by the server and jumps, as at a teleporter. */
const SLIDE_MAX_TILES = 8;
/** The server's walk ended at the goal, not on the way there. */
const AT_GOAL_EPS = 0.1;

type Pose = { x: number; y: number; z: number };
type Route = Pick<MoveOrderWire, "path" | "startX" | "startZ">;

/** The server's word on our own avatar: where it is, and the walk it is on or has just ended. */
export type ServerSelf = {
  pose: Pose;
  walking: boolean;
  walk: (Route & { walkId?: number; speed?: number }) | null;
};

/** The same way to the same goal. One of the two may have started further along it. */
export function sameRoute(a: Route, b: Route): boolean {
  const [long, short] = a.path.length >= b.path.length ? [a, b] : [b, a];
  const skipped = long.path.length - short.path.length;
  const same = (p: PathWaypoint, q: PathWaypoint): boolean =>
    p.x === q.x && p.z === q.z && p.layer === q.layer;
  if (!short.path.every((p, i) => same(p, long.path[i + skipped]!))) return false;
  if (skipped === 0) return true;
  const from = long.path[skipped - 1]!;
  return Math.hypot(from.x - short.startX, from.z - short.startZ) < 1;
}

/**
 * Our own avatar walks on the click, before the server answers.
 *
 * This moves only the picture. The server's place and its walk (`ServerSelf`) go on as if this were
 * not here, and everything the server checks goes by them. The picture leads while the server is on
 * the same walk; whenever it is not, the avatar slides over to the server's place.
 */
export class WalkAhead {
  private walk: (MoveOrderWire & { startY: number }) | null = null;
  /** Clicks without an answer, oldest first. */
  private unanswered: { seq: number; atMs: number }[] = [];
  /** The picture's own time. It stands still while the avatar waits. */
  private clockMs = 0;
  private lastMs = 0;
  private slide: (Pose & { atMs: number; ms: number }) | null = null;
  private shown: Pose = { x: 0, y: 0, z: 0 };

  constructor(
    private readonly world: () => { bounds: PathMoveBounds; placed: PlaybackBlocks }
  ) {}

  /** The avatar may be somewhere else than the server has the player. */
  get active(): boolean {
    return this.walk !== null || this.slide !== null;
  }

  /** The walk the avatar is on, ahead of the server. */
  get route(): Route | null {
    return this.walk;
  }

  /** The server has not answered the last click. */
  get waiting(): boolean {
    return this.unanswered.length > 0;
  }

  reset(): void {
    this.walk = null;
    this.unanswered = [];
    this.slide = null;
  }

  /** Walk from here on click number `seq`. `path` leaves out the tile we stand on. */
  start(
    walk: Pick<MoveOrderWire, "address" | "path" | "speed">,
    from: Pose,
    seq: number,
    nowMs: number
  ): void {
    this.shown = { x: from.x, y: from.y, z: from.z };
    this.walk = {
      ...walk,
      startX: from.x,
      startY: from.y,
      startZ: from.z,
      startAtMs: this.clockMs,
    };
    this.unanswered.push({ seq, atMs: nowMs });
    this.slide = null;
    this.lastMs = nowMs;
  }

  /** Go on where the walk comes closest to `at`, from the avatar's point of it on. */
  goOnFrom(at: Pose, nowMs: number): void {
    if (!this.walk) return;
    let best = { clockMs: this.clockMs, off: Infinity };
    do {
      const { x, z } = this.poseOnWalk(this.walk).pose;
      const off = Math.hypot(at.x - x, at.z - z);
      if (off < best.off) best = { clockMs: this.clockMs, off };
      this.clockMs += 50;
    } while (this.clockMs <= this.walk.startAtMs + SKIP_MAX_MS);
    this.clockMs = best.clockMs;
    this.shown = { x: at.x, y: at.y, z: at.z };
    this.slideTo(this.poseOnWalk(this.walk).pose, nowMs);
  }

  /** @returns false when the click led nowhere, and no newer one is on its way. */
  answer(msg: MoveAckWire, server: ServerSelf, nowMs: number): boolean {
    if (!this.walk || !this.unanswered.some((c) => c.seq === msg.seq)) return true;
    this.unanswered = this.unanswered.filter((c) => c.seq > msg.seq);
    if (this.unanswered.length > 0) return true;
    const theirs = server.walk;
    if (msg.walkId === undefined || theirs?.walkId !== msg.walkId) {
      this.follow(server.pose, nowMs);
      return msg.walkId !== undefined;
    }
    this.walk.walkId = msg.walkId;
    const speed = theirs.speed ?? this.walk.speed;
    if (!sameRoute(this.walk, theirs) || speed !== this.walk.speed) {
      // Go on along the server's walk, not further back than had we known it at the click.
      this.walk = {
        ...this.walk,
        path: theirs.path.map((p) => ({ ...p })),
        startX: theirs.startX,
        startZ: theirs.startZ,
        speed,
      };
      this.goOnFrom(this.shown, nowMs);
    }
    return true;
  }

  /** Where to draw the avatar now. */
  step(server: ServerSelf, nowMs: number): Pose {
    const waiting = this.unanswered[0];
    const until = waiting ? Math.min(nowMs, waiting.atMs + MAX_LEAD_MS) : nowMs;
    this.clockMs += Math.max(0, until - this.lastMs);
    this.lastMs = nowMs;
    if (this.walk && !waiting && !this.leads(this.walk, server)) this.follow(server.pose, nowMs);

    let base = server.pose;
    if (this.walk) {
      const { pose, pathRemaining } = this.poseOnWalk(this.walk);
      base = pose;
      if (pathRemaining === 0 && !waiting && !server.walking) this.walk = null;
    }
    let left = 0;
    if (this.slide) {
      const t = (nowMs - this.slide.atMs) / this.slide.ms;
      left = t < 1 ? 1 - t * t * (3 - 2 * t) : 0;
    }
    this.shown = {
      x: base.x + (this.slide?.x ?? 0) * left,
      y: base.y + (this.slide?.y ?? 0) * left,
      z: base.z + (this.slide?.z ?? 0) * left,
    };
    if (left === 0) this.slide = null;
    return this.shown;
  }

  /** The server is on the same walk, or has ended it at the goal. */
  private leads(walk: MoveOrderWire, server: ServerSelf): boolean {
    if (server.walk?.walkId !== walk.walkId) return false;
    if (server.walking) return true;
    const end = walk.path.at(-1);
    return !!end && Math.hypot(end.x - server.pose.x, end.z - server.pose.z) < AT_GOAL_EPS;
  }

  private poseOnWalk(walk: MoveOrderWire & { startY: number }) {
    return remotePoseFromMoveOrder({
      order: walk,
      startY: walk.startY,
      nowMs: this.clockMs,
      ...this.world(),
    });
  }

  private follow(to: Pose, nowMs: number): void {
    this.walk = null;
    this.slideTo(to, nowMs);
  }

  private slideTo(to: Pose, nowMs: number): void {
    const x = this.shown.x - to.x;
    const y = this.shown.y - to.y;
    const z = this.shown.z - to.z;
    const tiles = Math.hypot(x, z);
    this.slide =
      tiles > SLIDE_MAX_TILES
        ? null
        : { x, y, z, atMs: nowMs, ms: Math.max(SLIDE_MS, tiles * SLIDE_MS_PER_TILE) };
  }
}
