import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHud } from "./hud.js";

describe("billboard dialog preview image", () => {
  let root: HTMLElement;
  let hud: ReturnType<typeof createHud>;

  const q = <T extends HTMLElement>(sel: string): T =>
    root.querySelector<T>(sel)!;
  const previewSrc = (): string | null =>
    q("#billboard-preview-img").getAttribute("src");

  beforeEach(() => {
    vi.stubGlobal("fetch", () => Promise.reject(new Error("offline")));
    root = document.createElement("div");
    document.body.appendChild(root);
    hud = createHud(root);
  });

  afterEach(() => {
    hud.destroy();
    root.remove();
    vi.unstubAllGlobals();
  });

  it("requests no advert image until the dialog is opened", () => {
    expect(previewSrc()).toBeNull();
    // Picking the Billboard tool syncs the draft without opening the dialog.
    hud.applyBillboardModalDraft({
      orientation: "horizontal",
      yawSteps: 0,
      advertId: "ai_bb",
      advertIds: ["ai_bb"],
      intervalSec: 8,
    });
    expect(previewSrc()).toBeNull();
    hud.promptBillboardPlace(1, 2);
    expect(previewSrc()).toBe("/nimiq-bb.webp");
  });

  it("follows the first advert as the rotation is edited", () => {
    hud.promptBillboardEdit("b1", {
      orientation: "horizontal",
      advertId: "ai_bb",
      advertIds: ["ai_bb"],
      intervalMs: 8000,
    });
    expect(previewSrc()).toBe("/ai-bb.webp");
    q<HTMLSelectElement>("#billboard-rotation-add").value = "nimiqlive_bb";
    q("#billboard-rotation-add-btn").click();
    expect(previewSrc()).toBe("/ai-bb.webp");
    q(".billboard-window__item button").click();
    expect(previewSrc()).toBe("/nimiqlive-bb.webp");
  });

  it("shows the right advert when reopened on another board", () => {
    hud.promptBillboardPlace(1, 2);
    q(".billboard-window .gw__close").click();
    hud.promptBillboardEdit("b1", {
      orientation: "horizontal",
      advertId: "join_nimiqspace_telegram_bb",
      advertIds: ["join_nimiqspace_telegram_bb", "nimiq_bb"],
      intervalMs: 5000,
    });
    expect(previewSrc()).toBe("/join-nimiqspace-telegram-bb.webp");
  });

  it("fills the preview when a chart board is switched to the Images tab", () => {
    hud.promptBillboardEdit("b1", {
      orientation: "horizontal",
      advertId: "nimiq_bb",
      advertIds: undefined,
      intervalMs: 8000,
      liveChart: { range: "24h", fallbackAdvertId: "nimiq_bb" },
    });
    expect(previewSrc()).toBeNull();
    q("#billboard-tab-images").click();
    expect(previewSrc()).toBe("/nimiq-bb.webp");
  });
});
