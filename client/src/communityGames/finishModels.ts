/** Voxel models for the endings above players' heads. Coordinates as in `rps/voxelModels.ts`. */
import { noise, type Voxel } from "../rps/voxelModels.js";

const GOLD = 0xf5b70a;
const GOLD_DARK = 0xc98a06;
const GOLD_LIGHT = 0xffdf80;
const WHITE = 0xffffff;

const at = (x: number, y: number, z: number, color: number, part: 0 | 1 = 0): Voxel => ({ x, y, z, color, part });

function shade(color: number, amount: number): number {
  const c = (shift: number): number => Math.max(0, Math.min(255, Math.round(((color >> shift) & 255) * (1 + amount))));
  return (c(16) << 16) | (c(8) << 8) | c(0);
}

/** The voxels of a solid that can be seen. */
function shell(r: number, inside: (x: number, y: number, z: number) => boolean, color: (x: number, y: number, z: number) => number): Voxel[] {
  const out: Voxel[] = [];
  for (let x = -r; x <= r; x++) {
    for (let y = -r; y <= r; y++) {
      for (let z = -r; z <= r; z++) {
        if (!inside(x, y, z)) continue;
        const hidden =
          inside(x - 1, y, z) && inside(x + 1, y, z) && inside(x, y - 1, z) &&
          inside(x, y + 1, z) && inside(x, y, z - 1) && inside(x, y, z + 1);
        if (!hidden) out.push(at(x, y, z, color(x, y, z)));
      }
    }
  }
  return out;
}

/** A band with stones in it and a point over each of them. */
export function crown(): Voxel[] {
  const out: Voxel[] = [];
  const POINTS = 6;
  for (let x = -5; x <= 5; x++) {
    for (let z = -5; z <= 5; z++) {
      if (Math.round(Math.hypot(x, z)) !== 5) continue;
      // How close this column is to the middle of a point, 0 to 1.
      const turn = (Math.atan2(x, z) / (2 * Math.PI)) * POINTS;
      const near = 1 - 2 * Math.abs(turn - Math.round(turn));
      const top = near > 0.72 ? 6 : near > 0.36 ? 4 : 2;
      const back = z < 0;
      for (let y = 0; y <= top; y++) {
        const stone = y === 1 && near > 0.72;
        out.push(at(x, y, z, stone ? 0xe5484d : y === 0 || back ? GOLD_DARK : y === 6 ? GOLD_LIGHT : GOLD));
      }
    }
  }
  return out;
}

export function cloud(): Voxel[] {
  const puffs = [[0, 0, 4], [-5, -1, 3], [5, -1, 3.2], [2, 2, 3]] as const;
  const inside = (x: number, y: number, z: number): boolean => y >= -2 && puffs.some(([px, py, r]) => Math.hypot(x - px, y - py, z) < r);
  return shell(9, inside, (x, y, z) => shade(y < 0 ? 0x8b99ae : 0xc3ccd9, (noise(x * 7 + y * 31 + z * 3) - 0.5) * 0.1));
}

const CUP = [3.6, 3.6, 2.3, 1.1, 1.1, 2.4, 3.7, 4.3, 4.6, 4.6, 5.1];

/** One handle of the trophy, on the right for `side` 1. */
export function handle(side: 1 | -1): Voxel[] {
  const line = [[5, 9], [6, 9], [7, 9], [8, 8], [8, 7], [8, 6], [7, 5], [6, 5], [5, 5]] as const;
  return line.flatMap(([x, y]) => [at(x * side, y, 0, GOLD), at(x * side, y, -1, GOLD_DARK)]);
}

/** The trophy without its handles. Stands on y = 0. */
export function trophy(): Voxel[] {
  const out: Voxel[] = [];
  CUP.forEach((r, y) => {
    for (let x = -5; x <= 5; x++) {
      for (let z = -5; z <= 5; z++) {
        const h = Math.hypot(x, z);
        if (h > r || (y > 5 && h < r - 1.35)) continue;
        const shine = y > 5 && z > 1 && (x === 0 || x === -1);
        out.push(at(x, y, z, y < 2 ? 0x3b3f63 : y === 10 || shine ? GOLD_LIGHT : x + z < -3 ? GOLD_DARK : GOLD));
      }
    }
  });
  return out;
}

/** The pole is part 0, the cloth part 1. */
export function flag(cloth: number, width: number, height: number, pole: number): Voxel[] {
  const out: Voxel[] = [];
  for (let y = 0; y <= pole; y++) out.push(at(0, y, 0, y === pole ? GOLD : 0x8a5a3b));
  for (let x = 1; x <= width; x++) {
    for (let y = 0; y < height; y++) out.push(at(x, pole - 1 - y, 0, shade(cloth, y === 0 || y === height - 1 ? -0.1 : 0), 1));
  }
  return out;
}

export function rocket(color: number): Voxel[] {
  const out: Voxel[] = [];
  for (let y = 0; y < 9; y++) {
    const r = y < 6 ? 1.6 : [1.6, 1.1, 0.5][y - 6]!;
    for (let x = -1; x <= 1; x++) {
      for (let z = -1; z <= 1; z++) if (Math.hypot(x, z) <= r) out.push(at(x, y, z, y > 5 || y === 3 ? color : 0xf8fafc));
    }
  }
  for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    out.push(at(2 * x, 0, 2 * z, color), at(2 * x, 1, 2 * z, color), at(3 * x, -1, 3 * z, color));
  }
  return out;
}

const STAR = ["0001000", "0001000", "0011100", "1111111", "0111110", "0011100", "0110110", "0100010"];

export function balloon(color: number, star: boolean): Voxel[] {
  const inside = (x: number, y: number, z: number): boolean => Math.hypot(x / 5, (y - 0.4) / 6, z / 5) < 1;
  const out = shell(6, inside, (x, y, z) =>
    star && z > 1 && STAR[4 - y]?.[x + 3] === "1" ? WHITE : shade(color, (x + y > 5 ? 0.18 : 0) + (noise(x * 5 + y * 3 + z) - 0.5) * 0.06)
  );
  for (const [x, y] of [[0, -6], [-1, -7], [1, -7]] as const) out.push(at(x, y, 0, shade(color, -0.25)));
  return out;
}

export const thread = (): Voxel[] => Array.from({ length: 7 }, (_, i) => at(0, -i, 0, 0xe2e8f0));

/** Loose voxels that belong to no model. */
export const bits = (count: number, colors: readonly number[]): Voxel[] => Array.from({ length: count }, (_, i) => at(0, 0, 0, colors[i % colors.length]!));
