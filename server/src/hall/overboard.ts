/**
 * Overboard: a beach, a wave, and not enough places on the rafts. Whoever has no place when the sea gets to them
 * goes overboard and loses a life. A place that is taken can be taken: whoever lands on it shoves the other one off.
 * There are always at least five on the beach. Where people are missing, crabs run for the places, too, by the same
 * rules, and that is how it goes alone: one against the crabs, with more of them, less time and fewer places from
 * wave to wave. Of the day everybody has the same places and the same crabs. With others the last one wins.
 */
import { NOWHERE_LAYOUT } from "./crossfire.js";
import type { GameMaker, GameSetup } from "./game.js";
import { seeded, type Rng } from "./random.js";
import type { Tile } from "./rooms.js";
import { Track, WAYS, keyOf, packHops, type Dir } from "./shared/hops.js";
import { BACK_MS, DIZZY_MS, DRY_POINTS, SHOVE_MS, SHOVE_POINTS, STEP_MS, canBeShoved, fateOf, fullAt, isPlace, onBeach, overAt, placesOf, shovedTo, type Beach, type Wave } from "./shared/tide.js";
import { World, next, type Person } from "./world.js";

const SMALL: Beach = { w: 7, d: 11 };
const LARGE: Beach = { w: 9, d: 13 };
/** With fewer than these, crabs come along. */
export const RUNNERS = 5;
/** Alone: so many crabs, wave by wave. */
const CRABS = [1, 2, 2, 3, 3, 4, 4, 4, 5, 5, 5, 6] as const;
const FIRST_MS = 900;
/** From the places to the wave. Each time a little less, but never less than it takes to get across. */
export const runsMs = (n: number, together: boolean): number => Math.max(together ? 2500 : 2200, (together ? 4800 : 5000) * 0.93 ** n);
/** The next wave is told so long before its places are there. */
const AHEAD_MS = 350;
/** When all who are left lose their last life in the same wave, they go on. So often at most. */
const SPARED = 2;
const MOST_WAVES = 200;

/** Somebody on the beach. `by`: who has shoved them last, and in which wave. */
type Body = { id: string; track: Track; /** So many of the hops have been judged. Not for players, `World` does that. */ landed: number; dizzy: number; by: { id: string; n: number } | null };
type Crab = Body & { ready: number; rng: Rng };

/** So many have no place. In the first wave everybody finds out what a place is. */
function without(n: number, runners: number, together: boolean): number {
  if (!n) return 0;
  const more = together ? Math.floor(n / 4) : Math.floor(n / 7);
  return Math.min(runners - 1, 1 + more + (runners > 6 ? 1 : 0));
}

/** Rafts for one, two or three, with sand between them. */
export function makePlaces(rng: Rng, b: Beach, n: number): number[] {
  const places: number[] = [];
  const near = new Set<string>();
  for (let left = n, tries = 0; left > 0 && tries < 2000; tries++) {
    const long = Math.min(left, 1 + rng.int(3));
    const wide = rng.int(2) === 0;
    const at = { x: rng.int(b.w - (wide ? long - 1 : 0)), z: 1 + rng.int(b.d - 2 - (wide ? 0 : long - 1)) };
    const tiles = Array.from({ length: long }, (_, i) => (wide ? { x: at.x + i, z: at.z } : { x: at.x, z: at.z + i }));
    if (tiles.some((t) => near.has(keyOf(t.x, t.z)))) continue;
    for (const t of tiles) for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) near.add(keyOf(t.x + dx, t.z + dz));
    places.push(...tiles.flatMap((t) => [t.x, t.z]));
    left -= long;
  }
  return places;
}

class Overboard extends World {
  /** A wave costs a life, and a shove has to be known to everybody before it counts. */
  protected readonly lag = 420;
  private readonly beach: Beach;
  private readonly waves: Wave[] = [];
  /** Waves up to here have been decided. */
  private done = -1;
  private spared = 0;
  private readonly bodies = new Map<string, Body>();
  private crabs: Crab[] = [];
  private born = 0;
  private readonly lives = new Map<string, number>();
  /** So many waves they stayed dry in. */
  private readonly dry = new Map<string, number>();
  /** Who went overboard in the last wave, and who gets the points for it. */
  private wet: Array<{ a: string; by: string | null; n: number }> = [];

  constructor(setup: GameSetup) {
    super(setup);
    const of = setup.players.length;
    this.beach = of > 4 ? LARGE : SMALL;
    const { w, d } = this.beach;
    this.enter((i) => (of < 2 ? { x: w >> 1, z: d - 3 } : { x: Math.round(((i % 4) + 0.5) * (w / Math.min(4, of)) - 0.5), z: d - 3 - 4 * Math.floor(i / 4) }));
    for (const p of this.people.values()) {
      this.lives.set(p.address, this.rule("overboard", "lives"));
      this.bodies.set(p.address, { id: p.address, track: p.track, landed: 0, dizzy: 0, by: null });
    }
  }

  /* ---------------- waves ---------------- */

  protected prepare(t: number): void {
    const last = this.waves[this.waves.length - 1];
    if (!last || (last.n <= this.done && t > overAt(last, this.beach) - AHEAD_MS)) this.more(last);
    for (const c of this.crabs) this.runs(c, t);
  }
  private more(last: Wave | undefined): void {
    const n = last ? last.n + 1 : 0;
    const from = last ? overAt(last, this.beach) : FIRST_MS;
    const people = this.active().length;
    const crabs = this.together ? Math.max(0, RUNNERS - people) : CRABS[Math.min(n, CRABS.length - 1)]!;
    while (this.crabs.length > crabs) this.bodies.delete(this.crabs.pop()!.id);
    while (this.crabs.length < crabs) this.crabs.push(this.crab(from));
    const all = people + crabs;
    // Alone it goes by the number of the wave only, so that everybody gets the same ones of the day.
    const rng = seeded(`${this.setup.seed}/wave ${n}`);
    this.waves.push({ n, from, at: Math.round(from + this.paced("overboard", runsMs(n, this.together))), places: makePlaces(rng, this.beach, all - without(n, all, this.together)) });
    if (this.waves.length > 3) this.waves.shift();
    for (const c of this.crabs) c.ready = from + (n < 3 ? 650 : 380) + c.rng.int(380);
    this.say();
  }
  private waveAt(t: number): Wave | undefined {
    for (let i = this.waves.length - 1; i >= 0; i--) if (this.waves[i]!.from <= t) return this.waves[i];
    return undefined;
  }

  protected judge(t: number): void {
    for (const c of this.crabs) {
      for (let hop = c.track.hops[c.landed]; hop && hop.at + hop.ms <= t; hop = c.track.hops[c.landed]) {
        c.landed++;
        this.lands(c, hop, hop.at + hop.ms);
      }
    }
    const w = this.waves.find((k) => k.n > this.done);
    if (w && t >= fullAt(w, this.beach)) this.decide(w);
  }

  /** The sea is everywhere: who is dry, and who is not. */
  private decide(w: Wave): void {
    this.done = w.n;
    const at = fullAt(w, this.beach);
    const over = overAt(w, this.beach);
    this.wet = [];
    const losers: Person[] = [];
    for (const b of this.bodies.values()) {
      const p = this.people.get(b.id);
      if (p && p.out !== null) continue;
      // The wave they have got to, and not how many they were dry in.
      if (p) p.steps = w.n;
      const fate = fateOf(b.track, w, at);
      if (fate?.dry) {
        if (!p) continue;
        this.dry.set(p.address, (this.dry.get(p.address) ?? 0) + 1);
        this.gain(p, DRY_POINTS);
        continue;
      }
      // What they did after that did not happen.
      const since = fate?.at ?? at;
      const { hops } = b.track;
      while (hops.length > 1 && hops[hops.length - 1]!.at > since) hops.pop();
      const by = b.by?.n === w.n ? b.by.id : null;
      this.wet.push({ a: b.id, by, n: w.n });
      const shover = by ? this.people.get(by) : undefined;
      if (shover && shover.out === null) this.gain(shover, SHOVE_POINTS);
      if (p) losers.push(p);
      else {
        b.track.add(this.spotFor(b), over - BACK_MS, BACK_MS);
        b.landed = b.track.hops.length;
      }
    }
    for (const p of losers) this.lives.set(p.address, this.lives.get(p.address)! - 1);
    const left = this.active().filter((p) => this.lives.get(p.address)! > 0);
    // All of them at once: nobody is the last one that way.
    if (this.together && !left.length && this.spared < SPARED) {
      this.spared++;
      for (const p of losers) this.lives.set(p.address, 1);
    }
    for (const p of losers) {
      const goes = this.lives.get(p.address)! > 0;
      this.beat(p, at, goes ? { at: over, on: this.spotFor(this.bodies.get(p.address)!), ms: BACK_MS, learns: true } : undefined);
    }
    this.say();
    if (!this.over && ((this.together && this.active().length < 2) || w.n + 1 >= MOST_WAVES)) this.end();
  }
  /** A tile of sand for somebody who comes back. */
  private spotFor(b: Body): Tile {
    const { w, d } = this.beach;
    let best = { x: w >> 1, z: d - 2 };
    for (let i = 0; i < 20; i++) {
      const t = { x: this.rng.int(w), z: this.rng.int(d) };
      if ([...this.bodies.values()].some((o) => o !== b && Math.abs(o.track.last.x - t.x) + Math.abs(o.track.last.z - t.z) < 2)) continue;
      best = t;
      break;
    }
    return best;
  }

  /* ---------------- whoever runs ---------------- */

  /** Nobody does anything while the sea is at them, or right after a shove. */
  private held(b: Body, at: number): boolean {
    const w = this.waveAt(at);
    return at < b.dizzy || (!!w && fateOf(b.track, w, at) !== null);
  }
  protected hopTo(p: Person, from: Tile, dir: Dir, at: number): (Tile & { ms: number }) | null {
    const to = next(from, dir);
    return onBeach(this.beach, to.x, to.z) && !this.held(this.bodies.get(p.address)!, at) ? { ...to, ms: STEP_MS } : null;
  }
  protected landed(p: Person, on: Tile, at: number): void {
    this.lands(this.bodies.get(p.address)!, on, at);
  }
  /** On a place where somebody stands: that one has to go. */
  private lands(b: Body, on: Tile, at: number): void {
    const w = this.waveAt(at);
    if (!w || !isPlace(w, on.x, on.z) || fateOf(b.track, w, at)) return;
    for (const o of this.bodies.values()) {
      const p = this.people.get(o.id);
      if (o === b || (p && (p.out !== null || p.down > at)) || !canBeShoved(o.track, on, at)) continue;
      const { from } = b.track.pose(at);
      const dir = Math.max(0, WAYS.findIndex((k) => k.x === Math.sign(on.x - from.x) && k.z === Math.sign(on.z - from.z))) as Dir;
      const { hops } = o.track;
      while (hops.length > 1 && hops[hops.length - 1]!.at > at) hops.pop();
      o.track.add(shovedTo(this.beach, on, dir), at, SHOVE_MS);
      // Where that is a place, they land on it like everybody else, and shove on.
      if (p) p.landed = hops.length - 1;
      else o.landed = hops.length - 1;
      o.dizzy = at + DIZZY_MS;
      o.by = { id: b.id, n: w.n };
      this.say();
    }
  }

  private crab(from: number): Crab {
    const id = `crab-${++this.born}`;
    const rng = seeded(`${this.setup.seed}/${id}`);
    const { w, d } = this.beach;
    // They come in from the sides.
    const c: Crab = { id, track: new Track({ x: rng.int(2) * (w - 1), z: 1 + rng.int(d - 3) }, from - BACK_MS), landed: 1, dizzy: 0, by: null, ready: 0, rng };
    c.track.hops[0]!.ms = BACK_MS;
    this.bodies.set(id, c);
    return c;
  }
  /** One step of a crab, when it is time for it. What it does is known to everybody before it is seen. */
  private runs(c: Crab, t: number): void {
    const at = Math.round(Math.max(t, c.ready, c.track.landsAt));
    const w = this.waveAt(at);
    if (at > t + 60 || !w || this.held(c, at)) return;
    const { x, z } = c.track.last;
    // Later they are quicker on their feet, and after the second wave they shove.
    const skill = Math.min(1, w.n / 12);
    const bold = this.together ? w.n > 0 : w.n > 1;
    if (isPlace(w, x, z) && ![...this.bodies.values()].some((o) => o !== c && o.track.last.x === x && o.track.last.z === z)) return;
    const others = [...this.bodies.values()].filter((o) => o !== c && (this.people.get(o.id)?.out ?? null) === null);
    const far = (a: Tile, b: Tile): number => Math.abs(a.x - b.x) + Math.abs(a.z - b.z);
    let goal: Tile | null = null;
    let cost = Infinity;
    for (const k of placesOf(w)) {
      const taken = others.some((o) => o.track.last.x === k.x && o.track.last.z === k.z);
      if (taken && !bold) continue;
      const ahead = others.filter((o) => !isPlace(w, o.track.last.x, o.track.last.z) && far(o.track.last, k) < far(c.track.last, k)).length;
      const n = far(c.track.last, k) + (taken ? 5 - 2 * skill : 0) + 2 * ahead + c.rng.next();
      if (n < cost) [goal, cost] = [k, n];
    }
    c.ready = at + STEP_MS + Math.round((1 - skill) * (60 + c.rng.int(170)));
    const ways = ([0, 1, 2, 3] as Dir[]).map((dir) => ({ dir, to: next({ x, z }, dir) })).filter(({ to }) => onBeach(this.beach, to.x, to.z));
    // Without a place it runs to and fro.
    const good = goal ? ways.filter(({ to }) => far(to, goal!) < far({ x, z }, goal!)) : ways;
    if (!good.length) return;
    const { to } = good[c.rng.int(good.length)]!;
    c.track.add(to, at, STEP_MS);
  }

  /* ---------------- what everybody is told ---------------- */

  /** Whoever stays longest is ahead, then whoever has more lives, and then the points. */
  protected rank(p: Person): number[] {
    return [p.out ?? Infinity, this.lives.get(p.address)!, p.points];
  }
  protected waitsOn(): Tile[] {
    const { w, d } = this.beach;
    return Array.from({ length: w * d }, (_, i) => ({ x: i % w, z: Math.floor(i / w) }));
  }

  protected look(_address: string | null, t: number): object {
    return {
      beach: this.beach,
      waves: this.waves.slice(-2),
      /** Waves up to here are in the lives. */
      done: this.done,
      full: this.rule("overboard", "lives"),
      lives: [...this.lives].map(([a, left]) => ({ a, left })),
      crabs: this.crabs.map((c) => ({ a: c.id, h: packHops(c.track, t - 1400) })),
      wet: this.wet,
      dizzy: [...this.bodies.values()].flatMap((b) => (b.dizzy > t - 200 ? [{ a: b.id, until: b.dizzy }] : [])),
    };
  }

  protected ending(): object {
    return {
      rafts: [...this.people.values()].map(({ address: a, points }) => {
        const planks = this.dry.get(a) ?? 0;
        return { a, planks, crabs: Math.round((points - planks * DRY_POINTS) / SHOVE_POINTS) };
      }),
    };
  }
}

export const overboard: GameMaker = { layout: () => NOWHERE_LAYOUT, create: (setup) => new Overboard(setup) };
