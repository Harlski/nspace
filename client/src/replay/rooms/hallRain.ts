/** The emojis of those who watched, beside the game as they came up for whoever played (`connected/hallCheers.ts`). */
import { el } from "../../connected/coursesDom.js";
import { faceOf } from "../../connected/hallFaces.js";
import { HALL_CHEERS } from "../../connected/hallTypes.js";
import { keyOf } from "../people.js";
import type { PageClock } from "../pageClock.js";
import type { Cheered } from "./hallStates.js";

const RISES_MS = 2400;
const MOST = 7;

export class HallRain {
  readonly root = el("div", "cwx-rain");
  private readonly shown = new Map<Cheered, HTMLElement>();

  constructor(parent: HTMLElement, private readonly clock: PageClock) {
    parent.append(this.root);
  }

  /** `me`: whoever sends one does not see it beside the game. */
  draw(all: readonly Cheered[], t: number, me: string): void {
    const now = all.map((c, i) => ({ c, i })).filter(({ c }) => c.at <= t && c.at > t - RISES_MS && keyOf(c.address) !== me).slice(0, MOST);
    for (const [c, e] of this.shown) {
      if (now.some((n) => n.c === c)) continue;
      e.remove();
      this.shown.delete(c);
    }
    for (const { c, i } of now) {
      const emoji = HALL_CHEERS[c.cheer];
      if (!emoji || this.shown.has(c)) continue;
      const one = el("span", "", emoji, faceOf(c.address));
      one.style.setProperty(i % 2 ? "right" : "left", `${1 + ((i * 5) % 7)}%`);
      this.clock.since(one, c.at);
      this.shown.set(c, one);
      this.root.append(one);
    }
  }

  clear(): void {
    this.root.replaceChildren();
    this.shown.clear();
  }
}
