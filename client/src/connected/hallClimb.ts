/**
 * Up on the board: the row of this player passes those it has just got ahead of, and at the top it gets the crown.
 * Everything is where `frame` puts it, so a recording shows the same.
 */
import { el } from "./coursesDom.js";
import { worthOf } from "./hallWorth.js";
import type { HallBeat, HallClimb } from "./hallTypes.js";

export const CROWN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7.500 8 11.500 12 4.500 16 11.500 21 7.500 19.200 18.500H4.800z"/></svg>';
/** The rows are seen first, and then it goes up. */
const WAIT_MS = 260;
const PASS_MS = 340;

const easeBoth = (p: number): number => (p < 0.5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2);
const part = (t: number, a: number, b: number): number => Math.min(1, Math.max(0, (t - a) / (b - a)));

/** What a run has got past so far. 1: the best of this player. 2: everybody on the board. */
export type Beaten = 0 | 1 | 2;
export function beaten(beat: HallBeat | undefined, points: number): Beaten {
  if (!beat) return 0;
  return beat.top !== null && points > beat.top ? 2 : beat.own !== null && points > beat.own ? 1 : 0;
}

export class Climb {
  readonly root = el("ol", "cww-climb");
  private rows: Array<{ li: HTMLElement; place: HTMLElement; to: number; is: number; /** Which of the passes is about it. */ pass: number }> = [];
  private mine = { to: 0, passes: 0 };
  private heard = 0;

  /** `passed`: they got ahead of one more, the first of them is 1. */
  constructor(private readonly passed: (n: number) => void = () => {}) {
    this.root.setAttribute("aria-hidden", "true");
    this.root.hidden = true;
  }

  set(climb: HallClimb | undefined): void {
    this.root.hidden = !climb;
    this.heard = 0;
    this.root.classList.remove("is-done", "is-first");
    if (!climb) return void this.root.replaceChildren();
    const at = Math.max(0, climb.rows.findIndex((r) => r.me));
    const below = climb.rows.length - 1 - at;
    const passes = Math.max(0, Math.min(below, (climb.from ?? Infinity) - (climb.rows[at]?.place ?? 1)));
    this.mine = { to: at, passes };
    this.rows = climb.rows.map((r, i) => {
      const place = el("i", "", String(r.place));
      const li = el("li", r.me ? "is-me" : "", place, el("span", "", r.name), worthOf(r, true));
      if (r.place === 1 && r.me) li.insertAdjacentHTML("beforeend", `<em>${CROWN}</em>`);
      return { li, place, to: i, is: r.place, pass: i > at && i <= at + passes ? at + passes - i : -1 };
    });
    this.root.style.setProperty("--rows", String(climb.rows.length));
    this.root.dataset.first = String(climb.rows[at]?.place === 1);
    this.root.replaceChildren(...this.rows.map((r) => r.li));
    this.frame(-1);
  }

  /** Until they are where they belong. */
  get ms(): number {
    return this.root.hidden ? 0 : WAIT_MS + this.mine.passes * PASS_MS;
  }

  frame(ms: number): void {
    if (this.root.hidden) return;
    const { to, passes } = this.mine;
    const done = part(ms, WAIT_MS, WAIT_MS + passes * PASS_MS) * passes;
    // One after the other, and for a moment next to each.
    const risen = Math.floor(done) + easeBoth(done % 1);
    this.rows.forEach((r, i) => {
      const own = i === to;
      const gone = r.pass < 0 ? 1 : easeBoth(part(done, r.pass, r.pass + 1));
      const at = own ? to + passes - risen : r.to - (r.pass < 0 ? 0 : 1 - gone);
      r.li.style.setProperty("--at", at.toFixed(3));
      const place = String(own ? r.is + Math.round(passes - risen) : r.pass >= 0 && gone < 0.5 ? r.is - 1 : r.is);
      if (r.place.textContent !== place) r.place.textContent = place;
    });
    const over = ms >= this.ms;
    this.root.classList.toggle("is-done", over);
    const n = Math.floor(done + 0.5);
    if (n > this.heard) this.passed((this.heard = n));
  }
}
