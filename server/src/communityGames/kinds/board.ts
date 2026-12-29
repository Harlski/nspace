/** Two players take turns placing pieces; a line of one player's pieces wins. */
import { fieldProblems, oneOf, other, turnsProblems, whole, wholeArgs, type RoundKind, type MoveRefusal, type Outcome, type Ref, type Round, type Turns } from "./types.js";

type BoardRules = {
  board: { width: number; height: number; place: "any-empty" | "drop"; win: { line: number }; full: "draw"; keep?: number };
  turns: Turns;
};

type Square = { x: number; y: number };

const PIECE: Record<Ref, string> = { p1: "1", p2: "2" };
const DIRECTIONS = [[1, 0], [0, 1], [1, 1], [1, -1]] as const;

class BoardRound implements Round {
  outcome: Outcome | null = null;
  private readonly cells: string[];
  private turn = 0;
  private last: Square | null = null;
  private line: Square[] | null = null;
  /** Each player's pieces on the board, oldest first. */
  private readonly placed: Record<Ref, Square[]> = { p1: [], p2: [] };
  private turnEnds: number;

  constructor(
    private readonly rules: BoardRules,
    private next: Ref,
    now: number
  ) {
    this.cells = Array<string>(rules.board.width * rules.board.height).fill(".");
    this.turnEnds = now + rules.turns.seconds * 1000;
  }

  move(ref: Ref, _fn: string, args: unknown, turn: unknown, now: number): MoveRefusal | null {
    const { width, height, place, win } = this.rules.board;
    if (this.outcome) return "not-now";
    if (ref !== this.next) return "not-your-turn";
    if (turn !== this.turn) return "not-now";
    let x: number;
    let y: number;
    if (place === "drop") {
      const a = wholeArgs(args, { x: width });
      if (!a) return "not-allowed";
      x = a.x!;
      y = height - 1;
      while (y >= 0 && this.at(x, y) !== ".") y--;
      if (y < 0) return "not-allowed";
    } else {
      const a = wholeArgs(args, { x: width, y: height });
      if (!a || this.at(a.x!, a.y!) !== ".") return "not-allowed";
      x = a.x!;
      y = a.y!;
    }
    // The oldest goes before the line is looked for, so it never counts for one.
    const gone = this.leaving();
    if (gone) {
      this.placed[ref].shift();
      this.cells[gone.y * width + gone.x] = ".";
    }
    this.cells[y * width + x] = PIECE[ref];
    this.last = { x, y };
    this.placed[ref].push(this.last);
    this.turn++;
    this.line = this.lineThrough(x, y, win.line);
    if (this.line) this.outcome = { winners: [ref], why: "line" };
    else if (!this.cells.includes(".")) this.outcome = { winners: [], why: "full" };
    this.next = other(ref);
    this.turnEnds = now + this.rules.turns.seconds * 1000;
    return null;
  }

  /** The piece that the next move takes off the board, with `keep`. */
  private leaving(): Square | null {
    const mine = this.placed[this.next];
    return !this.outcome && mine.length === this.rules.board.keep ? mine[0]! : null;
  }

  private at(x: number, y: number): string {
    const { width, height } = this.rules.board;
    return x < 0 || y < 0 || x >= width || y >= height ? "" : this.cells[y * width + x]!;
  }

  /** Only a line through the new piece can be new. */
  private lineThrough(x: number, y: number, need: number): Square[] | null {
    const piece = this.at(x, y);
    for (const [dx, dy] of DIRECTIONS) {
      const line = [{ x, y }];
      for (const way of [1, -1]) {
        for (let i = 1; this.at(x + dx * i * way, y + dy * i * way) === piece; i++) {
          line.push({ x: x + dx * i * way, y: y + dy * i * way });
        }
      }
      if (line.length >= need) return line;
    }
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
    const { width, height, place } = this.rules.board;
    const rows = Array.from({ length: height }, (_, y) => this.cells.slice(y * width, (y + 1) * width).join(""));
    return {
      turn: this.turn,
      next: this.outcome ? null : this.next,
      width,
      height,
      place,
      cells: rows.join("/"),
      last: this.last,
      leaving: this.leaving(),
      line: this.line,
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

export const boardKind: RoundKind = {
  capability: "board",
  calls: ["board.place"],
  parts: ["board", "turns"],
  problems(rules) {
    const out = [
      ...fieldProblems(
        "rules.board",
        rules.board,
        {
          width: whole(3, 15),
          height: whole(3, 15),
          place: oneOf("any-empty", "drop"),
          win: (v) => fieldProblems("win", v, { line: whole(3, 6) })[0]?.replace(/^win/, "") ?? null,
          full: oneOf("draw"),
        },
        { keep: whole(3, 20) }
      ),
      ...turnsProblems(rules.turns),
    ];
    if (out.length === 0) {
      const { width, height, place, win, keep } = (rules as BoardRules).board;
      if (win.line > Math.max(width, height)) out.push("rules.board.win.line is longer than the board");
      if (keep !== undefined && keep < win.line) out.push("rules.board.keep is too small for a line");
      // Taking a piece out of a column would leave a hole under the others.
      if (keep !== undefined && place === "drop") out.push('rules.board.keep needs place "any-empty"');
    }
    return out;
  },
  start: (rules, { first, now }) => new BoardRound(rules as BoardRules, first, now),
};
