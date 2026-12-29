/**
 * What the game page starts with: picks the page for this address. Keep it small, because nothing
 * is on screen before it has arrived; the game itself comes later (`lobby.ts`).
 */
import "./nimiqStyleShell.js";
// Part of the game, but it has to stay before style.css, which wins where both set the same.
import "./ui/hudBar.css";
import "./style.css";
import "./ui/window.css";
import { t } from "@nspace/i18n";
import { parseAuthQrTicketFromPath } from "./auth/qrPayLoginApi.js";
import { mountQrPayLoginPhonePage } from "./auth/qrPayLoginPhone.js";
import { isTokenExpired, listCachedSessions, loadCachedSession } from "./auth/session.js";
import { runUsernamePromptGate } from "./auth/usernamePromptGate.js";
import { setRefreshPlace } from "./clientRefresh/index.js";
import { consumeGameReturnResume } from "./game/gameReturnResume.js";
import { noteGoldLink } from "./goldRoom/link.js";
import { loadClientI18n } from "./i18n/bootstrap.js";
import { parseJoinSlugFromPath } from "./invite/api.js";
import { mountJoinGate } from "./invite/joinGate.js";
import { mountGuestPlaySpaceClosedOnboarding } from "./invite/walletOnboarding.js";
import { enterGame, loadGame, lobbyTouchDebugHooks, openMainMenu } from "./lobby.js";
import { closeEntrySocket, openEntrySocket } from "./net/entrySocket.js";
import { enableMobileBrowserPlayLayout } from "./ui/mobileBrowserPlay.js";
import { syncPayTouchDebug } from "./ui/payTouchDebug.js";
import {
  enableNimiqPayViewportLayout,
  initNimiqPayDevEmulation,
  unlockScreenOrientation,
  waitForNimiqPayWebViewHost,
} from "./ui/pseudoFullscreen.js";
import { WORLDCUP_ENABLED as WORLDCUP_ENABLED_CLIENT } from "./worldcup/config.js";

/** Start on the game right away: this page leads straight into it. */
function preloadGame(): void {
  // Whoever enters the game asks again, and deals with a failure.
  loadGame().catch(() => {});
}

function isPatchnotesPath(): boolean {
  const p = (typeof location !== "undefined" ? location.pathname : "/").replace(/\/$/, "") || "/";
  return p === "/patchnotes";
}

function isJoinInvitePath(): boolean {
  return parseJoinSlugFromPath(location.pathname) !== null;
}

function isAuthQrLoginPath(): boolean {
  return parseAuthQrTicketFromPath(location.pathname) !== null;
}

function bootstrapAuthQrLogin(): void {
  const ticketId = parseAuthQrTicketFromPath(location.pathname);
  const app = document.getElementById("app");
  if (!ticketId || !app) {
    openMainMenu();
    return;
  }
  mountQrPayLoginPhonePage(app, ticketId);
}

async function bootstrapJoinInvite(): Promise<boolean> {
  const slug = parseJoinSlugFromPath(location.pathname);
  if (!slug || !WORLDCUP_ENABLED_CLIENT) return false;
  const app = document.getElementById("app");
  if (!app) return false;
  try {
    const waitForGate = mountJoinGate(app, slug);
    preloadGame();
    const result = await waitForGate();
    if (!result.ok) {
      mountGuestPlaySpaceClosedOnboarding(app, {
        title: "Cannot join",
        message: result.error,
        onWebWallet: () => openMainMenu(),
      });
      return true;
    }
    const hint = app.querySelector(".join-gate__hint");
    if (hint) hint.textContent = t("mainMenu.loadingGame");
    try {
      await loadGame();
    } catch {
      // The address is still the invite: loading the page again starts over.
      mountGuestPlaySpaceClosedOnboarding(app, {
        title: "Cannot join",
        message: t("mainMenu.loadFailed"),
        onWebWallet: () => openMainMenu(),
      });
      return true;
    }
    history.replaceState(null, "", "/");
    await enterGame(result.token, result.address, result.nimiqPay, {
      initialRoomId: result.lobbyRoomId,
      inviteLinkSlug: slug,
      freshSignIn: true,
    });
    return true;
  } catch (e) {
    const code = e instanceof Error ? e.message : "join_failed";
    const message =
      code === "expired"
        ? "This invite has expired - ask the host for a new link."
        : code === "full"
          ? "This play space is full."
          : code === "closed"
            ? "This play space has closed."
            : "This invite link has expired or is no longer valid.";
    mountGuestPlaySpaceClosedOnboarding(app, {
      title: "Cannot join",
      message,
      onWebWallet: () => openMainMenu(),
    });
    return true;
  }
}

async function main(): Promise<void> {
  // Safari on iOS shows the pressed look (`:active`) only on a page that listens for touches.
  document.addEventListener("touchstart", () => {}, { passive: true });
  await loadClientI18n();
  initNimiqPayDevEmulation();
  enableNimiqPayViewportLayout();
  enableMobileBrowserPlayLayout();
  syncPayTouchDebug(lobbyTouchDebugHooks);
  const app = document.getElementById("app");
  if (isPatchnotesPath()) {
    document.title = "Patch notes - Nimiq Space";
    const { mountPatchnotesPage } = await import("./patchnotes/mountPatchnotesPage.js");
    if (app) mountPatchnotesPage(app);
    return;
  }
  document.title = "Nimiq Space";
  noteGoldLink(location.pathname);
  if (isAuthQrLoginPath()) {
    bootstrapAuthQrLogin();
    return;
  }
  if (app && location.pathname.startsWith("/pay/")) {
    const page = await import("./cosmetics/shaperPhonePay.js");
    const target = page.parsePhonePayPath(location.pathname);
    if (target) {
      page.mountPhonePayPage(app, target);
      return;
    }
  }
  if (isJoinInvitePath()) {
    void bootstrapJoinInvite();
    return;
  }
  void bootstrapMainMenuOrResume();
}

/** The login screen without its card, until the game is there to go into. */
function showBackdrop(): void {
  const app = document.getElementById("app");
  if (app) app.innerHTML = `<div class="main-menu"><div class="main-menu__backdrop"></div></div>`;
}

async function bootstrapMainMenuOrResume(): Promise<void> {
  const comingBack = consumeGameReturnResume();
  if (comingBack) {
    unlockScreenOrientation();
    const cached =
      comingBack.address === undefined
        ? loadCachedSession()
        : listCachedSessions().find((s) => s.address === comingBack.address);
    if (cached && !isTokenExpired(cached.token)) {
      showBackdrop();
      setRefreshPlace("entering");
      preloadGame();
    }
    if (comingBack.address === undefined || cached?.nimiqPay) await waitForNimiqPayWebViewHost();
    if (cached && !isTokenExpired(cached.token)) {
      openEntrySocket(cached.token);
      const gate = await runUsernamePromptGate(cached.token, cached.address);
      if (gate === "blocked") closeEntrySocket();
      else {
        try {
          await enterGame(cached.token, cached.address, cached.nimiqPay, {
            newPlayer: gate === "saved",
          });
        } catch (e) {
          openMainMenu(e instanceof Error ? e.message : undefined);
        }
        return;
      }
    }
  }
  openMainMenu();
}

/** Client `measure` addon: loaded only with `?measure` in the address. */
if (new URLSearchParams(location.search).has("measure")) {
  void import("./addons/measure.js").then((m) => Object.assign(window, { nspaceMeasure: m.startMeasure() }));
}

void main();
