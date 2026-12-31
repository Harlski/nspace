import { beforeEach, describe, expect, it, vi } from "vitest";

const at = (path: string): void => history.replaceState(null, "", path);
/** As a page that has just been loaded. */
async function page() {
  vi.resetModules();
  return { ...(await import("./gameLink.js")), ...(await import("./replayLink.js")) };
}

beforeEach(() => {
  sessionStorage.clear();
  at("/");
});

describe("a link into a game", () => {
  it("is taken out of the address, and leads there once, also after signing in on a page loaded again", async () => {
    at("/?join=color-call-0123456789ab&measure");
    let p = await page();
    p.takeGameLink();
    expect([p.gameLinkAsked(), location.search]).toEqual(["color-call-0123456789ab", "?measure="]);
    p = await page();
    p.takeGameLink();
    expect(p.gameLinkAsked()).toBe("color-call-0123456789ab");
    p.gameLinkDone();
    expect([p.gameLinkAsked(), (await page()).gameLinkAsked()]).toEqual([null, null]);
  });
  it("is forgotten after a while, and is nothing else than a code", async () => {
    at("/?join=color-call-0123456789ab");
    const p = await page();
    p.takeGameLink();
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 31 * 60_000);
    expect(p.gameLinkAsked()).toBeNull();
    vi.restoreAllMocks();
    at("/?join=%3Cimg%3E");
    p.takeGameLink();
    expect([p.gameLinkAsked(), location.search]).toEqual([null, ""]);
  });
  it("is what is read again", async () => {
    const p = await page();
    at(p.gameLink("vault-0123456789ab"));
    p.takeGameLink();
    expect(p.gameLinkAsked()).toBe("vault-0123456789ab");
  });
});

describe("a link to a replay", () => {
  it("stays in the address until they have seen it", async () => {
    const p = await page();
    expect(p.replayAsked()).toBeNull();
    at(p.replayLink("vault-0123456789ab"));
    expect(p.replayAsked()).toBe("vault-0123456789ab");
    p.replayDone();
    expect([p.replayAsked(), location.pathname + location.search]).toEqual([null, "/"]);
    at("/?replay=../../x");
    expect(p.replayAsked()).toBeNull();
  });
  it("is null when it is not there any more, or nobody answers", async () => {
    const p = await page();
    const fetch = vi.fn().mockResolvedValueOnce({ ok: false }).mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ ok: true, json: async () => ({ id: 0 }) });
    vi.stubGlobal("fetch", fetch);
    expect([await p.fetchReplay("vault-0123456789ab"), await p.fetchReplay("vault-0123456789ab"), await p.fetchReplay("vault-0123456789ab")]).toEqual([null, null, { id: 0 }]);
    expect(String(fetch.mock.calls[0]![0])).toMatch(/\/api\/hall\/replays\/vault-0123456789ab$/);
    vi.unstubAllGlobals();
  });
});
