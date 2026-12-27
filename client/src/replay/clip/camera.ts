import type { View } from "../api.js";

export const MOVES = {
  still: "Still",
  turn: "Turn around",
  in: "Move in",
  out: "Move out",
} as const;
export type Move = keyof typeof MOVES;

/** Starts and ends softly. */
const soft = (f: number): number => f * f * (3 - 2 * f);
const TURN = Math.PI / 2;
const NEAR = 0.6;

/** What a move adds to the view after `f` (0–1) of the Clip. */
function moved(move: Move, f: number): { yaw: number; size: number } {
  const k = soft(Math.min(1, Math.max(0, f)));
  return {
    yaw: move === "turn" ? TURN * k : 0,
    size: move === "in" ? 1 + (NEAR - 1) * k : move === "out" ? 1 + (1 / NEAR - 1) * k : 1,
  };
}

/**
 * The camera of a Clip. It begins where the admin left it. Turning or zooming by hand at any
 * time during the Clip moves the beginning along, so what you see is always what you get.
 */
export class ClipCamera {
  move: Move = "still";
  private from: { yaw: number; size: number };
  private last: { yaw: number; size: number };
  private lastAdd = { yaw: 0, size: 1 };

  constructor(view: View) {
    this.from = this.last = { yaw: view.yaw, size: view.size };
  }

  /** The turn and size after `f` of the Clip, given what the view is now. */
  at(f: number, now: { yaw: number; size: number }): { yaw: number; size: number } {
    const add = moved(this.move, f);
    if (Math.abs(now.yaw - this.last.yaw) > 1e-6 || Math.abs(now.size - this.last.size) > 1e-6) {
      this.from = { yaw: now.yaw - this.lastAdd.yaw, size: now.size / this.lastAdd.size };
    }
    this.lastAdd = add;
    this.last = { yaw: this.from.yaw + add.yaw, size: this.from.size * add.size };
    return this.last;
  }
}
