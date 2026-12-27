import type { Heat } from "./api.js";

export type HeatMetric = { id: string; label: string; one: string; many: string };

export const HEAT_METRICS: readonly HeatMetric[] = [
  { id: "walk", label: "Walked", one: "step", many: "steps" },
  { id: "dwell", label: "Waited", one: "second", many: "seconds" },
  { id: "click", label: "Clicked", one: "click", many: "clicks" },
  { id: "blocked", label: "Got stuck", one: "blocked or repeated click", many: "blocked or repeated clicks" },
  { id: "mine", label: "Mined", one: "block", many: "blocks" },
  { id: "mine_miss", label: "Mining missed", one: "unfinished or empty block", many: "unfinished or empty blocks" },
  { id: "build", label: "Built", one: "action", many: "actions" },
];

/** One hue, dark to light: more is brighter on the dimmed room. */
const RAMP: readonly [number, number, number][] = [
  [0x6b, 0x2c, 0x0c],
  [0xb8, 0x4a, 0x12],
  [0xe7, 0x66, 0x24],
  [0xf7, 0xa0, 0x6b],
  [0xff, 0xe6, 0xd2],
];
const LOW_ALPHA = 0.5;
const HIGH_ALPHA = 0.95;

function rampAt(f: number): [number, number, number] {
  const at = Math.min(1, Math.max(0, f)) * (RAMP.length - 1);
  const i = Math.min(RAMP.length - 2, Math.floor(at));
  const mix = (c: 0 | 1 | 2): number => RAMP[i]![c] + (RAMP[i + 1]![c] - RAMP[i]![c]) * (at - i);
  return [mix(0), mix(1), mix(2)];
}

export function rampCss(): string {
  return `linear-gradient(90deg, ${RAMP.map((c) => `rgb(${c.join(",")})`).join(", ")})`;
}

/** Fewer amounts than this to tell apart: no need to leave out the extremes. */
const SMALL_RANGE = 8;

export class HeatScale {
  /** The amounts that get the darkest and brightest color. Anything beyond looks the same. */
  readonly bottom: number;
  readonly top: number;
  /** The largest amount there is. */
  readonly max: number;

  constructor(cells: readonly number[]) {
    const amounts: number[] = [];
    for (let i = 2; i < cells.length; i += 4) amounts.push(cells[i]!);
    amounts.sort((a, b) => a - b);
    this.max = amounts[amounts.length - 1] ?? 0;
    const least = amounts[0] ?? 0;
    const at = (f: number): number => amounts[Math.floor((amounts.length - 1) * f)] ?? 0;
    // A few tiles (spawn, a popular mine) get far more than the rest: let those share the top.
    const spread = at(0.99) - at(0.1) >= SMALL_RANGE;
    this.bottom = spread ? at(0.1) : least;
    this.top = spread ? at(0.99) : this.max;
  }

  /** 0..1. Logarithmic, so quiet paths stay visible next to busy ones. */
  level(amount: number): number {
    if (this.top <= this.bottom) return 1;
    const f = Math.log(amount / this.bottom) / Math.log(this.top / this.bottom);
    return Math.min(1, Math.max(0, f));
  }

  /** For the legend: the darkest, halfway and brightest amounts. */
  ticks(): number[] {
    const all = [this.bottom, Math.round(Math.sqrt(this.bottom * this.top)), this.top];
    return all.filter((n, i) => all.indexOf(n) === i);
  }

  /** `[r, g, b, a]`, each 0..1. */
  color(amount: number): [number, number, number, number] {
    const f = this.level(amount);
    const [r, g, b] = rampAt(f);
    return [r / 255, g / 255, b / 255, LOW_ALPHA + (HIGH_ALPHA - LOW_ALPHA) * f];
  }
}

export function cellAt(cells: readonly number[], x: number, z: number): { amount: number; players: number } | null {
  for (let i = 0; i < cells.length; i += 4) {
    if (cells[i] === x && cells[i + 1] === z) return { amount: cells[i + 2]!, players: cells[i + 3]! };
  }
  return null;
}

export function heatTotal(cells: readonly number[]): number {
  let sum = 0;
  for (let i = 2; i < cells.length; i += 4) sum += cells[i]!;
  return sum;
}

/** The part of the room that nearly all the walking happened in, to frame it. */
export function busyBounds(heat: Heat): ReturnType<typeof boundsOf> {
  const cells = heat.cells.walk ?? heat.cells.dwell ?? [];
  const total = heatTotal(cells);
  if (total === 0) return boundsOf(heat);
  const range = (axis: 0 | 1): [number, number] => {
    const sums = new Map<number, number>();
    for (let i = 0; i < cells.length; i += 4) sums.set(cells[i + axis]!, (sums.get(cells[i + axis]!) ?? 0) + cells[i + 2]!);
    const lines = [...sums].sort((a, b) => a[0] - b[0]);
    const edge = (from: [number, number][]): number => {
      let left = total * 0.002;
      for (const [at, n] of from) if ((left -= n) < 0) return at;
      return from[from.length - 1]![0];
    };
    return [edge(lines), edge([...lines].reverse())];
  };
  const [minX, maxX] = range(0);
  const [minZ, maxZ] = range(1);
  return { minX, maxX, minZ, maxZ };
}

/** Smallest room that holds every tile with any activity, for rooms whose layout is gone. */
export function boundsOf(heat: Heat | null): { minX: number; maxX: number; minZ: number; maxZ: number } {
  const b = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
  for (const cells of Object.values(heat?.cells ?? {})) {
    for (let i = 0; i < cells.length; i += 4) {
      b.minX = Math.min(b.minX, cells[i]!);
      b.maxX = Math.max(b.maxX, cells[i]!);
      b.minZ = Math.min(b.minZ, cells[i + 1]!);
      b.maxZ = Math.max(b.maxZ, cells[i + 1]!);
    }
  }
  return Number.isFinite(b.minX) ? b : { minX: -5, maxX: 5, minZ: -5, maxZ: 5 };
}
