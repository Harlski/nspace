/**
 * Color Call: everybody walks on a floor of tiles. When the time is up nobody can move any more, and
 * the tiles that do not hold fall, with whoever stands on them. Every round says in its own way which
 * tiles hold:
 *
 * - `call`: the ones in the color that is asked for. The floor shows its colors, hides them, and only
 *   then is one of them called. There is time to choose, to see where others go, and to follow them.
 * - `memory`: the ones that light up for a moment at the start.
 * - `cracks`: the ones that do not crack shortly before the end.
 * - `luck`: nobody knows. Only with others.
 *
 * All rounds follow from the seed, so everybody who plays the same layout meets the same floor.
 */
import type { GameHost, GameMaker, GameResult, GameSetup, HallGame } from "./game.js";
import type { HallLayout, Tile } from "./rooms.js";
import { seeded, type Rng } from "./random.js";

export type RoundKind = "call" | "memory" | "cracks" | "luck";

/**
 * `look`: the floor shows something that is hidden again. `move`: choose a tile. `show`: nobody walks
 * any more, and the colors are back. `drop`: the floor falls. `back`: it is whole again.
 */
export type Step = "look" | "move" | "show" | "drop" | "back";

export type ColorCallView = {
  round: number;
  kind: RoundKind;
  step: Step;
  leftMs: number;
  totalMs: number;
  /** Which color holds, from 0, or -1 while it is not said yet. */
  call: number;
  /**
   * The floor, row by row. A digit is a color, `n` has none, `s` holds, `x` is cracked and `.` is
   * not there.
   */
  cells: string;
  /** Who falls right now. */
  fell: string[];
  /** Everybody fell, so nobody is out. */
  again: boolean;
};

/** The floor is this many tiles wide and deep, around 0,0. */
export const SIDE = 9;
const HALF = (SIDE - 1) / 2;
export const COLORS = [0xe5484d, 0x3b82f6, 0x30a46c, 0xf5c518, 0x9b5de5, 0xf1f5f9] as const;
const PLAIN = 0x55638f;
const HOLDS = 0x4ade80;
const CRACKED = 0x241a22;
const LUCKY = 0xffd367;

const TILES_PER_SEC = 5;
/** The clock on screen is this far ahead, so a step in the last moment still counts. */
export const GRACE_MS = 150;
/** How long the colors are there again before the floor falls. */
export const SHOW_MS = 700;
export const DROP_MS = 1500;
export const BACK_MS = 900;
/** Nobody gets this far. It keeps a run from going on forever. */
export const LAST_ROUND = 40;
/** So many times in a row everybody may fall and go on. After that they have all won. */
const AGAIN_MAX = 2;
export const ROUND_POINTS = 100;
export const QUICK_POINTS = 50;

export type Round = {
  n: number;
  kind: RoundKind;
  /** Tiles from the middle to the edge. */
  half: number;
  /** The outer ring breaks off in this round and does not come back. */
  shrinks: boolean;
  /** Color of every tile, -1 without one. */
  colors: number[];
  call: number;
  holds: boolean[];
  /** Time to look at the floor before it hides what it shows. 0: it shows nothing at first. */
  lookMs: number;
  /** Time to choose a tile and to get there. */
  moveMs: number;
  /** When it cracks, counted from when everybody may choose. */
  cracksAt: number;
};

const at = (i: number): Tile => ({ x: (i % SIDE) - HALF, z: Math.floor(i / SIDE) - HALF });
const ring = (t: Tile): number => Math.max(Math.abs(t.x), Math.abs(t.z));
const far = (a: Tile, b: Tile): number => Math.abs(a.x - b.x) + Math.abs(a.z - b.z);
const indexOf = (t: Tile): number => (ring(t) > HALF ? -1 : (t.z + HALF) * SIDE + t.x + HALF);
const ALL = Array.from({ length: SIDE * SIDE }, (_, i) => i);
/** Tiles that are there with so many from the middle to the edge. */
const within = (half: number): number[] => ALL.filter((i) => ring(at(i)) <= half);

export const halfAt = (n: number): number => (n <= 6 ? 4 : n <= 12 ? 3 : 2);

/** Which kind of round comes when. Two of a kind in a row only for calls. */
function kindAt(seed: string, n: number, together: boolean): RoundKind {
  let kind: RoundKind = "call";
  for (let i = 3; i <= n; i++) {
    const r = seeded(`${seed}:kind:${i}`).next();
    const drawn: RoundKind = r < 0.46 ? "call" : r < 0.66 ? "memory" : r < 0.86 ? "cracks" : together ? "luck" : "call";
    kind = drawn === kind ? "call" : drawn;
  }
  return kind;
}

/** How far it is at most from a tile of the floor to the closest of these. */
const reachOf = (floor: readonly number[], tiles: readonly number[]): number =>
  Math.max(...floor.map((f) => Math.min(...tiles.map((t) => far(at(f), at(t))))));

/** Tiles that hold, spread so that nobody is further than `reach` steps from one, wherever they stand. */
function choose(rng: Rng, from: readonly number[], floor: readonly number[], count: number, reach: number): { tiles: number[]; reach: number } {
  let best = { tiles: [] as number[], reach: Infinity };
  for (let attempt = 0; attempt < 40; attempt++) {
    const tiles = rng.shuffle(from).slice(0, Math.max(1, count));
    const worst = reachOf(floor, tiles);
    if (worst < best.reach) best = { tiles, reach: worst };
    if (worst <= reach) return { tiles, reach: worst };
  }
  return best;
}

const BESIDE = ALL.map((i) => ALL.filter((o) => far(at(i), at(o)) === 1));
/** Every color lies in this many places. */
const PATCHES = 2;

/**
 * Colors in patches instead of single tiles, so it is possible to remember where one was. All patches
 * are about as large, so the floor does not give away which color comes. `reach`: how far it is at
 * most from any tile of the floor to the closest one in each color.
 */
function patches(rng: Rng, stays: readonly number[], floor: readonly number[], colors: number): { colors: number[]; reach: number[] } {
  let best = { colors: [] as number[], reach: [Infinity] };
  for (let attempt = 0; attempt < 30; attempt++) {
    const out = ALL.map(() => -1);
    const free = new Set(stays);
    const seeds: number[] = [];
    while (seeds.length < colors * PATCHES) {
      // The one of a few that is furthest from the others.
      const from = Array.from({ length: 6 }, () => rng.pick(stays)).filter((i) => free.has(i));
      const apart = (i: number): number => Math.min(SIDE * 2, ...seeds.map((o) => far(at(i), at(o))));
      const [seed] = from.sort((a, b) => apart(b) - apart(a));
      if (seed === undefined) continue;
      free.delete(seed);
      seeds.push(seed);
    }
    const order = rng.shuffle(seeds.map((_, i) => i % colors));
    const areas = seeds.map((seed, i) => {
      out[seed] = order[i]!;
      return [seed];
    });
    while (free.size) {
      // The smallest one that can still grow takes a tile next to it.
      const next = areas
        .map((area) => ({ area, beside: area.flatMap((i) => BESIDE[i]!.filter((o) => free.has(o))) }))
        .filter((a) => a.beside.length)
        .sort((a, b) => a.area.length - b.area.length)[0]!;
      const tile = rng.pick(next.beside);
      free.delete(tile);
      out[tile] = out[next.area[0]!]!;
      next.area.push(tile);
    }
    const reach = Array.from({ length: colors }, (_, c) => reachOf(floor, stays.filter((i) => out[i] === c)));
    if (Math.max(...reach) < Math.max(...best.reach)) best = { colors: out, reach };
    if (Math.max(...reach) <= 7) break;
  }
  return best;
}

/** What makes a round longer than the way. All of it runs out after round 20, so every run ends. */
function timeAt(n: number, together: boolean): { think: number; choose: number } {
  const late = Math.max(0, n - 20);
  const spare = Math.max(0, 500 - 50 * late);
  return {
    think: spare + (late ? Math.max(250, 700 - 25 * late) : Math.max(700, 3000 * 0.92 ** (n - 1))),
    // Once the floor hides something: to change the mind, or to follow somebody.
    choose: spare + (late ? 0 : (together ? 1500 : 500) * 0.93 ** (n - 1)),
  };
}

export function makeRound(seed: string, n: number, together: boolean): Round {
  const rng = seeded(`${seed}:${n}`);
  const kind = kindAt(seed, n, together);
  const half = halfAt(n);
  const shrinks = halfAt(n + 1) < half;
  const floor = within(half);
  const stays = shrinks ? within(half - 1) : floor;
  const { think, choose: more } = timeAt(n, together);
  const share = (first: number, last: number): number => Math.round(stays.length * (first + (last - first) * Math.min(1, (n - 1) / 15)));
  const walk = (steps: number): number => (steps / TILES_PER_SEC) * 1000;
  const holds = ALL.map(() => false);
  const round: Round = { n, kind, half, shrinks, colors: ALL.map(() => -1), call: -1, holds, lookMs: 0, moveMs: 0, cracksAt: 0 };
  const keep = (count: number, reach: number): number => {
    const chosen = choose(rng, stays, floor, count, reach);
    for (const i of chosen.tiles) holds[i] = true;
    return chosen.reach;
  };
  switch (kind) {
    case "call": {
      const used = rng.shuffle(COLORS.map((_, i) => i)).slice(0, n <= 2 ? 4 : n <= 5 ? 5 : 6);
      const laid = patches(rng, stays, floor, used.length);
      const asked = rng.int(used.length);
      round.call = used[asked]!;
      round.colors = laid.colors.map((c) => (c < 0 ? c : used[c]!));
      for (const i of stays) holds[i] = laid.colors[i] === asked;
      round.lookMs = Math.max(1000, 2000 * 0.97 ** (n - 1));
      round.moveMs = think + more + walk(laid.reach[asked]!);
      break;
    }
    case "memory": {
      const steps = keep(share(0.24, 0.08), 6);
      round.lookMs = Math.max(500, 1700 * 0.95 ** (n - 1));
      round.moveMs = Math.max(n <= 20 ? 400 : 250, 700 * 0.9 ** (n - 1)) + more + walk(steps);
      break;
    }
    case "cracks": {
      const steps = keep(share(0.5, 0.25), 3);
      round.cracksAt = 900 + rng.int(1600);
      round.moveMs = round.cracksAt + Math.max(300, 800 * 0.96 ** (n - 1)) + Math.min(500, more) + walk(steps);
      break;
    }
    case "luck": {
      keep(share(0.7, 0.45), SIDE * 2);
      round.moveMs = 4000;
      break;
    }
  }
  round.lookMs = Math.round(round.lookMs);
  round.moveMs = Math.round(round.moveMs);
  return round;
}

/** What the floor looks like at a moment of a round. See `ColorCallView.cells`. */
export function cellsAt(r: Round, step: Step, t: number): string {
  const after = r.shrinks ? r.half - 1 : r.half;
  return ALL.map((i) => {
    const edge = ring(at(i));
    if (edge > (step === "back" ? after : r.half)) return ".";
    if (step === "back") return "n";
    if (step === "drop") return !r.holds[i] ? "." : r.kind === "call" ? String(r.call) : "s";
    // It says so from the start that it breaks off.
    if (edge > after) return "x";
    if (r.kind === "call") return step === "move" ? "n" : String(r.colors[i]);
    if (r.kind === "memory") return step === "look" && r.holds[i] ? "s" : "n";
    return r.kind === "cracks" && t >= r.cracksAt && !r.holds[i] ? "x" : "n";
  }).join("");
}

function paintOf(cell: string): number | null {
  if (cell === ".") return null;
  if (cell === "n") return PLAIN;
  if (cell === "s") return HOLDS;
  if (cell === "x") return CRACKED;
  return COLORS[Number(cell)]!;
}

/** From here everybody who is out can watch. Too far from the floor to walk back onto it. */
const STAND = { minX: -HALF, maxX: HALF, minZ: -HALF - 3, maxZ: -HALF - 2 } as const;

/** Every other tile, so the names of two people do not cover each other. */
const PLACES: readonly Tile[] = Array.from({ length: SIDE }, (_, i) => ({ x: STAND.minX + i, z: i & 1 ? STAND.minZ : STAND.maxZ }));

const LAYOUT: HallLayout = {
  bounds: { ...STAND },
  background: "#0e1322",
  spawn: { x: 0, z: STAND.maxZ },
  base: Array.from({ length: SIDE * 2 }, (_, i) => {
    const x = STAND.minX + (i % SIDE);
    const z = STAND.minZ + Math.floor(i / SIDE);
    return { x, z, rgb: (x + z) & 1 ? 0x3d4a78 : 0x465488 };
  }),
  floor: ALL.map((i) => ({ ...at(i), rgb: PLAIN })),
  blocks: [],
};

type Player = {
  address: string;
  start: Tile;
  tile: Tile;
  /** When they got to that tile. */
  since: number;
  points: number;
  gained: number;
  /** Rounds in which they stood right. */
  steps: number;
  /** What they fell with. */
  fellOn: number | null;
  place: number | null;
  /** Where they watch from. */
  seat?: Tile;
  /** Out because they fell, not because they left or had lost the connection. */
  beaten: boolean;
  left: boolean;
};

class ColorCall implements HallGame {
  version = 1;
  over: HallGame["over"] = null;
  private round: Round;
  private step: Step = "back";
  /** Before the first round nobody is in a hurry. */
  private started = false;
  private stepAt = 0;
  private cells: string;
  private fell: string[] = [];
  private again = false;
  private repeats = 0;
  /** A color for every round that somebody got past. */
  private readonly trail: number[] = [];
  private readonly players = new Map<string, Player>();
  private readonly host: GameHost;

  constructor(private readonly setup: GameSetup) {
    this.host = setup.host;
    this.round = makeRound(setup.seed, 1, setup.together);
    this.cells = "n".repeat(ALL.length);
    // Around the middle, as far apart as they fit.
    const turn = (2 * Math.PI) / Math.max(1, setup.players.length);
    setup.players.forEach((address, i) => {
      const start = setup.players.length === 1
        ? { x: 0, z: 0 }
        : { x: Math.round(Math.cos(i * turn) * 2.4), z: Math.round(Math.sin(i * turn) * 2.4) };
      this.players.set(address, { address, start, tile: start, since: 0, points: 0, gained: 0, steps: 0, fellOn: null, place: null, beaten: false, left: false });
    });
  }

  go(now: number): void {
    this.started = true;
    this.begin(now, this.round.n);
  }

  tick(now: number): void {
    if (!this.started || this.over) return;
    const t = now - this.stepAt;
    if (this.step === "look") {
      if (t >= this.round.lookMs) this.to("move", now);
    } else if (this.step === "move") {
      this.paint(cellsAt(this.round, "move", t));
      if (t >= this.round.moveMs + GRACE_MS) this.stop(now);
    } else if (this.step === "show") {
      if (t >= SHOW_MS) this.to("drop", now);
    } else if (this.step === "drop") {
      if (t >= DROP_MS) this.settle(now);
    } else if (t >= BACK_MS) this.begin(now, this.round.n + 1);
  }

  walked(address: string, tiles: readonly Tile[], now: number): void {
    const p = this.players.get(address);
    const last = tiles.at(-1);
    if (!p || !last || (last.x === p.tile.x && last.z === p.tile.z)) return;
    p.tile = { x: last.x, z: last.z };
    p.since = now;
  }

  leave(address: string): void {
    const p = this.players.get(address);
    if (!p || p.left) return;
    p.left = true;
    // The last of those who still stand.
    if (p.place === null) p.place = this.alive().length;
    this.version++;
    // Until the floor has fallen it is not clear who else is out.
    if (!this.stopped) this.finish();
  }

  holds(address: string): boolean {
    return this.stopped && this.players.get(address)?.place === null;
  }

  private get stopped(): boolean {
    return this.step === "show" || this.step === "drop";
  }

  spot(address: string): Tile {
    const p = this.players.get(address);
    if (!p) return LAYOUT.spawn;
    if (p.place !== null) return this.standFor(p);
    return this.started ? this.onFloor(p.tile) : p.start;
  }

  view(_address: string | null, now: number): ColorCallView {
    const { round: r, step } = this;
    const t = now - this.stepAt;
    const totalMs = !this.started ? 0 : { look: r.lookMs, move: r.moveMs, show: SHOW_MS, drop: DROP_MS, back: BACK_MS }[step];
    // While the floor comes back it already says what is next.
    const n = step === "back" && this.started ? r.n + 1 : r.n;
    const told = step !== "look" && step !== "back";
    return {
      round: n, kind: kindAt(this.setup.seed, n, this.setup.together), step, leftMs: Math.max(0, totalMs - t), totalMs,
      call: told ? r.call : -1,
      cells: this.cells, fell: step === "drop" || step === "back" ? [...this.fell] : [], again: this.again,
    };
  }

  standing(): Array<{ address: string; out: boolean; points: number; gained: number }> {
    return [...this.players.values()].map(({ address, place, points, gained }) => ({ address, out: place !== null, points, gained }));
  }

  /* ---------------- a round ---------------- */

  private begin(now: number, n: number): void {
    this.round = makeRound(this.setup.seed, n, this.setup.together);
    this.again = false;
    this.fell = [];
    this.to(this.round.lookMs ? "look" : "move", now);
  }

  /** Whoever stands on the wrong tile now falls with it. */
  private stop(now: number): void {
    const r = this.round;
    this.fell = [];
    for (const p of this.alive()) {
      const here = this.host.tile(p.address);
      if (here) {
        if (here.x !== p.tile.x || here.z !== p.tile.z) p.since = now;
        p.tile = here;
        this.host.put(p.address, here);
      }
      const i = indexOf(p.tile);
      if (i < 0 || !r.holds[i]) {
        this.fell.push(p.address);
        p.gained = 0;
        p.fellOn = i < 0 ? null : paintOf(cellsAt(r, r.kind === "call" ? "show" : "move", r.moveMs)[i]!);
        continue;
      }
      const from = this.stepAt + r.cracksAt;
      const quick = r.kind === "luck" ? 0 : 1 - Math.min(1, Math.max(0, p.since - from) / Math.max(1, r.moveMs - r.cracksAt));
      p.gained = ROUND_POINTS + Math.round(QUICK_POINTS * quick);
      p.points += p.gained;
      p.steps++;
    }
    if (this.fell.length < this.alive().length) this.trail.push({ call: COLORS[r.call]!, memory: HOLDS, cracks: PLAIN, luck: LUCKY }[r.kind]);
    this.to(r.kind === "call" ? "show" : "drop", now);
  }

  /** The floor has fallen. */
  private settle(now: number): void {
    const { together } = this.setup;
    const standing = this.alive().filter((p) => !this.fell.includes(p.address)).length;
    this.again = together && standing === 0 && this.fell.length > 1 && this.repeats < AGAIN_MAX;
    this.repeats = this.again ? this.repeats + 1 : 0;
    for (const address of this.fell) {
      const p = this.players.get(address)!;
      const here = this.host.tile(address) !== null;
      p.beaten = !this.again && here;
      if (p.left) continue;
      if (this.again) p.tile = this.onFloor(p.tile);
      else p.place = standing + 1;
      if (here) this.host.put(address, this.again ? p.tile : this.standFor(p));
    }
    this.to("back", now);
    this.finish();
  }

  private finish(): void {
    if (this.over) return;
    const alive = this.alive();
    const all = [...this.players.values()];
    if (this.setup.together) {
      if (alive.length > 1 && this.round.n < LAST_ROUND) return;
      // Nobody was beaten: the others only left, or lost the connection.
      if (!all.some((p) => p.beaten) && this.round.n < LAST_ROUND) {
        this.over = { dropped: true, results: [], trail: [] };
        this.version++;
        return;
      }
    } else if (alive.length && this.round.n < LAST_ROUND) return;
    for (const p of alive) p.place = 1;
    this.over = {
      dropped: false,
      trail: this.trail,
      results: all
        .map((p): GameResult => ({ address: p.address, place: p.place!, points: p.points, left: p.left, steps: p.steps, tile: p.fellOn }))
        .sort((a, b) => a.place - b.place || b.points - a.points),
    };
    this.version++;
  }

  /* ---------------- small things ---------------- */

  private alive(): Player[] {
    return [...this.players.values()].filter((p) => p.place === null);
  }

  private to(step: Step, now: number): void {
    this.step = step;
    this.stepAt = now;
    this.version++;
    this.paint(cellsAt(this.round, step, 0));
  }

  /** The closest tile to `t` that will still be there. */
  private onFloor(t: Tile): Tile {
    const half = this.step === "drop" || this.step === "back" ? halfAt(this.round.n + 1) : this.round.half;
    const clamp = (v: number): number => Math.min(half, Math.max(-half, v));
    return { x: clamp(t.x), z: clamp(t.z) };
  }

  /** On the stand, as close to where they were as there is a free place. */
  private standFor(p: Player): Tile {
    p.seat ??= PLACES.filter((s) => ![...this.players.values()].some((q) => q.seat === s))
      .sort((a, b) => Math.abs(a.x - p.tile.x) - Math.abs(b.x - p.tile.x) || b.z - a.z)[0];
    return p.seat ?? LAYOUT.spawn;
  }

  private paint(cells: string): void {
    if (cells === this.cells) return;
    const changed = ALL.filter((i) => cells[i] !== this.cells[i]);
    this.cells = cells;
    this.version++;
    this.host.paint(changed.map((i) => ({ ...at(i), rgb: paintOf(cells[i]!) })));
  }
}

export const colorCall: GameMaker = {
  layout: () => LAYOUT,
  create: (setup) => new ColorCall(setup),
};
