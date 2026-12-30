/**
 * Community games in the client: which games can be started here, the invitations over players, the
 * panel of the game this player is in or watches, and what Space draws over the heads of players.
 */
import { getSharedTranslator, t } from "@nspace/i18n";
import type { OrthographicCamera } from "three";
import type { Game } from "../game/Game.js";
import { isArcadeGuest, isArcadeRoom } from "../guest/session.js";
import { identiconDataUrl } from "../game/identiconTexture.js";
import type { RpsCue, RpsShowdown } from "../rps/showdown.js";
import type { RpsChoice } from "../rps/voxelModels.js";
import type { GameCall, GameCallAction } from "../ui/gameCallCards.js";
import type { GameFinish } from "./finish.js";
import { GameBanners } from "./banner.js";
import { createCloseUp } from "./closeUp.js";
import { addonBanner, hallBanner, hallBannerId, hallGame, hallTitle, isHallBanner, type BannerGame } from "./hallBanners.js";
import { HallDoor, type Way } from "./hallDoor.js";
import type { Spot } from "./passage.js";
import { GameWorld, type WayIn } from "./gameWorld.js";
import { isHallRunRoom } from "../connected/hallTypes.js";
import type { Point } from "./hexWindow.js";
import { createLeaps, LEAP_MS } from "./leap.js";
import { el, GamePanel } from "./panel.js";
import { AwayPeople } from "./away.js";
import { FINISHES, isGameWorldRoomId, localized, type AwayState, type PlaceBoard, type PlaceNews, type PlaceState, type AddonCall, type AddonListEntry, type FinishShow, type GameShow, type GamesMsg, type GamesWelcome, type GameState, type RoomGame } from "./types.js";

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

/** The rings in the picture have the window to themselves for so long, before the hexagon opens over them. */
const RINGS_MS = 420;
/** So many tiles are in view from top to bottom when somebody goes through a banner: it, and the floor before it. */
const CLOSE_TILES = 8.5;
/** Nobody walks to a banner for longer than this. */
const ON_THE_WAY_MS = 12_000;

type Shown = { players: [string, string]; view: RpsShowdown; revealed: boolean; off: () => void };

export type CommunityGamesOptions = {
  game: Game;
  parent: HTMLElement;
  self: () => string;
  send: (call: AddonCall) => boolean;
  notice: (text: string) => void;
  confirmLeave: () => Promise<boolean>;
  /** Sound effects of this player, from 0 to 1. */
  volume: () => number;
  frameOrigins: readonly string[];
  /** A game of the Experience Hall that they jump into: it can get ready. And where they are in the picture of it, when that has been drawn. */
  expects: (gameId: string) => void;
  landing: () => Spot | null | undefined;
  /** The panel needs the room of the chat, or gives it back. */
  needsRoom: (yes: boolean) => void;
  sound: { countdown(ms: number): void; countdownOff(): void; move(): void; win(): void; rps(cue: RpsCue): void; elsewhere(yes: boolean): void; leapt(near: number): void; splashed(near: number, out: boolean): void; landed(): void };
};

export function mountCommunityGames(o: CommunityGamesOptions) {
  let list: AddonListEntry[] = [];
  let games: RoomGame[] = [];
  /** The game this player is in, was asked to, or watches. */
  let state: GameState | null = null;
  /** The world of a game that this player is in. */
  let place: PlaceState | null = null;
  let panel: GamePanel | null = null;
  /** A game in a world of its own covers the window, or is on its way in or out. */
  let world: GameWorld | null = null;
  /** The same for a game that is played in a room, and only until that room is there. */
  let door: HallDoor | null = null;
  /** What the banners of this room show. */
  let boards: PlaceBoard[] = [];
  /** Games of the Experience Hall that this player can play. */
  let hallGames: readonly string[] = [];
  /** How many are in the world of each game now. */
  let playingNow: Record<string, number> = {};
  /** People of this room who are in one of them. */
  const away = new AwayPeople(o.game);
  const banners = new GameBanners({ game: o.game, entry: behind, playable, title, picture: identiconDataUrl });
  const leaps = createLeaps(o.game, (address) => address === o.self() && o.sound.landed());
  const closeUp = createCloseUp(o.game);
  /** The banner this player went through, and comes back out of. */
  let via = "";
  /** When this player is in the picture, on the clock of the page. */
  let inPictureAt = 0;
  o.game.setGameBannerDrawer({
    mount: (id, gameId, root) => banners.mount(id, gameId, root),
    tapped: (id) => {
      if (!banners.at(o.game.getSelfPosition(), id)) {
        // The Arcade is there to play: one press leads to the banner and into it.
        if (isArcadeRoom(o.game.getRoomId()) && playable(banners.gameOf(id))) queueMicrotask(() => (onTheWay = { id, until: performance.now() + ON_THE_WAY_MS }));
        return false;
      }
      void enterBanner(id);
      return true;
    },
  });
  /** The banner that they walk to and will go into. Whatever they do meanwhile means something else. */
  let onTheWay: { id: string; until: number } | null = null;
  const stay = (): void => void (onTheWay = null);
  window.addEventListener("pointerdown", stay, true);
  window.addEventListener("keydown", stay, true);
  const unhookWay = o.game.addFrameHook((_dt, now) => {
    if (!onTheWay) return false;
    if (now > onTheWay.until || o.game.isRoomChangePending()) stay();
    else if (banners.at(o.game.getSelfPosition(), onTheWay.id)) {
      const { id } = onTheWay;
      stay();
      void enterBanner(id);
    }
    return false;
  });
  /** The game this player pressed to leave. */
  let leaving = "";
  let seq = 0;
  const answers = new Map<number, (reason: string | null) => void>();
  const shows = new Map<string, Shown>();
  const finishes = new Map<string, { view: GameFinish; off: () => void }>();
  /** The newest ending of each game that is still loading. */
  const finishing = new Map<string, FinishShow>();

  function entry(id: string): AddonListEntry | undefined {
    return list.find((a) => a.id === id);
  }
  /** What is behind a banner. The server tells of a game of the Experience Hall only while it is open to this player. */
  function behind(id: string): BannerGame | undefined {
    if (isHallBanner(id)) return boards.some((b) => b.addonId === id) || hallGames.includes(id) ? hallBanner(id) : undefined;
    const addon = entry(id);
    return addon && addonBanner(addon);
  }
  /** A guest of a Play Space has no Experience Hall. */
  function playable(id: string): boolean {
    return !isHallBanner(id) || !o.self().startsWith("guest:") || isArcadeGuest(o.self());
  }
  function title(id: string): string {
    if (isHallBanner(id)) return hallTitle(id);
    return localized(entry(id)?.titles ?? {}, getLocale()) ?? id;
  }

  function call(fn: string, args?: unknown, turn?: unknown, gameId = place?.gameId ?? state?.gameId): Promise<string | null> {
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

  // ---- through a banner --------------------------------------------------------------------------

  /** Where `address` goes through this banner. */
  const picture = (banner: string, address: string) => banners.entry(banner, o.game.getAvatarWorldPosition(address));
  /** How loud something is where they stand, for this player. */
  function near(address: string): number {
    const [a, b] = [o.game.getAvatarWorldPosition(address), o.game.getSelfPosition()];
    return a && b ? Math.max(0, 1 - Math.hypot(a.x - b.x, a.z - b.z) / 14) : 0;
  }

  function splash(banner: string, address: string, out: boolean): void {
    const at = picture(banner, address);
    if (at) banners.hit(banner, at);
    const loud = address === o.self() ? 1 : near(address) * 0.5;
    if (loud > 0.05) o.sound.splashed(loud, out);
  }

  function leapInto(banner: string, address: string): void {
    leaps.into(address, () => picture(banner, address), () => splash(banner, address, false));
    const loud = address === o.self() ? 1 : near(address) * 0.5;
    if (loud > 0.05) o.sound.leapt(loud);
  }

  const leapOut = (banner: string, address: string): void => leaps.out(address, () => picture(banner, address), () => splash(banner, address, true));

  /** They jump at once: the answer of the server comes while they are in the air. */
  async function enterBanner(banner: string): Promise<void> {
    if (playing() || covers() || leaps.busy(o.self())) return;
    const gameId = banners.gameOf(banner);
    via = banner;
    inPictureAt = performance.now() + LEAP_MS;
    leapInto(banner, o.self());
    if (isHallBanner(gameId)) o.expects(hallGame(gameId));
    const middle = banners.entry(banner, null);
    closeUp.on(() => middle?.clone() ?? null, CLOSE_TILES, LEAP_MS + RINGS_MS);
    const reason = await call("banner.enter", { banner });
    if (!reason) return void (isHallBanner(gameId) && through({ in: wayIn(), title: title(gameId), face: identiconDataUrl(o.self()) }));
    via = "";
    leapOut(banner, o.self());
    closeUp.off(500);
    o.notice(t(REFUSED[reason] ?? "games.notNow"));
  }

  function leapt(msg: Extract<GamesMsg, { type: "addonLeap" }>): void {
    if (msg.address === o.self()) {
      if (!msg.out) return;
      // They do not get in after all.
      if (door?.comesIn) return door.reveal();
      // Shown when the window closes. After a reload of the page this is how it knows of the banner.
      if (covers()) via = msg.banner;
    } else if (msg.out) leapOut(msg.banner, msg.address);
    else leapInto(msg.banner, msg.address);
  }

  /** A point of the room in the window, and the middle of it when that is out of view. */
  function inWindow(at: { x: number; y: number; z: number } | null): Point {
    const canvas = o.game.canvasRect();
    const p = at && o.game.getWorldScreenPosition(at.x, at.y, at.z);
    if (!p || p.x < 0 || p.y < 0 || p.x > canvas.width || p.y > canvas.height) return { x: canvas.left + canvas.width / 2, y: canvas.top + canvas.height / 2 };
    return { x: canvas.left + p.x, y: canvas.top + p.y };
  }

  /** How large somebody is in the window. */
  function avatarSize(): number {
    const { top, bottom, zoom } = o.game.overlayView().camera as OrthographicCamera;
    return (o.game.canvasRect().height * zoom * o.game.avatarIdenticonDiameter()) / (top - bottom);
  }

  /** Where the way in begins, and where the way out ends. */
  function doorstep(): Point {
    const at = via ? picture(via, o.self()) : null;
    if (at) return inWindow(at);
    const self = o.game.getSelfPosition();
    return inWindow(self && { ...self, y: self.y + o.game.avatarIdenticonDiameter() / 2 });
  }

  function closePanel(): void {
    if (!panel) return;
    panel.destroy();
    panel = null;
    o.needsRoom(false);
  }

  const playing = (): boolean => place !== null || (state?.me != null && (state.phase === "starting" || state.phase === "playing"));

  async function close(): Promise<void> {
    // They can come back whenever they like, and what they have got stays: nothing to ask.
    if (place) {
      // It draws back at once. Should the server say no, the next state of the game opens it again.
      world?.drawBack();
      return void call("game.leave");
    }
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

  /** Into the world of a game, into another hall of it, or back into it after a lost connection. */
  function setPlace(p: PlaceState): void {
    closePanel();
    state = null;
    place = p;
    showWorld(p, entry(p.addonId));
  }

  function placeNews(n: PlaceNews): void {
    if (place?.gameId === n.gameId) world?.news(n);
  }

  function setAway(s: AwayState | undefined): void {
    playingNow = s?.playing ?? {};
    away.sync((s?.people ?? []).filter((p) => entry(p.addonId)));
    boards = s?.boards ?? [];
    banners.sync(boards);
  }

  function showWorld(s: PlaceState, addon: AddonListEntry | undefined): void {
    if (world?.belongsTo(s.gameId)) return world.update(s);
    // It is here once the list of the room has come.
    if (!addon) return;
    world?.destroy();
    o.sound.elsewhere(true);
    const mine = (world = new GameWorld(
      o.parent,
      { ...addon, version: s.version },
      {
        lang: getLocale,
        call,
        close,
        picture: identiconDataUrl,
        frameOrigins: o.frameOrigins,
        volume: o.volume,
        home: doorstep,
        shown: backAtBanner,
        landed: outOfBanner,
        done: () => {
          mine.destroy();
          if (world === mine) world = null;
        },
      },
      s,
      isGameWorldRoomId(o.game.getRoomId()) ? null : wayIn()
    ));
  }

  const wayIn = (): WayIn => ({ from: doorstep, inMs: via ? Math.max(0, inPictureAt + RINGS_MS - performance.now()) : 0, seen: via ? banners.seen(via) : null });

  /** The room with the banner shows again, and they are about to come out of it. */
  function backAtBanner(): void {
    const middle = via ? banners.entry(via, null) : null;
    if (!middle) return void (via = "");
    leaps.hide(o.self(), () => picture(via, o.self()), true);
    closeUp.on(() => middle.clone(), CLOSE_TILES, 0);
  }

  function outOfBanner(): void {
    if (via) leapOut(via, o.self());
    closeUp.off(900);
    via = "";
  }

  const covers = (): boolean => world !== null || door !== null;

  /** Into the room of a game, or out of it. */
  function through(way: Way): void {
    const mine = (door = new HallDoor(
      o.parent,
      {
        home: doorstep,
        arrived: () => {
          leaps.hide(o.self(), () => null, true);
          via = "";
        },
        spot: () => {
          const there = o.landing();
          if (there !== null) return there;
          const at = o.game.getAvatarWorldPosition(o.self());
          return at && { ...inWindow({ ...at, y: at.y + o.game.avatarIdenticonDiameter() / 2 }), size: avatarSize() };
        },
        down: () => leaps.land(o.self()),
        shown: backAtBanner,
        landed: outOfBanner,
        done: () => {
          mine.destroy();
          if (door === mine) door = null;
        },
      },
      way
    ));
  }

  /** The room as it is in the window now, with what lies over it. */
  function still(over: HTMLCanvasElement | null): HTMLElement {
    const out = el("div", "game-world__still");
    const add = (picture: HTMLCanvasElement | null, at: DOMRect): void => {
      const copy = document.createElement("canvas");
      const g = picture && copy.getContext("2d");
      if (!g) return;
      copy.width = picture.width;
      copy.height = picture.height;
      g.drawImage(picture, 0, 0);
      Object.assign(copy.style, { left: `${at.left}px`, top: `${at.top}px`, width: `${at.width}px`, height: `${at.height}px` });
      out.append(copy);
    };
    add(o.game.captureStill(), o.game.canvasRect());
    if (over) add(over, over.getBoundingClientRect());
    return out;
  }

  /** `comes`: another room is on its way. Otherwise the one under the curtain is the right one. */
  function leaveWorld(comes: boolean): void {
    if (!world) return;
    o.sound.elsewhere(false);
    world.leave(comes);
  }

  function sounds(before: GameState | null, next: GameState): void {
    if (next.phase === "starting" && next.me) o.sound.countdown(next.msLeft);
    if (next.game && before?.game && next.game.turn !== before.game.turn && next.game.last) o.sound.move();
    if (next.phase === "result" && before?.phase === "playing" && next.me && next.result?.winners.includes(next.me)) o.sound.win();
  }

  function gone(gameId: string, why: string): void {
    if (place?.gameId === gameId) {
      place = null;
      if (why === "stopped") o.notice(t("games.stopped"));
      return leaveWorld(isGameWorldRoomId(o.game.getRoomId()));
    }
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
      leaps.clear();
      closeUp.dispose();
      if (!state) closePanel();
      list = w?.list ?? [];
      games = w?.games ?? [];
      setAway(w?.away);
      for (const s of w?.shows ?? []) void show(s);
      for (const finish of [...answers.values()]) finish("not-now");
      if (state && state.gameId !== w?.mine) {
        const lost = state.me !== null && state.phase !== "inviting" && state.phase !== "result";
        state = null;
        closePanel();
        if (lost) o.notice(t("games.stopped"));
      }
      if (place && place.gameId !== w?.mine) {
        place = null;
        leaveWorld(true);
        o.notice(t("games.stopped"));
      }
      // The state can be here before the list: after a reload of the page.
      if (place && !world) showWorld(place, entry(place.addonId));
    },

    /** The window is covered: a room can change under it, without any effect of its own. */
    covers,
    msUntilCovered: (): number => Math.max(world?.msUntilClosed() ?? 0, door?.msUntilClosed() ?? 0),
    /** Nothing of the room can be seen, and for a while. */
    hidesRoom: (): boolean => world?.hidesRoom() ?? false,
    /** The room this player came to is whole. */
    roomShown: (roomId: string): void => {
      world?.roomShown(isGameWorldRoomId(roomId));
      door?.roomShown(isHallRunRoom(roomId));
    },

    /** Out of the room of a game, back through the banner they came in by. `over`: what lies over the room. */
    outOf(banner: string, over: HTMLCanvasElement | null): void {
      if (covers()) return;
      via = banner;
      through({ still: still(over) });
    },
    /** Games of the Experience Hall that are open to this player. */
    setHallGames(games: readonly string[]): void {
      hallGames = games.map(hallBannerId);
      banners.sync();
    },

    handle(msg: GamesMsg): void {
      if (msg.type === "addonNews") return placeNews(msg);
      if (msg.type === "addonHop") {
        banners.hop(msg);
        return away.hop(msg);
      }
      if (msg.type === "addonLeap") return leapt(msg);
      if (msg.type === "addonPlace") return setPlace(msg);
      if (msg.type === "addonState") return takeState(msg);
      if (msg.type === "addonGone") return gone(msg.gameId, msg.why);
      if (msg.type === "addonResult") return answers.get(msg.seq)?.(msg.ok ? null : (msg.reason ?? "not-now"));
      if (msg.type === "addonRoom") games = msg.games;
      else if (msg.type === "addonList") {
        list = msg.addons;
        banners.sync();
      }
      else if (msg.type === "addonAway") setAway(msg);
      else void show(msg);
      o.game.requestRenderFor(100);
    },

    /** The banner this player stands at. `above`: that is where it is on the screen, from them. */
    banner(): { id: string; above: boolean } | null {
      const self = o.game.getSelfPosition();
      const at = playing() || covers() || leaps.busy(o.self()) ? null : banners.at(self);
      if (!at) return null;
      const middle = banners.entry(at.id, null);
      // Compared on the floor: from behind, they stand further up.
      const [there, here] = [middle, self].map((p) => p && self && o.game.getWorldScreenPosition(p.x, self.y, p.z));
      return { id: at.id, above: !!there && !!here && there.y < here.y };
    },
    enterBanner: (id: string): void => void enterBanner(id),
    /** What can be behind a banner. */
    behindBanners: () => [...list.filter((a) => a.most !== undefined).map((a) => a.id), ...hallGames.filter((id) => hallBanner(id))].map((id) => ({ id, icon: behind(id)!.icon, title: title(id) })),

    /** Entries for the Games Wheel. */
    startable: () => list.map((a) => ({ id: a.id, icon: a.icon, title: title(a.id), world: a.most !== undefined, playing: playingNow[a.id] ?? 0 })),
    /** Into a world they go at once, everything else begins with an invitation. */
    start: (addonId: string): void => void ask(entry(addonId)?.most ? "place.enter" : "invite.open", { addonId }),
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
        if (at && icon) {
          out.push({
            kind: "community",
            address,
            isSelf: address === self,
            party: [],
            joined: false,
            ...at,
            community: { mode: kind, gameId, icon, title: title(addonId), note, noteAddress },
          });
        }
      };
      for (const g of games) {
        if (g.gameId === state?.gameId || !g.players[0]) continue;
        if (g.phase !== "inviting") add("watch", g.gameId, g.addonId, g.players[0]);
        // Someone who plays cannot accept.
        else if (!playing()) add("open", g.gameId, g.addonId, g.players[0]);
      }
      // Whoever is up there jumps where they stood, and one tap goes along.
      if (!playing()) {
        const first = away.first();
        const addon = first && entry(first.addonId);
        const at = first && away.cardAnchor(first.address);
        if (addon && at) {
          const count = playingNow[first.addonId] ?? 1;
          out.push({ kind: "community", address: first.address, isSelf: false, party: [], joined: false, ...at, community: { mode: "place", gameId: first.addonId, icon: addon.icon, title: title(first.addonId), note: t("games.playingNow", { count }), noteAddress: "" } });
        }
      }
      if (state?.phase === "inviting") {
        const from = state.seats[0]!;
        if (state.me) add("open", state.gameId, state.addonId, from.address, state.asked ? t("games.waitingFor", { name: state.asked.name }) : t("gameCall.waiting"), state.asked?.address);
        else add("asked", state.gameId, state.addonId, from.address, t("games.asksYou", { name: from.name }), from.address);
      }
      return out;
    },

    onCard(action: GameCallAction, gameId: string): void {
      if (action === "enter") return void ask("place.enter", { addonId: gameId });
      const fn = { accept: "invite.accept", decline: "invite.decline", cancel: "invite.cancel", watch: "game.watch" }[action as string];
      if (fn) void ask(fn, undefined, gameId);
    },

    dispose(): void {
      unhookWay();
      window.removeEventListener("pointerdown", stay, true);
      window.removeEventListener("keydown", stay, true);
      closePanel();
      world?.destroy();
      door?.destroy();
      world = door = null;
      o.game.setGameBannerDrawer(null);
      leaps.dispose();
      closeUp.dispose();
      banners.dispose();
      away.dispose();
      dropAll();
    },
  };
}
