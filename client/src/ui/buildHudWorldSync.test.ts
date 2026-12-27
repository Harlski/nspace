import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BuildHudWorldSync } from "./buildHudWorldSync.js";

describe("BuildHudWorldSync", () => {
  let frames: Map<number, () => void>;
  let open: boolean;
  let redraws: number;
  let sync: BuildHudWorldSync;
  /** What main.ts does: every redraw, from an edit or a player action, reports back. */
  const redraw = (): void => {
    redraws++;
    sync.redrawn();
  };
  const paintFrame = (): void => {
    const due = [...frames.values()];
    frames.clear();
    for (const f of due) f();
  };

  beforeEach(() => {
    frames = new Map();
    let id = 0;
    vi.stubGlobal("requestAnimationFrame", (f: () => void) => {
      frames.set(++id, f);
      return id;
    });
    vi.stubGlobal("cancelAnimationFrame", (n: number) => frames.delete(n));
    open = false;
    redraws = 0;
    sync = new BuildHudWorldSync(() => open, redraw);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("does nothing for a walking player", () => {
    redraw();
    for (let i = 0; i < 20; i++) sync.worldChanged();
    paintFrame();
    expect(redraws).toBe(1);
  });

  it("redraws once per frame while tools are open, however many edits arrive", () => {
    open = true;
    redraw();
    for (let i = 0; i < 20; i++) sync.worldChanged();
    expect(redraws).toBe(1);
    paintFrame();
    expect(redraws).toBe(2);
    sync.worldChanged();
    paintFrame();
    expect(redraws).toBe(3);
  });

  it("clears tools that closed without a redraw, then goes quiet", () => {
    open = true;
    redraw();
    open = false; // for example, the room just entered does not allow building
    sync.worldChanged();
    paintFrame();
    expect(redraws).toBe(2);
    sync.worldChanged();
    paintFrame();
    expect(redraws).toBe(2);
  });

  it("redraws on the first edit when nothing has been drawn yet", () => {
    sync.worldChanged();
    paintFrame();
    expect(redraws).toBe(1);
  });

  it("drops the waiting redraw when a player action already redrew", () => {
    open = true;
    redraw();
    sync.worldChanged();
    redraw();
    paintFrame();
    expect(redraws).toBe(2);
  });

  it("catches up once when a hidden tab, which gets no frames, is shown again", () => {
    open = true;
    redraw();
    for (let i = 0; i < 500; i++) sync.worldChanged();
    expect(frames.size).toBe(1);
    paintFrame();
    expect(redraws).toBe(2);
  });

  it("leaves nothing waiting after the game closes", () => {
    open = true;
    redraw();
    sync.worldChanged();
    sync.cancel();
    paintFrame();
    expect(redraws).toBe(1);
  });
});
