/** What they have found: how many hats, in the corner of a game, and the one they have just got (`hats.ts`). */
import { t } from "@nspace/i18n";
import { el } from "../connected/coursesDom.js";
import { HAT_COUNT, findHat, hatPicture, hats, type Hat } from "./hats.js";

const POPS_MS = 1700;
const BOX = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#ff5d8f" d="M3 11h18v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path fill="#ff7fa6" d="M2 7h20v5H2z"/><path fill="#ffe36e" d="M10 7h4v15h-4zM12 7C8 7 5 6 5 4s3-3 5-1l2 4 2-4c2-2 5-1 5 1s-3 3-7 3z"/></svg>';

export class Found {
  readonly count = el("span", "hat-count");
  readonly pop = el("div", "hat-pop");
  private timer = 0;

  constructor() {
    this.pop.setAttribute("role", "status");
    this.show();
  }
  get all(): boolean {
    return hats().length >= HAT_COUNT;
  }
  /** Out of a present, and on their head. Null when they have all of them. */
  open(): Hat | null {
    const hat = findHat();
    if (!hat) return null;
    this.show();
    const one = el("div", "", hatPicture(hat), el("b", "", t("guest.newHat")));
    this.pop.replaceChildren(one);
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => one.remove(), POPS_MS);
    return hat;
  }
  show(): void {
    const n = hats().length;
    this.count.hidden = !n;
    this.count.innerHTML = BOX;
    this.count.append(`${n}/${HAT_COUNT}`);
  }
  /** Nothing of it is there any more. */
  clear(): void {
    clearTimeout(this.timer);
    this.pop.replaceChildren();
  }
}
