/**
 * Community games in the client: which games can be started here, the invitations over players, the
 * panel of the game this player is in or watches, and what Space draws over the heads of players.
 */
import * as THREE from "three";
import { getSharedTranslator, t } from "@nspace/i18n";
import type { Game } from "../game/Game.js";
import { identiconDataUrl } from "../game/identiconTexture.js";
import type { RpsCue, RpsShowdown } from "../rps/showdown.js";
import type { RpsChoice } from "../rps/voxelModels.js";
import type { GameCall, GameCallAction } from "../ui/gameCallCards.js";
import { GamePanel } from "./panel.js";
import { localized, type AddonCall, type AddonListEntry, type GameShow, type GamesMsg, type GamesWelcome, type GameState, type RoomGame } from "./types.js";

export type { GamesMsg, GamesWelcome } from "./types.js";

/** Refusals worth telling. The others only happen when something changed in the same moment. */
const REFUSED: Readonly<Record<string, string>> = {
  busy: "games.busy",
  off: "games.off",
  "not-here": "games.notHere",
  "asked-recently": "games.askedRecently",
  rate: "games.askedRecently",
};
const getLocale = (): string => getSharedTranslator().getLocale();
const ANSWER_MS = 8000;
/** Middle of the models above an avatar, in world units. */
const SHOW_ABOVE = 0.7;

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
  sound: { countdown(ms: number): void; countdownOff(): void; move(): void; win(): void; rps(cue: RpsCue): void };
};

export type CommunityGames = ReturnType<typeof mountCommunityGames>;

export function mountCommunityGames(o: CommunityGamesOptions) {
  let list: AddonListEntry[] = [];
  let games: RoomGame[] = [];
  /** The game this player is in, was asked to, or watches. */
  let state: GameState | null = null;
  let panel: GamePanel | null = null;
  let seq = 0;
  const answers = new Map<number, (reason: string | null) => void>();
  const shows = new Map<string, Shown>();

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
    panel?.destroy();
    panel = null;
  }

  const playing = (): boolean => state?.me != null && (state.phase === "starting" || state.phase === "playing");

  async function close(): Promise<void> {
    if (!state) return;
    const id = state.gameId;
    if (state.me === null) {
      void call("game.unwatch");
      state = null;
      return closePanel();
    }
    if (playing() && !(await o.confirmLeave())) return;
    if (state?.gameId === id) void call("game.leave");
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
    if (state && !before) closePanel();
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
    closePanel();
    if (s.phase === "starting") o.sound.countdownOff();
    const mine = s.me === "p1";
    if (why === "stopped") o.notice(t("games.stopped"));
    else if (why === "declined" && mine) o.notice(t("games.declined", { name: s.asked?.name ?? "" }));
    else if (why === "expired" && mine) o.notice(t("games.noAnswer"));
    else if (why === "cancelled" && s.phase === "starting") o.notice(t("games.cancelled"));
  }

  // ---- over the heads of players ----------------------------------------------------------------

  async function show(msg: GameShow): Promise<void> {
    const now = performance.now();
    if (!msg.show) return dropShow(msg.gameId);
    const { RpsShowdown } = await import("../rps/showdown.js");
    let s = shows.get(msg.gameId);
    if (!s) {
      const world = o.game.overlayView();
      const view = new RpsShowdown({
        parent: world.scene,
        anchor: (side, out) => {
          const p = o.game.getAvatarWorldPosition(msg.players[side]);
          if (!p) return false;
          out.set(p.x, p.y + o.game.avatarIdenticonDiameter() + SHOW_ABOVE, p.z);
          return true;
        },
        cameraYaw: () => {
          const d = world.camera.getWorldDirection(new THREE.Vector3());
          return Math.atan2(-d.x, -d.z);
        },
        // Only for the two who play and those who watch.
        onCue: (cue) => state?.gameId === msg.gameId && o.sound.rps(cue),
        reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches,
      });
      s = { players: msg.players, view, revealed: false, off: o.game.addFrameHook((_dt, at) => view.update(at), { afterCamera: true }) };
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

  return {
    /** A new room, or the same one after a lost connection. */
    welcome(w: GamesWelcome | undefined): void {
      for (const id of [...shows.keys()]) dropShow(id);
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
      for (const id of [...shows.keys()]) dropShow(id);
    },
  };
}
