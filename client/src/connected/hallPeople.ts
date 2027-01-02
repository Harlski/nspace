/**
 * Who is in this game, on its title and while they wait: a small count at the upper edge that opens a list. On it are
 * the games that somebody can come to, everybody who could be asked, friends who are somewhere else, and people in the
 * hall and in the room they came from. Whoever waits with others has their own game at the top, with what can be
 * changed about it.
 */
import { t } from "@nspace/i18n";
import { CLOSE_ICON, layerOpened } from "../ui/window.js";
import { button, el, icon, type Child } from "./coursesDom.js";
import { CROWN } from "./hallClimb.js";
import { faceOf } from "./hallFaces.js";
import { Rows, put } from "./hallRows.js";
import { RulesPanel, rulesSaid } from "./hallRules.js";
import type { HallFace, HallGameId, HallInvite, HallPerson } from "./hallTypes.js";
import { isCustom, type HallRules } from "./worlds/shared/rules.js";

export type PeopleState = {
  game: HallGameId;
  here: number;
  people: readonly HallPerson[];
  /** Those that this player is not in can still be joined. */
  invites: readonly HallInvite[];
  min: number;
  max: number;
  guest: boolean;
  /** They can let guests in. */
  canOpen: boolean;
};
export type PeopleDoes = {
  join(id: number): void;
  ask(address: string): void;
  /** The link to the game they are in, or to a new one. */
  share(): void;
  guests(on: boolean): void;
  remove(address: string): void;
  rules(rules: HallRules): void;
  signIn(): void;
  /** Their own game, when there are enough of them. */
  start(): void;
};
export type PeoplePage = "people" | "rules" | "how";

/** Nobody is taken out by a slip of the finger: it asks once, and so long. */
const SURE_MS = 3000;

export class HallPeople {
  readonly pill: HTMLButtonElement;
  readonly sheet = el("section", "cwx-sheet");
  private readonly title = el("h3");
  private readonly body = el("div", "cwx-sheet__body");
  private readonly rows = new Rows();
  private readonly settings: RulesPanel;
  private page: PeoplePage = "people";
  private how: (() => Node) | null = null;
  private last: PeopleState | null = null;
  private sure: { address: string; until: number } | null = null;
  private closed: (() => void) | null = null;

  constructor(private readonly does: PeopleDoes) {
    const faces = el("span", "cwx-faces");
    this.pill = button("people", "cwx-pill", faces, () => (this.open ? this.close() : this.show("people")));
    this.pill.append(el("span", "cwx-pill__says"));
    this.pill.setAttribute("aria-haspopup", "dialog");
    this.settings = new RulesPanel((rules) => does.rules(rules), () => this.close());
    const x = button("close-people", "cwx-sheet__x", null, () => this.close());
    x.innerHTML = CLOSE_ICON;
    x.setAttribute("aria-label", t("common.close"));
    this.sheet.hidden = true;
    this.sheet.setAttribute("role", "dialog");
    this.sheet.append(el("header", "cwx-sheet__head", this.title, x), this.body);
  }
  /** Whoever goes on beside it is done with it. */
  private readonly beside = (e: Event): void => {
    const at = e.target as Node;
    if (!this.sheet.contains(at) && !this.pill.contains(at)) this.close();
  };

  get open(): boolean {
    return !this.sheet.hidden;
  }

  /** `how`: how the game goes, when that is what they want to see. */
  show(page: PeoplePage, how: (() => Node) | null = null): void {
    if (!this.last) return;
    this.page = page;
    this.how = how;
    this.sheet.hidden = false;
    this.closed ??= layerOpened("hall-people", () => {
      this.close();
      return true;
    });
    window.addEventListener("pointerdown", this.beside, true);
    this.pill.setAttribute("aria-expanded", "true");
    this.body.scrollTop = 0;
    this.draw();
  }
  close(): void {
    if (!this.open) return;
    this.sheet.hidden = true;
    window.removeEventListener("pointerdown", this.beside, true);
    this.sure = null;
    this.pill.setAttribute("aria-expanded", "false");
    this.closed?.();
    this.closed = null;
  }

  set(state: PeopleState | null): void {
    this.last = state;
    this.pill.hidden = !state || (state.guest && state.here < 2);
    if (!state) return this.close();
    const { here, people } = state;
    const alone = here < 2;
    const near = people.filter((p) => p.does !== "away" && p.does !== "near");
    this.pill.classList.toggle("is-alone", alone);
    this.rows.faces(this.pill.firstElementChild as HTMLElement, near, 3);
    this.rows.fill(this.pill.lastElementChild as HTMLElement, `${here}|${t("hall.here.invite")}`, () => (alone ? [icon("people"), t("hall.here.invite")] : [t("hall.here", { n: here, game: t(`hall.game.${state.game}`) })]));
    const mine = state.invites.find((i) => i.joined);
    if (this.page === "rules" && !mine?.mine) this.page = "people";
    if (this.open) this.draw();
  }

  private draw(): void {
    const s = this.last!;
    const mine = s.invites.find((i) => i.joined);
    const { page } = this;
    this.sheet.dataset.page = page;
    this.title.textContent = page === "rules" ? t("hall.rules") : page === "how" ? t("hall.how") : t("hall.here", { n: s.here, game: t(`hall.game.${s.game}`) });
    this.sheet.setAttribute("aria-label", this.title.textContent);
    if (page === "how" && this.how) return put(this.body, this.how());
    if (page === "rules" && mine) {
      this.settings.show(s.game, mine.rules ?? {});
      return put(this.body, this.settings.root);
    }
    const open = s.invites.filter((i) => !i.joined && i.players.length < s.max);
    const shown = new Set([...(mine?.players ?? []), ...open.flatMap((i) => i.players)].map((p) => p.address));
    const inIt = s.people.filter((p) => p.does !== "away" && p.does !== "near" && !shown.has(p.address));
    const away = s.people.filter((p) => p.does === "away");
    const near = s.people.filter((p) => p.does === "near");
    const nobody = !open.length && !inIt.length && !away.length && !near.length;
    put(
      this.body,
      mine && this.mine(mine, s),
      ...open.map((i) => this.invite(i, s.max)),
      ...inIt.map((p) => this.person(p)),
      away.length > 0 && this.rows.keep("friends", () => el("h4", "", t("hall.here.friends"))),
      ...away.map((p) => this.person(p)),
      near.length > 0 && this.rows.keep("near", () => el("h4", "", t("hall.here.near"))),
      ...near.map((p) => this.person(p)),
      nobody && !s.guest && this.rows.keep("nobody", () => el("p", "cwx-sheet__none", t("hall.here.nobody"))),
      s.guest ? this.rows.keep("sign", () => this.wide("sign", "lock", t("guest.signIn"), () => this.does.signIn(), t("hall.here.signIn"))) : (!mine || !!mine.code) && this.rows.keep("share", () => this.wide("share", "share", t("hall.link"), () => this.does.share()))
    );
    this.rows.drop(/^(invite|person)-/);
  }

  private wide(id: string, picture: "share" | "lock", text: string, press: () => void, about = ""): HTMLElement {
    const b = button(id, "cwx-sheet__wide", icon(picture), press);
    b.append(el("span", "", el("strong", "", text), about && el("small", "", about)));
    return b;
  }

  /** The game they are in, and whoever is in it. */
  private mine(i: HallInvite, { game, max, canOpen, min }: PeopleState): HTMLElement {
    const { rows } = this;
    if (this.sure && this.sure.until < performance.now()) this.sure = null;
    const box = rows.keep("mine", () => el("div", "cwx-in"));
    const people = rows.keep("people", () => el("ol", "cwx-in__people"));
    const n = i.players.length;
    rows.fill(people, JSON.stringify([i.players, i.mine, this.sure?.address, min]), () => [
      ...i.players.map((p, at) => el("li", at ? "" : "is-first", faceOf(p.address), el("span", "", p.name), !at && this.crown(), i.mine && at > 0 && this.out(p))),
      ...Array.from({ length: Math.max(0, min - n) }, () => el("li", "is-free", el("i"))),
    ]);
    const head = rows.keep("mine-head", () => el("p", "cwx-in__head"));
    rows.fill(head, `${n}|${max}|${i.mine}|${i.players[0]!.name}`, () => [el("strong", "", t("hall.here.mine")), el("span", "", `${t("hall.invite.count", { n, max })} · ${i.mine ? t("hall.invite.you") : t("hall.invite.owner", { name: i.players[0]!.name })}`)]);
    const rules = i.rules && isCustom(i.rules) ? i.rules : null;
    const custom = rows.keep("custom", () => el("p", "cwx-in__rules"));
    if (rules) rows.fill(custom, JSON.stringify(rules), () => [...rulesSaid(game, rules).map((s) => el("span", "", s)), el("small", "", t("hall.rules.forFun"))]);
    const letIn = rows.keep("let-in", () => {
      const check = el("input", "sound-modal__switch");
      check.type = "checkbox";
      check.setAttribute("role", "switch");
      check.addEventListener("change", () => this.does.guests(check.checked));
      return el("label", "cwx-in__guests", el("span", "", el("strong", "", t("hall.guests.letIn")), el("span", "", t("hall.guests.about"))), check);
    });
    // As the server says it.
    letIn.querySelector("input")!.checked = !!i.guests;
    // Somebody comes while the list lies over the button at the bottom.
    const start = i.mine && n >= min && rows.keep("start", () => button("start-here", "cwx-go cwx-in__start", t("hall.invite.start"), () => this.does.start()));
    put(box, head, people, start, !!rules && custom, i.mine && canOpen && letIn);
    return box;
  }
  private crown(): HTMLElement {
    const e = el("b", "cwx-in__crown");
    e.innerHTML = CROWN;
    return e;
  }
  /** For whoever invites, beside each of the others. */
  private out({ address, name }: HallFace): HTMLElement {
    const sure = this.sure?.address === address;
    const b = button(`out-${address}`, `cwx-out${sure ? " is-sure" : ""}`, sure ? t("hall.remove.sure") : "×", () => {
      if (this.sure?.address === address) {
        this.sure = null;
        return this.does.remove(address);
      }
      this.sure = { address, until: performance.now() + SURE_MS };
      window.setTimeout(() => this.open && this.last && this.draw(), SURE_MS + 50);
      this.draw();
      this.sheet.querySelector<HTMLElement>(`[data-id="${CSS.escape(`out-${address}`)}"]`)?.focus({ preventScroll: true });
    });
    b.setAttribute("aria-label", sure ? t("hall.remove.sure") : t("hall.remove", { name }));
    return b;
  }

  /** Somebody waits, and there is room. */
  private invite(i: HallInvite, max: number): HTMLElement {
    const { root, faces, text, end } = this.rows.row(`invite-${i.id}`, "cwx-invite");
    const names = i.players.map((p) => p.name).join(", ");
    this.rows.faces(faces, i.players, 3);
    this.rows.fill(text, `${names}|${max}`, () => [el("strong", "", names), el("span", "", t("hall.here.open", { n: i.players.length, max }))]);
    this.rows.fill(end, t("hall.invite.join"), () => [button("join", "cwx-do is-main", t("hall.invite.join"), () => this.does.join(i.id))]);
    return root;
  }

  private person(p: HallPerson): HTMLElement {
    const { root, faces, text, end } = this.rows.row(`person-${p.address}`, "");
    this.rows.faces(faces, [p]);
    const else_ = p.does === "away" || p.does === "near";
    const does = p.quiet ? t("friends.status.busy") : p.ask === "no" ? t("hall.here.soon") : !else_ ? t(`hall.here.${p.does}`) : !p.busy ? t("hall.here.away") : t(p.ask === "asked" ? "hall.here.later" : "hall.here.busy");
    this.rows.fill(text, `${p.name}|${does}|${p.friend}`, () => [el("strong", "", p.name), el("span", "", `${p.friend && !else_ && p.ask !== "no" ? `${t("hall.here.friend")} · ` : ""}${does}`)]);
    const ask = (): Child[] => {
      if (!p.ask) return [];
      const b = button("ask", "cwx-do", t(p.ask === "asked" ? "hall.here.asked" : p.ask === "no" ? "hall.ask.no" : "hall.here.ask"), () => this.does.ask(p.address));
      b.disabled = p.ask !== "can";
      return [b];
    };
    this.rows.fill(end, `${p.ask}|${t("hall.here.ask")}`, ask);
    return root;
  }
}
