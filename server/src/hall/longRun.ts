/**
 * The Long Run: a road through the sky that lets go behind and builds itself ahead. It goes from island to
 * island: on one there is time to breathe, and after it the road is a step faster and asks for more. Where it
 * forks, the short way is the hard one, and the lights on it hold the end of the road back for a moment. Alone,
 * a fall is the end. With others one is back a moment later, and whoever got furthest wins.
 */
import { NOWHERE_LAYOUT } from "./crossfire.js";
import type { GameMaker, GameSetup } from "./game.js";
import type { Tile } from "./rooms.js";
import { LAG_MS, keyOf, type Dir, WAYS } from "./shared/hops.js";
import { BLINKS, CRACKED, ISLAND, PLAIN, REGROWS_MS, SHAKES_MS, carried, holdsMs, leads, packRoad, type RoadTile } from "./shared/road.js";
import { World, type Person } from "./world.js";

/** `o`: how far along the road it is. On the short way of a fork it grows faster. */
type Piece = RoadTile & { o: number };
type Light = Tile & { id: number; by: number };

/** Tiles that a light puts between them and the end of the road. */
const LIGHT_TILES = 4;
/** The road stays between these. */
const WIDE = 4;
/** So much of it is there ahead of the first one. */
const AHEAD = 20;
/** Alone, the end of the road never falls further behind than this. */
const LEASH = 16;
/** It is decided this long before a tile falls. Then all of the shaking is seen, however slow the line is. */
export const TELL_MS = SHAKES_MS + LAG_MS + 420;
/** Whatever falls later than this can still be called off: everybody hears of it in time. */
const CALLS_OFF_MS = LAG_MS + 170;
/** Nobody has to hurry before they are on their way. A step to the side to try it out is not that. */
const PATIENCE_MS = 9000;
const ON_THE_WAY = 3;
const LATER_MS = 900;
/** Tiles in a second at which the road lets go, from island to island. */
export const PACES = [2.6, 3.2, 3.9, 4.7, 5.6] as const;
/** How long the road between two islands is. */
export const LENGTHS = [54, 72, 90, 105, 125] as const;
const step = (list: readonly number[], i: number): number => list[Math.min(list.length - 1, i)]!;
/** Nothing lets go while somebody has just come onto an island. */
const REST_MS = 2600;
/** At the start and after an island the road lets go slowly at first, so that there is time to look ahead. */
const EASY = 0.5;
const EASY_MS = 5000;
const BACK_MS = 2000;
/** Whoever is back has this much time before the end of the road is there. */
const LOOK_MS = 3500;
/** With others, the end of the road is never further away from the last one of them than this. */
const LEASH_MS = BACK_MS + LOOK_MS + 1500;
/** Alone: the fall is seen, and why, before it is over. */
const FALL_MS = 1000;
const LONG_AFTER = 1e9;

class LongRun extends World {
  /** With others it takes so long. */
  private readonly lasts = 1000 * this.rule("long-run", "time");
  private readonly tiles = new Map<string, Piece>();
  /** Every tile there ever was, for the picture at the end. */
  private readonly all: Piece[] = [];
  private readonly lights: Light[] = [];
  /** Where the road goes on. */
  private at: Tile = { x: 0, z: 0 };
  private built = 0;
  /** How far it has let go. */
  private gone = -4;
  private hurriesFrom: number | null = null;
  /** Where the islands are, along the road. The first stretch begins at 0. */
  private readonly islands: number[] = [0];
  /** On how many of them somebody has been, and until when it rests for that. */
  private reached = 0;
  private restsUntil = 0;
  /** Since then it gets faster, up to its pace. */
  private easyFrom = 0;
  /** The last time it stood still: since when, and because of which light (-1: an island). */
  private held: { from: number; light: number } | null = null;
  private endsAt: number | null = null;
  private lastPiece = "";
  /** `kind`: the tile that did not hold any more. */
  private readonly fell: Array<Tile & { a: string; at: number; kind: number }> = [];
  /** Under which sky it begins. It comes from the road, so the road of the day has the same one for everybody. */
  private readonly sky: number;

  constructor(setup: GameSetup) {
    super(setup);
    const of = setup.players.length;
    for (let z = 1; z >= -1; z--) for (let x = -2; x <= 2; x++) this.lay({ x, z }, PLAIN, z === 1 ? -3 : z === 0 ? -2 : -1);
    this.at = { x: 0, z: -1 };
    this.enter((i) => (of === 1 ? { x: 0, z: 0 } : { x: (i % 5) - 2, z: i < 5 ? 0 : 1 }));
    while (this.built < AHEAD) this.build();
    this.sky = Math.abs(this.all.slice(15).reduce((sum, k, i) => sum + (k.x * 7 + k.z * 3) * (i + 1), 0)) % 1000;
  }

  /* ---------------- the road ---------------- */

  private lay(at: Tile, kind = PLAIN, o = ++this.built, turn = 0): void {
    const key = keyOf(at.x, at.z);
    if (this.tiles.has(key)) return;
    const tile: Piece = { x: at.x, z: at.z, kind, falls: 0, turn, o };
    this.tiles.set(key, tile);
    this.all.push(tile);
  }

  private step(dir: Dir, kind = PLAIN, turn = 0): void {
    this.at = { x: this.at.x + WAYS[dir]!.x, z: this.at.z + WAYS[dir]!.z };
    this.lay(this.at, kind, undefined, turn);
  }
  private straight(n: number, kind = PLAIN): void {
    for (let i = 0; i < n; i++) this.step(0, kind);
  }
  private light(at: Tile): void {
    this.lights.push({ id: this.lights.length, x: at.x, z: at.z, by: -1 });
  }

  /** To the side where there is room. */
  private side(): Dir {
    const { x } = this.at;
    return x >= WIDE - 1 ? 3 : x <= 1 - WIDE ? 1 : this.rng.int(2) ? 1 : 3;
  }
  private room(dir: Dir): number {
    return dir === 1 ? WIDE - this.at.x : this.at.x + WIDE;
  }

  /** `from`: after how many islands it comes for the first time. */
  private readonly pieces: Record<string, { from: number; often: number; make: () => void }> = {
    bend: {
      from: 0, often: 4,
      make: () => {
        const dir = this.side();
        const n = Math.min(this.room(dir), 1 + this.rng.int(this.islands.length < 2 ? 3 : 4));
        for (let i = 0; i < n; i++) this.step(dir);
        this.straight(2 + this.rng.int(2));
      },
    },
    gap: {
      from: 0, often: 2,
      make: () => {
        for (let i = this.islands.length > 2 ? 1 + this.rng.int(3) : 1; i > 0; i--) {
          this.at = { x: this.at.x, z: this.at.z - 1 };
          this.straight(1);
        }
        this.straight(1);
      },
    },
    stairs: {
      from: 1, often: 3,
      make: () => {
        const dir = this.side();
        for (let i = Math.min(this.room(dir), 2 + this.rng.int(2)); i > 0; i--) {
          this.step(dir);
          this.step(0);
        }
        this.straight(1);
      },
    },
    cracked: { from: 1, often: 2, make: () => { this.straight(3 + this.rng.int(3), CRACKED); this.straight(1); } },
    blinks: {
      from: 2, often: 2,
      make: () => {
        const n = 2 + this.rng.int(this.islands.length > 3 ? 3 : 2);
        const turn = this.rng.int(2400);
        // A wave that runs ahead of them.
        for (let i = 0; i < n; i++) this.step(0, BLINKS, turn - i * 190);
        this.straight(2);
      },
    },
    fork: { from: 1, often: 3, make: () => this.fork() },
  };

  /** Straight on over what is hard, or around it on what holds. */
  private fork(): void {
    this.straight(1);
    const dir = this.at.x > 0 ? 3 : 1;
    const wide = 3;
    const long = 4 + this.rng.int(2);
    const start = { ...this.at };
    const from = this.built;
    const total = long + wide * 2 + 1;
    // Around it.
    let at = { ...start };
    let n = 0;
    const around = (d: Dir): void => {
      at = { x: at.x + WAYS[d]!.x, z: at.z + WAYS[d]!.z };
      this.lay(at, PLAIN, from + ++n);
    };
    for (let i = 0; i < wide; i++) around(dir);
    for (let i = 0; i < long; i++) around(0);
    for (let i = 0; i < wide; i++) around(dir === 1 ? 3 : 1);
    // Straight on.
    const hard = this.islands.length > 2 && this.rng.int(2) ? BLINKS : CRACKED;
    const turn = this.rng.int(2400);
    // The light is near its end, and never over the gap.
    const lit = hard === CRACKED && (long - 2) % 3 === 2 ? long - 1 : long - 2;
    for (let i = 1; i < long; i++) {
      const spot = { x: start.x, z: start.z - i };
      if (hard === CRACKED && i % 3 === 2) continue;
      this.lay(spot, hard, from + (i * total) / long, turn - i * 190);
      if (i === lit || (hard === BLINKS && i === 1)) this.light(spot);
    }
    this.at = { x: start.x, z: start.z - long };
    this.built = from + total - 1;
    this.straight(2);
  }

  /** Room to breathe, with something to fetch. */
  private island(): void {
    this.straight(1);
    const { x, z } = this.at;
    const mid = Math.max(1 - WIDE, Math.min(WIDE - 1, x));
    for (let k = 1; k <= 5; k++) {
      const o = this.built + 1;
      for (let i = -1; i <= 1; i++) this.lay({ x: mid + i, z: z - k }, ISLAND, o);
      this.built = o;
    }
    this.islands.push(this.built - 4);
    this.at = { x: mid, z: z - 5 };
    this.straight(2);
    this.lastPiece = "";
  }

  private build(): void {
    const stretch = this.islands.length - 1;
    const since = this.built - this.islands[stretch]!;
    if (since >= step(LENGTHS, stretch)) return this.island();
    const known = Object.entries(this.pieces).filter(([name, p]) => p.from <= stretch && (name !== this.lastPiece || name === "bend"));
    // What is new comes soon after the island, and all of it.
    const fresh = known.filter(([name, p]) => p.from === stretch && stretch > 0 && !this.shown.has(name));
    if (since < 6) return this.pieces.bend!.make();
    let n = this.rng.int(known.reduce((sum, [, p]) => sum + p.often, 0));
    const [name, piece] = fresh[0] ?? known.find(([, p]) => (n -= p.often) < 0)!;
    this.shown.add(name);
    this.lastPiece = name;
    piece.make();
  }
  private readonly shown = new Set<string>();

  /* ---------------- the run ---------------- */

  protected hopTo(_p: Person, from: Tile, dir: Dir, at: number): (Tile & { ms: number }) | null {
    return leads((x, z) => this.tiles.get(keyOf(x, z)), from, WAYS[dir]!, at);
  }

  /** The wide place that the road begins at. */
  protected waitsOn(): Tile[] {
    return this.all.filter((k) => k.o < 0).map(({ x, z }) => ({ x, z }));
  }

  private first(): number {
    return Math.max(0, ...this.active().map((p) => this.tiles.get(keyOf(p.track.last.x, p.track.last.z))?.o ?? 0));
  }

  /** The one closest to the end. Whoever is down is already where they will be put back. */
  private last(): number {
    return Math.min(...this.active().map((p) => this.tiles.get(keyOf(p.track.last.x, p.track.last.z))?.o ?? Infinity));
  }

  protected prepare(t: number): void {
    const first = this.first();
    while (this.built - first < AHEAD) {
      this.build();
      this.mention();
    }
    if (this.hurriesFrom === null) {
      if (t < PATIENCE_MS && ![...this.people.values()].some((p) => p.steps >= ON_THE_WAY)) return;
      this.hurriesFrom = this.easyFrom = Math.min(t, PATIENCE_MS) + LATER_MS;
    }
  }

  private get pace(): number {
    return (step(PACES, this.reached) * this.rule("long-run", "pace")) / 100;
  }

  protected judge(t: number): void {
    if (this.hurriesFrom !== null && t > this.hurriesFrom && t > this.restsUntil) {
      const pace = this.pace * Math.min(1, EASY + ((1 - EASY) * (t - this.easyFrom)) / EASY_MS);
      const last = this.together ? this.last() - (pace * LEASH_MS) / 1000 : this.first() - LEASH;
      const leash = Number.isFinite(last) ? last : -Infinity;
      this.gone = Math.max(this.gone + pace * 0.025, leash);
      for (const tile of this.tiles.values()) {
        if (tile.falls || tile.o > this.gone + (pace * TELL_MS) / 1000) continue;
        tile.falls = Math.round(t + Math.max(TELL_MS - 100, ((tile.o - this.gone) / pace) * 1000));
        this.mention();
      }
    }
    for (const [key, tile] of this.tiles) {
      if (!tile.falls || tile.falls > t - REGROWS_MS) continue;
      if (this.together && tile.kind === CRACKED && tile.o > this.gone + (this.pace * (TELL_MS + LATER_MS)) / 1000) {
        tile.falls = 0;
        this.mention();
      } else if (tile.falls < t - 2500) this.tiles.delete(key);
    }
    for (const p of this.active()) {
      if (this.isDown(p) || carried((x, z) => this.tiles.get(keyOf(x, z)), p.track, t)) continue;
      const { x, z } = p.track.tile(t);
      this.fell.push({ a: p.address, x, z, at: t, kind: this.tiles.get(keyOf(x, z))?.kind ?? PLAIN });
      if (this.together) {
        const back = this.backOn(p);
        // They are not paid for road that they have not run.
        p.steps = Math.max(p.steps, Math.floor(back.o));
        this.beat(p, t, { at: t + BACK_MS, on: back, ms: 450 });
        continue;
      }
      p.down = LONG_AFTER;
      this.endsAt = t + FALL_MS;
      this.say();
    }
    if (this.together && t >= this.lasts) this.end();
    else if (this.endsAt !== null && t >= this.endsAt) for (const p of this.active()) this.beat(p, this.endsAt);
  }

  /** The end of the road stands still, and what already shook there calms down. */
  private rest(at: number, ms: number, light: number): void {
    this.restsUntil = Math.max(this.restsUntil, at + ms);
    this.held = { from: Math.round(at), light };
    const saved = [...this.tiles.values()].filter((k) => k.kind !== CRACKED && k.falls > at + CALLS_OFF_MS);
    for (const k of saved) k.falls = 0;
    // It goes on from the first of them, one after the other as before.
    if (saved.length) this.gone = Math.min(this.gone, Math.min(...saved.map((k) => k.o)) - (this.pace * TELL_MS) / 1000);
    this.say();
  }

  /** Not further than they had been, unless the road there is gone, or is about to go. */
  private backOn(p: Person): Piece {
    const from = this.gone + (this.pace * (BACK_MS + LOOK_MS)) / 1000;
    const good = (): Piece[] => [...this.tiles.values()].filter((k) => !k.falls && (k.kind === PLAIN || k.kind === ISLAND) && k.o >= from);
    while (!good().length) this.build();
    const all = good().sort((a, b) => a.o - b.o);
    return all.filter((k) => k.o <= p.steps).at(-1) ?? all[0]!;
  }

  protected landed(p: Person, on: Tile, at: number): void {
    const tile = this.tiles.get(keyOf(on.x, on.z));
    if (!tile) return;
    if (tile.kind === CRACKED && !tile.falls) {
      tile.falls = Math.round(at + holdsMs(this.together));
      this.say();
    }
    const far = Math.max(p.steps, Math.floor(tile.o));
    if (tile.kind === ISLAND) {
      const n = this.islands.filter((o) => o <= tile.o).length - 1;
      if (n > this.reached) {
        this.reached = n;
        this.rest(at, REST_MS, -1);
        this.easyFrom = this.restsUntil;
      }
    }
    if (far > p.steps) {
      p.points += far - p.steps;
      p.steps = far;
      this.mention();
    }
    const light = this.lights.find((l) => l.by < 0 && l.x === on.x && l.z === on.z);
    if (!light) return;
    light.by = p.i;
    // Far ahead of the end nobody needs it, and it would only take the danger from those behind.
    if (this.together && tile.o - this.gone > LEASH) return this.mention();
    this.rest(at, Math.max(0, this.restsUntil - at) + (LIGHT_TILES / this.pace) * 1000, light.id);
  }

  /** Tiles are the points already. */
  protected farOf(p: Person): number {
    return this.islands.filter((o) => o > 0 && o <= p.steps).length;
  }

  protected look(): object {
    return {
      road: packRoad(this.tiles.values()),
      lights: this.lights.filter((l) => this.tiles.has(keyOf(l.x, l.z))).flatMap((l) => [l.id, l.x, l.z, l.by]),
      gone: Math.round(this.gone * 10) / 10,
      reached: this.reached,
      /** Where the islands are along the road. The last number is one that nobody has built yet. */
      marks: [...this.islands, this.islands.at(-1)! + step(LENGTHS, this.islands.length - 1) + 3],
      held: this.held && { ...this.held, until: Math.round(this.restsUntil) },
      sky: this.sky,
      /** Islands there have been so far. The first ones may have let go already. */
      isles: this.islands.length - 1,
      far: Object.fromEntries([...this.people.values()].map((p) => [p.address, p.steps])),
      fell: this.fell.slice(-6),
      /** Where they once got to. */
      best: this.setup.best ?? 0,
      ends: this.together ? this.lasts : 0,
    };
  }

  protected ending(): object {
    const people = [...this.people.values()];
    const most = Math.max(...people.map((p) => p.steps)) + 5;
    const at = (o: number): Tile => this.all.find((k) => Math.floor(k.o) === o) ?? this.all[0]!;
    return {
      road: this.all.filter((k) => k.o <= most).flatMap((k) => [k.x, k.z, k.kind, Math.round(k.o)]),
      islands: this.islands.filter((o) => o > 0 && o <= most),
      flags: people.map((p) => ({ a: p.address, x: at(p.steps).x, z: at(p.steps).z, far: p.steps })),
      lights: this.lights.filter((l) => l.by >= 0).flatMap((l) => [l.x, l.z, l.by]),
    };
  }
}

export const longRun: GameMaker = { layout: () => NOWHERE_LAYOUT, create: (setup) => new LongRun(setup) };
