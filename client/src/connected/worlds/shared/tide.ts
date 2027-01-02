/**
 * Overboard: a beach, a few places on rafts, and a wave. The sea comes in from the back, row by row: whoever is not
 * on a place when it gets to them goes overboard. Whoever lands on a place where somebody stands shoves them off
 * it. The server and the client have the same file (`hallWorlds.test.ts`).
 */
import { WAYS, keyOf, turned, type Dir, type Tile, type Track } from "./hops.js";

export type Beach = { w: number; d: number };
/** `from`: the places are there. `at`: the sea comes in. `places`: `x, z` after each other. */
export type Wave = { n: number; from: number; at: number; places: number[] };

/** A step on sand takes a little longer. */
export const STEP_MS = 165;
/** The sea needs so long for one row. */
export const ROW_MS = 105;
/** And then it stays, and goes back. */
export const UNDER_MS = 450;
export const EBB_MS = 1000;
/** Whoever is shoved flies for so long, and cannot do anything until then. */
export const SHOVE_MS = 200;
export const DIZZY_MS = 430;
/** Whoever goes by themselves so soon after was gone already: they could not see it coming. */
export const AWAY_MS = 260;

/** Whoever went overboard drops back onto the sand, and no other hop takes so long. */
export const BACK_MS = 500;
/** To be dry after a wave. And for everybody who goes overboard and was shoved last by this player. */
export const DRY_POINTS = 50;
export const SHOVE_POINTS = 25;

export const onBeach = (b: Beach, x: number, z: number): boolean => x >= 0 && z >= 0 && x < b.w && z < b.d;
export const placesOf = (w: Pick<Wave, "places">): Tile[] => Array.from({ length: w.places.length / 2 }, (_, i) => ({ x: w.places[2 * i]!, z: w.places[2 * i + 1]! }));
export const isPlace = (w: Pick<Wave, "places"> | undefined, x: number, z: number): boolean => {
  for (let i = 0; w && i < w.places.length; i += 2) if (w.places[i] === x && w.places[i + 1] === z) return true;
  return false;
};

/** When the sea is at a row. */
export const reachesAt = (w: Pick<Wave, "at">, z: number): number => w.at + (z + 1) * ROW_MS;
/** Every row is under water, and everything about this wave is decided. */
export const fullAt = (w: Pick<Wave, "at">, b: Beach): number => reachesAt(w, b.d - 1);
export const overAt = (w: Pick<Wave, "at">, b: Beach): number => fullAt(w, b) + UNDER_MS + EBB_MS;
/** How far the sea is in, as a row. Before the first one it is not there. */
export function seaAt(w: Pick<Wave, "at">, b: Beach, t: number): number {
  const full = fullAt(w, b);
  if (t <= w.at) return -1;
  if (t < full) return -1 + (t - w.at) / ROW_MS;
  return t < full + UNDER_MS ? b.d : b.d - (b.d + 1) * Math.min(1, (t - full - UNDER_MS) / EBB_MS);
}

/** What the wave does to somebody: when it is at them, and whether they stay dry. Null before that. */
export function fateOf(track: Track, w: Wave, t: number): { at: number; dry: boolean } | null {
  if (t < w.at) return null;
  // Nobody moves any more once it is there, so the first tile on which it gets them decides.
  const { hops } = track;
  let i = hops.length - 1;
  while (i > 0 && hops[i]!.at > w.at) i--;
  for (; i < hops.length && hops[i]!.at <= t; i++) {
    const hop = hops[i]!;
    const half = hop.at + hop.ms / 2;
    for (const [tile, since, until] of [[hops[i - 1] ?? hop, hop.at, half], [hop, half, hops[i + 1]?.at ?? Infinity]] as const) {
      const at = Math.max(reachesAt(w, tile.z), since);
      if (at < until && at <= t) return { at, dry: tile === hop && isPlace(w, tile.x, tile.z) };
    }
  }
  return null;
}

/** Where somebody lands who is shoved this way: straight on, or to the side where that is the edge. */
export function shovedTo(b: Beach, from: Tile, dir: Dir): Tile & { dir: Dir } {
  for (const by of [0, 1, 3, 2]) {
    const d = turned(dir, by);
    const to = { x: from.x + WAYS[d]!.x, z: from.z + WAYS[d]!.z };
    if (onBeach(b, to.x, to.z)) return { ...to, dir: d };
  }
  return { x: from.x, z: from.z, dir };
}
/** They stand there, and do not go by themselves. */
export function canBeShoved(track: Track, on: Tile, at: number): boolean {
  const { to, p } = track.pose(at);
  return p >= 1 && keyOf(to.x, to.z) === keyOf(on.x, on.z) && !track.hops.some((h) => h.at > at && h.at <= at + AWAY_MS);
}
