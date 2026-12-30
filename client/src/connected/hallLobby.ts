/**
 * The title screen of a game: its name over its own world (`worlds/show.ts`) or its floor, the ways to play it with
 * the best results of each, how it goes, and one button to play. People who invite and games to watch are on it as
 * well. `hall.ts` says what stands on it.
 */
import { t } from "@nspace/i18n";
import { layerOpened } from "../ui/window.js";
import { button, el, icon, type Child } from "./coursesDom.js";
import { CROWN } from "./hallClimb.js";
import { faceOf } from "./hallFaces.js";
import type { HallBoards, HallFace, HallGameId, HallInvite, HallMode, HallRow } from "./hallTypes.js";

export type HallWay = {
  mode: HallMode;
  name: string;
  /** Said by the button that starts it. */
  go: string;
  /** Not today any more. */
  done?: boolean;
  /** It takes an account, and the button says so. */
  locked?: boolean;
  /** How far this player got, when that is not on the board. */
  own: { points: number; moves?: number; place: number | null } | null;
  /** What is good to know now. */
  fact?: string;
};
export type LobbyState = {
  game: HallGameId;
  title: string;
  /** Its own world is behind all this, and nothing of Space. */
  world: boolean;
  ways: readonly HallWay[];
  mode: HallMode;
  /** Undefined until they are known. */
  boards: HallBoards | undefined;
  /** Results as they are written in this way to play. */
  worth(mode: HallMode, of: { points: number; moves?: number }): HTMLElement;
  /** How it goes takes the place of the results. */
  how: Node | null;
  /** The own row on the board has just moved, from this place. */
  fresh?: { from: number | null } | null;
  invites: readonly HallInvite[];
  min: number;
  max: number;
  /** Games in worlds of their own. */
  runs: ReadonlyArray<{ id: number; guests?: true; players: HallFace[] }>;
  /** This player can let guests into a game that they invite to, and sees which ones have them. */
  canOpen?: boolean;
  /** Others play on the floor beside it. */
  live: boolean;
  /** Out of a game that goes on: there is nothing to choose until it is over. */
  out: boolean;
};
export type LobbyDoes = {
  pick(mode: HallMode): void;
  /** The large button, in the way that is chosen. */
  play(): void;
  join(id: number): void;
  quit(): void;
  start(): void;
  watch(id: number): void;
  /** How it goes, or the results again. */
  how(): void;
  leave(): void;
  guests(on: boolean): void;
};

/** So many of the best are on it. A low window shows fewer (`hall.css`). */
const ROWS = 5;
const BACK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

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
  private readonly title = el("h2", "cwx-lobby__name");
  private readonly modes = el("div", "cwx-modes");
  private readonly people = el("div", "cwx-lobby__list");
  private readonly page = el("div", "cwx-page");
  private readonly board = el("ol", "cwx-board");
  private readonly foot = el("div", "cwx-lobby__foot");
  private readonly go: HTMLButtonElement;
  private readonly how: HTMLButtonElement;
  private readonly exit: HTMLButtonElement;
  /** Every row and button once, so that it stays the same one while something on it changes. */
  private readonly kept = new Map<string, HTMLElement>();
  private readonly drawn = new WeakMap<HTMLElement, string>();
  private closed: (() => void) | null = null;

  constructor(parent: HTMLElement, private readonly cheers: HTMLElement, private readonly does: LobbyDoes) {
    this.exit = button("leave", "cwx-lobby__back", null, () => does.leave());
    this.exit.innerHTML = BACK;
    this.exit.append(el("span", "", t("hall.leave")));
    this.modes.setAttribute("role", "tablist");
    this.go = button("go", "cwx-go", null, () => does.play());
    this.how = button("how", "cwx-howto", null, () => does.how());
    this.foot.append(this.go, this.how);
    this.root.hidden = true;
    this.side.append(this.title, this.modes, this.people, this.page, this.foot);
    this.root.append(this.side, this.exit);
    parent.append(this.root);
  }

  get open(): boolean {
    return !this.root.hidden;
  }

  /**
   * `lands`: they have only just come through a banner, and are seen to land first. `waits`: until then it takes its
   * place, so that the world behind it stands still from the beginning, and cannot be seen.
   */
  show(state: LobbyState, lands: boolean, waits = false): void {
    this.root.classList.toggle("is-waiting", waits);
    if (!this.open) {
      this.root.classList.toggle("is-late", lands);
      this.root.hidden = false;
    }
    if (!waits) {
      this.closed ??= layerOpened("hall-lobby", () => {
        this.does.leave();
        return true;
      });
    }
    this.root.dataset.game = state.game;
    this.root.classList.toggle("is-world", state.world);
    this.root.classList.toggle("is-out", state.out);
    this.root.classList.toggle("is-how", !!state.how);
    this.fill(this.title, state.title, () => state.title.split(" ").flatMap((word, i) => [i > 0 && " ", el("span", "", word)]));
    this.title.style.setProperty("--letters", String(Math.max(...state.title.split(" ").map((w) => w.length))));
    this.title.style.setProperty("--all", String(state.title.length));
    const mine = state.invites.find((i) => i.joined);
    const all = state.invites.filter((i) => !i.joined && i.players.length < state.max);
    // Games with guests are there too, but below what this player came for.
    const apart = <T extends { guests?: true }>(them: readonly T[], guests: boolean): T[] => them.filter((i) => (!!state.canOpen && !!i.guests) === guests);
    const open = apart(all, false);
    const [others, watched] = [apart(all, true), apart(state.runs, true)];
    const choosing = !state.out && !mine;
    const way = state.ways.find((w) => w.mode === state.mode)!;
    const together = state.mode === "together";
    this.modes.hidden = !choosing;
    put(this.modes, ...state.ways.map((w) => this.way(w, w === way, w.mode === "together" && open.length > 0)));
    // Whoever asks can be answered from everywhere. The rest belongs to playing with others.
    put(
      this.people,
      mine && !state.out && this.mine(mine, state),
      ...(choosing ? open.map((i) => this.invite(i, state.max)) : []),
      ...(choosing && together ? [
        ...apart(state.runs, false).map((r) => this.running(r)),
        others.length + watched.length > 0 && this.keep("guests", () => el("h3", "cwx-lobby__guests", t("hall.guests"))),
        ...others.map((i) => this.invite(i, state.max)),
        ...watched.map((r) => this.running(r)),
      ] : [])
    );
    this.people.hidden = !this.people.childElementCount;
    // With a title there is room for the results while a party waits as well.
    this.page.hidden = !state.how && (state.out || (!!mine && !state.world));
    put(this.page, state.how ?? this.board);
    if (!state.how) this.best(way, state);
    this.foot.hidden = state.out;
    this.go.hidden = !!mine;
    this.go.disabled = !!way.done;
    this.fill(this.go, `${way.locked}${way.go}`, () => [way.locked && icon("lock"), el("span", "", way.go)]);
    this.how.textContent = t(state.how ? "hall.scores" : "hall.how");
    // In its own world nobody would see over whose head an emoji is, and alone there is nobody to see it.
    const cheer = !state.world && !state.how && (state.out || state.live || !!mine || together);
    if (cheer && this.cheers.parentElement !== this.side) this.side.append(this.cheers);
    if (!cheer && this.cheers.parentElement === this.side) this.cheers.remove();
    // An invite or a game that is over does not come back.
    for (const [id, e] of this.kept) if (/^(invite|run)-/.test(id) && !e.isConnected) this.kept.delete(id);
  }

  /** What can be read on the sky there is now. */
  sky(ink: "light" | "dark"): void {
    if (this.root.dataset.ink !== ink) this.root.dataset.ink = ink;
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

  /** With a key. */
  press(id: "how"): void {
    if (id === "how" && !this.foot.hidden) this.how.click();
  }

  /* ---------------- the ways to play, and the best of each ---------------- */

  private way(w: HallWay, on: boolean, calls: boolean): HTMLElement {
    const b = this.keep(`way-${w.mode}`, () => {
      const it = button(`way-${w.mode}`, "cwx-mode", el("span", "", w.name), () => this.does.pick(w.mode));
      it.setAttribute("role", "tab");
      return it;
    });
    b.setAttribute("aria-selected", String(on));
    b.classList.toggle("is-calling", calls);
    return b;
  }

  private best(way: HallWay, { boards, worth, fresh }: LobbyState): void {
    const rows = boards?.[way.mode];
    const top = rows?.slice(0, ROWS) ?? [];
    const { own } = way;
    const last = own && !top.some((r) => r.me) ? own : null;
    const at = top.findIndex((r) => r.me);
    // It comes from where it was, past everybody it can be seen to pass.
    const rise = fresh && at >= 0 ? Math.min(ROWS, fresh.from ?? top.length + 1) - at - 1 : 0;
    this.board.classList.toggle("is-fresh", !!fresh);
    this.board.style.setProperty("--rise", String(Math.max(0, rise)));
    this.fill(this.board, JSON.stringify([!!fresh, way.mode, rows ? top : null, last, way.fact, t("hall.yourBest")]), () => [
      ...top.map((r, i) => {
        const li = this.row(String(i + 1), r, worth(way.mode, r));
        if (fresh && r.me && !i) li.firstElementChild!.innerHTML = CROWN;
        return li;
      }),
      rows && !top.length && el("li", "is-none", t("hall.boardEmpty")),
      last && this.row(last.place ? String(last.place) : "", { name: t("hall.you"), points: last.points, me: true }, worth(way.mode, last), last.place !== ROWS + 1),
      way.fact && el("li", "is-fact", way.fact),
    ]);
  }
  private row(place: string, r: HallRow, worth: HTMLElement, apart = false): HTMLElement {
    return el("li", `${r.me ? "is-me" : ""}${apart ? " is-apart" : ""}`, el("i", "", place), el("span", "", r.name), worth);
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
