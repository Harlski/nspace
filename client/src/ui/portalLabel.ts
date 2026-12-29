import { t } from "@nspace/i18n";
import { COSMETIC_SHOP_ROOM_ID } from "../cosmetics/galleryTypes.js";
import {
  CANVAS_ROOM_ID,
  CHAMBER_ROOM_ID,
  HUB_ROOM_ID,
  normalizeRoomId,
  PIXEL_ROOM_ID,
  PUBLIC_DIRECTORY_ROOM_ID,
} from "../game/roomLayouts.js";
import { isWildsRoomId } from "../wilds/types.js";
import { FIELD_ROOM_ID } from "../worldcup/config.js";

/** Longer names are cut, so the button fits a narrow phone. Room names have up to 48 characters. */
const NAME_MAX = 28;

/** For rooms that an admin keeps out of the room list, and The Shaper, which is never in it. */
const BUILTIN_NAMES: Record<string, string> = {
  [CHAMBER_ROOM_ID]: "Hub",
  [HUB_ROOM_ID]: "Commons",
  [CANVAS_ROOM_ID]: "Canvas",
  [PIXEL_ROOM_ID]: "Pixel",
  [PUBLIC_DIRECTORY_ROOM_ID]: "Public Rooms",
  [FIELD_ROOM_ID]: "Free Play Field",
  [COSMETIC_SHOP_ROOM_ID]: "The Shaper",
};

/**
 * Text of the button on a door or teleporter: "Enter Commons". Just "Enter" within one room and for
 * a room that is not in this player's list, because it is private or gone.
 */
export function portalLabel(opts: {
  hereRoomId: string;
  targetRoomId: string;
  /** This player's room list. */
  rooms: readonly { id: string; displayName: string }[];
  /** Name saved in the teleporter. The Wilds are in no player's list, so it counts there. */
  savedName?: string;
}): string {
  const target = normalizeRoomId(opts.targetRoomId);
  if (target === normalizeRoomId(opts.hereRoomId)) return t("portal.enter");
  const name =
    opts.rooms.find((r) => normalizeRoomId(r.id) === target)?.displayName.trim() ||
    BUILTIN_NAMES[target] ||
    (isWildsRoomId(target) ? opts.savedName?.trim() : "");
  if (!name) return t("portal.enter");
  const chars = Array.from(name);
  const room = chars.length > NAME_MAX ? `${chars.slice(0, NAME_MAX - 1).join("").trimEnd()}…` : name;
  return t("portal.enterRoom", { room });
}
