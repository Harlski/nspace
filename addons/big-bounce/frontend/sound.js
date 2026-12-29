/**
 * The sound of the place. Everything is in one key, so that whatever happens at the same time fits.
 * The music runs on through everything: it only gets fuller with what the player does.
 */
import { space } from "/addons/sdk/1/space.js";

/** F major pentatonic. */
const LADDER = [523.25, 587.33, 698.46, 783.99, 880, 1046.5, 1174.66, 1396.91];
const CHORDS = [[174.61, 220, 261.63], [146.83, 220, 293.66], [116.54, 233.08, 293.66], [130.81, 196, 293.66]];
const BEAT = 0.625;

let c = null;
let out = null;
let all = null;
let music = null;
let hiss = null;
let wind = null;
let dull = null;
let whirr = null;
let drone = null;
let next = 0;
let beat = 0;
let layers = 0;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function wake() {
  if (typeof AudioContext === "undefined") return;
  if (c) return c.state === "suspended" && !document.hidden && void c.resume().catch(() => {});
  c = new AudioContext();
  out = c.createDynamicsCompressor();
  all = c.createGain();
  all.gain.value = space.volume;
  out.connect(all).connect(c.destination);
  music = c.createGain();
  music.gain.value = 0.55;
  dull = c.createBiquadFilter();
  dull.type = "lowpass";
  dull.frequency.value = 18000;
  music.connect(dull).connect(out);
  hiss = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
  const d = hiss.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = c.createBufferSource();
  const f = c.createBiquadFilter();
  const v = c.createGain();
  s.buffer = hiss;
  s.loop = true;
  f.type = "bandpass";
  f.Q.value = 0.8;
  v.gain.value = 0;
  s.connect(f).connect(v).connect(out);
  s.start();
  wind = { f, v };
  const hum = (type, freq) => {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.value = 0;
    o.connect(g).connect(out);
    o.start();
    return { o, g };
  };
  whirr = hum("triangle", 110);
  drone = hum("sine", 58.27);
  next = c.currentTime + 0.1;
  setInterval(play, 60);
}
for (const e of ["pointerdown", "pointerup", "keydown"]) addEventListener(e, wake, { passive: true });
document.addEventListener("visibilitychange", () => c && (document.hidden ? c.suspend() : c.resume()).catch(() => {}));
setTimeout(wake, 0);

const on = () => c?.state === "running" && space.volume > 0;

function env(gain, at, attack, decay, to, pan = 0) {
  const v = c.createGain();
  v.gain.setValueAtTime(0.0001, at);
  v.gain.linearRampToValueAtTime(Math.max(0.0002, gain), at + attack);
  v.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  if (pan && c.createStereoPanner) {
    const p = c.createStereoPanner();
    p.pan.value = clamp(pan, -1, 1);
    v.connect(p).connect(to);
  } else v.connect(to);
  return v;
}
function osc(freq, type, at, len, to, end) {
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  if (end) o.frequency.exponentialRampToValueAtTime(end, at + len);
  o.connect(to);
  o.start(at);
  o.stop(at + len + 0.05);
}
function hush(len, gain, freq, at, to, end, pan) {
  const s = c.createBufferSource();
  const f = c.createBiquadFilter();
  s.buffer = hiss;
  f.type = "bandpass";
  f.Q.value = 0.7;
  f.frequency.setValueAtTime(freq, at);
  if (end) f.frequency.exponentialRampToValueAtTime(end, at + len);
  s.connect(f).connect(env(gain, at, 0.005, len, to, pan));
  s.start(at, Math.random());
  s.stop(at + len + 0.1);
}

/** Two bars for each chord. One layer after the other: bass, answer, bells, brushes. */
function play() {
  all.gain.setTargetAtTime(space.volume, c.currentTime, 0.05);
  if (!on()) return;
  if (next < c.currentTime - 0.5) next = c.currentTime + 0.05;
  while (next < c.currentTime + 0.2) {
    const chord = CHORDS[Math.floor(beat / 8) % 4];
    const b = beat % 8;
    if (b === 0) for (const f of chord) osc(f, "triangle", next, 5.2, env(0.05, next, 1.2, 3.8, music));
    if (layers > 0 && b % 2 === 0) osc(chord[0] / 2, "sine", next, 0.6, env(0.17, next, 0.01, 0.5, music));
    if (layers > 1) osc(chord[b % 3] * 2, "triangle", next + BEAT / 2, 0.3, env(0.034, next + BEAT / 2, 0.01, 0.25, music));
    if (layers > 2 && b % 2) osc(chord[(b >> 1) % 3] * 4, "sine", next, 0.5, env(0.028, next, 0.01, 0.45, music, b > 4 ? 0.5 : -0.5));
    if (layers > 3) hush(0.05, 0.03, 7000, next, music);
    if (layers > 3) hush(0.04, 0.018, 7000, next + BEAT / 2, music);
    beat++;
    next += BEAT;
  }
}

export const sound = {
  layers: (n) => (layers = clamp(n, 0, 4)),
  /** For a moment there is room for what comes next. */
  duck(to = 0.25, seconds = 0.35) {
    if (!on()) return;
    music.gain.cancelScheduledValues(c.currentTime);
    music.gain.setTargetAtTime(0.55 * to, c.currentTime, 0.04);
    music.gain.setTargetAtTime(0.55, c.currentTime + seconds, 0.25);
  },
  wind(gain, freq) {
    if (!on()) return;
    wind.v.gain.setTargetAtTime(gain, c.currentTime, 0.06);
    wind.f.frequency.setTargetAtTime(freq, c.currentTime, 0.06);
  },
  /**
   * `slow`: 1 while time nearly stands still, and everything sounds as if it was far away. `turning`: how
   * much they turn, and `rate`: how often it doubles until it is as fast as that.
   */
  time(slow, turning, rate) {
    if (!on() || (slow === 0 && rate === 0 && whirr.g.gain.value < 0.0005)) return;
    const at = c.currentTime;
    dull.frequency.setTargetAtTime(18000 * (420 / 18000) ** slow, at, 0.05);
    drone.g.gain.setTargetAtTime(0.13 * slow, at, 0.08);
    whirr.g.gain.setTargetAtTime(0.045 * turning * clamp(rate / 2, 0, 1), at, 0.05);
    whirr.o.frequency.setTargetAtTime(110 * 2 ** (clamp(rate, 0, 26) / 9 - 1.4 * slow), at, 0.07);
  },
  /** The cloth when somebody comes down from very high. */
  boom(power, clean) {
    if (!on()) return;
    const at = c.currentTime;
    osc(74, "sine", at, 0.7, env(0.3 * power, at, 0.004, 0.65, out), 29);
    if (clean) for (const [i, f] of CHORDS[0].entries()) osc(f * 2, "triangle", at + i * 0.03, 0.9, env(0.05, at + i * 0.03, 0.005, 0.85, out));
  },
  /** One note of the ladder, from 0 to 7. `oct`: -1 is an octave lower. */
  step(n, { gain = 0.2, oct = 0, len = 0.5, delay = 0, pan = 0 } = {}) {
    if (!on()) return;
    const f = LADDER[clamp(Math.round(n), 0, 7)] * 2 ** oct;
    const at = c.currentTime + delay;
    osc(f, "sine", at, len, env(gain, at, 0.003, len, out, pan));
    osc(f * 2, "sine", at, len * 0.5, env(gain * 0.3, at, 0.003, len * 0.4, out, pan));
    osc(f * 3.01, "sine", at, 0.08, env(gain * 0.15, at, 0.002, 0.07, out, pan));
  },
  /** The cloth. */
  thud(gain = 0.4, freq = 110, pan = 0) {
    if (!on()) return;
    const at = c.currentTime;
    osc(freq, "sine", at, 0.28, env(gain, at, 0.003, 0.25, out, pan), freq * 0.45);
    hush(0.09, gain * 0.35, 900, at, out, 300, pan);
  },
  slide(from, to, len, gain) {
    if (!on()) return;
    osc(from, "triangle", c.currentTime, len, env(gain, c.currentTime, 0.01, len, out), to);
  },
  rush(len, gain, from, to, pan = 0) {
    if (on()) hush(len, gain, from, c.currentTime, out, to, pan);
  },
};
