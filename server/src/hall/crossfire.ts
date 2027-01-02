/**
 * Crossfire: a line shows where a beam will come, then it comes. Within a wave there is always the same time in
 * between, so that the surprise is in the pattern and never in the moment. At the end of a wave the lines close
 * around one or two tiles: the knot. Then it is calm, and the next wave is a step harder, with something new.
 * The later somebody leaves a line, the more it is worth. There is nothing else to fetch: it would only take the
 * eye off the lines. Everybody has three lives, from the first line on. With others the last one standing wins.
 */
import type { GameMaker, GameSetup } from "./game.js";
import type { Rng } from "./random.js";
import type { HallLayout, Tile } from "./rooms.js";
import { AFTER_MS, COLUMN, FALLING, RISING, ROW, SAFE_MS, crosses, hitBy, lateFor, offOf, packBeams, type Beam } from "./shared/beams.js";
import { HOP_MS, WAYS, type Dir } from "./shared/hops.js";
import { World, inside, next, type Person } from "./world.js";

/** Tiles stay large enough for a phone, however many people are on them. */
export const SIDE = 9;
/** Between two beams, wave by wave. People notice a step of this size, and not a smaller one. */
const EVERY_MS = [1800, 1550, 1350, 1200, 1100, 1050] as const;
/** The very first lines come one at a time and give more time, as every hit counts from the beginning. */
const LEARN_MS = [2900, 2400, 2000] as const;
/** The flash of a beam hides whatever begins at the same moment, so the next line waits a little. */
const AFTER_FLASH_MS = 200;
const WAVE_MS = 10_500;
const CALM_MS = 3600;
/** From the lines of a knot to its beams: as long as it takes from a corner. */
const KNOT_MS = [2900, 2700, 2550, 2450] as const;
const FIRST_MS = 1200;
const MOST_WAVES = 40;
/** Between one row and the next, when a beam wanders over the floor. */
const SWEEP_MS = 260;
/** Lines are told so long before they are to be seen. */
const TOLD_MS = 1500;
/** Time to see a line and choose where to go. */
const CHOOSE_MS = [620, 580, 540, 510, 490, 480] as const;

/** In good time, late, and at the last moment. */
export const BEAM_POINTS = [5, 15, 30] as const;
export const KNOT_POINTS = 50;

type Line = Pick<Beam, "kind" | "i">;
/** Beams that come together. `after`: how much later than the first one, when they come one by one. */
export type Volley = { from: number; at: number; lines: Array<Line & { after: number }> };
/** The last volley of a wave is its knot. */
export type Wave = { n: number; from: number; to: number; volleys: Volley[] };

const step = (n: number): number => Math.min(EVERY_MS.length - 1, n);
const all = (make: (i: number) => Line | null): Array<Line & { after: number }> =>
  Array.from({ length: SIDE }, (_, i) => make(i)).flatMap((l) => (l ? [{ ...l, after: 0 }] : []));
const one = (rng: Rng): Line => ({ kind: rng.int(2), i: rng.int(SIDE) });
const across = (rng: Rng): Line => (rng.int(2) ? { kind: FALLING, i: rng.int(SIDE) - (SIDE >> 1) } : { kind: RISING, i: (SIDE >> 1) + rng.int(SIDE) });
const at0 = (...lines: Line[]): Array<Line & { after: number }> => lines.map((l) => ({ ...l, after: 0 }));

/** What comes in which wave. From its second time on it is mixed with what is known. */
const SHAPES: ReadonlyArray<{ wave: number; often: number; make: (rng: Rng, n: number) => Array<Line & { after: number }> }> = [
  { wave: 0, often: 3, make: (rng) => at0(one(rng)) },
  { wave: 0, often: 2, make: (rng) => at0({ kind: ROW, i: rng.int(SIDE) }, { kind: COLUMN, i: rng.int(SIDE) }) },
  { wave: 1, often: 3, make: (rng) => at0(across(rng)) },
  { wave: 1, often: 3, make: (rng) => { const { kind, i } = one(rng); return at0({ kind, i }, { kind, i: (i + 3 + rng.int(3)) % SIDE }); } },
  // Two next to each other, and every other one.
  { wave: 2, often: 3, make: (rng) => { const kind = rng.int(2); const i = rng.int(SIDE - 1); return at0({ kind, i }, { kind, i: i + 1 }, { kind: 1 - kind, i: rng.int(SIDE) }); } },
  { wave: 2, often: 3, make: (rng) => { const kind = rng.int(2); const odd = rng.int(2); return all((i) => (i % 2 === odd ? { kind, i } : null)); } },
  // It wanders over the floor, and one steps through behind it.
  {
    wave: 3, often: 2,
    make: (rng) => {
      const kind = rng.int(2);
      const back = rng.int(2) === 1;
      return Array.from({ length: SIDE }, (_, i) => ({ kind, i: back ? SIDE - 1 - i : i, after: i * SWEEP_MS }));
    },
  },
  { wave: 3, often: 3, make: (rng) => { const a = across(rng); return at0(a, one(rng), one(rng)); } },
  // Everything but a gap.
  { wave: 4, often: 3, make: (rng) => { const kind = rng.int(2); const gap = rng.int(SIDE - 1); return all((i) => (i === gap || i === gap + 1 ? null : { kind, i })); } },
  { wave: 5, often: 3, make: (rng) => { const a = rng.int(2); const b = rng.int(2); return [...all((i) => (i % 3 === a ? { kind: ROW, i } : null)), ...all((i) => (i % 3 === b ? { kind: COLUMN, i } : null))]; } },
];

const TICK = HOP_MS / 2;
/** Whoever sees it and goes gets past all of it, from every tile, with time to choose. */
export function passable(volleys: readonly Volley[], n: number, pace = 100): boolean {
  if (!volleys.length) return true;
  const begin = volleys[0]!.from;
  const beams = volleys.flatMap((v) => v.lines.map((l) => ({ ...l, tick: Math.round((v.at + l.after - begin) / TICK) })));
  const seen = new Set(volleys.map((v) => Math.ceil((v.from + (CHOOSE_MS[step(n)]! * 100) / pace - begin) / TICK)));
  const ticks = Math.max(...beams.map((b) => b.tick)) + 1;
  let later: boolean[] = Array<boolean>(SIDE * SIDE).fill(true);
  let latest = later;
  for (let t = ticks; t >= 0; t--) {
    const hits = beams.filter((b) => b.tick === t);
    const now = later.map((stays, k) => {
      const x = k % SIDE;
      const z = Math.floor(k / SIDE);
      if (hits.some((b) => crosses(b, x, z))) return false;
      return stays || WAYS.some((w) => inside(x + w.x, z + w.z, SIDE) && latest[(z + w.z) * SIDE + x + w.x]!);
    });
    if (seen.has(t) && !now.every(Boolean)) {
      // Those in the line itself still have to be able to leave it.
      if (now.some((ok, k) => !ok && !hits.some((b) => crosses(b, k % SIDE, Math.floor(k / SIDE))))) return false;
    }
    latest = later;
    later = now;
  }
  return true;
}

/** `pace`: in percent. The faster, the less time there is between a line and its beam. */
export function makeWave(rng: Rng, n: number, from: number, pace = 100): Wave {
  const paced = (ms: number): number => Math.round((ms * 100) / pace);
  const every = paced(EVERY_MS[step(n)]!);
  const known = SHAPES.filter((s) => s.wave <= n);
  const fresh = known.filter((s) => s.wave === n);
  const volleys: Volley[] = [];
  let starts = from;
  while (starts + every <= from + WAVE_MS) {
    // What is new comes right at the beginning, with the time of the wave before.
    const first = volleys.length < 2 && fresh.length > 0;
    const learns = n === 0 ? LEARN_MS[volleys.length] : undefined;
    const wait = learns ? paced(learns) : first && n > 0 ? paced(EVERY_MS[step(n - 1)]!) : every;
    let best: Volley | null = null;
    for (let tries = 0; tries < 30 && !best; tries++) {
      const list = first ? fresh : known;
      let pick = rng.int(list.reduce((sum, s) => sum + s.often, 0));
      const shape = list.find((s) => (pick -= s.often) < 0)!;
      // The first one goes through the middle, where they stand: so everybody finds out what a line is.
      const lines = !learns ? shape.make(rng, n) : at0(volleys.length ? one(rng) : { kind: rng.int(2), i: SIDE >> 1 });
      const volley = { from: Math.round(starts), at: Math.round(starts + wait - AFTER_FLASH_MS), lines };
      if (passable([...volleys.slice(-2), volley], n, pace)) best = volley;
    }
    best ??= { from: Math.round(starts), at: Math.round(starts + wait - AFTER_FLASH_MS), lines: at0(one(rng)) };
    volleys.push(best);
    starts = best.at + Math.max(...best.lines.map((l) => l.after)) + AFTER_FLASH_MS;
  }
  const wait = paced(KNOT_MS[Math.min(KNOT_MS.length - 1, n)]!);
  const [x, z] = [2 + rng.int(4), 2 + rng.int(5)];
  // Two tiles stay free, later only one.
  const free = (c: number): boolean => c === x || (n < 3 && c === x + 1);
  const knot = { from: Math.round(starts), at: Math.round(starts + wait), lines: [...all((i) => (i === z ? null : { kind: ROW, i })), ...all((i) => (free(i) ? null : { kind: COLUMN, i }))] };
  volleys.push(knot);
  return { n, from, to: knot.at, volleys };
}

class Crossfire extends World {
  /** A hit costs a life, so it waits longer for a slow line. Everybody sees their own hits at once anyway. */
  protected readonly lag = 420;
  /** `until`: when the last one of those that come with it is over. */
  private readonly beams: Array<Beam & { until: number }> = [];
  /** With others it is over after so many waves. Alone it goes on for as long as it goes well. */
  private readonly most = this.together ? this.rule("crossfire", "waves") : MOST_WAVES;
  /** `safe`: nothing hits them before that. */
  private readonly lives = new Map<string, { left: number; safe: number }>();
  private readonly waves: Array<{ n: number; from: number; to: number }> = [];
  /** Beams up to here have been decided. */
  private decided = 0;
  /** Everybody has been told of the lines up to here. */
  private told = 0;
  private readonly hits: Array<{ a: string; kind: number; i: number; at: number }> = [];
  private readonly knots = new Set<number>();
  /** Who got away late, and how late. */
  private readonly near: Array<{ a: string; at: number; late: number }> = [];
  /** Beams that came close to a player, for their picture. */
  private readonly close = new Map<string, number[]>();

  constructor(setup: GameSetup) {
    super(setup);
    const mid = SIDE >> 1;
    for (const a of setup.players) this.lives.set(a, { left: this.rule("crossfire", "lives"), safe: 0 });
    this.enter((i, of) => {
      if (of === 1) return { x: mid, z: mid };
      const turn = (2 * Math.PI * i) / of;
      return { x: mid + Math.round(Math.cos(turn) * 2.4), z: mid + Math.round(Math.sin(turn) * 2.4) };
    });
  }

  protected hopTo(_p: Person, from: Tile, dir: Dir): Tile | null {
    const to = next(from, dir);
    return inside(to.x, to.z, SIDE) ? to : null;
  }

  protected waitsOn(): Tile[] {
    return Array.from({ length: SIDE * SIDE }, (_, i) => ({ x: i % SIDE, z: Math.floor(i / SIDE) }));
  }

  protected prepare(t: number): void {
    this.more(t);
    // Nobody may miss a line because nothing else has happened since they were last told.
    const soon = t + TOLD_MS;
    if (this.beams.some((b) => b.from >= this.told && b.from < soon)) this.say();
    this.told = soon;
  }

  private more(t: number): void {
    const last = this.waves[this.waves.length - 1];
    if (last && (t < last.to - 500 || this.waves.length >= this.most)) return;
    const wave = makeWave(this.rng, this.waves.length, last ? last.to + CALM_MS : FIRST_MS, this.rule("crossfire", "pace"));
    this.waves.push({ n: wave.n, from: wave.from, to: wave.to });
    for (const v of wave.volleys) {
      const until = v.at + Math.max(...v.lines.map((l) => l.after));
      for (const { kind, i, after } of v.lines) this.beams.push({ kind, i, from: v.from + Math.round(after * 0.5), at: v.at + after, until });
    }
    this.knots.add(wave.to);
  }

  protected judge(t: number): void {
    this.strike(t);
    const last = this.waves[this.waves.length - 1]!;
    if (this.waves.length >= this.most && t > last.to + 600) this.end();
  }

  private strike(t: number): void {
    const at = this.beams.reduce((first, b) => (b.at > this.decided && b.at < first ? b.at : first), Infinity);
    if (at + AFTER_MS > t) return;
    this.decided = at;
    const beams = this.beams.filter((b) => b.at === at);
    for (const p of this.active()) {
      const { x, z } = p.track.tile(at);
      const close = this.close.get(p.address) ?? this.close.set(p.address, []).get(p.address)!;
      for (const b of beams) {
        const off = offOf(b, x, z);
        if (off <= 1) close.push(b.kind, b.i, off, at);
      }
      const by = hitBy(p.track, beams, at);
      const life = this.lives.get(p.address)!;
      if (!by) {
        const late = this.knots.has(at) ? 0 : lateFor(p.track, beams, at);
        if (late) {
          p.steps++;
          this.near.push({ a: p.address, at, late });
        }
        this.gain(p, this.knots.has(at) ? KNOT_POINTS : BEAM_POINTS[late]);
        continue;
      }
      if (at < life.safe) continue;
      life.left--;
      // Lines that come one by one are one beam, and that costs one life.
      life.safe = Math.max(at + SAFE_MS, by.until + AFTER_MS + 1);
      this.hits.push({ a: p.address, kind: by.kind, i: by.i, at });
      this.say();
      if (!life.left) this.beat(p, at);
    }
    if (this.together && this.active().length < 2) this.end();
  }

  /** Whoever stays longest is ahead. The points decide between those who are left. */
  protected farOf(p: Person): number {
    const until = p.out ?? Infinity;
    return Math.max(0, this.waves.filter((w) => w.from <= until).length - 1);
  }
  protected rank(p: Person): number[] {
    return [p.out ?? Infinity, p.points];
  }

  protected look(_address: string | null, t: number): object {
    return {
      side: SIDE,
      beams: packBeams(this.beams.filter((b) => b.at > t - 1200 && b.from < t + TOLD_MS)),
      /** `to`: when its knot closes. */
      waves: this.waves.slice(-2).flatMap((w) => [w.n, w.from, w.to]),
      of: this.together ? this.most : 0,
      /** So many everybody has at first. */
      full: this.rule("crossfire", "lives"),
      /** Up to here the server has said who was hit. */
      decided: this.decided,
      lives: [...this.lives].map(([a, l]) => ({ a, ...l })),
      hits: this.hits.slice(-8),
      near: this.near.filter((k) => k.at > t - 1500),
    };
  }

  protected ending(): object {
    return {
      ways: [...this.people.values()].map((p) => ({
        a: p.address,
        way: p.track.hops.slice(-400).flatMap((h) => [h.x, h.z, Math.max(0, h.at)]),
        close: (this.close.get(p.address) ?? []).slice(-4 * 120),
        hits: this.hits.filter((h) => h.a === p.address).map((h) => h.at),
      })),
    };
  }
}

/** The room of the run is one tile: the game has a floor of its own. */
export const NOWHERE_LAYOUT: HallLayout = {
  bounds: { minX: 0, maxX: 0, minZ: 0, maxZ: 0 }, background: "#070817", spawn: { x: 0, z: 0 }, base: [{ x: 0, z: 0, rgb: 0x14163a }], floor: [], blocks: [],
};

export const crossfire: GameMaker = { layout: () => NOWHERE_LAYOUT, create: (setup) => new Crossfire(setup) };
