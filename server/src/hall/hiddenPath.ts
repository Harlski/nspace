/**
 * Hidden Path: a lake in the mist. Stones light up one after the other and go dark, and one walks them from memory.
 * It is the same way every time, with two more stones at its end, so it is learned like a melody. Every stone
 * answers at once, however quickly somebody goes. Three splashes and it is over.
 * With others it is a race over the same stones, each at their own pace, and nobody is out. Nobody can copy: a
 * player is never told that somebody else is further than they are themselves. They see the others come along onto
 * each stone that they have found.
 */
import { NOWHERE_LAYOUT } from "./crossfire.js";
import type { GameMaker, GameSetup } from "./game.js";
import type { Tile } from "./rooms.js";
import { Track, type Dir } from "./shared/hops.js";
import { BACK_MS, CROSSED_MS, FIRST_STONES, LAKE_WIDE, LAST_STONES, MORE_STONES, SPLASHES, STEP_MS, TOGETHER_MORE, WET_MS, restBefore, showMs, walked } from "./shared/lake.js";
import { World, next, type Person } from "./world.js";

export const STONE_POINTS = 10;
/** With others: on top of the stones, for whoever is across first, second and third. */
export const ACROSS_POINTS = [30, 20, 10] as const;
/** When the first one is across, the others still have so long, and more on a long way. */
const REST_MS = 10_000;
const REST_STONE_MS = 1200;
/** Nobody waits longer than this for somebody who does nothing. */
const LONGEST_MS = 15_000;
const LONGEST_STONE_MS = 2000;
/** The others come along onto a stone a little slower than somebody goes. */
const ALONG_MS = 170;
/** The last splash is seen, and which stone was right, before it is over. */
const LAST_MS = 1100;

/** Three steps with a shape of their own. A shape that comes again, or comes mirrored, is easy to keep. */
const SHAPES: ReadonlyArray<readonly Dir[]> = [[0, 1, 0], [0, 0, 1], [1, 0, 0], [0, 1, 1], [1, 1, 0], [0, 0, 0], [1, 0, 1]];
const mirrored = (shape: readonly Dir[]): Dir[] => shape.map((d) => (d === 1 ? 3 : d === 3 ? 1 : d));

type Splash = { a: string; x: number; z: number; at: number; /** The stone that would have been right. */ i: number };
/** Where one player sees another one. `i`: the stone, -1 on the bank. `wet`: in the water next to it. */
type Seen = { track: Track; i: number; wet: boolean };

class HiddenPath extends World {
  /** With others: so often they go, and so quickly it is shown. */
  private readonly most = this.rule("hidden-path", "crossings");
  private readonly pace = this.rule("hidden-path", "pace");
  private readonly path: Tile[] = [];
  private coming: Dir[] = [];
  private shape: Dir[] | null = null;
  /** Stones that were in it the last time. */
  private known = 0;
  private stones = FIRST_STONES;
  private showsAt = 0;
  private walksAt = 0;
  private readonly lost = new Map<string, number>();
  private readonly splashes: Splash[] = [];
  /** The last stone that has answered, -1 on the bank, and from when on hops count for the next one. */
  private readonly on = new Map<string, { i: number; from: number }>();
  /** How often they got across, and when that was the last time. */
  private times = 0;
  private crossedAt = 0;
  /** It is decided, and over at this time. */
  private endsAt: number | null = null;
  /** With others: who is across this time, the first one first, and when the others have to be. */
  private readonly across: string[] = [];
  private closes = Infinity;
  /** With others: what the last crossing was for each of them. `place`: from 0 on, -1 for whoever did not get across. */
  private readonly got = new Map<string, { stones: number; place: number; extra: number }>();
  /** By who looks, and whom they see. */
  private readonly seen = new Map<string, Map<string, Seen>>();

  constructor(setup: GameSetup) {
    super(setup);
    this.enter((i, of) => ({ x: of === 1 ? LAKE_WIDE >> 1 : i % LAKE_WIDE, z: 1 }));
    this.grow(FIRST_STONES);
    for (const a of setup.players) {
      this.lost.set(a, 0);
      this.on.set(a, { i: -1, from: 0 });
    }
  }

  /* ---------------- the path ---------------- */

  private grow(to: number): void {
    const { path } = this;
    if (!path.length) path.push({ x: 1 + this.rng.int(LAKE_WIDE - 2), z: 0 });
    while (path.length < to) {
      if (!this.coming.length) this.coming = [...this.nextShape()];
      const dir = this.coming.shift()!;
      // Up is always free.
      path.push(next(path[path.length - 1]!, this.free([dir]) ? dir : 0));
    }
  }

  private nextShape(): readonly Dir[] {
    const { rng } = this;
    const options = [...(this.shape && rng.next() < 0.55 ? [mirrored(this.shape), this.shape] : []), ...rng.shuffle(SHAPES.flatMap((s) => [s, mirrored(s)]))];
    this.shape = [...(options.find((s) => this.free(s)) ?? [0, 0, 0])];
    return this.shape;
  }

  /** Never next to a stone of it but the last one, so no short cut looks right. */
  private free(steps: readonly Dir[]): boolean {
    const path = [...this.path];
    return steps.every((d) => {
      const n = next(path[path.length - 1]!, d);
      const ok = n.x >= 0 && n.x < LAKE_WIDE && !path.slice(0, -1).some((s) => Math.abs(s.x - n.x) + Math.abs(s.z - n.z) <= 1);
      path.push(n);
      return ok;
    });
  }

  private show(at: number): void {
    this.showsAt = Math.round(at);
    this.walksAt = this.showsAt + Math.round(showMs(this.stones, this.known, this.pace));
    this.across.length = 0;
    this.closes = this.together ? this.walksAt + this.paced("hidden-path", LONGEST_MS + this.stones * LONGEST_STONE_MS) : Infinity;
    this.say();
  }

  protected prepare(t: number): void {
    if (!this.walksAt) this.show(300);
    if (this.together) this.comeAlong(t);
  }

  /** The bank, and the first stones in front of it. Which of them are right is not said. */
  protected waitsOn(): Tile[] {
    return Array.from({ length: LAKE_WIDE * 5 }, (_, i) => ({ x: i % LAKE_WIDE, z: 1 - Math.floor(i / LAKE_WIDE) }));
  }
  protected waitLook(): object {
    return { ...this.look(null), path: [], lost: {}, on: {} };
  }

  private bank(p: Person): Tile {
    return { x: this.people.size === 1 ? LAKE_WIDE >> 1 : p.i % LAKE_WIDE, z: 1 };
  }

  /** Put them somewhere, at a time that is already decided. */
  private bring(p: Person, to: Tile, lands: number): void {
    // They were to be somewhere else by then.
    while (p.track.hops.length > 1 && p.track.last.at > this.judged) p.track.hops.pop();
    p.track.add(to, Math.round(lands) - BACK_MS, BACK_MS);
    p.landed = p.track.hops.length;
  }

  /* ---------------- everybody at their own pace ---------------- */

  protected hopTo(p: Person, from: Tile, dir: Dir, at: number): (Tile & { ms: number }) | null {
    if (at < this.walksAt || this.endsAt !== null) return null;
    // What has not been judged yet counts as well: nobody gets away from a stone that sinks by being quick.
    const { on, wrong } = walked(this.path, this.on.get(p.address)!.i, p.track.hops.slice(p.landed));
    if (wrong || on === this.stones - 1) return null;
    const to = next(from, dir);
    if (to.x < 0 || to.x >= LAKE_WIDE || to.z > 1) return null;
    // Along the bank, and from there onto any stone in front of it.
    if (to.z === 1) return from.z === 1 ? { ...to, ms: 150 } : null;
    return { ...to, ms: STEP_MS };
  }

  protected landed(p: Person, on: Tile, at: number): void {
    if (on.z === 1) return;
    const was = this.on.get(p.address)!;
    const { on: i, wrong } = walked(this.path, was.i, [{ ...on, at, ms: 0 }]);
    if (wrong) return this.sinks(p, on, was.i + 1, at);
    was.i = i;
    if (i < this.stones - 1) return;
    if (this.together) this.gotAcross(p, at);
    else this.crossed(p, at);
  }

  private crossed(p: Person, at: number): void {
    p.steps = this.stones;
    this.gain(p, this.stones * STONE_POINTS);
    this.known = this.stones;
    this.times++;
    this.crossedAt = Math.round(at);
    if (this.stones >= LAST_STONES) return void (this.endsAt = at + CROSSED_MS);
    this.stones += MORE_STONES;
    this.grow(this.stones);
    const back = Math.round(at + CROSSED_MS + BACK_MS);
    this.on.set(p.address, { i: -1, from: back });
    this.bring(p, this.bank(p), back);
    this.show(back);
  }

  /** The right stone shows itself, then they are back on the last one with a lamp, or on the bank. */
  private sinks(p: Person, tile: Tile, i: number, at: number): void {
    this.wet(p, tile, i, at);
    const rest = restBefore(i);
    const back = Math.round(at + WET_MS + BACK_MS);
    this.on.set(p.address, { i: rest, from: back });
    if (!this.together && this.lost.get(p.address)! >= SPLASHES) this.endsAt = at + LAST_MS;
    else this.bring(p, this.path[rest] ?? this.bank(p), back);
  }

  private wet(p: Person, tile: Tile, i: number, at: number): void {
    this.splashes.push({ a: p.address, x: tile.x, z: tile.z, at: Math.round(at), i });
    this.lost.set(p.address, this.lost.get(p.address)! + 1);
    this.say();
  }

  protected judge(t: number): void {
    if (this.endsAt !== null) {
      if (t < this.endsAt) return;
      if (this.together) return this.end();
      for (const p of this.active()) this.beat(p, this.endsAt);
    } else if (t >= this.closes) this.allBack(t);
  }

  /* ---------------- with others: who is across first ---------------- */

  private gotAcross(p: Person, at: number): void {
    this.across.push(p.address);
    const rest = this.across.length < this.active().length ? this.paced("hidden-path", Math.max(REST_MS, this.stones * REST_STONE_MS)) : 0;
    this.closes = Math.round(Math.min(this.closes, at + rest));
    this.say();
  }

  leave(address: string): void {
    super.leave(address);
    // Nobody waits for them.
    if (!this.over && this.across.length && this.active().every((p) => this.across.includes(p.address))) this.closes = Math.min(this.closes, this.judged);
  }

  /** Points come now, and not on the way: until then nobody can tell who is ahead. Then everybody goes back, for a longer one. */
  private allBack(t: number): void {
    for (const p of this.active()) {
      const stones = this.on.get(p.address)!.i + 1;
      const place = this.across.indexOf(p.address);
      const extra = ACROSS_POINTS[place] ?? 0;
      if (stones) this.gain(p, stones * STONE_POINTS + extra);
      this.got.set(p.address, { stones, place, extra });
      if (place >= 0) p.steps++;
    }
    this.times++;
    this.crossedAt = Math.round(t);
    this.known = this.stones;
    this.closes = Infinity;
    if (this.times >= this.most) {
      this.endsAt = t + CROSSED_MS;
      return this.say();
    }
    this.stones += TOGETHER_MORE;
    this.grow(this.stones);
    const back = Math.round(t + CROSSED_MS + BACK_MS);
    for (const p of this.active()) {
      this.on.set(p.address, { i: -1, from: back });
      this.bring(p, this.bank(p), back);
    }
    this.show(back);
  }

  /** The stone somebody is on, with what they have done since it was last decided. */
  private reached(p: Person, t: number): number {
    const { on } = walked(this.path, this.on.get(p.address)!.i, p.track.hops.slice(p.landed).filter((h) => h.at + h.ms <= t));
    return Math.min(on, this.stones - 1);
  }

  /** What each of them sees of the others. */
  private comeAlong(t: number): void {
    const far = new Map([...this.people.values()].map((p) => [p.address, this.reached(p, t)]));
    for (const me of this.people.values()) {
      const all = this.seen.get(me.address) ?? this.seen.set(me.address, new Map()).get(me.address)!;
      for (const other of this.people.values()) {
        if (other === me) continue;
        const s = all.get(other.address) ?? all.set(other.address, { track: new Track(this.bank(other)), i: -1, wet: false }).get(other.address)!;
        this.see(s, other, far.get(me.address)!, far.get(other.address)!, t);
      }
    }
  }
  /** Somebody who is ahead stands on the stone that `mine` is, and comes along to the next one when that is found. */
  private see(s: Seen, other: Person, mine: number, theirs: number, t: number): void {
    const goes = (to: Tile, ms: number): void => {
      s.track.add(to, Math.round(Math.max(t, s.track.landsAt)), ms);
      this.mention();
    };
    const { i, from } = this.on.get(other.address)!;
    // On the way back they are where they will be. Otherwise what has yet to be judged counts as well.
    const on = from > t ? i : theirs;
    if (from <= t && s.i <= on && !s.wet) {
      while (s.i < Math.min(mine, theirs)) goes(this.path[++s.i]!, ALONG_MS);
      return;
    }
    // In the water, or on the way back. Where they went wrong says nothing to somebody who knows which stone was right.
    const splash = this.splashes.filter((k) => k.a === other.address).at(-1);
    if (!s.wet && splash && t < splash.at + WET_MS && s.i === splash.i - 1 && mine >= splash.i) {
      s.wet = true;
      goes(splash, ALONG_MS);
    } else if (t >= from - BACK_MS && (s.wet || s.i > on)) {
      s.wet = false;
      s.i = Math.min(s.i, on);
      goes(this.path[s.i] ?? this.bank(other), BACK_MS);
    }
  }
  /** Whoever watches the game sees all of it. */
  protected trackFor(p: Person, to: string | null): Track {
    return (to !== null && this.seen.get(to)?.get(p.address)?.track) || p.track;
  }

  protected farOf(): number {
    return this.times;
  }
  protected rank(p: Person): number[] {
    return this.together ? [p.points, -this.lost.get(p.address)!] : [p.points];
  }

  protected look(address: string | null): object {
    const all = !this.together || address === null;
    /** Nobody is told how far the others are: only what they see of them. */
    const own = <T>(of: ReadonlyMap<string, T>): Array<[string, T]> => [...of].filter(([a]) => all || a === address);
    const mine = address === null ? -1 : (this.on.get(address)?.i ?? -1);
    const got = address === null ? undefined : this.got.get(address);
    return {
      path: this.path.slice(0, this.stones).flatMap((s) => [s.x, s.z]),
      known: this.known,
      shows: this.showsAt,
      walks: this.walksAt,
      times: this.times,
      ...(this.together ? { of: this.most, closes: Number.isFinite(this.closes) ? this.closes : 0, rushes: this.across.length > 0, across: this.across, ...(got ? { got } : {}) } : {}),
      ...(this.pace === 100 ? {} : { pace: this.pace }),
      crossed: this.crossedAt,
      on: Object.fromEntries(own(this.on).map(([a, { i, from }]) => [a, [i, from]])),
      lost: Object.fromEntries(own(this.lost)),
      splashes: this.splashes.filter((k) => all || k.a === address || mine >= k.i).slice(-8),
    };
  }

  protected ending(): object {
    const far = this.together ? this.stones : Math.max(1, ...[...this.people.values()].map((p) => p.steps));
    return { path: this.path.slice(0, far).flatMap((s) => [s.x, s.z]) };
  }
}

export const hiddenPath: GameMaker = { layout: () => NOWHERE_LAYOUT, create: (setup) => new HiddenPath(setup) };
