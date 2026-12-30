/**
 * Blend In: a square full of walkers who all hop on the same beat. The server and the client have the same file
 * (`hallShared.test.ts`).
 */
import { turned, type Dir, type Tile } from "./hops.js";

export const SQUARE = 11;
export const BEAT_MS = 560;
/** A hop is over well before the next beat. */
export const BEAT_HOP_MS = 300;
/** What somebody does on a beat: stand, stand and lift the hat, or a hop (`hop`). */
export const STAND = ".";
export const HAT = "h";
/** How a hop is done. Everybody does the first one. All the others give somebody away. */
export const MANNERS = ["plain", "late", "high", "backwards", "spin", "hat", "far"] as const;
export type Manner = (typeof MANNERS)[number];
/** Four ways to go for each of them. */
const HOPS = "0123ABCDEFGHIJKLMNOPQRSTUVWX";
export const hop = (dir: Dir, manner: Manner = "plain"): string => HOPS[MANNERS.indexOf(manner) * 4 + dir]!;
export function read(did: string): { dir: Dir; manner: Manner } | null {
  const i = did ? HOPS.indexOf(did) : -1;
  return i < 0 ? null : { dir: (i % 4) as Dir, manner: MANNERS[i >> 2]! };
}
/** Alone: nobody but the odd one turns sooner than after so many tiles. */
export const LEG = 3;
/** The well in the middle and a tree in each corner. */
export const isFree = (x: number, z: number): boolean => {
  if (x < 0 || z < 0 || x >= SQUARE || z >= SQUARE) return false;
  const mid = SQUARE >> 1;
  if (Math.abs(x - mid) <= 1 && Math.abs(z - mid) <= 1) return false;
  return !((x === 2 || x === SQUARE - 3) && (z === 2 || z === SQUARE - 3));
};
/** Where they are after what they did. */
export function after(at: Tile, did: string): Tile {
  const h = read(did);
  if (!h) return at;
  const n = h.manner === "far" ? 2 : 1;
  return { x: at.x + (h.dir === 1 ? n : h.dir === 3 ? -n : 0), z: at.z + (h.dir === 2 ? n : h.dir === 0 ? -n : 0) };
}

/**
 * The beats on which somebody does what nobody else ever does: not a plain hop, or a turn that comes too soon, or
 * all the way around. `whole`: it is their way from the first beat on, and not a part of it.
 */
export function strange(did: string, whole = true): number[] {
  const out: number[] = [];
  let [dir, run]: [Dir | null, number] = [null, whole ? 0 : LEG];
  [...did].forEach((d, b) => {
    const h = read(d);
    if (!h) {
      if (did[b - 1] !== STAND) out.push(b);
      [dir, run] = [null, 0];
      return;
    }
    const turns = dir !== null && h.dir !== dir;
    if (h.manner !== "plain" || (turns && (run < LEG || h.dir === turned(dir!, 2)))) out.push(b);
    run = turns ? 1 : run + 1;
    dir = h.dir;
  });
  return out;
}
