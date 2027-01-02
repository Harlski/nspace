/**
 * The title screen of a game: its name over its own world (`worlds/show.ts`) or its floor, the ways to play it with
 * the best results of each, how it goes, and one button to play. People who invite and games to watch are on it as
 * well. Whoever waits with others walks about on the floor, so all of that makes room for one bar at the bottom.
 * `hall.ts` says what stands on it.
 */
import { t } from "@nspace/i18n";
import { CLOSE_ICON, layerOpened } from "../ui/window.js";
import { button, el, icon } from "./coursesDom.js";
import { CROWN } from "./hallClimb.js";
import { boardRow } from "./hallBoard.js";
import { HallPeople, type PeopleDoes, type PeoplePage } from "./hallPeople.js";
import { Rows, put } from "./hallRows.js";
import { rulesSaid } from "./hallRules.js";
import type { HallBoards, HallFace, HallGameId, HallInvite, HallMode, HallPerson } from "./hallTypes.js";
import type { Insets } from "./worlds/stage.js";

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
  /** Something else takes the place of the results: how it goes, or days and games that are over. */
  page: Node | null;
  /** What there is to look at besides the results. */
  more: string | null;
  /** The own row on the board has just moved, from this place. */
  fresh?: { from: number | null } | null;
  invites: readonly HallInvite[];
  /** So many are in this game, this player among them, and who the others are. */
  here: number;
  people: readonly HallPerson[];
  min: number;
  max: number;
  /** Games in worlds of their own. */
  runs: ReadonlyArray<{ id: number; guests?: true; players: HallFace[] }>;
  /** This player can let guests into a game that they invite to, and sees which ones have them. */
  canOpen?: boolean;
  /** Others play on the floor beside it. */
  live: boolean;
  /** Without an account: they can sign in here, and keep their place. */
  guest: boolean;
  /** Out of a game that goes on: there is nothing to choose until it is over. */
  out: boolean;
  /** Their next game begins by itself in so many seconds. */
  startsIn: number | null;
  /** One step back from waiting is the title, and not the room they came from. */
  back: boolean;
  /** Somebody asked just this player to come into one of these games. */
  asks: { id: number; name: string } | null;
};
export type LobbyDoes = PeopleDoes & {
  pick(mode: HallMode): void;
  /** The large button, in the way that is chosen. */
  play(): void;
  /** Not with those who wait already: with others who are still to come. */
  own(): void;
  watch(id: number): void;
  /** Not now. */
  no(id: number): void;
  /** How it goes, or the results again. */
  how(): void;
  /** What `more` says. */
  more(): void;
  replay(id: number): void;
  /** One step back, wherever they are. */
  leave(): void;
  /** The page about how it goes, to stand beside the floor. */
  howPage(): Node;
};

/** So many of the best are on it. A low window shows fewer (`hall.css`). */
const ROWS = 5;
const BACK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const SAYS_MS = 5000;
/** So long it says who has come and who has gone. */
const NEWS_MS = 5000;

const svg = (inner: string): string => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
const GEAR = svg('<path d="M4 7h9m5 0h2M4 17h2m5 0h9"/><circle cx="15.5" cy="7" r="2.5"/><circle cx="8.5" cy="17" r="2.5"/>');
const MORE_PEOPLE = svg('<circle cx="9.5" cy="8" r="3.5"/><path d="M3 20c0-4 2.5-6.5 6.5-6.5 1.6 0 3 .4 4.1 1.2M18.5 13.5v6m-3-3h6"/>');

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
  /** They are out, and the others go on. */
  private readonly outSays = el("p", "cwx-lobby__out");
  private readonly go: HTMLButtonElement;
  private readonly how: HTMLButtonElement;
  private readonly more: HTMLButtonElement;
  private readonly exit: HTMLButtonElement;
  private readonly exitSays = el("span", "");
  private readonly own: HTMLButtonElement;
  private readonly rows = new Rows();
  private closed: (() => void) | null = null;
  private readonly around: HallPeople;
  /** While they wait with others. */
  private readonly dock = el("div", "cwx-dock");
  private readonly dockSays = el("p", "cwx-dock__says");
  private readonly says = el("p", "cwx-lobby__says");
  private saysUntil = 0;
  /** The game they were in when this was drawn last, and who was in it. */
  private was: HallInvite | null = null;
  /** Who has just come, or gone. */
  private news = { text: "", until: 0, timer: 0 };
  /** Who was asked to come, and who said "not now". */
  private asked = new Map<string, HallPerson["ask"]>();
  /** The same once more. */
  private again: (() => void) | null = null;

  constructor(parent: HTMLElement, private readonly cheers: HTMLElement, private readonly does: LobbyDoes) {
    this.exit = button("leave", "cwx-lobby__back", null, () => does.leave());
    this.exit.innerHTML = BACK;
    this.exit.append(this.exitSays);
    this.modes.setAttribute("role", "tablist");
    this.go = button("go", "cwx-go", null, () => does.play());
    this.how = button("how", "cwx-howto", null, () => does.how());
    this.more = button("more", "cwx-howto", null, () => does.more());
    this.own = button("own", "cwx-howto cwx-own-one", null, () => does.own());
    this.foot.append(this.go, this.own, this.more, this.how);
    this.around = new HallPeople(does);
    this.dock.hidden = true;
    this.dockSays.setAttribute("role", "status");
    this.root.hidden = true;
    this.outSays.setAttribute("role", "status");
    this.side.append(this.title, this.modes, this.people, this.page, this.foot, this.outSays);
    this.says.hidden = true;
    this.says.setAttribute("role", "status");
    this.root.append(this.side, this.dock, this.exit, this.around.pill, this.around.sheet, this.says);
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
    const { rows } = this;
    rows.fill(this.title, state.title, () => state.title.split(" ").flatMap((word, i) => [i > 0 && " ", el("span", "", word)]));
    this.title.style.setProperty("--letters", String(Math.max(...state.title.split(" ").map((w) => w.length))));
    this.title.style.setProperty("--all", String(state.title.length));
    const mine = state.out ? undefined : state.invites.find((i) => i.joined);
    this.root.classList.toggle("is-party", !!mine);
    // As on the results: the same word leads to the same place.
    this.exitSays.textContent = t(mine && state.back ? "hall.menu" : "hall.leave");
    this.root.classList.toggle("is-how", !!state.page && !mine);
    const all = state.invites.filter((i) => !i.joined && i.players.length < state.max);
    // Games with guests are there too, but below what this player came for.
    const apart = <T extends { guests?: true }>(them: readonly T[], guests: boolean): T[] => them.filter((i) => (!!state.canOpen && !!i.guests) === guests);
    const open = apart(all, false);
    const [others, watched] = [apart(all, true), apart(state.runs, true)];
    const choosing = !state.out && !mine;
    const way = state.ways.find((w) => w.mode === state.mode)!;
    const together = state.mode === "together";
    // The large button leads to whoever waits first.
    const first = together ? open[0] : undefined;
    this.modes.hidden = !choosing;
    put(this.modes, ...state.ways.map((w) => this.way(w, w === way, w.mode === "together" && open.length > 0)));
    // Whoever asks can be answered from everywhere. The rest belongs to playing with others.
    put(
      this.people,
      ...(choosing ? open.map((i) => this.invite(i, state, i === first)) : []),
      ...(choosing && together ? [
        ...apart(state.runs, false).map((r) => this.running(r)),
        others.length + watched.length > 0 && rows.keep("guests", () => el("h3", "cwx-lobby__guests", t("hall.guests"))),
        ...others.map((i) => this.invite(i, state, false)),
        ...watched.map((r) => this.running(r)),
      ] : [])
    );
    this.people.hidden = !this.people.childElementCount;
    this.page.hidden = !choosing;
    put(this.page, state.page ?? this.board);
    if (!state.page) this.best(way, state);
    this.foot.hidden = !choosing;
    this.outSays.hidden = !state.out;
    this.outSays.textContent = state.out ? t("hall.out.cheer") : "";
    this.go.disabled = !!way.done;
    const go = first ? t("hall.invite.to", { name: first.players[0]!.name }) : way.go;
    rows.fill(this.go, `${way.locked}${go}`, () => [way.locked && !first && icon("lock"), el("span", "", go)]);
    this.own.hidden = !first || state.guest;
    this.own.textContent = t("hall.invite.own");
    this.how.textContent = t(state.page ? "hall.scores" : "hall.how");
    this.more.hidden = !!state.page || !state.more;
    this.more.textContent = state.more ?? "";
    this.around.set(state.out ? null : { ...state, canOpen: !!state.canOpen });
    this.again = () => this.show(state, false, waits);
    if (!mine && this.was) this.around.close();
    if (this.was?.id !== mine?.id) this.news.until = 0;
    if (mine) this.compare(this.was?.id === mine.id ? this.was : mine, mine, state.people);
    this.was = mine ?? null;
    this.dock.hidden = !mine;
    if (mine) this.waits(mine, all, state);
    // On the title nobody would see over whose head an emoji is, and alone there is nobody to see it.
    const cheer = mine ? mine.players.length > 1 : !state.world && !state.page && (state.out || state.live || together);
    const place = mine ? this.dock : this.side;
    if (cheer && this.cheers.parentElement !== place) place.append(this.cheers);
    if (!cheer && (this.cheers.parentElement === this.side || this.cheers.parentElement === this.dock)) this.cheers.remove();
    // An invite or a game that is over does not come back.
    rows.drop(/^(invite|run)-/);
  }

  /** What is left of the picture beside all this. `view`: all of it. */
  free(view: DOMRect): Insets | null {
    if (!this.dock.hidden) {
      const { top } = this.dock.getBoundingClientRect();
      return top ? { top: view.height < 480 ? 52 : 64, right: 14, bottom: view.bottom - top + 10, left: 14 } : null;
    }
    const { right, top, width } = this.side.getBoundingClientRect();
    if (!width) return null;
    // Next to it, or over it on an upright phone.
    if (width < view.width * 0.7) return { top: 28, right: 28, bottom: 36, left: right - view.left + 24 };
    return { top: 118, right: 14, bottom: view.bottom - top + 14, left: 14 };
  }

  /** Who else is in this game, or something else in the same place. */
  see(page: PeoplePage): void {
    this.around.show(page, page === "how" ? () => this.does.howPage() : null);
  }

  /** Something they should know, for as long as it takes to read. */
  tell(text: string): void {
    this.says.textContent = text;
    this.says.hidden = false;
    window.clearTimeout(this.saysUntil);
    this.saysUntil = window.setTimeout(() => (this.says.hidden = true), SAYS_MS);
  }

  /** What can be read on the sky there is now. */
  sky(ink: "light" | "dark"): void {
    if (this.root.dataset.ink !== ink) this.root.dataset.ink = ink;
  }

  hide(): void {
    if (!this.open) return;
    this.around.close();
    this.was = null;
    this.says.hidden = true;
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
    if (id !== "how") return;
    if (!this.foot.hidden) this.how.click();
    else if (!this.dock.hidden) this.see("how");
  }

  /* ---------------- the ways to play, and the best of each ---------------- */

  private way(w: HallWay, on: boolean, calls: boolean): HTMLElement {
    const b = this.rows.keep(`way-${w.mode}`, () => {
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
    this.rows.fill(this.board, JSON.stringify([!!fresh, way.mode, rows ? top : null, last, way.fact, t("hall.yourBest")]), () => [
      ...top.map((r, i) => {
        const li = boardRow(String(i + 1), r, worth(way.mode, r), (id) => this.does.replay(id));
        if (fresh && r.me && !i) li.firstElementChild!.innerHTML = CROWN;
        return li;
      }),
      rows && !top.length && el("li", "is-none", t(way.mode === "together" ? "hall.boardEmpty.together" : "hall.boardEmpty")),
      last && boardRow(last.place ? String(last.place) : "", { name: t("hall.you"), points: last.points, me: true }, worth(way.mode, last), () => {}, last.place !== ROWS + 1),
      way.fact && el("li", "is-fact", way.fact),
    ]);
  }

  /* ---------------- rows ---------------- */

  /** Nobody is simply there or not there any more, and nobody waits for somebody who does not come: it is said who that is. */
  private compare({ players: before, rules: ruled }: HallInvite, { players: after, rules, mine }: HallInvite, people: readonly HallPerson[]): void {
    const not = (them: readonly HallFace[]) => (p: HallFace): boolean => !them.some((o) => o.address === p.address);
    const answers = people.filter((p) => (p.ask === "asked" || p.ask === "no") && this.asked.get(p.address) !== p.ask);
    this.asked = new Map(people.map((p) => [p.address, p.ask]));
    const said = ([["came", after.filter(not(before))], ["left", before.filter(not(after))], ["ruled", !mine && JSON.stringify(ruled) !== JSON.stringify(rules) ? after.slice(0, 1) : []], ["cannot", answers.filter((p) => p.ask === "no")], ["sent", answers]] as const).find(([, who]) => who.length);
    if (!said) return;
    this.news.text = t(`hall.here.${said[0]}`, { name: said[1][0]!.name });
    this.news.until = performance.now() + NEWS_MS;
    window.clearTimeout(this.news.timer);
    this.news.timer = window.setTimeout(() => this.open && this.was && this.again?.(), NEWS_MS + 50);
  }

  /**
   * While they wait: whose game it is, who is in it, and one button to start it or to find somebody. Everything else is
   * one press away, so that the floor stays free to walk about on.
   */
  private waits(mine: HallInvite, others: readonly HallInvite[], { game, min, max, startsIn, people }: LobbyState): void {
    const { rows, does } = this;
    const n = mine.players.length;
    const missing = Math.max(0, min - n);
    const count = `${t("hall.here.mine")}: ${t("hall.invite.count", { n, max })}`;
    const host = mine.players[0]!.name;
    const news = performance.now() < this.news.until ? this.news.text : "";
    // Nobody has gone: they still look at how the last one ended.
    const looks = missing ? (mine.looks ?? []) : [];
    const asked = missing ? people.find((p) => p.ask === "asked") : undefined;
    const says = startsIn !== null ? t("hall.over.starts", { n: startsIn })
      : news ? news
      : looks.length ? t("hall.here.still", { n: looks.length, name: looks[0]!.name })
      : asked ? (asked.busy ? `${asked.name}: ${t("hall.here.later")}` : t("hall.here.sent", { name: asked.name }))
      : missing ? t("hall.invite.more", { n: missing })
      : mine.mine ? t("hall.invite.you") : t("hall.invite.owner", { name: host });
    rows.faces(rows.keep("dock-faces", () => el("span", "cwx-faces")), mine.players);
    rows.fill(rows.keep("dock-text", () => el("span", "cwx-dock__text")), `${count}|${says}|${!!news}`, () => [el("strong", "", count), el("span", news || startsIn !== null ? "is-news" : "", says)]);
    put(this.dockSays, rows.keep("dock-faces", () => el("span")), rows.keep("dock-text", () => el("span")));
    // Everybody in it knows what they are about to play.
    const rules = mine.rules && [...rulesSaid(game, mine.rules), t("hall.rules.noWins")];
    const custom = rows.keep("dock-rules", () => el("p", "cwx-dock__rules"));
    if (rules) rows.fill(custom, rules.join("|"), () => rules.map((s) => el("span", "", s)));
    const small = (id: string, picture: string, label: string, press: () => void): HTMLElement => rows.keep(`dock-${id}`, () => {
      const b = button(id, "cwx-dock__more", null, press);
      b.innerHTML = picture;
      b.setAttribute("aria-label", label);
      b.title = label;
      return b;
    });
    const start = rows.keep("start", () => button("start", "cwx-go", el("span", "", t("hall.invite.start")), () => does.start()));
    const ask = rows.keep("find", () => button("find", "cwx-go", el("span", "", t("hall.here.invite")), () => this.see("people")));
    const starts = mine.mine && !missing;
    // Nobody waits for somebody who waits for them.
    const other = n === 1 ? others[0] : undefined;
    const too = other && rows.keep(`too-${other.id}`, () => el("div", "cwx-dock__too", el("span", "cwx-faces"), el("span"), button("too", "cwx-do is-main", t("hall.invite.join"), () => does.join(other.id))));
    if (other && too) {
      rows.faces(too.children[0] as HTMLElement, other.players, 2);
      (too.children[1] as HTMLElement).textContent = t("hall.invite.too", { name: other.players[0]!.name });
    }
    ask.classList.toggle("is-quiet", !missing);
    put(
      rows.keep("dock-row", () => el("div", "cwx-dock__row")),
      starts ? start : ask,
      starts && small("more-people", MORE_PEOPLE, t("hall.here.invite"), () => this.see("people")),
      mine.mine && small("settings", GEAR, t("hall.rules"), () => this.see("rules")),
      small("how-it-goes", "<b>?</b>", t("hall.how"), () => this.see("how"))
    );
    const cheers = this.cheers.parentElement === this.dock && this.cheers;
    put(this.dock, too, this.dockSays, !!rules?.length && custom, rows.keep("dock-row", () => el("div")), cheers);
  }

  /** Somebody else invites. `main`: the large button leads there. */
  private invite(i: HallInvite, { max, asks }: LobbyState, main: boolean): HTMLElement {
    const { root, faces, text, end } = this.rows.row(`invite-${i.id}`, "cwx-invite");
    // All of it leads there, as with the other ways to play.
    root.onclick = () => this.does.join(i.id);
    this.rows.faces(faces, i.players);
    const names = i.players.map((p) => p.name).join(", ");
    const asked = asks?.id === i.id && asks.name;
    root.classList.toggle("is-asked", !!asked);
    this.rows.fill(text, `${names}|${max}|${asked}`, () => [el("strong", "", names), el("span", "", asked ? t("hall.ask", { name: asked }) : t("hall.here.open", { n: i.players.length, max }))]);
    this.rows.fill(end, `${main}|${!!asked}`, () => {
      const no = asked && button("no", "cwx-row__no", null, () => this.does.no(i.id));
      if (no) {
        no.innerHTML = CLOSE_ICON;
        no.setAttribute("aria-label", t("hall.ask.no"));
        no.addEventListener("click", (e) => e.stopPropagation());
      }
      return [!main && button("join", "cwx-do is-main", t("hall.invite.join"), () => {}), no];
    });
    return root;
  }

  /** A game that others play in a world of its own. */
  private running(r: { id: number; players: HallFace[] }): HTMLElement {
    const { root, faces, text, end } = this.rows.row(`run-${r.id}`, "cwx-running");
    this.rows.faces(faces, r.players);
    this.rows.fill(text, String(r.players.length), () => [el("span", "", t("hall.playing", { n: r.players.length }))]);
    this.rows.fill(end, t("hall.watch"), () => [button("watch", "cwx-do", t("hall.watch"), () => this.does.watch(r.id))]);
    return root;
  }
}
