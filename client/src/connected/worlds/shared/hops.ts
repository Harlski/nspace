/**
 * Walking in a game with a world of its own: one hop after the other, from tile to tile. The server and the
 * client have the same file, so both say the same about where somebody is (`hallShared.test.ts`).
 * All times are milliseconds since the run began.
 */
export type Dir = 0 | 1 | 2 | 3;
export type Tile = { x: number; z: number };
/** Away from the camera, to the right, towards it, to the left. */
export const WAYS: readonly Tile[] = [{ x: 0, z: -1 }, { x: 1, z: 0 }, { x: 0, z: 1 }, { x: -1, z: 0 }];
export const isDir = (d: unknown): d is Dir => d === 0 || d === 1 || d === 2 || d === 3;
export const turned = (d: Dir, by: number): Dir => (((d + by) % 4) + 4) % 4 as Dir;

/** It begins `at`, takes `ms`, and ends on this tile. */
export type Hop = Tile & { at: number; ms: number };

/** All the hops of one player, the oldest first. The first one is the tile where they began. */
export class Track {
  readonly hops: Hop[];

  constructor(start: Tile, at = -1e6) {
    this.hops = [{ x: start.x, z: start.z, at, ms: 0 }];
  }

  get last(): Hop {
    return this.hops[this.hops.length - 1]!;
  }

  /** When they are on the ground after the last hop. */
  get landsAt(): number {
    return this.last.at + this.last.ms;
  }

  add(to: Tile, at: number, ms: number): Hop {
    const hop = { x: to.x, z: to.z, at, ms };
    this.hops.push(hop);
    return hop;
  }

  /** Which hop they are in, or came to rest with, at this time. */
  private index(t: number): number {
    let i = this.hops.length - 1;
    while (i > 0 && this.hops[i]!.at > t) i--;
    return i;
  }

  /** Between which tiles they are, and how far. 1: on the ground of `to`. */
  pose(t: number): { from: Hop; to: Hop; p: number } {
    const i = this.index(t);
    const to = this.hops[i]!;
    const p = to.ms > 0 ? Math.min(1, Math.max(0, (t - to.at) / to.ms)) : 1;
    return { from: this.hops[i - 1] ?? to, to, p };
  }

  /** The tile they stand on, or are closer to. */
  tile(t: number): Hop {
    const { from, to, p } = this.pose(t);
    return p < 0.5 ? from : to;
  }

  /** On the ground: that tile. In the air: both. What hits a tile hits them only if it hits all of these. */
  touches(t: number): Hop[] {
    const { from, to, p } = this.pose(t);
    return p < 1 && p > 0 ? [from, to] : [to];
  }

  /** So many are never needed again. The last one always stays. */
  forget(before: number): void {
    let n = 0;
    while (n < this.hops.length - 1 && this.hops[n + 1]!.at < before) n++;
    if (n) this.hops.splice(0, n);
  }
}

/** The hops from a time on, and the one before, for a message. */
export function packHops(track: Track, since: number): number[] {
  const { hops } = track;
  let i = hops.length - 1;
  while (i > 0 && hops[i]!.at >= since) i--;
  return hops.slice(i).flatMap((h) => [h.at, h.ms, h.x, h.z]);
}

export function unpackHops(packed: readonly number[]): Hop[] {
  const out: Hop[] = [];
  for (let i = 0; i + 3 < packed.length; i += 4) out.push({ at: packed[i]!, ms: packed[i + 1]!, x: packed[i + 2]!, z: packed[i + 3]! });
  return out;
}

/** Hops in a line of numbers can start very early. */
export const LONG_AGO = -1e6;
export const HOP_MS = 150;
/** What a player did counts at the moment they saw it, as long as the server hears of it within this time. */
export const LAG_MS = 280;

export const keyOf = (x: number, z: number): string => `${x},${z}`;

/**
 * The shortest way from one tile to another, as directions. Empty when they are there already, null without a way.
 * `stands`: this tile can be stood on.
 */
export function wayTo(from: Tile, to: Tile, stands: (x: number, z: number) => boolean, most = 400): Dir[] | null {
  if (from.x === to.x && from.z === to.z) return [];
  if (!stands(to.x, to.z)) return null;
  const came = new Map<string, { dir: Dir; before: string } | null>([[keyOf(from.x, from.z), null]]);
  const queue: Tile[] = [from];
  for (let i = 0; i < queue.length && i < most; i++) {
    const at = queue[i]!;
    for (let d = 0; d < 4; d++) {
      const x = at.x + WAYS[d]!.x;
      const z = at.z + WAYS[d]!.z;
      const key = keyOf(x, z);
      if (came.has(key) || !stands(x, z)) continue;
      came.set(key, { dir: d as Dir, before: keyOf(at.x, at.z) });
      if (x === to.x && z === to.z) {
        const way: Dir[] = [];
        for (let k: string | undefined = key; k; ) {
          const step: { dir: Dir; before: string } | null | undefined = came.get(k);
          if (!step) break;
          way.unshift(step.dir);
          k = step.before;
        }
        return way;
      }
      queue.push({ x, z });
    }
  }
  return null;
}
