/**
 * Hidden Path: a lake in the mist. Stones light up one after the other and go dark, and one walks them from memory.
 * It is the same way every time, with two more stones at its end, so it is learned like a melody. Every stone
 * answers at once, however quickly somebody goes. Three splashes and it is over. With others everybody chooses the
 * next stone at the same time, so nobody can wait and copy, and nobody is out.
 */
import { NOWHERE_LAYOUT } from "./crossfire.js";
import type { GameMaker, GameSetup } from "./game.js";
import type { Tile } from "./rooms.js";
import { LAG_MS, isDir, type Dir } from "./shared/hops.js";
import { BACK_MS, CROSSED_MS, FIRST_STONES, LAKE_WIDE, LAST_STONES, MORE_STONES, SPLASHES, STEP_MS, TOGETHER_MORE, TOLD_MS, WET_MS, restBefore, showMs, walked } from "./shared/lake.js";
import { World, next, type Person } from "./world.js";

export const STONE_POINTS = 10;
/** With others: time to choose the first stone, and every other one. */
const CHOOSE_FIRST_MS = 2600;
const CHOOSE_MS = 2000;
/** When everybody has chosen, nobody has to wait any longer than this. */
const ALL_CHOSE_MS = 450;
const HOP_MS = 260;
/** The last splash is seen, and which stone was right, before it is over. */
const LAST_MS = 1100;

/** Three steps with a shape of their own. A shape that comes again, or comes mirrored, is easy to keep. */
const SHAPES: ReadonlyArray<readonly Dir[]> = [[0, 1, 0], [0, 0, 1], [1, 0, 0], [0, 1, 1], [1, 1, 0], [0, 0, 0], [1, 0, 1]];
const mirrored = (shape: readonly Dir[]): Dir[] => shape.map((d) => (d === 1 ? 3 : d === 3 ? 1 : d));

type Splash = { a: string; x: number; z: number; at: number; /** The stone that would have been right. */ i: number };
/** With others: what everybody chose the last time, when they all go, and when the stones answer. */
type Last = { i: number; goes: number; at: number; picks: Record<string, [number, number]> };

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
  /** Alone: the last stone that has answered, -1 on the bank, and from when on hops count for the next one. */
  private readonly on = new Map<string, { i: number; from: number }>();
  /** How often they got across, and when that was the last time. */
  private times = 0;
  private crossedAt = 0;
  private last: Last | null = null;
  /** Who was right with it, until they get their points. */
  private readonly right: Person[] = [];
  /** It is decided, and over at this time. */
  private endsAt: number | null = null;
  /** With others: which stone is being chosen, until when, and who chose what. */
  private choice: { i: number; from: number; until: number; picks: Map<string, Tile> } | null = null;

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
    this.choice = null;
    if (this.together) this.choose(0, this.walksAt);
    this.say();
  }

  protected prepare(): void {
    if (!this.walksAt) this.show(300);
  }

  private bank(p: Person): Tile {
    return { x: this.people.size === 1 ? LAKE_WIDE >> 1 : p.i % LAKE_WIDE, z: 1 };
  }

  /** Put them somewhere, at a time that is already decided. */
  private bring(p: Person, to: Tile, lands: number): void {
    p.track.add(to, Math.round(lands) - BACK_MS, BACK_MS);
    p.landed = p.track.hops.length;
  }

  /* ---------------- alone: at their own pace ---------------- */

  protected hopTo(p: Person, from: Tile, dir: Dir, at: number): (Tile & { ms: number }) | null {
    if (this.together || at < this.walksAt || this.endsAt !== null) return null;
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
    if (this.together || on.z === 1) return;
    const was = this.on.get(p.address)!;
    const { on: i, wrong } = walked(this.path, was.i, [{ ...on, at, ms: 0 }]);
    if (wrong) return this.sinks(p, on, was.i + 1, at);
    was.i = i;
    if (i === this.stones - 1) this.crossed(p, at);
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
    if (this.lost.get(p.address)! >= SPLASHES) this.endsAt = at + LAST_MS;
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
    } else if (this.together) this.judgeAll(t);
  }

  /* ---------------- with others: all at once ---------------- */

  protected does(p: Person, msg: Record<string, unknown>, at: number): void {
    const c = this.choice;
    if (msg.a !== "pick" || !c || at > c.until) return;
    const from = c.i ? this.path[c.i - 1]! : null;
    // From the bank every stone in front of it can be the first.
    const to = from ? isDir(msg.d) && next(from, msg.d) : Number.isInteger(msg.x) && { x: msg.x as number, z: 0 };
    if (!to || to.x < 0 || to.x >= LAKE_WIDE || to.z > 0) return;
    c.picks.set(p.address, to);
    // Everybody has chosen: then it goes on. Until then a choice can still be changed.
    if (this.active().every((k) => c.picks.has(k.address))) c.until = Math.min(c.until, Math.round(at) + ALL_CHOSE_MS);
  }

  private choose(i: number, from: number): void {
    this.choice = { i, from: Math.round(from), until: Math.round(from + this.paced("hidden-path", i ? CHOOSE_MS : CHOOSE_FIRST_MS)), picks: new Map() };
    this.say();
  }

  private judgeAll(t: number): void {
    // Points come when the stones have answered, and not before.
    if (this.last && this.right.length && t >= this.last.at) for (const p of this.right.splice(0)) this.gain(p, STONE_POINTS);
    if (!this.choice || t < this.choice.until) return;
    const { i, picks } = this.choice;
    const right = this.path[i]!;
    // Everybody sees them all go at the same time, and a moment later who was right.
    const goes = t + LAG_MS + 160;
    const answer = goes + HOP_MS + TOLD_MS;
    let anyWet = false;
    this.last = { i, goes, at: answer, picks: Object.fromEntries([...picks].map(([a, k]) => [a, [k.x, k.z]])) };
    for (const p of this.active()) {
      const to = picks.get(p.address);
      if (to) p.track.add(to, goes, HOP_MS);
      if (to?.x === right.x && to.z === right.z) {
        this.right.push(p);
        p.steps++;
      } else {
        anyWet = true;
        this.wet(p, to ?? p.track.last, i, answer);
        // Back among the others, on the stone that was right.
        this.bring(p, right, answer + WET_MS + BACK_MS);
      }
      p.landed = p.track.hops.length;
    }
    const settled = answer + (anyWet ? WET_MS + BACK_MS : 350);
    if (i + 1 < this.stones) return this.choose(i + 1, settled);
    this.times++;
    this.crossedAt = Math.round(settled);
    this.choice = null;
    this.known = this.stones;
    // The last step is seen, too, before it is over.
    if (this.times >= this.most) return void (this.endsAt = settled + 500);
    this.stones += TOGETHER_MORE;
    this.grow(this.stones);
    const back = settled + CROSSED_MS + BACK_MS;
    for (const p of this.active()) this.bring(p, this.bank(p), back);
    this.show(back);
  }

  protected farOf(): number {
    return this.times;
  }
  protected rank(p: Person): number[] {
    return this.together ? [p.points, -this.lost.get(p.address)!] : [p.points];
  }

  private mineOf(address: string | null): number[] | null {
    const k = address ? this.choice?.picks.get(address) : undefined;
    return k ? [k.x, k.z] : null;
  }

  protected look(address: string | null): object {
    return {
      path: this.path.slice(0, this.stones).flatMap((s) => [s.x, s.z]),
      known: this.known,
      shows: this.showsAt,
      walks: this.walksAt,
      times: this.times,
      ...(this.together ? { of: this.most } : {}),
      ...(this.pace === 100 ? {} : { pace: this.pace }),
      crossed: this.crossedAt,
      on: this.together ? {} : Object.fromEntries([...this.on].map(([a, { i, from }]) => [a, [i, from]])),
      lost: Object.fromEntries(this.lost),
      splashes: this.splashes.slice(-8),
      /** Who has chosen is seen by everybody, and what only when they all go. */
      choice: this.choice && { i: this.choice.i, from: this.choice.from, until: this.choice.until, chose: [...this.choice.picks.keys()], mine: this.mineOf(address) },
      last: this.last,
    };
  }

  protected ending(): object {
    const far = this.together ? this.stones : Math.max(1, ...[...this.people.values()].map((p) => p.steps));
    return { path: this.path.slice(0, far).flatMap((s) => [s.x, s.z]) };
  }
}

export const hiddenPath: GameMaker = { layout: () => NOWHERE_LAYOUT, create: (setup) => new HiddenPath(setup) };
