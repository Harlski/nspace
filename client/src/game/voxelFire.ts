/** The burning frame of the Patrons board: cubes stacked into flames. By the clock, so everyone sees the same ones. */
import { paintCube } from "./voxelCube.js";

/** Counted in cubes: the frame itself, and the room the flames need beside and above it. */
export const FIRE = { frame: 26, side: 2, top: 5 } as const;
export const FIRE_WIDTH = FIRE.frame + 2 * FIRE.side;
export const FIRE_HEIGHT = FIRE.frame + FIRE.top;

/** The top left cube of the frame is 0, 0; `color` counts from red up to pale yellow. */
export type FireCube = { x: number; y: number; color: number };

const FRAMES_PER_SECOND = 8;
const CUBE_PX = 20;
const COLORS = ["#c9300f", "#f0560f", "#ff8a14", "#ffb92a", "#ffe36b"];
const LAST = FIRE.frame - 1;

/** The flames on top: where, how high, how fast. */
const TONGUES = [
  [1, 4, 0.9],
  [5, 3, 1.4],
  [9, 5, 1.1],
  [13, 3, 1.7],
  [17, 5, 0.8],
  [21, 4, 1.3],
  [25, 3, 1],
] as const;
const CLIMBERS = 5;

function hash(a: number, b: number, c: number): number {
  let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(c, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** From 0 to 1: random per place, soft in time. */
function waver(a: number, b: number, time: number): number {
  const i = Math.floor(time);
  const f = time - i;
  const s = f * f * (3 - 2 * f);
  return hash(a, b, i) * (1 - s) + hash(a, b, i + 1) * s;
}

function tongueHeight(x: number, time: number): number {
  let high = 0;
  TONGUES.forEach(([at, height, speed], n) => {
    const tip = at + Math.sin(time * speed * 1.7 + n) * 1.1;
    const now = height * (0.55 + 0.45 * Math.sin(time * speed * 3 + n * 2.1));
    high = Math.max(high, now + 0.9 - Math.abs(x - tip) * 1.25);
  });
  return Math.min(FIRE.top, Math.floor(high));
}

/** 0 is hot, 1 is the tip of a flame. */
const flameColor = (far: number): number => (far > 0.75 ? 0 : far > 0.5 ? 1 : far > 0.25 ? 2 : 3);

export function fireCubes(time: number): FireCube[] {
  const cubes: FireCube[] = [];
  const flame = (x: number, y: number, far: number): void => void cubes.push({ x, y, color: flameColor(far) });

  for (let x = 0; x <= LAST; x++) {
    const high = tongueHeight(x, time);
    for (let k = 1; k <= high; k++) flame(x, -k, (k / (high + 0.01)) * Math.min(1, 0.45 + high * 0.18));
  }
  for (const right of [0, 1]) {
    const out = (k: number): number => (right ? LAST + k : -k);
    for (let m = 0; m < CLIMBERS; m++) {
      const way = (m / CLIMBERS + time * 0.13 + right * 0.09) % 1;
      const y = Math.round(24 - way * 25);
      flame(out(1), y, 0.5);
      if (y + 1 <= LAST) flame(out(1), y + 1, 0.3);
      if (y + 2 <= LAST) flame(out(1), y + 2, 0.2);
      if (hash(m, right, Math.floor(time * 4)) > 0.3) {
        flame(out(2), y, 0.6);
        flame(out(2), y - 1, 0.9);
      }
    }
  }
  for (let x = 1; x < LAST; x++) if (waver(x, 5, time * 2.2) > 0.6) flame(x, LAST - 1, 0.4);

  const hot = (x: number, y: number): void =>
    void cubes.push({ x, y, color: waver(x + 40, y + 40, time * 2) > 0.5 ? 4 : 3 });
  for (let i = 0; i <= LAST; i++) {
    hot(i, 0);
    hot(i, LAST);
    if (i && i < LAST) {
      hot(0, i);
      hot(LAST, i);
    }
  }
  return cubes;
}

export class VoxelFire {
  readonly canvas = document.createElement("canvas");
  private readonly ctx: CanvasRenderingContext2D | null;
  private frame = NaN;

  constructor() {
    this.canvas.width = FIRE_WIDTH * CUBE_PX;
    this.canvas.height = FIRE_HEIGHT * CUBE_PX;
    this.ctx = this.canvas.getContext("2d");
  }

  at(seconds: number): HTMLCanvasElement {
    const frame = Math.floor(seconds * FRAMES_PER_SECOND);
    if (frame === this.frame || !this.ctx) return this.canvas;
    this.frame = frame;
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    for (const { x, y, color } of fireCubes(frame / FRAMES_PER_SECOND)) {
      paintCube(this.ctx, (x + FIRE.side) * CUBE_PX, (y + FIRE.top) * CUBE_PX, CUBE_PX, COLORS[color]!);
    }
    return this.canvas;
  }
}
