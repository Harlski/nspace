/**
 * Rusty, the robot on the trampoline beside somebody who plays alone (`bounceTable.ts`). He tries hard, stays near
 * them, and when he gets ahead he turns once too often and lands on his head. He jumps by the rules of the game like
 * anybody else (`bounceSolo.ts`), and nobody can take him for a person.
 */
import { airMs, angleAt, peak, spinOf } from "../../../server/src/communityGames/kinds/bounceRules.js";

export const ROBOT = { address: "robot", name: "Rusty" } as const;
/** When he first tucks in, and how long he has to have his feet down again. */
const ON_MS = 90;
const READY_MS = 190;
/** So much higher than they are is enough. Then he shows off. */
const AHEAD = 2.5;
const SHOWS_OFF = 0.75;
const SLIPS = 0.16;
/** How exactly he lets go, in milliseconds. */
const SHAKES = 55;

export type Thrown = { n: number; at: number; v: number; from: number; x: number };
type Move = (fn: string, args: unknown) => unknown;

export class Robot {
  private jump: Thrown | null = null;
  private held: number[] = [];
  private sent = 0;
  private home: number | null = null;
  private to = 0;
  private falls = 0;

  /** `high`: how high they get now, in meters. */
  constructor(private readonly chance: () => number, private readonly high: () => number) {}

  thrown(j: Thrown): void {
    this.home ??= j.x;
    this.jump = j;
    this.sent = 0;
    const air = airMs(j.v);
    const spin = spinOf(j.v);
    const turns = Math.max(1, Math.floor(((air - READY_MS - ON_MS) / 1000) * spin * 0.85 / 360));
    // Never twice in a row, and not in his first jumps.
    const slips = j.n > 4 && this.falls === 0 && this.chance() < (peak(j.v) > this.high() + AHEAD ? SHOWS_OFF : SLIPS);
    this.falls = slips ? 2 : Math.max(0, this.falls - 1);
    const until = ON_MS + (((turns + (slips ? 0.5 : 0)) * 360 - angleAt(j.v, j.from, [], ON_MS)) / spin) * 1000;
    this.held = [ON_MS, Math.round(Math.min(air, until + (slips ? 0 : (this.chance() - 0.5) * 2 * SHAKES)))];
    this.to = this.home + (this.chance() - 0.5) * 0.8;
  }
  rests(): void {
    this.jump = null;
  }

  /** `now`: on the clock of the place. */
  step(now: number, move: Move): void {
    const j = this.jump;
    if (!j) return;
    const ms = now - j.at;
    const air = airMs(j.v);
    const dx = ((this.to - j.x) / air) * 1000;
    const at = (t: number): number => j.x + (dx * t) / 1000;
    while (this.sent < this.held.length && ms >= this.held[this.sent]!) {
      move("bounce.air", { n: j.n, ms: this.held[this.sent], on: this.sent % 2 ? 0 : 1, x: at(this.held[this.sent]!), dx });
      this.sent++;
    }
    if (ms < air) return;
    this.jump = null;
    move("bounce.land", { n: j.n, held: this.held, x: at(air), lights: [], wave: 0 });
  }
}

const SIDE = 256;
/** What he looks like: a screen with two eyes in a hexagon of steel. */
export function robotFace(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIDE;
  const g = canvas.getContext("2d")!;
  const m = SIDE / 2;
  const six = (r: number): void => {
    g.beginPath();
    for (let i = 0; i < 6; i++) g.lineTo(m + r * Math.cos((i * Math.PI) / 3), m + r * Math.sin((i * Math.PI) / 3));
    g.closePath();
  };
  const box = (x: number, y: number, w: number, h: number, r: number, color: string): void => {
    g.fillStyle = color;
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    g.fill();
  };
  six(126);
  g.fillStyle = "#6f7f9f";
  g.fill();
  six(114);
  g.fillStyle = "#b9c6dd";
  g.fill();
  for (let i = 0; i < 6; i++) {
    g.beginPath();
    g.arc(m + 98 * Math.cos((i * Math.PI) / 3), m + 98 * Math.sin((i * Math.PI) / 3), 7, 0, 7);
    g.fillStyle = "#6f7f9f";
    g.fill();
  }
  // Where the rust is.
  g.fillStyle = "#d9793a";
  for (const [x, y, rx, ry] of [[70, 190, 20, 9], [92, 202, 12, 7], [184, 46, 17, 7], [168, 40, 9, 5]] as const) {
    g.beginPath();
    g.ellipse(x, y, rx, ry, -0.3, 0, 7);
    g.fill();
  }
  box(56, 72, 144, 92, 30, "#232a47");
  for (const x of [98, 158]) {
    g.beginPath();
    g.arc(x, 112, 21, 0, 7);
    g.fillStyle = "#63f5e0";
    g.fill();
    g.beginPath();
    g.arc(x + 5, 116, 9, 0, 7);
    g.fillStyle = "#232a47";
    g.fill();
  }
  // Teeth.
  box(98, 176, 60, 20, 6, "#232a47");
  for (const x of [104, 118, 132, 146]) box(x, 180, 8, 12, 2, "#fff");
  return canvas;
}
