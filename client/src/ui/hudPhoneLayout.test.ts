// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../game/identiconTexture.js", () => ({
  identiconDataUrl: async () => "",
}));

import { createHud } from "./hud.js";
import { MOBILE_PLAY_HOST_CLASS, setPseudoFullscreen } from "./pseudoFullscreen.js";

/** The HUD looks at the phone's screen size many times over, because some hosts report it late. */
describe("HUD layout passes on a phone", () => {
  let hud: ReturnType<typeof createHud>;
  const viewport = Object.assign(new EventTarget(), { width: 390, height: 844, offsetTop: 0 });
  const pass = (): void => {
    document.dispatchEvent(new Event("nspace-pseudo-fullscreen-change"));
  };
  const topRow = (): string[] =>
    [...document.querySelector(".hud-top-strip__main")!.children].map((c) => c.classList[0]!);

  beforeEach(() => {
    vi.stubGlobal("fetch", async () => new Response("{}"));
    vi.stubGlobal("visualViewport", Object.assign(viewport, { width: 390, height: 844 }));
    document.documentElement.classList.add(MOBILE_PLAY_HOST_CLASS);
    document.body.innerHTML = `<div id="app"></div>`;
    hud = createHud(document.querySelector<HTMLElement>("#app")!);
  });
  afterEach(() => {
    hud.destroy();
    setPseudoFullscreen(false);
    document.documentElement.classList.remove(MOBILE_PLAY_HOST_CLASS);
    vi.unstubAllGlobals();
  });

  it("leaves the page alone when the size is the same", () => {
    pass();
    const writes = new MutationObserver(() => {});
    writes.observe(document.body, {
      attributes: true,
      attributeOldValue: true,
      childList: true,
      subtree: true,
    });
    pass();
    pass();
    // Writing the value that is there already costs a browser nothing.
    const changes = writes
      .takeRecords()
      .filter(
        (w) =>
          w.type === "childList" ||
          w.oldValue !== (w.target as Element).getAttribute(w.attributeName!)
      );
    expect(changes).toEqual([]);
  });

  it("moves the counters into the top row in portrait and back in landscape", () => {
    const counters = ["hud-player-count", "hud-nim-balance", "hud-lobby"];
    const inRow = (): string[] => topRow().filter((c) => counters.includes(c));
    expect(inRow()).toEqual(counters);
    Object.assign(viewport, { width: 844, height: 390 });
    pass();
    expect(inRow()).toEqual([]);
    Object.assign(viewport, { width: 390, height: 844 });
    pass();
    expect(inRow()).toEqual(counters);
  });

  it("puts a counter back that other code moved", () => {
    const row = document.querySelector(".hud-top-strip__main")!;
    const before = topRow();
    row.append(document.querySelector(".hud-player-count")!);
    pass();
    expect(topRow()).toEqual(before);
  });

  it("shows on the button whether fullscreen is on", () => {
    const button = document.querySelector<HTMLElement>(".hud-fs")!;
    expect(button.title).toBe("Enter fullscreen");
    setPseudoFullscreen(true);
    expect(button.title).toBe("Exit fullscreen");
    setPseudoFullscreen(false);
    expect(button.title).toBe("Enter fullscreen");
  });
});
