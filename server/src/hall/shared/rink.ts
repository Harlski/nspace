/**
 * Skid: one rink for everybody. Whoever pushes off slides until something stops them: the edge, a rock, or
 * somebody who stands there. The server and the client have the same file (`hallWorlds.test.ts`).
 */
import { WAYS, type Dir, type Hop, type Tile, type Track } from "./hops.js";

/** `rocks`: tiles, counted row by row from the corner at the back on the left. */
export type Rink = { w: number; d: number; rocks: number[] };
/** `n`: which one it is, from 1. It is there `from` this moment on, for everybody at once. */
export type Star = Tile & { n: number; from: number };

/** Whoever has stood still for so long is something to stop against. */
export const STANDS_MS = 260;
/** Thirteen tiles in a second, and a moment to push off. */
export const skateMs = (tiles: number): number => 60 + tiles * 78;

/** Alone: the clock in the beginning, which is never more than full, and what each star puts on it. */
export const FULL_MS = 20_000;
export const bringsMs = (n: number): number => Math.max(900, 3670 - 70 * n);
/** Alone and of the day. The second one by the shortest way. */
export const STAR_POINTS = 100;
export const BEST_POINTS = 150;

export const isIce = (r: Rink, x: number, z: number): boolean => x >= 0 && z >= 0 && x < r.w && z < r.d && !r.rocks.includes(z * r.w + x);
export const standsOn = (track: Track, at: number): Tile | null => (at >= track.landsAt + STANDS_MS ? track.last : null);

/** Where a push ends, and how many tiles it goes. `others`: who stands in the way. */
export function skate(r: Rink, from: Tile, dir: Dir, others: readonly Tile[] = []): Tile & { tiles: number } {
  const way = WAYS[dir]!;
  let { x, z } = from;
  let tiles = 0;
  while (isIce(r, x + way.x, z + way.z) && !others.some((o) => o.x === x + way.x && o.z === z + way.z)) {
    x += way.x;
    z += way.z;
    tiles++;
  }
  return { x, z, tiles };
}

/** How far somebody is from a tile at this moment, or null when they are not on it. */
export function offTile(track: Track, on: Tile, t: number): number | null {
  const { from, to, p } = track.pose(t);
  const off = Math.abs(from.x + (to.x - from.x) * p - on.x) + Math.abs(from.z + (to.z - from.z) * p - on.z);
  return off <= 0.5 ? off : null;
}
/** When a slide gets to a tile, or null when it does not go over it. */
export function passes(from: Tile, to: Hop, on: Tile): number | null {
  const far = Math.abs(to.x - from.x) + Math.abs(to.z - from.z);
  const until = Math.abs(on.x - from.x) + Math.abs(on.z - from.z);
  if (!far || until + Math.abs(to.x - on.x) + Math.abs(to.z - on.z) !== far) return null;
  return to.at + (to.ms * until) / far;
}

/** So many pushes it takes at least to slide over each tile, from everywhere one can come to rest. */
export type Ways = Map<number, Uint8Array>;
export const NO_WAY = 99;

/** From here to every tile: the fewest pushes until somebody slides over it. And where they can come to rest. */
export function pushesFrom(r: Rink, from: Tile): { over: Uint8Array; rests: number[] } {
  const over = new Uint8Array(r.w * r.d).fill(NO_WAY);
  const key = (t: Tile): number => t.z * r.w + t.x;
  over[key(from)] = 0;
  const steps = new Map([[key(from), 0]]);
  const queue: Tile[] = [from];
  for (const at of queue) {
    const n = steps.get(key(at))! + 1;
    for (let d = 0; d < 4; d++) {
      const to = skate(r, at, d as Dir);
      for (let k = 1; k <= to.tiles; k++) {
        const i = key({ x: at.x + WAYS[d]!.x * k, z: at.z + WAYS[d]!.z * k });
        if (over[i]! > n) over[i] = n;
      }
      if (!to.tiles || steps.has(key(to))) continue;
      steps.set(key(to), n);
      queue.push({ x: to.x, z: to.z });
    }
  }
  return { over, rests: [...steps.keys()] };
}
