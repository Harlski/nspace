import { describe, expect, it } from "vitest";
import {
  DIRECTORY_IDENTICON_MAX_PORTION,
  DIRECTORY_IDENTICON_TARGET_PX,
  DIRECTORY_NAME_REVEAL_BLOCKS,
  directoryIdenticonDip,
  directoryIdenticonLocalY,
  directoryIdenticonWorldSize,
  directoryRoomNameVisible,
} from "./directoryPortalChrome.js";

describe("directoryRoomNameVisible", () => {
  it("shows the name on the portal tile and at exactly 3 blocks", () => {
    expect(directoryRoomNameVisible(4, 8, 4, 8)).toBe(true);
    expect(directoryRoomNameVisible(7, 8, 4, 8)).toBe(true);
    expect(DIRECTORY_NAME_REVEAL_BLOCKS).toBe(3);
  });

  it("hides the name past 3 blocks, including a long diagonal", () => {
    expect(directoryRoomNameVisible(7.01, 8, 4, 8)).toBe(false);
    expect(directoryRoomNameVisible(6.2, 10.2, 4, 8)).toBe(false);
  });
});

describe("directoryIdenticonWorldSize", () => {
  it("uses the screen target when that still fits inside the pillar", () => {
    const worldPerPixel = 0.01;
    expect(directoryIdenticonWorldSize(worldPerPixel, 1)).toBeCloseTo(
      DIRECTORY_IDENTICON_TARGET_PX * worldPerPixel,
    );
  });

  it("caps the face to a portion of the teleporter when zoomed out", () => {
    const size = directoryIdenticonWorldSize(0.05, 1);
    expect(size).toBeCloseTo(DIRECTORY_IDENTICON_MAX_PORTION);
    expect(size).toBeLessThan(1);
  });

  it("shrinks with a narrower portal", () => {
    expect(directoryIdenticonWorldSize(1, 0.5)).toBeCloseTo(
      0.5 * DIRECTORY_IDENTICON_MAX_PORTION,
    );
  });
});

describe("directoryIdenticonLocalY", () => {
  it("rests the face in the top of the pillar and dips downward", () => {
    const height = 2.72;
    const diameter = 0.5;
    const rest = directoryIdenticonLocalY(height, diameter, 0);
    expect(rest).toBeCloseTo(height / 2 - diameter / 2 - diameter * 0.22);
    const dipped = directoryIdenticonLocalY(height, diameter, 0.05);
    expect(dipped).toBeCloseTo(rest - 0.05);
    expect(dipped + diameter / 2).toBeLessThanOrEqual(height / 2);
  });

  it("keeps the hover inside the pillar", () => {
    const diameter = 0.78;
    const height = 2.72;
    for (let t = 0; t < 4; t += 0.15) {
      const dip = directoryIdenticonDip(t, 0.4, diameter);
      const y = directoryIdenticonLocalY(height, diameter, dip);
      expect(dip).toBeGreaterThanOrEqual(0);
      expect(dip).toBeLessThanOrEqual(diameter * 0.1 + 1e-9);
      expect(y + diameter / 2).toBeLessThanOrEqual(height / 2 + 1e-9);
      expect(y - diameter / 2).toBeGreaterThan(0);
    }
  });
});
