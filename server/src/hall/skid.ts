/**
 * Skid: one rink of ice, one star, and everybody after it. Whoever slides over the star has it, and the next one
 * is there half a second later, for everybody at the same moment. With others it is who gets the most of them in
 * the time there is. Alone each star brings a few seconds, and less and less of them, so every run ends. On the
 * layout of the day there are 90 seconds, and the same stars in the same order for everybody. Alone and of the
 * day, a star by the shortest way is worth half as much again: so it pays to look before pushing off.
 */
import { NOWHERE_LAYOUT } from "./crossfire.js";
import type { GameMaker, GameSetup } from "./game.js";
import type { Rng } from "./random.js";
import type { Tile } from "./rooms.js";
import type { Dir } from "./shared/hops.js";
import { BEST_POINTS, FULL_MS, NO_WAY, STAR_POINTS, bringsMs, isIce, offTile, pushesFrom, skate, skateMs, standsOn, type Rink, type Star, type Ways } from "./shared/rink.js";
import { World, type Person } from "./world.js";

export const DAY_MS = 90_000;
/** From the moment somebody has the star until the next one is there. Everybody has heard of it by then. */
export const NEXT_MS = 560;
const FIRST_MS = 500;
/** With others: a star that nobody gets goes somewhere else. */
const STALE_MS = 15_000;
/** With others: so many pushes closer it is at most to whoever is behind. */
const CLOSER = 2;
/** More pushes than this it never takes. */
const MOST_PUSHES = 6;

const SMALL = { w: 7, d: 10, rocks: 8 } as const;
const LARGE = { w: 9, d: 13, rocks: 13 } as const;

/** A rink, and for every place to rest how far it is to each tile. */
export type Laid = { rink: Rink; ways: Ways; /** Tiles for stars: everybody gets there from everywhere. */ good: number[]; starts: Tile[] };

/** Where people begin: far from each other, along the edge. */
function startsOn(r: Rink, of: number): Tile[] {
  const edge: Tile[] = [];
  for (let x = 0; x < r.w; x++) edge.push({ x, z: r.d - 1 });
  for (let z = r.d - 2; z >= 0; z--) edge.push({ x: r.w - 1, z });
  for (let x = r.w - 2; x >= 0; x--) edge.push({ x, z: 0 });
  for (let z = 1; z < r.d - 1; z++) edge.push({ x: 0, z });
  const free = edge.filter((t) => isIce(r, t.x, t.z));
  const from = Math.floor(r.w / 2);
  return Array.from({ length: of }, (_, i) => free[(from + Math.round((i * free.length) / of)) % free.length]!);
}

export function makeRink(rng: Rng, of: number): Laid {
  const size = of > 3 ? LARGE : SMALL;
  let best: Laid | null = null;
  for (let tries = 0; tries < 60; tries++) {
    const rink: Rink = { w: size.w, d: size.d, rocks: [] };
    for (let k = 0; k < 400 && rink.rocks.length < size.rocks; k++) {
      const [x, z] = [rng.int(size.w), rng.int(size.d)];
      // None of them touch, also not at the corners: so there is always a way in between.
      if (rink.rocks.every((o) => Math.abs((o % size.w) - x) > 1 || Math.abs(Math.floor(o / size.w) - z) > 1)) rink.rocks.push(z * size.w + x);
    }
    const starts = startsOn(rink, of);
    const ways: Ways = new Map();
    const queue = starts.map((t) => t.z * size.w + t.x);
    for (const k of queue) {
      if (ways.has(k)) continue;
      const { over, rests } = pushesFrom(rink, { x: k % size.w, z: Math.floor(k / size.w) });
      ways.set(k, over);
      for (const n of rests) if (!ways.has(n)) queue.push(n);
    }
    const all = [...ways.values()];
    const good = Array.from({ length: size.w * size.d }, (_, i) => i).filter((i) => {
      if (rink.rocks.includes(i)) return false;
      const far = all.map((w) => w[i]!);
      // Too easy when most places lead there with the first push.
      return Math.max(...far) <= MOST_PUSHES && far.reduce((a, b) => a + b, 0) / far.length >= 1.9;
    });
    if (!best || good.length > best.good.length) best = { rink, ways, good, starts };
    if (good.length >= (size.w * size.d) / 3) break;
  }
  return best!;
}

type Skater = { stars: number; best: number; /** When they got their last one. */ since: number; /** So many pushes this star takes them at least. */ need: number };

class Skid extends World {
  private readonly laid: Laid;
  private readonly skaters = new Map<string, Skater>();
  private star: Star;
  private readonly taken: Array<{ n: number; a: string; at: number; best: boolean; ms: number } & Tile> = [];
  /** `need` of everybody is known for this star. */
  private counted = 0;
  /** When the clock is at zero. */
  private ends: number;

  constructor(setup: GameSetup) {
    super(setup);
    this.laid = makeRink(this.rng, Math.max(1, setup.players.length));
    this.enter((i) => this.laid.starts[i]!);
    for (const a of setup.players) this.skaters.set(a, { stars: 0, best: 0, since: 0, need: 0 });
    this.ends = this.together ? 1000 * this.rule("skid", "time") : setup.daily ? DAY_MS : FULL_MS;
    this.star = { ...this.nextStar(null), n: 1, from: FIRST_MS };
  }
  /** Without a clock that stars wind up again. */
  private get fixed(): boolean {
    return this.together || this.setup.daily;
  }

  /** Alone it only goes by the seed, whatever the player does: of the day everybody gets the same ones. */
  private nextStar(last: Tile | null): Tile {
    const { rink, ways, good } = this.laid;
    const tile = (i: number): Tile => ({ x: i % rink.w, z: Math.floor(i / rink.w) });
    const far = good.map(tile).filter((t) => !last || Math.abs(t.x - last.x) + Math.abs(t.z - last.z) > 3);
    const all = far.length ? far : good.length ? good.map(tile) : [this.laid.starts[0]!];
    if (!this.together) return this.rng.pick(all);
    // With others: nobody has it with one push, and it is a little closer to whoever has fewer stars.
    const people = this.active();
    const most = Math.max(...people.map((p) => p.points));
    const from = people.map((p) => ({ over: ways.get(p.track.last.z * rink.w + p.track.last.x), closer: Math.min(CLOSER, (most - p.points) / 2) }));
    const worth = (t: Tile): number => {
      const pushes = from.map(({ over }) => over?.[t.z * rink.w + t.x] ?? 3);
      const even = pushes.map((n, i) => n + from[i]!.closer);
      return (Math.min(...pushes) < 2 ? 4 : 0) + Math.max(...even) - Math.min(...even);
    };
    return this.rng.shuffle(all).slice(0, 24).reduce((a, b) => (worth(b) < worth(a) ? b : a));
  }

  private othersOf(p: Person, at: number): Tile[] {
    return [...this.people.values()].flatMap((o) => (o === p || o.left ? [] : (standsOn(o.track, at) ?? [])));
  }
  protected hopTo(p: Person, from: Tile, dir: Dir, at: number): (Tile & { ms: number }) | null {
    if (at >= this.ends) return null;
    const to = skate(this.laid.rink, from, dir, this.othersOf(p, at));
    return to.tiles ? { x: to.x, z: to.z, ms: skateMs(to.tiles) } : null;
  }
  protected waitsOn(): Tile[] {
    const { w, d } = this.laid.rink;
    return Array.from({ length: w * d }, (_, i) => ({ x: i % w, z: Math.floor(i / w) })).filter((t) => isIce(this.laid.rink, t.x, t.z));
  }
  protected waitHop(p: Person, from: Tile, dir: Dir): (Tile & { ms: number }) | null {
    const to = skate(this.laid.rink, from, dir, [...this.people.values()].flatMap((o) => (o === p ? [] : [o.track.last])));
    return to.tiles ? { x: to.x, z: to.z, ms: skateMs(to.tiles) } : null;
  }

  protected judge(t: number): void {
    const { star } = this;
    if (t >= star.from) {
      if (this.counted < star.n) this.count(star);
      let first: { p: Person; off: number } | null = null;
      for (const p of this.active()) {
        const off = offTile(p.track, star, t);
        if (off !== null && (!first || off < first.off)) first = { p, off };
      }
      if (first) this.take(first.p, t);
      else if (this.together && t > star.from + STALE_MS) this.put(t);
    }
    if (t < this.ends) return;
    // The last push is played to its end: alone it may bring new time.
    if (this.active().every((p) => t >= p.track.landsAt)) this.end();
  }
  /** From where everybody comes to rest, so many pushes it takes at least. */
  private count(star: Star): void {
    this.counted = star.n;
    for (const p of this.active()) {
      // Pushes that began since then may be known already.
      const { hops } = p.track;
      let i = hops.length - 1;
      while (i > 0 && hops[i]!.at >= star.from) i--;
      const { w } = this.laid.rink;
      this.skaters.get(p.address)!.need = this.laid.ways.get(hops[i]!.z * w + hops[i]!.x)?.[star.z * w + star.x] ?? NO_WAY;
    }
  }
  private take(p: Person, t: number): void {
    const { star } = this;
    const s = this.skaters.get(p.address)!;
    const best = !this.together && p.track.hops.filter((h) => h.at >= star.from && h.at <= t).length <= s.need;
    s.stars++;
    s.since = t;
    if (best) s.best++;
    p.steps = s.stars;
    const ms = this.fixed ? 0 : bringsMs(star.n);
    if (ms) this.ends = Math.min(t + FULL_MS, this.ends + ms);
    this.taken.push({ n: star.n, a: p.address, at: t, best, ms, x: star.x, z: star.z });
    this.gain(p, this.together ? 1 : best ? BEST_POINTS : STAR_POINTS);
    this.put(t);
  }
  private put(t: number): void {
    const { x, z, n } = this.star;
    this.star = { ...this.nextStar({ x, z }), n: n + 1, from: t + NEXT_MS };
    this.say();
  }

  protected rank(p: Person): number[] {
    return [p.points, -this.skaters.get(p.address)!.since];
  }

  protected look(_address: string | null, t: number): object {
    return {
      rink: this.laid.rink,
      star: this.star,
      /** The last ones, and who has them. `ms`: what it put on the clock. */
      taken: this.taken.slice(-4).filter((k) => k.at > t - 2500),
      ends: this.ends,
      /** What a full clock has. */
      full: this.fixed ? this.ends : FULL_MS,
      skaters: [...this.skaters].map(([a, s]) => ({ a, stars: s.stars, best: s.best })),
    };
  }
  protected waitLook(): object {
    return { ...this.look(null, 0), star: null, ends: 0 };
  }
  protected ending(): object {
    return { trees: [...this.skaters].map(([a, s]) => ({ a, stars: s.stars, best: s.best })) };
  }
}

export const skid: GameMaker = { layout: () => NOWHERE_LAYOUT, create: (setup) => new Skid(setup) };
