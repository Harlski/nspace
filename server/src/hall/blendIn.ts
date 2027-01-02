/**
 * Blend In: a square where everybody walks alike. Alone one looks for the one who does not: they stop, turn back,
 * jump too high. The first squares say what it is, all the others where to look, and after each one it is shown
 * again. With others everybody is in the crowd: there are tiles to stand on, and for each of them one lifts
 * the hat, which nobody but a player does. Whoever sees it can point at them.
 */
import { ODD, planSquare, type Odd, type Way } from "./crowdPlan.js";
import { NOWHERE_LAYOUT } from "./crossfire.js";
import type { GameMaker, GameSetup } from "./game.js";
import { seeded, type Rng } from "./random.js";
import type { Tile } from "./rooms.js";
import { WAYS, isDir, type Dir } from "./shared/hops.js";
import { BEAT_MS, HAT, SQUARE, STAND, after, isFree, read, strange } from "./shared/crowd.js";
import { World, type Person } from "./world.js";

/** Beats are decided so long before they come, so that everybody has them in time. */
const AHEAD_MS = 330;
/** Alone nobody can change them, so they are told earlier. */
const AHEAD_ALONE_MS = 900;
/** Beats that are told again and again. */
const TOLD = 6;
/** Alone: wrong guesses until it is over. No time left counts as one. */
export const GUESSES = 3;
const FIRST_MS = 900;
export const FOUND_POINTS = 100;
/** So many squares say what gives them away. All the others say where to look: at the way they take, or at how they hop. */
export const NAMED = 3;
/** The ones that are hard to see do not come before this square. */
export const FINE_FROM = 6;
/** After each square: a moment of quiet and back in time, then what they did once more, and a moment to look at it. */
const QUIET_MS = 850;
const LOOK_MS = 450;
/** Whoever has seen enough can go on after this. */
const ENOUGH_MS = 900;
/** With others. */
/** Everybody stands still, and each one sees who they are. */
export const SHOWN_BEATS = 4;
/** Beats on the tile, the last one with the hat in the hand. */
export const STAY = 3;
/** So long somebody else can stand on it before there is another one. */
const WAITS = 6;
export const PLACE_POINTS = 100;
export const RIGHT_POINTS = 150;
const UNMASKED_MS = 3000;
const POINT_AGAIN_MS = 4000;

/** Can be seen from the other side of the square, at once. */
const PLAIN: readonly Odd[] = ["stops", "back", "high", "spin", "hat"];
const MORE: readonly Odd[] = ["zigzag", "far", "circle"];
const FINE: readonly Odd[] = ["late", "backwards"];
/** Which of them is about the way they take. The others are about how they hop. */
export const ABOUT_WAY: readonly Odd[] = ["stops", "back", "zigzag", "circle"];

/** `every`: beats from one time to the next. `ms`: time to find them. */
export const squareOf = (level: number): { n: number; every: number; ms: number } => ({
  n: Math.min(18, 6 + level),
  every: level < NAMED ? 3 : level < 9 ? 4 : 5,
  ms: Math.max(14_000, 25_000 - level * 1000),
});

/** The plain ones first, then each of the others once, and then any that was not there just now. */
export function* oddOnes(rng: Rng): Generator<Odd, never> {
  const plain = rng.shuffle(PLAIN);
  const next = rng.shuffle([...plain.slice(NAMED), ...MORE]);
  const last = [...plain.slice(0, NAMED), ...next.slice(0, FINE_FROM - NAMED), ...rng.shuffle([...next.slice(FINE_FROM - NAMED), ...FINE])];
  yield* last;
  for (;;) {
    const odd = rng.pick(ODD.filter((o) => !last.slice(-4).includes(o)));
    last.push(odd);
    yield odd;
  }
}

type Walker = {
  id: number;
  /** Before the first beat that is told, and which way they look then. */
  at: Tile;
  face: Dir;
  now: Tile;
  dir: Dir;
  did: string;
  /** Alone: all they will do in this square. */
  plan: Way | null;
  /** With others: tiles to go and beats to stand, and of whom it is the body. */
  goes: number;
  stands: number;
  of: string | null;
};
/** `mask`: everybody sees them there, `found` when somebody was right about them. */
type Hider = { want: Dir | null; place: Tile | null; on: number; /** Beats before a tile that somebody else does not leave. */ waits: number; /** When the hat goes up, and it counts. */ due: number; got: number; pointsFrom: number; mask: { w: number; until: number; found: boolean } | null; found: { by: string; at: number } | null; way: Tile[] };
/** What is shown again: `n` beats from this one on, `slow` times as long as they were. */
type Solved = { at: number; w: number; right: boolean; odd: Odd; from: number; n: number; slow: number; until: number };

class BlendIn extends World {
  /** With others it takes so long. */
  private readonly lasts = 1000 * this.rule("blend-in", "time");
  private walkers: Walker[] = [];
  private beats = 0;
  /** When beat 0 of this square was. */
  private zero = FIRST_MS;
  private level = 0;
  private until = 0;
  private wrong = 0;
  private odd: Odd = "stops";
  /** Who it is. */
  private culprit = 0;
  private solved: Solved | null = null;
  private readonly odds: Generator<Odd, never>;
  private readonly guesses: Array<{ w: number; at: number; right: boolean; by: string }> = [];
  private readonly found: Array<{ odd: Odd; at: Tile; did: string; found: boolean }> = [];
  private readonly hiders = new Map<string, Hider>();
  private nextId = 1;

  constructor(setup: GameSetup) {
    super(setup);
    this.odds = oddOnes(seeded(`${setup.seed}:odd`));
    this.enter(() => ({ x: 0, z: 0 }));
    if (this.together) this.gather();
    else this.fill();
  }

  protected hopTo(): null {
    return null;
  }
  /** Nobody is told where the others are. */
  protected shows(): boolean {
    return false;
  }
  /** Before it begins everybody is there as themselves, and there is no crowd. */
  protected waitsOn(): Tile[] {
    return Array.from({ length: SQUARE * SQUARE }, (_, i) => ({ x: i % SQUARE, z: Math.floor(i / SQUARE) })).filter((t) => isFree(t.x, t.z));
  }
  protected waitLook(): object {
    return { ...this.look(null, 0), crowd: [], unmasked: [] };
  }

  /* ---------------- alone: the next square ---------------- */

  /** Everybody's way is known before it begins. It is the same for everybody who gets this square, however long the last one took them. */
  private fill(): void {
    const { n, every, ms } = squareOf(this.level);
    this.odd = this.odds.next().value;
    const beats = Math.ceil((ms + AHEAD_ALONE_MS) / BEAT_MS) + 8;
    const plan = planSquare(seeded(`${this.setup.seed}:${this.level}`), { n, odd: this.odd, every, beats });
    this.walkers = plan.ways.map((way) => ({ id: this.nextId++, at: way.at, face: way.dir, now: way.at, dir: way.dir, did: "", plan: way, goes: 0, stands: 0, of: null }));
    this.culprit = this.walkers[plan.odd]!.id;
    this.until = this.zero + ms;
  }

  private step(): void {
    if (this.together) this.mingle();
    else for (const w of this.walkers) this.moves(w, w.plan!.did[this.beats] ?? STAND);
    this.beats++;
    this.say();
  }
  private moves(w: Walker, did: string): void {
    w.did += did;
    w.now = after(w.now, did);
    if (w.did.length <= TOLD) return;
    const first = w.did[0]!;
    w.at = after(w.at, first);
    w.face = read(first)?.dir ?? w.face;
    w.did = w.did.slice(1);
  }

  protected prepare(t: number): void {
    for (const [a, h] of this.hiders) if (h.due && t >= h.due) this.reached(a, h);
    const ahead = this.together ? AHEAD_MS : AHEAD_ALONE_MS;
    while (!this.solved && t >= this.zero + this.beats * BEAT_MS - ahead) this.step();
  }

  /* ---------------- alone: looking for them ---------------- */

  protected does(p: Person, msg: Record<string, unknown>, at: number): void {
    const h = this.hiders.get(p.address);
    if (msg.a === "want" && h) {
      h.want = isDir(msg.d) ? msg.d : null;
      return;
    }
    if (msg.a === "on" && this.solved && !h) {
      this.solved.until = Math.min(this.solved.until, Math.max(at, this.solved.at + ENOUGH_MS));
      return;
    }
    if (msg.a !== "point" || at < this.zero) return;
    const w = this.walkers.find((k) => k.id === msg.w);
    if (!w || w.of === p.address) return;
    if (h) this.pointAt(p, h, w, at);
    else if (!this.solved) this.guess(p, w, at);
  }

  private guess(p: Person, w: Walker, at: number): void {
    if (this.guesses.some((g) => g.w === w.id)) return;
    const right = w.id === this.culprit;
    this.guesses.push({ w: w.id, at, right, by: p.address });
    if (right) {
      p.steps++;
      // Whoever sees it at once gets as much again.
      this.gain(p, FOUND_POINTS + Math.round((FOUND_POINTS * Math.max(0, this.until - at)) / squareOf(this.level).ms));
      this.reveal(at, true);
    } else {
      this.wrong++;
      if (this.wrong >= GUESSES) this.reveal(at, false);
    }
    this.say();
  }

  /** Now they are told who it was, and see it again: the last beats in which it can be seen best. */
  private reveal(at: number, right: boolean): void {
    const way = this.walkers.find((k) => k.id === this.culprit)!.plan!;
    const n = this.odd === "circle" ? 8 : 6;
    const now = Math.floor((at - this.zero) / BEAT_MS);
    const beats = strange(way.did);
    const seen = (from: number): number => beats.filter((b) => b >= from && b < from + n).length * 10 - Math.abs(now - n + 1 - from);
    let from = Math.max(0, now - n + 1);
    for (let k = Math.max(0, now - n - 2); k <= now; k++) if (seen(k) > seen(from)) from = k;
    const slow = this.level < NAMED ? 1.4 : 1.1;
    this.solved = { at: Math.round(at), w: this.culprit, right, odd: this.odd, from, n, slow, until: Math.round(at + QUIET_MS + n * BEAT_MS * slow + LOOK_MS) };
    const last = Math.max(from + n, now + 1);
    this.found.push({ odd: this.odd, at: placeAt(way, last - 14), did: way.did.slice(Math.max(0, last - 14), last), found: right });
    this.say();
  }

  /* ---------------- with others: in the crowd ---------------- */

  private gather(): void {
    const { rng } = this;
    // As long as they look who they are it does not run.
    this.until = FIRST_MS + SHOWN_BEATS * BEAT_MS + this.lasts;
    const tiles: Tile[] = [];
    for (let x = 0; x < SQUARE; x++) for (let z = 0; z < SQUARE; z++) if (isFree(x, z)) tiles.push({ x, z });
    this.walkers = rng.shuffle(tiles).slice(0, this.rule("blend-in", "crowd") + this.setup.players.length).map((at) => {
      const dir = rng.int(4) as Dir;
      return { id: this.nextId++, at, face: dir, now: at, dir, did: "", plan: null, goes: 1 + rng.int(4), stands: rng.int(3), of: null };
    });
    const bodies = rng.shuffle(this.walkers);
    this.setup.players.forEach((a, i) => {
      bodies[i]!.of = a;
      this.hiders.set(a, { want: null, place: this.somewhere(bodies[i]!.now), on: 0, waits: 0, due: 0, got: 0, pointsFrom: 0, mask: null, found: null, way: [] });
    });
  }

  private can(w: Walker, dir: Dir): boolean {
    const [x, z] = [w.now.x + WAYS[dir]!.x, w.now.z + WAYS[dir]!.z];
    return isFree(x, z) && !this.walkers.some((k) => k !== w && k.now.x === x && k.now.z === z);
  }
  private turn(w: Walker): void {
    const free = [1, 3, 0].map((by) => ((w.dir + by) % 4) as Dir).filter((d) => this.can(w, d));
    w.dir = free.length ? this.rng.pick(free) : (((w.dir + 2) % 4) as Dir);
  }

  /** What one of the crowd does on this beat: some tiles straight on, a rest, a turn. Never anything with the hat. */
  private dance(w: Walker): string {
    const { rng } = this;
    if (w.stands > 0) {
      if (--w.stands === 0) {
        w.goes = 3 + rng.int(4);
        this.turn(w);
      }
      return STAND;
    }
    if (!this.can(w, w.dir)) {
      w.stands = 1 + rng.int(3);
      return STAND;
    }
    if (--w.goes <= 0) w.stands = 2 + rng.int(3);
    return String(w.dir);
  }

  /** What the player in it wants. */
  private follow(w: Walker, h: Hider): string {
    const there = h.place && w.now.x === h.place.x && w.now.z === h.place.z;
    if (there && h.want === null) {
      if (++h.on !== STAY) return STAND;
      h.due = this.zero + this.beats * BEAT_MS;
      return HAT;
    }
    h.on = 0;
    if (h.want === null) return STAND;
    if (!this.can(w, h.want)) {
      // Whoever rests there goes on sooner.
      const to = after(w.now, String(h.want));
      const other = this.walkers.find((k) => !k.of && k.now.x === to.x && k.now.z === to.z);
      if (other) other.stands = Math.min(other.stands, 1);
      // A player who does nothing any more does not have to go, so the place does.
      if (h.place && to.x === h.place.x && to.z === h.place.z && ++h.waits >= WAITS) [h.place, h.waits] = [this.somewhere(w.now), 0];
      return STAND;
    }
    h.waits = 0;
    w.dir = h.want;
    return String(h.want);
  }

  private mingle(): void {
    const still = this.beats < SHOWN_BEATS;
    for (const w of this.walkers) {
      const h = w.of ? this.hiders.get(w.of) : undefined;
      this.moves(w, still ? STAND : h ? this.follow(w, h) : this.dance(w));
      h?.way.push(w.now);
    }
  }

  private reached(address: string, h: Hider): void {
    const p = this.people.get(address)!;
    h.on = h.due = 0;
    h.got++;
    h.place = this.somewhere(h.place!);
    p.steps++;
    this.gain(p, PLACE_POINTS);
    this.say();
  }

  /** Some way off but never all across the square, and not next to where somebody else has to go. */
  private somewhere(not: Tile): Tile {
    const far = (a: Tile, b: Tile): number => Math.abs(a.x - b.x) + Math.abs(a.z - b.z);
    for (;;) {
      const at = { x: this.rng.int(SQUARE), z: this.rng.int(SQUARE) };
      if (isFree(at.x, at.z) && far(at, not) > 5 && far(at, not) < 13 && ![...this.hiders.values()].some((h) => h.place && far(at, h.place) < 2)) return at;
    }
  }

  private pointAt(p: Person, h: Hider, w: Walker, at: number): void {
    if (at < h.pointsFrom || at < this.zero + SHOWN_BEATS * BEAT_MS) return;
    // Somebody was faster, and it is nobody any more.
    if ([...this.hiders.values()].some((k) => k.mask?.found && k.mask.w === w.id && k.mask.until > at)) return;
    h.pointsFrom = at + POINT_AGAIN_MS;
    const other = w.of ? this.hiders.get(w.of) : undefined;
    this.guesses.push({ w: w.id, at, right: !!other, by: p.address });
    if (other) {
      this.gain(p, RIGHT_POINTS);
      other.mask = { w: w.id, until: at + UNMASKED_MS, found: true };
      other.found = { by: p.address, at };
      this.swap(w);
    } else h.mask = { w: this.walkers.find((k) => k.of === p.address)!.id, until: at + UNMASKED_MS, found: false };
    this.say();
  }

  /** Whoever was found goes on as somebody else. */
  private swap(w: Walker): void {
    const free = this.walkers.filter((k) => !k.of && Math.abs(k.now.x - w.now.x) + Math.abs(k.now.z - w.now.z) > 3);
    const to = free.length ? this.rng.pick(free) : null;
    if (!to) return;
    const h = this.hiders.get(w.of!)!;
    [h.want, h.on, h.due] = [null, 0, 0];
    to.of = w.of;
    w.of = null;
    w.stands = 2;
  }

  protected judge(t: number): void {
    if (this.together) {
      if (t >= this.until) this.end();
      return;
    }
    const [p] = this.active();
    if (!p) return;
    if (!this.solved) {
      if (t < this.until) return;
      this.wrong++;
      this.reveal(t, false);
    }
    if (t < this.solved!.until) return;
    if (this.wrong >= GUESSES) return this.beat(p, t);
    this.level++;
    this.solved = null;
    this.beats = 0;
    this.zero = Math.round(t + FIRST_MS);
    this.fill();
    this.say();
  }

  /* ---------------- what is told ---------------- */

  /** What gives them away: its name as long as they are learning, and then where to look. */
  private hint(): object {
    return this.level < NAMED ? { tells: this.odd } : { looks: ABOUT_WAY.includes(this.odd) ? "way" : "hop" };
  }

  protected look(address: string | null, t: number): object {
    const h = address ? this.hiders.get(address) : undefined;
    const { solved } = this;
    const last = solved ? Math.max(solved.from + solved.n, Math.floor((solved.at - this.zero) / BEAT_MS) + 1) : 0;
    return {
      zero: this.zero,
      first: solved ? solved.from : this.beats - (this.walkers[0]?.did.length ?? 0),
      crowd: this.walkers.map((w) => {
        if (!solved) return [w.id, w.at.x, w.at.z, w.did, w.face];
        const at = placeAt(w.plan!, solved.from);
        return [w.id, at.x, at.z, w.plan!.did.slice(solved.from, last), read(w.plan!.did[solved.from - 1] ?? "")?.dir ?? w.plan!.dir];
      }),
      level: this.level,
      until: this.until,
      wrong: this.wrong,
      solved,
      guesses: this.guesses.slice(-6),
      search: this.together ? this.lasts : squareOf(this.level).ms,
      ...(this.together ? {} : this.hint()),
      ...(h ? this.own(address!, h) : {}),
      // Everybody sees them for a moment.
      unmasked: [...this.hiders].flatMap(([a, { mask }]) => (mask && mask.until > t ? [{ a, ...mask }] : [])),
    };
  }
  /** Only for this player: who they are, where to go, and since when they have been there. */
  private own(address: string, h: Hider): object {
    const since = this.zero + (this.beats - h.on) * BEAT_MS;
    return {
      me: this.walkers.find((w) => w.of === address)?.id ?? 0, place: h.place, got: h.got, pointsFrom: h.pointsFrom, found: h.found,
      stays: h.on ? [since, since + (STAY - 1) * BEAT_MS] : null,
    };
  }

  protected farOf(): number {
    return this.level;
  }

  protected ending(): object {
    if (!this.together) return { found: this.found.slice(-6).map(({ odd, at, did, found }) => ({ odd, at: [at.x, at.z], did, found })) };
    return { ways: [...this.hiders].map(([a, h]) => ({ a, way: h.way.slice(-24).flatMap((k) => [k.x, k.z]) })) };
  }
}

/** Where they are before this beat. */
const placeAt = (way: Way, beat: number): Tile => [...way.did.slice(0, Math.max(0, beat))].reduce((at, d) => after(at, d), way.at);

export const blendIn: GameMaker = { layout: () => NOWHERE_LAYOUT, create: (setup) => new BlendIn(setup) };
