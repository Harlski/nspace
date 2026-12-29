/**
 * The ways to play a game, over its floor: for whoever came through its banner. Each one is a picture of how
 * it goes that moves, and a press on it is the start. `hall.ts` says what stands on them.
 */
import { layerOpened } from "../ui/window.js";
import { button, el, icon, type Child } from "./coursesDom.js";
import type { HallMode } from "./hallTypes.js";

export type HallWay = {
  mode: HallMode;
  name: string;
  /** How it goes. */
  picture: HTMLElement;
  /** In a corner of the picture, such as for how many it is. */
  badge?: Child;
  /** What is good to know now. */
  facts: Child[];
  /** They wait for others: a press calls it off. */
  waits?: string;
  /** Not today any more. */
  done?: boolean;
  press: () => void;
};
type Card = { root: HTMLButtonElement; picture: HTMLElement; text: HTMLElement; press: () => void };

const only = (children: Child[]): Array<Node | string> => children.filter((c): c is Node | string => !!c);

export class HallChoose {
  readonly root = el("section", "cwx-choose");
  private readonly title = el("h2");
  private readonly ways = el("div", "cwx-ways");
  private readonly back: HTMLButtonElement;
  /** They stay the same ones while something on them changes, so that no press gets lost. */
  private readonly cards = new Map<HallMode, Card>();
  private closed: (() => void) | null = null;

  constructor(parent: HTMLElement, private readonly leave: () => void) {
    this.back = button("leave", "cw-btn", null, leave);
    this.root.hidden = true;
    this.root.append(this.title, this.ways, el("div", "cwx-buttons", this.back));
    parent.append(this.root);
  }

  get open(): boolean {
    return !this.root.hidden;
  }

  /** `lands`: they have only just come through the banner, and are seen to land before anything covers the floor. */
  show(title: string, back: string, ways: readonly HallWay[], lands: boolean): void {
    if (!this.open) {
      this.root.classList.toggle("is-late", lands);
      this.root.hidden = false;
      this.closed = layerOpened("hall-choose", () => {
        this.leave();
        return true;
      });
    }
    this.title.textContent = title;
    this.back.textContent = back;
    for (const w of ways) {
      const card = this.cards.get(w.mode) ?? this.card(w.mode);
      card.press = w.press;
      card.root.disabled = !!w.done;
      card.root.classList.toggle("is-in", !!w.waits);
      card.picture.replaceChildren(...only([w.picture, w.badge]));
      card.text.replaceChildren(...only([el("strong", "", w.name), ...w.facts, w.waits ? el("span", "cwx-way__stop", w.waits) : icon("run")]));
    }
  }

  private card(mode: HallMode): Card {
    const picture = el("span", "cwx-way__picture");
    const text = el("span", "cwx-way__text");
    const card: Card = { picture, text, press: () => {}, root: button(`way-${mode}`, "cwx-way", picture, () => card.press()) };
    card.root.append(text);
    this.ways.append(card.root);
    this.cards.set(mode, card);
    return card;
  }

  hide(): void {
    if (!this.open) return;
    this.root.hidden = true;
    this.closed?.();
    this.closed = null;
  }

  dispose(): void {
    this.hide();
    this.root.remove();
  }
}
