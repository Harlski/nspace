import { describe, expect, it } from "vitest";
import { REACH_ANYWHERE, aimLand, besideZone, type LandAim } from "./placement.js";
import { LAND_PLAZA, LandGrid, partsTiles, rectFrom, rectHas } from "./rules.js";

const aim = (over: Partial<LandAim>): LandAim => ({ at: { x: 0, z: 0 }, w: 10, h: 10, extend: null, whole: false, reach: 8, ...over });

describe("aimLand", () => {
  it("keeps finding whole plots as the map fills up", () => {
    const grid = new LandGrid();
    for (let i = 1; i <= 40; i++) {
      const w = 5 + (i % 11);
      const h = 5 + ((i * 7) % 11);
      const spot = aimLand(grid, aim({ w, h, whole: true, reach: REACH_ANYWHERE }));
      expect(spot.problem).toBeNull();
      expect(spot.tiles.length).toBe(w * h);
      grid.own(spot.tiles, i);
    }
  });

  it("stays under the pointer when part of the selection is free", () => {
    const spot = aimLand(new LandGrid(), aim({ at: { x: LAND_PLAZA.maxX + 2, z: 0 } }));
    expect(spot.problem).toBeNull();
    expect(spot.area.minX).toBe(LAND_PLAZA.maxX + 2 - 4);
    expect(spot.tiles.length).toBeLessThan(100);
    expect(spot.tiles.every((t) => !rectHas(LAND_PLAZA, t.x, t.z))).toBe(true);
  });

  it("slides to the nearest path when it floats in the open, but not across the map", () => {
    const grid = new LandGrid();
    expect(aimLand(grid, aim({ at: { x: 20, z: 0 } })).tiles.length).toBe(100);
    const far = aimLand(grid, aim({ at: { x: 60, z: 60 } }));
    expect(far.problem).toBe("not_connected");
    expect(far.area.minX).toBe(56);
  });

  it("extends whichever own zone is pointed at, and joins two across their path", () => {
    const grid = new LandGrid();
    const x = LAND_PLAZA.maxX + 3;
    const left = { id: 1, parts: [rectFrom(x, 0, 10, 10)] };
    const right = { id: 2, parts: [rectFrom(x + 12, 0, 10, 10)] };
    for (const z of [left, right]) grid.own(partsTiles(z.parts), z.id);
    const extend = [left, right];
    const over = aimLand(grid, aim({ at: { x: x + 11, z: 4 }, extend }));
    expect([over.problem, over.tiles.length]).toEqual([null, 20]);
    expect([over.growId, ...over.joins].sort()).toEqual([1, 2]);
    const far = aimLand(grid, aim({ at: { x: x + 24, z: 4 }, extend }));
    expect([far.growId, far.joins]).toEqual([2, []]);
    expect(aimLand(grid, aim({ at: { x: x + 60, z: 4 }, extend })).problem).toBe("not_touching");
    // As a new zone the same spot has nothing to sell.
    expect(aimLand(grid, aim({ at: { x: x + 11, z: 4 }, w: 5, h: 5 })).problem).toBe("no_land");
    expect(besideZone(partsTiles(right.parts), [left])).toBe(true);
    expect(besideZone(partsTiles([rectFrom(x + 13, 0, 5, 5)]), [left])).toBe(false);
  });
});
