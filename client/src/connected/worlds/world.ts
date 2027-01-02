/**
 * What all games with a world of their own share: the clock of the server, the own hops that are there before the
 * server has heard of them, the others a moment later, and the end, which each game draws in its own world.
 */
import { Vector3 } from "three";
import type { HallRun } from "../hallTypes.js";
import { A5, D6, type Ear } from "./ear.js";
import type { Box, Insets, Stage } from "./stage.js";
import type { Steer } from "./steer.js";
import type { Meters } from "../hallMeter.js";
import { Glory, type Honour } from "./glory.js";
import { Goal } from "./goal.js";
import { Bits, Figure, Moth, clamp, part } from "./things.js";
import { HOP_MS, Track, WAYS, isDir, keyOf, unpackHops, wayTo, type Dir, type Hop, type Tile } from "./shared/hops.js";

/** What every view has (`server/src/hall/world.ts`). */
export type Told = {
  t: number | null; heard: number;
  /** `next`: only in session replay (`replay/rooms/hallStates.ts`): the hops that come after `h`. */
  who: Array<{ a: string; h: number[]; next?: number[]; out: number | null; down: number }>;
  /** Nobody plays yet: the tiles that people walk about on until somebody starts it, `x, z` after each other. */
  waits?: number[];
};

export type WorldKit = {
  game: string;
  stage: Stage;
  ear: Ear;
  steer: Steer;
  /** What this player does, for the server. */
  act(msg: object): void;
  /** Nobody plays here: they look at a game of others. */
  watched: boolean;
  /** Session replay. What somebody did is done once more, at the moment they did it, so it looks as it did to them. */
  recorded: boolean;
  /** How often this player has seen an end in this sitting, with this one. */
  ends(): number;
  /** Behind the title of the game: what that leaves free. Null in a run. */
  insets?(): Insets | null;
  /** So high is what stands at the lower edge once it is over: the buttons, and other games above them (`guest/gameTiles.ts`). */
  foot?(): number;
};
/** In pixels of the window. `size`: how large the face is there. */
export type OnScreen = { x: number; y: number; size: number };
export type WorldMaker = { make: (kit: WorldKit) => WorldGame };

/** The others are shown a moment later, so that they never have to jump. */
const OTHERS_MS = 170;
/** A step right after the last one begins with its landing, not with the next picture. */
const SEAMLESS_MS = 60;
/** Further than this from one picture to the next is a jump in a recording. After it, this much time has passed. */
const JUMP_MS = 400;
const AT_REST_MS = 10_000;
/** Whoever turns a moment before the corner gets one more tile the way they were going. */
const CORNER_MS = 220;
const CORNER_TILES = 2;
/** A hop that is so much longer or shorter was not made by this player. */
const SAME_MS = 60;
/** What is seen coming is not more than so much before or after what the server says. */
const FORESEEN_MS = 600;
/** `until`: this player did not do it, it was done to them, and the server says so a moment later. */
type Pending = { n: number; hop: Hop; from: Tile; until?: number };

export abstract class WorldGame<V extends Told = Told> {
  protected readonly stage: Stage;
  protected readonly ear: Ear;
  protected readonly steer: Steer;
  protected readonly bits: Bits;
  private readonly moth: Moth;
  private readonly aim: Goal;
  private readonly glory: Glory;
  /** Better than ever, or the best of all: the shell says so (`shell.ts`). */
  honour: Honour | null = null;
  protected run!: HallRun;
  protected v!: V;
  /** ms since the run began, as this player sees it. Below 0 before that. */
  protected t = -1e6;
  protected now = 0;
  protected dt = 16;
  protected me = "";
  protected track = new Track({ x: 0, z: 0 });
  protected readonly tracks = new Map<string, Track>();
  protected readonly figures = new Map<string, Figure>();
  /** Tiles that a tap leads over. */
  protected way: Dir[] = [];
  private pending: Pending[] = [];
  /** In a recording: the own hops of the next moment. */
  private coming: Hop[] = [];
  private n = 0;
  private off = { x: 0, z: 0 };
  private clock = { ahead: 0, seen: [] as number[], shown: 0, set: false };
  /** When the run was over, on the clock of this screen. Null as long as it goes on. */
  protected endedAt: number | null = null;
  private skipped = 0;
  private began = false;

  constructor(protected readonly kit: WorldKit) {
    ({ stage: this.stage, ear: this.ear, steer: this.steer } = kit);
    this.bits = new Bits(this.stage);
    this.moth = new Moth(this.stage.scene);
    this.aim = new Goal(this.stage.scene);
    this.glory = new Glory(this.stage, kit.game);
  }

  /* ---------------- what each game says ---------------- */

  /** Another run: nothing of the last one stays. Its first view is there. */
  protected abstract begin(): void;
  /** News. `before` is null for the first of a run. */
  protected told(_v: V, _before: V | null): void {}
  /** Everything as it is now. */
  protected abstract draw(): void;
  /** The end. `ms` since it began. */
  protected abstract finale(end: unknown, ms: number): void;
  /** When the picture of the end is complete and its number comes, in ms. */
  protected endMs(_end: unknown): number {
    return 1500;
  }
  /** Where a hop from here leads, by the same rules as on the server. Null: nowhere. */
  protected leads(_from: Tile, _dir: Dir, _at: number): (Tile & { ms: number }) | null {
    return null;
  }
  /** A tile that a tap can lead to. */
  protected stands(_x: number, _z: number): boolean {
    return false;
  }
  /** Whoever taps does not mean a way over this tile, if there is another one that is not much longer. */
  protected avoids(_x: number, _z: number): boolean {
    return false;
  }
  /** They can move now. */
  protected free(): boolean {
    return true;
  }
  protected tapped(on: Tile, _x: number, _y: number): void {
    this.walkTo(on, (x, z) => this.stands(x, z), (x, z) => this.avoids(x, z));
  }
  /** Over the tiles that `stands` says, to the one that was tapped. */
  private walkTo(on: Tile, stands: (x: number, z: number) => boolean, avoids: (x: number, z: number) => boolean): void {
    const to = { x: Math.round(on.x), z: Math.round(on.z) };
    const { last } = this.track;
    // Beside the floor, or on a wall: the nearest tile on the way there.
    const far = Math.max(1, Math.ceil(Math.hypot(to.x - last.x, to.z - last.z)));
    for (let i = 0; i < far; i++) {
      const goal = { x: Math.round(to.x + ((last.x - to.x) * i) / far), z: Math.round(to.z + ((last.z - to.z) * i) / far) };
      const way = wayTo(last, goal, stands);
      if (!way || (i && !way.length)) continue;
      const around = wayTo(last, goal, (x, z) => stands(x, z) && !avoids(x, z));
      this.way = around && around.length <= way.length + 2 ? around : way;
      return this.mark(goal);
    }
    this.way = this.towards(to);
    this.mark(to, false);
  }
  /** Where a tap leads. `can`: there is a way. Without one it only says that it was heard. */
  protected mark(on: Tile, can = true): void {
    this.aim.put(on, this.floorAt(on.x, on.z), can, this.now);
  }
  /** How high a tile is, for what lies on it. */
  protected floorAt(_x: number, _z: number): number {
    return 0;
  }
  /* Before it begins, those who wait walk about on its floor. */
  private waitFloor: ReadonlySet<string> | null = null;
  /** Nobody plays yet. */
  protected get waiting(): boolean {
    return this.waitFloor !== null;
  }
  /** Where a hop leads then, by the same rules as on the server. */
  protected waitLeads(from: Tile, dir: Dir): (Tile & { ms: number }) | null {
    const to = nextTo(from, dir);
    return this.waitsOn(to.x, to.z) ? { ...to, ms: HOP_MS } : null;
  }
  protected waitsOn(x: number, z: number): boolean {
    return this.waitFloor?.has(keyOf(x, z)) ?? false;
  }
  protected waitTapped(on: Tile): void {
    this.walkTo(on, (x, z) => this.waitsOn(x, z), () => false);
  }
  protected waitHopped(_hop: Hop, _dir: Dir): void {
    this.ear.wood(A5 / 2, { g: 0.05, d: 60 });
  }

  /** This player has just pushed off. */
  protected hopped(_hop: Hop, _dir: Dir): void {}
  /** Pressed, but there is nowhere to go. */
  protected bumped(_dir: Dir): void {}
  protected figure(address: string, me: boolean, name: string): Figure {
    return new Figure(this.stage, address, me, name);
  }
  /** The words over it: dark where the world is light. */
  get ink(): "light" | "dark" {
    return "light";
  }
  /** Space or Enter. */
  fire(): void {}
  /** What stands at the upper edge while they play. Without a word of the game: the points. */
  meters(): Meters {
    return {};
  }
  /** On a narrow way: whoever turns too early goes on to the corner, and turns there. */
  protected readonly corners: boolean = false;
  /** What is left of a time that counts, from 1 to 0. Null without one, or when the game shows it itself. */
  timeLeft(): number | null {
    return null;
  }
  /** Where they stand on their tile, when several are on the same one. */
  protected beside(_a: string): Tile {
    return { x: 0, z: 0 };
  }
  /** Somebody else than a figure stands for the players. */
  protected readonly walks: boolean = true;

  /** Not a tile to stand on: as far that way as it goes. */
  private towards(to: Tile): Dir[] {
    const { x, z } = this.track.last;
    const [dx, dz] = [to.x - x, to.z - z];
    if (!dx && !dz) return [];
    return [Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 1 : 3) : dz > 0 ? 2 : 0];
  }

  /* ---------------- from the shell ---------------- */

  take(run: HallRun, now: number): void {
    const v = run.view as unknown as V;
    const again = !this.began || run.id !== this.run.id;
    const before = again ? null : this.v;
    this.run = run;
    this.v = v;
    this.now = now;
    this.me = run.players.find((p) => p.me)?.address ?? "";
    this.waitFloor = v.waits ? new Set(Array.from({ length: v.waits.length / 2 }, (_, i) => keyOf(v.waits![2 * i]!, v.waits![2 * i + 1]!))) : null;
    if (again) {
      this.began = true;
      this.pending = [];
      this.coming = [];
      this.way = [];
      this.off = { x: 0, z: 0 };
      this.clock = { ahead: 0, seen: [], shown: 0, set: false };
      this.endedAt = null;
      this.skipped = 0;
      this.drawnAt = -Infinity;
      this.tracks.clear();
      this.bits.clear();
      this.ear.reset();
      this.steer.forget();
      this.early = null;
      this.steer.turns = false;
      Object.assign(this.stage.tilt, { yaw: 0, pitch: 0 });
      for (const [a, f] of this.figures) {
        if (run.players.some((p) => p.address === a)) continue;
        f.dispose();
        this.figures.delete(a);
      }
      // The end moves them, and makes them large or small.
      for (const f of this.figures.values()) f.reset();
      this.aim.clear();
    }
    this.sync(v.t, now);
    this.t = this.timeAt(now);
    for (const w of v.who) this.placed(w, now);
    // They come and go while others wait.
    if (this.waiting) for (const a of [...this.tracks.keys()]) if (!v.who.some((w) => w.a === a)) this.tracks.delete(a);
    if (this.walks || this.waiting) for (const p of run.players) if (!this.figures.has(p.address) && v.who.some((w) => w.a === p.address)) this.figures.set(p.address, this.figure(p.address, p.me, p.me && !(this.kit.watched && run.players.length > 1) ? "" : p.name));
    if (again) this.begin();
    this.told(v, before);
    if (run.phase === "over" && this.endedAt === null) {
      this.endedAt = now;
      this.steer.forget();
      this.steer.turns = true;
      this.way = [];
    }
  }

  /** The clock of the server, as the news that came the fastest tell it. */
  private sync(t: number | null, now: number): void {
    const c = this.clock;
    if (t === null) return;
    c.seen.push(t - now);
    if (c.seen.length > 40) c.seen.shift();
    c.ahead = Math.max(...c.seen);
    if (c.set && Math.abs(c.ahead - c.shown) < 400) return;
    c.shown = c.ahead;
    c.set = true;
  }
  private timeAt(now: number): number {
    return this.clock.set ? now + this.clock.shown : -Math.max(1, this.run.leftMs);
  }

  private placed(w: Told["who"][number], now: number): void {
    const mine = w.a === this.me && !this.kit.watched;
    const hops = unpackHops(mine ? w.h : [...w.h, ...(w.next ?? [])]);
    const track = new Track(hops[0] ?? { x: 0, z: 0 }, hops[0]?.at);
    track.hops[0]!.ms = hops[0]?.ms ?? 0;
    for (const h of hops.slice(1)) track.hops.push(h);
    if (!mine) {
      this.tracks.set(w.a, track);
      if (w.a === this.me) this.track = track;
      return;
    }
    const before = this.track.pose(this.t);
    const known = this.tracks.has(w.a);
    // What the server has not heard of yet still comes after what it says.
    const { last } = track;
    this.pending = this.pending.filter(({ n, hop, until }) => {
      if (until !== undefined) return this.t < until && !track.hops.some((h) => h.x === hop.x && h.z === hop.z && Math.abs(h.at - hop.at) < FORESEEN_MS);
      return this.kit.recorded ? hop.at > last.at : n > this.v.heard;
    });
    this.coming = unpackHops(w.next ?? []);
    for (const p of this.pending) {
      const { x, z } = track.last;
      if (x === p.from.x && z === p.from.z) track.hops.push(p.hop);
    }
    this.track = track;
    this.tracks.set(w.a, track);
    if (!known) return;
    const after = track.pose(this.t);
    const spot = (k: typeof before): Tile => ({ x: k.from.x + (k.to.x - k.from.x) * k.p, z: k.from.z + (k.to.z - k.from.z) * k.p });
    const [a, b] = [spot(before), spot(after)];
    const far = Math.hypot(a.x - b.x, a.z - b.z);
    if (far < 0.02 || far > 2.6) return;
    this.off = { x: this.off.x + a.x - b.x, z: this.off.z + a.z - b.z };
    void now;
  }

  /** In a recording somebody goes back: what comes next is taken as if it was the first. */
  rewind(): void {
    this.began = false;
  }
  /** Something happens to this player that the server has not told yet: they see it at once. */
  protected foresee(to: Tile, ms: number): Hop {
    const { x, z } = this.track.last;
    const hop = this.track.add(to, Math.round(this.t), ms);
    this.pending.push({ n: 0, hop, from: { x, z }, until: this.t + 2 * FORESEEN_MS });
    return hop;
  }
  /** In a recording: this player did something else than a hop, as they told the server. */
  did(_msg: Record<string, unknown>): void {}

  /** Once per picture. */
  frame(now: number): void {
    if (!this.began) return;
    this.dt = this.jumped(now) ? AT_REST_MS : clamp(now - this.now, 0, 100);
    this.now = this.drawnAt = now;
    const c = this.clock;
    // Never back, and not in a jump either.
    const d = c.ahead - c.shown;
    c.shown += clamp(d, -this.dt * 0.25, this.dt * 0.25);
    this.t = this.timeAt(now);
    const k = 0.5 ** (this.dt / 45);
    this.off = { x: this.off.x * k, z: this.off.z * k };
    const waits = this.waiting;
    const live = (this.run.phase === "go" || waits) && this.endedAt === null;
    this.stage.insets = this.kit.insets?.() ?? this.insets();
    this.steer.on = !this.kit.watched && !this.kit.recorded && (live || this.endedAt !== null || this.run.phase === "ready" || this.soon);
    if (this.soon) this.steer.stay(performance.now());
    if (live && this.early) {
      const { on, x, y } = this.early;
      this.early = null;
      this.tapped(on, x, y);
    }
    if (live && this.kit.recorded) this.relive();
    else if (live && !this.kit.watched && (this.walks || waits)) this.drive();
    if (this.endedAt !== null) {
      const { tilt } = this.stage;
      const back = 0.5 ** (this.dt / 500);
      tilt.yaw *= back;
      tilt.pitch *= back;
    }
    this.moth.frame(this.run.id, this.t, this.now, this.stage);
    this.draw();
    const { x, z } = this.track.last;
    this.aim.frame(now, this.endedAt !== null || (this.t >= this.track.landsAt && !this.way.length), { x, z });
    if (this.endedAt !== null) this.finale((this.run.view as unknown as { end?: unknown }).end, this.endFor(now));
    this.bits.frame(now, this.dt);
    this.stage.sky.frame(this.dt, 700);
    this.glory.frame(this.honour);
  }

  /** In the middle of a run: they have just got past their own best (1), or past everybody (2). Nothing stops for it. */
  gotAhead(level: 1 | 2): void {
    const { x, y, z } = this.figures.get(this.me)?.at ?? { ...this.track.last, y: 0 };
    this.bits.burst({ x, y: y + 0.3, z, n: level === 2 ? 46 : 24, color: [0xffffff, 0xffd45e, 0xffb02e], speed: level === 2 ? 3.4 : 2.4, up: level === 2 ? 5 : 3.8, ms: 1000, size: 0.12 }, this.now);
    if (level === 2) this.ear.chord({ g: 0.08 });
    else for (const [i, f] of [A5, D6].entries()) this.ear.bell(f, { g: 0.11, d: 500, in: i * 90 });
  }

  /** In a recording time jumps, and then stands still: all that moves softly has to be where it comes to rest. */
  private jumped(now: number): boolean {
    if (!this.kit.recorded) return false;
    const { w, h } = this.stage;
    const other = w !== this.size.w || h !== this.size.h;
    this.size = { w, h };
    return other || now < this.drawnAt || now - this.drawnAt > JUMP_MS;
  }
  protected get rests(): boolean {
    return this.dt === AT_REST_MS;
  }
  private drawnAt = -Infinity;
  private size = { w: 0, h: 0 };

  /* ---------------- the own figure ---------------- */

  protected get mine(): Told["who"][number] | undefined {
    return this.v.who.find((w) => w.a === this.me);
  }

  private drive(): void {
    const w = this.mine;
    if (!w || w.out !== null || !(this.waiting || this.free())) {
      this.way = [];
      return;
    }
    const lands = this.track.landsAt;
    if (this.t < lands || this.t < w.down) return;
    const clock = performance.now();
    let pressed = this.steer.peek(clock);
    if (pressed !== null && this.turnsLater(pressed)) {
      this.steer.stay(clock);
      pressed = null;
    }
    const { holds } = this.steer;
    if (pressed !== null || holds.length) this.way = [];
    const moved = this.track.hops.length > 1 && this.t - lands < SEAMLESS_MS;
    const at = Math.round(moved ? lands : this.t);
    const can = (dir: Dir): (Tile & { ms: number }) | null => (this.waiting ? this.waitLeads(this.track.last, dir) : this.leads(this.track.last, dir, at));
    // The newest wish first. Where it leads nowhere, whatever else is held still counts.
    let dir = [pressed, ...holds].find((d): d is Dir => d !== null && !!can(d)) ?? null;
    if (pressed !== null && dir !== pressed) {
      dir ??= this.toCorner(pressed, at);
      if (dir === null) {
        this.steer.take(clock);
        if (!this.waiting) this.bumped(pressed);
        return;
      }
      this.steer.later(clock);
    } else if (pressed !== null) this.steer.take(clock);
    dir ??= this.way.shift() ?? null;
    if (dir === null) return;
    const to = can(dir);
    if (!to) {
      this.way = [];
      return;
    }
    const from = { x: this.track.last.x, z: this.track.last.z };
    const hop = this.track.add(to, at, to.ms);
    this.pending.push({ n: ++this.n, hop, from });
    this.kit.act({ a: "hop", d: dir, at, n: this.n });
    if (this.waiting) this.waitHopped(hop, dir);
    else this.hopped(hop, dir);
  }

  /** They go on by themselves, and have said already where they want to turn, but that is further on. */
  protected turnsLater(_wish: Dir): boolean {
    return false;
  }

  /** The recording has what the server heard. They saw their own hops at once, and what these did. */
  private relive(): void {
    for (let next = this.coming[0]; next && next.at <= this.t; next = this.coming[0]) {
      this.coming.shift();
      const { x, z, at } = this.track.last;
      const dir = WAYS.findIndex((w) => w.x === Math.sign(next!.x - x) && w.z === Math.sign(next!.z - z));
      if (next.at <= at || !isDir(dir) || !this.walks || !this.free()) continue;
      const to = this.leads({ x, z }, dir, next.at);
      // Where the server put them, they saw when it said so.
      if (to?.x !== next.x || to.z !== next.z || Math.abs(to.ms - next.ms) > SAME_MS) continue;
      const hop = this.track.add(next, next.at, next.ms);
      this.pending.push({ n: 0, hop, from: { x, z } });
      this.hopped(hop, dir);
    }
  }

  /** They have turned a moment too early: on the next tile it is right, or on the one after it. */
  private toCorner(wish: Dir, at: number): Dir | null {
    const { hops, last, landsAt } = this.track;
    const before = hops[hops.length - 2];
    if (!this.corners || this.waiting || !before || this.t - landsAt > CORNER_MS) return null;
    const on = WAYS.findIndex((w) => w.x === Math.sign(last.x - before.x) && w.z === Math.sign(last.z - before.z)) as Dir;
    if (!isDir(on) || on % 2 === wish % 2) return null;
    let from: Tile = last;
    let then = at;
    for (let i = 0; i < CORNER_TILES; i++) {
      const next = this.leads(from, on, then);
      if (!next) return null;
      then += next.ms;
      if (this.leads(next, wish, then)) return on;
      from = next;
    }
    return null;
  }

  /** What stands over the world: what is counted and the way out while they play, and the number and the buttons at the end. */
  protected insets(): Insets {
    const { w, h } = this.stage;
    if (this.endedAt === null) return { top: h > w ? 100 : h < 480 ? 38 : 60, right: 12, bottom: 18, left: 12 };
    const foot = this.kit.foot?.() ?? 0;
    // The buttons alone are at the left there.
    if (h < 480 && w > h) return { top: 14, right: 20, bottom: foot > h * 0.3 ? foot + 6 : 14, left: w * 0.4 };
    // The rows of the board stand below the number.
    const rows = this.run.results?.climb?.rows.length ?? 0;
    return { top: h * 0.22 + (rows ? rows * 32 + 8 : 0), right: w * 0.05, bottom: Math.max(h * 0.17, foot + 6), left: w * 0.05 };
  }

  /** Something else than a hop, that counts at the moment it was done. */
  protected act(msg: object): void {
    if (this.run.phase === "go" && !this.kit.watched) this.kit.act({ ...msg, at: Math.round(this.t) });
  }

  /** Every figure where its player is. `ground`: how high the floor is there. */
  protected walkAll(ground: (a: string, on: Tile) => number = () => 0): void {
    for (const [a, f] of this.figures) {
      const track = this.tracks.get(a);
      if (!track) {
        f.show(false);
        continue;
      }
      const t = a === this.me && !this.kit.watched ? this.t : this.t - OTHERS_MS;
      const { x, z } = this.beside(a);
      const mine = a === this.me;
      f.walk(mine ? this.track : track, t, this.now, ground(a, track.tile(t)), { x: x + (mine ? this.off.x : 0), z: z + (mine ? this.off.z : 0) });
      f.show(true);
    }
  }
  /** When somebody else than this player is shown where they are. */
  protected seenAt(a: string): number {
    return a === this.me && !this.kit.watched ? this.t : this.t - OTHERS_MS;
  }

  /** The camera on a box, softly. */
  protected look(box: Box, soft = 260, more: { yaw?: number; pitch?: number; least?: number } = {}): void {
    this.stage.aim(this.stage.fit(box, more));
    this.stage.follow(this.dt, soft);
  }

  /* ---------------- the end ---------------- */

  /** ms since the end began. A touch goes to where it is complete. */
  private endFor(now: number): number {
    return now - this.endedAt! + this.skipped;
  }
  /** The best one so far takes its time. From the third end of a sitting on it goes faster. */
  protected get hurry(): number {
    return this.run.results?.record ? 1 : this.kit.ends() > 2 ? 0.5 : 0.8;
  }
  get ended(): { ms: number; full: number } | null {
    if (this.endedAt === null) return null;
    return { ms: this.endFor(this.now), full: this.stage.still ? 0 : this.endMs((this.run.view as unknown as { end?: unknown }).end) * this.hurry };
  }
  /** All of it at once. */
  skip(): void {
    const e = this.ended;
    if (e && e.ms < e.full) this.skipped += e.full - e.ms;
  }
  turned(dx: number, dy: number): void {
    const { tilt } = this.stage;
    tilt.yaw = clamp(tilt.yaw - dx * 1.6, -1.2, 1.2);
    tilt.pitch = clamp(tilt.pitch + dy * 1.1, -0.45, 0.45);
  }
  /** From 0 to 1, between two moments of the end. They come closer together when it hurries. */
  protected step(ms: number, a: number, b: number): number {
    if (this.stage.still) return 1;
    return part(ms, a * this.hurry, b * this.hurry);
  }

  tap(on: Tile, x: number, y: number): void {
    if (this.endedAt !== null) return;
    if (this.waiting) this.waitTapped(on);
    else if (this.run.phase === "go") this.tapped(on, x, y);
    else if (this.soon) this.early = { on, x, y };
  }
  /** Alone nobody counts down. They see the world, so whoever is quick has to be heard already. */
  private get soon(): boolean {
    return this.run.mode !== "together" && (this.run.phase === "gather" || this.run.phase === "ready");
  }
  /** Tapped before it began. */
  private early: { on: Tile; x: number; y: number } | null = null;

  /** Over the head of somebody, in pixels of the window. Null when they are not in the picture. */
  headOf(a: string): OnScreen | null {
    const f = this.figures.get(a);
    if (!f?.root.visible || !f.body.visible || !this.stage.w) return null;
    // A face is always turned to whoever looks: also from above, its upper edge is where up is in the picture.
    const up = this.stage.up.clone();
    f.root.updateWorldMatrix(true, false);
    const foot = f.root.localToWorld(new Vector3(0, f.body.position.y, 0));
    const [low, high] = [0, f.size].map((far) => this.stage.onScreen(foot.x + up.x * far, foot.y + up.y * far, foot.z + up.z * far)) as [{ x: number; y: number }, { x: number; y: number }];
    return { ...high, size: Math.hypot(high.x - low.x, high.y - low.y) };
  }
  /** They have gone away from the end: `p` of them, from 0 to 1, is not there any more. */
  withdraw(a: string, p: number): void {
    this.figures.get(a)?.fade(1 - p);
  }

  /** The figure of this player is not in the picture yet: they are on their way into it. */
  without(render: () => void): void {
    const root = this.figures.get(this.me)?.root;
    const was = root?.visible ?? false;
    if (root) root.visible = false;
    render();
    if (root) root.visible = was;
  }

  /** The face of this player in the picture. Null where they do not stand in it. */
  meOnScreen(): OnScreen | null {
    const f = this.figures.get(this.me);
    if (!f || !this.stage.w) return null;
    const { x, y, z } = f.at;
    const [low, high] = [this.stage.onScreen(x, y, z), this.stage.onScreen(x, y + f.size, z)];
    const size = Math.hypot(high.x - low.x, high.y - low.y) * 1.2;
    return { x: (low.x + high.x) / 2, y: (low.y + high.y) / 2, size };
  }

  dispose(): void {
    for (const f of this.figures.values()) f.dispose();
    this.figures.clear();
  }
}

export const nextTo = (from: Tile, dir: Dir): Tile => ({ x: from.x + WAYS[dir]!.x, z: from.z + WAYS[dir]!.z });
