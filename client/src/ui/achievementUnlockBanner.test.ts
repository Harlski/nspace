// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../game/identiconTexture.js", () => ({
  identiconDataUrl: async () => "",
}));

import { createHud } from "./hud.js";
import { closeWindows, topWindow, windowClosed, windowOpened } from "./oneWindow.js";
import { MOBILE_PLAY_HOST_CLASS } from "./pseudoFullscreen.js";

const SHOW_MS = 5200;

describe("achievement unlock banner", () => {
  let hud: ReturnType<typeof createHud>;
  const el = (selector: string): HTMLElement => document.querySelector<HTMLElement>(selector)!;
  const shown = (): string | null =>
    el(".achievement-unlock-stack").hidden
      ? null
      : el(".achievement-unlock-banner__title").textContent;
  const unlock = (title: string): void =>
    hud.showAchievementUnlock({
      achievementId: title,
      title,
      description: "",
      points: 10,
      rewardDisplayName: null,
      totalPoints: 10,
    });
  const start = (phone: boolean): void => {
    document.documentElement.classList.toggle(MOBILE_PLAY_HOST_CLASS, phone);
    document.body.innerHTML = `<div id="app"></div>`;
    hud = createHud(el("#app"));
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", async () => new Response("{}"));
  });
  afterEach(() => {
    closeWindows();
    document.documentElement.classList.remove(MOBILE_PLAY_HOST_CLASS);
    vi.useRealTimers();
  });

  it("waits on phones while a window is open, and loses none", () => {
    start(true);
    windowOpened("rooms", () => {});
    unlock("One");
    unlock("Two");
    expect(shown()).toBeNull();
    windowClosed("rooms");
    expect(shown()).toBe("One");
    vi.advanceTimersByTime(SHOW_MS);
    expect(shown()).toBe("Two");
    vi.advanceTimersByTime(SHOW_MS);
    expect(shown()).toBeNull();
  });

  it("steps aside when a window opens, and comes back after it", () => {
    start(true);
    unlock("One");
    unlock("Two");
    windowOpened("bag", () => {});
    expect(shown()).toBeNull();
    windowOpened("forum", () => {});
    vi.advanceTimersByTime(SHOW_MS * 2);
    expect(shown()).toBeNull();
    windowClosed("forum");
    expect(shown()).toBe("One");
    vi.advanceTimersByTime(SHOW_MS);
    expect(shown()).toBe("Two");
  });

  it("opens Achievements on a tap, but the cross only closes it", () => {
    start(true);
    unlock("One");
    el(".achievement-unlock-banner__dismiss").click();
    expect(shown()).toBeNull();
    expect(topWindow()).toBeNull();
    unlock("Two");
    el(".achievement-unlock-banner__title").click();
    expect(shown()).toBeNull();
    expect(topWindow()).toBe("achievements");
    closeWindows();
    expect(shown()).toBeNull();
  });

  it("does not wait on computers", () => {
    start(false);
    windowOpened("rooms", () => {});
    unlock("One");
    expect(shown()).toBe("One");
  });
});
