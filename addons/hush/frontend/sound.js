/** What can be heard. In the dark that is half of the game: where something is, and how close. */
import { tones, touch } from "/addons/sdk/1/space.js";

const t = tones();
const STEPS = [392, 440, 523.25, 587.33, 698.46, 784, 880, 1046.5, 1174.66, 1396.91];
const VOICES = [392, 440, 523, 349];
const crackle = t.hold({ from: 900, noise: true });
const deep = t.hold({ from: 55, type: "triangle" });

const buzz = (ms) => {
  try {
    if (touch) navigator.vibrate?.(ms);
  } catch {
    // Not everywhere.
  }
};

export const sound = {
  step: (loud) => t.noise({ seconds: 0.07, gain: 0.05 * loud, low: 250, high: 900 }),
  /** `i`: the how manyth it is on the string. */
  pick(i) {
    [1, 2, 3].forEach((k, j) => t.tone({ from: STEPS[Math.min(9, i)] * k, seconds: 0.32, gain: 0.13 / k, delay: j * 0.02 }));
  },
  bring(n, loud) {
    for (let i = 0; i < n; i++) t.tone({ from: STEPS[Math.min(9, i + 1)], seconds: 0.5, gain: 0.17 * loud, delay: i * 0.055, type: "triangle" });
    t.noise({ seconds: 0.7, gain: (0.12 + n * 0.03) * loud, low: 180, high: 1300, attack: 0.06 });
  },
  /** A call, with its echo. */
  call(color, pan, loud) {
    const base = VOICES[color] ?? 392;
    [1, 0.4, 0.17, 0.07].forEach((k, i) => t.tone({ from: base * 1.12, to: base * 0.84, seconds: 0.5, gain: 0.26 * k * loud, pan: pan + (i % 2 ? 0.4 : -0.4) * (i > 0 ? 1 : 0), delay: i * 0.24, attack: 0.05 }));
  },
  growl(pan, loud) {
    t.tone({ from: 92, to: 58, seconds: 0.9, gain: 0.34 * loud, type: "sawtooth", pan, attack: 0.12 });
    t.noise({ seconds: 0.8, gain: 0.22 * loud, low: 90, high: 420, pan, attack: 0.1 });
  },
  /** `near`: 1 right behind you, 0 far away. */
  heart(near) {
    for (const delay of [0, 0.15]) t.tone({ from: 76, to: 44, seconds: 0.16, gain: 0.2 + near * 0.5, delay });
    if (near > 0.6) buzz(18);
  },
  caught() {
    t.noise({ seconds: 0.6, gain: 0.5, low: 60, high: 700 });
    t.tone({ from: 260, to: 60, seconds: 0.7, gain: 0.32, type: "sawtooth" });
    buzz([40, 40, 90]);
  },
  shine() {
    [523, 659, 784, 1046].forEach((f, i) => t.tone({ from: f, seconds: 0.9, gain: 0.13, delay: i * 0.05, type: "triangle" }));
    t.noise({ seconds: 0.9, gain: 0.25, low: 400, high: 3000, attack: 0.2 });
  },
  burst(pan, loud) {
    t.noise({ seconds: 0.35, gain: 0.35 * loud, low: 300, high: 2600, pan });
    [784, 988, 1318].forEach((f, i) => t.tone({ from: f, to: f * 1.2, seconds: 0.25, gain: 0.14 * loud, delay: 0.05 + i * 0.06, pan }));
  },
  /** The fire flares up, and down they go. */
  deeper() {
    [261.6, 392, 523.25, 659.25, 784].forEach((f, i) => t.tone({ from: f, seconds: 1.3, gain: 0.12, delay: i * 0.045, type: "triangle", attack: 0.03 }));
    t.noise({ seconds: 1.4, gain: 0.3, low: 200, high: 2400, attack: 0.25 });
    t.tone({ from: 420, to: 70, seconds: 0.75, gain: 0.2, delay: 0.85 });
  },
  land() {
    t.tone({ from: 95, to: 45, seconds: 0.3, gain: 0.4 });
    t.noise({ seconds: 0.2, gain: 0.2, low: 80, high: 500 });
  },
  hurry: () => t.tone({ from: 880, to: 830, seconds: 0.09, gain: 0.1, type: "square" }),
  out() {
    t.tone({ from: 220, to: 41, seconds: 2.2, gain: 0.3, type: "triangle" });
    t.noise({ seconds: 1.8, gain: 0.25, low: 300, high: 3200, attack: 0.02 });
    t.noise({ seconds: 1.8, gain: 0.2, low: 60, high: 260, delay: 0.9, attack: 0.5 });
  },
  /** All the time: the fire, the louder the closer, and the depth. */
  air(nearFire, depth) {
    crackle.set({ gain: 0.05 * nearFire, pitch: 700 + Math.random() * 900 });
    deep.set({ gain: 0.035, pitch: Math.max(32, 62 - depth * 4) });
  },
};
