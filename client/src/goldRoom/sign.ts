/** Thanks for a Twitch sub: a card over the Resident's head that goes wherever it goes. */
import { t } from "@nspace/i18n";
import type { Game } from "../game/Game.js";
import { BLOCK } from "./bar.js";
import { clock, el } from "./style.js";
import type { GoldThanks } from "./types.js";

export class GoldSign {
  readonly root = el("div", "gold-sign");
  private readonly name = el("b");
  private readonly line = el("span");
  private wallet = "";

  constructor(
    private readonly game: Game,
    stream: boolean
  ) {
    this.root.hidden = true;
    this.root.classList.toggle("stream", stream);
    const card = el("div");
    const text = el("p");
    card.innerHTML = BLOCK;
    text.append(el("small", "", t("gold.thanks")), this.name, this.line);
    card.append(text);
    this.root.append(card);
    game.addFrameHook(
      () => {
        this.follow();
        return false;
      },
      { afterCamera: true }
    );
  }

  /** `soonMs`: until its room, called `place` (empty: the public square), turns gold; 0 while it is gold; null when its room is not on. */
  render(thanks: GoldThanks | null, soonMs: number | null, place: string): void {
    this.wallet = thanks?.wallet ?? "";
    if (thanks) {
      const line = soonMs === null ? "" : soonMs > 0 ? t("gold.thanksSoon", { time: clock(soonMs) }) : place ? t("gold.thanksGold", { place }) : t("gold.thanksSquare");
      if (this.name.textContent !== thanks.by) this.name.textContent = thanks.by;
      if (this.line.textContent !== line) this.line.textContent = line;
    }
    this.follow();
  }

  private follow(): void {
    const p = this.wallet ? this.game.getOverheadScreenPoint(this.wallet) : null;
    this.root.hidden = !p;
    if (p) this.root.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`;
  }
}
