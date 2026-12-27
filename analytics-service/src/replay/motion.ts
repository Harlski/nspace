/**
 * Turns a visit's Event Log records into where the player was at every moment.
 *
 * A walk runs at a steady speed along its points until it gets there, or until the next thing
 * that ends a walk (a new click, a stop, a teleporter, leaving). Newer logs hold the route
 * (`route` on `move_to`). Older ones only have both ends; those walks are marked `guess` and
 * drawn as a straight line, because the way around obstacles is not known.
 */
import type { EventRecord } from "../eventLogAnalytics.js";

/** Tiles per second. Same as `DEFAULT_PATH_MOVE_SPEED` on the game server. */
export const WALK_SPEED = 5;

export type WalkSource =
  /** Logged route. */
  | "route"
  /** Straight line by design (soccer pitch). */
  | "free"
  /** Only the ends are known. */
  | "guess";

export type Walk = {
  t0: number;
  t1: number;
  roomId: string;
  source: WalkSource;
  /** `[x, z, layer, …]`, already cut short when the walk was. */
  pts: number[];
  /** Did not come from a click (gate, Wilds target, speed change). */
  auto?: true;
  /** Ended before getting there. */
  cut?: true;
};

export type Stand = { roomId: string; x: number; z: number; t0: number; t1: number };

export type MotionSink = {
  onWalk(walk: Walk): void;
  onStand(stand: Stand): void;
  onRoom?(roomId: string, atMs: number): void;
};

type Active = {
  t0: number;
  arriveAt: number;
  length: number;
  pts: number[];
  source: WalkSource;
  auto: boolean;
};

export function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

/** Points of a logged route, or null when it is missing or malformed. */
export function readRoute(v: unknown): number[] | null {
  if (!Array.isArray(v) || v.length < 6 || v.length % 3 !== 0) return null;
  for (const n of v) if (num(n) === null) return null;
  return v as number[];
}

function pathLength(pts: readonly number[]): number {
  let sum = 0;
  for (let i = 3; i + 1 < pts.length; i += 3) {
    sum += Math.hypot(pts[i]! - pts[i - 3]!, pts[i + 1]! - pts[i - 2]!);
  }
  return sum;
}

/** Tiles covered by a walk. Guessed walks count along the grid, which is the least it can have been. */
export function tilesOf(w: Walk): number {
  const p = w.pts;
  return w.source === "guess"
    ? Math.abs(p[3]! - p[0]!) + Math.abs(p[4]! - p[1]!)
    : pathLength(p);
}

/** The first `dist` tiles of a path. */
export function cutPath(pts: readonly number[], dist: number): number[] {
  const out = [pts[0]!, pts[1]!, pts[2]!];
  let left = dist;
  for (let i = 3; i + 2 < pts.length; i += 3) {
    const ax = pts[i - 3]!;
    const az = pts[i - 2]!;
    const bx = pts[i]!;
    const bz = pts[i + 1]!;
    const len = Math.hypot(bx - ax, bz - az);
    if (len >= left) {
      const f = len > 0 ? left / len : 0;
      out.push(ax + (bx - ax) * f, az + (bz - az) * f, pts[i + 2]!);
      return out;
    }
    out.push(bx, bz, pts[i + 2]!);
    left -= len;
  }
  return out;
}

/**
 * Soccer pitches: walks go in a straight line to any point, and a held joystick sends a new
 * target many times a second. Newer logs say so (`free`); older ones only have the room.
 */
export function isPitchRoom(roomId: string): boolean {
  return roomId === "field" || roomId.startsWith("wc-match-");
}

/** Rooms no player is ever in: payouts settle under this one. */
const NO_ROOM = "unknown";

export class Motion {
  private roomId = "";
  private roomSince = 0;
  private pos: { x: number; z: number } | null = null;
  private standSince = 0;
  private active: Active | null = null;

  constructor(private readonly sink: MotionSink) {}

  push(rec: EventRecord): void {
    const p = rec.payload ?? {};
    const ts = rec.ts;
    const room = rec.roomId;
    if (room && room !== NO_ROOM && room !== this.roomId) this.enterRoom(room, ts);

    switch (rec.kind) {
      case "session_start":
      case "player_arrive": {
        const x = num(p.x);
        const z = num(p.z);
        if (x !== null && z !== null) this.placeAt(x, z, ts);
        return;
      }
      case "move_to":
        this.moveTo(p, ts);
        return;
      case "walk_auto": {
        const route = readRoute(p.route);
        if (route) this.begin(route, "route", num(p.speed) ?? WALK_SPEED, ts, true);
        return;
      }
      case "walk_stop":
        this.halt(ts, num(p.x), num(p.z));
        return;
      case "walk_blocked":
        // Mostly the player keeps walking to where they were going before.
        if (p.stopped === true) this.halt(ts, num(p.fromX), num(p.fromZ));
        return;
      case "session_end":
        this.finish(ts);
        return;
    }
  }

  /** Close whatever is still going on at `ts`. */
  finish(ts: number): void {
    this.settle(ts, null);
    this.endStand(ts);
    this.standSince = ts;
  }

  private moveTo(p: Record<string, unknown>, ts: number): void {
    const fromX = num(p.fromX);
    const fromZ = num(p.fromZ);
    const toX = num(p.toX);
    const toZ = num(p.toZ);
    if (fromX === null || fromZ === null || toX === null || toZ === null) return;
    const speed = num(p.speed) ?? WALK_SPEED;
    const route = readRoute(p.route);
    const free = p.free === true || isPitchRoom(this.roomId);
    if (route) {
      this.begin(route, free ? "free" : "route", speed, ts, false);
      return;
    }
    this.begin([fromX, fromZ, 0, toX, toZ, 0], free ? "free" : "guess", speed, ts, false);
  }

  private begin(pts: number[], source: WalkSource, speed: number, ts: number, auto: boolean): void {
    const start = { x: pts[0]!, z: pts[1]! };
    this.settle(ts, start);
    // First sign of where the player was since entering the room.
    if (!this.pos) this.standSince = this.roomSince;
    this.pos = start;
    this.endStand(ts);
    // Grid walks turn corners, so the distance between two ends is not the straight line.
    const length =
      source === "guess"
        ? Math.abs(pts[3]! - pts[0]!) + Math.abs(pts[4]! - pts[1]!)
        : pathLength(pts);
    if (length < 0.01) return;
    this.active = { t0: ts, arriveAt: ts + (length / speed) * 1000, length, pts, source, auto };
  }

  private halt(ts: number, x: number | null, z: number | null): void {
    const at = x !== null && z !== null ? { x, z } : null;
    this.settle(ts, at);
    if (!at) return;
    if (!this.pos) this.standSince = this.roomSince;
    this.pos = at;
  }

  /** Ends the current walk: it arrived before `ts`, or was cut short then. */
  private settle(ts: number, knownAt: { x: number; z: number } | null): void {
    const a = this.active;
    if (!a) return;
    this.active = null;
    const done = ts >= a.arriveAt;
    let pts = a.pts;
    if (!done) {
      const layer = a.pts[a.pts.length - 1]!;
      pts =
        a.source === "guess"
          ? knownAt
            ? [a.pts[0]!, a.pts[1]!, 0, knownAt.x, knownAt.z, layer]
            : cutPath(a.pts, Math.hypot(a.pts[3]! - a.pts[0]!, a.pts[4]! - a.pts[1]!) * ((ts - a.t0) / (a.arriveAt - a.t0)))
          : cutPath(a.pts, a.length * ((ts - a.t0) / (a.arriveAt - a.t0)));
    }
    const t1 = done ? a.arriveAt : ts;
    this.pos = { x: pts[pts.length - 3]!, z: pts[pts.length - 2]! };
    this.standSince = t1;
    if (t1 <= a.t0) return;
    this.sink.onWalk({
      t0: a.t0,
      t1,
      roomId: this.roomId,
      source: a.source,
      pts,
      ...(a.auto ? { auto: true as const } : {}),
      ...(done ? {} : { cut: true as const }),
    });
  }

  private endStand(ts: number): void {
    if (this.pos && ts > this.standSince) {
      this.sink.onStand({ roomId: this.roomId, x: this.pos.x, z: this.pos.z, t0: this.standSince, t1: ts });
    }
    this.standSince = ts;
  }

  private placeAt(x: number, z: number, ts: number): void {
    this.settle(ts, null);
    this.endStand(ts);
    this.pos = { x, z };
  }

  private enterRoom(roomId: string, ts: number): void {
    this.settle(ts, null);
    this.endStand(ts);
    this.pos = null;
    this.roomId = roomId;
    this.roomSince = ts;
    this.standSince = ts;
    this.sink.onRoom?.(roomId, ts);
  }
}
