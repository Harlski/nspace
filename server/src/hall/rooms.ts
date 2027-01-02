/**
 * The rooms of the Experience Hall: the hall itself, and one room for every run, which is laid when
 * the run starts and gone when it is over. Nothing here is ever saved.
 */
import type { DayNightState } from "../dayNight.js";
import { arcadePlan, isArcadeRoomId } from "../guests/arcadeRoom.js";
import { HALL_GAMES, type HallGameId } from "./catalog.js";

export type Tile = { x: number; z: number };
export type Bounds = { minX: number; maxX: number; minZ: number; maxZ: number };
export type Painted = Tile & { rgb: number };
/** A cube, unless it has a shape. `size` is how wide a shape is, 1 as usual. */
export type HallBlock = Painted & { y: number; shape?: "hex" | "sphere" | "pyramid"; size?: number; /** Half as high, and people walk through it: what a banner stands on. */ slab?: true };

/** What a room looks like when it is laid. `floor` lies outside of `bounds` and can have holes. `stand`: people who do not play are there. */
export type HallLayout = {
  bounds: Bounds;
  background: `#${string}`;
  spawn: Tile;
  base: Painted[];
  floor: Array<Painted & { stand?: true }>;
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

/** Doorways stand this far apart, and the first ones this far from the corner. */
const APART = 3;
const FROM_CORNER = 4;
/** The hall is square, with (0, 0) in the middle: from there no doorway is far. There is room for six in each wall. */
const HALF = 10;
/** So many tiles in front of a doorway have its color. */
const PATH = 3;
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
  return isHallRunRoomId(roomId) || isArcadeRoomId(roomId) ? { phase: 0, cycleMs: null, look: "dusk" } : undefined;
}

/** `front`: where somebody stands who comes back out of it. */
export type HallDoorway = { game: HallGameId; rgb: number; at: Tile; front: Tile };

/** One per game in the two walls that one looks at, in the order of the catalog and from the corner outward. */
export const HALL_DOORWAYS: readonly HallDoorway[] = HALL_GAMES.map((g, i) => {
  const along = -HALF + FROM_CORNER + (i >> 1) * APART;
  const [at, front] = i % 2 ? [{ x: -HALF, z: along }, { x: -HALF + 1, z: along }] : [{ x: along, z: -HALF }, { x: along, z: -HALF + 1 }];
  return { game: g.id, rgb: g.rgb, at, front };
});

/** The way out, back to the Hub. */
export const HALL_EXIT: Tile = { x: HALF, z: HALF };

/** The hall with a doorway for each of these games. Where others would be is wall. */
export function hallWith(games: ReadonlySet<HallGameId>): HallLayout {
  const base = new Map<string, Painted>();
  const paint = (x: number, z: number, rgb: number): void => void base.set(`${x},${z}`, { x, z, rgb });
  const blocks: HallLayout["blocks"] = [];
  const isWall = (x: number, z: number): boolean => x === -HALF || z === -HALF;
  for (let x = -HALF; x <= HALF; x++) for (let z = -HALF; z <= HALF; z++) paint(x, z, FLOOR[(x + z) & 1]!);
  const doors = HALL_DOORWAYS.filter((d) => games.has(d.game));
  for (const { at, front, rgb } of doors) {
    const [dx, dz] = [front.x - at.x, front.z - at.z];
    // The way to a doorway has its color.
    for (let k = 0; k <= PATH; k++) paint(at.x + k * dx, at.z + k * dz, rgb);
    for (const side of [-1, 1]) blocks.push({ x: at.x + side * dz, z: at.z + side * dx, y: 2, rgb: LAMP, shape: "sphere", size: 0.6 });
  }
  for (const { x, z } of base.values()) {
    if (isWall(x, z) && !doors.some((d) => d.at.x === x && d.at.z === z)) blocks.push({ x, z, y: 0, rgb: WALL }, { x, z, y: 1, rgb: WALL_TOP });
  }
  // Trees and crystals along the open sides, out of the way.
  for (const [i, t] of [{ x: HALF, z: -1 }, { x: -1, z: HALF }].entries()) {
    blocks.push({ ...t, y: 0, rgb: TRUNK, shape: "hex", size: 0.4 }, { ...t, y: 1, rgb: LEAVES[i]!, shape: "sphere", size: 1.2 });
  }
  for (const t of [{ x: HALF, z: 3 }, { x: 3, z: HALF }]) blocks.push({ ...t, y: 0, rgb: CRYSTAL, shape: "pyramid", size: 0.7 });
  return { bounds: { minX: -HALF, maxX: HALF, minZ: -HALF, maxZ: HALF }, background: "#2b1a5c", spawn: { x: 1, z: 1 }, base: [...base.values()], floor: [], blocks };
}
const HALL = hallWith(new Set(HALL_GAMES.map((g) => g.id)));

/* ---------------- lobbies ---------------- */

/** Tiles from the middle to the sides, across and deep. */
const LOBBY = { x: 5, z: 4 } as const;
const NIGHT = 0x141630;
/** So much of this color, and the rest is night. */
const inNight = (rgb: number, much: number): number =>
  [16, 8, 0].reduce((out, s) => out | (Math.round(((rgb >> s) & 255) * much + ((NIGHT >> s) & 255) * (1 - much)) << s), 0);

/** Where people of a game meet that is played in a world of its own: a platform in its color, with lamps in the corners. They come in at the back, where a card over a head covers nobody. */
export function lobbyFloor(rgb: number): HallLayout {
  const { x: w, z: d } = LOBBY;
  const base: Painted[] = [];
  for (let x = -w; x <= w; x++) {
    for (let z = -d; z <= d; z++) base.push({ x, z, rgb: inNight(rgb, Math.abs(x) === w || Math.abs(z) === d ? 0.62 : (x + z) & 1 ? 0.34 : 0.4) });
  }
  const blocks = [{ x: -w, z: -d }, { x: w, z: -d }, { x: -w, z: d }].flatMap((t): HallBlock[] => [
    { ...t, y: 0, rgb: inNight(rgb, 0.5), shape: "hex", size: 0.4 },
    { ...t, y: 1, rgb: LAMP, shape: "sphere", size: 0.6 },
  ]);
  return { bounds: { minX: -w, maxX: w, minZ: -d, maxZ: d }, background: "#0e1322", spawn: { x: 1 - w, z: 1 - d }, base, floor: [], blocks };
}

/** The tiles of a lobby where people stand who do not play. The floor of a game is not one of them. */
export function standOf({ base, floor, blocks }: HallLayout): Tile[] {
  const taken = new Set(blocks.map((b) => `${b.x},${b.z}`));
  return [...base, ...floor.filter((t) => t.stand)].filter((t) => !taken.has(`${t.x},${t.z}`)).map(({ x, z }) => ({ x, z }));
}

/* ---------------- rooms that are laid ---------------- */

const NOWHERE: Bounds = { minX: 0, maxX: 0, minZ: 0, maxZ: 0 };

/** Laid by the server and never saved: the hall, the rooms of runs, and the Arcade (`guests/arcadeRoom.ts`). */
const isLaidRoom = (roomId: string): boolean => roomId === EXPERIENCE_HALL_ROOM_ID || isHallRunRoomId(roomId) || isArcadeRoomId(roomId);

/** What such a room is made of, or null when it is another one. */
export function hallLayout(roomId: string): HallLayout | null {
  if (!isLaidRoom(roomId)) return null;
  if (isArcadeRoomId(roomId)) return arcadePlan().layout;
  return laid.get(roomId) ?? (roomId === EXPERIENCE_HALL_ROOM_ID ? HALL : null);
}

export function hallBounds(roomId: string): Bounds | null {
  if (!isLaidRoom(roomId)) return null;
  return { ...(hallLayout(roomId)?.bounds ?? NOWHERE) };
}
