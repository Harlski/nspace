import { describe, expect, it } from "vitest";
import { clampRoomSide } from "./roomCreateForm.js";
import { layoutRoomPreview } from "./roomCreatePreview.js";

describe("create-room form", () => {
  it("keeps sides within 5 to 100 whole tiles", () => {
    expect([0, 5, 30.9, 100, 250, NaN].map(clampRoomSide)).toEqual([5, 5, 30, 100, 100, 5]);
  });

  it("fits every shape inside the preview", () => {
    for (const [w, h] of [[5, 5], [100, 100], [5, 100], [100, 5]] as const) {
      const l = layoutRoomPreview(w, h, 440, 380);
      const px = Math.cos(Math.PI / 6) * l.scale;
      expect(l.originX - h * px).toBeGreaterThanOrEqual(0);
      expect(l.originX + w * px).toBeLessThanOrEqual(440);
      expect(l.originY).toBeGreaterThanOrEqual(0);
      expect(l.originY + (w + h) * 0.5 * l.scale).toBeLessThanOrEqual(380);
    }
  });
});
