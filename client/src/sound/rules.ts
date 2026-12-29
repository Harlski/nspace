/** When a sound plays and which one: plain functions, no audio in here. */
import { phaseAfter, type DayNightState } from "../dayNight/sky.js";
import { CANVAS_ROOM_ID, PIXEL_ROOM_ID, normalizeRoomId } from "../game/roomLayouts.js";
import { isOverspaceRoomId } from "../wilds/overspace/layout.js";
import { isWildsRoomId } from "../wilds/types.js";
import { FIELD_ROOM_ID, isMatchPitchRoomId } from "../worldcup/config.js";

export type TrackId = "commons" | "pixel" | "field" | "wilds" | "night";

/** Loop lengths in seconds. All are whole 8-bar cycles of 25.6 s over the same chords. */
export const TRACK_SECONDS: Record<TrackId, number> = {
  commons: 153.6,
  pixel: 102.4,
  field: 76.8,
  wilds: 128,
  night: 102.4,
};

/** Two rounds of the longest track, then a few minutes of quiet, so that music stays something you notice. */
export const MUSIC_PLAY_MS = 307_200;
export const MUSIC_REST_MS = 180_000;

/** The shared pace of all tracks: a tile of walking is a step, four steps are a beat. */
export const BEAT_MS = 800;

/** The end of a round you are in: the music draws back this long before time is up… */
export const ROUND_CLOSING_MS = 8000;
/** …and this long nothing is heard and nothing is said, before the result. */
export const ROUND_BREATH_MS = 800;

/** Between dusk and dawn, see the timeline in `dayNight/sky.ts`. */
export function isNight(sky: DayNightState, elapsedMs: number): boolean {
  const p = phaseAfter(sky, elapsedMs);
  return !sky.look && p >= 0.64 && p < 0.92;
}

export function trackForRoom(roomId: string, night: boolean): TrackId {
  const id = normalizeRoomId(roomId);
  if (isWildsRoomId(id)) return "wilds";
  // The fight is over.
  if (isOverspaceRoomId(id)) return "night";
  if (id === FIELD_ROOM_ID || isMatchPitchRoomId(id)) return "field";
  if (id === PIXEL_ROOM_ID || id === CANVAS_ROOM_ID) return "pixel";
  return night ? "night" : "commons";
}

/** Lets a sound through at most once per `gapMs` for each key. */
export class CueLimiter {
  private readonly last = new Map<string, number>();

  allow(key: string, gapMs: number, nowMs: number): boolean {
    const before = this.last.get(key);
    if (before !== undefined && nowMs - before < gapMs) return false;
    this.last.set(key, nowMs);
    return true;
  }
}

/**
 * A sound you make again and again steps back a little each time, and comes back while you do
 * something else. `free`: how many are at full volume.
 */
export class Wear {
  private count = 0;
  private lastMs = -Infinity;

  constructor(
    private readonly free: number,
    private readonly dbEach: number,
    private readonly halfLifeMs: number,
    private readonly mostDb = 6
  ) {}

  /** Counts one more and says how loud it is, 0..1. */
  next(nowMs: number): number {
    this.count = this.count * 0.5 ** ((nowMs - this.lastMs) / this.halfLifeMs) + 1;
    this.lastMs = nowMs;
    const down = Math.min(this.mostDb, Math.max(0, this.count - this.free) * this.dbEach);
    return 10 ** (-down / 20);
  }
}

type Ball = { id: string; x: number; z: number; vx: number; vz: number };
/** `hard`, 0..1: a nudge to a ball that rolls along is soft, stopping one and sending it back is hard. */
type Kicked = Ball & { hard: number };

/**
 * The server sends no kick event. A rolling ball only ever slows down, and a bounce costs speed
 * too, so a ball that got faster was kicked.
 */
export class BallKicks {
  private readonly was = new Map<string, Ball>();

  /** Balls kicked since the last update. */
  update(balls: readonly Ball[]): Kicked[] {
    const kicked: Kicked[] = [];
    const seen = new Set<string>();
    for (const b of balls) {
      seen.add(b.id);
      const w = this.was.get(b.id);
      if (w && Math.hypot(b.vx, b.vz) > Math.hypot(w.vx, w.vz) + 0.5) {
        const change = Math.hypot(b.vx - w.vx, b.vz - w.vz);
        kicked.push({ ...b, hard: Math.min(1, Math.max(0, (change - 2) / 14)) });
      }
      this.was.set(b.id, b);
    }
    for (const id of this.was.keys()) if (!seen.has(id)) this.was.delete(id);
    return kicked;
  }

  reset(): void {
    this.was.clear();
  }
}

/** Full volume within 2 tiles, silent from 16. */
export function distanceGain(tiles: number): number {
  return Math.max(0, Math.min(1, 1 - (tiles - 2) / 14)) ** 2;
}

/** Small pitch steps so that a repeated sound does not become a machine gun. */
export const PITCH_STEPS = [1, 1.122, 0.944, 1.06] as const;

/** The higher or the smaller a block, the higher it sounds: D, F sharp and A, which go with the music. */
export const BLOCK_PITCH = [1, 1.26, 1.498] as const;
