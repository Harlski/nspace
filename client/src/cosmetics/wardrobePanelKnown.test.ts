import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { forgetAccountMemory } from "../auth/accountMemory.js";
import { fetchWardrobe, lastKnownWardrobe, type ShopEntry, type WardrobeResponse } from "./api.js";
import { applySessionShopAccess, resetSessionShopAccess } from "./shopAccess.js";
import { mountWardrobePanel } from "./wardrobePanel.js";

vi.mock("../auth/session.js", () => ({ loadCachedSession: () => ({ token: "token" }) }));
vi.mock("../net/apiBase.js", () => ({ apiUrl: (path: string) => path }));

const entry = (sku: string, over: Partial<ShopEntry> = {}): ShopEntry => ({
  cosmeticSku: sku,
  presetId: "nameplate-frame-neon",
  slot: "nameplate",
  displayName: sku,
  description: "",
  collection: "Main",
  priceLuna: "500000",
  owned: false,
  ...over,
});
const wardrobe = (shop: ShopEntry[], equipped: string | null = null): WardrobeResponse => ({
  entitlements: shop
    .filter((e) => e.owned)
    .map((e) => ({ cosmeticSku: e.cosmeticSku, grantedAt: "", source: "purchase" as const })),
  loadout: { auraSku: null, nameplateSku: equipped, chatBubbleSku: null, trailSku: null },
  shop,
  featured: shop,
});

describe("wardrobe panel with what was known last", () => {
  let host: HTMLElement;
  let answer: (next: WardrobeResponse | null) => void;

  /** The panel opened a while after the wardrobe was last loaded. */
  async function openLater(view: "wardrobe" | "shop", known: WardrobeResponse, onRefreshFailed = vi.fn()) {
    const first = fetchWardrobe();
    answer(known);
    await first;
    vi.setSystemTime(Date.now() + 20_000);
    const panel = mountWardrobePanel(host, "NQ", { onRefreshFailed });
    panel.setView(view);
    return { panel, onRefreshFailed };
  }

  beforeEach(() => {
    forgetAccountMemory();
    vi.useFakeTimers({ now: Date.UTC(2026, 0, 1, 12) });
    host = document.createElement("div");
    document.body.append(host);
    applySessionShopAccess({ shopOpen: true, shaperReachable: false });
    vi.stubGlobal(
      "fetch",
      vi.fn(
        () =>
          new Promise((resolve, reject) => {
            answer = (next) =>
              next ? resolve({ ok: true, json: async () => next }) : reject(new Error("offline"));
          })
      )
    );
  });
  afterEach(() => {
    host.remove();
    resetSessionShopAccess();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  const action = () => host.querySelector<HTMLButtonElement>(".wardrobe-shop__buy")!;
  const tile = (sku: string) => host.querySelector<HTMLElement>(`[data-sku="${sku}"]`)!;

  it("shows the shelf at once, but no price, no 'owned' and nothing to buy before the answer", async () => {
    await openLater("shop", wardrobe([entry("neon", { dealPct: 50, listPriceLuna: "1000000" }), entry("gold", { owned: true })], "gold"));
    const neon = tile("neon");
    expect(host.textContent).toContain("neon");
    expect(host.textContent).not.toMatch(/NIM|Owned|Equipped|%|Buy/);
    expect(neon.getAttribute("aria-label")).toBe("neon, Nameplate");
    expect(action().disabled).toBe(true);

    answer(wardrobe([entry("neon", { priceLuna: "700000" }), entry("gold", { owned: true })]));
    await vi.waitFor(() => expect(action().disabled).toBe(false));
    expect(action().textContent).toContain("7 NIM");
    expect(tile("neon")).toBe(neon);
    expect(tile("gold").textContent).toContain("Owned");
    expect(host.textContent).not.toContain("Equipped");
  });

  it("does not say what is worn, or how much is owned, before the answer", async () => {
    const things = [entry("neon", { owned: true }), entry("gold", { owned: true })];
    await openLater("wardrobe", wardrobe(things, "gold"));
    const worn = () => [...host.querySelectorAll(".is-equipped")].map((el) => (el as HTMLElement).dataset.key);
    const nameplate = () => host.querySelector('[data-key="nameplate"] .wardrobe-look__name')!.textContent;
    const count = () => host.querySelector(".wardrobe-line__count")!.textContent;
    expect(host.querySelectorAll(".wardrobe-shelf__tile")).toHaveLength(2);
    expect(worn()).toEqual([]);
    expect(nameplate()).toBe("…");
    expect(count()).toBe("…");
    expect(host.innerHTML).not.toMatch(/, equipped/);

    answer(wardrobe(things, "neon"));
    await vi.waitFor(() => expect(worn()).toEqual(["neon"]));
    expect(nameplate()).toBe("neon");
    expect(count()).toBe("2");
  });

  it.each(["wardrobe", "shop"] as const)("leaves it to the server to say that the %s is empty", async (view) => {
    await openLater(view, wardrobe([]));
    expect(host.textContent).not.toMatch(/yet|Nothing/);
    answer(wardrobe([entry("neon", { owned: true })]));
    await vi.waitFor(() => expect(host.querySelector("[data-key=neon], [data-sku=neon]")).not.toBeNull());
  });

  it("keeps what was picked, and equips only once the server has answered", async () => {
    const known = wardrobe([entry("neon", { owned: true }), entry("gold", { owned: true })], "gold");
    await openLater("wardrobe", known);
    const equip = () => host.querySelector<HTMLButtonElement>(".wardrobe-panel__actions .gw__btn--primary")!;
    host.querySelector<HTMLElement>('[data-key="neon"]')!.click();
    const picked = host.querySelector(".wardrobe-shelf__tile[aria-selected=true]");
    expect(picked).not.toBeNull();
    expect(host.querySelector(".wardrobe-line__picked")?.textContent).toBe("neon");
    expect(equip().disabled).toBe(true);

    answer(known);
    await vi.waitFor(() => expect(equip().disabled).toBe(false));
    expect(host.querySelector(".wardrobe-shelf__tile[aria-selected=true]")).toBe(picked);
    expect(host.querySelector(".wardrobe-line__picked")?.textContent).toBe("neon");
  });

  it("keeps the shelf and says it once when the answer fails, and tries again", async () => {
    const known = wardrobe([entry("neon")]);
    const { onRefreshFailed } = await openLater("shop", known);
    answer(null);
    await vi.waitFor(() => expect(onRefreshFailed).toHaveBeenCalledOnce());
    expect(tile("neon")).not.toBeNull();
    expect(action().disabled).toBe(true);
    await vi.advanceTimersByTimeAsync(5_100);
    answer(null);
    await vi.advanceTimersByTimeAsync(5_100);
    expect(onRefreshFailed).toHaveBeenCalledOnce();
    answer(known);
    await vi.waitFor(() => expect(action().textContent).toContain("5 NIM"));
  });

  it("does not show yesterday's shelf", async () => {
    await openLater("shop", wardrobe([entry("neon")]));
    expect(lastKnownWardrobe()).not.toBeNull();
    vi.setSystemTime(Date.UTC(2026, 0, 2, 0, 1));
    expect(lastKnownWardrobe()).toBeNull();
  });
});
