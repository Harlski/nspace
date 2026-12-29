import { describe, expect, it } from "vitest";
import { mixLooks, phaseAfter, skyAt, skyPreviewOverride } from "./sky.js";

const brightness = (rgb: number): number => ((rgb >> 16) & 255) + ((rgb >> 8) & 255) + (rgb & 255);

describe("sky through the day", () => {
  it("leaves the room's colours alone by day and darkens them at night", () => {
    expect(skyAt(0.25).tint).toBe(0xffffff);
    expect(skyAt(0.25).stars).toBe(0);
    expect(brightness(skyAt(0.77).tint)).toBeLessThan(brightness(0xffffff));
    expect(skyAt(0.77).stars).toBe(1);
  });

  it("never jumps, also not from the end of the day to its start", () => {
    for (let i = 0; i < 4000; i++) {
      const look = i < 2000 ? undefined : "violet";
      const a = skyAt(i / 2000, look);
      const b = skyAt((i + 1) / 2000, look);
      expect(Math.abs(brightness(a.top) - brightness(b.top))).toBeLessThan(12);
      expect(Math.abs(brightness(a.tint) - brightness(b.tint))).toBeLessThan(12);
    }
  });

  it("blends from the sky of one room to that of the next", () => {
    const [hub, hall] = [skyAt(0.25), skyAt(0.25, "violet")];
    expect([mixLooks(hub, hall, 0), mixLooks(hub, hall, 1), mixLooks(hub, hall, 3)]).toEqual([hub, hall, hall]);
    const half = brightness(mixLooks(hub, hall, 0.5).top);
    expect(half).toBeLessThan(brightness(hub.top));
    expect(half).toBeGreaterThan(brightness(hall.top));
    expect(hall.tint).toBe(0xffffff);
  });

  it("is always the same behind a game, and darker than over the hall", () => {
    expect(skyAt(0.6, "dusk")).toEqual(skyAt(0, "dusk"));
    const [game, hall] = [skyAt(0, "dusk"), skyAt(0, "violet")];
    for (const part of ["top", "low", "cloud", "cloudSide"] as const) expect(brightness(game[part])).toBeLessThan(brightness(hall[part]));
    expect(game.tint, "the floor keeps its colors").toBe(0xffffff);
  });

  it("keeps time from what the server sent", () => {
    expect(phaseAfter({ phase: 0.9, cycleMs: 1000 }, 200)).toBeCloseTo(0.1);
    expect(phaseAfter({ phase: 0.6, cycleMs: null }, 5000)).toBe(0.6);
  });

  it("reads a look from the address", () => {
    expect(skyPreviewOverride("?sky=night")).toEqual({ phase: 0.77, cycleMs: null });
    expect(skyPreviewOverride("?sky=off")).toBeNull();
    expect(skyPreviewOverride("?room=hub")).toBeUndefined();
  });
});
