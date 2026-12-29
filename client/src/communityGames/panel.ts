/**
 * The panel of a running community game. Space draws all of it apart from the board itself: names,
 * turn, clock, result, Rematch and the way out look the same in every game.
 */
import { t } from "@nspace/i18n";
import { CLOSE_ICON, layerOpened } from "../ui/window.js";
import { GameFrame, limitFrames } from "./frame.js";
import { localized, type AddonListEntry, type GameState, type Ref } from "./types.js";

export type PanelHost = {
  lang: () => string;
  /** Ask the server. Resolves to why it was refused, or null. */
  call: (fn: string, args?: unknown, turn?: unknown) => Promise<string | null>;
  /** Players leave (after a question while the game runs), watchers stop watching. */
  close: () => void;
  picture: (address: string) => Promise<string>;
  /** Origins of the wallet and of the sign-in check, which use frames too. */
  frameOrigins?: readonly string[];
};

/** A phone on its side. The same as in `style.css`. */
const ON_ITS_SIDE = "(max-height: 480px) and (min-width: 560px)";

/** How long the board stays when its last move ended the game, to see what that was. */
const LAST_LOOK_MS = 1500;

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = ""): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  e.className = cls;
  if (text) e.textContent = text;
  return e;
};

function button(cls: string, text: string, press: () => void): HTMLButtonElement {
  const b = el("button", cls, text);
  b.type = "button";
  b.addEventListener("click", press);
  return b;
}

/** One line on where the game stands. */
export function statusText(s: GameState, secondsLeft: number): string {
  const name = (ref: Ref): string => s.seats.find((x) => x.ref === ref)?.name ?? "";
  const other: Ref = s.me === "p1" ? "p2" : "p1";
  if (s.phase === "starting") return t("games.starting", { seconds: Math.max(1, secondsLeft) });
  if (s.phase === "result" && s.result) {
    const { winners, why } = s.result;
    if (s.me && s.rematch.includes(other)) return t("games.wantsRematch", { name: name(other) });
    if (s.me && s.rematch.includes(s.me)) return t("games.waitingFor", { name: name(other) });
    const winner = winners[0];
    if (!winner) return t("games.draw");
    const loser = name(winner === "p1" ? "p2" : "p1");
    if (why === "left") return t("games.left", { name: loser });
    if (why === "timeout" && winner !== s.me) return s.me ? t("games.youTimedOut") : t("games.timedOut", { name: loser });
    if (why === "timeout") return t("games.timedOut", { name: loser });
    return winner === s.me ? t("games.youWin") : t("games.wins", { name: name(winner) });
  }
  const away = s.seats.find((x) => !x.here && x.ref !== s.me);
  if (away) return t("games.away", { name: away.name });
  if (s.active.length === 1) return s.active[0] === s.me ? t("games.yourTurn") : t("games.theirTurn", { name: name(s.active[0]!) });
  if (s.active.length === 2) return t("games.choose");
  return "";
}

/**
 * What stands between the two faces. A game with points shows them all the time, with the clock
 * small beside the status line. Otherwise the clock is in the middle, and the games won once it is
 * over. Above that is the round. The running score of the two is on their pictures.
 */
export function middleText(s: GameState, secondsLeft: number): { over: string; big: string; small: string } {
  const playing = s.phase === "playing";
  const clock = playing && s.active.length > 0 ? String(Math.max(0, secondsLeft)) : "";
  const score = (p: Record<Ref, number>): string => `${p.p1} – ${p.p2}`;
  const { turn, rounds } = s.game ?? {};
  const round = playing && typeof rounds === "number" && rounds > 1 ? t("games.round", { round: Number(turn), rounds }) : "";
  if (s.scores) return { over: round, big: score(s.scores), small: clock };
  if (s.phase === "result") return { over: "", big: score(s.wins), small: "" };
  return { over: round, big: clock, small: "" };
}

/**
 * How long until the board folds away when a game is over. A game with secret choices has shown the
 * last ones already, and when somebody leaves nothing happens on the board.
 */
export const foldsAfter = (before: GameState | null, over: GameState): number =>
  before && JSON.stringify(before.game) !== JSON.stringify(over.game) ? LAST_LOOK_MS : 0;

export class GamePanel {
  readonly root = el("section", "game-panel");
  private readonly seats: Record<Ref, HTMLElement> = {
    p1: el("div", "game-panel__seat game-panel__seat--p1"),
    p2: el("div", "game-panel__seat game-panel__seat--p2"),
  };
  /** Games won against each other. */
  private readonly won: Record<Ref, HTMLElement> = { p1: el("b", "game-panel__won"), p2: el("b", "game-panel__won") };
  private readonly over = el("span", "game-panel__over");
  private readonly big = el("strong", "game-panel__big");
  private readonly status = el("span", "game-panel__status");
  private readonly small = el("span", "game-panel__small");
  private readonly board = el("div", "game-panel__board");
  /** What is in the board. It keeps its height while the board folds. */
  private readonly inside = el("div", "game-panel__inside");
  private readonly actions = el("div", "game-panel__actions");
  private readonly again = button("game-call__btn game-call__btn--go", t("games.rematch"), () => void this.host.call("game.rematch"));
  private readonly look = button("game-call__btn game-call__btn--quiet", t("games.hideGame"), () => this.toggle());
  private foldTimer: ReturnType<typeof setTimeout> | undefined;
  private folded = false;
  /** The player opened the board of a finished game again. */
  private opened = false;
  /** The server has forgotten the game. */
  private past = false;
  private frame: GameFrame | null = null;
  private state: GameState;
  private endsAt = 0;
  private drawn = "";
  private closed = false;
  private readonly timer: ReturnType<typeof setInterval>;
  private readonly layerClosed: () => void;

  constructor(
    parent: HTMLElement,
    private readonly addon: AddonListEntry,
    private readonly host: PanelHost,
    first: GameState
  ) {
    this.state = first;
    const title = localized(addon.titles, host.lang()) ?? addon.id;
    this.root.setAttribute("aria-label", title);
    const head = el("header", "game-panel__head");
    const icon = el("span", "game-panel__icon", addon.icon);
    icon.setAttribute("aria-hidden", "true");
    const close = button("game-panel__close", "", () => host.close());
    close.innerHTML = CLOSE_ICON;
    close.setAttribute("aria-label", first.me ? t("games.leave") : t("games.stopWatching"));
    head.append(icon, el("h2", "game-panel__title", title), close);
    this.status.setAttribute("role", "status");
    const line = el("p", "game-panel__line");
    line.append(this.status, this.small);
    const middle = el("div", "game-panel__middle");
    middle.append(this.over, this.big, line);
    const top = el("div", "game-panel__top");
    top.append(this.seats.p1, middle, this.seats.p2);
    this.board.append(this.inside);
    this.root.append(head, top, this.board, this.actions);
    parent.append(this.root);
    limitFrames(host.frameOrigins);
    void this.open();
    this.update(first);
    this.timer = setInterval(() => this.tick(), 250);
    addEventListener("resize", this.onResize);
    addEventListener("keydown", this.onKey, true);
    addEventListener("blur", this.onBlur);
    // The way out may ask first, so the panel itself says when it is gone.
    this.layerClosed = layerOpened("game", () => (this.host.close(), true));
  }

  private async open(): Promise<void> {
    this.frame?.close();
    this.frame = null;
    this.inside.replaceChildren(el("p", "game-panel__note", t("games.loading")));
    const base = `/addons/${this.addon.id}/${this.addon.version}/`;
    try {
      const res = await fetch(`${base}addon.json`);
      if (!res.ok) throw new Error(String(res.status));
      const { strings } = (await res.json()) as { strings: Record<string, Record<string, string>> };
      if (this.closed) return;
      const frame = new GameFrame({
        src: base + this.addon.frontend,
        title: this.root.getAttribute("aria-label")!,
        open: { me: this.state.me, lang: this.host.lang(), strings: { ...strings.en, ...localized(strings, this.host.lang()) } },
        maxHeight: () => this.maxHeight(),
        // The turn is the one the frame was shown, so a late move cannot count for the next turn.
        onCall: (fn, args) => this.host.call(fn, args, this.state.game?.turn),
        onBroken: () => this.broken(),
      });
      this.frame = frame;
      this.inside.replaceChildren(frame.el);
      frame.show(this.state);
    } catch {
      if (!this.closed) this.broken();
    }
  }

  /** The game goes on without the frame: the way out, and opening it again, stay. */
  private broken(): void {
    this.frame = null;
    this.inside.replaceChildren(
      el("p", "game-panel__note", t("games.broken")),
      button("game-call__btn game-call__btn--quiet", t("games.openAgain"), () => void this.open())
    );
  }

  private maxHeight(): number {
    // There the board has a place of its own, as high as the panel.
    if (matchMedia(ON_ITS_SIDE).matches) return this.board.clientHeight;
    const room = this.root.parentElement?.clientHeight ?? innerHeight;
    // On a phone the world above the panel stays visible.
    return Math.round(Math.min(innerWidth < 700 ? room * 0.36 : room * 0.5, 380));
  }

  update(s: GameState): void {
    const before = this.state === s ? null : this.state;
    this.state = s;
    if (s.phase !== "result") {
      this.opened = false;
      this.fold(false);
    } else if (before?.phase !== "result") {
      this.foldTimer = setTimeout(() => this.fold(true), foldsAfter(before, s));
    }
    this.endsAt = performance.now() + s.msLeft;
    this.root.dataset.phase = s.phase;
    this.root.classList.toggle("game-panel--turn", s.me !== null && s.active.includes(s.me));
    this.drawSeats(s);
    this.drawActions(s);
    this.tick();
    this.frame?.show(s);
  }

  /** Once a game is over only who played and how it ended stay, so that the world is in view. */
  private fold(yes: boolean): void {
    clearTimeout(this.foldTimer);
    if (this.folded === yes) return;
    this.folded = yes;
    this.root.classList.toggle("game-panel--folded", yes);
    this.look.textContent = t(yes ? "games.showGame" : "games.hideGame");
    // The screen may have been turned in the meantime.
    if (!yes) this.frame?.resize();
  }

  private toggle(): void {
    if (this.past) return this.host.close();
    this.opened = this.folded;
    this.fold(!this.folded);
  }

  /** The server has forgotten the finished game. True when the player still looks at the board. */
  forgotten(): boolean {
    if (!this.opened) return false;
    this.past = true;
    this.drawActions(this.state);
    return true;
  }

  private tick(): void {
    const left = Math.ceil((this.endsAt - performance.now()) / 1000);
    const { over, big, small } = middleText(this.state, left);
    const write = (e: HTMLElement, text: string): void => {
      if (e.textContent !== text) e.textContent = text;
    };
    write(this.status, statusText(this.state, left));
    write(this.over, over);
    write(this.big, big);
    write(this.small, small);
  }

  private drawSeats(s: GameState): void {
    // Whoever the game waits for, or who won, stands out. With nobody like that, both do.
    const front = s.result ? s.result.winners : s.active;
    for (const seat of s.seats) {
      const e = this.seats[seat.ref];
      e.classList.toggle("is-quiet", front.length > 0 && !front.includes(seat.ref));
      e.classList.toggle("is-away", !seat.here);
    }
    // Once there is a score to keep. The end of a game without points has it in the middle.
    const score = s.wins.p1 + s.wins.p2 > 0 && (s.phase !== "result" || s.scores !== null);
    for (const { ref } of s.seats) {
      const b = this.won[ref];
      b.hidden = !score;
      b.textContent = String(s.wins[ref]);
      b.title = t("games.won", { count: s.wins[ref] });
      b.setAttribute("aria-label", b.title);
    }
    const sig = JSON.stringify(s.seats.map((x) => [x.ref, x.address, x.name]));
    if (sig === this.drawn) return;
    this.drawn = sig;
    for (const seat of s.seats) {
      const pic = el("img", "");
      pic.alt = "";
      void this.host.picture(seat.address).then((url) => (pic.src = url));
      const face = el("span", "game-panel__face");
      face.append(pic, this.won[seat.ref]);
      this.seats[seat.ref].replaceChildren(face, el("span", "game-panel__name", seat.name));
    }
  }

  private drawActions(s: GameState): void {
    const over = s.phase === "result";
    const shown = [...(over && s.me && !this.past ? [this.again] : []), ...(over ? [this.look] : [])];
    // Left alone while nothing changes, so that the focus stays where it is.
    if (shown.length !== this.actions.childElementCount) this.actions.replaceChildren(...shown);
    this.again.disabled = !s.me || s.rematch.includes(s.me) || s.seats.some((x) => !x.here);
  }

  private readonly onResize = (): void => {
    if (!this.folded) this.frame?.resize();
  };

  /** Tab goes into the board on purpose. A click there must not take the keys away from walking. */
  private byTab = false;
  private readonly onKey = (e: KeyboardEvent): void => {
    this.byTab = e.key === "Tab";
  };
  private readonly onBlur = (): void => {
    const frame = this.frame?.el;
    setTimeout(() => {
      if (!this.byTab && frame && document.activeElement === frame) {
        frame.blur();
        window.focus();
      }
      this.byTab = false;
    }, 0);
  };

  destroy(): void {
    this.closed = true;
    clearInterval(this.timer);
    clearTimeout(this.foldTimer);
    removeEventListener("resize", this.onResize);
    removeEventListener("keydown", this.onKey, true);
    removeEventListener("blur", this.onBlur);
    this.layerClosed();
    this.frame?.close();
    this.root.remove();
  }
}
