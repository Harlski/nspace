/**
 * Community games in the client: which games can be started here, the invitations over players, the
 * panel of the game this player is in or watches, and what Space draws over the heads of players.
 */
import { getSharedTranslator, t } from "@nspace/i18n";
import type { Game } from "../game/Game.js";
import { identiconDataUrl } from "../game/identiconTexture.js";
import type { RpsCue, RpsShowdown } from "../rps/showdown.js";
import type { RpsChoice } from "../rps/voxelModels.js";
import type { GameCall, GameCallAction } from "../ui/gameCallCards.js";
import type { GameFinish } from "./finish.js";
import { GamePanel } from "./panel.js";
import { FINISHES, localized, type AddonCall, type AddonListEntry, type FinishShow, type GameShow, type GamesMsg, type GamesWelcome, type GameState, type RoomGame } from "./types.js";

export type { GamesMsg, GamesWelcome } from "./types.js";

/** Refusals worth telling. The others only happen when something changed in the same moment. */
const REFUSED: Readonly<Record<string, string>> = {
  busy: "games.busy",
  off: "games.off",
  "not-here": "games.notHere",
  "asked-recently": "games.askedRecently",
  rate: "games.askedRecently",
  blocked: "block.play",
};
const getLocale = (): string => getSharedTranslator().getLocale();
const ANSWER_MS = 8000;

/** Where the panel lies over the players or beside the chat, as in `style.css`. */
const PHONE = "(max-width: 699px), (max-height: 480px)";

/** `OPEN_AT` of `rps/showdown.ts`, which is loaded only when somebody plays. Tested to be equal. */
export const BOX_OPENS_MS = 900;

type Shown = { players: [string, string]; view: RpsShowdown; revealed: boolean; off: () => void };

export type CommunityGamesOptions = {
  game: Game;
  parent: HTMLElement;
  self: () => string;
  send: (call: AddonCall) => boolean;
  notice: (text: string) => void;
  confirmLeave: () => Promise<boolean>;
  frameOrigins: readonly string[];
  /** The panel needs the room of the chat, or gives it back. */
  needsRoom: (yes: boolean) => void;
  sound: { countdown(ms: number): void; countdownOff(): void; move(): void; win(): void; rps(cue: RpsCue): void };
};

export type CommunityGames = ReturnType<typeof mountCommunityGames>;

export function mountCommunityGames(o: CommunityGamesOptions) {
  let list: AddonListEntry[] = [];
  let games: RoomGame[] = [];
  /** The game this player is in, was asked to, or watches. */
  let state: GameState | null = null;
  let panel: GamePanel | null = null;
  /** The game this player pressed to leave. */
  let leaving = "";
  let seq = 0;
  const answers = new Map<number, (reason: string | null) => void>();
  const shows = new Map<string, Shown>();
  const finishes = new Map<string, { view: GameFinish; off: () => void }>();
  /** The newest ending of each game that is still loading. */
  const finishing = new Map<string, FinishShow>();

  const entry = (id: string): AddonListEntry | undefined => list.find((a) => a.id === id);
  const title = (id: string): string => localized(entry(id)?.titles ?? {}, getLocale()) ?? id;

  function call(fn: string, args?: unknown, turn?: unknown, gameId = state?.gameId): Promise<string | null> {
    const n = ++seq;
    if (!o.send({ gameId, seq: n, fn, turn, args })) return Promise.resolve("not-now");
    return new Promise<string | null>((done) => {
      const timer = setTimeout(() => finish("not-now"), ANSWER_MS);
      const finish = (reason: string | null): void => {
        clearTimeout(timer);
        answers.delete(n);
        done(reason);
      };
      answers.set(n, finish);
    });
  }

  /** For what a player pressed in Space's own interface: say why when it did not work. */
  async function ask(fn: string, args?: unknown, gameId?: string): Promise<void> {
    const reason = await call(fn, args, undefined, gameId);
    if (!reason) return;
    o.notice(t(REFUSED[reason] ?? (fn === "invite.accept" ? "games.gone" : "games.notNow")));
  }

  function closePanel(): void {
    if (!panel) return;
    panel.destroy();
    panel = null;
    o.needsRoom(false);
  }

  const playing = (): boolean => state?.me != null && (state.phase === "starting" || state.phase === "playing");

  async function close(): Promise<void> {
    // The board of a game that is over for the server too.
    if (!state) return closePanel();
    const id = state.gameId;
    if (state.me === null) {
      void call("game.unwatch");
      state = null;
      return closePanel();
    }
    if (playing() && !(await o.confirmLeave())) return;
    if (state?.gameId !== id) return;
    leaving = id;
    void call("game.leave");
  }

  /** The panel shows the choices when the boxes over the players open, not before. */
  function takeState(next: GameState): void {
    const waits = next.game?.stage === "reveal" && state?.game?.stage === "choose" && shows.has(next.gameId);
    if (waits) setTimeout(() => state?.gameId === next.gameId && setState(next), BOX_OPENS_MS);
    else setState(next);
  }

  function setState(next: GameState): void {
    const before = state?.gameId === next.gameId ? state : null;
    if (before && next.rev < before.rev) return;
    if (!before) closePanel();
    state = next;
    if (next.phase === "inviting") return closePanel();
    sounds(before, next);
    const addon = entry(next.addonId);
    if (panel) panel.update(next);
    else if (addon) {
      panel = new GamePanel(
        o.parent,
        // The version that runs, which can be older than the one on the list.
        { ...addon, version: next.version },
        { lang: getLocale, call, close: () => void close(), picture: identiconDataUrl, frameOrigins: o.frameOrigins },
        next
      );
      if (matchMedia(PHONE).matches) o.needsRoom(true);
    }
    o.game.requestRenderFor(100);
  }

  function sounds(before: GameState | null, next: GameState): void {
    if (next.phase === "starting" && next.me) o.sound.countdown(next.msLeft);
    if (next.game && before?.game && next.game.turn !== before.game.turn && next.game.last) o.sound.move();
    if (next.phase === "result" && before?.phase === "playing" && next.me && next.result?.winners.includes(next.me)) o.sound.win();
  }

  function gone(gameId: string, why: string): void {
    if (state?.gameId !== gameId) return;
    const s = state;
    state = null;
    // Whoever looks at the board again keeps it until they close it.
    if (why !== "over" || leaving === gameId || !panel?.forgotten()) closePanel();
    if (s.phase === "starting") o.sound.countdownOff();
    const mine = s.me === "p1";
    if (why === "stopped") o.notice(t("games.stopped"));
    else if (why === "declined" && mine) o.notice(t("games.declined", { name: s.asked?.name ?? "" }));
    else if (why === "expired" && mine) o.notice(t("games.noAnswer"));
    else if (why === "cancelled" && s.phase === "starting") o.notice(t("games.cancelled"));
  }

  // ---- over the heads of players ----------------------------------------------------------------

  /** Who won. It plays to its end on its own, also when the players have left the game. */
  async function finish(msg: GameShow, show: FinishShow): Promise<void> {
    const start = performance.now() - show.msAgo;
    if (!FINISHES.includes(show.finish)) return;
    finishing.set(msg.gameId, show);
    const { mountFinish } = await import("./mountFinish.js");
    // A rematch, or another room, in the meantime.
    if (finishing.get(msg.gameId) !== show) return;
    dropFinish(msg.gameId);
    finishes.set(msg.gameId, mountFinish(o.game, msg.players, show, start, () => performance.now(), () => dropFinish(msg.gameId)));
    o.game.requestRenderFor(6000);
  }

  function dropFinish(gameId: string): void {
    finishing.delete(gameId);
    const f = finishes.get(gameId);
    if (!f) return;
    f.off();
    f.view.dispose();
    finishes.delete(gameId);
    o.game.requestRenderFor(100);
  }

  async function show(msg: GameShow): Promise<void> {
    const now = performance.now();
    if (!msg.show || msg.show.stage === "finish") dropShow(msg.gameId);
    if (msg.show?.stage === "finish") return finish(msg, msg.show);
    dropFinish(msg.gameId);
    if (!msg.show) return;
    const { mountShowdown } = await import("../rps/mount.js");
    let s = shows.get(msg.gameId);
    if (!s) {
      // Heard only by the two who play and those who watch.
      const cue = (c: RpsCue): void => void (state?.gameId === msg.gameId && o.sound.rps(c));
      s = { players: msg.players, revealed: false, ...mountShowdown(o.game, msg.players, () => performance.now(), cue) };
      shows.set(msg.gameId, s);
    }
    if (msg.show.stage === "choose") {
      if (s.revealed) s.view.nextRound();
      s.revealed = false;
      msg.show.locked.forEach((yes, i) => yes && s.view.lock(i as 0 | 1, now));
    } else if (!s.revealed) {
      s.revealed = true;
      const [a, b] = msg.show.choices as [RpsChoice | null, RpsChoice | null];
      s.view.reveal(a, b, now - msg.show.msAgo);
    }
    o.game.requestRenderFor(6000);
  }

  function dropShow(gameId: string): void {
    const s = shows.get(gameId);
    if (!s) return;
    s.off();
    s.view.dispose();
    shows.delete(gameId);
    o.game.requestRenderFor(100);
  }

  function dropAll(): void {
    for (const id of [...shows.keys()]) dropShow(id);
    for (const id of [...finishing.keys(), ...finishes.keys()]) dropFinish(id);
  }

  return {
    /** A new room, or the same one after a lost connection. */
    welcome(w: GamesWelcome | undefined): void {
      dropAll();
      if (!state) closePanel();
      list = w?.list ?? [];
      games = w?.games ?? [];
      for (const s of w?.shows ?? []) void show(s);
      for (const finish of [...answers.values()]) finish("not-now");
      if (state && state.gameId !== w?.mine) {
        const lost = state.me !== null && state.phase !== "inviting" && state.phase !== "result";
        state = null;
        closePanel();
        if (lost) o.notice(t("games.stopped"));
      }
    },

    handle(msg: GamesMsg): void {
      if (msg.type === "addonState") return takeState(msg);
      if (msg.type === "addonGone") return gone(msg.gameId, msg.why);
      if (msg.type === "addonResult") return answers.get(msg.seq)?.(msg.ok ? null : (msg.reason ?? "not-now"));
      if (msg.type === "addonRoom") games = msg.games;
      else if (msg.type === "addonList") list = msg.addons;
      else void show(msg);
      o.game.requestRenderFor(100);
    },

    /** Entries for the Games Wheel. */
    startable: () => list.map((a) => ({ id: a.id, icon: a.icon, title: title(a.id) })),
    start: (addonId: string): void => void ask("invite.open", { addonId }),
    askPlayer: (addonId: string, player: string): void => void ask("invite.ask", { addonId, player }),

    /** Playing, or about to. Leaving the room now gives the game up. */
    playing,
    close: (): void => void close(),

    /** Invitations, and games to watch, over the players in view. */
    cards(): GameCall[] {
      const out: GameCall[] = [];
      const self = o.self();
      const add = (kind: "open" | "asked" | "watch", gameId: string, addonId: string, address: string, note = "", noteAddress = ""): void => {
        const at = o.game.playerCardAnchor(address, kind === "watch") ?? (kind === "asked" ? o.game.playerCardAnchor(self) : null);
        const icon = entry(addonId)?.icon;
        if (at && icon) out.push({ kind: "community", address, isSelf: address === self, party: [], joined: false, ...at, community: { mode: kind, gameId, icon, title: title(addonId), note, noteAddress } });
      };
      for (const g of games) {
        if (g.gameId === state?.gameId || !g.players[0]) continue;
        if (g.phase !== "inviting") add("watch", g.gameId, g.addonId, g.players[0]);
        // Someone who plays cannot accept.
        else if (!playing()) add("open", g.gameId, g.addonId, g.players[0]);
      }
      if (state?.phase === "inviting") {
        const from = state.seats[0]!;
        if (state.me) add("open", state.gameId, state.addonId, from.address, state.asked ? t("games.waitingFor", { name: state.asked.name }) : t("gameCall.waiting"), state.asked?.address);
        else add("asked", state.gameId, state.addonId, from.address, t("games.asksYou", { name: from.name }), from.address);
      }
      return out;
    },

    onCard(action: GameCallAction, gameId: string): void {
      const fn = { accept: "invite.accept", decline: "invite.decline", cancel: "invite.cancel", watch: "game.watch" }[action as string];
      if (fn) void ask(fn, undefined, gameId);
    },

    dispose(): void {
      closePanel();
      dropAll();
    },
  };
}
