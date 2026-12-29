/** How a jump goes. The server works out the same from `server/src/communityGames/kinds/bounce.ts`; a test compares the two. */
export const B = {
  g: 20, v0: 11, vcap: 34, spin: 430, faster: 17, right: 25, perfect: 11, good: 34, wobble: 48, wobbleLow: 115, strictV: 30,
  keep: 0.62, lift: 6.4, pow: 0.45, glow: 0.045, mostGlow: 36, drift: 9, contactMs: 140, downMs: 750, waveSpeed: 9, waveGlow: 2,
  swellMs: 14000, lightMs: 30000, reach: 3.4, ride: 1.6,
};

export const cents = (v) => Math.round(v * 100) / 100;
export const pull = (v) => B.g * Math.max(1, v / B.vcap) ** 0.6;
export const airMs = (v) => Math.round((2000 * v) / pull(v));
export const peak = (v) => (v * v) / (2 * pull(v));
export const spinOf = (v) => B.spin + B.faster * Math.max(0, v - B.v0);
export const heightAt = (v, ms) => Math.max(0, (v * ms) / 1000 - (pull(v) * ms * ms) / 2e6);
/** From upright, -180 to 180. */
export const lean = (angle) => ((((((angle % 360) + 540) % 360) + 360) % 360) - 180);
export const forgives = (v) => B.wobbleLow + (B.wobble - B.wobbleLow) * Math.min(1, Math.max(0, (v - B.v0) / (B.strictV - B.v0)));

/** `held`: when they tucked in and let go, in turns, in milliseconds after the throw. */
export function angleAt(v, from, held, ms) {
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

export function land(j, held, extra, rides) {
  const angle = angleAt(j.v, j.from, held, airMs(j.v));
  const off = cents(lean(angle));
  const turns = Math.max(0, Math.round((angle - off) / 360));
  const far = Math.abs(off);
  const how = far <= B.perfect ? "perfect" : far <= B.good ? "good" : far <= forgives(j.v) ? "wobble" : "crash";
  if (how === "crash") return { how, turns, off, next: { v: B.v0, from: 0, glow: 0 } };
  const had = j.glow + extra;
  const glow = Math.min(B.mostGlow, how === "wobble" ? Math.floor(had / 2) : turns === 0 ? Math.max(0, had - 2) : had + (how === "perfect" ? 2 : 1));
  const quality = how === "perfect" ? 1.35 : how === "good" ? 1 : 0.35;
  const v = j.v * B.keep + (1 - B.keep) * (B.v0 + B.lift * turns ** B.pow * quality * (1 + B.glow * glow));
  return { how, turns, off, next: { v: cents(v * (rides ? 1.06 : 1)), from: cents(off * 0.3), glow } };
}

export function noise(n) {
  let t = (n + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), 1 | t);
  t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function lightAt(i, count, seed, width, ms) {
  const shifted = ms + (Math.floor(i / 3) * B.lightMs) / Math.ceil(count / 3);
  const time = Math.floor(shifted / B.lightMs);
  const row = seed + time * 977 + Math.floor(i / 3) * 31;
  const side = width / 2 - 4;
  const y = 4 + 62 * noise(row + 1) ** 1.8 + (i % 3) * 2.6;
  const x = (noise(row) * 2 - 1) * side + ((i % 3) - 1) * (noise(row + 2) * 4 - 2);
  return { id: time * count + i, x: cents(x), y: cents(y), worth: y > 40 ? 3 : y > 18 ? 2 : 1, ageMs: shifted - time * B.lightMs };
}

export function swellAt(ms, width) {
  const time = Math.floor(ms / B.swellMs);
  const gone = ((ms - time * B.swellMs) / 1000) * B.waveSpeed - 3;
  if (gone > width + 3) return null;
  return time % 2 ? width / 2 - gone : gone - width / 2;
}
