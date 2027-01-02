/**
 * Somebody asks just this player to come and play, while they are on the title of a game or look at how one went.
 * Nothing of Space is on screen there, so it is said in the same way as the rest of a game: who, what, yes or no.
 */
import { t } from "@nspace/i18n";
import { CLOSE_ICON } from "../ui/window.js";
import { button, el } from "./coursesDom.js";
import { faceOf } from "./hallFaces.js";
import { GAME_COLORS, type HallInviteAway } from "./hallTypes.js";

export class HallAsk {
  private readonly root = el("section", "cwx-ask");
  private shown = "";

  constructor(parent: HTMLElement, private readonly does: { join(id: number): void; no(id: number): void }) {
    this.root.hidden = true;
    this.root.setAttribute("role", "status");
    parent.append(this.root);
  }

  show(i: HallInviteAway | null): void {
    this.root.hidden = !i;
    const says = i ? `${i.id}|${i.by?.address}|${i.players.length}|${t("hall.invite.join")}` : "";
    if (says === this.shown) return;
    this.shown = says;
    if (!i?.by) return void this.root.replaceChildren();
    this.root.dataset.game = i.game;
    this.root.style.setProperty("--cwx-color", GAME_COLORS[i.game]);
    const no = button("no", "cwx-ask__no", null, () => this.does.no(i.id));
    no.innerHTML = CLOSE_ICON;
    no.setAttribute("aria-label", t("hall.ask.no"));
    this.root.replaceChildren(
      faceOf(i.by.address),
      el("p", "", el("strong", "", t("hall.ask", { name: i.by.name })), el("span", "", `${t(`hall.game.${i.game}`)} · ${t("hall.invite.count", { n: i.players.length, max: i.max })}`)),
      button("yes", "cwx-do is-main", t("hall.invite.join"), () => this.does.join(i.id)),
      no
    );
  }

  dispose(): void {
    this.root.remove();
  }
}
