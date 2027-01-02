/**
 * Levels in the sky of Big Bounce (`bounceTable.ts`), so that there is always something to reach: at the height of the
 * next one hangs a row of balloons (`balloons.js` in the game), and whoever bursts them is told which level that was.
 */
import { t } from "@nspace/i18n";
import { standard } from "../../../server/src/communityGames/kinds/bounceRules.js";
import type { PlaceMark } from "../communityGames/types.js";
import { el } from "../connected/coursesDom.js";

/** In tenths of a meter. */
export const LEVELS: readonly number[] = [50, 65, 85, 105, 130, 160, 195, 235, 280, 335, 400, 475, 560, 660, 780, 920, 1080, 1270, 1500];
const POPS_MS = 1300;
const PIECES = 26;
const COLORS = ["#ffc107", "#ff5d8f", "#38b6ff", "#5ddb8a", "#a374ff", "#fff"];

type Flight = { n: number; at: number; v: number; rests: boolean };

export class Levels {
  /** How high this jump goes on the way to the next level. */
  readonly bar = el("span", "level-bar", el("i"));
  readonly next = el("span", "level-badge");
  /** What they have just reached. */
  readonly pop = el("div", "level-pop");
  done = 0;
  private jump = -1;
  private readonly due = new Set<number>();

  /** `tell`: others hang there now. `hear`: they have got past one. */
  constructor(private readonly tell: () => void, private readonly hear: (level: number) => void) {
    this.pop.setAttribute("role", "status");
    this.show();
  }

  marks(): PlaceMark[] {
    const points = LEVELS[this.done];
    return points ? [{ address: "", name: "", points, ever: false, level: this.done + 1 }] : [];
  }

  /** The jump that goes on, by the clock of the place. Where it ends is known from its beginning. */
  flies(f: Flight, now: number): void {
    if (f.rests || f.n === this.jump) return;
    this.jump = f.n;
    const top = standard.meters(f.v) * 10;
    const goal = LEVELS[this.done];
    if (goal) this.bar.style.setProperty("--to", String(Math.min(1, top / goal)));
    for (let i = this.done; i < LEVELS.length && LEVELS[i]! <= top; i++) {
      const timer = window.setTimeout(() => {
        this.due.delete(timer);
        this.reach(i + 1);
      }, Math.max(0, f.at + standard.when(f.v, LEVELS[i]! / 10)[0] - now));
      this.due.add(timer);
    }
  }

  private reach(level: number): void {
    if (level <= this.done) return;
    this.done = level;
    this.show();
    this.tell();
    this.hear(level);
    const pieces = Array.from({ length: PIECES }, (_, i) => {
      const piece = el("i");
      const turn = (i / PIECES) * 2 * Math.PI + Math.random() * 0.4;
      const far = 70 + Math.random() * 110;
      piece.style.cssText = `--x:${(far * Math.cos(turn)).toFixed()}px;--y:${(far * Math.sin(turn) * 0.8).toFixed()}px;--r:${(Math.random() * 720 - 360).toFixed()}deg;background:${COLORS[i % COLORS.length]}`;
      return piece;
    });
    const one = el("div", "", ...pieces, el("b", "", t("guest.level", { n: level })));
    this.pop.replaceChildren(one);
    const timer = window.setTimeout(() => {
      this.due.delete(timer);
      one.remove();
    }, POPS_MS);
    this.due.add(timer);
  }
  private show(): void {
    const more = this.done < LEVELS.length;
    this.bar.hidden = this.next.hidden = !more;
    this.next.textContent = String(this.done + 1);
  }

  /** A new run, or none any more. */
  clear(): void {
    for (const timer of this.due) clearTimeout(timer);
    this.due.clear();
    this.pop.replaceChildren();
    this.jump = -1;
    this.done = 0;
    this.bar.style.setProperty("--to", "0");
    this.show();
  }
}
