/**
 * Dice: a placed block with a `die` prop. A player who walks into one makes it roll a few tiles
 * away and show a new face. This file decides where and what; `rooms.ts` moves the block.
 */
import { randomInt } from "node:crypto";
import type { TerrainProps } from "../grid.js";

export type DieProps = NonNullable<TerrainProps["die"]>;
export type Tile = { x: number; z: number };

/** The last roll, for as long as the die cannot be rolled again. Never saved. */
export type DieRoll = { address: string; displayName: string; until: number };

/**
 * Sent to clients. `roll` says who rolled it and how many ms it still cannot be rolled; `from` in
 * it only comes with the change that rolled the die, so that they show that once.
 */
export type DieWire = {
  face: number;
  roll?: { address: string; displayName: string; leftMs: number; from?: { x: number; z: number; ms: number } };
};

/** Dice in one room, or on one plot of the map. */
export const MAX_DICE = 12;
/** How far a die rolls from the tile it was put on, so it stays where its builder wanted it. */
export const DIE_ROAM_TILES = 5;
/** Once it lies still the result stands for this long. Clients show it as a ring: `DIE_REST_MS` in `client/src/dice/die.ts`. */
export const DIE_REST_MS = 5000;

const MIN_ROLL_TILES = 2;
const MAX_ROLL_TILES = 4;
/** The walker has left the middle of the tile next to the die, and is on the way to it. */
const REACH_TILES = 0.45;

/** Eight directions, clockwise, 45° apart. */
const DIRS: readonly (readonly [number, number])[] = [
  [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1],
];

export function rollFace(): number {
  return randomInt(1, 7);
}

export function newDie(x: number, z: number): DieProps {
  return { face: rollFace(), homeX: x, homeZ: z };
}

export function dieWire(die: DieProps): DieWire {
  const face = Math.floor(Number(die.face));
  return { face: face >= 1 && face <= 6 ? face : 1 };
}

export function rollWire(roll: DieRoll | undefined, now: number): DieWire["roll"] {
  return roll && roll.until > now ? { address: roll.address, displayName: roll.displayName, leftMs: roll.until - now } : undefined;
}

/** The tile a walking player is about to be on, or null when they stand still. */
export function tileAhead(p: { x: number; z: number; vx: number; vz: number }): Tile | null {
  const speed = Math.hypot(p.vx, p.vz);
  if (speed < 1e-3) return null;
  return {
    x: Math.round(p.x + (p.vx / speed) * REACH_TILES),
    z: Math.round(p.z + (p.vz / speed) * REACH_TILES),
  };
}

export function isWalkingTo(p: { x: number; z: number; vx: number; vz: number }, tile: Tile): boolean {
  return (tile.x - p.x) * p.vx + (tile.z - p.z) * p.vz > 1e-6;
}

/**
 * Where a die ends up. It leaves roughly the way it was pushed, stops at the first tile it may
 * not enter, and goes sideways or back when there is no way ahead. In a closed spot it rolls
 * without leaving its tile.
 */
export function rollTo(o: {
  from: Tile;
  push: { vx: number; vz: number };
  home: Tile;
  mayEnter: (x: number, z: number) => boolean;
  /** Someone is here or about to be: the die may pass, and stops here only when there is nowhere else. */
  taken?: (x: number, z: number) => boolean;
  random?: () => number;
}): Tile {
  const random = o.random ?? Math.random;
  const roams = (x: number, z: number): boolean =>
    Math.max(Math.abs(x - o.home.x), Math.abs(z - o.home.z)) <= DIE_ROAM_TILES;
  const free = (x: number, z: number): boolean => roams(x, z) && o.mayEnter(x, z);

  const ahead = Math.round(Math.atan2(o.push.vz, o.push.vx) / (Math.PI / 4));
  const side = random() < 0.5 ? 1 : -1;
  const veer = random() < 2 / 3 ? [side, 0, -side] : [0, side, -side];
  const turns = [...veer, 2 * side, -2 * side, 3 * side, -3 * side, 4];
  const reach = MIN_ROLL_TILES + Math.floor(random() * (MAX_ROLL_TILES - MIN_ROLL_TILES + 1));

  let fallback: Tile | null = null;
  for (const turn of turns) {
    const [dx, dz] = DIRS[(ahead + turn + 16) % 8]!;
    let { x, z } = o.from;
    let end: Tile | null = null;
    for (let step = 0; step < reach; step++) {
      // Never through the gap between two blocks that touch at a corner.
      if (dx && dz && !(o.mayEnter(x + dx, z) && o.mayEnter(x, z + dz))) break;
      x += dx;
      z += dz;
      if (!free(x, z)) break;
      if (o.taken?.(x, z)) fallback ??= { x, z };
      else end = { x, z };
    }
    if (end) return end;
  }
  return fallback ?? o.from;
}

/** How long the roll takes to watch. */
export function rollMs(from: Tile, to: Tile): number {
  return 700 + 150 * Math.max(Math.abs(to.x - from.x), Math.abs(to.z - from.z));
}
