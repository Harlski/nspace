import { describe, expect, it } from "vitest";
import { boundsOf, busyBounds, cellAt, HeatScale } from "./heatScale.js";

/** One row of tiles with these amounts. */
function row(amounts: number[]): number[] {
  return amounts.flatMap((n, x) => [x, 0, n, 1]);
}

describe("HeatScale", () => {
  it("gets brighter with the amount, one hue", () => {
    const s = new HeatScale(row(Array.from({ length: 200 }, (_, i) => i + 1)));
    const lightness = [1, 40, 100, 190].map((n) => s.color(n).slice(0, 3).reduce((a, b) => a + b, 0));
    expect([...lightness].sort((a, b) => a - b)).toEqual(lightness);
  });

  it("does not let one tile darken all others", () => {
    const s = new HeatScale(row([...Array.from({ length: 200 }, (_, i) => 10 + i), 1_000_000]));
    expect(s.top).toBeLessThan(300);
    expect(s.max).toBe(1_000_000);
    expect(s.level(1_000_000)).toBe(1);
  });

  it("handles rooms with very little in them", () => {
    expect(new HeatScale(row([1, 1, 1])).level(1)).toBe(1);
    expect(new HeatScale(row([1, 1, 1])).ticks()).toEqual([1]);
    expect(new HeatScale(row([1, 2, 5])).ticks()).toEqual([1, 2, 5]);
    expect(new HeatScale([]).level(1)).toBe(1);
  });
});

it("frames where people walk, not one stray tile", () => {
  const cells = [0, 0, 5000, 9, 10, 4, 5000, 9, 200, 200, 1, 1];
  const heat = { walks: 1, guessedWalks: 0, cells: { walk: cells } };
  expect(busyBounds(heat)).toEqual({ minX: 0, maxX: 10, minZ: 0, maxZ: 4 });
  expect(boundsOf(heat)).toEqual({ minX: 0, maxX: 200, minZ: 0, maxZ: 200 });
  expect(cellAt(cells, 10, 4)).toEqual({ amount: 5000, players: 9 });
  expect(cellAt(cells, 1, 1)).toBeNull();
});
