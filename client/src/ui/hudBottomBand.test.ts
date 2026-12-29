// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../game/identiconTexture.js", () => ({
  identiconDataUrl: async () => "",
}));

import { createHud } from "./hud.js";

/** Overlays above the bottom bar follow its height. Measuring it lays out the page. */
describe("HUD bottom band", () => {
  let hud: ReturnType<typeof createHud>;
  let letterbox: HTMLElement;
  let measured: ReturnType<typeof vi.spyOn>;
  let barTop = 700;
  const inset = (): string => letterbox.style.getPropertyValue("--hud-above-bottom-band");

  beforeEach(async () => {
    vi.stubGlobal("fetch", async () => new Response("{}"));
    document.body.innerHTML = `<div id="app"></div>`;
    hud = createHud(document.querySelector<HTMLElement>("#app")!);
    letterbox = document.querySelector<HTMLElement>(".letterbox")!;
    const box = (top: number, height: number): DOMRect =>
      ({ top, height, bottom: top + height, left: 0, right: 0, width: 0 }) as DOMRect;
    document.querySelector<HTMLElement>(".hud-bottom-left")!.getBoundingClientRect = () =>
      box(barTop, 800 - barTop);
    measured = vi.spyOn(letterbox, "getBoundingClientRect").mockImplementation(() => box(0, 800));
    await Promise.resolve();
    measured.mockClear();
  });
  afterEach(() => {
    hud.destroy();
    vi.unstubAllGlobals();
  });

  it("is measured once for everything a room change does, with the last state", async () => {
    barTop = 700;
    hud.setRoomEditCaps({ allowPlaceBlocks: true, allowExtraFloor: true });
    hud.setRoomEntrySpawnPanelVisible(true);
    barTop = 650;
    hud.setRoomEditCaps({ allowPlaceBlocks: false, allowExtraFloor: false });
    expect(measured).not.toHaveBeenCalled();
    await Promise.resolve();
    expect(measured).toHaveBeenCalledTimes(1);
    expect(inset()).toBe("158px");

    // The next change is measured again.
    barTop = 600;
    hud.setRoomEditCaps({ allowPlaceBlocks: true, allowExtraFloor: true });
    await Promise.resolve();
    expect(measured).toHaveBeenCalledTimes(2);
    expect(inset()).toBe("208px");
  });
});
