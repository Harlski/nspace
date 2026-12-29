import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import {
  createLayoutRound,
  isMobilePlayLayoutPortrait,
  isMobilePortraitViewport,
  isViewportPortrait,
  setPseudoFullscreen,
} from "./pseudoFullscreen.js";

describe("isMobilePlayLayoutPortrait", () => {
  afterEach(() => {
    document.documentElement.classList.remove("nspace-mobile-play-host");
  });

  it("uses viewport aspect during rotation (not matchMedia alone)", () => {
    // Mid-rotation: OS reports landscape but dimensions are still portrait.
    expect(isMobilePlayLayoutPortrait(390, 844)).toBe(true);
    expect(isMobilePlayLayoutPortrait(844, 390)).toBe(false);
  });

  it("matches isMobilePortraitViewport for typical phone sizes", () => {
    expect(isMobilePlayLayoutPortrait(390, 844)).toBe(
      isMobilePortraitViewport(390, 844)
    );
    expect(isMobilePlayLayoutPortrait(844, 390)).toBe(
      isMobilePortraitViewport(844, 390)
    );
  });
});

describe("isViewportPortrait vs layout portrait", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("matchMedia can disagree with measured aspect (why layout avoids it on Pay)", () => {
    vi.stubGlobal("window", {
      matchMedia: (q: string) => ({
        matches: q.includes("portrait"),
      }),
      innerWidth: 844,
      innerHeight: 390,
      visualViewport: null,
    });
    expect(isViewportPortrait(844, 390)).toBe(true);
    expect(isMobilePlayLayoutPortrait(844, 390)).toBe(false);
  });
});

describe("setPseudoFullscreen", () => {
  class Viewport extends EventTarget {
    width = 390;
    height = 844;
    offsetTop = 0;
    resizeTo(height: number): void {
      this.height = height;
      this.dispatchEvent(new Event("resize"));
    }
  }
  const root = document.documentElement;
  const shownHeight = (): string => root.style.getPropertyValue("--nspace-vvh");
  let viewport: Viewport;

  beforeEach(() => {
    viewport = new Viewport();
    vi.stubGlobal("visualViewport", viewport);
    setPseudoFullscreen(true);
  });
  afterEach(() => {
    setPseudoFullscreen(false);
    vi.unstubAllGlobals();
  });

  it("never takes the size away when asked again", () => {
    const style = root.getAttribute("style");
    const writes = new MutationObserver(() => {});
    writes.observe(root, { attributes: true, attributeOldValue: true, attributeFilter: ["style"] });
    setPseudoFullscreen(true);
    setPseudoFullscreen(true);
    expect(writes.takeRecords().filter((w) => w.oldValue !== style)).toEqual([]);
    expect(shownHeight()).toBe("844px");
  });

  it("follows the viewport after being asked again, and picks up a size nobody announced", () => {
    setPseudoFullscreen(true);
    viewport.resizeTo(508);
    expect(shownHeight()).toBe("508px");
    viewport.height = 700;
    setPseudoFullscreen(true);
    expect(shownHeight()).toBe("700px");
  });

  it("lets go of the viewport when turned off, and follows it again when turned on", () => {
    setPseudoFullscreen(false);
    viewport.resizeTo(508);
    expect(shownHeight()).toBe("");
    setPseudoFullscreen(true);
    expect(shownHeight()).toBe("508px");
    viewport.resizeTo(844);
    expect(shownHeight()).toBe("844px");
  });
});

describe("createLayoutRound", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("looks now, in the next two frames and after the delays", () => {
    const at: number[] = [];
    const start = performance.now();
    createLayoutRound([100, 400])(() => at.push(performance.now() - start));
    vi.advanceTimersByTime(1000);
    expect(at).toHaveLength(5);
    expect(at[0]).toBe(0);
    expect(at.slice(3)).toEqual([100, 400]);
  });

  it("looks at every step of a slide, and finishes one round after the last", () => {
    const at: number[] = [];
    const start = performance.now();
    const round = createLayoutRound([100, 400]);
    for (let step = 0; step < 6; step++) {
      round(() => at.push(performance.now() - start));
      vi.advanceTimersByTime(8);
    }
    vi.advanceTimersByTime(1000);
    expect([0, 8, 16, 24, 32, 40].every((t) => at.includes(t))).toBe(true);
    expect(at.slice(-2)).toEqual([140, 440]);
    expect(at.length).toBeLessThan(5 * 6);
  });
});
