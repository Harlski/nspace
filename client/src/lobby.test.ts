import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MainMenuOptions } from "./ui/mainMenu.js";

const WALLET = "NQ07 0000 0000 0000 0000 0000 0000 0000 0000";
const MARKER = "nspace_game_return_resume_v1";

const startGame = vi.fn();
const reportMissingChunk = vi.fn(async () => false);
const reload = vi.fn();
/** Settled by each test: when, and whether, the game arrives. */
let arrive: () => void;
let fail: () => void;
let menu: MainMenuOptions;

async function openLobby(): Promise<typeof import("./lobby.js")> {
  vi.resetModules();
  const chunk = new Promise<void>((resolve, reject) => {
    arrive = resolve;
    fail = () => reject(new Error("Failed to fetch dynamically imported module"));
  });
  chunk.catch(() => {});
  vi.doMock("./main.js", async () => {
    await chunk;
    const scene = { el: document.createElement("div"), shows: () => false };
    return { startGame, mountLoginScene: () => scene, raiseEnterCurtain: () => ({}) };
  });
  vi.doMock("./ui/mainMenu.js", () => ({
    mountMainMenu: (o: MainMenuOptions) => {
      menu = o;
      o.app.innerHTML = `<div class="main-menu"><p id="main-menu-notice" hidden></p></div>`;
      return () => {};
    },
  }));
  const session = { token: "token", address: WALLET, updatedAt: 1 };
  vi.doMock("./auth/session.js", () => ({
    listCachedSessions: () => [session],
    loadCachedSession: () => session,
    saveCachedSession: () => {},
    getTokenExpiryMs: () => null,
    isTokenExpired: () => false,
  }));
  vi.doMock("./auth/usernamePromptGate.js", () => ({ runUsernamePromptGate: async () => "ready" }));
  vi.doMock("./clientRefresh/index.js", () => ({ reportMissingChunk, setRefreshPlace: () => {} }));
  const lobby = await import("./lobby.js");
  lobby.openMainMenu();
  return lobby;
}

const notice = (): string => document.getElementById("main-menu-notice")!.textContent!;

describe("from the login card into the game", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    document.body.innerHTML = `<div id="app"></div>`;
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true })));
    vi.spyOn(location, "reload").mockImplementation(reload);
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("says so when Enter comes before the game, and then goes in", async () => {
    await openLobby();
    const entering = menu.onReconnect(WALLET);
    await vi.waitFor(() => expect(notice()).toBe("Loading the game…"));
    expect(startGame).not.toHaveBeenCalled();
    arrive();
    await entering;
    await vi.waitFor(() => expect(startGame).toHaveBeenCalledOnce());
    expect(startGame.mock.calls[0]![1]).toBe(WALLET);
    expect(notice()).toBe("");
    expect(sessionStorage.getItem(MARKER)).toBeNull();
  });

  it("tells the player when it cannot be loaded, and Enter then tries on a fresh page", async () => {
    await openLobby();
    const entering = menu.onReconnect(WALLET);
    fail();
    await expect(entering).rejects.toThrow(/could not be loaded/);
    expect(notice()).toBe("");

    vi.mocked(fetch).mockRejectedValueOnce(new Error("offline"));
    await expect(menu.onReconnect(WALLET)).rejects.toThrow(/could not be loaded/);
    expect(reload).not.toHaveBeenCalled();

    void menu.onReconnect(WALLET);
    await vi.waitFor(() => expect(reload).toHaveBeenCalledOnce());
    // The new page goes on as the same account.
    expect(JSON.parse(sessionStorage.getItem(MARKER)!).address).toBe(WALLET);
    expect(startGame).not.toHaveBeenCalled();
  });

  it("leaves the reload to clientRefresh when a new release took the files away", async () => {
    reportMissingChunk.mockResolvedValueOnce(true);
    await openLobby();
    const entering = menu.onReconnect(WALLET);
    fail();
    await expect(entering).rejects.toThrow(/New version/);
    expect(reload).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(MARKER)).not.toBeNull();
  });
});
