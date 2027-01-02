import { t } from "@nspace/i18n";
import {
  clearCachedSession,
  getTokenExpiryMs,
  isTokenExpired,
  listCachedSessions,
  removeCachedSession,
  saveCachedSession,
} from "./auth/session.js";
import {
  askUsernameStatusAhead,
  runUsernamePromptGate,
  usernameStatusAhead,
} from "./auth/usernamePromptGate.js";
import { reportMissingChunk, setRefreshPlace } from "./clientRefresh/index.js";
import { rememberAccountName } from "./auth/accountNames.js";
import { consumeGameReturnResume, markGameReturnResume } from "./game/gameReturnResume.js";
import { CHAMBER_ROOM_ID } from "./game/roomLayouts.js";
import type { FirstGameId } from "./guest/table.js";
import type { mountFirstGame } from "./guest/firstGame.js";
import { mountGuestFront } from "./guest/front.js";
import { ARCADE_ROOM_ID, arcadeOpenTo, askGuestStatus, forgetGuest, GuestRefusedError, guestSessionRuns, isArcadeGuest, knowsTerms, savedGuest, startGuest, wantsGuest, type Guest } from "./guest/session.js";
import { keepStartPlace, startPlace, type StartPlace } from "./startPlace.js";
import { closeEntrySocket, openEntrySocket } from "./net/entrySocket.js";
import type { LoginScene } from "./ui/loginScene.js";
import { isNimiqPayMiniApp } from "./auth/nimiq.js";
import { mountMainMenu } from "./ui/mainMenu.js";
import { gameLinkAsked } from "./invite/gameLink.js";
import { coverUntilThere } from "./post/cover.js";
import { inPost, seen } from "./post/inPost.js";
import { enableMobileBrowserPlayLayout } from "./ui/mobileBrowserPlay.js";
import {
  defaultForceUnfreezeExtras,
  syncPayTouchDebug,
  type PayTouchDebugHooks,
} from "./ui/payTouchDebug.js";
import {
  isNimiqPayWebViewHost,
  isPseudoFullscreenActive,
  unlockScreenOrientation,
} from "./ui/pseudoFullscreen.js";

/**
 * The login screen, and the way from there into the game. The game is a download of its own
 * (`main.ts`: Three.js, the rooms, the HUD) that starts once the login card is on screen. Nothing
 * here may import it, or the card has to wait for all of it again.
 */
type GameModule = typeof import("./main.js");

let game: GameModule | null = null;
let gameLoading: Promise<GameModule> | null = null;
let gameFailed = false;

export function loadGame(): Promise<GameModule> {
  // The Hub behind the card is not shown before its sky is there, and the curtain waits for the
  // Hub. Asked for later, this small file ends up behind the images of the first room.
  if (!gameLoading) void import("./dayNight/layer.js").catch(() => {});
  gameLoading ??= import("./main.js").then(
    (m) => (game = m),
    (e: unknown) => {
      gameFailed = true;
      throw e;
    }
  );
  return gameLoading;
}

export const lobbyTouchDebugHooks: PayTouchDebugHooks = {
  getSnapshot: () => ({
    game: null,
    actionWheelOpen: null,
    route: location.pathname,
    pseudoFs: isPseudoFullscreenActive(),
    payHost: isNimiqPayWebViewHost(),
  }),
  onForceUnfreeze: () => {
    defaultForceUnfreezeExtras();
  },
};

/** Lobby reconnect list: cap rows (`saveCachedSession` keeps newest first). */
const MAIN_MENU_MAX_CACHED_ACCOUNTS = 4;

let unmountMainMenu: (() => void) | null = null;
/** The room behind the card; kept while the card is redrawn (forgetting an account). */
let loginScene: LoginScene | null = null;
/** Which one that is: the Hub behind the login card, the Arcade behind the one for guests. */
let sceneRoom = CHAMBER_ROOM_ID;
/** The first game of somebody new lies over it. */
let sceneCovered = false;
/** Counts what is asked for on the front page: a late answer does not replace a newer card. */
let front = 0;

export function waitForPaintFrames(count = 2): Promise<void> {
  return new Promise((resolve) => {
    let painted = 0;
    const step = (): void => {
      painted += 1;
      if (painted >= count) resolve();
      else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

/** Once what was just drawn is on screen. No frames come while the tab is hidden. */
function afterPaint(): Promise<void> {
  return Promise.race([waitForPaintFrames(2), new Promise<void>((r) => setTimeout(r, 150))]);
}

/** The page before a card is on it, or while the game is on its way. */
export function showBackdrop(): void {
  const app = document.getElementById("app");
  if (app) app.innerHTML = `<div class="main-menu"><div class="main-menu__backdrop"></div></div>`;
}

/** Playing without an account is only offered where nothing else was asked for, and never inside Nimiq Pay, which has the account. */
const guestsCouldCome = (): boolean =>
  !isNimiqPayMiniApp() && (wantsGuest() || (location.pathname === "/" && !["room", "stream"].some((k) => new URLSearchParams(location.search).has(k))));

/** They came with a link to somebody's game, and are brought there once they are in. */
const invited = (): string | undefined => (gameLinkAsked() ? t("hall.link.front") : undefined);

/**
 * What nimiq.space opens with. Somebody without an account gets straight to the game: a card with one button the first
 * time, and nothing at all after that. Whoever has an account here gets the login card.
 */
export async function openFront(notice?: string): Promise<void> {
  if (inPost()) return openPostFront(notice);
  if (!guestsCouldCome() || (listCachedSessions().length > 0 && !wantsGuest())) return openMainMenu(notice);
  const mine = ++front;
  if (!document.querySelector("#app .main-menu")) showBackdrop();
  // Either card needs it, and so does whoever goes straight in.
  loadGame().catch(() => {});
  const status = await askGuestStatus();
  if (mine !== front) return;
  if (!status.open) return openMainMenu(notice);
  const known = savedGuest();
  const you = known ?? status.you;
  if (status.full || !you) return openMainMenu(notice ?? (status.full ? t("guest.full") : undefined));
  if (notice === undefined && known && knowsTerms(known)) {
    try {
      return await enterAsGuest(known);
    } catch (e) {
      notice = e instanceof Error ? e.message : undefined;
    }
  }
  openGuestFront(you, notice, status.first);
}

/** In a post on X there is only the Arcade. An account, and everything else, is on the page itself. */
async function openPostFront(notice?: string): Promise<void> {
  const mine = ++front;
  if (!document.querySelector("#app .main-menu")) {
    showBackdrop();
    coverUntilThere();
  }
  loadGame().catch(() => {});
  // They may have scrolled on. A place in the Arcade is for somebody who looks at it.
  const [status] = await Promise.all([askGuestStatus(), seen()]);
  if (mine !== front) return;
  const known = savedGuest();
  const you = known ?? status.you;
  if (!status.open || status.full || !you) return openGuestFront(null, t(status.full ? "post.full" : "post.closed"));
  if (notice === undefined && known && knowsTerms(known)) {
    try {
      return await enterAsGuest(known);
    } catch (e) {
      notice = e instanceof Error ? e.message : undefined;
    }
  }
  openGuestFront(you, notice);
}

/** `you`: nobody while there is no place for them. `first`: the games that somebody new plays before they see the Arcade. */
function openGuestFront(you: Guest | null, notice?: string, first?: string[]): void {
  const app = document.getElementById("app");
  if (!app) return;
  front++;
  sceneCovered = false;
  unlockScreenOrientation();
  enableMobileBrowserPlayLayout();
  syncPayTouchDebug(lobbyTouchDebugHooks);
  unmountMainMenu?.();
  unmountMainMenu = mountGuestFront({
    app,
    you,
    notice: notice || invited(),
    // Without a place: it may be different by now.
    onPlay: () => (you ? enterAsGuest(you) : openFront()),
    onSignIn: () => openMainMenu(),
    // Whoever comes with a link wants to get to somebody, and whoever was here before knows the games.
    ...(you && first && !notice && !inPost() && !gameLinkAsked() && !knowsTerms(you) && {
      first: async (host: HTMLElement, free: Parameters<typeof mountFirstGame>[0]["free"]) => (await import("./guest/firstGame.js")).mountFirstGame({ host, ids: first as FirstGameId[], me: you.address, free }),
      onFirst: (covers: boolean) => {
        sceneCovered = covers;
        if (loginScene) loginScene.covered = covers;
      },
    }),
  });
  setRefreshPlace("menu", { engaged: notice !== undefined });
  showRoomBehindCard(ARCADE_ROOM_ID);
}

/** Rejects, with a text for the player, when it does not work. */
async function enterAsGuest(as: Guest): Promise<void> {
  let guest = as;
  if (!knowsTerms(as) || !guestSessionRuns(as)) {
    try {
      guest = await startGuest(as);
    } catch (e) {
      const why = e instanceof GuestRefusedError ? e.why : "offline";
      // The page is older than the terms: the new one has them.
      if (why === "terms") forgetGuest();
      throw new Error(t(why === "full" ? "guest.full" : why === "closed" ? "guest.closed" : why === "terms" ? "clientRefresh.soon" : "mainMenu.loadFailed"));
    }
  }
  await enterGame(guest.token, guest.address, false, { initialRoomId: ARCADE_ROOM_ID });
}

export function openMainMenu(notice?: string): void {
  if (inPost()) return void openPostFront(notice ?? "");
  unlockScreenOrientation();
  enableMobileBrowserPlayLayout();
  syncPayTouchDebug(lobbyTouchDebugHooks);
  const app = document.getElementById("app");
  if (!app) return;
  const mine = ++front;
  const cachedEntries = listCachedSessions();
  const menuCachedEntries = cachedEntries.slice(0, MAIN_MENU_MAX_CACHED_ACCOUNTS);
  unmountMainMenu?.();
  let offerGuest: ((play: () => void) => void) | null = null;
  let offerStart: ((from: StartPlace) => void) | null = null;
  /** Set once they can choose. */
  let start: StartPlace | undefined;
  unmountMainMenu = mountMainMenu({
    app,
    canOfferGuest: (show) => (offerGuest = show),
    canOfferStart: (show) => (offerStart = show),
    onStart: (place) => {
      start = place;
      keepStartPlace(place);
      showRoomBehindCard(place === "arcade" ? ARCADE_ROOM_ID : CHAMBER_ROOM_ID);
    },
    cachedSessions: menuCachedEntries.map((entry) => ({
      address: entry.address,
      token: entry.token,
      updatedAt: entry.updatedAt,
      expiresAtMs: getTokenExpiryMs(entry.token),
      isExpired: isTokenExpired(entry.token),
      nimiqPay: entry.nimiqPay === true || undefined,
    })),
    devBypass: import.meta.env.VITE_DEV_AUTH_BYPASS === "1",
    notice: notice || invited(),
    // Enter comes next. What it needs from the server is then already here.
    onPicked: (token) => {
      openEntrySocket(token);
      askUsernameStatusAhead(token);
    },
    onReconnect: async (address) => {
      const c = listCachedSessions().find((e) => e.address === address);
      if (!c || isTokenExpired(c.token)) {
        // Signed out in another tab, or run out a moment ago: show the card as it is now.
        closeEntrySocket();
        openMainMenu();
        return;
      }
      const np = c.nimiqPay === true;
      saveCachedSession(c.token, c.address, np);
      openEntrySocket(c.token);
      const asked = await usernameStatusAhead(c.token);
      const gate = await runUsernamePromptGate(c.token, c.address, asked);
      if (gate === "blocked") return closeEntrySocket();
      await enterGame(c.token, c.address, np, { newPlayer: gate === "saved", start });
    },
    onLoggedIn: async (token, address, nimiqPay, usernamePrompt, needsTutorial) => {
      saveCachedSession(token, address, nimiqPay);
      const gate = await runUsernamePromptGate(token, address, usernamePrompt);
      if (gate === "blocked") return;
      await enterGame(token, address, nimiqPay, {
        freshSignIn: true,
        needsTutorial: needsTutorial === true,
        newPlayer: gate === "saved",
        ...(needsTutorial ? {} : { start }),
      });
    },
    onLogout: (address) => {
      closeEntrySocket();
      if (address) {
        removeCachedSession(address);
        rememberAccountName(address, null);
      }
      else clearCachedSession();
      openMainMenu();
    },
  });
  setRefreshPlace("menu", { engaged: notice !== undefined });
  if (guestsCouldCome()) {
    void askGuestStatus().then((status) => {
      const you = savedGuest() ?? status.you;
      if (mine === front && status.open && !status.full && you) offerGuest?.(() => openGuestFront(you, undefined, status.first));
    });
  }
  // Whoever was here before can begin in the Arcade. The Hub is on the screen until it is known that it is open.
  if (menuCachedEntries.length > 0 && !new URLSearchParams(location.search).has("room")) {
    void arcadeOpenTo(menuCachedEntries.find((e) => !isTokenExpired(e.token))?.token).then((open) => {
      if (mine !== front || !open || !unmountMainMenu) return;
      start = startPlace();
      offerStart?.(start);
      if (start === "arcade") showRoomBehindCard(ARCADE_ROOM_ID);
    });
  }
  showRoomBehindCard(CHAMBER_ROOM_ID);
}

/** The card stays usable without the game; its button tells the player when it is missing. */
function showRoomBehindCard(room: string): void {
  if (sceneRoom !== room) {
    loginScene?.dispose();
    loginScene = null;
  }
  sceneRoom = room;
  const show = ({ mountLoginScene }: GameModule): void => {
    // The player may already be on the way in, or at the other card.
    if (!unmountMainMenu || sceneRoom !== room) return;
    loginScene ??= mountLoginScene(room);
    loginScene.covered = sceneCovered;
    document.querySelector("#app .main-menu__scene-host")?.append(loginScene.el);
    document.querySelector("#app > .main-menu")?.classList.toggle("main-menu--scene", loginScene.shows(room));
  };
  if (game) return show(game);
  void afterPaint()
    .then(loadGame)
    .then(show, (e: unknown) => console.warn("[lobby] game not loaded", e));
}

function setMenuNotice(text: string): void {
  const el = document.getElementById("main-menu-notice");
  if (!el) return;
  el.textContent = text;
  el.hidden = text === "";
}

async function pageIsReachable(): Promise<boolean> {
  try {
    return (await fetch(location.href, { cache: "no-store" })).ok;
  } catch {
    return false;
  }
}

/**
 * Enter was pressed and the game is not here yet, or could not be loaded.
 *
 * A browser may remember that a file failed to load for as long as the page lives, so the way to
 * try again is a new page. The marker makes that page go straight into the game, also when it is
 * the player or `clientRefresh` who reloads.
 */
async function waitForGame(address: string): Promise<GameModule> {
  markGameReturnResume(address);
  if (gameFailed && (await pageIsReachable())) {
    location.reload();
    return new Promise(() => {});
  }
  setMenuNotice(t("mainMenu.loadingGame"));
  try {
    const loaded = await loadGame();
    consumeGameReturnResume();
    return loaded;
  } catch {
    closeEntrySocket();
    // After a release the old files are gone, and the page is about to move to the new ones.
    const newer = await reportMissingChunk();
    throw new Error(t(newer ? "clientRefresh.soon" : "mainMenu.loadFailed"));
  } finally {
    setMenuNotice("");
  }
}

export type EnterGameOptions = {
  initialRoomId?: string;
  inviteLinkSlug?: string;
  freshSignIn?: boolean;
  needsTutorial?: boolean;
  /** This wallet has only just picked its first name. */
  newPlayer?: boolean;
  /** Where they chose to begin. */
  start?: StartPlace;
  /** They signed in over the game: they go on where this guest stood. `scene`: with that room on screen the whole time. */
  stay?: { guest: string; /** The session of that guest: with it they keep their place in a game that is about to begin. */ token: string; scene: LoginScene | null };
};

/** Rejects, with a text for the player, when the game cannot be loaded. */
export async function enterGame(
  token: string,
  address: string,
  nimiqPay?: boolean,
  opts?: EnterGameOptions
): Promise<void> {
  openEntrySocket(token);
  const { mountLoginScene, raiseEnterCurtain, startGame } = game ?? (await waitForGame(address));
  // A long download may have outlasted it.
  openEntrySocket(token);
  setRefreshPlace("entering");
  const unmount = unmountMainMenu;
  unmountMainMenu = null;
  const room = isArcadeGuest(address) || opts?.stay || opts?.start === "arcade" ? ARCADE_ROOM_ID : CHAMBER_ROOM_ID;
  const scene = opts?.stay?.scene ?? loginScene ?? mountLoginScene(room);
  loginScene = null;
  const curtain = raiseEnterCurtain({
    menu: unmount ? document.querySelector<HTMLElement>("#app > .main-menu") : null,
    scene,
    onGone: () => unmount?.(),
  });
  // Starting the game blocks for a moment: let the card begin to leave first.
  void afterPaint().then(() => startGame(token, address, nimiqPay, opts, curtain));
}
