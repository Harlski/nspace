/** Crossfire: which tiles a beam goes over. The server and the client have the same file (`hallShared.test.ts`). */
import type { Track } from "./hops.js";

/** Along a row, along a column, and across, falling or rising to the right. */
export const ROW = 0;
export const COLUMN = 1;
export const FALLING = 2;
export const RISING = 3;
/** It shows itself `from`, and is there `at`. `i`: which row, column, or the sum or difference of both. */
export type Beam = { from: number; at: number; kind: number; i: number };

export function crosses(b: Pick<Beam, "kind" | "i">, x: number, z: number): boolean {
  if (b.kind === ROW) return z === b.i;
  if (b.kind === COLUMN) return x === b.i;
  return b.kind === FALLING ? x - z === b.i : x + z === b.i;
}

/** How many tiles it is away. */
export function offOf(b: Pick<Beam, "kind" | "i">, x: number, z: number): number {
  if (b.kind === ROW) return Math.abs(z - b.i);
  if (b.kind === COLUMN) return Math.abs(x - b.i);
  return Math.abs((b.kind === FALLING ? x - z : x + z) - b.i);
}

/** In doubt it goes well: a beam only hits whoever is in it a moment before, during and a moment after. */
const BEFORE_MS = 40;
export const AFTER_MS = 80;
export function hitBy<B extends Beam>(track: Track, beams: readonly B[], at: number): B | null {
  let by: B | null = null;
  for (const t of [at - BEFORE_MS, at, at + AFTER_MS]) {
    for (const tile of track.touches(t)) {
      by = beams.find((b) => crosses(b, tile.x, tile.z)) ?? null;
      if (!by) return null;
    }
  }
  return by;
}

/** So many hits end it. */
export const LIVES = 3;
/** Whoever has been hit is safe for so long. It is seen by their blinking. */
export const SAFE_MS = 1500;

/** How late they got out of the way of beams that did not hit them: 0 in good time, 1 late, 2 at the last moment. */
export const LATE_MS = [560, 270] as const;
export function lateFor(track: Track, beams: readonly Beam[], at: number): 0 | 1 | 2 {
  const was = (ms: number): boolean => {
    const { x, z } = track.tile(at - ms);
    return beams.some((b) => crosses(b, x, z));
  };
  return was(LATE_MS[1]) ? 2 : was(LATE_MS[0]) ? 1 : 0;
}

export const packBeams = (beams: readonly Beam[]): number[] => beams.flatMap((b) => [b.from, b.at, b.kind, b.i]);
export function unpackBeams(packed: readonly number[]): Beam[] {
  const out: Beam[] = [];
  for (let i = 0; i + 3 < packed.length; i += 4) out.push({ from: packed[i]!, at: packed[i + 1]!, kind: packed[i + 2]!, i: packed[i + 3]! });
  return out;
}
