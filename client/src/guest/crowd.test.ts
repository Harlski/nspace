import { describe, expect, it } from "vitest";
import { withoutNames } from "./crowd.js";

const guest = (n: number, x: number) => ({ address: `guest:arcade-${n}`, x, z: 0 });

describe("names in a crowd", () => {
  it("shows everybody's while there are few", () => {
    expect(withoutNames({ x: 0, z: 0 }, Array.from({ length: 8 }, (_, i) => guest(i, i))).size).toBe(0);
  });
  it("keeps the nearest guests and everybody with an account", () => {
    const others = [...Array.from({ length: 12 }, (_, i) => guest(i, 12 - i)), { address: "NQ07", x: 50, z: 50 }];
    const hidden = withoutNames({ x: 0, z: 0 }, others);
    expect([...hidden].sort()).toEqual([0, 1, 2, 3, 4, 5, 6, 7].map((n) => `guest:arcade-${n}`).sort());
  });
});
