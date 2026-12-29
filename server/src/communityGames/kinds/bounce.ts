/**
 * One great cloth, stretched under the sky, for everybody at once. Holding means tucked in and turning,
 * letting go means falling straight. Who comes down on their feet is thrown higher, who does not starts
 * again at the bottom. Nobody waits: a jump is worked out where it happens, on the screen of the player,
 * and sent when it is over. The server works it out again from when they held and let go.
 *
 * There are two ways to play, each with people and marks of its own: `standard`, and `infinite`, in which
 * time nearly stands still just before they land, so that there is no end to how high they can get.
 * The formulas are in `bounceRules.ts` and `bounceEndless.ts`.
 */
import { endless } from "./bounceEndless.js";
import { BOUNCE as B, cents, standard, swellAt, type Cloth, type Jump, type Law } from "./bounceRules.js";
import { fieldProblems, whole, type GuestRef, type MoveRefusal, type Place, type PlaceKind, type PlaceOptions } from "./types.js";

type BounceRules = { cloth: Cloth };
const LAWS: Record<string, Law> = { standard, infinite: endless };

/** Their clock may be so far behind before a jump does not count any more. */
const LATE_MS = 3000;
const EARLY_MS = 400;
/** Others are seen a little late, and so are their waves. */
const SEEN_LATE_MS = 500;
const RING_MS = 2500;
/** How many jumps of a run are kept to be shown again. */
const RUN_JUMPS = 80;
const MOST_HOLDS = 24;
const MOST_LIGHTS = 8;
/** A run below that is not one to remember. */
const RUN_FROM = 40;
/** People come in beside each other, and near the others. */
const APART = 2.4;
/** More turns than that nobody can count in the room they came from. */
const MOST_SEEN = 20;

type Kept = { v: number; from: number; x: number; to: number; held: number[] };
type Guest = Jump & {
  ref: GuestRef;
  n: number;
  /** When this jump began. */
  at: number;
  x: number;
  /** Not jumping: they have just come, or their page is out of sight. */
  rests: boolean;
  /** What the others are shown of the jump that is going on. */
  air: Air[];
  taken: Set<number>;
  best: number;
  /** Turns of the whole run. */
  spun: number;
  run: { points: number; jumps: Kept[] };
};
type Air = { ms: number; on: 0 | 1; x: number; dx: number };
/** A light they took, and the first and the last moment at which they can have. */
type Passed = { x: number; up: number; down: number };

const isNumber = (v: unknown, min: number, max: number): v is number => typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;

export class BouncePlace implements Place {
  private readonly people = new Map<GuestRef, Guest>();
  private readonly rings: { by: GuestRef; x: number; at: number }[] = [];
  private readonly seed: number;
  private readonly opened: number;
  private fresh: Record<string, unknown>[] = [];
  private made: ReturnType<Place["runs"]> = [];
  private hopped: ReturnType<Place["hops"]> = [];
  private now: number;
  private readonly mode: string;
  private readonly law: Law;

  constructor(
    private readonly rules: BounceRules,
    o: PlaceOptions
  ) {
    this.mode = o.mode ?? "standard";
    this.law = LAWS[this.mode]!;
    this.opened = this.now = o.now;
    this.seed = Math.floor(o.random() * 1e6);
  }

  enter(ref: GuestRef, now: number): void {
    const g: Guest = { ref, n: 0, at: now, x: this.freeSpot(), v: this.law.first, from: 0, glow: 0, rests: true, air: [], taken: new Set(), best: 0, spun: 0, run: { points: 0, jumps: [] } };
    this.people.set(ref, g);
    this.fresh.push({ k: "here", ...this.wire(g) });
  }

  private freeSpot(): number {
    const all = [...this.people.values()].map((g) => g.x);
    const middle = all.reduce((a, b) => a + b, 0) / (all.length || 1);
    const side = this.rules.cloth.width / 2 - 2;
    for (let i = 0; i < 60; i++) {
      const x = cents(middle + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (APART / 2));
      if (Math.abs(x) <= side && all.every((o) => Math.abs(o - x) >= APART)) return x;
    }
    return 0;
  }

  away(ref: GuestRef, now: number): void {
    const g = this.people.get(ref);
    if (g && !g.rests) this.rest(g, now);
  }

  leave(ref: GuestRef, now: number): void {
    const g = this.people.get(ref);
    if (!g) return;
    this.away(ref, now);
    this.people.delete(ref);
    this.fresh.push({ k: "gone", ref });
  }

  private rest(g: Guest, now: number): void {
    this.endRun(g);
    Object.assign(g, { rests: true, at: now, v: this.law.first, from: 0, glow: 0, air: [], spun: 0 });
    this.fresh.push({ k: "rest", ref: g.ref, x: g.x });
  }

  move(ref: GuestRef, fn: string, args: unknown, now: number): MoveRefusal | null {
    const g = this.people.get(ref);
    if (!g) return "not-now";
    if (!args || typeof args !== "object") return "not-allowed";
    const a = args as Record<string, unknown>;
    if (fn === "bounce.rest") {
      if (a.on !== 0 && a.on !== 1) return "not-allowed";
      if (g.rests === (a.on === 1)) return null;
      if (a.on === 1) this.rest(g, now);
      else {
        g.rests = false;
        this.throwUp(g, now, null);
      }
      return null;
    }
    if (g.rests || a.n !== g.n) return "not-now";
    return fn === "bounce.air" ? this.air(g, a) : this.land(g, a, now);
  }

  /** In the middle of a jump: only so that the others see it. What counts is sent at the end. */
  private air(g: Guest, a: Record<string, unknown>): MoveRefusal | null {
    const side = this.rules.cloth.width / 2;
    if (!isNumber(a.ms, 0, this.law.airMs(g.v)) || (a.on !== 0 && a.on !== 1) || !isNumber(a.x, -side, side) || !isNumber(a.dx, -B.drift, B.drift)) return "not-allowed";
    if (g.air.length >= 40) return "not-now";
    const last: Air = { ms: Math.round(a.ms), on: a.on, x: cents(a.x), dx: cents(a.dx) };
    g.air.push(last);
    this.fresh.push({ k: "air", ref: g.ref, n: g.n, ...last });
    return null;
  }

  private land(g: Guest, a: Record<string, unknown>, now: number): MoveRefusal | null {
    const air = this.law.airMs(g.v);
    const held = a.held;
    const lights = a.lights;
    if (!Array.isArray(held) || held.length > MOST_HOLDS || !held.every((v, i) => isNumber(v, i ? (held[i - 1] as number) : 0, air))) return "not-allowed";
    if (!Array.isArray(lights) || lights.length > MOST_LIGHTS || !lights.every((v) => Number.isSafeInteger(v))) return "not-allowed";
    const side = this.rules.cloth.width / 2;
    if (!isNumber(a.x, -side, side) || (a.wave !== 0 && a.wave !== 1)) return "not-allowed";
    const at = g.at + air;
    if (at > now + EARLY_MS || Math.abs(a.x - g.x) > (B.drift * air) / 1000 + 0.5) return "not-allowed";
    // Too long ago: their page stood still. It starts again from there.
    if (now - at > LATE_MS) {
      this.rest(g, now);
      return "not-now";
    }
    const x = cents(a.x);
    const passed: Passed[] = [];
    let extra = 0;
    for (const id of new Set(lights as number[])) extra += this.take(g, id, x, at, passed);
    const rides = a.wave === 1 && this.waveAt(g.ref, x, at);
    const done = this.law.land(g, held as number[], extra + (rides ? this.law.wave : 0), rides);
    const points = Math.round(this.law.meters(g.v) * 10);
    g.run.jumps.push({ v: g.v, from: g.from, x: g.x, to: x, held: held as number[] });
    if (g.run.jumps.length > RUN_JUMPS) g.run.jumps.shift();
    if (points > g.run.points) {
      g.run.points = points;
      if (points > g.best) g.best = points;
      if (points >= RUN_FROM) this.made.push({ ref: g.ref, points, run: null });
    }
    g.x = x;
    this.rings.push({ by: g.ref, x, at });
    g.spun = done.how === "crash" ? 0 : g.spun + done.turns;
    if (done.how === "crash") this.endRun(g);
    Object.assign(g, done.next);
    this.throwUp(g, at + (done.how === "crash" ? B.downMs : B.contactMs), { how: done.how, turns: done.turns, wave: rides ? 1 : 0 });
    return null;
  }

  private throwUp(g: Guest, at: number, landed: Record<string, unknown> | null): void {
    g.n++;
    g.at = at;
    g.air = [];
    this.fresh.push({ k: "up", ref: g.ref, n: g.n, at: at - this.opened, v: g.v, from: g.from, x: g.x, glow: g.glow, best: g.best, spun: g.spun, ...landed });
    this.hopped.push({ ref: g.ref, height: Math.min(1, this.law.top(g.v) / 60), ms: this.law.airMs(g.v), turns: Math.min(MOST_SEEN, (landed?.turns as number | undefined) ?? 0) });
  }

  private endRun(g: Guest): void {
    if (g.run.points >= RUN_FROM) this.made.push({ ref: g.ref, points: g.run.points, run: this.law.again ? { jumps: g.run.jumps } : null });
    g.run = { points: 0, jumps: [] };
  }

  /** The glow of a light, when they can have flown through it. Everybody can take each of them once. */
  private take(g: Guest, id: number, x: number, at: number, passed: Passed[]): number {
    const air = this.law.airMs(g.v);
    const hangs = (t: number) => this.law.light(id, this.seed, this.rules.cloth, t - this.opened);
    // It may have moved on while they were in the air.
    const l = hangs(at - air) ?? hangs(at);
    if (!l || g.taken.has(id)) return 0;
    const top = this.law.top(g.v);
    if (l.y > top + B.reach) return 0;
    const [up, down] = this.law.when(g.v, Math.min(top, Math.max(0, l.y - B.reach)));
    if (Math.abs(l.x - g.x) > (B.drift * down) / 1000 + B.reach || Math.abs(l.x - x) > (B.drift * (air - up)) / 1000 + B.reach) return 0;
    // One by one they may all be in reach, and still be too far from each other for one jump.
    if (passed.some((o) => Math.abs(l.x - o.x) > (B.drift * Math.max(Math.abs(down - o.up), Math.abs(o.down - up))) / 1000 + 2 * B.reach)) return 0;
    passed.push({ x: l.x, up, down });
    if (g.taken.size > 200) g.taken.clear();
    g.taken.add(id);
    return this.law.gives(l);
  }

  private waveAt(by: GuestRef, x: number, at: number): boolean {
    const wide = B.ride + 0.4;
    const swell = swellAt(at - this.opened, this.rules.cloth.width);
    if (swell !== null && Math.abs(swell - x) <= wide + 1) return true;
    return this.rings.some((r) => {
      const age = at - r.at;
      if (r.by === by || age < 0 || age > RING_MS + SEEN_LATE_MS) return false;
      const [far, near] = [(age / 1000) * B.waveSpeed, ((age - SEEN_LATE_MS) / 1000) * B.waveSpeed];
      const d = Math.abs(x - r.x);
      return d <= far + wide && d >= near - wide;
    });
  }

  tick(now: number): void {
    this.now = now;
    while (this.rings[0] && now - this.rings[0].at > 6000) this.rings.shift();
    // Nothing from them for longer than a jump can take. The next one they send finds them at rest.
    for (const g of this.people.values()) if (!g.rests && now - g.at > this.law.airMs(g.v) + LATE_MS + 2000) this.rest(g, now);
  }

  news(): Record<string, unknown> | null {
    if (this.fresh.length === 0) return null;
    const what = this.fresh;
    this.fresh = [];
    return { now: this.now - this.opened, what };
  }

  runs(): ReturnType<Place["runs"]> {
    const out = this.made;
    this.made = [];
    return out;
  }

  hops(): ReturnType<Place["hops"]> {
    const out = this.hopped;
    this.hopped = [];
    return out;
  }

  private wire(g: Guest): Record<string, unknown> {
    const { ref, n, v, from, x, glow, best, spun, rests, air } = g;
    return { ref, n, at: g.at - this.opened, v, from, x, glow, best, spun, rests, air };
  }

  view(now: number): Record<string, unknown> {
    return { now: now - this.opened, mode: this.mode, seed: this.seed, ...this.rules.cloth, people: [...this.people.values()].map((g) => this.wire(g)) };
  }
}

export const bounceKind: PlaceKind = {
  capability: "game.bounce",
  calls: ["bounce.rest", "bounce.air", "bounce.land"],
  parts: ["cloth"],
  place: { most: 24, tenths: true, modes: ["standard", "infinite"] },
  problems: (rules) => {
    const lights = (v: unknown): string | null => whole(0, 60)(v) ?? ((v as number) % 3 ? "must be a multiple of 3" : null);
    return fieldProblems("rules.cloth", rules.cloth, { width: whole(30, 80), lights });
  },
  open: (rules, o) => new BouncePlace({ cloth: rules.cloth as BounceRules["cloth"] }, o),
};
