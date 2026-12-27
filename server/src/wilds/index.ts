export {
  WILDS_DISPLAY_NAME,
  WILDS_ENABLED,
  WILDS_GRAVE_FAST_TRAVEL,
  WILDS_NIM_REWARD_SCALE,
  WILDS_ROOM_ID,
  WILDS_TICK_MS,
} from "./config.js";
export {
  WildsEngine,
  type WildsHost,
  type BoardWire as WildsBoardWire,
  type WildsOutMsg,
  type WildsPlayerView,
  type WildsZoneSnapshot,
} from "./engine.js";
export {
  WILDS_BOUNDS,
  WILDS_HUB_DOOR,
  WILDS_SPAWN,
  ZONES as WILDS_ZONES,
  wildsFloorColors,
  wildsStaticBlockedTiles,
  zoneByRoomId as wildsZoneByRoomId,
  type ZoneDef as WildsZoneDef,
} from "./layout.js";
export {
  OVERSPACE_BOUNDS,
  OVERSPACE_PORTAL,
  OVERSPACE_ROOM_ID,
  OVERSPACE_SCENERY,
  OVERSPACE_SPAWNS,
  Overspace,
  overspaceExtraFloor,
} from "./overspace.js";
export { WildsWorld, type WildsSnapshot } from "./world.js";
export { utcDay as wildsUtcDay } from "./ranked.js";
export type { WildsProgressEvent } from "./progress.js";
export { flushWildsPersistNow, loadWildsSnapshot, scheduleWildsPersist } from "./store.js";

/** Inbound message types owned by the Wilds module. */
export const WILDS_INBOUND_TYPES: ReadonlySet<string> = new Set([
  "wildsEngage",
  "wildsPlace",
  "wildsRemove",
  "wildsPong",
  "wildsPickAbility",
  "wildsEat",
  "wildsTravel",
  "wildsRankedStart",
  "wildsBoard",
  "wildsDevKnockout",
]);
