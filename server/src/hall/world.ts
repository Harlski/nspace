/**
 * What games with a world of their own have in common. Their players are nowhere in the room of the run, which
 * is only where they are kept meanwhile: they hop over tiles that belong to the game, and it says where they are.
 *
 * What a player does counts at the moment they saw it. They say when that was, and the game judges everything
 * `LAG_MS` later, when it has heard of it from everybody. So nobody is hit by something they had left.
 */
import type { GameOver, GameSetup, HallGame, HallView } from "./game.js";
import type { Tile } from "./rooms.js";
import { seeded, type Rng } from "./random.js";
import { atPace, ruleOf, type RuleKey } from "./shared/rules.js";
import { HOP_MS, LAG_MS, Track, WAYS, isDir, keyOf, packHops, type Dir } from "./shared/hops.js";

export type Person = {
  readonly address: string;
  /** From 0, in the order they came. */
  readonly i: number;
  track: Track;
  /** So many of the hops have been judged. */
  landed: number;
  /** The last thing they did that the game has heard of. */
  heard: number;
  points: number;
  gained: number;
  /** How far they got, as the game counts it. */
  steps: number;
  /** When it was over for them, or null while they are in it. */
  out: number | null;
  /** With others nobody is out for good: they are back at this time. */
  down: number;
  left: boolean;
};

const person = (address: string, i: number, track: Track): Person => ({ address, i, track, landed: 1, heard: 0, points: 0, gained: 0, steps: 0, out: null, down: 0, left: false });

/** What a view of every such game has. `h`: hops of the last moments (`packHops`). Before it begins also `waits`, the floor to walk on. */
export type WorldLook = {
  /** Null before it starts. */
  t: number | null;
  heard: number;
  /** `down`: until when they are out of it, 0 when they are not. */
  who: Array<{ a: string; h: number[]; out: number | null; down: number }>;
};

/** Everything is judged in steps of this length. */
const JUDGE_MS = 25;
/** News about hops can wait this long, to go out together. */
const NEWS_MS = 90;
/** Hops of the last moments go out again and again, so that none is missed. */
const HOPS_BACK_MS = 1200;
/** A hop that comes while they are still in the air waits for the ground, but not for long. */
const AHEAD_MS = 200;
/** Nobody plays this long. It is the end for a run that has been left alone. */
const LONGEST_MS = 20 * 60_000;
/** While they wait on its floor, the clock of a game is so far from its beginning that nothing of it goes on. */
const WAITS_MS = 1e8;

export abstract class World implements HallGame {
  version = 1;
  over: GameOver | null = null;
  protected readonly people = new Map<string, Person>();
  protected readonly rng: Rng;
  protected readonly together: boolean;
  /** Up to here everything is decided. */
  protected judged = 0;
  /** So long the game waits for what they did, before it decides. */
  protected readonly lag: number = LAG_MS;
  private began: number | null = null;
  private news = false;
  private toldAt = 0;
  /** Where people walk about while they wait for others (`waiting.ts`). Null in a game that is played. */
  private waitFloor: Map<string, Tile> | null = null;

  constructor(protected readonly setup: GameSetup) {
    this.rng = seeded(setup.seed);
    this.together = setup.together;
  }

  /** As whoever invited wants it, or as usual. */
  protected rule(game: string, key: RuleKey): number {
    return ruleOf(game, this.setup.rules ?? {}, key);
  }
  /** `ms` at the pace they chose. */
  protected paced(game: string, ms: number): number {
    return atPace(ms, game, this.setup.rules ?? {});
  }

  /** Once the game knows its first floor. */
  protected enter(start: (i: number, of: number) => Tile): void {
    this.setup.players.forEach((address, i) => this.people.set(address, person(address, i, new Track(start(i, this.setup.players.length)))));
  }

  /* ---------------- what each game says ---------------- */

  /** Where a hop from here leads, or null when there is no such hop. `ms` when it is not as long as usual. */
  protected abstract hopTo(p: Person, from: Tile, dir: Dir, at: number): (Tile & { ms?: number }) | null;
  /** They are on the ground of a tile. */
  protected landed(_p: Person, _on: Tile, _at: number): void {}
  /** Everything else that is decided at this moment. Comes after the landings of this moment. */
  protected judge(_at: number): void {}
  /** Get ready what comes next. `t`: now, ahead of what is judged. */
  protected prepare(_t: number): void {}
  /** Something else than a hop. */
  protected does(_p: Person, _msg: Record<string, unknown>, _at: number): void {}
  /** `address` null: for a recording. */
  protected abstract look(address: string | null, t: number): object;
  /** What the picture at the end is made of. */
  protected abstract ending(): object;
  /** The higher the better, the first one that differs decides. */
  protected rank(p: Person): number[] {
    return [p.points];
  }
  /** How far they got: so many waves, rooms or whatever it is are behind them. The end says it. */
  protected farOf(p: Person): number {
    return p.steps;
  }
  /** What decides between two results with the same points on the board of the day, the fewer the better. */
  protected movesOf(_p: Person): number | undefined {
    return undefined;
  }
  protected hopMs(_p: Person): number {
    return HOP_MS;
  }
  /** Tiles to walk about on before it begins. */
  protected abstract waitsOn(): Tile[];
  /** Where a hop leads while they wait. */
  protected waitHop(_p: Person, from: Tile, dir: Dir): (Tile & { ms?: number }) | null {
    const to = next(from, dir);
    return this.waitFloor!.has(keyOf(to.x, to.z)) ? to : null;
  }
  /** The floor as it is then: nothing that would give something away, and nothing that can hurt. */
  protected waitLook(): object {
    return this.look(null, 0);
  }

  /* ---------------- before it begins ---------------- */

  /** It is not played. People come and go, and walk about on its floor. */
  waits(now: number): void {
    this.waitFloor = new Map(this.waitsOn().map((t) => [keyOf(t.x, t.z), t]));
    this.began = now + WAITS_MS;
  }
  /** Those who are there now. */
  settle(who: readonly string[], now: number): void {
    for (const a of [...this.people.keys()]) {
      if (who.includes(a)) continue;
      this.people.delete(a);
      this.say();
    }
    for (const a of who) {
      if (this.people.has(a)) continue;
      const i = Array.from({ length: who.length + 1 }, (_, k) => k).find((k) => ![...this.people.values()].some((p) => p.i === k))!;
      const p = person(a, i, new Track(this.freeTile(), Math.round(now - this.began!) - 1000));
      // Nobody is down, also on a clock that has not begun.
      p.down = -2 * WAITS_MS;
      this.people.set(a, p);
      this.say();
    }
  }
  /** In the middle, and with room for what the ones next to it say. */
  private freeTile(): Tile {
    const tiles = [...this.waitFloor!.values()];
    const mid = { x: tiles.reduce((n, t) => n + t.x, 0) / tiles.length, z: tiles.reduce((n, t) => n + t.z, 0) / tiles.length };
    const taken = [...this.people.values()].map((p) => p.track.last);
    const worth = (t: Tile): number => Math.min(3, ...taken.map((o) => Math.abs(o.x - t.x) + Math.abs(o.z - t.z))) * 100 - Math.hypot(t.x - mid.x, t.z - mid.z);
    return tiles.reduce((a, b) => (worth(b) > worth(a) ? b : a));
  }

  /* ---------------- from the hall ---------------- */

  go(now: number): void {
    this.began = now;
    this.prepare(0);
    this.say();
  }

  tick(now: number): void {
    if (this.began === null || this.over) return;
    const t = now - this.began;
    if (this.waitFloor) {
      for (const p of this.people.values()) p.track.forget(t - 2 * HOPS_BACK_MS);
      if (this.news && now - this.toldAt >= NEWS_MS) this.tell(now);
      return;
    }
    this.prepare(t);
    while (!this.over && this.judged + JUDGE_MS <= t - this.lag) {
      this.judged += JUDGE_MS;
      for (const p of this.people.values()) this.land(p);
      if (!this.over) this.judge(this.judged);
    }
    if (!this.over && t > LONGEST_MS) this.end();
    if (this.news && now - this.toldAt >= NEWS_MS) this.tell(now);
  }

  private land(p: Person): void {
    const { hops } = p.track;
    while (p.out === null && !this.isDown(p) && p.landed < hops.length) {
      const hop = hops[p.landed]!;
      if (hop.at + hop.ms > this.judged) return;
      p.landed++;
      this.landed(p, hop, hop.at + hop.ms);
      if (this.over) return;
    }
  }

  act(address: string, msg: Record<string, unknown>, now: number): void {
    const p = this.people.get(address);
    if (!p || p.out !== null || p.left || this.over || this.began === null) return;
    if (typeof msg.n === "number" && msg.n > p.heard) p.heard = Math.floor(msg.n);
    this.news = true;
    const t = now - this.began;
    const said = typeof msg.at === "number" && Number.isFinite(msg.at) ? Math.round(msg.at) : t;
    // Not before what has been decided, and not in the future.
    const at = Math.max(this.waitFloor ? t - LAG_MS : this.judged + 1, Math.min(said, t));
    if (msg.a === "hop") {
      if (isDir(msg.d)) this.hop(p, msg.d, at, t);
    } else if (!this.waitFloor) this.does(p, msg, at);
  }

  private hop(p: Person, dir: Dir, at: number, t: number): void {
    const from = p.track.last;
    const starts = Math.max(at, p.track.landsAt);
    if (starts > t + AHEAD_MS || starts < p.down) return;
    const to = this.waitFloor ? this.waitHop(p, from, dir) : this.hopTo(p, from, dir, starts);
    if (to) p.track.add(to, starts, to.ms ?? (this.waitFloor ? HOP_MS : this.hopMs(p)));
  }

  walked(): void {}

  leave(address: string): void {
    const p = this.people.get(address);
    if (!p || p.left) return;
    p.left = true;
    p.out ??= this.judged;
    this.say();
    if (this.over) return;
    // With others it takes two, whatever happened before.
    if (!this.active().length || (this.together && this.active().length < 2)) this.end();
  }

  holds(): boolean {
    return true;
  }

  spot(): Tile {
    return { x: 0, z: 0 };
  }

  view(address: string | null, now: number): HallView {
    const t = this.began === null ? null : Math.round(now - this.began);
    const since = (t ?? 0) - HOPS_BACK_MS;
    const base: WorldLook = {
      t,
      heard: (address && this.people.get(address)?.heard) || 0,
      who: [...this.people.values()].flatMap((p) => (this.waitFloor || this.shows(p, address) ? [{ a: p.address, h: packHops(this.trackFor(p, address), since), out: p.out, down: p.down }] : [])),
    };
    if (this.waitFloor) return { ...base, ...this.waitLook(), waits: [...this.waitFloor.values()].flatMap(({ x, z }) => [x, z]) } as unknown as HallView;
    return { ...base, ...this.look(address, t ?? 0), ...(this.over && !this.over.dropped ? { end: this.ending() } : {}) } as unknown as HallView;
  }

  /** Whether somebody (or a recording) is told where this player is. */
  protected shows(_p: Person, _to: string | null): boolean {
    return true;
  }

  /** Where somebody (or a recording) sees this player. */
  protected trackFor(p: Person, _to: string | null): Track {
    return p.track;
  }

  standing(): Array<{ address: string; out: boolean; points: number; gained: number }> {
    return [...this.people.values()].map(({ address, out, points, gained }) => ({ address, out: out !== null, points, gained }));
  }

  /* ---------------- for the games ---------------- */

  /** There is something new, and it does not wait. */
  protected say(): void {
    this.version++;
    this.news = false;
  }
  /** There is something new, which can go out with the next news. */
  protected mention(): void {
    this.news = true;
  }
  private tell(now: number): void {
    this.toldAt = now;
    this.say();
  }

  protected active(): Person[] {
    return [...this.people.values()].filter((p) => p.out === null);
  }
  /** Out of it for a moment, as things are judged. */
  protected isDown(p: Person): boolean {
    return p.down > this.judged;
  }

  protected gain(p: Person, points: number): void {
    p.points += points;
    p.gained = points;
    this.mention();
  }

  /** Alone it is over with this, except where one is still learning. With others they are back after a while, from a tile the game gives them. */
  protected beat(p: Person, at: number, back?: { at: number; on: Tile; ms?: number; learns?: boolean }): void {
    if (p.out !== null) return;
    this.say();
    if (back && (this.together || back.learns)) {
      p.down = Math.round(back.at);
      p.track.add(back.on, p.down - (back.ms ?? 0), back.ms ?? 0);
      p.landed = p.track.hops.length;
      return;
    }
    p.out = at;
    if (!this.active().length) this.end();
  }

  protected end(): void {
    if (this.over) return;
    // Too few are left: then it was no game.
    if (this.together && [...this.people.values()].filter((p) => !p.left).length < 2) this.over = { dropped: true, results: [], trail: [] };
    else {
      const all = [...this.people.values()].map((p) => ({ p, rank: [p.left ? 0 : 1, ...this.rank(p)] })).sort((a, b) => compare(b.rank, a.rank));
      let place = 0;
      this.over = {
        dropped: false,
        trail: [],
        results: all.map(({ p, rank }, i) => {
          if (i === 0 || compare(rank, all[i - 1]!.rank) !== 0) place = i + 1;
          const moves = this.movesOf(p);
          return { address: p.address, place, points: p.points, ...(moves === undefined ? {} : { moves }), left: p.left, steps: this.farOf(p), tile: null };
        }),
      };
    }
    this.say();
  }
}

function compare(a: readonly number[], b: readonly number[]): number {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i]! - (b[i] ?? 0);
  return 0;
}

export const inside = (x: number, z: number, side: number): boolean => x >= 0 && z >= 0 && x < side && z < side;
export const next = (from: Tile, dir: Dir): Tile => ({ x: from.x + WAYS[dir]!.x, z: from.z + WAYS[dir]!.z });
