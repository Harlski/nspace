import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const WARDROBE_PAYLOAD = {
  entitlements: [],
  loadout: {
    auraSku: null,
    nameplateSku: null,
    chatBubbleSku: null,
    trailSku: null,
  },
  shop: [],
  featured: [],
};

describe("fetchWardrobe", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => WARDROBE_PAYLOAD,
      }))
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  async function loadCosmeticsApi() {
    vi.doMock("../auth/session.js", () => ({
      loadCachedSession: () => ({ token: "test-token" }),
    }));
    vi.doMock("../net/apiBase.js", () => ({
      apiUrl: (path: string) => path,
    }));
    return import("./api.js");
  }

  it("coalesces concurrent wardrobe fetches into one HTTP request", async () => {
    const { fetchWardrobe } = await loadCosmeticsApi();
    await Promise.all([fetchWardrobe(), fetchWardrobe(), fetchWardrobe()]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("reuses session cache for sequential opens within the cache window", async () => {
    const { fetchWardrobe } = await loadCosmeticsApi();
    for (let i = 0; i < 5; i++) {
      await fetchWardrobe();
    }
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("knows what the server said is equipped now, and asks for the rest again", async () => {
    const { fetchWardrobe, lastKnownWardrobe, updateLoadoutSlot } = await loadCosmeticsApi();
    await fetchWardrobe();
    const loadout = { ...WARDROBE_PAYLOAD.loadout, auraSku: "glow" };
    vi.mocked(fetch).mockResolvedValueOnce({ ok: true, json: async () => ({ loadout }) } as Response);
    await updateLoadoutSlot("aura", "glow");
    expect(lastKnownWardrobe()).toMatchObject({ data: { loadout }, fresh: false });
  });

  it("is not sure of what is equipped while a choice is on its way", async () => {
    const { fetchWardrobe, lastKnownWardrobe, updateLoadoutSlot } = await loadCosmeticsApi();
    await fetchWardrobe();
    expect(lastKnownWardrobe()?.fresh).toBe(true);
    vi.mocked(fetch).mockReturnValueOnce(new Promise(() => {}));
    void updateLoadoutSlot("aura", "glow");
    expect(lastKnownWardrobe()?.fresh).toBe(false);
  });

  it("refetches after invalidateWardrobeCache", async () => {
    const { fetchWardrobe, invalidateWardrobeCache } = await loadCosmeticsApi();
    await fetchWardrobe();
    invalidateWardrobeCache();
    await fetchWardrobe();
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("refetches when force is true even with a warm cache", async () => {
    const { fetchWardrobe } = await loadCosmeticsApi();
    await fetchWardrobe();
    await fetchWardrobe({ force: true });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("sends choices one after the other, each for the account that made it", async () => {
    let token = "first";
    vi.doMock("../auth/session.js", () => ({ loadCachedSession: () => ({ token }) }));
    vi.doMock("../net/apiBase.js", () => ({ apiUrl: (path: string) => path }));
    const { updateLoadoutSlot } = await import("./api.js");
    let refuse!: (e: Error) => void;
    vi.mocked(fetch).mockReturnValueOnce(new Promise((_, reject) => (refuse = reject)));
    const dead = updateLoadoutSlot("aura", "glow");
    const next = updateLoadoutSlot("aura", "spark");
    token = "second";
    await Promise.resolve();
    expect(fetch).toHaveBeenCalledTimes(1);
    refuse(new Error("timed out"));
    await expect(dead).rejects.toThrow("timed out");
    await next;
    const [, sent] = vi.mocked(fetch).mock.calls[1]!;
    expect([sent?.body, new Headers(sent?.headers).get("authorization")]).toEqual([
      JSON.stringify({ slot: "aura", cosmeticSku: "spark" }),
      "Bearer first",
    ]);
  });

  it("does not wait for ever for an answer", async () => {
    const limit = vi.spyOn(AbortSignal, "timeout");
    const { updateLoadoutSlot } = await loadCosmeticsApi();
    await updateLoadoutSlot("aura", "glow");
    expect(vi.mocked(fetch).mock.calls[0]![1]?.signal).toBe(limit.mock.results[0]!.value);
  });

  it("keeps what another account has equipped out of what is known", async () => {
    let token = "first";
    vi.doMock("../auth/session.js", () => ({ loadCachedSession: () => ({ token }) }));
    vi.doMock("../net/apiBase.js", () => ({ apiUrl: (path: string) => path }));
    const { fetchWardrobe, lastKnownWardrobe, updateLoadoutSlot } = await import("./api.js");
    let answer!: (r: Response) => void;
    vi.mocked(fetch).mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    const choice = updateLoadoutSlot("aura", "glow");
    await Promise.resolve();
    token = "second";
    await fetchWardrobe();
    answer({ ok: true, json: async () => ({ loadout: { auraSku: "glow" } }) } as Response);
    await choice;
    expect(lastKnownWardrobe()?.data.loadout.auraSku).toBeNull();
  });

  it("does not wait for ever for the wardrobe", async () => {
    const limit = vi.spyOn(AbortSignal, "timeout");
    const { fetchWardrobe } = await loadCosmeticsApi();
    await fetchWardrobe();
    expect(vi.mocked(fetch).mock.calls[0]![1]?.signal).toBe(limit.mock.results[0]!.value);
  });

  it("does not take an answer that stops halfway for an empty wardrobe", async () => {
    const { fetchWardrobe, lastKnownWardrobe } = await loadCosmeticsApi();
    const json = async () => Promise.reject(new Error("connection lost"));
    vi.mocked(fetch).mockResolvedValueOnce({ ok: true, json } as unknown as Response);
    await expect(fetchWardrobe()).rejects.toThrow("no_answer");
    expect(lastKnownWardrobe()).toBeNull();
  });
});
