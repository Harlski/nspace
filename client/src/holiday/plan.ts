import * as THREE from "three";
import {
  type BlockStyleProps,
  applyPlainCubeMeshRotation,
  clampHexRadiusScale,
  cubeRotationForPlainCube,
  normalizeBlockPrismParts,
  resolveBlockColorRgb,
} from "../game/blockStyle.js";
import {
  BLOCK_SIZE,
  placedBlockHeight,
  placedBlockShape,
} from "../game/placedBlockInstancing.js";

/**
 * Works out where Holiday Dressing goes, from nothing but the blocks that are there.
 *
 * It looks for two things builders already make: trees (green on top of a trunk) and long
 * walls. So it follows the room as it changes and needs no list of positions. Every choice
 * is made from blocks nearby, never from the whole room, because far chunks may not be
 * loaded; that also means every player sees the same trees lit.
 */

export type PlacedBlock = { x: number; z: number; y: number; meta: BlockStyleProps };

/** One square-based pyramid block, sides along the axes. */
export type PineTier = { baseY: number; height: number; halfSide: number };

/** A flat face that can hold snow: half widths along x and z, or a radius for hex blocks. */
export type SnowFace = { y: number; halfX: number; halfZ: number; hex: boolean };

export type DressedTree = {
  x: number;
  z: number;
  topY: number;
  /** Flat tops, including the shoulders a narrower block above leaves free. */
  faces: SnowFace[];
  /** Green pyramids from low to high; empty for round or boxy trees. */
  tiers: PineTier[];
  /** Gets lights, a star and presents. The others only get snow. */
  lit: boolean;
};

/** Roofline of a wall, along the side the default camera sees. */
export type WallEdge = { x0: number; z0: number; x1: number; z1: number; y: number };

export type HolidayPlan = { trees: DressedTree[]; edges: WallEdge[] };

/** At most one lit tree (or small group) within this many tiles, so lights stay special. */
const LIT_SPACING = 10;
/** Pines this close to a chosen one can be part of its group. */
const GROUP_RADIUS = 4;
/** Small ornamental groups (four pines around a fountain) are lit whole; woods are not. */
const GROUP_MAX = 4;
const MIN_WALL_TILES = 4;
/** Lights sit on the top face, this far in from its edge. */
const WALL_EDGE_IN = 0.05;
const PRISM_RADIUS = BLOCK_SIZE * 0.5 * 0.94;
const eulerScratch = new THREE.Euler();
const matrixScratch = new THREE.Matrix4();

export function isFoliageColor(rgb: number): boolean {
  const r = ((rgb >> 16) & 255) / 255;
  const g = ((rgb >> 8) & 255) / 255;
  const b = (rgb & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  // Leaf greens only: neon and mint blocks are signs and decor, not trees.
  return g === max && max - min > 0.2 && max < 0.85 && b < g * 0.75 && r < g * 0.9;
}

/** Stable per-tile pseudo-random number in [0, 1). */
export function tileNoise(x: number, z: number, salt = 0): number {
  let h = (Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(salt, 982451653)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function isPlainSolid(meta: BlockStyleProps): boolean {
  return !(
    meta.passable ||
    meta.gate ||
    meta.teleporter ||
    meta.claimable ||
    meta.unlockPad ||
    meta.signboardId ||
    meta.saleDisplayId ||
    meta.die
  );
}

/** Where a flat-topped block ends. Cubes may be turned on their side; they turn about their center. */
function flatFace(y: number, meta: BlockStyleProps): SnowFace {
  const height = placedBlockHeight(meta);
  const centerY = y * BLOCK_SIZE + height / 2;
  if (placedBlockShape(meta) === "hex") {
    const r = PRISM_RADIUS * clampHexRadiusScale(meta.hexRadiusScale ?? 1);
    return { y: centerY + height / 2, halfX: r, halfZ: r, hex: true };
  }
  applyPlainCubeMeshRotation(
    eulerScratch,
    cubeRotationForPlainCube(normalizeBlockPrismParts(meta), meta)
  );
  const m = matrixScratch.makeRotationFromEuler(eulerScratch).elements;
  const h = [BLOCK_SIZE / 2, height / 2, BLOCK_SIZE / 2] as const;
  const extent = (row: number): number =>
    Math.abs(m[row]!) * h[0] + Math.abs(m[row + 4]!) * h[1] + Math.abs(m[row + 8]!) * h[2];
  return { y: centerY + extent(1), halfX: extent(0), halfZ: extent(2), hex: false };
}

function readTree(x: number, z: number, column: ReadonlyMap<number, BlockStyleProps>): DressedTree | null {
  const topLevel = Math.max(...column.keys());
  const top = column.get(topLevel)!;
  const trunk = column.get(0);
  if (topLevel < 1 || !trunk || !isPlainSolid(top)) return null;
  if (!isFoliageColor(resolveBlockColorRgb(top))) return null;
  if (isFoliageColor(resolveBlockColorRgb(trunk))) return null;
  const topShape = placedBlockShape(top);
  if (topShape === "ramp" || topShape === "sphere") return null;

  const tiers: PineTier[] = [];
  for (const [y, meta] of [...column].sort((a, b) => a[0] - b[0])) {
    if (!normalizeBlockPrismParts(meta).pyramid) continue;
    if (!isFoliageColor(resolveBlockColorRgb(meta))) continue;
    tiers.push({
      baseY: y * BLOCK_SIZE,
      height: placedBlockHeight(meta),
      halfSide: (PRISM_RADIUS * (meta.pyramidBaseScale ?? 1)) / Math.SQRT2,
    });
  }
  if (topShape === "pyramid") {
    return { x, z, topY: topLevel * BLOCK_SIZE + placedBlockHeight(top), faces: [], tiers, lit: false };
  }
  const faces = [flatFace(topLevel, top)];
  const below = column.get(topLevel - 1);
  if (topLevel >= 2 && below && isPlainSolid(below)) {
    const shape = placedBlockShape(below);
    const face = flatFace(topLevel - 1, below);
    if (
      (shape === "cube" || shape === "hex") &&
      (face.halfX > faces[0]!.halfX + 0.05 || face.halfZ > faces[0]!.halfZ + 0.05)
    ) {
      faces.push(face);
    }
  }
  return { x, z, topY: faces[0]!.y, faces, tiers: [], lit: false };
}

function tileDistance(a: DressedTree, b: DressedTree): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));
}

/** Total order on tiles that looks random but is the same for everyone. */
function comesFirst(a: DressedTree, b: DressedTree): boolean {
  const na = tileNoise(a.x, a.z);
  const nb = tileNoise(b.x, b.z);
  if (na !== nb) return na < nb;
  return a.x !== b.x ? a.x < b.x : a.z < b.z;
}

function chooseLitTrees(trees: readonly DressedTree[]): void {
  const pines = trees.filter((t) => t.tiers.length > 0);
  for (const t of pines) {
    if (pines.some((o) => o !== t && tileDistance(o, t) <= LIT_SPACING && comesFirst(o, t))) {
      continue;
    }
    const group = pines.filter((o) => tileDistance(o, t) <= GROUP_RADIUS);
    for (const o of group.length <= GROUP_MAX ? group : [t]) o.lit = true;
  }
}

/** Straight runs of equally tall cubes above ground level: walls, beams and arches. */
function findWallEdges(wallTop: ReadonlyMap<string, number>, tops: ReadonlyMap<string, number>): WallEdge[] {
  const edges: WallEdge[] = [];
  const half = BLOCK_SIZE / 2 - WALL_EDGE_IN;
  // dir 0: runs along x; dir 1: runs along z. Each run is walked from its first tile.
  for (const [k, y] of wallTop) {
    const [x, z] = k.split(",").map(Number) as [number, number];
    for (const [dx, dz] of [
      [1, 0],
      [0, 1],
    ] as const) {
      const open = (i: number): boolean => {
        const tx = x + dx * i;
        const tz = z + dz * i;
        return (
          wallTop.get(`${tx},${tz}`) === y &&
          (tops.get(`${tx + dz},${tz + dx}`) ?? 0) < y - 0.01
        );
      };
      if (!open(0) || open(-1)) continue;
      let n = 1;
      while (open(n)) n++;
      if (n < MIN_WALL_TILES) continue;
      const start = -BLOCK_SIZE / 2;
      const end = n - 1 + BLOCK_SIZE / 2;
      edges.push({
        x0: x + dx * start + dz * half,
        z0: z + dz * start + dx * half,
        x1: x + dx * end + dz * half,
        z1: z + dz * end + dx * half,
        y,
      });
    }
  }
  return edges;
}

export function planHolidayDressing(blocks: Iterable<PlacedBlock>): HolidayPlan {
  const columns = new Map<string, { x: number; z: number; levels: Map<number, BlockStyleProps> }>();
  for (const b of blocks) {
    const k = `${b.x},${b.z}`;
    let c = columns.get(k);
    if (!c) {
      c = { x: b.x, z: b.z, levels: new Map() };
      columns.set(k, c);
    }
    c.levels.set(b.y, b.meta);
  }

  const trees: DressedTree[] = [];
  const tops = new Map<string, number>();
  const wallTop = new Map<string, number>();
  for (const [k, c] of columns) {
    const topLevel = Math.max(...c.levels.keys());
    const top = c.levels.get(topLevel)!;
    const y = topLevel * BLOCK_SIZE + placedBlockHeight(top);
    tops.set(k, y);
    const tree = readTree(c.x, c.z, c.levels);
    if (tree) {
      trees.push(tree);
      continue;
    }
    if (
      topLevel >= 1 &&
      isPlainSolid(top) &&
      placedBlockShape(top) === "cube" &&
      !top.quarter &&
      !top.cubeRotX &&
      !top.cubeRotY &&
      !top.cubeRotZ
    ) {
      wallTop.set(k, y);
    }
  }
  chooseLitTrees(trees);
  return { trees, edges: findWallEdges(wallTop, tops) };
}
