/**
 * How a game of the hall goes: the picture that moves, three short lines, and what to press. It comes by itself
 * before the first run of a game, and later with the round button that says "i". During a run it stands beside
 * the game, which goes on.
 */
import { t } from "@nspace/i18n";
import { CLOSE_ICON, layerOpened } from "../ui/window.js";
import { button, el } from "./coursesDom.js";
import { GAMES } from "./hallGames.js";
import type { HallGameId } from "./hallTypes.js";

const LINES = [1, 2, 3] as const;
const KNOWN_KEY = "nspace_hall_known";
/** What a line speaks of, as it looks in the game. */
const SIGNS: Partial<Record<HallGameId, Partial<Record<(typeof LINES)[number], string>>>> = {
  "long-run": {
    2: tile("#fff", "#c3d3e2", '<path d="M11 9l5 3 2 5 7 1M16 12l4-4M18 17l-4 3" fill="none" stroke="#4a3a5c" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>')
      + tile("#d8f8ff", "#8fd3ea", '<path d="M13 13l6-4M17 17l6-4" stroke="#fff" stroke-width="2" stroke-linecap="round"/>', 0.75),
    3: tile("#ffd45e", "#d9a52f", '<circle cx="18" cy="9" r="5.5" fill="#ffe99a" stroke="#fff6d2" stroke-width="1.5"/>')
      + tile("#7ddb82", "#4aa457", '<path d="M18 14V9" stroke="#8a5a3c" stroke-width="2.5"/><circle cx="18" cy="6" r="5" fill="#3f9c50"/>'),
  },
};
function tile(top: string, side: string, on: string, clear = 1): string {
  return `<svg viewBox="0 0 36 30" aria-hidden="true"><g opacity="${clear}"><path d="M2 14v5l16 9v-5zM34 14v5l-16 9v-5z" fill="${side}"/><path d="M18 5l16 9-16 9L2 14z" fill="${top}"/></g>${on}</svg>`;
}
export type InfoOptions = {
  /** What the button at its end does. Without it, it only closes. */
  go?: () => void;
  /** Next to a game that goes on. */
  beside?: boolean;
  together?: boolean;
};

/** With others some games go differently, and are explained once more. */
const ownOf = (id: HallGameId, together: boolean): string => (together && GAMES[id].info.together ? `${id}.together` : id);

export class HallInfo {
  readonly root = el("section", "cwx-info");
  private readonly known = readKnown();
  private closed: (() => void) | null = null;
  private of: HallGameId | null = null;
  private main: (() => void) | null = null;

  /** `picture`: how it goes, as it is on the page of the game. */
  constructor(parent: HTMLElement, private readonly picture: (id: HallGameId, together: boolean) => HTMLElement) {
    this.root.hidden = true;
    this.root.setAttribute("role", "dialog");
    this.root.addEventListener("click", (e) => {
      if (e.target === this.root) this.close();
    });
    parent.append(this.root);
    window.addEventListener("keydown", this.key, true);
  }
  /** The room behind it, and its chat, hear nothing of what is pressed here. */
  private readonly key = (e: KeyboardEvent): void => {
    if (!this.isOpen || !this.main || e.code === "Escape" || e.code === "Tab") return;
    e.stopPropagation();
    if (e.code !== "Enter" && e.code !== "Space") return;
    e.preventDefault();
    const at = document.activeElement;
    if (!e.repeat) at instanceof HTMLButtonElement && this.root.contains(at) ? at.click() : this.main();
  };

  get isOpen(): boolean {
    return !this.root.hidden;
  }
  /** It lies over the game. */
  get covers(): boolean {
    return this.isOpen && !this.root.classList.contains("is-beside");
  }
  /** They have seen it before, or played it. */
  knows(id: HallGameId, together = false): boolean {
    return this.known.has(ownOf(id, together));
  }

  open(id: HallGameId, { go, beside = false, together = false }: InfoOptions = {}): void {
    this.close();
    this.of = id;
    const { info } = GAMES[id];
    const own = ownOf(id, together);
    this.learn(own);
    const touch = matchMedia("(pointer: coarse)").matches;
    const x = button("close", "cwx-info__x", null, () => this.close());
    x.innerHTML = CLOSE_ICON;
    x.setAttribute("aria-label", t("hall.hide"));
    const press = (): void => {
      this.close();
      go?.();
    };
    this.main = beside ? null : press;
    const main = button("go", "cw-btn cw-btn--primary", t(go ? "hall.play" : "hall.how.ok"), press);
    const name = t(`hall.game.${id}`);
    this.root.setAttribute("aria-label", name);
    this.root.classList.toggle("is-beside", beside);
    const move = !together && info.alone ? info.alone : info.moves;
    this.root.replaceChildren(el("div", "cwx-info__card", x,
      el("h2", "", name),
      !beside && el("div", "cwx-info__picture", this.picture(id, together)),
      el("ol", "", ...LINES.map((n) => {
        const line = el("li", "", t(`hall.how.${own}.${n}`));
        const signs = SIGNS[id]?.[n];
        if (signs) line.append(Object.assign(el("span", "cwx-info__signs"), { innerHTML: signs }));
        return line;
      })),
      el("p", "cwx-info__keys", !touch && move !== "point" && el("span", "cwx-keys", ...["W", "A", "S", "D"].map((k) => el("kbd", "", k))), el("span", "", t(`hall.how.${move}.${touch ? "touch" : "keys"}`))),
      el("div", "cwx-info__foot", main)));
    this.root.hidden = false;
    this.closed = layerOpened("hall-info", () => {
      this.close();
      return true;
    });
    if (!beside) main.focus({ preventScroll: true });
  }
  toggle(id: HallGameId, options: InfoOptions): void {
    if (this.isOpen && this.of === id) this.close();
    else this.open(id, options);
  }
  close(): void {
    if (!this.isOpen) return;
    this.root.hidden = true;
    this.root.replaceChildren();
    this.closed?.();
    this.closed = null;
  }

  private learn(id: string): void {
    if (this.known.has(id)) return;
    this.known.add(id);
    try {
      localStorage.setItem(KNOWN_KEY, JSON.stringify([...this.known]));
    } catch {
      /* then it comes again next time */
    }
  }

  dispose(): void {
    this.close();
    window.removeEventListener("keydown", this.key, true);
    this.root.remove();
  }
}

function readKnown(): Set<string> {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KNOWN_KEY) ?? "[]");
    return new Set(Array.isArray(list) ? list.filter((k): k is string => typeof k === "string") : []);
  } catch {
    return new Set();
  }
}
