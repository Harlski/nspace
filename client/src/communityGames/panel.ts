/**
 * The panel of a running community game. Space draws all of it apart from the board itself: names,
 * turn, clock, result, Rematch and the way out look the same in every game.
 */
import { t } from "@nspace/i18n";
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

export class GamePanel {
  readonly root = el("section", "game-panel");
  private readonly seats = el("div", "game-panel__seats");
  private readonly status = el("p", "game-panel__status");
  private readonly clock = el("div", "game-panel__clock");
  private readonly board = el("div", "game-panel__board");
  private readonly actions = el("div", "game-panel__actions");
  private frame: GameFrame | null = null;
  private state: GameState;
  private endsAt = 0;
  private drawn = "";
  private closed = false;
  private readonly timer: ReturnType<typeof setInterval>;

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
    const close = button("game-panel__close", "✕", () => host.close());
    close.setAttribute("aria-label", first.me ? t("games.leave") : t("games.stopWatching"));
    head.append(icon, el("h2", "game-panel__title", title), close);
    this.status.setAttribute("role", "status");
    this.root.append(head, this.seats, this.clock, this.status, this.board, this.actions);
    parent.append(this.root);
    limitFrames(host.frameOrigins);
    void this.open();
    this.update(first);
    this.timer = setInterval(() => this.tick(), 250);
    addEventListener("resize", this.onResize);
    addEventListener("keydown", this.onKey, true);
    addEventListener("blur", this.onBlur);
  }

  private async open(): Promise<void> {
    this.frame?.close();
    this.frame = null;
    this.board.replaceChildren(el("p", "game-panel__note", t("games.loading")));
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
      this.board.replaceChildren(frame.el);
      frame.show(this.state);
    } catch {
      if (!this.closed) this.broken();
    }
  }

  /** The game goes on without the frame: the way out, and opening it again, stay. */
  private broken(): void {
    this.frame = null;
    this.board.replaceChildren(
      el("p", "game-panel__note", t("games.broken")),
      button("game-call__btn game-call__btn--quiet", t("games.openAgain"), () => void this.open())
    );
  }

  private maxHeight(): number {
    const room = this.root.parentElement?.clientHeight ?? innerHeight;
    // On a phone the world above the panel stays visible.
    return Math.round(Math.min(innerWidth < 700 ? room * 0.36 : room * 0.5, 380));
  }

  update(s: GameState): void {
    this.state = s;
    this.endsAt = performance.now() + s.msLeft;
    this.root.dataset.phase = s.phase;
    this.root.classList.toggle("game-panel--turn", s.me !== null && s.active.includes(s.me));
    this.drawSeats(s);
    this.drawActions(s);
    // The bar runs down on its own, without a script.
    const bar = el("i", "");
    bar.style.animationDuration = `${s.msLeft}ms`;
    this.clock.replaceChildren(...(s.phase === "playing" && s.active.length > 0 ? [bar] : []));
    this.tick();
    this.frame?.show(s);
  }

  private tick(): void {
    const text = statusText(this.state, Math.ceil((this.endsAt - performance.now()) / 1000));
    if (this.status.textContent !== text) this.status.textContent = text;
  }

  private drawSeats(s: GameState): void {
    const points = s.scores ?? (s.wins.p1 + s.wins.p2 > 0 ? s.wins : null);
    const sig = JSON.stringify([s.seats, points, s.active, s.result]);
    if (sig === this.drawn) return;
    this.drawn = sig;
    this.seats.replaceChildren(
      ...s.seats.map((seat) => {
        const row = el("div", `game-panel__seat game-panel__seat--${seat.ref}`);
        row.classList.toggle("is-active", s.active.includes(seat.ref));
        row.classList.toggle("is-away", !seat.here);
        row.classList.toggle("is-winner", s.result?.winners.includes(seat.ref) ?? false);
        const pic = el("img", "");
        pic.alt = "";
        void this.host.picture(seat.address).then((url) => (pic.src = url));
        row.append(pic, el("span", "game-panel__name", seat.name));
        if (points) row.append(el("b", "", String(points[seat.ref])));
        return row;
      })
    );
  }

  private drawActions(s: GameState): void {
    const mine = s.phase === "result" && s.me;
    if (!mine) return this.actions.replaceChildren();
    // Kept while it is shown, so that the focus stays where it is.
    let again = this.actions.querySelector("button");
    if (!again) {
      again = button("game-call__btn game-call__btn--go", t("games.rematch"), () => void this.host.call("game.rematch"));
      this.actions.replaceChildren(again);
    }
    again.disabled = s.rematch.includes(mine) || s.seats.some((x) => !x.here);
  }

  private readonly onResize = (): void => this.frame?.resize();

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
    removeEventListener("resize", this.onResize);
    removeEventListener("keydown", this.onKey, true);
    removeEventListener("blur", this.onBlur);
    this.frame?.close();
    this.root.remove();
  }
}
