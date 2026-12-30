/**
 * Slide: rooms of ice, one behind the other. Whoever pushes off slides until something stops them, and out of a
 * room straight into the next. The server and the client have the same file (`hallShared.test.ts`).
 */
import { WAYS, keyOf, type Dir, type Hop, type Tile } from "./hops.js";

export const WIDE = 7;
export const DEEP = 7;
/** With the wall between two of them. */
export const ROOM_Z = DEEP + 1;
/** `rocks`: tiles in the room, counted from its corner at the back on the left. `out`: the gap in its back wall. */
export type IceRoom = { n: number; into: number; out: number; rocks: number[]; pushes: number };

/** The row at the front of a room. Rooms lie one behind the other, away from the camera. */
export const frontOf = (n: number): number => -n * ROOM_Z;
export const roomAt = (z: number): number => Math.floor(-z / ROOM_Z) + 0;

/** Which tiles somebody can slide over. The gap at the front of a room has closed behind them. */
export function iceMap(rooms: readonly IceRoom[]): (x: number, z: number) => boolean {
  const open = new Set<string>();
  for (const r of rooms) {
    const front = frontOf(r.n);
    for (let i = 0; i < WIDE * DEEP; i++) if (!r.rocks.includes(i)) open.add(keyOf(i % WIDE, front - (DEEP - 1) + Math.floor(i / WIDE)));
    open.add(keyOf(r.out, front - DEEP));
  }
  return (x, z) => open.has(keyOf(x, z));
}

/** Where a push ends, and how many tiles it goes. */
export function slide(open: (x: number, z: number) => boolean, from: Tile, dir: Dir): Tile & { tiles: number } {
  const way = WAYS[dir]!;
  let { x, z } = from;
  let tiles = 0;
  // Through the gap there is no way back.
  while (open(x + way.x, z + way.z) && !(dir === 2 && isGap(z + way.z)) && tiles < 60) {
    x += way.x;
    z += way.z;
    tiles++;
  }
  return { x, z, tiles };
}
const isGap = (z: number): boolean => (((-z) % ROOM_Z) + ROOM_Z) % ROOM_Z === DEEP;

/** Eleven tiles in a second, and a moment to push off. */
export const slideMs = (tiles: number): number => 60 + tiles * 91;
export const BUMP_MS = 90;

/** The room that is solved with this slide, and when they go through its gate. Null when it stays in one room. */
export function gateOf(from: Tile, to: Hop): { room: number; at: number } | null {
  const room = roomAt(from.z);
  if (roomAt(to.z) <= room) return null;
  return { room, at: to.at + Math.round(((from.z - (frontOf(room) - DEEP)) / (from.z - to.z)) * to.ms) };
}
/**
 * What a room adds to the pushes that are left, on top of what it takes. From the twentieth on even the best way
 * takes more than it brings, so every run ends.
 */
export const spareIn = (n: number): number => (n < 4 ? 2 : n < 9 ? 1 : n < 14 ? n % 2 : n < 20 ? 0 : -1);
