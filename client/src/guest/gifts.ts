/**
 * Presents in the sky of Big Bounce (`bounceTable.ts`). One hangs there every few jumps, always where they get with
 * the next one, and in it is a hat (`hats.ts`). So there is something to get, also while the next level is far away.
 */
import { standard } from "../../../server/src/communityGames/kinds/bounceRules.js";
import type { PlaceMark } from "../communityGames/types.js";
import { Found } from "./found.js";
import type { Hat } from "./hats.js";

/** So many jumps until the next one: soon in the beginning, and then it takes longer. */
const WAITS = [2, 2, 3, 3, 4, 5, 7, 9, 12, 15, 18, 22];
/** So much of a jump as high as this one leads to it. */
const NEAR = 0.8;
const LOWEST = 20;

type Flight = { n: number; at: number; v: number; rests: boolean };

export class Gifts {
  readonly found = new Found();
  /** How high it hangs, in tenths of a meter. */
  private hangs: number | null = null;
  private jump = -1;
  private jumps = 0;
  private got = 0;
  private timer = 0;

  /** `tell`: one hangs there now. `gets`: they have got one. */
  constructor(private readonly tell: () => void, private readonly gets: (hat: Hat) => void) {}

  marks(): PlaceMark[] {
    return this.hangs === null ? [] : [{ address: "", name: "", points: this.hangs, ever: false, gift: true }];
  }

  /** The jump that goes on, by the clock of the place. */
  flies(f: Flight, now: number): void {
    if (f.rests || f.n === this.jump || this.found.all) return;
    this.jump = f.n;
    this.jumps++;
    const top = standard.meters(f.v) * 10;
    if (this.hangs !== null && top > this.hangs) {
      this.timer = window.setTimeout(() => this.open(), Math.max(0, f.at + standard.when(f.v, this.hangs / 10)[0] - now));
      return;
    }
    // Lower, should they have fallen.
    if (this.hangs === null && this.jumps < (WAITS[this.got] ?? WAITS.at(-1)!)) return;
    this.hangs = Math.max(LOWEST, Math.round(top * NEAR));
    this.tell();
  }
  private open(): void {
    this.hangs = null;
    this.jumps = 0;
    this.got++;
    const hat = this.found.open();
    this.tell();
    if (hat) this.gets(hat);
  }

  /** A new run, or none any more. */
  clear(): void {
    clearTimeout(this.timer);
    this.found.clear();
    this.hangs = null;
    this.jump = -1;
    this.jumps = this.got = 0;
  }
}
