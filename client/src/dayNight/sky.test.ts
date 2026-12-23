import { describe, expect, it } from "vitest";
import { phaseAfter, skyAt, skyPreviewOverride } from "./sky.js";

const brightness = (rgb: number): number => ((rgb >> 16) & 255) + ((rgb >> 8) & 255) + (rgb & 255);

describe("sky through the day", () => {
  it("leaves the room's colours alone by day and darkens them at night", () => {
    expect(skyAt(0.25).tint).toBe(0xffffff);
    expect(skyAt(0.25).stars).toBe(0);
    expect(brightness(skyAt(0.77).tint)).toBeLessThan(brightness(0xffffff));
    expect(skyAt(0.77).stars).toBe(1);
  });

  it("never jumps, also not from the end of the day to its start", () => {
    for (let i = 0; i < 2000; i++) {
      const a = skyAt(i / 2000);
      const b = skyAt((i + 1) / 2000);
      expect(Math.abs(brightness(a.top) - brightness(b.top))).toBeLessThan(12);
      expect(Math.abs(brightness(a.tint) - brightness(b.tint))).toBeLessThan(12);
    }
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
