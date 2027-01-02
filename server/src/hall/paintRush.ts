/**
 * Paint Rush: draw a line around as much as you dare and bring it back to your own ground, and everything inside
 * is yours. The pot holds only so much paint. With others, whoever crosses your line wipes it away, and what they
 * go around becomes theirs. Alone, drops of water fall, and one that hits an open line washes it off; what is
 * closed stays. A floor that is full goes up on the wall and the next one comes.
 */
import { NOWHERE_LAYOUT } from "./crossfire.js";
import type { GameMaker, GameSetup } from "./game.js";
import type { Tile } from "./rooms.js";
import type { Dir } from "./shared/hops.js";
import { CHANGE_MS, FLOOR_POINTS, HOLE, LEAP_MS, NOBODY, fill, floorAlone, loopPoints, newFloor, packFloor, painted, settle, tread, wipeLine, type Floor } from "./shared/paint.js";
import { World, inside, next, type Person } from "./world.js";

export const ROUND_MS = 75_000;
const PATIENCE_MS = 6000;
/** Alone: a drop shows where it will fall for so long. They come more often as time goes by. */
export const DROP_MS = 1500;
const DROPS_FROM_MS = 9000;
const dropsEvery = (t: number): number => Math.max(1100, 2900 - t / 40);
const SIDES = { alone: 9, few: 11, many: 13 } as const;

class PaintRush extends World {
  private readonly lasts = this.together ? 1000 * this.rule("paint-rush", "time") : ROUND_MS;
  private floor: Floor;
  private n = 0;
  /** Nobody hurries before the first step. */
  private from: number | null = null;
  /** Alone: from when the new floor can be painted. */
  private opens = 0;
  /** Everything that was closed, for the picture and for the wave. */
  private readonly loops: Array<{ id: number; by: number; at: number; i: number; n: number }> = [];
  /** Lines that are gone: washed off by nobody, crossed by somebody, or by themselves when the pot was empty. */
  private readonly cuts: Array<{ by: number; of: number; at: number }> = [];
  private readonly drops: Array<{ i: number; at: number; hit: boolean; done: boolean }> = [];
  private dropsAt = DROPS_FROM_MS;
  private readonly done: string[] = [];
  /** When each tile became what it is, for the picture. */
  private when: Uint8Array;

  constructor(setup: GameSetup) {
    super(setup);
    const of = setup.players.length;
    const side = of === 1 ? SIDES.alone : of < 5 ? SIDES.few : SIDES.many;
    this.floor = of === 1 ? floorAlone(0, side) : newFloor(side);
    this.when = new Uint8Array(side * side);
    const mid = side >> 1;
    this.enter((i) => {
      if (of === 1) return { x: mid, z: side - 2 };
      const turn = (2 * Math.PI * (i + 0.5)) / of;
      const far = mid - 1;
      return { x: mid + Math.round(Math.cos(turn) * far), z: mid + Math.round(Math.sin(turn) * far) };
    });
    if (of > 1) for (const { i, track } of this.people.values()) settle(this.floor, i, track.last.x, track.last.z);
    this.count();
  }
  /** With others every tile of theirs is a point. */
  private count(): void {
    if (this.together) for (const p of this.people.values()) p.points = this.floor.ground.reduce((n, g) => n + (g === p.i ? 1 : 0), 0);
  }

  protected hopTo(_p: Person, from: Tile, dir: Dir, at: number): Tile | null {
    const to = next(from, dir);
    const { side, ground } = this.floor;
    return at >= this.opens && inside(to.x, to.z, side) && ground[to.z * side + to.x] !== HOLE ? to : null;
  }

  protected waitsOn(): Tile[] {
    const { side } = this.floor;
    return Array.from({ length: side * side }, (_, i) => ({ x: i % side, z: Math.floor(i / side) }));
  }

  protected prepare(t: number): void {
    if (this.from !== null) return this.rain(t);
    if (!this.together && t < PATIENCE_MS && ![...this.people.values()].some((p) => p.track.hops.length > 1)) return;
    this.from = this.together ? 0 : Math.min(t, PATIENCE_MS);
    this.say();
  }

  private rain(t: number): void {
    if (this.together || t < this.from! + this.dropsAt || t < this.opens) return;
    this.dropsAt = t - this.from! + dropsEvery(t - this.from!);
    const { line, ground } = this.floor;
    const tiles = Array.from(line, (_, i) => i).filter((i) => ground[i] !== HOLE);
    // Two of three fall on the line, if there is one.
    const drawn = tiles.filter((i) => line[i]! >= 0);
    this.drops.push({ i: this.rng.pick(drawn.length && this.rng.int(3) ? drawn : tiles), at: Math.round(t + DROP_MS), hit: false, done: false });
    this.say();
  }

  private splash(t: number): void {
    for (const d of this.drops) {
      if (d.done || d.at > t) continue;
      d.done = true;
      const of = this.floor.line[d.i]!;
      if (of < 0) continue;
      d.hit = true;
      wipeLine(this.floor, of);
      this.cuts.push({ by: NOBODY, of, at: d.at });
      this.say();
    }
  }

  protected landed(p: Person, on: Tile, at: number): void {
    const { side } = this.floor;
    const i = on.z * side + on.x;
    const { closed, cut, dry } = tread(this.floor, p.i, i);
    for (const of of dry ? [...cut, p.i] : cut) this.cuts.push({ by: p.i, of, at: Math.round(at) });
    if (closed.length) {
      this.loops.push({ id: this.loops.length, by: p.i, at: Math.round(at), i, n: closed.length });
      const shade = 1 + Math.min(4, Math.floor(((at - (this.from ?? 0)) / this.lasts) * 5));
      for (const k of closed) this.when[k] = shade;
      p.steps = Math.max(p.steps, closed.length);
      if (!this.together) this.gain(p, loopPoints(closed.length));
      this.say();
      if (!this.together) this.full(p, at);
    } else if (cut.length || dry) this.say();
    else this.mention();
  }

  /** Alone: the floor is painted, and there is a new one. */
  private full(p: Person, at: number): void {
    const { side } = this.floor;
    const { done, of } = painted(this.floor, p.i);
    if (done < of) return;
    fill(this.floor, p.i);
    this.done.push(packFloor(this.floor.ground));
    this.gain(p, FLOOR_POINTS);
    this.floor = floorAlone(++this.n, side);
    this.when = new Uint8Array(side * side);
    this.opens = Math.round(at + CHANGE_MS);
    this.drops.length = 0;
    // They are on the first tile of the new one when it is there.
    p.track.add({ x: side >> 1, z: side - 2 }, this.opens - LEAP_MS, LEAP_MS);
    p.landed = p.track.hops.length;
    this.say();
  }

  protected judge(t: number): void {
    this.count();
    this.splash(t);
    if (this.from !== null && t >= this.from + this.lasts) this.end();
  }

  leave(address: string): void {
    const p = this.people.get(address);
    if (p) wipeLine(this.floor, p.i);
    super.leave(address);
  }

  protected look(): object {
    return {
      side: this.floor.side,
      ground: packFloor(this.floor.ground),
      line: packFloor(this.floor.line),
      n: this.n,
      opens: this.opens,
      from: this.from,
      ends: this.from === null ? 0 : this.from + this.lasts,
      loops: this.loops.slice(-6),
      cuts: this.cuts.slice(-6),
      drops: this.drops.slice(-4).flatMap((d) => [d.i, d.at, d.hit ? 1 : 0]),
      last: this.done[this.done.length - 1] ?? "",
    };
  }

  protected farOf(): number {
    return this.n;
  }

  protected ending(): object {
    return { side: this.floor.side, floors: this.done.slice(-8), ground: packFloor(this.floor.ground), when: Array.from(this.when).join("") };
  }
}

export const paintRush: GameMaker = { layout: () => NOWHERE_LAYOUT, create: (setup) => new PaintRush(setup) };
