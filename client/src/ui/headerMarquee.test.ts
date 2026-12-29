import { describe, expect, it } from "vitest";
import { tickerPageStarts } from "./headerMarquee.js";

/** Names side by side, as in the ticker. */
function row(...widths: number[]): { left: number; width: number }[] {
  let left = 0;
  return widths.map((width) => {
    const e = { left, width };
    left += width + 10;
    return e;
  });
}

describe("tickerPageStarts", () => {
  it("needs one page when everything fits", () => {
    expect(tickerPageStarts(row(100, 100, 100), 320)).toEqual([0]);
    expect(tickerPageStarts([], 320)).toEqual([0]);
  });

  it("starts the next page at the first name that was cut off", () => {
    expect(tickerPageStarts(row(100, 100, 100, 100, 100), 250)).toEqual([0, 220, 440]);
  });

  it("shows every name whole on some page, and moves on past one that is too wide", () => {
    const entries = row(120, 90, 200, 60, 400, 80, 150, 30);
    const starts = tickerPageStarts(entries, 300);
    for (const e of entries) {
      if (e.width > 300) expect(starts).toContain(e.left);
      else expect(starts.some((s) => e.left >= s && e.left + e.width <= s + 300)).toBe(true);
    }
    expect(starts.at(-1)).toBeGreaterThan(entries[4]!.left);
  });
});
