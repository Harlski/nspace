import { expect, it, vi } from "vitest";
import { createShaperVendorPanel } from "./shaperVendorPanel.js";

vi.mock("./api.js", () => ({
  fetchWardrobe: async () => ({
    shop: ["First", "Emberheart"].map((name) => ({
      presetId: name, displayName: name, collection: "shop", slot: "aura", priceLuna: "100000",
    })),
    entitlements: [],
  }),
}));
vi.mock("./cosmeticThumbnail.js", () => ({ cosmeticThumbnailDataUrl: () => "data:," }));

it("keeps the showcase selection through the first fetch and never substitutes another purchase", async () => {
  const host = document.createElement("div");
  const panel = createShaperVendorPanel(host, {
    tryOn: vi.fn(), takeOff: vi.fn(), isTriedOn: () => false,
  });
  try {
    panel.open("aura", "Emberheart");
    await vi.waitFor(() => expect(host.querySelector("h3")?.textContent).toBe("Emberheart"));
    panel.open("aura", "removed");
    await vi.waitFor(() => expect(host.textContent).toContain("unavailable"));
    expect(host.querySelector(".shaper-vendor__btn--buy")).toBeNull();
  } finally {
    panel.close();
  }
});
