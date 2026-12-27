/** Both players choose in secret, then the server shows both choices at once. */
import { fieldProblems, oneOf, other, whole, wholeArgs, type GameKind, type MoveRefusal, type Outcome, type Ref, type Round, type WorldShow } from "./types.js";

type SealedRules = {
  sealed: {
    options: string[];
    rounds: number;
    seconds: number;
    revealSeconds: number;
    show: "panel" | "rock-paper-scissors";
    score: { by: "beats"; beats: Record<string, string[]> };
  };
};

const REFS = ["p1", "p2"] as const;
/** What Space can draw for `rock-paper-scissors`, and how long it takes. */
const RPS = ["paper", "rock", "scissors"];
const RPS_SECONDS = 5;
/** Rounds in a row in which nobody chose, after which the game ends. */
const IDLE_ROUNDS = 2;

class SealedRound implements Round {
  outcome: Outcome | null = null;
  private round = 1;
  private stage: "choose" | "reveal" = "choose";
  private ends: number;
  private revealedAt = 0;
  private readonly choice: Record<Ref, number | null> = { p1: null, p2: null };
  private readonly score: Record<Ref, number> = { p1: 0, p2: 0 };
  private roundWinner: Ref | null = null;
  private idle = 0;

  constructor(
    private readonly rules: SealedRules["sealed"],
    now: number
  ) {
    this.ends = now + rules.seconds * 1000;
  }

  move(ref: Ref, _fn: string, args: unknown, turn: unknown, now: number): MoveRefusal | null {
    if (this.outcome || this.stage !== "choose" || turn !== this.round) return "not-now";
    const a = wholeArgs(args, { option: this.rules.options.length });
    if (!a) return "not-allowed";
    if (this.choice[ref] !== null) return "already";
    this.choice[ref] = a.option!;
    if (REFS.every((r) => this.choice[r] !== null)) this.reveal(now);
    return null;
  }

  private name(ref: Ref): string | null {
    const c = this.choice[ref];
    return c === null ? null : this.rules.options[c]!;
  }

  private beats(a: Ref): boolean {
    const mine = this.name(a);
    const theirs = this.name(other(a));
    if (mine === null) return false;
    return theirs === null || (this.rules.score.beats[mine] ?? []).includes(theirs);
  }

  private reveal(now: number): void {
    this.stage = "reveal";
    this.revealedAt = now;
    this.ends = now + this.rules.revealSeconds * 1000;
    this.roundWinner = REFS.find((r) => this.beats(r)) ?? null;
    if (this.roundWinner) this.score[this.roundWinner]++;
    this.idle = REFS.every((r) => this.choice[r] === null) ? this.idle + 1 : 0;
  }

  deadline(): number {
    return this.ends;
  }

  expire(now: number): void {
    if (this.outcome) return;
    if (this.stage === "choose") return this.reveal(now);
    const lead = Math.abs(this.score.p1 - this.score.p2);
    const left = this.rules.rounds - this.round;
    // Nobody can catch up any more, or nobody is playing.
    if (left === 0 || lead > left || this.idle >= IDLE_ROUNDS) {
      const winners: Ref[] = lead === 0 ? [] : [this.score.p1 > this.score.p2 ? "p1" : "p2"];
      this.outcome = { winners, why: this.idle >= IDLE_ROUNDS ? "timeout" : "score" };
      return;
    }
    this.round++;
    this.stage = "choose";
    this.choice.p1 = this.choice.p2 = null;
    this.roundWinner = null;
    this.ends = now + this.rules.seconds * 1000;
  }

  leave(ref: Ref): void {
    this.outcome ??= { winners: [other(ref)], why: "left" };
  }

  view(): Record<string, unknown> {
    const open = this.stage === "reveal";
    return {
      turn: this.round,
      rounds: this.rules.rounds,
      stage: this.stage,
      options: this.rules.options,
      chosen: REFS.filter((r) => this.choice[r] !== null),
      choices: open ? { p1: this.name("p1"), p2: this.name("p2") } : null,
      roundWinner: open ? this.roundWinner : null,
    };
  }

  you(ref: Ref): Record<string, unknown> {
    return { choice: this.name(ref) };
  }

  active(): Ref[] {
    return this.outcome || this.stage !== "choose" ? [] : REFS.filter((r) => this.choice[r] === null);
  }

  scores(): Record<Ref, number> {
    return { ...this.score };
  }

  show(now: number): WorldShow | null {
    if (this.rules.show !== "rock-paper-scissors" || this.outcome) return null;
    return this.stage === "choose"
      ? { stage: "choose", locked: [this.choice.p1 !== null, this.choice.p2 !== null] }
      : { stage: "reveal", choices: [this.name("p1"), this.name("p2")], msAgo: now - this.revealedAt };
  }
}

const isNames = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((x) => typeof x === "string" && /^[a-z][a-z0-9-]{0,23}$/.test(x)) && new Set(v).size === v.length;

export const sealedKind: GameKind = {
  capability: "sealed",
  calls: ["sealed.submit"],
  problems(rules) {
    const out = fieldProblems("rules.sealed", rules.sealed, {
      options: (v) => (isNames(v) && v.length >= 2 && v.length <= 6 ? null : "must be 2 to 6 different names in lowercase letters"),
      rounds: whole(1, 20),
      seconds: whole(5, 60),
      revealSeconds: whole(2, 10),
      show: oneOf("panel", "rock-paper-scissors"),
      score: (v) => {
        const s = v as { by?: unknown; beats?: unknown } | null;
        if (s?.by === "answer") return '"answer" (quizzes) is not available yet';
        return fieldProblems("score", v, {
          by: oneOf("beats"),
          beats: (b) => (b && typeof b === "object" && !Array.isArray(b) && Object.values(b).every(isNames) ? null : "must list what each option beats"),
        })[0]?.replace(/^score/, "") ?? null;
      },
    });
    if (out.length > 0) return out;
    const s = (rules as SealedRules).sealed;
    for (const [winner, losers] of Object.entries(s.score.beats)) {
      for (const name of [winner, ...losers]) {
        if (!s.options.includes(name)) out.push(`rules.sealed.score.beats names "${name}", which is not an option`);
      }
      for (const loser of losers) {
        if (loser === winner || s.score.beats[loser]?.includes(winner)) out.push(`rules.sealed.score.beats: "${winner}" and "${loser}" cannot both win`);
      }
    }
    if (s.show === "rock-paper-scissors") {
      if ([...s.options].sort().join() !== RPS.join()) out.push('rules.sealed.show "rock-paper-scissors" needs exactly the options rock, paper and scissors');
      if (s.revealSeconds < RPS_SECONDS) out.push(`rules.sealed.revealSeconds must be at least ${RPS_SECONDS} for the animation`);
      const usual: Record<string, string> = { rock: "scissors", paper: "rock", scissors: "paper" };
      if (RPS.some((o) => s.score.beats[o]?.join() !== usual[o])) out.push('rules.sealed.show "rock-paper-scissors" needs the usual rules');
    }
    return out;
  },
  start: (rules, { now }) => new SealedRound((rules as SealedRules).sealed, now),
};
