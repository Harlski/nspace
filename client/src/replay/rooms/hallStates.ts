/** The games of the Experience Hall in a recording, put together from its lines (`server/src/hall/kept.ts`). */
import { GAMES } from "../../connected/hallGames.js";
import type { HallRun } from "../../connected/hallTypes.js";
import type { Told } from "../../connected/worlds/world.js";
import { unpackHops, type Hop } from "../../connected/worlds/shared/hops.js";
import { LEFT, withNews, type Act, type Kept, type Own, type State } from "../../connected/worlds/shared/news.js";
import type { Change } from "../api.js";
import { keyOf } from "../people.js";

/** How a run stood from `at` on, on the clock of the recording. */
export type Stood = State<HallRun> & { at: number };
export type Cheered = { at: number; cheer: number; address: string };
export type Did = { at: number; address: string; act: Act; run: number };

/** So much further than the next state: whoever is seen a moment later walks on without a stop. */
const AHEAD_MS = 400;
/** What a player did is written down when the server hears of it, at most this much later. */
const LATE_MS = 300;

export class HallStates {
  readonly states: Stood[] = [];
  readonly cheers: Cheered[] = [];
  readonly acts: Did[] = [];
  /** When a player went out of a run, or away from its end. */
  private readonly left = new Map<string, number>();
  /** Every hop of each player of a run. A state only has those of the last second. */
  private readonly hops = new Map<string, Hop[]>();

  constructor(lines: readonly Change[]) {
    let is: State<HallRun> | null = null;
    let n = -1;
    for (const [at, line] of lines) {
      const m = line as unknown as Kept<HallRun>;
      if (m.type === "hallCheer") this.cheers.push({ at, cheer: m.cheer, address: m.address });
      else if (m.type === "hallAct") this.did(at, m.address, m.act);
      else if (m.type === "hallRun") {
        is = { run: m.run, ...(m.own && { own: m.own }) };
        n = m.n ?? -1;
        this.stood(at, is);
      } else if (m.type === "hallNews" && is && m.n > n) {
        // Something was lost in between: until all of it is said again, nobody knows.
        is = m.n === n + 1 ? tried(is, m.news) : null;
        n = m.n;
        if (is) this.stood(at, is);
      }
    }
  }

  private stood(at: number, is: State<HallRun>): void {
    // A recording can be older than the game is gone.
    if (!(is.run.game in GAMES)) return;
    this.states.push({ ...is, at });
    for (const w of whoOf(is.run)) {
      const all = this.hopsOf(is.run.id, w.a);
      for (const h of unpackHops(w.h)) if (!all.length || h.at > all[all.length - 1]!.at) all.push(h);
    }
  }

  private hopsOf(run: number, a: string): Hop[] {
    const key = `${run} ${a}`;
    let all = this.hops.get(key);
    if (!all) this.hops.set(key, (all = []));
    return all;
  }

  /** They did it a moment before the server heard of it. */
  private did(at: number, address: string, act: Act): void {
    if (act.a === LEFT && typeof act.run === "number") return void this.left.set(`${act.run} ${keyOf(address)}`, at);
    const last = this.states.at(-1);
    const t = last && toldOf(last.run)?.t;
    if (!last || typeof t !== "number") return;
    const when = typeof act.at === "number" ? last.at - t + act.at : at;
    this.acts.push({ at: Math.min(at, Math.max(at - LATE_MS, when)), address, act, run: last.run.id });
  }

  /** The hops that a state does not have yet, because they were made just after it. */
  next(i: number, a: string, known: readonly number[]): number[] {
    const { run, at } = this.states[i]!;
    const told = toldOf(run);
    if (told?.t === null || told?.t === undefined) return [];
    const until = this.states[i + 1];
    const to = told.t + (until?.run.id === run.id ? until.at - at : 0) + AHEAD_MS;
    const all = this.hopsOf(run.id, a);
    const from = known[known.length - 4] ?? -Infinity;
    let k = all.length;
    while (k > 0 && all[k - 1]!.at > from) k--;
    const out: number[] = [];
    for (; k < all.length && all[k]!.at <= to; k++) out.push(all[k]!.at, all[k]!.ms, all[k]!.x, all[k]!.z);
    return out;
  }

  /** A hop of this player began in `(from, to]`, on the clock of the recording. */
  hopIn(i: number, a: string, from: number, to: number): boolean {
    const { run, at } = this.states[i]!;
    const t = toldOf(run)?.t;
    if (typeof t !== "number") return false;
    const all = this.hopsOf(run.id, a);
    let k = all.length;
    while (k > 0 && all[k - 1]!.at > to - at + t) k--;
    return k > 0 && all[k - 1]!.at > from - at + t;
  }

  /** What this player did in `(from, to]`. */
  actsOf(address: string, run: number, from: number, to: number): Did[] {
    return this.acts.filter((d) => d.at > from && d.at <= to && d.run === run && keyOf(d.address) === address);
  }

  /** Runs that this player saw the end of before the state `i`, one after the other in this room. */
  endsBefore(i: number, subject: string): number {
    const seen = new Set<number>();
    const { id } = this.states[i]!.run;
    for (let k = 0; k < i; k++) {
      const { run } = this.states[k]!;
      if (run.phase === "over" && run.id !== id && (!subject || run.players.some((p) => keyOf(p.address) === keyOf(subject)))) seen.add(run.id);
    }
    return seen.size;
  }

  /** At `t` this player had gone out of this run, and only saw it like everybody else in the lobby. */
  hasLeft(run: number, subject: string, t: number): boolean {
    return (this.left.get(`${run} ${subject}`) ?? Infinity) <= t;
  }
  /**
   * The state that this player had on screen at `t`, when `i` is that of the floor. There the next game can begin
   * while somebody still looks at the end of theirs.
   */
  onScreen(i: number, t: number, subject: string): number {
    const plays = (k: number): boolean => this.states[k]!.run.players.some((p) => keyOf(p.address) === subject);
    if (!subject || plays(i)) return i;
    let k = this.firstOf(i) - 1;
    while (k >= 0 && !plays(k)) k = this.firstOf(k) - 1;
    const run = this.states[k]?.run;
    return run?.phase === "over" && !this.hasLeft(run.id, subject, t) ? k : i;
  }

  /** The first state of the run that goes on at `i`. */
  firstOf(i: number): number {
    const { id } = this.states[i]!.run;
    while (i > 0 && this.states[i - 1]!.run.id === id) i--;
    return i;
  }
}

/** What a game with a world of its own says to everybody. Null for one that is played in a room. */
export function toldOf(run: HallRun): Told | null {
  const v = run.view as unknown as Partial<Told>;
  return Array.isArray(v.who) ? (v as Told) : null;
}
const whoOf = (run: HallRun): Told["who"] => toldOf(run)?.who ?? [];

/** What only this player was told. */
export const ownOf = ({ own }: Stood, address: string): Own | undefined => own?.find((o) => keyOf(o.a) === keyOf(address));

function tried(was: State<HallRun>, news: Parameters<typeof withNews>[1]): State<HallRun> | null {
  try {
    return withNews(was, news) as State<HallRun>;
  } catch {
    return null;
  }
}

const made = new WeakMap<readonly Change[], HallStates>();
/** Of a recorded stretch, once. */
export function hallStates(lines: readonly Change[]): HallStates {
  let is = made.get(lines);
  if (!is) made.set(lines, (is = new HallStates(lines)));
  return is;
}
