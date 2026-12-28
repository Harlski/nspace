/** What a new home looks like, the furniture that can be added later, and small pictures of rooms. */
import type { TerrainProps } from "../grid.js";

export const HOME_LAYOUTS = ["cabin", "garden", "loft"] as const;
export const HOME_PALETTES = ["sunny", "sea", "forest", "night"] as const;
export const HOME_FURNITURE = [
  "bed",
  "sofa",
  "table",
  "dining",
  "shelf",
  "hearth",
  "kitchen",
  "plant",
  "tree",
  "lamp",
  "flowers",
  "bench",
] as const;

export type HomeLayoutId = (typeof HOME_LAYOUTS)[number];
export type HomePaletteId = (typeof HOME_PALETTES)[number];
export type HomeFurnitureId = (typeof HOME_FURNITURE)[number];

/** 0 = +x, 1 = +z, 2 = -x, 3 = -z: the way a display faces. */
export type HomeDir = 0 | 1 | 2 | 3;
export const HOME_DISPLAYS = ["photo", "trophies", "souvenirs", "book"] as const;
export type HomeDisplayKind = (typeof HOME_DISPLAYS)[number];
export type HomeDisplaySpot = { x: number; z: number; dir: HomeDir };
export type HomeDisplaySpots = Partial<Record<HomeDisplayKind, HomeDisplaySpot>>;

export type HomeShape = "cube" | "hex" | "pyramid" | "sphere" | "ramp";
const SHAPES: readonly HomeShape[] = ["cube", "hex", "pyramid", "sphere", "ramp"];

export type HomeBlock = {
  x: number;
  z: number;
  y: number;
  color: number;
  shape?: HomeShape;
  /** Height of a cube or hex. */
  height?: 1 | 0.5 | 0.25;
  /** Width of a hex, sphere or pyramid. */
  size?: number;
};

/**
 * A room as a little picture: only floor colours and blocks, never text, images or other players.
 * `floor` runs row by row (z, then x), -1 without floor.
 * A block is `[x, z, y, shape, height in quarters, colour, size in %, ramp direction]`.
 */
export type HomeScene = {
  w: number;
  d: number;
  floor: number[];
  blocks: number[][];
  /** Where the photographer stood. */
  me?: [number, number, number];
};

type Palette = {
  wall: number;
  trim: number;
  wood: number;
  soft: number;
  accent: number;
  rug: number;
  floorA: number;
  floorB: number;
  plant: number;
  light: number;
  backgroundHue: number;
};

const PALETTES: Record<HomePaletteId, Palette> = {
  sunny: { wall: 0xf2dfc0, trim: 0xc96f4a, wood: 0x8a5a3b, soft: 0xe07a5f, accent: 0xf2b134, rug: 0xd9694f, floorA: 0xc99a6b, floorB: 0xbe8e60, plant: 0x5c9e54, light: 0xffd97a, backgroundHue: 28 },
  sea: { wall: 0xdcebf2, trim: 0x2f6f9f, wood: 0x9a7b5b, soft: 0x4a90b8, accent: 0xf3c969, rug: 0x7fc1d8, floorA: 0xd9c7a5, floorB: 0xcfbb96, plant: 0x4f9f7c, light: 0xfff0b3, backgroundHue: 200 },
  forest: { wall: 0xb08a62, trim: 0x3f5e3a, wood: 0x5b3f2b, soft: 0x6f8f4e, accent: 0xd98e3b, rug: 0xa8b56b, floorA: 0x8a6846, floorB: 0x7f5f3f, plant: 0x3f7d44, light: 0xffd27a, backgroundHue: 120 },
  night: { wall: 0x4a4f8c, trim: 0xe9b213, wood: 0x6b5488, soft: 0x8d6bb8, accent: 0xff8fa3, rug: 0x5a5fae, floorA: 0x2e3158, floorB: 0x343863, plant: 0x4aa3a2, light: 0xffe08a, backgroundHue: 250 },
};

const GLASS = 0xbfe6f5;
const WHITE = 0xf5f3ee;
const STONE = 0x8d8f98;
const POT = 0x9c5b3c;
const FIRE = 0xff8a2b;
const STEEL = 0xc9d1d9;
const GRASS_A = 0x7fb069;
const GRASS_B = 0x77a862;
const WATER = 0x5db7de;
const PATH = 0xd8cbb0;
const DARK = 0x3b3a45;

/** Furniture stands with its back to -z and looks to +z. */
type Piece = { w: number; d: number; blocks: (p: Palette) => HomeBlock[] };

const row = (n: number, z: number, block: Omit<HomeBlock, "x" | "z">): HomeBlock[] =>
  Array.from({ length: n }, (_, x) => ({ ...block, x, z }));

const PIECES: Record<HomeFurnitureId, Piece> = {
  bed: {
    w: 2,
    d: 3,
    blocks: (p) => [
      ...row(2, 0, { y: 0, color: p.wood }),
      ...row(2, 1, { y: 0, color: WHITE, height: 0.5 }),
      ...row(2, 2, { y: 0, color: p.soft, height: 0.5 }),
    ],
  },
  sofa: {
    w: 3,
    d: 2,
    blocks: (p) => [
      ...row(3, 0, { y: 0, color: p.soft }),
      { x: 0, z: 1, y: 0, color: p.accent, height: 0.5 },
      { x: 1, z: 1, y: 0, color: p.soft, height: 0.5 },
      { x: 2, z: 1, y: 0, color: p.accent, height: 0.5 },
    ],
  },
  table: {
    w: 3,
    d: 1,
    blocks: (p) => [
      { x: 0, z: 0, y: 0, color: p.accent, shape: "hex", height: 0.25, size: 0.7 },
      { x: 1, z: 0, y: 0, color: p.wood, shape: "hex", height: 0.5 },
      { x: 2, z: 0, y: 0, color: p.accent, shape: "hex", height: 0.25, size: 0.7 },
    ],
  },
  dining: {
    w: 4,
    d: 3,
    blocks: (p) => [
      { x: 1, z: 1, y: 0, color: p.wood, height: 0.5 },
      { x: 2, z: 1, y: 0, color: p.wood, height: 0.5 },
      ...[[1, 0], [2, 0], [1, 2], [2, 2], [0, 1], [3, 1]].map(
        ([x, z]): HomeBlock => ({ x: x!, z: z!, y: 0, color: p.accent, shape: "hex", height: 0.25, size: 0.7 })
      ),
    ],
  },
  shelf: {
    w: 2,
    d: 1,
    blocks: (p) => [
      ...row(2, 0, { y: 0, color: p.wood }),
      { x: 0, z: 0, y: 1, color: p.accent, height: 0.5 },
      { x: 1, z: 0, y: 1, color: p.soft, height: 0.5 },
    ],
  },
  hearth: {
    w: 3,
    d: 1,
    blocks: () => [
      { x: 0, z: 0, y: 0, color: STONE },
      { x: 1, z: 0, y: 0, color: FIRE, shape: "sphere", size: 0.8 },
      { x: 2, z: 0, y: 0, color: STONE },
      ...row(3, 0, { y: 1, color: STONE }),
      { x: 1, z: 0, y: 2, color: STONE, shape: "hex", size: 0.6 },
    ],
  },
  kitchen: {
    w: 3,
    d: 1,
    blocks: (p) => [
      { x: 0, z: 0, y: 0, color: p.wood },
      { x: 1, z: 0, y: 0, color: WHITE },
      { x: 2, z: 0, y: 0, color: STEEL },
      { x: 2, z: 0, y: 1, color: STEEL, height: 0.5 },
    ],
  },
  plant: {
    w: 1,
    d: 1,
    blocks: (p) => [
      { x: 0, z: 0, y: 0, color: POT, shape: "hex", size: 0.5 },
      { x: 0, z: 0, y: 1, color: p.plant, shape: "sphere", size: 0.9 },
    ],
  },
  tree: {
    w: 1,
    d: 1,
    blocks: (p) => [
      { x: 0, z: 0, y: 0, color: 0x7a5237, shape: "hex", size: 0.35 },
      { x: 0, z: 0, y: 1, color: p.plant, shape: "pyramid" },
      { x: 0, z: 0, y: 2, color: p.plant, shape: "pyramid" },
    ],
  },
  lamp: {
    w: 1,
    d: 1,
    blocks: (p) => [
      { x: 0, z: 0, y: 0, color: DARK, shape: "hex", size: 0.25 },
      { x: 0, z: 0, y: 1, color: p.light, shape: "sphere", size: 0.55 },
    ],
  },
  flowers: {
    w: 2,
    d: 1,
    blocks: (p) => [
      { x: 0, z: 0, y: 0, color: p.accent, shape: "sphere", size: 0.45 },
      { x: 1, z: 0, y: 0, color: 0xf28ab2, shape: "sphere", size: 0.4 },
    ],
  },
  bench: { w: 2, d: 1, blocks: (p) => row(2, 0, { y: 0, color: p.wood, height: 0.5 }) },
};

/** Quarter turns: with 1 its back is to -x and it looks to +x. */
export function furnitureBlocks(
  id: HomeFurnitureId,
  turn: number,
  palette: HomePaletteId
): { w: number; d: number; blocks: HomeBlock[] } {
  const { w, d, blocks } = PIECES[id];
  const t = ((Math.floor(turn) % 4) + 4) % 4;
  return {
    w: t % 2 ? d : w,
    d: t % 2 ? w : d,
    blocks: blocks(PALETTES[palette]).map((b) => {
      const at =
        t === 0
          ? [b.x, b.z]
          : t === 1
            ? [b.z, w - 1 - b.x]
            : t === 2
              ? [w - 1 - b.x, d - 1 - b.z]
              : [d - 1 - b.z, b.x];
      return { ...b, x: at[0]!, z: at[1]! };
    }),
  };
}

export type HomePlan = {
  width: number;
  depth: number;
  blocks: HomeBlock[];
  floor: { x: number; z: number; color: number }[];
  spawn: { x: number; z: number };
  displays: Required<HomeDisplaySpots>;
  backgroundHue: number;
};

class Planner {
  readonly blocks = new Map<string, HomeBlock>();
  readonly floor = new Map<string, { x: number; z: number; color: number }>();

  constructor(
    readonly width: number,
    readonly depth: number,
    private readonly id: HomePaletteId
  ) {
    this.paint(0, 0, width, depth, this.p.floorA, this.p.floorB);
  }

  get p(): Palette {
    return PALETTES[this.id];
  }

  paint(x: number, z: number, w: number, d: number, a: number, b = a): void {
    for (let i = x; i < x + w; i++) {
      for (let j = z; j < z + d; j++) this.floor.set(`${i},${j}`, { x: i, z: j, color: (i + j) % 2 ? b : a });
    }
  }

  block(b: HomeBlock): void {
    const key = `${b.x},${b.z},${b.y}`;
    if (b.x < 0 || b.z < 0 || b.x >= this.width || b.z >= this.depth || b.y > 2 || this.blocks.has(key)) {
      throw new Error(`Home plan does not fit at ${key}`);
    }
    this.blocks.set(key, b);
  }

  put(id: HomeFurnitureId, x: number, z: number, turn = 0): void {
    for (const b of furnitureBlocks(id, turn, this.id).blocks) this.block({ ...b, x: b.x + x, z: b.z + z });
  }

  /** Two blocks high with a narrow edge on top. */
  wall(tiles: readonly (readonly [number, number])[], windows: readonly number[] = []): void {
    tiles.forEach(([x, z], i) => {
      this.block({ x, z, y: 0, color: this.p.wall });
      this.block({ x, z, y: 1, color: windows.includes(i) ? GLASS : this.p.wall });
      this.block({ x, z, y: 2, color: this.p.trim, height: 0.25 });
    });
  }

  /** The stand the guestbook lies on. */
  bookStand(x: number, z: number): HomeDisplaySpot {
    this.block({ x, z, y: 0, color: this.p.wood, shape: "hex", size: 0.6 });
    return { x, z, dir: 1 };
  }

  done(spawn: { x: number; z: number }, displays: Required<HomeDisplaySpots>): HomePlan {
    return {
      width: this.width,
      depth: this.depth,
      blocks: [...this.blocks.values()],
      floor: [...this.floor.values()],
      spawn,
      displays,
      backgroundHue: this.p.backgroundHue,
    };
  }
}

const alongX = (z: number, from: number, to: number): [number, number][] =>
  Array.from({ length: to - from + 1 }, (_, i) => [from + i, z]);
const alongZ = (x: number, from: number, to: number): [number, number][] =>
  Array.from({ length: to - from + 1 }, (_, i) => [x, from + i]);

/** The camera looks from +x +z, so the walls stand at the back: at x 0 and z 0. */
const LAYOUTS: Record<HomeLayoutId, (palette: HomePaletteId) => HomePlan> = {
  cabin: (palette) => {
    const h = new Planner(12, 12, palette);
    h.wall(alongX(0, 0, 11), [9, 10]);
    h.wall(alongZ(0, 1, 11), [1, 2, 6, 7]);
    h.paint(4, 5, 5, 4, h.p.rug);
    h.paint(5, 6, 3, 2, h.p.accent);
    h.paint(5, 11, 3, 1, PATH);
    h.put("hearth", 5, 1);
    h.put("shelf", 9, 1);
    h.put("plant", 11, 1);
    h.put("lamp", 1, 1);
    h.put("bed", 1, 2, 1);
    h.put("sofa", 1, 6, 1);
    h.put("table", 5, 7);
    h.put("plant", 11, 6);
    h.put("lamp", 4, 11);
    h.put("lamp", 8, 11);
    return h.done(
      { x: 6, z: 10 },
      {
        photo: { x: 3, z: 1, dir: 1 },
        trophies: { x: 1, z: 10, dir: 0 },
        souvenirs: { x: 1, z: 4, dir: 0 },
        book: h.bookStand(9, 9),
      }
    );
  },
  garden: (palette) => {
    const h = new Planner(14, 13, palette);
    h.wall(alongX(0, 0, 13), [1, 12]);
    h.wall(alongZ(0, 1, 7), [1, 2]);
    for (const [x, z] of [...alongX(7, 1, 4), ...alongX(7, 9, 13)]) {
      h.block({ x, z, y: 0, color: h.p.trim, height: 0.5 });
    }
    h.paint(0, 8, 14, 5, GRASS_A, GRASS_B);
    h.paint(6, 7, 2, 6, PATH);
    h.paint(2, 9, 3, 3, WATER);
    h.paint(3, 3, 4, 3, h.p.rug);
    h.put("hearth", 5, 1);
    h.put("kitchen", 11, 1);
    h.put("lamp", 1, 1);
    h.put("bed", 1, 2, 1);
    h.put("sofa", 1, 4, 1);
    h.put("dining", 8, 3);
    h.put("tree", 1, 8);
    h.put("tree", 12, 9);
    h.put("tree", 1, 12);
    h.put("flowers", 9, 12);
    h.put("flowers", 3, 12);
    h.put("bench", 9, 9);
    h.put("lamp", 5, 12);
    h.put("lamp", 8, 12);
    return h.done(
      { x: 6, z: 11 },
      {
        photo: { x: 3, z: 1, dir: 1 },
        trophies: { x: 9, z: 1, dir: 1 },
        souvenirs: { x: 1, z: 5, dir: 0 },
        book: h.bookStand(5, 9),
      }
    );
  },
  loft: (palette) => {
    const h = new Planner(15, 12, palette);
    h.wall(alongX(0, 0, 14), [11, 12]);
    h.wall(alongZ(0, 1, 11), [2, 3, 6, 7]);
    h.wall(alongZ(9, 1, 4), [2]);
    h.paint(10, 1, 5, 4, h.p.rug);
    h.paint(2, 6, 5, 4, h.p.rug, h.p.accent);
    h.paint(6, 11, 3, 1, PATH);
    h.put("kitchen", 1, 1);
    h.put("plant", 8, 1);
    h.put("bed", 11, 1);
    h.put("shelf", 13, 1);
    h.put("lamp", 10, 1);
    h.put("dining", 4, 3);
    h.put("sofa", 1, 6, 1);
    h.put("table", 4, 8);
    h.put("plant", 14, 6);
    h.put("tree", 13, 10);
    h.put("lamp", 5, 11);
    h.put("lamp", 9, 11);
    return h.done(
      { x: 7, z: 10 },
      {
        photo: { x: 5, z: 1, dir: 1 },
        trophies: { x: 7, z: 1, dir: 1 },
        souvenirs: { x: 1, z: 10, dir: 0 },
        book: h.bookStand(11, 8),
      }
    );
  },
};

export const planHome = (layout: HomeLayoutId, palette: HomePaletteId): HomePlan => LAYOUTS[layout](palette);

const one = <T extends string>(list: readonly T[], raw: unknown): T | null =>
  list.includes(raw as T) ? (raw as T) : null;
export const homeLayoutId = (raw: unknown): HomeLayoutId | null => one(HOME_LAYOUTS, raw);
export const homePaletteId = (raw: unknown): HomePaletteId | null => one(HOME_PALETTES, raw);
export const homeFurnitureId = (raw: unknown): HomeFurnitureId | null => one(HOME_FURNITURE, raw);
export const homeDisplayKind = (raw: unknown): HomeDisplayKind | null => one(HOME_DISPLAYS, raw);

/** An ordinary block, as a player could have placed it. */
export function homeBlockProps(b: HomeBlock): TerrainProps {
  const shape = b.shape ?? "cube";
  const size = b.size ?? 1;
  return {
    passable: false,
    half: b.height === 0.5,
    quarter: b.height === 0.25,
    hex: shape === "hex",
    pyramid: shape === "pyramid",
    pyramidBaseScale: 1,
    hexRadiusScale: shape === "hex" ? size : 1,
    sphere: shape === "sphere",
    sphereRadiusScale: shape === "sphere" ? size : 1,
    ramp: false,
    rampDir: 0,
    cubeRotX: 0,
    cubeRotY: 0,
    cubeRotZ: 0,
    colorRgb: b.color,
    locked: false,
  } as TerrainProps;
}

export function sceneBlock(x: number, z: number, y: number, p: TerrainProps, color: number): number[] {
  const shape: HomeShape = p.hex ? "hex" : p.pyramid ? "pyramid" : p.sphere ? "sphere" : p.ramp ? "ramp" : "cube";
  if (p.die) return [x, z, y, SHAPES.indexOf("cube"), 3, color, 70, 0];
  const size = p.hex ? p.hexRadiusScale : p.pyramid ? p.pyramidBaseScale : p.sphere ? p.sphereRadiusScale : 1;
  return [
    x,
    z,
    y,
    SHAPES.indexOf(shape),
    p.quarter ? 1 : p.half ? 2 : 4,
    color,
    Math.round((size ?? 1) * 100),
    p.ramp ? p.rampDir : 0,
  ];
}

export function planScene(w: number, d: number, blocks: readonly HomeBlock[], floor: HomePlan["floor"]): HomeScene {
  const tiles = new Array<number>(w * d).fill(-1);
  for (const f of floor) tiles[f.z * w + f.x] = f.color;
  return { w, d, floor: tiles, blocks: blocks.map((b) => sceneBlock(b.x, b.z, b.y, homeBlockProps(b), b.color)) };
}

export function layoutScene(layout: HomeLayoutId, palette: HomePaletteId): HomeScene {
  const plan = planHome(layout, palette);
  return planScene(plan.width, plan.depth, plan.blocks, plan.floor);
}

export function furnitureScene(id: HomeFurnitureId, palette: HomePaletteId): HomeScene {
  const { w, d, blocks } = furnitureBlocks(id, 0, palette);
  return planScene(w, d, blocks, []);
}
