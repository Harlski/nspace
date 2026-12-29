import { afterEach, expect, it, vi } from "vitest";

vi.mock("../game/identiconTexture.js", () => ({
  identiconDataUrl: async () => "",
}));

import { createHud } from "./hud.js";

afterEach(() => vi.unstubAllGlobals());

/** On `pointerdown` the click of the same tap would land on whatever appears under the finger. */
it("the cross on the build bar closes on the click, not before it", () => {
  vi.stubGlobal("fetch", async () => new Response("{}"));
  document.body.innerHTML = `<div id="app"></div>`;
  const hud = createHud(document.getElementById("app")!);
  const modes: string[] = [];
  hud.onPlayModeSelect((mode) => modes.push(mode));
  hud.setPlayModeState("build");
  const cross = document.querySelector<HTMLElement>('[aria-label="Close build menu"]')!;
  cross.dispatchEvent(new Event("pointerdown", { bubbles: true }));
  expect(modes).toEqual([]);
  cross.click();
  expect(modes).toEqual(["walk"]);
  hud.destroy();
});
