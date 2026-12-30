import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MainMenuOptions } from "./ui/mainMenu.js";

const WALLET = "NQ07 0000 0000 0000 0000 0000 0000 0000 0000";
const MARKER = "nspace_game_return_resume_v1";

const startGame = vi.fn();
const reportMissingChunk = vi.fn(async () => false);
const reload = vi.fn();
const openEntrySocket = vi.fn();
const closeEntrySocket = vi.fn();
const askUsernameStatusAhead = vi.fn();
const usernameGate = vi.fn(async (): Promise<string> => gate);
/** Settled by each test: when, and whether, the game arrives. */
let arrive: () => void;
let fail: () => void;
let menu: MainMenuOptions;
let gate: "ready" | "saved";
let expired = false;
let cards = 0;

async function openLobby(): Promise<typeof import("./lobby.js")> {
  vi.resetModules();
  const chunk = new Promise<void>((resolve, reject) => {
    arrive = resolve;
    fail = () => reject(new Error("Failed to fetch dynamically imported module"));
  });
  chunk.catch(() => {});
  vi.doMock("./main.js", async () => {
    await chunk;
    const scene = { el: document.createElement("div"), shows: () => false, dispose: () => {} };
    return { startGame, mountLoginScene: () => scene, raiseEnterCurtain: () => ({}) };
  });
  vi.doMock("./ui/mainMenu.js", () => ({
    mountMainMenu: (o: MainMenuOptions) => {
      menu = o;
      cards += 1;
      o.app.innerHTML = `<div class="main-menu"><p id="main-menu-notice" hidden></p></div>`;
      return () => {};
    },
  }));
  const session = { token: "token", address: WALLET, updatedAt: 1 };
  vi.doMock("./auth/session.js", () => ({
    listCachedSessions: () => [session],
    loadCachedSession: () => session,
    saveCachedSession: () => {},
    removeCachedSession: () => {},
    getTokenExpiryMs: () => null,
    isTokenExpired: () => expired,
  }));
  vi.doMock("./auth/usernamePromptGate.js", () => ({
    askUsernameStatusAhead,
    runUsernamePromptGate: usernameGate,
    usernameStatusAhead: async () => undefined,
  }));
  vi.doMock("./net/entrySocket.js", () => ({ closeEntrySocket, openEntrySocket }));
  vi.doMock("./clientRefresh/index.js", () => ({ reportMissingChunk, setRefreshPlace: () => {} }));
  const lobby = await import("./lobby.js");
  lobby.openMainMenu();
  return lobby;
}

const notice = (): string => document.getElementById("main-menu-notice")!.textContent!;

describe("from the login card into the game", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    gate = "ready";
    sessionStorage.clear();
    expired = false;
    cards = 0;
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

  it("tells the game when this wallet has just picked its first name", async () => {
    await openLobby();
    arrive();
    await menu.onLoggedIn("token", WALLET);
    await vi.waitFor(() => expect(startGame).toHaveBeenCalledTimes(1));
    gate = "saved";
    await menu.onLoggedIn("token", WALLET);
    await vi.waitFor(() => expect(startGame).toHaveBeenCalledTimes(2));
    expect(startGame.mock.calls.map((c) => c[3].newPlayer)).toEqual([false, true]);
  });

  it("begins where they chose to, and only when the Arcade is open", async () => {
    vi.mocked(fetch).mockImplementation(async () => new Response(JSON.stringify({ open: true, full: false })));
    await openLobby();
    const offered = vi.fn();
    menu.canOfferStart!(offered);
    arrive();
    await vi.waitFor(() => expect(offered).toHaveBeenCalledWith("hub"));
    menu.onStart!("arcade");
    await menu.onReconnect(WALLET);
    await vi.waitFor(() => expect(startGame).toHaveBeenCalledOnce());
    expect(startGame.mock.calls[0]![3].start).toBe("arcade");
    expect(localStorage.getItem("nspace_start_place")).toBe("arcade");

    vi.mocked(fetch).mockImplementation(async () => new Response(JSON.stringify({ open: false, full: false })));
    await openLobby();
    arrive();
    await menu.onReconnect(WALLET);
    await vi.waitFor(() => expect(startGame).toHaveBeenCalledTimes(2));
    expect(startGame.mock.calls[1]![3].start, "closed: it is not asked for").toBeUndefined();
  });

  it("tells the player when it cannot be loaded, and Enter then tries on a fresh page", async () => {
    await openLobby();
    const entering = menu.onReconnect(WALLET);
    expect(openEntrySocket).toHaveBeenCalledWith("token");
    expect(closeEntrySocket).not.toHaveBeenCalled();
    fail();
    await expect(entering).rejects.toThrow(/could not be loaded/);
    expect(closeEntrySocket).toHaveBeenCalled();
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

  it("connects and asks for the name as the account is picked", async () => {
    await openLobby();
    expect(openEntrySocket).not.toHaveBeenCalled();
    menu.onPicked("token");
    expect(openEntrySocket).toHaveBeenCalledWith("token");
    expect(askUsernameStatusAhead).toHaveBeenCalledWith("token");
    menu.onLogout(WALLET);
    expect(closeEntrySocket).toHaveBeenCalledOnce();
  });

  it("lets the connection go when the player does not choose a name", async () => {
    await openLobby();
    usernameGate.mockResolvedValueOnce("blocked");
    await menu.onReconnect(WALLET);
    expect(openEntrySocket).toHaveBeenCalledOnce();
    expect(closeEntrySocket).toHaveBeenCalledOnce();
    arrive();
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

  it("draws the card again when the login ran out, instead of doing nothing", async () => {
    await openLobby();
    expired = true;
    await menu.onReconnect(WALLET);
    expect(cards).toBe(2);
    expect(startGame).not.toHaveBeenCalled();
  });
});
