import type { Mark, MarkKind, RoomPart, SessionReplay, Walk } from "./api.js";

/** Playing past stretches where nothing happens starts and stops this far from the action. */
const BUSY_BEFORE_MS = 1000;
const BUSY_AFTER_MS = 2500;
/** Shorter pauses are played as they were. */
const MIN_IDLE_MS = 5000;

export const SNAG_KINDS: ReadonlySet<MarkKind> = new Set(["blocked", "repeat", "mine_left", "mine_empty"]);

type Point = { x: number; z: number; layer: number };

/** Where the player is: `f` of the way from `from` to `to`. */
export type Pose = Point & { from: Point; to: Point; f: number; walk: Walk | null };

type Spot = Point & { t: number; roomId: string };

/** Index of the last item at or before `t`, or -1. `at` must not decrease over the list. */
export function lastAt<T>(items: readonly T[], t: number, at: (item: T) => number): number {
  let lo = 0;
  let hi = items.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (at(items[mid]!) <= t) lo = mid + 1;
    else hi = mid;
  }
  return lo - 1;
}

function standing(p: Point): Pose {
  return { ...p, from: p, to: p, f: 1, walk: null };
}

/** Point `f` (0..1) of the way along a walk. */
export function alongWalk(walk: Walk, f: number): Pose {
  const { pts } = walk;
  const point = (i: number): Point => ({ x: pts[i]!, z: pts[i + 1]!, layer: pts[i + 2]! });
  let total = 0;
  for (let i = 3; i < pts.length; i += 3) total += Math.hypot(pts[i]! - pts[i - 3]!, pts[i + 1]! - pts[i - 2]!);
  let left = total * Math.min(1, Math.max(0, f));
  for (let i = 3; i < pts.length; i += 3) {
    const from = point(i - 3);
    const to = point(i);
    const len = Math.hypot(to.x - from.x, to.z - from.z);
    if (left <= len || i + 3 >= pts.length) {
      const k = len > 0 ? Math.min(1, left / len) : 1;
      return {
        x: from.x + (to.x - from.x) * k,
        z: from.z + (to.z - from.z) * k,
        layer: k < 1 ? from.layer : to.layer,
        from,
        to,
        f: k,
        walk,
      };
    }
    left -= len;
  }
  return { ...standing(point(0)), walk };
}

/** One visit, by time. Everything here is a lookup, so any moment can be jumped to. */
export class Timeline {
  readonly start: number;
  readonly end: number;
  readonly rooms: readonly RoomPart[];
  readonly walks: readonly Walk[];
  readonly marks: readonly Mark[];
  readonly snags: readonly Mark[];
  /** Stretches where something happens, in order and apart from each other. */
  readonly busy: readonly { t0: number; t1: number }[];
  private readonly spots: Spot[];

  constructor(replay: Pick<SessionReplay, "session" | "rooms" | "playback">) {
    const { session, playback } = replay;
    this.start = session.startedAt;
    this.end = Math.max(session.startedAt + 1, session.endedAt ?? session.lastAt);
    this.rooms = replay.rooms;
    this.walks = playback.walks;
    this.marks = playback.marks;
    this.snags = this.marks.filter((m) => SNAG_KINDS.has(m.k));

    const spots: Spot[] = this.walks.map((w) => {
      const [x, z, layer] = w.pts.slice(-3) as [number, number, number];
      return { t: w.t1, roomId: w.roomId, x, z, layer };
    });
    for (const m of this.marks) {
      if (m.k === "arrive" && m.x !== undefined && m.z !== undefined) {
        spots.push({ t: m.t, roomId: m.roomId, x: m.x, z: m.z, layer: 0 });
      }
    }
    this.spots = spots.sort((a, b) => a.t - b.t);

    const spans = [
      ...this.walks.map((w) => ({ t0: w.t0 - BUSY_BEFORE_MS, t1: w.t1 + BUSY_AFTER_MS })),
      ...this.marks.map((m) => ({ t0: m.t - BUSY_BEFORE_MS, t1: m.t + BUSY_AFTER_MS })),
    ].sort((a, b) => a.t0 - b.t0);
    const busy: { t0: number; t1: number }[] = [];
    for (const s of spans) {
      const last = busy[busy.length - 1];
      if (last && s.t0 - last.t1 < MIN_IDLE_MS) last.t1 = Math.max(last.t1, s.t1);
      else busy.push(s);
    }
    this.busy = busy;
  }

  partAt(t: number): RoomPart | null {
    return this.rooms[Math.max(0, lastAt(this.rooms, t, (r) => r.t0))] ?? null;
  }

  /** Null when nothing says where the player was (they never moved in this room). */
  poseAt(t: number): Pose | null {
    const part = this.partAt(t);
    if (!part) return null;
    const i = lastAt(this.walks, t, (w) => w.t0);
    const walk = this.walks[i];
    if (walk && walk.roomId === part.roomId && walk.t0 >= part.t0 && t < walk.t1) {
      return alongWalk(walk, (t - walk.t0) / (walk.t1 - walk.t0));
    }
    const s = lastAt(this.spots, t, (p) => p.t);
    const spot = this.spots[s];
    if (spot && spot.t >= part.t0 && spot.roomId === part.roomId) return standing(spot);
    const next = this.walks[i + 1];
    if (next && next.roomId === part.roomId && next.t0 <= part.t1) return standing(alongWalk(next, 0).from);
    return null;
  }

  /** Walks begun in the room of `t` since entering it, up to `count`, oldest first. */
  recentWalks(t: number, count: number): Walk[] {
    const part = this.partAt(t);
    const last = lastAt(this.walks, t, (w) => w.t0);
    let first = last + 1;
    while (part && first > 0 && last - first + 1 < count && this.walks[first - 1]!.t0 >= part.t0) first--;
    return this.walks.slice(first, last + 1);
  }

  /** Marks in `(from, to]`. */
  marksBetween(from: number, to: number): Mark[] {
    const at = (m: Mark): number => m.t;
    return this.marks.slice(lastAt(this.marks, from, at) + 1, lastAt(this.marks, to, at) + 1);
  }

  /** `t` moved on by `ms`, over stretches where nothing happens when `skipIdle` is on. */
  advance(t: number, ms: number, skipIdle: boolean): number {
    let next = t + ms;
    if (skipIdle) {
      const i = lastAt(this.busy, next, (b) => b.t0);
      const inside = i >= 0 && next < this.busy[i]!.t1;
      if (!inside) next = Math.max(next, this.busy[i + 1]?.t0 ?? this.end);
    }
    return Math.min(next, this.end);
  }

  snagAfter(t: number): Mark | null {
    return this.snags[lastAt(this.snags, t, (m) => m.t) + 1] ?? null;
  }

  snagBefore(t: number): Mark | null {
    let i = lastAt(this.snags, t, (m) => m.t);
    if (i >= 0 && this.snags[i]!.t === t) i--;
    return this.snags[i] ?? null;
  }
}

/** `4:05`, or `1:04:05` from an hour up. */
export function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const pad = (n: number): string => String(n).padStart(2, "0");
  const h = Math.floor(s / 3600);
  const m = Math.floor(s / 60) % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}
