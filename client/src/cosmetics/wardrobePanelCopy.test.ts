import { describe, expect, it } from "vitest";
import {
  WARDROBE_SLOT_EMPTY_COPY,
  wardrobeSlotShowsEmptyIcon,
  wardrobeSlotStatusLabel,
} from "./wardrobePanel.js";

describe("wardrobe empty slot status", () => {
  it("treats unequipped nameplate/chatBubble like aura (no coming-soon stop icon)", () => {
    for (const slot of ["nameplate", "chatBubble", "aura", "trail"] as const) {
      const input = {
        slot,
        presetName: "None" as const,
        ownedSelectableCount: 0,
      };
      expect(wardrobeSlotShowsEmptyIcon(input)).toBe(false);
      expect(wardrobeSlotStatusLabel(input)).toBe("None");
    }
  });

  it("keeps empty-slot screen-reader copy available", () => {
    expect(WARDROBE_SLOT_EMPTY_COPY).toMatch(/unlock/i);
  });
});
