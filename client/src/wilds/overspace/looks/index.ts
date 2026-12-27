import { cloudbank } from "./cloudbank.js";
import { lanterns } from "./lanterns.js";
import { nightGarden } from "./nightGarden.js";
import { pieces } from "./pieces.js";
import { shadow } from "./shadow.js";
import type { OverspaceLook } from "./types.js";
import { WORLD_LOOKS } from "./worlds/index.js";

/** Looks that are the same wherever you fell. */
const FIXED = [cloudbank, lanterns, pieces, shadow, nightGarden] as const;
/** From here on, a pick is the look of a zone (11 = zone 1), wherever you fell. */
const ZONES_FROM = 10;

/** 0 = in the style of the zone you fell in: what players get. The others are for the FX lab. */
export type OverspaceLookId = 0 | 1 | 2 | 3 | 4 | 5 | 11 | 12 | 13 | 14 | 15 | 16;
export const OVERSPACE_LOOK_NAMES: Record<OverspaceLookId, string> = {
  0: "Zone you fell in",
  1: "Cloudbank",
  2: "Lanterns",
  3: "Pieces",
  4: "Shadow",
  5: "Night garden",
  11: "Meadow",
  12: "Mire",
  13: "Crystal Hollow",
  14: "Ember Ridge",
  15: "Frostfell",
  16: "Stormcrown",
};
export const OVERSPACE_LOOK_IDS = Object.keys(OVERSPACE_LOOK_NAMES).map(Number) as OverspaceLookId[];

/** `zone` 1..6, or 0 when nobody knows any more where the player fell. */
export function overspaceLook(id: OverspaceLookId, zone: number): OverspaceLook {
  const world = WORLD_LOOKS[(id > ZONES_FROM ? id - ZONES_FROM : zone) - 1];
  return (id === 0 || id > ZONES_FROM ? world : FIXED[id - 1]) ?? cloudbank;
}

export type { LookContext, LookFrame, LookScene, OverspaceLook } from "./types.js";
