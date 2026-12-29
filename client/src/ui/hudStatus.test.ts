// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../game/identiconTexture.js", () => ({
  identiconDataUrl: async () => "",
}));

import { createHud } from "./hud.js";

describe("the message under the top UI", () => {
  let hud: ReturnType<typeof createHud>;
  const line = (): string | null => {
    const el = document.querySelector<HTMLElement>(".hud-status-toast")!;
    return el.hidden ? null : el.textContent;
  };

  beforeEach(() => {
    vi.stubGlobal("fetch", async () => new Response("{}"));
    document.body.innerHTML = `<div id="app"></div>`;
    hud = createHud(document.querySelector<HTMLElement>("#app")!);
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    hud.destroy();
    vi.unstubAllGlobals();
  });

  it("goes by itself, unless it is sticky", () => {
    hud.setStatus("Room full");
    expect(line()).toBe("Room full");
    vi.advanceTimersByTime(10_000);
    expect(line()).toBeNull();
    hud.setStatus("Reconnecting", { sticky: true });
    vi.advanceTimersByTime(60_000);
    expect(line()).toBe("Reconnecting");
  });

  it("shows a standing message again after any other one", () => {
    hud.setStandingStatus("Tap a tile");
    expect(line()).toBe("Tap a tile");
    hud.setStatus("Too far away");
    expect(line()).toBe("Too far away");
    vi.advanceTimersByTime(10_000);
    expect(line()).toBe("Tap a tile");
    hud.setStatus("Reconnecting", { sticky: true });
    hud.setStatus("");
    expect(line()).toBe("Tap a tile");
    hud.setStandingStatus("");
    expect(line()).toBeNull();
  });

  it("does not put a standing message over a sticky one, or take another one away", () => {
    hud.setStatus("Reconnecting", { sticky: true });
    hud.setStandingStatus("Tap a tile");
    expect(line()).toBe("Reconnecting");
    hud.setStandingStatus("");
    expect(line()).toBe("Reconnecting");
    hud.setStatus("");
    expect(line()).toBeNull();
    hud.setStatus("Too far away");
    hud.setStandingStatus("Tap a tile");
    expect(line()).toBe("Tap a tile");
    vi.advanceTimersByTime(10_000);
    expect(line()).toBe("Tap a tile");
  });
});
