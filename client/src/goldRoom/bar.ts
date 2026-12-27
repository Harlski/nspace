/** The line at the top: whose gift this is while you stand in the gold, and the way there from anywhere else. */
import { t } from "@nspace/i18n";
import { button, clock, el, nim } from "./style.js";

export type GoldBarView = {
  phase: "soon" | "gold";
  inside: boolean;
  by: string;
  place: string;
  msLeft: number;
  /** How long this phase lasts in all, for the ring. */
  totalMs: number;
  nextWaveMs: number;
  lit: number;
  perBlockLuna: number;
  mined: boolean;
  /** The stream only watches. */
  canGo: boolean;
};

/** A gold block, as it lies in the room. */
export const BLOCK =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 22 9 12 15 2 9Z" fill="#ffd95e"/><path d="M2 9 12 15V21L2 15Z" fill="#d9960f"/><path d="M22 9 12 15V21L22 15Z" fill="#a96c08"/></svg>';

/** The small line: what a block is worth, or what everyone is waiting for. */
export function goldSub(v: GoldBarView): string {
  if (v.phase === "soon") return t("gold.soonSub", { time: clock(v.msLeft), name: v.by });
  const each = t("gold.each", { nim: nim(v.perBlockLuna) });
  if (!v.inside) return each;
  if (!v.mined && v.lit > 0) return t("gold.lit", { n: v.lit, each });
  return v.nextWaveMs > 0 ? t("gold.next", { time: clock(v.nextWaveMs) }) : t("gold.over");
}

export class GoldBar {
  readonly root = el("div", "gold-bar");
  private readonly ring = el("i", "ring");
  private readonly title = el("b");
  private readonly sub = el("small");
  private readonly text = el("span");
  /** All of it but the cross: tap it to go there, or to unfold it. */
  private readonly main: HTMLButtonElement;
  private readonly hide: HTMLButtonElement;
  /** Folded away by the player; only until the next gold room. */
  private folded = false;

  constructor(goThere: () => void) {
    this.root.hidden = true;
    this.root.setAttribute("role", "status");
    // It can count down: only the title is worth reading out.
    this.sub.setAttribute("aria-live", "off");
    this.ring.innerHTML = BLOCK;
    this.text.append(this.title, this.sub);
    this.main = button("", () => (this.folded ? this.fold(false) : goThere()), "main");
    this.main.append(this.ring, this.text);
    this.hide = button("✕", () => this.fold(true), "x");
    this.hide.setAttribute("aria-label", t("gold.hide"));
    this.root.append(this.main, this.hide);
    for (const ev of ["pointerdown", "pointerup", "click", "wheel"]) this.root.addEventListener(ev, (e) => e.stopPropagation());
  }

  private last: GoldBarView | null = null;

  fold(folded: boolean): void {
    this.folded = folded;
    this.render(this.last);
  }

  render(v: GoldBarView | null): void {
    this.last = v;
    this.root.hidden = !v;
    if (!v) return;
    const away = !v.inside && v.canGo;
    // Walking in unfolds it.
    if (v.inside) this.folded = false;
    this.root.classList.toggle("in", v.inside && v.phase === "gold");
    this.root.classList.toggle("small", this.folded);
    this.text.hidden = this.folded;
    this.main.disabled = !away;
    this.hide.hidden = this.folded || !away;
    if (this.folded) this.main.setAttribute("aria-label", t("gold.show"));
    else this.main.removeAttribute("aria-label");
    const time = t("gold.left", { time: clock(v.msLeft) });
    if (this.root.title !== time) this.root.title = time;
    this.ring.style.setProperty("--left", `${Math.round(Math.min(1, Math.max(0, v.msLeft / (v.totalMs || 1))) * 360)}deg`);
    const set = (e: HTMLElement, s: string): void => {
      if (e.textContent !== s) e.textContent = s;
    };
    const title =
      v.phase === "soon" ? (v.inside ? t("gold.soonHere") : v.place) : v.inside ? t("gold.giftedBy", { name: v.by }) : v.place;
    set(this.title, title);
    set(this.sub, goldSub(v));
  }
}
