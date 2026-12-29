/**
 * The rooms of the Experience Hall: the hall itself, and one room for every run, which is laid when
 * the run starts and gone when it is over. Nothing here is ever saved.
 */
import type { DayNightState } from "../dayNight.js";
import { HALL_GAMES, type HallGameId } from "./catalog.js";

export type Tile = { x: number; z: number };
export type Bounds = { minX: number; maxX: number; minZ: number; maxZ: number };
export type Painted = Tile & { rgb: number };
/** A cube, unless it has a shape. `size` is how wide a shape is, 1 as usual. */
export type HallBlock = Painted & { y: number; shape?: "hex" | "sphere" | "pyramid"; size?: number };

/** What a room looks like when it is laid. `floor` lies outside of `bounds` and can have holes. */
export type HallLayout = {
  bounds: Bounds;
  background: `#${string}`;
  spawn: Tile;
  base: Painted[];
  floor: Painted[];
  blocks: HallBlock[];
};

export const EXPERIENCE_HALL_ROOM_ID = "experiences";
const RUN_PREFIX = "xp-";

export const isHallRunRoomId = (roomId: string): boolean => roomId.startsWith(RUN_PREFIX);
export const hallRunRoomId = (key: string): string => `${RUN_PREFIX}${key}`;

const laid = new Map<string, HallLayout>();
export function keepHallLayout(roomId: string, layout: HallLayout | null): void {
  if (layout) laid.set(roomId, layout);
  else laid.delete(roomId);
}

/* ---------------- the hall ---------------- */

/** Doorways stand this far apart. */
const APART = 4;
const DEPTH = 7;
const FLOOR = [0x7d60ea, 0x8d70f6] as const;
const WALL = 0x9a7aff;
const WALL_TOP = 0xc3a4ff;
const LAMP = 0xffeaa0;
const TRUNK = 0xa070d0;
const LEAVES = [0xff86dc, 0xd596ff] as const;
const CRYSTAL = 0x5ce8ff;

/** The sky over the hall: it slowly goes from violet to pink and back. */
const SKY_MS = 90_000;
/** Over a game it is dark and calm, so nothing takes the eye off the floor. Undefined for all other rooms. */
export function hallSky(roomId: string, now: number): DayNightState | undefined {
  if (roomId === EXPERIENCE_HALL_ROOM_ID) return { phase: (now % SKY_MS) / SKY_MS, cycleMs: SKY_MS, look: "violet" };
  return isHallRunRoomId(roomId) ? { phase: 0, cycleMs: null, look: "dusk" } : undefined;
}

/** `front`: where somebody stands who comes back out of it. */
export type HallDoorway = { game: HallGameId; rgb: number; at: Tile; front: Tile };

/** One per game along the back wall, in the order of the catalog. */
export const HALL_DOORWAYS: readonly HallDoorway[] = HALL_GAMES.map((g, i) => {
  const at = { x: (i - Math.floor((HALL_GAMES.length - 1) / 2)) * APART, z: 0 };
  return { game: g.id, rgb: g.rgb, at, front: { x: at.x, z: at.z + 1 } };
});

/** The way out, back to the Hub. */
export const HALL_EXIT: Tile = { x: 0, z: DEPTH };

/** The hall with a doorway for each of these games. Where others would be is wall. */
export function hallWith(games: ReadonlySet<HallGameId>): HallLayout {
  const xs = HALL_DOORWAYS.map((d) => d.at.x);
  const bounds = { minX: Math.min(-4, ...xs.map((x) => x - 3)), maxX: Math.max(4, ...xs.map((x) => x + 3)), minZ: 0, maxZ: DEPTH };
  const base: Painted[] = [];
  const blocks: HallLayout["blocks"] = [];
  for (let x = bounds.minX; x <= bounds.maxX; x++) {
    const door = HALL_DOORWAYS.find((d) => d.at.x === x && games.has(d.game));
    // The way to a doorway has its color.
    for (let z = 0; z <= DEPTH; z++) base.push({ x, z, rgb: door && z <= 3 ? door.rgb : FLOOR[(x + z) & 1]! });
    if (!door) blocks.push({ x, z: 0, y: 0, rgb: WALL }, { x, z: 0, y: 1, rgb: WALL_TOP });
    if (HALL_DOORWAYS.some((d) => games.has(d.game) && Math.abs(d.at.x - x) === 1)) blocks.push({ x, z: 0, y: 2, rgb: LAMP, shape: "sphere", size: 0.6 });
  }
  // A tree and a crystal on each side, out of the way.
  for (const [i, x] of [bounds.minX, bounds.maxX].entries()) {
    blocks.push({ x, z: 3, y: 0, rgb: TRUNK, shape: "hex", size: 0.4 }, { x, z: 3, y: 1, rgb: LEAVES[i]!, shape: "sphere", size: 1.2 });
    blocks.push({ x, z: DEPTH, y: 0, rgb: CRYSTAL, shape: "pyramid", size: 0.7 });
  }
  return { bounds, background: "#2b1a5c", spawn: { x: 0, z: DEPTH - 2 }, base, floor: [], blocks };
}
const HALL = hallWith(new Set(HALL_GAMES.map((g) => g.id)));

/* ---------------- rooms that are laid ---------------- */

const NOWHERE: Bounds = { minX: 0, maxX: 0, minZ: 0, maxZ: 0 };

/** The hall or a room of a run, or null when it is neither. */
export function hallLayout(roomId: string): HallLayout | null {
  if (roomId !== EXPERIENCE_HALL_ROOM_ID && !isHallRunRoomId(roomId)) return null;
  return laid.get(roomId) ?? (roomId === EXPERIENCE_HALL_ROOM_ID ? HALL : null);
}

export function hallBounds(roomId: string): Bounds | null {
  if (roomId !== EXPERIENCE_HALL_ROOM_ID && !isHallRunRoomId(roomId)) return null;
  return { ...(hallLayout(roomId)?.bounds ?? NOWHERE) };
}
