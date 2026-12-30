/**
 * The lobby of a game, beside its floor: the ways to play it, open invites with everybody who is in, games to
 * watch, and the emojis. `hall.ts` says what stands on it. The people themselves are in the room next to it.
 */
import { t } from "@nspace/i18n";
import { CLOSE_ICON, layerOpened } from "../ui/window.js";
import { button, el, icon, type Child } from "./coursesDom.js";
import { faceOf } from "./hallFaces.js";
import { infoButton } from "./hallMeter.js";
import type { HallFace, HallInvite, HallMode } from "./hallTypes.js";

export type HallWay = {
  mode: HallMode;
  name: string;
  /** How it goes, as a picture that moves. */
  picture: HTMLElement;
  /** In a corner of the picture, such as for how many it is. */
  badge?: Child;
  /** What is good to know now. */
  facts: Child[];
  /** Not today any more. */
  done?: boolean;
  /** It takes an account, and a press says so. */
  locked?: boolean;
};
export type LobbyState = {
  title: string;
  ways: readonly HallWay[];
  invites: readonly HallInvite[];
  min: number;
  max: number;
  /** Games in worlds of their own. */
  runs: ReadonlyArray<{ id: number; guests?: true; players: HallFace[] }>;
  /** This player can let guests into a game that they invite to, and sees which ones have them. */
  canOpen?: boolean;
  /** Out of a game that goes on: there is nothing to choose until it is over. */
  out: boolean;
};
export type LobbyDoes = {
  play(mode: HallMode): void;
  join(id: number): void;
  quit(): void;
  start(): void;
  watch(id: number): void;
  /** How it goes. */
  info(): void;
  leave(): void;
  guests(on: boolean): void;
};

/** So many faces next to each other say enough. The number stands beside them. */
const FACES = 4;

const only = (children: readonly Child[]): Node[] => children.flatMap((c) => (!c ? [] : typeof c === "string" ? [document.createTextNode(c)] : [c]));
/** Leaves alone what is there already: a press on something that is put in anew gets lost. */
function put(box: HTMLElement, ...children: Child[]): void {
  const next = only(children);
  if (next.length === box.childNodes.length && next.every((c, i) => c === box.childNodes[i])) return;
  box.replaceChildren(...next);
}

export class HallLobbyPanel {
  readonly root = el("section", "cwx-lobby");
  /** What covers the room. */
  readonly side = el("div", "cwx-lobby__side");
  private readonly title = el("h2");
  private readonly list = el("div", "cwx-lobby__list");
  private readonly exit: HTMLButtonElement;
  /** Every row and button once, so that it stays the same one while something on it changes. */
  private readonly kept = new Map<string, HTMLElement>();
  private readonly drawn = new WeakMap<HTMLElement, string>();
  private closed: (() => void) | null = null;

  constructor(parent: HTMLElement, cheers: HTMLElement, private readonly does: LobbyDoes) {
    this.exit = button("leave", "cww-exit", null, () => does.leave());
    this.exit.innerHTML = CLOSE_ICON;
    this.exit.setAttribute("aria-label", t("hall.leave"));
    this.root.hidden = true;
    this.side.append(el("header", "cwx-lobby__head", this.title, infoButton(() => does.info())), this.list, cheers);
    this.root.append(this.side, this.exit);
    parent.append(this.root);
  }

  get open(): boolean {
    return !this.root.hidden;
  }

  /** `lands`: they have only just come through a banner, and are seen to land first. */
  show(state: LobbyState, lands: boolean): void {
    if (!this.open) {
      this.root.classList.toggle("is-late", lands);
      this.root.hidden = false;
      this.closed = layerOpened("hall-lobby", () => {
        this.does.leave();
        return true;
      });
    }
    this.title.textContent = state.title;
    this.root.classList.toggle("is-out", state.out);
    const mine = state.invites.find((i) => i.joined);
    const all = state.invites.filter((i) => !i.joined && i.players.length < state.max);
    // Games with guests are there too, but below what this player came for.
    const apart = <T extends { guests?: true }>(them: readonly T[], guests: boolean): T[] => them.filter((i) => (!!state.canOpen && !!i.guests) === guests);
    const open = apart(all, false);
    const [others, watched] = [apart(all, true), apart(state.runs, true)];
    put(
      this.list,
      ...(state.out ? [] : mine ? [this.mine(mine, state)] : [
        ...state.ways.filter((w) => w.mode !== "together" || !open.length).map((w) => this.way(w)),
        ...open.map((i) => this.invite(i, state.max)),
      ]),
      ...(state.out || mine ? [] : [
        ...apart(state.runs, false).map((r) => this.running(r)),
        others.length + watched.length > 0 && this.keep("guests", () => el("h3", "cwx-lobby__guests", t("hall.guests"))),
        ...others.map((i) => this.invite(i, state.max)),
        ...watched.map((r) => this.running(r)),
      ])
    );
    this.list.hidden = !this.list.childElementCount;
    // An invite or a game that is over does not come back.
    for (const [id, e] of this.kept) if (/^(invite|run)-/.test(id) && !e.isConnected) this.kept.delete(id);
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

  /* ---------------- rows ---------------- */

  private keep<T extends HTMLElement>(id: string, make: () => T): T {
    let e = this.kept.get(id) as T | undefined;
    if (!e) this.kept.set(id, (e = make()));
    return e;
  }
  /** Again only when `says` is something else. */
  private fill(box: HTMLElement, says: string, make: () => Child[]): void {
    if (this.drawn.get(box) === says) return;
    this.drawn.set(box, says);
    box.replaceChildren(...only(make()));
  }

  private way(w: HallWay): HTMLElement {
    const row = this.keep(`way-${w.mode}`, () => {
      const b = button(`way-${w.mode}`, "cwx-row cwx-way", null, () => this.does.play(w.mode));
      b.append(el("span", "cwx-row__picture"), el("span", "cwx-row__text"), icon(w.locked ? "lock" : "run"));
      return b;
    });
    row.disabled = !!w.done;
    row.classList.toggle("is-locked", !!w.locked);
    const [picture, text] = row.children as unknown as [HTMLElement, HTMLElement];
    put(picture, w.picture);
    text.replaceChildren(...only([el("strong", "", w.name, w.badge), ...w.facts]));
    return row;
  }

  /** Somebody else invites. */
  private invite(i: HallInvite, max: number): HTMLElement {
    const row = this.keep(`invite-${i.id}`, () => {
      const faces = el("span", "cwx-faces");
      const it = el("div", "cwx-row cwx-invite", faces, el("span", "cwx-row__text"), button("join", "cw-btn cw-btn--primary", t("hall.invite.join"), () => {}));
      // All of it leads there, as with the other ways to play.
      it.addEventListener("click", () => this.does.join(i.id));
      return it;
    });
    const [faces, text] = row.children as unknown as [HTMLElement, HTMLElement];
    this.faces(faces, i.players);
    this.fill(text, `${i.players[0]?.name}|${i.players.length}`, () => [el("strong", "", i.players[0]?.name), el("span", "cwx-live", t("hall.invite.count", { n: i.players.length, max }))]);
    return row;
  }

  private faces(box: HTMLElement, players: readonly HallFace[]): void {
    this.fill(box, players.map((p) => p.address).join(), () => players.slice(0, FACES).map((p) => faceOf(p.address)));
  }

  /** Everybody who is in, and who starts. */
  private mine(i: HallInvite, { min, max, canOpen }: LobbyState): HTMLElement {
    const box = this.keep("mine", () => el("div", "cwx-in"));
    const people = this.keep("people", () => el("ol", "cwx-in__people"));
    const says = this.keep("says", () => el("p", "cwx-live"));
    const buttons = this.keep("buttons", () => el("div", "cwx-in__buttons"));
    const start = this.keep("start", () => button("start", "cw-btn cw-btn--primary", t("hall.invite.start"), () => this.does.start())) as HTMLButtonElement;
    const quit = this.keep("quit", () => button("quit", "cw-btn", t("hall.invite.leave"), () => this.does.quit()));
    const n = i.players.length;
    const missing = Math.max(0, min - n);
    this.fill(people, JSON.stringify([i.players, missing]), () => [
      ...i.players.map((p, at) => el("li", at ? "" : "is-first", faceOf(p.address), el("span", "", p.name))),
      ...Array.from({ length: missing }, () => el("li", "is-free", el("i"))),
    ]);
    says.textContent = `${t("hall.invite.count", { n, max })}${missing ? ` · ${t("hall.invite.more", { n: missing })}` : i.mine ? ` · ${t("hall.invite.you")}` : ` · ${t("hall.invite.owner", { name: i.players[0]!.name })}`}`;
    start.disabled = missing > 0;
    put(buttons, i.mine && start, quit);
    const letIn = this.keep("let-in", () => {
      const check = el("input", "sound-modal__switch");
      check.type = "checkbox";
      check.setAttribute("role", "switch");
      check.addEventListener("change", () => this.does.guests(check.checked));
      return el("label", "cwx-in__guests", el("span", "", el("strong", "", t("hall.guests.letIn")), el("span", "", t("hall.guests.about"))), check);
    });
    // As the server says it.
    letIn.querySelector("input")!.checked = !!i.guests;
    put(box, people, says, i.mine && !!canOpen && letIn, buttons);
    return box;
  }

  /** A game that others play in a world of its own. */
  private running(r: { id: number; players: HallFace[] }): HTMLElement {
    const row = this.keep(`run-${r.id}`, () =>
      el("div", "cwx-row cwx-running", el("span", "cwx-faces"), el("span", "cwx-row__text"), button("watch", "cw-btn", t("hall.watch"), () => this.does.watch(r.id))));
    const [faces, text] = row.children as unknown as [HTMLElement, HTMLElement];
    this.faces(faces, r.players);
    this.fill(text, String(r.players.length), () => [el("span", "", t("hall.playing", { n: r.players.length }))]);
    return row;
  }
}
