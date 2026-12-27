/** Two players take turns placing pieces; a line of one player's pieces wins. */
import { fieldProblems, oneOf, other, whole, wholeArgs, type GameKind, type MoveRefusal, type Outcome, type Ref, type Round } from "./types.js";

type BoardRules = {
  board: { width: number; height: number; place: "any-empty" | "drop"; win: { line: number }; full: "draw" };
  turns: { first: "random" | "inviter"; seconds: number; timeout: "forfeit" };
};

const PIECE: Record<Ref, string> = { p1: "1", p2: "2" };
const DIRECTIONS = [[1, 0], [0, 1], [1, 1], [1, -1]] as const;

class BoardRound implements Round {
  outcome: Outcome | null = null;
  private readonly cells: string[];
  private turn = 0;
  private last: { x: number; y: number } | null = null;
  private line: { x: number; y: number }[] | null = null;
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
    this.cells[y * width + x] = PIECE[ref];
    this.last = { x, y };
    this.turn++;
    this.line = this.lineThrough(x, y, win.line);
    if (this.line) this.outcome = { winners: [ref], why: "line" };
    else if (this.turn === this.cells.length) this.outcome = { winners: [], why: "full" };
    this.next = other(ref);
    this.turnEnds = now + this.rules.turns.seconds * 1000;
    return null;
  }

  private at(x: number, y: number): string {
    const { width, height } = this.rules.board;
    return x < 0 || y < 0 || x >= width || y >= height ? "" : this.cells[y * width + x]!;
  }

  /** Only a line through the new piece can be new. */
  private lineThrough(x: number, y: number, need: number): { x: number; y: number }[] | null {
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
    return { turn: this.turn, next: this.outcome ? null : this.next, width, height, place, cells: rows.join("/"), last: this.last, line: this.line };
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
}

export const boardKind: GameKind = {
  capability: "board",
  calls: ["board.place"],
  problems(rules) {
    const out = [
      ...fieldProblems("rules.board", rules.board, {
        width: whole(3, 15),
        height: whole(3, 15),
        place: oneOf("any-empty", "drop"),
        win: (v) => fieldProblems("win", v, { line: whole(3, 6) })[0]?.replace(/^win/, "") ?? null,
        full: oneOf("draw"),
      }),
      ...fieldProblems("rules.turns", rules.turns, {
        first: oneOf("random", "inviter"),
        seconds: whole(10, 120),
        timeout: oneOf("forfeit"),
      }),
    ];
    if (out.length === 0) {
      const { width, height, win } = (rules as BoardRules).board;
      if (win.line > Math.max(width, height)) out.push("rules.board.win.line is longer than the board");
    }
    return out;
  },
  start: (rules, { first, now }) => new BoardRound(rules as BoardRules, first, now),
};
