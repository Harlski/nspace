/**
 * One square of Blend In, from its first beat to its last. Everybody goes straight on, at least three tiles, turns
 * to one side and goes on. They never stand, never turn around, and never get in each other's way. One of them does
 * something else, again and again, and nobody else ever does that.
 */
import type { Rng } from "./random.js";
import type { Tile } from "./rooms.js";
import { LEG, SQUARE, STAND, after, hop, isFree, type Manner } from "./shared/crowd.js";
import { WAYS, turned, type Dir } from "./shared/hops.js";

/** What gives somebody away. The names are also in the texts (`hall.hint.blend-in.is.*`). */
export const ODD = ["stops", "back", "high", "spin", "hat", "zigzag", "far", "circle", "late", "backwards"] as const;
export type Odd = (typeof ODD)[number];

/** `at`: where they begin. `did`: what they do, one letter for each beat. */
export type Way = { at: Tile; dir: Dir; did: string };
export type Plan = { ways: Way[]; /** Which of them it is. */ odd: number };

/** Tiles for somebody who goes straight on, at the most. */
const LONGEST = 9;
/** The way somebody goes: so many tiles, then so many beats of rest, then one of these turns. */
type Leg = { min: number; max: number; rests: number; turns: readonly number[] };
const ORDINARY: Leg = { min: LEG, max: LONGEST, rests: 0, turns: [1, 3] };

/** The last turn, and how many since one that went to the same side as the one before it. */
type Turns = { last: number; calm: number };

/** `every`: beats from one time to the next. */
function legs(odd: Odd | null, every: number, side: number): (k: number, turns: Turns) => Leg {
  switch (odd) {
    case "stops":
      return (k) => ({ min: 2, max: k ? Math.max(2, every - 2) : 2, rests: 2, turns: [0, 1, 3] });
    case "back":
      return () => ({ min: Math.min(every, 5) - 1, max: Math.min(every, 5) - 1, rests: 0, turns: [2] });
    case "zigzag":
      // To one side and then to the other. Twice to the same side is only for a wall, or it would be a circle.
      return (k, { last, calm }) => {
        const turns = !last ? [side, 4 - side] : calm < 3 ? [4 - last] : [4 - last, last];
        return every > 4 && k % 5 === 4 ? { min: LEG, max: LEG, rests: 0, turns } : { min: 1, max: 1, rests: 0, turns };
      };
    case "circle":
      return () => ({ min: 2, max: 2, rests: 0, turns: [side] });
    default:
      return () => ORDINARY;
  }
}
const MANNER: Partial<Record<Odd, Manner>> = { high: "high", spin: "spin", hat: "hat", far: "far", late: "late", backwards: "backwards" };
const ALWAYS: readonly Odd[] = ["late", "backwards"];

/** Who is where on which beat. */
class Floor {
  private readonly who: Uint8Array;
  constructor(private readonly beats: number) {
    this.who = new Uint8Array((beats + 1) * SQUARE * SQUARE);
  }
  private i(beat: number, at: Tile): number {
    return (beat * SQUARE + at.z) * SQUARE + at.x;
  }
  free(beat: number, at: Tile): boolean {
    return isFree(at.x, at.z) && this.who[this.i(beat, at)] === 0;
  }
  /** Nobody is there, and nobody comes the other way. */
  canGo(beat: number, from: Tile, to: Tile): boolean {
    if (!this.free(beat + 1, to)) return false;
    const other = this.who[this.i(beat, to)];
    return !other || this.who[this.i(beat + 1, from)] !== other;
  }
  take(way: Way, id: number): void {
    let at = way.at;
    this.who[this.i(0, at)] = id;
    [...way.did].forEach((did, b) => {
      const to = after(at, did);
      this.who[this.i(b + 1, to)] = id;
      // Whoever is late is still there, and whoever leaps comes past the tile between.
      const both = to.x !== at.x || to.z !== at.z ? { x: (at.x + to.x) / 2, z: (at.z + to.z) / 2 } : to;
      if (did >= "A" && did <= "D") this.who[this.i(b + 1, at)] = id;
      if (Number.isInteger(both.x) && Number.isInteger(both.z)) for (const n of [b, b + 1]) this.who[this.i(n, both)] = id;
      at = to;
    });
  }
  get length(): number {
    return this.beats;
  }
}

/** Steps that are tried for one way, before it begins somewhere else. */
const TRIES = 260;

function findWay(rng: Rng, floor: Floor, at: Tile, odd: Odd | null, every: number, from: number): Way | null {
  const { length } = floor;
  const rule = legs(odd, every, rng.next() < 0.5 ? 1 : 3);
  const manner = odd ? MANNER[odd] : undefined;
  let tries = TRIES;
  const how = (beat: number): Manner => (manner && (ALWAYS.includes(odd!) || (beat >= from && (beat - from) % every === 0)) ? manner : "plain");
  /** All that is done from this beat on, or null when there is no way on. */
  const go = (beat: number, on: Tile, dir: Dir, k: number, past: Turns): string | null => {
    if (beat >= length) return "";
    if (tries-- <= 0) return null;
    const { min, max, rests, turns } = rule(k, past);
    const ends: Array<{ did: string; on: Tile }> = [];
    let [did, here] = ["", on];
    while (did.length < max && beat + did.length < length) {
      const b = beat + did.length;
      const step = hop(dir, how(b));
      const to = after(here, step);
      const between = { x: here.x + WAYS[dir]!.x, z: here.z + WAYS[dir]!.z };
      if (!floor.canGo(b, here, to) || !floor.canGo(b, here, between)) break;
      did += step;
      here = to;
      if (did.length >= min) ends.push({ did, on: here });
    }
    if (beat + did.length >= length) return did;
    // Long ways are calm to look at, so the longest comes first most of the time.
    const order = rng.next() < 0.7 ? ends.reverse() : rng.shuffle(ends);
    for (const end of order) {
      let rest = "";
      while (rest.length < rests && beat + end.did.length + rest.length < length && floor.free(beat + end.did.length + rest.length + 1, end.on)) rest += STAND;
      if (rest.length < rests && beat + end.did.length + rest.length < length) continue;
      for (const by of k > 0 && odd ? turns : rng.shuffle(turns)) {
        const more = go(beat + end.did.length + rest.length, end.on, turned(dir, by), k + 1, { last: by, calm: by === past.last ? 0 : past.calm + 1 });
        if (more !== null) return (end.did + rest + more).slice(0, length);
      }
    }
    return null;
  };
  for (const dir of rng.shuffle([0, 1, 2, 3] as const)) {
    tries = TRIES;
    const did = go(0, at, dir, 0, { last: 0, calm: 3 });
    if (did !== null) return { at, dir, did };
  }
  return null;
}

export type Order = { n: number; odd: Odd; every: number; beats: number };

export function planSquare(rng: Rng, { n, odd, every, beats }: Order): Plan {
  const tiles: Tile[] = [];
  for (let x = 0; x < SQUARE; x++) for (let z = 0; z < SQUARE; z++) if (isFree(x, z)) tiles.push({ x, z });
  let best: Way[] = [];
  for (let k = 0; k < 6 && best.length < n; k++) {
    const floor = new Floor(beats);
    const ways: Way[] = [];
    // The odd one first: what they do needs room.
    for (const at of rng.shuffle(tiles)) {
      if (ways.length >= n) break;
      if (!floor.free(0, at)) continue;
      const way = findWay(rng, floor, at, ways.length ? null : odd, every, 1 + rng.int(2));
      if (!way) continue;
      ways.push(way);
      floor.take(way, ways.length);
    }
    if (ways.length > best.length) best = ways;
  }
  const order = rng.shuffle(best.map((_, i) => i));
  return { ways: order.map((i) => best[i]!), odd: order.indexOf(0) };
}
