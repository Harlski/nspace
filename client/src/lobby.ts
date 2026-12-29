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
import { consumeGameReturnResume, markGameReturnResume } from "./game/gameReturnResume.js";
import { CHAMBER_ROOM_ID } from "./game/roomLayouts.js";
import { closeEntrySocket, openEntrySocket } from "./net/entrySocket.js";
import type { LoginScene } from "./ui/loginScene.js";
import { mountMainMenu } from "./ui/mainMenu.js";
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
/** The Hub behind the login card; kept while the card is redrawn (forgetting an account). */
let loginScene: LoginScene | null = null;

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

export function openMainMenu(notice?: string): void {
  unlockScreenOrientation();
  enableMobileBrowserPlayLayout();
  syncPayTouchDebug(lobbyTouchDebugHooks);
  const app = document.getElementById("app");
  if (!app) return;
  const cachedEntries = listCachedSessions();
  const menuCachedEntries = cachedEntries.slice(0, MAIN_MENU_MAX_CACHED_ACCOUNTS);
  unmountMainMenu?.();
  unmountMainMenu = mountMainMenu({
    app,
    cachedSessions: menuCachedEntries.map((entry) => ({
      address: entry.address,
      token: entry.token,
      updatedAt: entry.updatedAt,
      expiresAtMs: getTokenExpiryMs(entry.token),
      isExpired: isTokenExpired(entry.token),
      nimiqPay: entry.nimiqPay === true || undefined,
    })),
    devBypass: import.meta.env.VITE_DEV_AUTH_BYPASS === "1",
    notice,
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
      await enterGame(c.token, c.address, np, { newPlayer: gate === "saved" });
    },
    onLoggedIn: async (token, address, nimiqPay, usernamePrompt, needsTutorial) => {
      saveCachedSession(token, address, nimiqPay);
      const gate = await runUsernamePromptGate(token, address, usernamePrompt);
      if (gate === "blocked") return;
      await enterGame(token, address, nimiqPay, {
        freshSignIn: true,
        needsTutorial: needsTutorial === true,
        newPlayer: gate === "saved",
      });
    },
    onLogout: (address) => {
      closeEntrySocket();
      if (address) removeCachedSession(address);
      else clearCachedSession();
      openMainMenu();
    },
  });
  setRefreshPlace("menu", { engaged: notice !== undefined });
  if (game) {
    showHubBehindCard(game);
    return;
  }
  // The card stays usable without the game; Enter tells the player when it is missing.
  void afterPaint()
    .then(loadGame)
    .then(showHubBehindCard, (e: unknown) => console.warn("[lobby] game not loaded", e));
}

function showHubBehindCard({ mountLoginScene }: GameModule): void {
  // The player may already be on the way in.
  if (!unmountMainMenu) return;
  loginScene ??= mountLoginScene();
  document.querySelector("#app .main-menu__scene-host")?.append(loginScene.el);
  document
    .querySelector("#app > .main-menu")
    ?.classList.toggle("main-menu--scene", loginScene.shows(CHAMBER_ROOM_ID));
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
  const scene = loginScene ?? mountLoginScene();
  loginScene = null;
  const curtain = raiseEnterCurtain({
    menu: unmount ? document.querySelector<HTMLElement>("#app > .main-menu") : null,
    scene,
    onGone: () => unmount?.(),
  });
  // Starting the game blocks for a moment: let the card begin to leave first.
  void afterPaint().then(() => startGame(token, address, nimiqPay, opts, curtain));
}
