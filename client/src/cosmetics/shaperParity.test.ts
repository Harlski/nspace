import { describe, expect, it } from "vitest";
import { SHAPER_CATALOG } from "../../../server/src/shaperCatalog.js";
import { getCosmeticPrefabDef } from "./cosmeticPrefabRegistry.js";
import { bubbleLookFor, deployableLookFor, nameplateLookFor } from "./cosmeticLooks.js";
import { styleLineForPreset } from "./wardrobeStyleLines.js";

describe("The Shaper catalog parity", () => {
  it("every server Shaper row has a client Look in the matching Slot", () => {
    for (const row of SHAPER_CATALOG) {
      if (row.slot === "aura" || row.slot === "trail") {
        expect(getCosmeticPrefabDef(row.presetId)?.slot, row.presetId).toBe(row.slot);
        expect(styleLineForPreset(row.presetId)?.slot, row.presetId).toBe(row.slot);
      } else if (row.slot === "nameplate") {
        expect(nameplateLookFor(row.presetId), row.presetId).not.toBeNull();
      } else if (row.slot === "chatBubble") {
        expect(bubbleLookFor(row.presetId), row.presetId).not.toBeNull();
      } else {
        expect(deployableLookFor(row.presetId), row.presetId).not.toBeNull();
      }
    }
  });

  it("Shaper designs use procedural glyphs only (no texture pack)", () => {
    for (const row of SHAPER_CATALOG) {
      const def = getCosmeticPrefabDef(row.presetId);
      if (!def) continue;
      expect(JSON.stringify(def), row.presetId).not.toContain('"file"');
    }
  });
});
