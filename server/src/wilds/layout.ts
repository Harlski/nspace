/**
 * Code-seeded Wilds zones. Every zone is its own room and shares one skeleton, west to east:
 *
 *   spawn + campfire + hub door | wall 1 (barrier) | middle | wall 2 (barrier) | waystone
 *        region 0               |   x = -4..-3     | reg. 1 |   x = 5..6       | region 2
 *
 * A barrier is paid once per run with materials that zone provides (one part always an enemy
 * drop), then ferries you across its wall. The waystone behind the second wall teleports you
 * to the next zone. Enemies get stronger and add new telegraph shapes zone by zone.
 *
 * After Ember Ridge the Wilds open up: Frostfell and Stormcrown are wider open-world zones
 * (rivers with fords, ridges, chasms) with no barriers. Their waystone is attuned once per run
 * with drops from that zone's much harder enemies; the last one ends the run as cleared.
 *
 * Every zone has a safe camp around the entrance (spawn, campfire): enemies can't enter it or
 * target anyone inside, telegraphs are clipped at its edge, and nobody attacks out of it.
 */
import type { EnemyKind, Inventory, NodeKind } from "./defs.js";
import { WILDS_ROOM_ID } from "./config.js";

export type WildsBounds = { minX: number; maxX: number; minZ: number; maxZ: number };

export const WILDS_BOUNDS: WildsBounds = { minX: -16, maxX: 15, minZ: -12, maxZ: 11 };

export const WILDS_SPAWN = { x: -14, z: 0 } as const;
/** West-edge door back to the Hub (chamber), in every zone. */
export const WILDS_HUB_DOOR = { x: -16, z: 0 } as const;
export const WILDS_CAMPFIRE = { x: -12, z: -2 } as const;
/**
 * Camp stone, in every zone's safe camp: fast travel to zones you have reached, today's
 * ranked run (zone 1) and the leaderboard. On the west edge, left of the Hub door on screen.
 */
export const WILDS_CAMP_STONE = { id: "campstone", x: -16, z: 2 } as const;

export type NodeSeed = { id: string; kind: NodeKind; x: number; z: number };
export type EnemySeed = { id: string; kind: EnemyKind; x: number; z: number };
export type WallStyle = "water" | "hedge" | "rock" | "crystal" | "lava" | "ice";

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

export type WaystoneSeed = {
  id: string;
  name: string;
  x: number;
  z: number;
  /** Open zones: attunement paid once per run before the waystone works. */
  cost?: Inventory;
};

/** Inclusive tile rectangle. */
export type TileRect = { minX: number; maxX: number; minZ: number; maxZ: number };

/** The entrance camp, the same in every zone: spawn, hub door and campfire. */
export const SAFE_CAMP: TileRect = { minX: -16, maxX: -11, minZ: -4, maxZ: 3 };

export function inRect(r: TileRect, x: number, z: number): boolean {
  return x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ;
}

export type ZoneDef = {
  /** 1-based; also the NIM reward multiplier key. */
  index: number;
  roomId: string;
  name: string;
  /** Short line shown on arrival. */
  blurb: string;
  bounds: WildsBounds;
  /** Safe camp around the entrance. */
  safe: TileRect;
  /** Open-world zone (no barriers; the waystone has an attunement cost). */
  open?: boolean;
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

/** Run unlock id recorded when an open zone's waystone is attuned. */
export const waystoneUnlockId = (zone: number): string => `z${zone}:waystone`;

const wolf = enemy("wolf");
const yeti = enemy("yeti");
const hawk = enemy("hawk");
const titan = enemy("titan");

/**
 * Open-world zones: 48 x 34 tiles, about twice the area of a skeleton zone. Kept at most 47
 * tiles east of the camp so the client's floor-mesh window (about 27 tiles around the player)
 * covers the whole map from anywhere in it - no objects floating over unloaded floor.
 */
export const OPEN_BOUNDS: WildsBounds = { minX: -16, maxX: 31, minZ: -17, maxZ: 16 };

/**
 * Tiles along a polyline, `half` tiles either side (a square brush), minus any tile whose z
 * (or x, for `gapAxis` "x") falls in one of the `gaps` - fords and bridges.
 */
function stroke(
  pts: ReadonlyArray<[number, number]>,
  half: number,
  gaps: ReadonlyArray<[number, number]> = [],
  gapAxis: "x" | "z" = "z"
): Array<[number, number]> {
  const keys = new Set<string>();
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, az] = pts[i]!;
    const [bx, bz] = pts[i + 1]!;
    const steps = Math.max(Math.abs(bx - ax), Math.abs(bz - az)) * 2;
    for (let s = 0; s <= steps; s++) {
      const cx = Math.round(ax + ((bx - ax) * s) / Math.max(1, steps));
      const cz = Math.round(az + ((bz - az) * s) / Math.max(1, steps));
      for (let dx = -half; dx <= half; dx++)
        for (let dz = -half; dz <= half; dz++) keys.add(`${cx + dx},${cz + dz}`);
    }
  }
  const out: Array<[number, number]> = [];
  for (const k of keys) {
    const [x, z] = k.split(",").map(Number) as [number, number];
    const g = gapAxis === "z" ? z : x;
    if (gaps.some(([lo, hi]) => g >= lo && g <= hi)) continue;
    if (x < OPEN_BOUNDS.minX || x > OPEN_BOUNDS.maxX || z < OPEN_BOUNDS.minZ || z > OPEN_BOUNDS.maxZ) continue;
    out.push([x, z]);
  }
  return out;
}

const asWalls = (tiles: ReadonlyArray<[number, number]>, style: WallStyle) =>
  tiles.map(([x, z]) => ({ x, z, style }));

// Frostfell: a frozen river with two fords, rock ridges, and a second river with one ford
// guarding the attunement waystone in the far east.
const FROST_RIVER_A = stroke(
  [
    [1, -17],
    [3, -9],
    [2, -3],
    [4, 4],
    [2, 10],
    [3, 16],
  ],
  1,
  [
    [-12, -11],
    [6, 7],
  ]
);
const FROST_RIVER_B = stroke(
  [
    [22, -17],
    [21, -6],
    [23, 5],
    [22, 16],
  ],
  1,
  [[-1, 1]]
);
const FROST_RIDGES = [
  ...stroke(
    [
      [11, -17],
      [12, -10],
      [11, -4],
    ],
    0
  ),
  ...stroke(
    [
      [15, 6],
      [17, 11],
      [16, 16],
    ],
    0
  ),
  ...stroke(
    [
      [-6, 12],
      [-1, 14],
    ],
    0
  ),
];
const FROST_ICE = [
  ...stroke([[7, -3], [9, -2]], 0),
  ...stroke([[16, -14], [18, -13]], 0),
  ...stroke([[26, 12], [28, 13]], 0),
  ...stroke([[-7, -13], [-5, -12]], 0),
];

// Stormcrown: a diagonal chasm with two bridges, crystal spires, and a last chasm with a
// single bridge in front of the summit waystone.
const STORM_CHASM_A = stroke(
  [
    [-3, -17],
    [1, -6],
    [4, 3],
    [7, 16],
  ],
  1,
  [
    [-9, -8],
    [8, 9],
  ]
);
const STORM_CHASM_B = stroke(
  [
    [24, -17],
    [23, -4],
    [25, 6],
    [24, 16],
  ],
  1,
  [[2, 3]]
);
const STORM_SPIRES = [
  ...stroke([[13, -12], [15, -6], [14, -2]], 0),
  ...stroke([[18, 3], [20, 8], [19, 13]], 0),
  ...stroke([[-9, -14], [-6, -12]], 0),
  ...stroke([[9, -16], [11, -15]], 0),
];
const STORM_ROCKS = [
  ...stroke([[16, -15], [18, -14]], 0),
  ...stroke([[10, 6], [11, 8]], 0),
  ...stroke([[27, 10], [29, 11]], 0),
  ...stroke([[27, -11], [29, -12]], 0),
];

export const ZONES: readonly ZoneDef[] = [
  {
    index: 1,
    roomId: WILDS_ROOM_ID,
    name: "Meadow",
    blurb: "Bridge the river with wood and stone, then cut through the brambles.",
    bounds: WILDS_BOUNDS,
    safe: SAFE_CAMP,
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
    bounds: WILDS_BOUNDS,
    safe: SAFE_CAMP,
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
    bounds: WILDS_BOUNDS,
    safe: SAFE_CAMP,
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
    bounds: WILDS_BOUNDS,
    safe: SAFE_CAMP,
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
    waystone: waystone(4, "Waystone to Frostfell"),
  },
  {
    index: 5,
    roomId: `${WILDS_ROOM_ID}-5`,
    name: "Frostfell",
    blurb: "The Wilds open up. Wolves bite twice; yetis sweep wide, then burst in a ring.",
    bounds: OPEN_BOUNDS,
    safe: SAFE_CAMP,
    open: true,
    palette: { ground: 0xc9d6df, groundFar: 0xaebfcc, bank: 0xe6eef3, water: 0x7fb3d5 },
    water: [...POND, ...FROST_RIVER_A, ...FROST_RIVER_B],
    walls: [...asWalls(FROST_RIDGES, "rock"), ...asWalls(FROST_ICE, "ice")],
    nodes: [
      campfire(),
      ...pondFish(),
      tree(-14, -8),
      tree(-10, -12),
      tree(-13, 11),
      rock(-8, -6),
      iron(-3, -15),
      tree(-1, 9),
      rock(-2, -6),
      // between the rivers
      tree(7, -14),
      tree(9, 13),
      iron(8, -7),
      crystal(14, -15),
      crystal(13, 12),
      iron(18, -3),
      tree(19, 14),
      rock(9, 4),
      // far east
      crystal(30, -14),
      crystal(30, 14),
      iron(26, -2),
      tree(31, 6),
    ],
    enemies: [
      wolf(-4, -9),
      wolf(-3, 5),
      wolf(-2, -1),
      wolf(7, -11),
      wolf(8, 9),
      wolf(9, -1),
      yeti(12, 5),
      wolf(15, -8),
      wolf(16, 1),
      yeti(18, -9),
      wolf(19, 9),
      yeti(19, 3),
      yeti(26, -7),
      yeti(26, 8),
      wolf(29, -11),
      wolf(29, 11),
      wolf(28, 3),
    ],
    gates: [],
    waystone: {
      id: "waystone:z5",
      name: "Waystone to Stormcrown",
      x: 29,
      z: 0,
      cost: { wolfPelt: 4, frostHeart: 2 },
    },
  },
  {
    index: 6,
    roomId: `${WILDS_ROOM_ID}-6`,
    name: "Stormcrown",
    blurb: "Hawks dive along a line, then strike where you stand. Titans quake in a cross.",
    bounds: OPEN_BOUNDS,
    safe: SAFE_CAMP,
    open: true,
    palette: { ground: 0x4b5160, groundFar: 0x3c4150, bank: 0x5d6475, water: 0x141726 },
    water: [...POND, ...STORM_CHASM_A, ...STORM_CHASM_B],
    walls: [...asWalls(STORM_SPIRES, "crystal"), ...asWalls(STORM_ROCKS, "rock")],
    nodes: [
      campfire(),
      ...pondFish(),
      iron(-13, -9),
      rock(-9, -6),
      crystal(-12, 12),
      iron(-6, 8),
      tree(-14, -13),
      // middle plateau
      iron(8, -10),
      crystal(11, 12),
      rock(16, 4),
      iron(17, -9),
      crystal(21, -14),
      obsidian(21, 14),
      tree(8, 2),
      // far east
      crystal(30, -15),
      iron(30, 14),
      obsidian(28, -4),
    ],
    enemies: [
      hawk(-5, -4),
      hawk(-4, 7),
      hawk(-1, 12),
      titan(8, -4),
      hawk(10, -12),
      hawk(13, 9),
      titan(16, 0),
      hawk(19, -11),
      hawk(16, 13),
      titan(21, -6),
      hawk(21, 7),
      titan(28, -7),
      titan(28, 6),
      hawk(30, -10),
      hawk(30, 10),
    ],
    gates: [],
    waystone: {
      id: "waystone:z6",
      name: "Summit waystone",
      x: 29,
      z: 0,
      cost: { stormFeather: 4, thunderCore: 2 },
    },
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
export const ZONE_NIM_MULTIPLIER: Record<number, number> = { 1: 1, 2: 2, 3: 3.5, 4: 5, 5: 7, 6: 10 };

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
  ice: 0xdcecf7,
};

/** Warm, trodden ground marks the safe camp. */
const CAMP_TINT = 0xe2cf9c;

function mix(a: number, b: number, t: number): number {
  const ch = (v: number, s: number) => (v >> s) & 255;
  const m = (s: number) => Math.round(ch(a, s) + (ch(b, s) - ch(a, s)) * t);
  return (m(16) << 16) | (m(8) << 8) | m(0);
}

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
  const b = zone.bounds;
  // Open zones darken past their last crossing instead of past wall 2.
  const far = (x: number): boolean => (zone.open ? x >= 24 : regionAt(x) === 2);
  for (let x = b.minX; x <= b.maxX; x++) {
    for (let z = b.minZ; z <= b.maxZ; z++) {
      const n = hash2(x, z);
      const k = `${x},${z}`;
      const wall = walls.get(k);
      let base: number;
      if (water.has(k)) base = zone.palette.water;
      else if (wall) base = WALL_FLOOR[wall] < 0 ? zone.palette.water : WALL_FLOOR[wall];
      else if (nearWater(x, z)) base = zone.palette.bank;
      else if (far(x)) base = zone.palette.groundFar;
      else base = zone.palette.ground;
      if (!water.has(k) && !wall && inRect(zone.safe, x, z)) base = mix(base, CAMP_TINT, 0.45);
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
  keys.add(`${WILDS_CAMP_STONE.x},${WILDS_CAMP_STONE.z}`);
  return [...keys].map((k) => {
    const [x, z] = k.split(",").map(Number);
    return { x: x!, z: z! };
  });
}
