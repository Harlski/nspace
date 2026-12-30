/**
 * The Vault: rooms of a museum at night, one behind the other, and the lamps that go over their floors. The
 * server and the client have the same file (`hallShared.test.ts`).
 */
import { keyOf, type Hop, type Tile } from "./hops.js";

export const VAULT_WIDE = 7;
export const VAULT_DEEP = 9;
export const VAULT_Z = VAULT_DEEP + 1;
/** `way`: where a lamp goes, from one to the next and back to the first. */
export type Lamp = {
  way: Tile[];
  /** Tiles in a second. */
  pace: number;
  /** Tiles from the middle of its light to the edge. */
  wide: number;
  /** Where on its way it began, in ms. */
  turn: number;
  /** It has stood still for so long, and stops from here to there to look at somebody. */
  lost: number;
  stops: number;
  goes: number;
};
export type VaultRoom = {
  n: number;
  into: number;
  out: number;
  /** Cases in the way, counted like the tiles of the room from its corner at the back on the left. */
  cases: number[];
  gems: number[];
  lamps: Lamp[];
};

export const vaultFront = (n: number): number => -n * VAULT_Z;
export const vaultAt = (z: number): number => Math.floor(-z / VAULT_Z) + 0;
export const tileIn = (n: number, i: number): Tile => ({ x: i % VAULT_WIDE, z: vaultFront(n) - (VAULT_DEEP - 1) + Math.floor(i / VAULT_WIDE) });

/** Tiles to stand on. The gap at the front of a room has closed behind them. */
export function vaultMap(rooms: readonly VaultRoom[]): (x: number, z: number) => boolean {
  const open = new Set<string>();
  for (const r of rooms) {
    for (let i = 0; i < VAULT_WIDE * VAULT_DEEP; i++) {
      if (r.cases.includes(i)) continue;
      const { x, z } = tileIn(r.n, i);
      open.add(keyOf(x, z));
    }
    open.add(keyOf(r.out, vaultFront(r.n) - VAULT_DEEP));
  }
  return (x, z) => open.has(keyOf(x, z));
}

/** A lamp stands for a moment where it turns. */
const CORNER_MS = 450;
/** In the tiles of its room. */
export function lampAt(l: Lamp, t: number): Tile {
  // Stopped, its own time stands still.
  const own = t < l.stops || !l.goes ? t - l.lost : t < l.goes ? l.stops - l.lost : t - l.lost - (l.goes - l.stops);
  const legs = l.way.map((a, i) => {
    const b = l.way[(i + 1) % l.way.length]!;
    return { a, b, ms: (Math.hypot(b.x - a.x, b.z - a.z) / l.pace) * 1000 + CORNER_MS };
  });
  const round = legs.reduce((sum, g) => sum + g.ms, 0);
  let at = (((own + l.turn) % round) + round) % round;
  for (const { a, b, ms } of legs) {
    if (at < ms) {
      const p = Math.min(1, at / Math.max(1, ms - CORNER_MS));
      return { x: a.x + (b.x - a.x) * p, z: a.z + (b.z - a.z) * p };
    }
    at -= ms;
  }
  return l.way[0]!;
}

/** Light is on or off: a tile is in it, or it is not. */
export const isLit = (l: Lamp, middle: Tile, x: number, z: number): boolean => Math.hypot(x - middle.x, z - middle.z) <= l.wide;

/** Whoever stands still when a lamp stops at them passes for a statue. So long do they have to let go of a key. */
export const FREEZE_MS = 700;
/** So long does it look, and longer every time. */
export const lookMs = (before: number): number => 1200 + 300 * Math.min(6, before);
/** Then none of them looks at the same one for a while: nobody only stands and waits for one lamp after the other. */
export const REST_MS = 1600;

/** A lamp has stopped at somebody, from here to there. */
export type Look = { from: number; until: number };
/** Whoever goes on a moment before it does is not caught either. */
const EARLY_MS = 150;
/** They have not stood still in its light. */
export const movedIn = (hops: readonly Hop[], look: Look, t: number): boolean => hops.some((h) => h.ms > 0 && h.at > look.from + FREEZE_MS && h.at < look.until - EARLY_MS && h.at <= t);

/** Alone: until the morning comes into a room, from when they came in. The first one is there to learn it, and then it comes sooner every time. */
export const dawnAfter = (n: number): number => (n ? 22_000 - 900 * n : 34_000);
/** Morning comes through the door, row by row from the front of the room. */
export const DAWN_ROW_MS = 1500;
/** Rows of the room that are in the light of the morning. */
export const dawnRows = (dawn: number, t: number): number => (dawn && t >= dawn ? Math.min(VAULT_DEEP + 1, 1 + Math.floor((t - dawn) / DAWN_ROW_MS)) : 0);

/** The morning is seen on a row for so long before it catches somebody there. */
export const DAWN_LATE_MS = 400;

/** Which of six colors a gem has. */
export const hueOf = (n: number, i: number): number => (n * 3 + i) % 6;
export const GEM_POINTS = 10;
export const ROOM_POINTS = 20;

/** So long a step takes: with every gem in the bag they are a little slower. */
export const loadMs = (gems: number): number => 150 * (1 + 0.1 * Math.min(6, gems));
