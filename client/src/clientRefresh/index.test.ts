import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const OLD = "aaaaaaaaaaaa";
const NEW = "bbbbbbbbbbbb";
const MINUTE = 60_000;

/** What `version.json` says. */
let online: string | (() => Promise<Response>);
/** The build of the page itself, when that differs. */
let html: string | null;
let requests = 0;
const reload = vi.fn();
const prepare = vi.fn();

/** A fresh page that runs `OLD`. The module keeps the state of one page. */
async function openPage() {
  vi.resetModules();
  document.head.innerHTML = `<meta name="nspace-build" content="${OLD}">`;
  document.body.innerHTML = "";
  const page = await import("./index.js");
  const { holdReload } = await import("./safety.js");
  return {
    ...page,
    holdReload,
    enterRoom: () => page.setRefreshPlace("room", { comeBack: { possible: () => true, prepare } }),
  };
}
const notice = (): string | null =>
  document.querySelector(".client-refresh span")?.textContent ?? null;
const offline = (): Promise<Response> => Promise.reject(new TypeError("Failed to fetch"));

beforeEach(() => {
  vi.useFakeTimers();
  sessionStorage.clear();
  online = OLD;
  html = null;
  requests = 0;
  vi.stubGlobal("fetch", async (url: string) => {
    requests++;
    if (typeof online !== "string") return online();
    return url === "/version.json"
      ? new Response(JSON.stringify({ build: online }))
      : new Response(`<meta name="nspace-build" content="${html ?? online}">`);
  });
  vi.spyOn(window.location, "reload").mockImplementation(reload);
});
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  reload.mockReset();
  prepare.mockReset();
});

describe("client refresh", () => {
  it("asks about 6 times an hour, and does nothing while up to date", async () => {
    const page = await openPage();
    page.enterRoom();
    await vi.advanceTimersByTimeAsync(60 * MINUTE);
    expect(requests).toBeGreaterThanOrEqual(5);
    expect(requests).toBeLessThanOrEqual(9);
    expect(reload).not.toHaveBeenCalled();
    expect(notice()).toBeNull();
  });

  it("reloads the login screen once; if the old build runs again it only offers", async () => {
    online = NEW;
    (await openPage()).setRefreshPlace("menu");
    await vi.advanceTimersByTimeAsync(5_000);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(prepare).not.toHaveBeenCalled();

    vi.clearAllTimers();
    (await openPage()).setRefreshPlace("menu");
    await vi.advanceTimersByTimeAsync(60 * MINUTE);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(notice()).toBe("A new version is ready.");
  });

  it("waits for a room change, and brings the player back", async () => {
    const page = await openPage();
    page.enterRoom();
    await vi.advanceTimersByTimeAsync(1_000);
    online = NEW;
    page.refreshMoment("reconnect");
    const release = page.holdReload("draft");
    await vi.advanceTimersByTimeAsync(30_000);
    expect(reload).not.toHaveBeenCalled();
    expect(notice()).not.toBeNull();
    release();
    page.refreshMoment("roomChange");
    await vi.advanceTimersByTimeAsync(0);
    expect(prepare).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("warns a player who never stops, then reloads", async () => {
    online = NEW;
    const page = await openPage();
    page.enterRoom();
    const playing = setInterval(() => document.dispatchEvent(new Event("pointermove")), 500);
    await vi.advanceTimersByTimeAsync(19 * MINUTE);
    expect(notice()).toBe("A new version is ready.");
    await vi.advanceTimersByTimeAsync(MINUTE + 2_000);
    expect(notice()).toBe("New version: reloading in a moment.");
    expect(reload).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(32_000);
    expect(reload).toHaveBeenCalledTimes(1);
    clearInterval(playing);
  });

  it("checks for unsafe things once more right before it reloads", async () => {
    online = NEW;
    const page = await openPage();
    let answer = (_: Response): void => {};
    page.setRefreshPlace("menu");
    await vi.advanceTimersByTimeAsync(0);
    online = () => new Promise((resolve) => (answer = resolve));
    await vi.advanceTimersByTimeAsync(4_000);
    const release = page.holdReload("login");
    answer(new Response(`<meta name="nspace-build" content="${NEW}">`));
    await vi.advanceTimersByTimeAsync(0);
    expect(reload).not.toHaveBeenCalled();
    release();
  });

  it.each([
    ["offline", offline],
    ["an error page", async () => new Response("<!DOCTYPE html>")],
    ["a server error", async () => new Response(`{"build":"${NEW}"}`, { status: 502 })],
  ])("does nothing on %s, also when a chunk is missing", async (_name, answer) => {
    online = answer;
    const page = await openPage();
    page.enterRoom();
    expect(await page.reportMissingChunk()).toBe(false);
    await vi.advanceTimersByTimeAsync(60 * MINUTE);
    expect(reload).not.toHaveBeenCalled();
    expect(notice()).toBeNull();
  });

  it("does not reload into a dead connection, nor keep asking", async () => {
    online = NEW;
    const page = await openPage();
    page.setRefreshPlace("menu");
    await vi.advanceTimersByTimeAsync(0);
    online = offline;
    const before = requests;
    await vi.advanceTimersByTimeAsync(5 * MINUTE);
    expect(reload).not.toHaveBeenCalled();
    expect(requests - before).toBeLessThanOrEqual(6);
    online = NEW;
    await vi.advanceTimersByTimeAsync(2 * MINUTE);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("does not reload while a cache still has the old page", async () => {
    online = NEW;
    html = OLD;
    (await openPage()).setRefreshPlace("menu");
    await vi.advanceTimersByTimeAsync(5 * MINUTE);
    expect(reload).not.toHaveBeenCalled();
    expect(notice()).not.toBeNull();
    html = null;
    await vi.advanceTimersByTimeAsync(2 * MINUTE);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("moves on when a chunk is gone because of a release", async () => {
    const page = await openPage();
    page.enterRoom();
    await vi.advanceTimersByTimeAsync(0);
    online = NEW;
    expect(await page.reportMissingChunk()).toBe(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("only offers it where storage is blocked", async () => {
    vi.spyOn(window, "sessionStorage", "get").mockImplementation(() => {
      throw new DOMException("denied", "SecurityError");
    });
    online = NEW;
    (await openPage()).setRefreshPlace("menu");
    await vi.advanceTimersByTimeAsync(60 * MINUTE);
    expect(reload).not.toHaveBeenCalled();
    document.querySelector<HTMLButtonElement>(".client-refresh__reload")!.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("forgets a release that was taken back", async () => {
    online = NEW;
    const page = await openPage();
    page.enterRoom();
    await vi.advanceTimersByTimeAsync(0);
    expect(notice()).not.toBeNull();
    online = OLD;
    await page.reportMissingChunk();
    expect(notice()).toBeNull();
    page.refreshMoment("roomChange");
    await vi.advanceTimersByTimeAsync(MINUTE);
    expect(reload).not.toHaveBeenCalled();
  });
});
