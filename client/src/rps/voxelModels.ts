/**
 * Voxel models for rock paper scissors. Coordinates are in voxels around the middle of the model:
 * x is right, y is up, z is toward the viewer.
 */
export type RpsChoice = "rock" | "paper" | "scissors";

export type Voxel = {
  x: number;
  y: number;
  z: number;
  color: number;
  /** Which moving piece it belongs to: a scissor half, or the paper above or below the cut. */
  part: 0 | 1;
};

/** Stable noise in 0..1, so a model and its debris look the same for every viewer. */
export function noise(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function shade(color: number, amount: number): number {
  const c = (shift: number): number =>
    Math.max(0, Math.min(255, Math.round(((color >> shift) & 255) * (1 + amount))));
  return (c(16) << 16) | (c(8) << 8) | c(0);
}

const STONE = 0x98a1ae;
const STONE_DARK = 0x6b7482;
const STONE_LIGHT = 0xc3cad4;
const MOSS = 0x6fae4e;

function rock(): Voxel[] {
  // Uneven boulder: an ellipsoid whose surface is pushed in and out by a few broad lumps.
  const inside = (x: number, y: number, z: number): boolean => {
    const lump = 0.1 * Math.sin(x * 1.3 + 0.6) + 0.1 * Math.sin(z * 1.7 + y * 0.9);
    return (x / 5) ** 2 + (y / 4) ** 2 + (z / 4.2) ** 2 + lump < 1;
  };
  const out: Voxel[] = [];
  for (let x = -5; x <= 5; x++) {
    for (let y = -4; y <= 4; y++) {
      for (let z = -5; z <= 5; z++) {
        if (!inside(x, y, z)) continue;
        const hidden =
          inside(x - 1, y, z) && inside(x + 1, y, z) && inside(x, y - 1, z) &&
          inside(x, y + 1, z) && inside(x, y, z - 1) && inside(x, y, z + 1);
        if (hidden) continue;
        const n = noise(x * 13 + y * 57 + z * 131);
        const top = !inside(x, y + 1, z);
        let color = n < 0.14 ? STONE_DARK : n > 0.84 ? STONE_LIGHT : STONE;
        if (top && y >= 2 && noise(x * 3 + z * 7) > 0.55) color = MOSS;
        out.push({ x, y, z, color: shade(color, (n - 0.5) * 0.1), part: 0 });
      }
    }
  }
  return out;
}

/** The cut runs between y = 0 and y = 1. */
export const PAPER_CUT_Y = 0.5;

function paper(): Voxel[] {
  const out: Voxel[] = [];
  for (let x = -4; x <= 4; x++) {
    for (let y = -5; y <= 6; y++) {
      // Folded corner, top right.
      if (x + y > 8) continue;
      const fold = x + y === 8 || (x === 3 && y === 4);
      const written = y % 2 === 0 && y < 5 && y > -5 && x > -4 && x < (y === -4 ? 1 : 4);
      const color = fold ? 0xc9d6ea : written ? 0x7fa6dc : 0xf8fafc;
      out.push({ x, y, z: fold ? 1 : 0, color, part: y > PAPER_CUT_Y ? 0 : 1 });
    }
  }
  return out;
}

const STEEL = 0xd5dde8;
const STEEL_EDGE = 0x9eabbd;
const HANDLE = 0xe5484d;
const HANDLE_DARK = 0xbb2f36;

/**
 * Two halves that turn around the screw at the origin, drawn closed and pointing up. The caller
 * opens them by turning part 0 one way and part 1 the other.
 */
function scissors(): Voxel[] {
  const out: Voxel[] = [];
  for (const part of [0, 1] as const) {
    const side = part === 0 ? 1 : -1;
    const z = part === 0 ? 0.5 : -0.5;
    const add = (x: number, y: number, color: number): void => {
      out.push({ x: x * side, y, z, color, part });
    };
    for (let y = -1; y <= 9; y++) {
      add(0, y, y === 0 ? 0xf5b70a : STEEL);
      if (y >= 0 && y <= 7) add(1, y, STEEL_EDGE);
    }
    add(-1, -2, STEEL_EDGE);
    add(0, -2, STEEL_EDGE);
    // Finger ring on the other side of the screw.
    const ring = ["0110", "1001", "1001", "1001", "0110"];
    ring.forEach((row, r) => {
      [...row].forEach((cell, c) => {
        if (cell === "1") add(-c, -3 - r, r > 2 ? HANDLE_DARK : HANDLE);
      });
    });
  }
  return out;
}

const QUESTION = ["01110", "11011", "00011", "00110", "00100", "00000", "00100"];

/** Closed box over a player who has not shown a choice. The same box whatever was chosen. */
function mysteryBox(): Voxel[] {
  const out: Voxel[] = [];
  const lit = (a: number, y: number): boolean => QUESTION[3 - y]?.[a + 2] === "1";
  const R = 4;
  for (let x = -R; x <= R; x++) {
    for (let y = -R; y <= R; y++) {
      for (let z = -R; z <= R; z++) {
        const edges = [x, y, z].filter((v) => Math.abs(v) === R).length;
        if (edges === 0) continue;
        let color = 0x2f3a86;
        if (edges >= 2) color = 0xf5b70a;
        else if ((Math.abs(z) === R && lit(z > 0 ? x : -x, y)) || (Math.abs(x) === R && lit(x > 0 ? -z : z, y))) color = 0xffffff;
        out.push({ x, y, z, color, part: 0 });
      }
    }
  }
  return out;
}

export const RPS_MODELS: Record<RpsChoice | "box", readonly Voxel[]> = {
  rock: rock(),
  paper: paper(),
  scissors: scissors(),
  box: mysteryBox(),
};
