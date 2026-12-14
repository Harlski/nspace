/**
 * Code-seeded Wilds zones. Every zone is its own room and shares one skeleton, west to east:
 *
 *   spawn + campfire + hub door | wall 1 (barrier) | middle | wall 2 (barrier) | waystone
 *        region 0               |   x = -4..-3     | reg. 1 |   x = 5..6       | region 2
 *
 * A barrier is paid once per run with materials that zone provides (one part always an enemy
 * drop), then ferries you across its wall. The waystone behind the second wall teleports you
 * to the next zone; the last one ends the run as cleared. Enemies get stronger and add new
 * telegraph shapes zone by zone.
 */
import type { EnemyKind, Inventory, NodeKind } from "./defs.js";
import { WILDS_ROOM_ID } from "./config.js";

export type WildsBounds = { minX: number; maxX: number; minZ: number; maxZ: number };

export const WILDS_BOUNDS: WildsBounds = { minX: -16, maxX: 15, minZ: -12, maxZ: 11 };

export const WILDS_SPAWN = { x: -14, z: 0 } as const;
/** West-edge door back to the Hub (chamber), in every zone. */
export const WILDS_HUB_DOOR = { x: -16, z: 0 } as const;
export const WILDS_CAMPFIRE = { x: -12, z: -2 } as const;

export type NodeSeed = { id: string; kind: NodeKind; x: number; z: number };
export type EnemySeed = { id: string; kind: EnemyKind; x: number; z: number };
export type WallStyle = "water" | "hedge" | "rock" | "crystal" | "lava";

/** One end of a barrier crossing. `barrier` ends charge `cost` once per run; `return` ends are free. */
export type GateSeed = {
  id: string;
  kind: "barrier" | "return";
  /** Shared by both ends of the same wall; what a run records once paid. */
  unlockId: string;
  name: string;
  x: number;
  z: number;
  toX: number;
  toZ: number;
  /** Region (0..2) you arrive in. */
  toRegion: number;
  cost: Inventory;
};

export type WaystoneSeed = { id: string; name: string; x: number; z: number };

export type ZoneDef = {
  /** 1-based; also the NIM reward multiplier key. */
  index: number;
  roomId: string;
  name: string;
  /** Short line shown on arrival. */
  blurb: string;
  palette: { ground: number; groundFar: number; bank: number; water: number };
  water: ReadonlyArray<[number, number]>;
  walls: ReadonlyArray<{ x: number; z: number; style: WallStyle }>;
  nodes: readonly NodeSeed[];
  enemies: readonly EnemySeed[];
  gates: readonly GateSeed[];
  waystone: WaystoneSeed;
};

export const WALL1_X = [-4, -3] as const;
export const WALL2_X = [5, 6] as const;
const GATE_Z = 0;

/** Which stretch of a zone a tile is in: 0 before wall 1, 1 between, 2 past wall 2. */
export function regionAt(x: number): number {
  if (x >= WALL2_X[1] + 1) return 2;
  if (x >= WALL1_X[1] + 1) return 1;
  return 0;
}

function rect(minX: number, maxX: number, minZ: number, maxZ: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let x = minX; x <= maxX; x++) for (let z = minZ; z <= maxZ; z++) out.push([x, z]);
  return out;
}

const POND = rect(-12, -9, 5, 8);

function wallTiles(xs: readonly number[], style: WallStyle) {
  return xs.flatMap((x) =>
    rect(x, x, WILDS_BOUNDS.minZ, WILDS_BOUNDS.maxZ).map(([wx, wz]) => ({ x: wx, z: wz, style }))
  );
}

function barrier(
  zone: number,
  n: 1 | 2,
  name: string,
  cost: Inventory
): GateSeed[] {
  const xs = n === 1 ? WALL1_X : WALL2_X;
  const west = xs[0] - 1;
  const east = xs[1] + 1;
  const unlockId = `z${zone}:b${n}`;
  return [
    {
      id: `gate:z${zone}:b${n}:fwd`,
      kind: "barrier",
      unlockId,
      name,
      x: west,
      z: GATE_Z,
      toX: east + 1,
      toZ: GATE_Z,
      toRegion: n,
      cost,
    },
    {
      id: `gate:z${zone}:b${n}:back`,
      kind: "return",
      unlockId,
      name: `Back across the ${name.toLowerCase()}`,
      x: east,
      z: GATE_Z,
      toX: west - 1,
      toZ: GATE_Z,
      toRegion: n - 1,
      cost: {},
    },
  ];
}

const seed =
  <K extends string>(kind: K) =>
  (x: number, z: number) => ({ id: `${kind}:${x},${z}`, kind, x, z });

const node = (kind: NodeKind) => seed(kind) as (x: number, z: number) => NodeSeed;
const tree = node("tree");
const rock = node("rock");
const copper = node("copperRock");
const fish = node("fishingSpot");
const reed = node("reedBed");
const peat = node("peatBank");
const iron = node("ironVein");
const crystal = node("crystalCluster");
const obsidian = node("obsidianRock");
const campfire = (): NodeSeed => ({
  id: "campfire",
  kind: "campfire",
  x: WILDS_CAMPFIRE.x,
  z: WILDS_CAMPFIRE.z,
});
const pondFish = (): NodeSeed[] => [fish(-12, 6), fish(-9, 7)];

const enemy = (kind: EnemyKind) => seed(kind) as (x: number, z: number) => EnemySeed;
const slime = enemy("slime");
const mushroom = enemy("mushroom");
const beetle = enemy("beetle");
const toad = enemy("toad");
const wisp = enemy("wisp");
const bat = enemy("bat");
const golem = enemy("golem");
const imp = enemy("imp");
const brute = enemy("brute");

const waystone = (zone: number, name: string): WaystoneSeed => ({
  id: `waystone:z${zone}`,
  name,
  x: 13,
  z: 0,
});

export const ZONES: readonly ZoneDef[] = [
  {
    index: 1,
    roomId: WILDS_ROOM_ID,
    name: "Meadow",
    blurb: "Bridge the river with wood and stone, then cut through the brambles.",
    palette: { ground: 0x5f9e4a, groundFar: 0x3f7a3a, bank: 0xd8c38a, water: 0x2f7fc1 },
    water: [...POND, ...WALL1_X.flatMap((x) => rect(x, x, WILDS_BOUNDS.minZ, WILDS_BOUNDS.maxZ))],
    walls: [...wallTiles(WALL1_X, "water"), ...wallTiles(WALL2_X, "hedge")],
    nodes: [
      campfire(),
      ...pondFish(),
      tree(-13, -9),
      tree(-11, -10),
      tree(-8, -9),
      tree(-12, -6),
      tree(-7, -7),
      tree(-14, 9),
      tree(-7, 9),
      rock(-6, -2),
      rock(-14, -4),
      rock(-7, 4),
      // middle: copper for the brambles
      copper(1, -4),
      copper(3, 4),
      copper(-1, 6),
      tree(0, -9),
      tree(3, -7),
      tree(3, 9),
      rock(1, -10),
      // far side
      tree(9, -9),
      tree(13, -8),
      tree(10, 9),
      tree(14, 7),
      rock(12, -4),
    ],
    enemies: [
      slime(-8, -4),
      slime(-6, 2),
      mushroom(-9, -1),
      slime(-10, 10),
      beetle(1, -7),
      beetle(2, 7),
      mushroom(0, 2),
      slime(3, -2),
      beetle(10, -4),
      mushroom(10, 4),
      slime(12, 8),
      slime(11, -7),
    ],
    gates: [
      ...barrier(1, 1, "River bridge", { wood: 6, stone: 3, gel: 2 }),
      ...barrier(1, 2, "Bramble thicket", { copper: 3, shell: 2 }),
    ],
    waystone: waystone(1, "Waystone to the Mire"),
  },
  {
    index: 2,
    roomId: `${WILDS_ROOM_ID}-2`,
    name: "Mire",
    blurb: "Toads lash in straight lines; wisps burst in a ring - stand close to dodge it.",
    palette: { ground: 0x5d6b3c, groundFar: 0x4b5832, bank: 0x6e5c3c, water: 0x355e4f },
    water: [...POND, ...WALL1_X.flatMap((x) => rect(x, x, WILDS_BOUNDS.minZ, WILDS_BOUNDS.maxZ))],
    walls: [...wallTiles(WALL1_X, "water"), ...wallTiles(WALL2_X, "hedge")],
    nodes: [
      campfire(),
      ...pondFish(),
      reed(-13, -8),
      reed(-10, -9),
      reed(-7, -7),
      reed(-8, 10),
      reed(-13, 9),
      tree(-6, -10),
      tree(-14, -5),
      peat(0, -8),
      peat(2, -4),
      peat(-1, 6),
      peat(3, 8),
      reed(1, 10),
      peat(10, -8),
      reed(12, 8),
      tree(14, -10),
    ],
    enemies: [
      toad(-8, -3),
      toad(-7, 4),
      toad(-11, -6),
      wisp(0, -2),
      wisp(2, 4),
      wisp(0, 9),
      toad(3, -9),
      wisp(10, -3),
      toad(11, 5),
      wisp(14, 9),
      toad(9, 9),
    ],
    gates: [
      ...barrier(2, 1, "Reed boardwalk", { reed: 6, toadSkin: 2 }),
      ...barrier(2, 2, "Wisp ward", { peat: 4, wispDust: 3 }),
    ],
    waystone: waystone(2, "Waystone to the Crystal Hollow"),
  },
  {
    index: 3,
    roomId: `${WILDS_ROOM_ID}-3`,
    name: "Crystal Hollow",
    blurb: "Bats bite fast. Golems slam in a cross, then again where you stand.",
    palette: { ground: 0x5d5a6e, groundFar: 0x4a4760, bank: 0x6f6a80, water: 0x2b4f7a },
    water: [...POND],
    walls: [...wallTiles(WALL1_X, "rock"), ...wallTiles(WALL2_X, "crystal")],
    nodes: [
      campfire(),
      ...pondFish(),
      iron(-13, -8),
      iron(-9, -9),
      iron(-7, -5),
      iron(-8, 10),
      rock(-13, -5),
      rock(-14, 9),
      crystal(0, -8),
      crystal(3, -5),
      crystal(-1, 6),
      crystal(2, 9),
      iron(3, 2),
      crystal(11, -8),
      crystal(13, 9),
      iron(9, 9),
    ],
    enemies: [
      bat(-8, -2),
      bat(-7, 4),
      bat(-11, -7),
      golem(1, -3),
      golem(1, 6),
      bat(3, -9),
      golem(10, -3),
      bat(12, 5),
      bat(9, -8),
      golem(11, 7),
    ],
    gates: [
      ...barrier(3, 1, "Iron grate", { iron: 5, batWing: 3 }),
      ...barrier(3, 2, "Crystal seal", { crystal: 4, coreShard: 2 }),
    ],
    waystone: waystone(3, "Waystone to Ember Ridge"),
  },
  {
    index: 4,
    roomId: `${WILDS_ROOM_ID}-4`,
    name: "Ember Ridge",
    blurb: "Imps throw fire from range. Brutes charge a wide line, then quake.",
    palette: { ground: 0x4a3c36, groundFar: 0x3a2f2c, bank: 0x6b4a3a, water: 0x3a6f8a },
    water: [...POND],
    walls: [...wallTiles(WALL1_X, "lava"), ...wallTiles(WALL2_X, "rock")],
    nodes: [
      campfire(),
      ...pondFish(),
      obsidian(-13, -8),
      obsidian(-9, -9),
      obsidian(-7, -5),
      obsidian(-8, 10),
      obsidian(-13, 9),
      rock(-14, -5),
      obsidian(0, -8),
      obsidian(3, 8),
      rock(2, -10),
      obsidian(10, -8),
      rock(14, 9),
    ],
    enemies: [
      imp(-8, -2),
      imp(-7, 4),
      imp(-11, -7),
      brute(1, -3),
      brute(1, 5),
      imp(3, -9),
      brute(10, -3),
      imp(12, 5),
      imp(9, 9),
    ],
    gates: [
      ...barrier(4, 1, "Obsidian bridge", { obsidian: 5, ember: 3 }),
      ...barrier(4, 2, "Magma gate", { obsidian: 3, horn: 2 }),
    ],
    waystone: waystone(4, "Summit waystone"),
  },
];

export const WILDS_ZONE_COUNT = ZONES.length;

export function zoneByRoomId(roomId: string): ZoneDef | null {
  return ZONES.find((z) => z.roomId === roomId) ?? null;
}

export function zoneByIndex(index: number): ZoneDef | null {
  return ZONES.find((z) => z.index === index) ?? null;
}

/** NIM multiplier per zone (only matters once WILDS_NIM_REWARD_SCALE is above 0). */
export const ZONE_NIM_MULTIPLIER: Record<number, number> = { 1: 1, 2: 2, 3: 3.5, 4: 5 };

function hash2(x: number, z: number): number {
  let h = (x * 374761393 + z * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function shade(rgb: number, f: number): number {
  const r = Math.min(255, Math.max(0, Math.round(((rgb >> 16) & 255) * f)));
  const g = Math.min(255, Math.max(0, Math.round(((rgb >> 8) & 255) * f)));
  const b = Math.min(255, Math.max(0, Math.round((rgb & 255) * f)));
  return (r << 16) | (g << 8) | b;
}

const WALL_FLOOR: Record<WallStyle, number> = {
  water: -1, // palette water
  hedge: 0x2f5a2a,
  rock: 0x5a5550,
  crystal: 0x7a6fa8,
  lava: 0xe2521c,
};

/** Floor tint per tile: ground (darker past wall 2), banks next to water, water, walls. */
export function wildsFloorColors(zone: ZoneDef): Array<{ x: number; z: number; colorRgb: number }> {
  const water = new Set(zone.water.map(([x, z]) => `${x},${z}`));
  const walls = new Map(zone.walls.map((w) => [`${w.x},${w.z}`, w.style]));
  const nearWater = (x: number, z: number): boolean => {
    for (let dx = -1; dx <= 1; dx++)
      for (let dz = -1; dz <= 1; dz++) if (water.has(`${x + dx},${z + dz}`)) return true;
    return false;
  };
  const out: Array<{ x: number; z: number; colorRgb: number }> = [];
  for (let x = WILDS_BOUNDS.minX; x <= WILDS_BOUNDS.maxX; x++) {
    for (let z = WILDS_BOUNDS.minZ; z <= WILDS_BOUNDS.maxZ; z++) {
      const n = hash2(x, z);
      const k = `${x},${z}`;
      const wall = walls.get(k);
      let base: number;
      if (water.has(k)) base = zone.palette.water;
      else if (wall) base = WALL_FLOOR[wall] < 0 ? zone.palette.water : WALL_FLOOR[wall];
      else if (nearWater(x, z)) base = zone.palette.bank;
      else if (regionAt(x) === 2) base = zone.palette.groundFar;
      else base = zone.palette.ground;
      out.push({ x, z, colorRgb: shade(base, 0.92 + n * 0.16) });
    }
  }
  out.push({ x: WILDS_HUB_DOOR.x, z: WILDS_HUB_DOOR.z, colorRgb: 0xb9a37a });
  return out;
}

/** Tiles nobody may stand on: water, walls, resource nodes, gates, the waystone. */
export function wildsStaticBlockedTiles(zone: ZoneDef): Array<{ x: number; z: number }> {
  const keys = new Set<string>();
  for (const [x, z] of zone.water) keys.add(`${x},${z}`);
  for (const w of zone.walls) keys.add(`${w.x},${w.z}`);
  for (const n of zone.nodes) keys.add(`${n.x},${n.z}`);
  for (const g of zone.gates) keys.add(`${g.x},${g.z}`);
  keys.add(`${zone.waystone.x},${zone.waystone.z}`);
  return [...keys].map((k) => {
    const [x, z] = k.split(",").map(Number);
    return { x: x!, z: z! };
  });
}
