/** Emojis from people who watch: a row to send them, and how they come up beside whoever plays. */
import { t } from "@nspace/i18n";
import { button, el } from "./coursesDom.js";
import { faceOf } from "./hallFaces.js";
import { HALL_CHEERS } from "./hallTypes.js";

/** The server takes no more than about this many in a row. */
const NEXT_MS = 700;
/** More of them at once would be in the way. */
const MOST = 7;
const RISES_MS = 2400;

export class HallCheers {
  readonly row = el("div", "cwx-cheers");
  /** Along the sides of the window, where nothing of a game is. */
  private readonly rain = el("div", "cwx-rain");
  private sentAt = -NEXT_MS;
  private n = 0;

  constructor(parent: HTMLElement, private readonly send: (cheer: number) => void) {
    this.row.setAttribute("role", "group");
    this.row.setAttribute("aria-label", t("hall.cheer"));
    this.row.append(...HALL_CHEERS.map((emoji, i) => {
      const b = button(`cheer-${i}`, "cwx-cheer", emoji, () => this.press(i, b));
      return b;
    }));
    this.rain.setAttribute("aria-hidden", "true");
    parent.append(this.rain);
  }

  private press(i: number, b: HTMLElement): void {
    const now = performance.now();
    if (now - this.sentAt < NEXT_MS) return;
    this.sentAt = now;
    b.classList.remove("is-sent");
    // From the beginning, also for the same one again.
    void b.offsetWidth;
    b.classList.add("is-sent");
    this.send(i);
  }

  /** Somebody cheers. */
  came(cheer: number, address: string): void {
    const emoji = HALL_CHEERS[cheer];
    if (!emoji || this.rain.childElementCount >= MOST) return;
    const one = el("span", "", emoji, faceOf(address));
    const side = this.n++;
    one.style.setProperty(side % 2 ? "right" : "left", `${1 + ((side * 5) % 7)}%`);
    this.rain.append(one);
    setTimeout(() => one.remove(), RISES_MS);
  }

  clear(): void {
    this.rain.replaceChildren();
  }
  dispose(): void {
    this.rain.remove();
  }
}
