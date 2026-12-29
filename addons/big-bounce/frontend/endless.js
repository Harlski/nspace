/** The way to play that has no end. The server works out the same in `server/src/communityGames/kinds/bounceEndless.ts`; a test compares the two. */
import { B, cents, lean, noise } from "./rules.js";

/** Meters, milliseconds and degrees (a second), unless it says otherwise. */
export const E = {
  first: 3,
  most: 1e300,
  linear: 40,
  step: 5,
  /** The part of a jump that goes fast: longer with each doubling, but never long. */
  flyMs: 1000,
  flyMore: 2700,
  flyRate: 5,
  flySlow: 20,
  flyMost: 5200,
  /** The part in which time nearly stands still. Later on there is a little less of it. */
  slowMs: 1250,
  slowMore: 850,
  slowRate: 1.5,
  slowLess: 800,
  slowLessRate: 60,
  /** It begins so high above the cloth. */
  near: 7,
  nearShare: 0.6,
  /** How fast they turn then, and how fast it looks before. */
  turn: 250,
  turnMore: 230,
  turnRate: 40,
  blur: 1500,
  rampMs: 260,
  /** How many turns there are in a jump. */
  turns: 1.2,
  turnsPow: 0.55,
  right: 25,
  rightSlow: 12,
  /** How crooked they may land: first nearly everything, then `wobble`, and in the end `strict`. */
  wobbleLow: 115,
  wobble: 48,
  wobbleAt: 6,
  strict: 24,
  strictRate: 40,
  perfect: 0.45,
  good: 0.22,
  /** The first jumps grow faster. */
  early: 1.5,
  earlyRate: 3,
  glow: 0.02,
  /** So much of the time to turn is enough for all of it. */
  enough: 0.92,
  idle: 0.15,
  ride: 1.12,
  /** A light gives so much of the height at which it hangs. */
  light: 0.12,
  band: 10,
  inBand: 6,
  bands: 512,
};

const until1 = (x, rate) => 1 - Math.exp(-x / rate);
/** How often it is twice as high as the first jump. */
export const doublings = (v) => Math.max(0, Math.log2(v / E.first));
/** Where a height is in the world as it is drawn, and back. */
export const levelOf = (meters) => (meters <= E.linear ? meters : E.linear + E.step * Math.log2(meters / E.linear));
export const metersAt = (y) => (y <= E.linear ? y : E.linear * 2 ** ((y - E.linear) / E.step));

const known = new Map();

export function flight(v) {
  const had = known.get(v);
  if (had) return had;
  const x = doublings(v);
  const fly = Math.round(Math.min(E.flyMost, E.flyMs + E.flyMore * until1(x, E.flyRate) + E.flySlow * x));
  const slow = Math.round(E.slowMs + E.slowMore * until1(x, E.slowRate) - E.slowLess * until1(x, E.slowLessRate));
  const top = levelOf(v);
  const near = Math.min(E.near, top * E.nearShare);
  const turn = E.turn + E.turnMore * until1(x, E.turnRate);
  const each = (E.turns * (v / E.first) ** E.turnsPow) / ((fly - E.rampMs) / 1000);
  const blur = Math.min(E.blur, Math.max(turn, each * 360));
  const f = { air: fly + slow, fly, slow, top, near, up: fly / (1 + Math.sqrt(1 - near / top)), turn, blur, more: Math.max(0, each - blur / 360) };
  if (known.size > 200) known.clear();
  known.set(v, f);
  return f;
}

export function heightAt(v, ms) {
  const f = flight(v);
  if (ms <= 0 || ms >= f.air) return 0;
  if (ms < f.fly) return Math.max(0, f.top * (1 - ((ms - f.up) / f.up) ** 2));
  const s = (ms - f.fly) / f.slow;
  return f.near * (1 - 0.8 * s - 0.2 * s ** 6);
}

/** How far somebody turns from `left` milliseconds before the landing on, when they never let go. */
function swept(f, left) {
  if (left <= f.slow) return (f.turn * left) / 1000;
  const k = Math.log(f.blur / f.turn);
  const ramp = (ms) => (k < 1e-6 ? (f.turn * ms) / 1000 : (f.turn * E.rampMs * (Math.exp((k * ms) / E.rampMs) - 1)) / k / 1000);
  const over = left - f.slow;
  return (f.turn * f.slow) / 1000 + (over <= E.rampMs ? ramp(over) : ramp(E.rampMs) + (f.blur * (over - E.rampMs)) / 1000);
}

/**
 * `angle` is what can be seen, whole turns with it. `more` are the turns that nobody can see, and `share`
 * is how much of the time to turn fast they have used, from 0 to 1.
 */
export function flown(v, from, held, ms) {
  const f = flight(v);
  let angle = from;
  let more = 0;
  let fast = 0;
  let at = 0;
  for (let i = 0; i <= held.length && at < ms; i++) {
    const until = Math.min(ms, held[i] ?? ms);
    if (i % 2 === 1) {
      angle += swept(f, f.air - at) - swept(f, f.air - until);
      more += (f.more * Math.max(0, Math.min(until, f.fly - E.rampMs) - at)) / 1000;
      fast += swept(f, f.air - Math.min(at, f.fly)) - swept(f, f.air - Math.min(until, f.fly));
    } else {
      const off = lean(angle);
      const slow = Math.max(0, until - Math.max(at, f.fly));
      angle -= Math.sign(off) * Math.min(Math.abs(off), (E.right * (until - at - slow) + E.rightSlow * slow) / 1000);
    }
    at = until;
  }
  return { angle, more, share: fast / (swept(f, f.air) - swept(f, f.slow)) };
}

export const forgives = (v) => {
  const x = doublings(v);
  return x < E.wobbleAt ? E.wobbleLow - ((E.wobbleLow - E.wobble) * x) / E.wobbleAt : E.wobble - (E.wobble - E.strict) * until1(x - E.wobbleAt, E.strictRate);
};

const digits = (v) => Number(v.toPrecision(6));

export function land(j, held, extra, rides) {
  const { angle, more, share } = flown(j.v, j.from, held, flight(j.v).air);
  const off = cents(lean(angle));
  const turns = Math.max(0, Math.round((angle - off) / 360) + Math.floor(more));
  const far = Math.abs(off);
  if (far > Math.max(B.perfect, forgives(j.v))) return { how: "crash", turns, off, next: { v: E.first, from: 0, glow: 0 } };
  const how = far <= B.perfect ? "perfect" : far <= B.good ? "good" : "wobble";
  const glow = Math.min(B.mostGlow, how === "wobble" ? Math.floor(j.glow / 2) : turns === 0 ? Math.max(0, j.glow - 2) : j.glow + (how === "perfect" ? 2 : 1));
  const s = Math.min(1, share / E.enough);
  const early = 1 + E.early * Math.exp(-doublings(j.v) / E.earlyRate);
  const grows = how === "wobble" ? 0.6 + 0.1 * s : 1 + E[how] * early * (1 + E.glow * glow) * s - E.idle * (1 - s);
  const v = (j.v * grows + extra) * (rides ? E.ride : 1);
  return { how, turns, off, next: { v: digits(Math.min(E.most, Math.max(E.first, v))), from: cents(off * 0.3), glow } };
}

/** Three kinds as everywhere, and above that another one with each doubling. */
export const tierAt = (y) => (y <= 18 ? 1 : y <= E.linear ? 2 : 3 + Math.floor((y - E.linear) / E.step));

const bandMs = (band, i, ms) => ms + (band % 5) * 6000 + Math.floor(i / 3) * 3000;

/** The lights that hang between `band` times ten and ten more, in the world as it is drawn. */
export function lightIn(band, i, seed, width, ms) {
  const shifted = bandMs(band, i, ms);
  const time = Math.floor(shifted / B.lightMs);
  const row = seed + time * 977 + band * 211 + Math.floor(i / 3) * 31;
  const y = band * E.band + (band ? 0.4 : 3) + noise(row + 1) * (band ? 4 : 1.8) + (i % 3) * 2.6;
  const x = (noise(row) * 2 - 1) * (width / 2 - 4) + ((i % 3) - 1) * (noise(row + 2) * 4 - 2);
  return { id: (time * E.bands + band) * E.inBand + i, x: cents(x), y: cents(y), worth: tierAt(y), ageMs: shifted - time * B.lightMs };
}

export const airMs = (v) => flight(v).air;
export const gives = (l) => E.light * metersAt(l.y);
