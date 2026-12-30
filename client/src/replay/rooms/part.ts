import type { StageView } from "../../game/stageView.js";
import type { Change } from "../api.js";
import type { Scene } from "../scenes.js";

export type Line = Change[1];

/** Who the room is seen as: in some rooms a player sees things of their own. */
export type Eye = {
  subject: string;
  nameOf: (address: string) => string;
  /** Whoever the camera is on, for a room that is seen as nobody. */
  follows?: string;
  /** The Wilds zone they were in last, 1 to 6; 0 when that is not known. */
  wildsZone: number;
  /** Ends of this game in the Experience Hall that they had seen in a row before `t`. */
  hallEnds?: (game: string, t: number) => number;
};

/**
 * One kind of thing a room can show besides its blocks and players. It is told every line of the
 * recording in order, and draws what they come to. All times are those of the recording, so
 * pausing, jumping and other speeds need nothing of their own.
 */
export interface RoomPart {
  /** Forget everything: another recording follows, or the same one from its start. */
  clear(scene: Scene): void;
  /** `fresh`: just said, so it is seen happening. Otherwise only what is left of it counts. */
  take(m: Line, at: number, fresh: boolean, eye: Eye): void;
  draw(t: number, eye: Eye): void;
  /** What a player reads on top of the picture, or "". */
  board?(t: number, eye: Eye): string;
  /** What lies over the picture of the room, for a Clip. */
  drawOver?(g: CanvasRenderingContext2D, w: number, h: number): void;
  /** False while the last `draw` still has to load something. Time waits for it. */
  readonly ready?: boolean;
  /** All of this floor was in view for the players. */
  field?(): StageView | null;
}

/** Seconds on the clock of the recording since the last call; none while it stands still. */
export class Ticker {
  private last = 0;
  since(t: number): number {
    const dt = Math.min(0.1, Math.max(0, (t - this.last) / 1000));
    this.last = t;
    return dt;
  }
}

/** `1:05` */
export function countdown(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
