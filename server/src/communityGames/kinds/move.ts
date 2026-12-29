/** Each player has one piece. The square a piece leaves is gone, and whoever cannot move loses. */
import { fieldProblems, oneOf, other, turnsProblems, whole, wholeArgs, type RoundKind, type MoveRefusal, type Outcome, type Ref, type Round, type Turns } from "./types.js";

type MoveRules = {
  move: { width: number; height: number; directions: "all" | "straight"; reach: number; behind: "gone"; win: "last-to-move" };
  turns: Turns;
};

type Square = { x: number; y: number };

const STRAIGHT = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const ALL = [...STRAIGHT, [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

class MoveRound implements Round {
  outcome: Outcome | null = null;
  private readonly gone: boolean[];
  private readonly at: Record<Ref, Square>;
  private turn = 0;
  private from: Square | null = null;
  private last: Square | null = null;
  /** Where the player whose turn it is can go. Never empty while the game runs. */
  private moves: Square[];
  private turnEnds: number;

  constructor(
    private readonly rules: MoveRules,
    private next: Ref,
    now: number
  ) {
    const { width, height } = rules.move;
    this.gone = Array<boolean>(width * height).fill(false);
    // Opposite each other, also when the middle falls between two squares.
    const x = Math.floor((width - 1) / 2);
    this.at = { p1: { x, y: height - 1 }, p2: { x: width - 1 - x, y: 0 } };
    this.moves = this.movesOf(next);
    this.turnEnds = now + rules.turns.seconds * 1000;
  }

  private free(x: number, y: number): boolean {
    const { width, height } = this.rules.move;
    const taken = Object.values(this.at).some((p) => p.x === x && p.y === y);
    return x >= 0 && y >= 0 && x < width && y < height && !taken && !this.gone[y * width + x];
  }

  /** In a line, until something is in the way. */
  private movesOf(ref: Ref): Square[] {
    const { directions, reach } = this.rules.move;
    const p = this.at[ref];
    const out: Square[] = [];
    for (const [dx, dy] of directions === "all" ? ALL : STRAIGHT) {
      for (let i = 1; i <= reach && this.free(p.x + dx * i, p.y + dy * i); i++) out.push({ x: p.x + dx * i, y: p.y + dy * i });
    }
    return out;
  }

  move(ref: Ref, _fn: string, args: unknown, turn: unknown, now: number): MoveRefusal | null {
    const { width, height } = this.rules.move;
    if (this.outcome) return "not-now";
    if (ref !== this.next) return "not-your-turn";
    if (turn !== this.turn) return "not-now";
    const a = wholeArgs(args, { x: width, y: height });
    const to = a && this.moves.find((m) => m.x === a.x && m.y === a.y);
    if (!to) return "not-allowed";
    this.from = this.at[ref];
    this.gone[this.from.y * width + this.from.x] = true;
    this.at[ref] = this.last = to;
    this.turn++;
    this.next = other(ref);
    this.moves = this.movesOf(this.next);
    if (this.moves.length === 0) this.outcome = { winners: [ref], why: "stuck" };
    this.turnEnds = now + this.rules.turns.seconds * 1000;
    return null;
  }

  deadline(): number {
    return this.turnEnds;
  }
  expire(): void {
    this.outcome ??= { winners: [other(this.next)], why: "timeout" };
  }
  leave(ref: Ref): void {
    this.outcome ??= { winners: [other(ref)], why: "left" };
  }
  view(): Record<string, unknown> {
    const { width, height } = this.rules.move;
    const cells = this.gone.map((g): string => (g ? "#" : "."));
    cells[this.at.p1.y * width + this.at.p1.x] = "1";
    cells[this.at.p2.y * width + this.at.p2.x] = "2";
    return {
      turn: this.turn,
      next: this.outcome ? null : this.next,
      width,
      height,
      cells: Array.from({ length: height }, (_, y) => cells.slice(y * width, (y + 1) * width).join("")).join("/"),
      from: this.from,
      last: this.last,
      moves: this.outcome ? [] : this.moves,
    };
  }
  you(): null {
    return null;
  }
  active(): Ref[] {
    return this.outcome ? [] : [this.next];
  }
  scores(): null {
    return null;
  }
  show(): null {
    return null;
  }
  ownFinish(): boolean {
    return false;
  }
}

export const moveKind: RoundKind = {
  capability: "move",
  calls: ["move.to"],
  parts: ["move", "turns"],
  problems: (rules) => [
    ...fieldProblems("rules.move", rules.move, {
      width: whole(4, 10),
      height: whole(4, 10),
      directions: oneOf("all", "straight"),
      reach: whole(1, 9),
      behind: oneOf("gone"),
      win: oneOf("last-to-move"),
    }),
    ...turnsProblems(rules.turns),
  ],
  start: (rules, { first, now }) => new MoveRound(rules as MoveRules, first, now),
};
