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

/** Between dusk and dawn, see the timeline in `dayNight/sky.ts`. */
export function isNight(sky: DayNightState, elapsedMs: number): boolean {
  const p = phaseAfter(sky, elapsedMs);
  return p >= 0.64 && p < 0.92;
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

type Ball = { id: string; x: number; z: number; vx: number; vz: number };

/**
 * The server sends no kick event. A rolling ball only ever slows down, and a bounce costs speed
 * too, so a ball that got faster was kicked.
 */
export class BallKicks {
  private readonly speeds = new Map<string, number>();

  /** Balls kicked since the last update. */
  update(balls: readonly Ball[]): Ball[] {
    const kicked: Ball[] = [];
    const seen = new Set<string>();
    for (const b of balls) {
      seen.add(b.id);
      const speed = Math.hypot(b.vx, b.vz);
      const before = this.speeds.get(b.id);
      if (before !== undefined && speed > before + 0.5) kicked.push(b);
      this.speeds.set(b.id, speed);
    }
    for (const id of this.speeds.keys()) if (!seen.has(id)) this.speeds.delete(id);
    return kicked;
  }

  reset(): void {
    this.speeds.clear();
  }
}

/** Full volume within 2 tiles, silent from 16. */
export function distanceGain(tiles: number): number {
  return Math.max(0, Math.min(1, 1 - (tiles - 2) / 14)) ** 2;
}

/** Small pitch steps so that a repeated sound does not become a machine gun. */
export const PITCH_STEPS = [1, 1.122, 0.944, 1.06] as const;
