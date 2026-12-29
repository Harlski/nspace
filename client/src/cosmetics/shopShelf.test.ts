import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ShopEntry, WardrobeResponse } from "./api.js";
import { applySessionShopAccess, resetSessionShopAccess } from "./shopAccess.js";
import { shopPriceNim, shopRefreshLabel, shopRotatesDaily } from "./shopShelf.js";
import { mountWardrobePanel } from "./wardrobePanel.js";

let known: WardrobeResponse;
vi.mock("./api.js", () => ({
  lastKnownWardrobe: () => ({ data: known, fresh: true }),
  fetchWardrobe: async () => known,
  updateLoadoutSlot: vi.fn(),
}));

function entry(sku: string, over: Partial<ShopEntry> = {}): ShopEntry {
  return {
    cosmeticSku: sku,
    presetId: "nameplate-frame-neon",
    slot: "nameplate",
    displayName: sku,
    description: "",
    collection: "Main",
    priceLuna: "500000",
    owned: false,
    ...over,
  };
}

const owned = entry("owned-plate", { owned: true });
const bubble = entry("bubble", {
  slot: "chatBubble",
  presetId: "bubble-rounded-pastel",
  priceLuna: "250000",
});

function wardrobe(featured: ShopEntry[]): WardrobeResponse {
  return {
    entitlements: [],
    loadout: { auraSku: null, nameplateSku: null, chatBubbleSku: null, trailSku: null },
    shop: featured,
    featured,
  };
}

describe("shop shelf helpers", () => {
  it("formats payable prices and rejects the rest", () => {
    expect(shopPriceNim("500000")).toBe("5");
    expect(shopPriceNim("250000")).toBe("2.5");
    expect(shopPriceNim("0")).toBeNull();
    expect(shopPriceNim("nope")).toBeNull();
  });

  it("counts down to 00:00 UTC", () => {
    expect(shopRefreshLabel(new Date("2026-01-01T00:00:00Z"))).toBe("New in 24h");
    expect(shopRefreshLabel(new Date("2026-01-01T17:30:00Z"))).toBe("New in 6h");
    expect(shopRefreshLabel(new Date("2026-01-01T23:45:00Z"))).toBe("New in 15m");
  });

  it("only rotates when purchasable entries exceed the shelf", () => {
    const reward = entry("ach-x", { collection: "Achievements" });
    expect(shopRotatesDaily([owned, bubble, reward], [owned, bubble])).toBe(false);
    expect(shopRotatesDaily([owned, bubble], [bubble])).toBe(true);
  });
});

describe("shop tab", () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement("div");
    applySessionShopAccess({ shopOpen: true, shaperReachable: false });
  });
  afterEach(() => resetSessionShopAccess());

  const action = () => host.querySelector<HTMLButtonElement>(".wardrobe-look__side .gw__btn");
  const shaper = () => host.querySelector<HTMLButtonElement>(".wardrobe-panel__actions .gw__btn");

  it("tries on the first unowned item and swaps try-ons between slots", () => {
    const onPreviewSlot = vi.fn();
    known = wardrobe([owned, bubble]);
    const panel = mountWardrobePanel(host, "NQ", {
      onPreviewSlot,
    });
    panel.setView("shop");
    expect(action()?.textContent).toContain("2.5 NIM");
    expect(onPreviewSlot).toHaveBeenLastCalledWith("chatBubble", bubble.presetId);

    host.querySelector<HTMLButtonElement>('[data-sku="owned-plate"]')!.click();
    expect(action()?.textContent).toBe("Equip");
    expect(onPreviewSlot).toHaveBeenCalledWith("chatBubble", undefined);

    panel.setView("wardrobe");
    expect(onPreviewSlot).toHaveBeenLastCalledWith("nameplate", undefined);
  });

  it("shows the daily deal on its tile and strikes the old price", () => {
    known = wardrobe([{ ...bubble, dealPct: 50, listPriceLuna: "500000" }]);
    const panel = mountWardrobePanel(host, "NQ");
    panel.setView("shop");
    expect(host.querySelector(".wardrobe-shop__deal")?.textContent).toBe("-50%");
    expect(host.querySelector(".wardrobe-shop__slot s")?.textContent).toBe("5 NIM");
    expect(action()?.textContent).toContain("2.5 NIM");
  });

  it("does not dress the in-world avatar while the panel is hidden", () => {
    const onPreviewSlot = vi.fn();
    known = wardrobe([bubble]);
    const panel = mountWardrobePanel(host, "NQ", {
      onPreviewSlot,
    });
    host.hidden = true;
    panel.setView("shop");
    expect(onPreviewSlot).not.toHaveBeenCalled();
  });

  it("shows the Shaper link only while it can be joined", () => {
    const onVisitCosmeticShop = vi.fn();
    known = wardrobe([bubble]);
    const panel = mountWardrobePanel(host, "NQ", {
      onVisitCosmeticShop,
    });
    panel.setView("shop");
    expect(shaper()).toBeNull();
    applySessionShopAccess({ shaperReachable: true });
    panel.notifyShopAccessChanged();
    shaper()!.click();
    expect(onVisitCosmeticShop).toHaveBeenCalledOnce();
  });

  it("points to Achievements when nothing is on sale or the shop is closed", () => {
    const onOpenAchievements = vi.fn();
    known = wardrobe([]);
    const panel = mountWardrobePanel(host, "NQ", {
      onOpenAchievements,
    });
    panel.setView("shop");
    expect(host.textContent).toContain("Nothing on sale today");
    action()!.click();
    expect(onOpenAchievements).toHaveBeenCalledOnce();
    applySessionShopAccess({ shopOpen: false });
    panel.notifyShopAccessChanged();
    expect(host.textContent).toContain("COMING SOON");
  });
});
