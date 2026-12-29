/**
 * How a jump on the great cloth goes, see `bounce.ts`. The same formulas are in
 * `addons/big-bounce/frontend/rules.js`; a test keeps the two the same.
 */

/** Meters, seconds and degrees, unless the name says `Ms`. */
export const BOUNCE = {
  g: 20,
  /** The throw that the cloth gives to somebody who does nothing. */
  v0: 11,
  /** From this throw on the pull grows, so that high jumps don't take for ever. */
  vcap: 34,
  spin: 430,
  /** The higher, the faster they turn. */
  faster: 17,
  /** Falling straight, they right themselves a little. */
  right: 25,
  /** How far from upright they may land. */
  perfect: 11,
  good: 34,
  /** Beyond that they fall over. Low down the cloth forgives nearly everything, from `strictV` on it does not. */
  wobble: 48,
  wobbleLow: 115,
  strictV: 30,
  keep: 0.62,
  lift: 6.4,
  pow: 0.45,
  /** Every step of glow throws higher by so much. */
  glow: 0.045,
  mostGlow: 36,
  drift: 9,
  contactMs: 140,
  downMs: 750,
  waveSpeed: 9,
  waveGlow: 2,
  /** A great wave runs over the whole cloth, now from the left, now from the right. */
  swellMs: 14_000,
  lightMs: 30_000,
  /** How far from the middle of a light they can take it. From high up everything is drawn larger than it is. */
  reach: 3.4,
  /** How far from the top of a wave they can ride it. */
  ride: 1.6,
} as const;
const B = BOUNCE;
export type Cloth = { width: number; lights: number };

export type Landing = "perfect" | "good" | "wobble" | "crash";

export const cents = (v: number): number => Math.round(v * 100) / 100;
export const pull = (v: number): number => B.g * Math.max(1, v / B.vcap) ** 0.6;
/** How long a jump lasts, in milliseconds. */
export const airMs = (v: number): number => Math.round((2000 * v) / pull(v));
export const peak = (v: number): number => (v * v) / (2 * pull(v));
export const spinOf = (v: number): number => B.spin + B.faster * Math.max(0, v - B.v0);
/** From upright, -180 to 180. */
export const lean = (angle: number): number => ((((angle % 360) + 540) % 360) + 360) % 360 - 180;

/** How far from upright they can be when they land with this throw, and still stay on their feet. */
export const forgives = (v: number): number => B.wobbleLow + (B.wobble - B.wobbleLow) * Math.min(1, Math.max(0, (v - B.v0) / (B.strictV - B.v0)));

/** The angle `ms` after the throw. `held`: when they tucked in and let go, in turns. Whole turns stay in it. */
export function angleAt(v: number, from: number, held: readonly number[], ms: number): number {
  let angle = from;
  let at = 0;
  for (let i = 0; i <= held.length && at < ms; i++) {
    const until = Math.min(ms, held[i] ?? ms);
    const s = (until - at) / 1000;
    if (i % 2 === 1) angle += spinOf(v) * s;
    else {
      const off = lean(angle);
      angle -= Math.sign(off) * Math.min(Math.abs(off), B.right * s);
    }
    at = until;
  }
  return angle;
}

export type Jump = { v: number; from: number; glow: number };
export type Landed = { how: Landing; turns: number; off: number; next: Jump };

/** How a jump ends, and the next one. `extra`: glow from lights and waves on the way. */
export function land(j: Jump, held: readonly number[], extra: number, rides: boolean): Landed {
  const angle = angleAt(j.v, j.from, held, airMs(j.v));
  const off = cents(lean(angle));
  const turns = Math.max(0, Math.round((angle - off) / 360));
  const far = Math.abs(off);
  const how: Landing = far <= B.perfect ? "perfect" : far <= B.good ? "good" : far <= forgives(j.v) ? "wobble" : "crash";
  if (how === "crash") return { how, turns, off, next: { v: B.v0, from: 0, glow: 0 } };
  const had = j.glow + extra;
  const glow = Math.min(B.mostGlow, how === "wobble" ? Math.floor(had / 2) : turns === 0 ? Math.max(0, had - 2) : had + (how === "perfect" ? 2 : 1));
  const quality = how === "perfect" ? 1.35 : how === "good" ? 1 : 0.35;
  const v = j.v * B.keep + (1 - B.keep) * (B.v0 + B.lift * turns ** B.pow * quality * (1 + B.glow * glow));
  return { how, turns, off, next: { v: cents(v * (rides ? 1.06 : 1)), from: cents(off * 0.3), glow } };
}

/** The same number for the same whole number, everywhere. From 0 up to 1. */
export function noise(n: number): number {
  let t = (n + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), 1 | t);
  t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export type Light = { id: number; x: number; y: number; worth: number };

/** Light `i` as it hangs at this time. Every light has a time of its own at which it moves on. Three make a string. */
export function lightAt(i: number, count: number, seed: number, width: number, ms: number): Light & { ageMs: number } {
  const shifted = ms + (Math.floor(i / 3) * B.lightMs) / Math.ceil(count / 3);
  const time = Math.floor(shifted / B.lightMs);
  const row = seed + time * 977 + Math.floor(i / 3) * 31;
  const side = width / 2 - 4;
  // Most of them low, where most people are.
  const y = 4 + 62 * noise(row + 1) ** 1.8 + (i % 3) * 2.6;
  const x = (noise(row) * 2 - 1) * side + ((i % 3) - 1) * (noise(row + 2) * 4 - 2);
  return { id: time * count + i, x: cents(x), y: cents(y), worth: y > 40 ? 3 : y > 18 ? 2 : 1, ageMs: shifted - time * B.lightMs };
}

/** When somebody passes this height, going up and coming down. */
function when(v: number, y: number): [number, number] {
  const half = Math.sqrt(Math.max(0, (2 * (peak(v) - y)) / pull(v)));
  return [(v / pull(v) - half) * 1000, (v / pull(v) + half) * 1000];
}

/** Where the great wave is, or null while there is none. */
export function swellAt(ms: number, width: number): number | null {
  const time = Math.floor(ms / B.swellMs);
  const gone = ((ms - time * B.swellMs) / 1000) * B.waveSpeed - 3;
  if (gone > width + 3) return null;
  return time % 2 ? width / 2 - gone : gone - width / 2;
}

/**
 * How jumps go in one of the two ways to play. A height `y` is as the world is drawn; `meters` are what
 * counts. With `standard` both are the same.
 */
export type Law = {
  /** The throw that somebody at the bottom gets. */
  readonly first: number;
  airMs(v: number): number;
  meters(v: number): number;
  top(v: number): number;
  when(v: number, y: number): [number, number];
  land(j: Jump, held: readonly number[], extra: number, rides: boolean): Landed;
  /** The light with this id, if it hangs there at this time. */
  light(id: number, seed: number, cloth: Cloth, ms: number): Light | null;
  /** What it adds to the next throw: `extra` in {@link land}. */
  gives(l: Light): number;
  /** And what a wave adds, next to throwing higher. */
  readonly wave: number;
  /** Whether a run can be shown to others later on. */
  readonly again: boolean;
};

export const standard: Law = {
  first: B.v0,
  airMs,
  meters: peak,
  top: peak,
  when,
  land,
  light(id, seed, { lights, width }, ms) {
    const l = lightAt(((id % lights) + lights) % lights, lights, seed, width, ms);
    return l.id === id ? l : null;
  },
  gives: (l) => l.worth,
  wave: B.waveGlow,
  again: true,
};
