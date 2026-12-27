import { describe, expect, it } from "vitest";
import { patronRows } from "./patronsBoard.js";
import { FIRE, fireCubes } from "./voxelFire.js";

describe("patronRows", () => {
  it("stands still, in the middle, while everyone fits", () => {
    expect(patronRows(0, 5)).toEqual([]);
    expect(patronRows(1, 5)).toEqual([{ index: 0, y: 140 }]);
    expect(patronRows(3, 5)).toEqual(patronRows(3, 99));
  });

  it("rolls through everyone in order and never leaves a gap", () => {
    for (const count of [4, 7, 60]) {
      const seen = new Set<number>();
      for (let s = 0; s < count * 3; s += 0.5) {
        const rows = patronRows(count, s);
        expect(rows[0]!.y).toBeLessThan(40);
        expect(rows.at(-1)!.y).toBeGreaterThan(240);
        rows.forEach((row, i) => {
          seen.add(row.index);
          if (i) expect(row.index).toBe((rows[i - 1]!.index + 1) % count);
        });
      }
      expect(seen.size).toBe(count);
    }
  });
});

describe("fireCubes", () => {
  it("stays in the picture, keeps the frame whole and leaves the names alone", () => {
    const last = FIRE.frame - 1;
    for (const start of [0, 1_798_000_000]) {
      for (let s = start; s < start + 20; s += 0.25) {
        const cubes = fireCubes(s);
        const frame = new Set<string>();
        for (const { x, y } of cubes) {
          expect(x >= -FIRE.side && x <= last + FIRE.side && y >= -FIRE.top && y <= last).toBe(true);
          const names = x > 0 && x < last && y > 0 && y < last - 1;
          expect(names).toBe(false);
          if (x === 0 || x === last || y === 0 || y === last) if (x >= 0 && x <= last && y >= 0) frame.add(`${x},${y}`);
        }
        expect(frame.size).toBe(4 * last);
      }
    }
  });
});
