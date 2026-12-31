/**
 * Sounds for the games with a world of their own, made on the spot. All of them are in the key of the rooms of
 * Space (D, without the two notes that could clash), and 200 ms are a quarter of the beat. Up is good, one steady
 * note is a warning, down is a loss. A loss is never louder than what went well.
 */
export type Desk = { ctx: AudioContext; out: AudioNode };
/** From low to high. Any two of them fit. */
export const LADDER = [587.33, 659.26, 739.99, 880, 987.77, 1174.66, 1318.51, 1479.98] as const;
export const [D5, E5, F5, A5, B5, D6, E6, F6] = LADDER;
export const rung = (n: number): number => LADDER[Math.min(LADDER.length - 1, Math.max(0, n))]!;

/** `a` and `d`: ms to full, and from there to nothing. `in`: ms from now. `pan`: -1 to 1. */
export type Say = { a?: number; d?: number; g?: number; in?: number; pan?: number };
export type Held = { gain(value: number, ms?: number): void; tune(hz: number, ms?: number): void; stop(ms?: number): void };
/** At the most so many at a time, so that nothing piles up. */
const MOST = 26;
/** Nothing is held back. */
const CLEAR_HZ = 20_000;

export class Ear {
  private out: GainNode | null = null;
  /** All that is over by itself. */
  private shots: GainNode | null = null;
  private pass: BiquadFilterNode | null = null;
  private of: AudioContext | null = null;
  private noise: AudioBuffer | null = null;
  private live = 0;
  private on = true;
  private pace = 1;
  private readonly held = new Set<Held>();
  private readonly last = new Map<string, number>();
  /** What the player has earned, to be heard again at the end. */
  private earned: Array<{ f: number; kind: "bell" | "glass" | "wood" | "pluck" }> = [];

  constructor(private readonly desk: () => Desk | null) {}

  /** Null while nothing can be heard. */
  private get ctx(): AudioContext | null {
    const d = this.desk();
    if (!d || d.ctx.state !== "running") return null;
    if (this.of !== d.ctx) {
      this.of = d.ctx;
      this.out = d.ctx.createGain();
      this.out.gain.value = this.on ? 1 : 0;
      this.shots = d.ctx.createGain();
      this.shots.connect(this.out);
      this.live = 0;
      this.pass = d.ctx.createBiquadFilter();
      this.pass.type = "lowpass";
      this.pass.frequency.value = CLEAR_HZ;
      this.out.connect(this.pass).connect(d.out);
      const len = d.ctx.sampleRate;
      this.noise = d.ctx.createBuffer(1, len, len);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    return d.ctx;
  }

  /** The same sound not more often than this. */
  often(key: string, ms: number): boolean {
    const now = performance.now();
    if (now - (this.last.get(key) ?? -1e9) < ms) return false;
    this.last.set(key, now);
    return true;
  }

  private voice(s: Say, d: number, make: (ctx: AudioContext, at: number, gain: GainNode) => AudioScheduledSourceNode[]): void {
    const { ctx, shots } = this;
    if (!ctx || !shots || !this.on || this.live >= MOST) return;
    const at = ctx.currentTime + 0.003 + Math.max(0, s.in ?? 0) / this.pace / 1000;
    const a = (s.a ?? 5) / 1000;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(s.g ?? 0.2, at + a);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + a + d / 1000);
    let end: AudioNode = gain;
    if (s.pan) {
      const pan = ctx.createStereoPanner();
      pan.pan.value = Math.max(-0.6, Math.min(0.6, s.pan));
      end = gain.connect(pan);
    }
    end.connect(shots);
    const sources = make(ctx, at, gain);
    this.live++;
    const [first] = sources;
    first!.onended = () => {
      if (shots === this.shots) this.live--;
      end.disconnect();
    };
    for (const n of sources) n.stop(at + a + d / 1000 + 0.03);
  }

  private tone(ctx: AudioContext, to: AudioNode, at: number, type: OscillatorType, f: number, g = 1, d = 0): OscillatorNode {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    if (g === 1 && !d) o.connect(to);
    else {
      const k = ctx.createGain();
      k.gain.setValueAtTime(g, at);
      if (d) k.gain.exponentialRampToValueAtTime(g * 0.001, at + d / 1000);
      o.connect(k).connect(to);
    }
    o.start(at);
    return o;
  }

  bell(f: number, s: Say = {}): void {
    const d = s.d ?? 500;
    this.voice({ g: 0.25, ...s }, d, (ctx, at, out) => [this.tone(ctx, out, at, "sine", f), this.tone(ctx, out, at, "sine", 2 * f, 0.3, d * 0.4), this.tone(ctx, out, at, "sine", 3.01 * f, 0.15, 70)]);
  }
  wood(f: number, s: Say = {}): void {
    this.voice({ a: 3, g: 0.1, ...s }, s.d ?? 60, (ctx, at, out) => [this.tone(ctx, out, at, "sine", f), this.tone(ctx, out, at, "sine", 2.76 * f, 0.35, 30)]);
  }
  glass(f: number, s: Say = {}): void {
    const d = s.d ?? 700;
    this.voice({ a: 3, g: 0.19, ...s }, d, (ctx, at, out) => [this.tone(ctx, out, at, "sine", f), this.tone(ctx, out, at, "sine", 2.32 * f, 0.3, d * 0.6), this.tone(ctx, out, at, "sine", 4.25 * f, 0.12, d * 0.3)]);
  }
  pluck(f: number, s: Say = {}): void {
    this.voice({ g: 0.2, ...s }, s.d ?? 350, (ctx, at, out) => {
      const low = ctx.createBiquadFilter();
      low.type = "lowpass";
      low.frequency.setValueAtTime(6 * f, at);
      low.frequency.exponentialRampToValueAtTime(2 * f, at + 0.12);
      low.connect(out);
      return [this.tone(ctx, low, at, "triangle", f)];
    });
  }
  thud(f: number, s: Say = {}): void {
    this.voice({ a: 15, g: 0.24, ...s }, s.d ?? 250, (ctx, at, out) => {
      const low = ctx.createBiquadFilter();
      low.type = "lowpass";
      low.frequency.value = 1600;
      low.connect(out);
      return [this.tone(ctx, low, at, "sawtooth", f)];
    });
  }
  /** Wind, a splash, something that rushes past: noise that glides from one height to another. */
  air(f: number, to: number, s: Say = {}): void {
    const d = s.d ?? 160;
    this.voice({ a: 10, g: 0.3, ...s }, d, (ctx, at, out) => {
      const n = ctx.createBufferSource();
      n.buffer = this.noise;
      n.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = "bandpass";
      band.Q.value = 0.7;
      band.frequency.setValueAtTime(f, at);
      band.frequency.exponentialRampToValueAtTime(to, at + ((s.a ?? 10) + d) / 1000);
      n.connect(band).connect(out);
      n.start(at, Math.random() * 0.5);
      return [n];
    });
  }
  glide(f: number, to: number, s: Say = {}): void {
    const d = s.d ?? 700;
    this.voice({ a: 10, g: 0.08, ...s }, d, (ctx, at, out) => {
      const o = this.tone(ctx, out, at, "sine", f);
      o.frequency.exponentialRampToValueAtTime(to, at + d / 1000);
      return [o];
    });
  }
  /** A warning: it grows up to the moment, and is gone. */
  swell(f: number, ms: number, s: Say = {}): void {
    const { ctx, shots } = this;
    if (!ctx || !shots || !this.on || this.live >= MOST || ms < 80) return;
    const at = ctx.currentTime + 0.003;
    const end = at + ms / this.pace / 1000;
    const g = s.g ?? 0.08;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(g / 30, at);
    gain.gain.exponentialRampToValueAtTime(g, end - 0.03);
    gain.gain.linearRampToValueAtTime(0, end);
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.max(-0.6, Math.min(0.6, s.pan ?? 0));
    const o = this.tone(ctx, gain, at, "triangle", f);
    gain.connect(pan).connect(shots);
    this.live++;
    o.onended = () => {
      if (shots === this.shots) this.live--;
      pan.disconnect();
    };
    o.stop(end + 0.02);
  }

  /** The one loud sound there is, for the great moments. */
  chord(s: Say = {}): void {
    [D5, A5, D6, F6].forEach((f, i) => this.bell(f, { d: 1200, g: 0.1, ...s, in: (s.in ?? 0) + i * 12 }));
  }

  /* ---------------- what goes on for a while ---------------- */

  private hold(make: (ctx: AudioContext, to: GainNode) => { stop(at: number): void; tune(hz: number, at: number, sec: number): void }): Held {
    let now: { ctx: AudioContext; gain: GainNode; it: ReturnType<typeof make> } | null = null;
    /** Sound can be switched on in the middle of a game, and then this is heard as well. */
    const there = (): typeof now => {
      const { ctx, out } = this;
      if (now || !ctx || !out || !this.held.has(h)) return now;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.connect(out);
      return (now = { ctx, gain, it: make(ctx, gain) });
    };
    const h: Held = {
      gain: (v, ms = 200) => {
        const n = there();
        n?.gain.gain.setTargetAtTime(v, n.ctx.currentTime, ms / 3000);
      },
      tune: (hz, ms = 200) => {
        const n = there();
        n?.it.tune(hz, n.ctx.currentTime, ms / 3000);
      },
      stop: (ms = 300) => {
        if (!this.held.delete(h) || !now) return;
        const { ctx, gain, it } = now;
        gain.gain.setTargetAtTime(0, ctx.currentTime, ms / 3000);
        it.stop(ctx.currentTime + ms / 1000 + 0.1);
        setTimeout(() => gain.disconnect(), ms + 300);
      },
    };
    this.held.add(h);
    there();
    return h;
  }
  /** Two tones that are not quite the same. `apart`: hertz between them. */
  hum(f: number, apart = 2): Held {
    return this.hold((ctx, to) => {
      const at = ctx.currentTime;
      const [a, b] = [this.tone(ctx, to, at, "triangle", f), this.tone(ctx, to, at, "triangle", f + apart, 0.4)];
      return { stop: (t) => [a, b].forEach((o) => o.stop(t)), tune: (hz, t, sec) => [a, b].forEach((o, i) => o.frequency.setTargetAtTime(hz + i * apart, t, sec)) };
    });
  }
  wind(f: number, q = 0.7): Held {
    return this.hold((ctx, to) => {
      const n = ctx.createBufferSource();
      n.buffer = this.noise;
      n.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = "bandpass";
      band.Q.value = q;
      band.frequency.value = f;
      n.connect(band).connect(to);
      n.start();
      return { stop: (t) => n.stop(t), tune: (hz, t, sec) => band.frequency.setTargetAtTime(hz, t, sec) };
    });
  }

  /** Everything under water, or clear again. */
  muffle(hz: number, ms: number): void {
    if (!this.ctx || !this.pass || (!this.on && hz < CLEAR_HZ)) return;
    this.pass.frequency.cancelScheduledValues(this.of!.currentTime);
    this.pass.frequency.setTargetAtTime(hz, this.of!.currentTime, ms / 3000);
  }

  /* ---------------- the run in notes ---------------- */

  /** It counts, and will be heard again at the end. */
  earn(f: number, kind: "bell" | "glass" | "wood" | "pluck" = "bell", s: Say = {}): void {
    this.earned.push({ f, kind });
    this[kind](f, s);
  }
  /** The run plays itself back, a few notes of it. Returns how long that takes. */
  playback(most: number, every = 170): number {
    const { earned } = this;
    const n = Math.min(most, earned.length);
    for (let i = 0; i < n; i++) {
      const { f, kind } = earned[n < 2 ? 0 : Math.round((i * (earned.length - 1)) / (n - 1))]!;
      this[kind](f, { d: 420, g: kind === "wood" ? 0.12 : 0.13, in: i * every });
    }
    return n * every;
  }

  /* ---------------- in a replay ---------------- */

  /** `on` is false while it stands still, or is on its way to another moment. `pace`: so much faster than it was. */
  hears(on: boolean, pace: number): void {
    this.pace = pace;
    if (on === this.on) return;
    this.on = on;
    if (this.of) this.out?.gain.setTargetAtTime(on ? 1 : 0, this.of.currentTime, 0.015);
  }
  /** It goes on from another moment: what was still to come is not heard any more. */
  cut(): void {
    const { of, out, shots } = this;
    if (!of || !out || !shots) return;
    shots.gain.setTargetAtTime(0, of.currentTime, 0.01);
    setTimeout(() => shots.disconnect(), 100);
    this.shots = of.createGain();
    this.shots.connect(out);
    this.live = 0;
  }

  /** A new run. */
  reset(): void {
    this.earned = [];
    this.hush(120);
    this.muffle(CLEAR_HZ, 60);
  }
  hush(ms = 300): void {
    for (const h of [...this.held]) h.stop(ms);
  }
  dispose(): void {
    this.hush(60);
    const { out } = this;
    this.out = this.shots = null;
    this.of = null;
    setTimeout(() => out?.disconnect(), 400);
  }
}
