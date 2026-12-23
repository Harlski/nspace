import { Color } from "three";
import { describe, expect, it } from "vitest";
import { BorderGlow, outline } from "./borderGlow.js";
import { partsTiles, rectFrom } from "./rules.js";

const lengths = (tiles: Parameters<typeof outline>[0]): number[] =>
  outline(tiles)
    .map((e) => Math.abs(e.x1 - e.x0) + Math.abs(e.z1 - e.z0))
    .sort((a, b) => a - b);

describe("outline", () => {
  it("goes round a rectangle in four pieces that point inwards", () => {
    const edges = outline(partsTiles([rectFrom(2, 3, 5, 4)]));
    expect(edges).toHaveLength(4);
    for (const e of edges) {
      // Half a tile inwards from the middle of the edge is inside the rectangle.
      const x = (e.x0 + e.x1) / 2 + e.inX / 2;
      const z = (e.z0 + e.z1) / 2 + e.inZ / 2;
      expect(x > 1.5 && x < 6.5 && z > 2.5 && z < 6.5).toBe(true);
    }
  });

  it("follows corners and holes", () => {
    // 3x3 with the middle missing: four sides of 3 and four of 1.
    const ring = partsTiles([rectFrom(0, 0, 3, 3)]).filter((t) => t.x !== 1 || t.z !== 1);
    expect(lengths(ring)).toEqual([1, 1, 1, 1, 3, 3, 3, 3]);
    // An L of a 3x1 and a 1x1.
    expect(lengths([...partsTiles([rectFrom(0, 0, 3, 1)]), { x: 0, z: 1 }])).toEqual([1, 1, 1, 2, 2, 3]);
  });
});

describe("BorderGlow", () => {
  it("shows for a moment, then stops asking for frames", () => {
    const glow = new BorderGlow();
    expect(glow.update(0)).toBe(false);
    glow.start(outline(partsTiles([rectFrom(0, 0, 13, 13)])), { x: 0, z: 6 }, new Color(1, 0, 0));
    expect(glow.update(5000)).toBe(true);
    expect(glow.update(6000)).toBe(true);
    expect(glow.update(7500)).toBe(false);
    expect(glow.mesh.visible).toBe(false);
  });

  it("gets round the biggest space in about the same time", () => {
    const glow = new BorderGlow();
    glow.start(outline(partsTiles([rectFrom(0, 0, 200, 200)])), { x: 0, z: 0 }, new Color(1, 0, 0));
    glow.update(0);
    expect(glow.update(2000)).toBe(true);
    expect(glow.update(2200)).toBe(false);
  });
});
