import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Veil } from "./veil.js";

describe("Veil", () => {
  let veil: Veil;
  const el = (): HTMLElement | null => document.querySelector(".wilds-veil");

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
    document.body.innerHTML = "";
    veil = new Veil();
  });
  afterEach(() => vi.useRealTimers());

  it("covers everything, and says when the room behind it may change", () => {
    veil.close("#000", 900);
    expect(veil.isUp()).toBe(true);
    expect(el()?.style.background).toContain("#000");
    expect(veil.msUntilClosed()).toBeGreaterThan(900);
    vi.advanceTimersByTime(1000);
    expect(veil.msUntilClosed()).toBe(0);
    expect(veil.isUp()).toBe(true);
  });

  it("lets go of the screen as soon as it opens, and is gone afterwards", () => {
    veil.close("#000", 900);
    vi.advanceTimersByTime(1000);
    veil.open(1400);
    expect(veil.isUp()).toBe(false);
    expect(el()?.style.pointerEvents).toBe("none");
    vi.advanceTimersByTime(1500);
    expect(el()).toBeNull();
  });

  it("opens by itself when no room comes", () => {
    veil.close("#000", 900);
    vi.advanceTimersByTime(15_000);
    expect(veil.isUp()).toBe(false);
    expect(el()).toBeNull();
  });
});
