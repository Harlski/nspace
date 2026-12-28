type Point = { readonly x: number; readonly y: number };
type Pair = { x: number; y: number; dist: number; angle: number };

/** The fingers have to go this far before it is clear what they are doing. */
const COMMIT_PX = 12;

/** What two fingers did since the last time: only one of these for as long as they stay down. */
export type TwoFingerMove = {
  /** Apart, more than 1; together, less. */
  spread: number;
  turn: number;
  /** Both up or down, in pixels. */
  slide: number;
  /** Between the fingers. */
  x: number;
  y: number;
};

function pairOf(a: Point, b: Point): Pair {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, dist: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)), angle: Math.atan2(b.y - a.y, b.x - a.x) };
}

function between(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

/** Tells zooming, turning and tilting apart, so that a zoom does not also turn the room a little. */
export class TwoFingers {
  private readonly first: Pair;
  private last: Pair;
  private doing: "spread" | "turn" | "slide" | null = null;

  constructor(a: Point, b: Point) {
    this.first = this.last = pairOf(a, b);
  }

  /** The fingers in the order they were given at first. Null while it is not clear yet. */
  move(a: Point, b: Point): TwoFingerMove | null {
    const now = pairOf(a, b);
    if (!this.doing) {
      const went = [
        ["spread", Math.abs(now.dist - this.first.dist)],
        ["turn", Math.abs(between(this.first.angle, now.angle)) * this.first.dist],
        ["slide", Math.abs(now.y - this.first.y)],
      ] as const;
      const most = went.reduce((x, y) => (y[1] > x[1] ? y : x));
      if (most[1] < COMMIT_PX) return null;
      this.doing = most[0];
      // From here on, so that nothing jumps.
      this.last = now;
    }
    const { last, doing } = this;
    this.last = now;
    return {
      spread: doing === "spread" ? now.dist / last.dist : 1,
      turn: doing === "turn" ? between(last.angle, now.angle) : 0,
      slide: doing === "slide" ? now.y - last.y : 0,
      x: now.x,
      y: now.y,
    };
  }
}
