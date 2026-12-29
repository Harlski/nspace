/**
 * Caves without light, and a fire that burns down. Crystals keep it alive, and count for more the more
 * of them somebody brings at once. A call shows the way, and is heard by what lives down there: it cannot
 * see. When the fire has had enough the floor gives way, into the next cave: larger, and with more of them.
 * It is over when the fire is out.
 *
 * Before the start people warm up in a small cave in which nothing is at stake.
 *
 * Everybody walks on their own screen first and says when they turned. The server goes back to that
 * moment and lets them walk on from there, so that nobody is moved around by a slow connection. How
 * people walk is also in `addons/hush/frontend/rules.js`. A test keeps the two the same.
 */
import { fieldProblems, whole, wholeArgs, type GuestRef, type MoveRefusal, type Place, type PlaceKind, type PlaceOptions } from "./types.js";

type DarkRules = { cave: { size: number; hunters: number; fire: number } };

/** Milliseconds for one cell, and lengths in cells. */
export const HUSH = {
  walkMs: 165,
  /** What they carry makes them slower, and louder. */
  heavyMs: 5,
  mostCarried: 9,
  /** How far they see without a sound. */
  sight: 3,
  /** Hunters glow: they are seen from farther away, just in time to turn around. */
  glow: 5,
  /** How much of the cave is on the screen, around them: the same on every device. */
  view: 5.6,
  callReach: 9,
  callRestMs: 900,
  waveMs: 55,
  glowMs: 1800,
  /** From so close to the fire what they carry is thrown in. */
  home: 1,
  /** Turned just after the corner: they still get it. */
  forgive: 0.45,
  brightMs: 6000,
  outMs: 900,
  /** The fire flares up and the floor gives way. */
  flareMs: 1500,
} as const;
const H = HUSH;

/** None, up, right, down, left. */
export type Dir = 0 | 1 | 2 | 3 | 4;
const DX = [0, 0, 1, 0, -1] as const;
const DY = [0, -1, 0, 1, 0] as const;
const DIRS = [1, 2, 3, 4] as const;
const back = (d: Dir): Dir => (d === 0 ? 0 : (((d + 1) % 4) + 1) as Dir);

/** `x`, `y`: the last cell. With a `dir` it is on its way to the next one, since `at`. */
export type Walker = { x: number; y: number; dir: Dir; want: Dir; at: number; step: number };
type Free = (x: number, y: number) => boolean;

export const stepOf = (carried: number): number => H.walkMs + H.heavyMs * carried;
const can = (w: Walker, d: Dir, free: Free): boolean => d !== 0 && free(w.x + DX[d], w.y + DY[d]);

/** At a cell: the way they want, or straight on while that is closed. */
function turn(w: Walker, t: number, free: Free): void {
  if (can(w, w.want, free)) w.dir = w.want;
  else if (w.want === 0 || !can(w, w.dir, free)) w.dir = 0;
  w.at = t;
}
/** `enter` is told of every cell on the way before they go on from it, and `on` when they do. */
export function walk(w: Walker, t: number, free: Free, enter: () => void, on: (t: number) => void): void {
  while (w.dir !== 0 && t >= w.at + w.step) {
    const at = w.at + w.step;
    w.x += DX[w.dir];
    w.y += DY[w.dir];
    w.at = at;
    enter();
    turn(w, at, free);
    on(at);
  }
}
/** From now on they want to go there. */
export function press(w: Walker, want: Dir, t: number, free: Free): void {
  w.want = want;
  if (want === 0 || want === w.dir) return;
  if (w.dir === 0) return turn(w, t, free);
  const done = Math.min(1, (t - w.at) / w.step);
  if (want === back(w.dir)) {
    w.x += DX[w.dir];
    w.y += DY[w.dir];
    w.dir = want;
    w.at = Math.round(t - (1 - done) * w.step);
  } else if (done < H.forgive && can(w, want, free)) {
    w.dir = want;
    w.at = t;
  }
}
export function placeOf(w: Walker, t: number): { x: number; y: number } {
  const part = w.dir === 0 ? 0 : Math.min(1, Math.max(0, (t - w.at) / w.step));
  return { x: w.x + DX[w.dir] * part, y: w.y + DY[w.dir] * part };
}

/** `t`: from when on it was so. */
type Past = Walker & { t: number };
type Mover = Walker & { past: Past[] };
type Person = Mover & {
  ref: GuestRef;
  /** Which of the four colors. */
  color: number;
  carry: number;
  /** They cannot move: just caught, or falling. */
  outUntil: number;
  brightUntil: number;
  callAt: number;
  points: number;
};
/**
 * `route`: the cells it goes to next. `lit`: somebody sees it, or could. `waitUntil`: it stands still and
 * listens. `goneUntil`: somebody bright touched it.
 */
type Hunter = Mover & { id: number; route: number[]; hunts: boolean; lit: boolean; waitUntil: number; growlAt: number; goneUntil: number };
type Crystal = { x: number; y: number; known: boolean };
type Wave = { id: number; from: number; at: number; reach: number; by: GuestRef | null };

const SLICE_MS = 50;
/** Whether they touched is decided a little later: they may have turned, and we did not know it yet. */
const JUDGE_MS = 200;
/** Nobody says so late when they turned. */
const LATE_MS = 600;
const PAST_MS = LATE_MS + JUDGE_MS + 200;
const TOUCH = 0.62;
/** Farther than the light of it. */
const CALL_HEARD = 12;
const STEPS_HEARD = 2;
const GROWL_REACH = 3;
/** No hunter comes so close to the fire. */
const SAFE = 2;
const LISTEN_MS = 450;
/** How much longer the fire burns for a crystal, and what it loses when somebody is caught. Less for each the more people there are. */
const CRYSTAL_MS = 4200;
const CAUGHT_MS = 5000;
const DEEPER_MS = 9000;
const EMBER_AGAIN_MS = 24_000;
const FAR = 999;

/** What waits in the cave at this depth. 0 is the one to warm up in. */
export function cave(rules: DarkRules["cave"], depth: number, people: number): { size: number; hunters: number; need: number; huntMs: number; roamMs: number; ember: boolean; burns: number } {
  const d = Math.max(1, depth);
  return {
    size: Math.min(rules.size, 11 + 2 * depth),
    hunters: Math.min(rules.hunters, d),
    need: Math.min(12, 4 + d + Math.round(1.5 * (people - 1))),
    huntMs: depth === 0 ? 250 : Math.max(172, 214 - 7 * d),
    roamMs: depth === 0 ? 400 : Math.max(240, 350 - 18 * d),
    ember: depth >= 2,
    burns: depth === 0 ? 0 : 1 + 0.08 * (d - 1),
  };
}

/** The way through one cave. */
class Cave {
  readonly open: boolean[];
  readonly known: boolean[];
  readonly middle: number;
  fromFire: Int16Array;
  private readonly ways = new Map<number, Int16Array>();
  readonly free: Free = (x, y) => this.open[y * this.n + x] === true;

  constructor(
    readonly n: number,
    private readonly random: () => number
  ) {
    this.open = this.dig();
    this.known = this.open.map(() => false);
    const c = (n - 1) / 2;
    this.middle = c * n + c;
    this.fromFire = this.wayTo(this.middle);
    while (this.joinAroundFire()) this.fromFire = this.wayTo(this.middle);
  }

  /** Hunters stay away from the fire, and still have to get everywhere. Whether there was something to do. */
  private joinAroundFire(): boolean {
    const { n, open } = this;
    const theirs = (c: number): boolean => open[c]! && this.fromFire[c]! > SAFE;
    const first = open.findIndex((_, c) => theirs(c));
    const reached = new Set([first]);
    for (const c of reached) for (const x of this.around(c)) if (theirs(x)) reached.add(x);
    const walls = open.flatMap((yes, c) => {
      const [x, y] = [c % n, Math.floor(c / n)];
      if (yes || x < 1 || y < 1 || x > n - 2 || y > n - 2) return [];
      const joins = [[c - 1, c + 1], [c - n, c + n]].some(([a, b]) => theirs(a!) && theirs(b!) && reached.has(a!) !== reached.has(b!));
      return joins ? [c] : [];
    });
    const wall = walls[this.int(walls.length)];
    if (wall === undefined) return false;
    open[wall] = true;
    this.ways.clear();
    return true;
  }

  int(below: number): number {
    return Math.floor(this.random() * below);
  }

  /** A maze in which nearly every way goes on, with a room in the middle. */
  private dig(): boolean[] {
    const { n } = this;
    const open = Array<boolean>(n * n).fill(false);
    const inside = (x: number, y: number): boolean => x > 0 && y > 0 && x < n - 1 && y < n - 1;
    const stack: Array<[number, number]> = [[1, 1]];
    open[n + 1] = true;
    while (stack.length > 0) {
      const [x, y] = stack.at(-1)!;
      const next = DIRS.filter((d) => inside(x + DX[d] * 2, y + DY[d] * 2) && !open[(y + DY[d] * 2) * n + x + DX[d] * 2]);
      const d = next[this.int(next.length)];
      if (!d) {
        stack.pop();
        continue;
      }
      open[(y + DY[d]) * n + x + DX[d]] = true;
      open[(y + DY[d] * 2) * n + x + DX[d] * 2] = true;
      stack.push([x + DX[d] * 2, y + DY[d] * 2]);
    }
    for (let y = 1; y < n; y += 2) {
      for (let x = 1; x < n; x += 2) {
        const walls = DIRS.filter((d) => !open[(y + DY[d]) * n + x + DX[d]]);
        // No dead ends, and here and there one more way.
        if (walls.length !== 3 && (walls.length !== 2 || this.random() > 0.12)) continue;
        const through = walls.filter((d) => inside(x + DX[d] * 2, y + DY[d] * 2));
        const d = through[this.int(through.length)];
        if (d) open[(y + DY[d]) * n + x + DX[d]] = true;
      }
    }
    const c = (n - 1) / 2;
    for (let y = c - 1; y <= c + 1; y++) for (let x = c - 1; x <= c + 1; x++) open[y * n + x] = true;
    return open;
  }

  around(cell: number): number[] {
    return DIRS.map((d) => cell + DX[d] + DY[d] * this.n).filter((c) => this.open[c]);
  }

  /** Steps from every cell to this one. */
  wayTo(cell: number): Int16Array {
    const old = this.ways.get(cell);
    if (old) return old;
    const out = new Int16Array(this.open.length).fill(FAR);
    out[cell] = 0;
    const queue = [cell];
    for (const c of queue) {
      for (const next of this.around(c)) {
        if (out[next]! < FAR) continue;
        out[next] = out[c]! + 1;
        queue.push(next);
      }
    }
    this.ways.set(cell, out);
    return out;
  }

  /** The cheapest way to `to`, for all cells at once: what is still to pay, and the next cell. */
  plan(to: number, price: (cell: number) => number): { cost: Float64Array; next: Int32Array } {
    const cost = new Float64Array(this.open.length).fill(Infinity);
    const next = new Int32Array(this.open.length).fill(-1);
    const todo = new Set([to]);
    cost[to] = 0;
    while (todo.size > 0) {
      let c = -1;
      for (const x of todo) if (c < 0 || cost[x]! < cost[c]!) c = x;
      todo.delete(c);
      for (const from of this.around(c)) {
        const sum = cost[c]! + price(c);
        if (sum >= cost[from]! || price(from) === Infinity) continue;
        cost[from] = sum;
        next[from] = c;
        todo.add(from);
      }
    }
    return { cost, next };
  }
}

export class DarkPlace implements Place {
  private readonly people: Person[] = [];
  private depth = 0;
  private cave: Cave;
  private hunters: Hunter[] = [];
  private crystals: Crystal[] = [];
  private ember: Crystal | null = null;
  private emberAt = Infinity;
  private waves: Wave[] = [];
  private got = 0;
  private fuel: number;
  /** The floor gives way. */
  private nextAt: number;
  private falling = false;
  private over_ = false;
  private now: number;
  private serial = 0;
  /** What everybody was told last, by part. */
  private readonly told = new Map<string, string>();
  private made = new Set<Person>();
  private hopped: ReturnType<Place["hops"]> = [];

  constructor(
    private readonly rules: DarkRules,
    private readonly o: PlaceOptions
  ) {
    this.now = o.now;
    this.nextAt = o.startsAt ?? o.now;
    this.fuel = rules.cave.fire * 1000;
    this.cave = this.dig(o.now);
  }

  private get kind(): ReturnType<typeof cave> {
    return cave(this.rules.cave, this.depth, Math.max(1, this.people.length));
  }

  /** A new cave, with everybody at the fire. */
  private dig(t: number): Cave {
    this.cave = new Cave(this.kind.size, this.o.random);
    Object.assign(this, { waves: [], hunters: [], crystals: [], ember: null, got: 0, falling: false });
    for (const p of this.people) this.toFire(p, t, t + (this.depth === 0 ? 0 : 350));
    this.addCrystals(this.kind.need + 3);
    this.emberAt = this.kind.ember ? t + 3000 : Infinity;
    return this.cave;
  }

  private cell(w: { x: number; y: number }): number {
    return w.y * this.cave.n + w.x;
  }
  private at(cell: number): { x: number; y: number } {
    return { x: cell % this.cave.n, y: Math.floor(cell / this.cave.n) };
  }
  private pick<T>(list: readonly T[]): T | undefined {
    return list[this.cave.int(list.length)];
  }

  // ---- people --------------------------------------------------------------------------------------

  enter(ref: GuestRef, now: number): void {
    const color = [0, 1, 2, 3].find((c) => !this.people.some((p) => p.color === c)) ?? 0;
    const p: Person = { ref, color, x: 0, y: 0, dir: 0, want: 0, at: now, step: H.walkMs, past: [], carry: 0, outUntil: 0, brightUntil: 0, callAt: 0, points: 0 };
    this.people.push(p);
    this.toFire(p, now, 0);
  }

  away(ref: GuestRef, now: number): void {
    const p = this.person(ref);
    if (p) this.turned(p, 0, now);
  }

  leave(ref: GuestRef): void {
    const p = this.person(ref);
    if (!p) return;
    this.drop(p);
    this.people.splice(this.people.indexOf(p), 1);
  }

  private person(ref: GuestRef): Person | undefined {
    return this.people.find((p) => p.ref === ref);
  }

  /** Each of them has a side of the fire. */
  private toFire(p: Person, t: number, outUntil: number): void {
    const c = (this.cave.n - 1) / 2;
    Object.assign(p, { x: c + [-1, 1, 0, 0][p.color]!, y: c + [0, 0, -1, 1][p.color]!, dir: 0, want: 0, at: t, step: H.walkMs, carry: 0, outUntil, brightUntil: 0, past: [] });
    this.remember(p, t);
    this.see(p);
  }

  private remember(w: Mover, t: number): void {
    w.past.push({ x: w.x, y: w.y, dir: w.dir, want: w.want, at: w.at, step: w.step, t });
    while (w.past.length > 1 && w.past[1]!.t < t - PAST_MS) w.past.shift();
  }

  private was(w: Mover, t: number): Past {
    for (let i = w.past.length - 1; i > 0; i--) if (w.past[i]!.t <= t) return w.past[i]!;
    return w.past[0]!;
  }

  /** They turned at `t`, and we hear of it now. */
  private turned(p: Person, want: Dir, t: number): void {
    const then = this.was(p, t);
    const { t: _, ...walker } = then;
    p.past = p.past.filter((s) => s.t <= t);
    Object.assign(p, walker);
    this.walkOn(p, t);
    press(p, want, t, this.cave.free);
    this.remember(p, t);
    this.walkOn(p, this.now);
  }

  private walkOn(p: Person, t: number): void {
    if (p.outUntil > t) return;
    walk(p, t, this.cave.free, () => this.enterCell(p), (at) => this.remember(p, at));
  }

  private enterCell(p: Person): void {
    this.see(p);
    const cell = this.cell(p);
    const i = this.crystals.findIndex((k) => this.cell(k) === cell);
    if (i >= 0 && p.carry < H.mostCarried) {
      this.crystals.splice(i, 1);
      p.carry++;
    }
    if (this.ember && this.cell(this.ember) === cell) this.shine(p);
    if (p.brightUntil <= this.now) this.sound(cell, STEPS_HEARD + p.carry);
    const c = (this.cave.n - 1) / 2;
    if (p.carry > 0 && Math.abs(p.x - c) <= H.home && Math.abs(p.y - c) <= H.home) this.bring(p);
    p.step = stepOf(p.carry);
  }

  private bring(p: Person): void {
    const n = p.carry;
    p.carry = 0;
    this.hopped.push({ ref: p.ref, height: Math.min(1, 0.2 + n * 0.1), ms: 700, turns: n > 4 ? 1 : 0 });
    if (this.depth === 0) return this.addCrystals(n);
    this.score(p, (this.depth * n * (n + 1)) / 2);
    this.fuel = Math.min(this.rules.cave.fire * 1000, this.fuel + (n * CRYSTAL_MS) / Math.sqrt(this.people.length));
    this.got += n;
    this.addCrystals(n);
  }

  private score(p: Person, points: number): void {
    p.points += points;
    this.made.add(p);
  }

  private drop(p: Person): void {
    const way = this.cave.wayTo(this.cell(p));
    const near = [...way.keys()].filter((c) => way[c]! < 6 && !this.crystals.some((k) => this.cell(k) === c)).sort((a, b) => way[a]! - way[b]!);
    for (let i = 0; i < p.carry; i++) this.crystals.push({ ...this.at(near[i]!), known: true });
    p.carry = 0;
  }

  /** The hunters run from them, and are gone for a while when they are touched. */
  private shine(p: Person): void {
    this.ember = null;
    this.emberAt = this.now + EMBER_AGAIN_MS;
    p.brightUntil = this.now + H.brightMs;
    for (const h of this.hunters) this.flee(h);
  }

  // ---- light and sound -------------------------------------------------------------------------------

  /** What they see without any sound. A little more is known to their screen: it is needed to walk on. */
  private see(p: Person): void {
    const way = this.cave.wayTo(this.cell(p));
    this.light((c) => way[c]! <= H.sight + 2, (c) => way[c]! <= H.sight);
  }

  private light(ways: (c: number) => boolean, things = ways): void {
    for (const c of this.cave.open.keys()) if (this.cave.open[c] && ways(c)) this.cave.known[c] = true;
    for (const k of [...this.crystals, ...(this.ember ? [this.ember] : [])]) if (things(this.cell(k))) k.known = true;
  }

  private sound(from: number, heard: number): void {
    const way = this.cave.wayTo(from);
    for (const h of this.hunters) if (way[this.cell(h)]! <= heard && !this.scared()) this.hunt(h, from);
  }

  private wave(from: number, at: number, reach: number, by: GuestRef | null): void {
    this.waves.push({ id: ++this.serial, from, at, reach, by });
    if (!by) return;
    const way = this.cave.wayTo(from);
    this.light((c) => way[c]! <= reach);
  }

  /** Near somebody, or in the light of a wave. */
  private isLit(h: Hunter, t: number): boolean {
    const cell = this.cell(h);
    return (
      this.people.some((p) => this.cave.wayTo(this.cell(p))[cell]! <= H.glow) ||
      this.waves.some((w) => {
        const d = this.cave.wayTo(w.from)[cell]!;
        const age = t - w.at - d * H.waveMs;
        return d <= w.reach && age >= 0 && age < H.glowMs;
      })
    );
  }

  /** Lit, and near enough to somebody to be on their screen. */
  private isSeen(h: Hunter, t: number): boolean {
    return this.people.some((p) => Math.hypot(p.x - h.x, p.y - h.y) <= H.view) && this.isLit(h, t);
  }

  // ---- the hunters -----------------------------------------------------------------------------------

  private addHunter(t: number): void {
    const { fromFire } = this.cave;
    const away = (c: number): number => Math.min(fromFire[c]!, ...this.people.map((p) => this.cave.wayTo(c)[this.cell(p)]!), ...this.hunters.map((h) => 4 + this.cave.wayTo(c)[this.cell(h)]!));
    const cells = [...fromFire.keys()].filter((c) => fromFire[c]! < FAR).sort((a, b) => away(b) - away(a));
    const h: Hunter = { id: ++this.serial, ...this.at(cells[this.cave.int(4)]!), dir: 0, want: 0, at: t, step: this.kind.roamMs, past: [], route: [], hunts: false, lit: false, waitUntil: t + 1200, growlAt: t + 2500 + this.o.random() * 2500, goneUntil: 0 };
    this.remember(h, t);
    this.hunters.push(h);
  }

  private scared(): boolean {
    return this.people.some((p) => p.brightUntil > this.now);
  }

  /** Off to `goal`, by a way of its own. `onward`: how much it dislikes to go on the way it goes. */
  private send(h: Hunter, goal: number, step: number, price: (cell: number) => number, onward = 0): void {
    const { cost, next } = this.cave.plan(goal, (c) => (this.cave.fromFire[c]! <= SAFE ? Infinity : price(c)));
    const here = this.cell(h);
    const there = h.dir === 0 ? here : here + DX[h.dir] + DY[h.dir] * this.cave.n;
    if (h.dir !== 0) {
      const done = Math.min(1, Math.max(0, (this.now - h.at) / h.step));
      if (cost[here]! + done < cost[there]! + 1 - done + onward) {
        Object.assign(h, { ...this.at(there), dir: back(h.dir), at: this.now - (1 - done) * step, step });
        this.remember(h, this.now);
      } else if (h.step !== step) {
        Object.assign(h, { at: this.now - done * step, step });
        this.remember(h, this.now);
      }
    }
    h.route = [];
    for (let c = next[h.dir === 0 ? here : here === this.cell(h) ? there : here]!; c >= 0; c = next[c]!) h.route.push(c);
    h.step = step;
    h.waitUntil = 0;
  }

  /** It heard something there. */
  private hunt(h: Hunter, goal: number): void {
    if (h.goneUntil > this.now || this.cave.fromFire[goal]! <= SAFE) return;
    h.hunts = true;
    this.send(h, goal, this.kind.huntMs, () => 1);
  }

  /**
   * They saw it, and now they don't: it takes another way to them. Not the way it was going, if there is
   * one, not through the light, and not where another one comes from already.
   */
  private slip(h: Hunter): void {
    const way = this.cave.wayTo(this.cell(h));
    const p = this.people.filter((x) => this.cave.fromFire[this.cell(x)]! > SAFE).sort((a, b) => way[this.cell(a)]! - way[this.cell(b)]!)[0];
    if (!p || way[this.cell(p)]! > CALL_HEARD) return;
    let goal = this.cell(p);
    // Where they are going, now and then.
    for (let i = this.cave.int(4); i > 0 && p.dir !== 0; i--) {
      const on = goal + DX[p.dir] + DY[p.dir] * this.cave.n;
      if (!this.cave.open[on] || this.cave.fromFire[on]! <= SAFE) break;
      goal = on;
    }
    const taken = new Set(this.hunters.flatMap((o) => (o === h ? [] : o.route)));
    const near = this.cave.wayTo(this.cell(p));
    h.hunts = true;
    this.send(h, goal, this.kind.huntMs, (c) => 1 + this.o.random() * 1.2 + (near[c]! <= H.sight && c !== goal ? 1.5 : 0) + (taken.has(c) ? 1.5 : 0), 4 + this.o.random() * 10);
  }

  private flee(h: Hunter): void {
    const bright = this.people.find((p) => p.brightUntil > this.now);
    if (!bright || h.goneUntil > this.now) return;
    const way = this.cave.wayTo(this.cell(bright));
    const from = this.cave.wayTo(this.cell(h));
    const goal = [...way.keys()].filter((c) => way[c]! < FAR && this.cave.fromFire[c]! > SAFE).sort((a, b) => way[b]! - from[b]! * 0.5 - (way[a]! - from[a]! * 0.5))[0]!;
    h.hunts = false;
    this.send(h, goal, this.kind.roamMs, (c) => 1 + 12 / (1 + way[c]!));
  }

  /** Nothing to do: around where people are, but not beside the fire. */
  private roam(h: Hunter): void {
    if (this.scared()) return this.flee(h);
    const p = this.pick(this.people);
    const way = p && this.cave.wayTo(this.cell(p));
    const { fromFire } = this.cave;
    const goal = this.pick([...fromFire.keys()].filter((c) => fromFire[c]! > SAFE + 2 && fromFire[c]! < FAR && c !== this.cell(h) && (!way || (way[c]! >= 3 && way[c]! <= 8))));
    h.hunts = false;
    if (goal !== undefined) this.send(h, goal, this.kind.roamMs, () => 1 + this.o.random());
  }

  private prowl(h: Hunter, t: number): void {
    if (h.goneUntil > 0) {
      if (t < h.goneUntil) return;
      this.hunters.splice(this.hunters.indexOf(h), 1);
      return this.addHunter(t);
    }
    if (t >= h.growlAt) {
      this.wave(this.cell(h), t, GROWL_REACH, null);
      h.growlAt = t + 4000 + this.o.random() * 3500;
    }
    if (h.dir !== 0 && t >= h.at + h.step) {
      Object.assign(h, { x: h.x + DX[h.dir], y: h.y + DY[h.dir], at: h.at + h.step, dir: 0 });
      // It got there, and stops to listen.
      if (h.route.length === 0) h.waitUntil = t + LISTEN_MS;
      this.remember(h, h.at);
    }
    if (h.dir === 0 && h.route.length === 0 && t >= h.waitUntil) this.roam(h);
    const on = h.dir === 0 ? h.route.shift() : undefined;
    if (on !== undefined) {
      const to = this.at(on);
      h.dir = DIRS.find((d) => h.x + DX[d] === to.x && h.y + DY[d] === to.y) ?? 0;
      h.at = Math.max(h.at, t - SLICE_MS);
      this.remember(h, h.at);
    }
    const lit = this.isSeen(h, t);
    if (h.lit && !lit && !this.scared()) this.slip(h);
    h.lit = lit;
  }

  /** Who touched whom, a moment ago. */
  private judge(t: number): void {
    for (const p of this.people) {
      if (p.outUntil > t || p.past[0]!.t > t) continue;
      const a = placeOf(this.was(p, t), t);
      for (const h of this.hunters) {
        if (h.goneUntil > 0) continue;
        const b = placeOf(this.was(h, t), t);
        if (Math.hypot(a.x - b.x, a.y - b.y) >= TOUCH) continue;
        if (p.brightUntil > t) {
          h.goneUntil = this.now + 5000;
          this.score(p, 5 * this.depth);
        } else {
          this.drop(p);
          this.toFire(p, this.now, this.now + H.outMs);
          if (this.depth > 0) this.fuel -= CAUGHT_MS / Math.sqrt(this.people.length);
          Object.assign(h, { route: [], hunts: false, waitUntil: this.now + 1500 });
          break;
        }
      }
    }
  }

  // ---- time ----------------------------------------------------------------------------------------

  private addCrystals(count: number): void {
    const { fromFire } = this.cave;
    const cells = [...fromFire.keys()].filter((c) => fromFire[c]! > SAFE + 1 && fromFire[c]! < FAR);
    for (let i = 0; i < count; i++) {
      const far = (c: number): number => Math.min(7, ...[...this.crystals, ...this.people].map((o) => this.cave.wayTo(c)[this.cell(o)]!));
      // The first two are close, so that everybody finds one at once.
      const from = this.got === 0 && this.crystals.length < 2 ? cells.filter((c) => fromFire[c]! <= 6) : cells;
      const c = Array.from({ length: 10 }, () => this.pick(from)!).sort((a, b) => far(b) - far(a))[0]!;
      this.crystals.push({ ...this.at(c), known: false });
    }
  }

  /** The fire flares up, and shows all of the cave once. */
  private deeper(t: number): void {
    this.falling = true;
    this.nextAt = t + H.flareMs;
    this.cave.known.fill(true);
    this.hunters = [];
    for (const p of this.people) Object.assign(p, { outUntil: this.nextAt, dir: 0, want: 0, carry: 0, brightUntil: 0 });
  }

  tick(now: number): void {
    while (this.now < now && !this.over_) {
      const t = Math.min(now, this.now + SLICE_MS);
      if (this.depth > 0 && this.nextAt === Infinity) this.fuel -= (t - this.now) * this.kind.burns;
      this.now = t;
      if (t >= this.nextAt) {
        if (this.depth > 0) this.fuel = Math.min(this.rules.cave.fire * 1000, this.fuel + DEEPER_MS);
        this.depth++;
        this.nextAt = Infinity;
        this.dig(t);
      } else if (this.nextAt - t < H.flareMs) {
        // The way down, also out of the cave to warm up in.
        if (!this.falling) this.deeper(this.nextAt - H.flareMs);
        continue;
      }
      for (const p of this.people) this.walkOn(p, t);
      if (this.hunters.length < this.kind.hunters) this.addHunter(t);
      for (const h of [...this.hunters]) this.prowl(h, t);
      this.judge(t - JUDGE_MS);
      if (t >= this.emberAt && !this.ember) this.lightEmber();
      this.waves = this.waves.filter((w) => t - w.at < w.reach * H.waveMs + H.glowMs);
      if (this.fuel <= 0) this.end();
      else if (this.depth > 0 && this.got >= this.kind.need) this.deeper(t);
    }
    this.now = Math.max(this.now, now);
  }

  private lightEmber(): void {
    const { fromFire } = this.cave;
    const far = Math.max(...fromFire.filter((d) => d < FAR));
    const cell = this.pick([...fromFire.keys()].filter((c) => fromFire[c]! < FAR && fromFire[c]! > far * 0.45 && !this.crystals.some((k) => this.cell(k) === c)))!;
    this.ember = { ...this.at(cell), known: false };
  }

  private end(): void {
    this.fuel = 0;
    this.over_ = true;
    for (const p of this.people) Object.assign(p, { dir: 0, want: 0, at: this.now });
  }

  over(): boolean {
    return this.over_;
  }

  move(ref: GuestRef, fn: string, args: unknown, now: number): MoveRefusal | null {
    const p = this.person(ref);
    if (!p || this.over_) return "not-now";
    this.tick(now);
    const a = wholeArgs(args, fn === "dark.walk" ? { dir: 5, t: Number.MAX_SAFE_INTEGER } : { t: Number.MAX_SAFE_INTEGER });
    if (!a) return "not-allowed";
    const t = Math.min(now, Math.max(a.t!, now - LATE_MS, p.past[0]!.t));
    if (p.outUntil > t || this.over_) return "not-now";
    if (fn === "dark.walk") {
      this.turned(p, a.dir as Dir, t);
      return null;
    }
    if (t < p.callAt) return "not-now";
    p.callAt = t + H.callRestMs - 100;
    const from = this.cell(this.was(p, t));
    this.wave(from, t, H.callReach, ref);
    this.sound(from, CALL_HEARD);
    return null;
  }

  // ---- what they are shown -----------------------------------------------------------------------------

  /** "." known, "?" the way goes on there, "#" a wall, or something nobody knows about yet. */
  private map(): string {
    const { n, known, open } = this.cave;
    return known.map((yes, c) => (yes && open[c] ? "." : open[c] && (known[c - n] || known[c + 1] || known[c + n] || known[c - 1]) ? "?" : "#")).join("");
  }

  private wire({ x, y, dir, want, at, step }: Walker): Walker {
    return { x, y, dir, want, at: Math.round(at), step };
  }

  private parts(): Record<string, unknown> {
    const c = (this.cave.n - 1) / 2;
    const { need } = this.kind;
    const burns = this.depth > 0 && this.nextAt === Infinity && !this.over_ ? this.kind.burns : 0;
    return {
      depth: this.depth,
      size: this.cave.n,
      map: this.map(),
      fire: { x: c, y: c },
      // As it was at `at`. It burns down `burns` times as fast as the clock goes.
      fuel: { ms: Math.round(this.fuel + (this.now - this.o.now) * burns), at: this.o.now, burns, most: this.rules.cave.fire * 1000 },
      need,
      got: Math.min(need, this.got),
      nextAt: this.nextAt === Infinity ? 0 : this.nextAt,
      crystals: this.crystals.filter((k) => k.known).map(({ x, y }) => ({ x, y })),
      ember: this.ember?.known ? { x: this.ember.x, y: this.ember.y } : null,
      people: this.people.map((p) => ({ ref: p.ref, color: p.color, ...this.wire(p), carry: p.carry, out: p.outUntil > this.now ? p.outUntil : 0, bright: p.brightUntil > this.now ? p.brightUntil : 0, near: this.near(p) })),
      hunters: this.hunters.flatMap((h) => (h.goneUntil > 0 || !(this.over_ || this.isLit(h, this.now)) ? [] : [{ id: h.id, ...this.wire(h), want: this.after(h), hunts: h.hunts }])),
      waves: this.waves.map((w) => ({ id: w.id, ...this.at(w.from), at: w.at, reach: w.reach, by: w.by })),
      over: this.over_,
    };
  }

  /** Where it goes after the next cell, so that it does not stop on their screens. */
  private after(h: Hunter): Dir {
    const [a, b] = [h.dir === 0 ? this.cell(h) : this.cell(h) + DX[h.dir] + DY[h.dir] * this.cave.n, h.route[0]];
    return DIRS.find((d) => b !== undefined && a + DX[d] + DY[d] * this.cave.n === b) ?? 0;
  }

  /** How close the nearest hunter is, in steps. Felt, not seen. */
  private near(p: Person): number {
    const way = this.cave.wayTo(this.cell(p));
    return Math.min(9, ...this.hunters.filter((h) => h.goneUntil === 0).map((h) => way[this.cell(h)]!));
  }

  view(now: number): Record<string, unknown> {
    this.tick(now);
    return { now: this.now, startsAt: this.o.startsAt ?? 0, ...this.parts() };
  }

  /** The parts that are not as they were. */
  news(): Record<string, unknown> | null {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(this.parts())) {
      const text = JSON.stringify(v);
      if (this.told.get(k) === text) continue;
      this.told.set(k, text);
      out[k] = v;
    }
    return Object.keys(out).length > 0 ? { now: this.now, ...out } : null;
  }

  runs(): { ref: GuestRef; points: number; run: unknown }[] {
    const out = [...this.made].map(({ ref, points }) => ({ ref, points, run: null }));
    this.made.clear();
    return out;
  }

  hops(): ReturnType<Place["hops"]> {
    return this.hopped.splice(0);
  }
}

const oddSize = (v: unknown): string | null => whole(13, 27)(v) ?? ((v as number) % 2 === 1 ? null : "must be odd");

export const darkKind: PlaceKind = {
  capability: "game.dark",
  calls: ["dark.walk", "dark.call"],
  parts: ["cave"],
  place: { most: 4, rooms: { count: 3, everyMs: 60_000 } },
  problems: (rules) => fieldProblems("rules.cave", rules.cave, { size: oddSize, hunters: whole(1, 6), fire: whole(20, 120) }),
  open: (rules, o) => new DarkPlace(rules as unknown as DarkRules, o),
};
