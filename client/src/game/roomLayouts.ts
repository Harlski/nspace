/** Per-room rectangular base floor - must match `server/src/roomLayouts.ts`. */
// worldcup: seasonal soccer field room (feature-flagged, deletable)
import {
  WORLDCUP_ENABLED as WORLDCUP_ENABLED_CLIENT,
  FIELD_ROOM_ID as WORLDCUP_FIELD_ROOM_ID,
  FIELD_BOUNDS as WORLDCUP_FIELD_BOUNDS,
  HUB_FIELD_DOOR as WORLDCUP_HUB_FIELD_DOOR,
  FIELD_HUB_DOOR as WORLDCUP_FIELD_HUB_DOOR,
  isMatchPitchRoomId,
} from "../worldcup/config.js";
// land: shared map of player-owned zones (feature-flagged pilot - grep "land")
import { LAND_PLAZA } from "../land/rules.js";
import { LAND_ROOM_ID, isLandRoomId } from "../land/types.js";
import { isPlaySpaceRoomId, PLAY_SPACE_BOUNDS } from "../invite/playSpaceLayout.js";

export type RoomBounds = {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
};

export const HUB_ROOM_ID = "hub";
export const CHAMBER_ROOM_ID = "chamber";
export const CANVAS_ROOM_ID = "canvas";
export const PIXEL_ROOM_ID = "pixel";
/** Hall of teleporters to public player rooms. Bounds arrive on `welcome`. */
export const PUBLIC_DIRECTORY_ROOM_ID = "directory";

/**
 * Hub center 4×4 tiles (inclusive) - no blocks (must match server `roomLayouts`).
 */
export function isHubSpawnSafeZone(x: number, z: number): boolean {
  return x >= -2 && x <= 1 && z >= -2 && z <= 1;
}

const HUB_BOUNDS: RoomBounds = {
  minX: -12,
  maxX: 12,
  minZ: -12,
  maxZ: 12,
};

/** Side limits (tiles) in the create-room form. Must match server `roomLayouts.ts`. */
export const ROOM_SIDE_MIN_TILES = 5;
export const ROOM_SIDE_MAX_TILES = 100;

/**
 * Whether a player room may gain floor at (x, z): neither side may grow past
 * {@link ROOM_SIDE_MAX_TILES}. `extent` is the room's current extent, added floor included.
 */
export function playerRoomCanGrowTo(extent: RoomBounds, x: number, z: number): boolean {
  const fits = (min: number, max: number, at: number): boolean =>
    (at >= min && at <= max) ||
    Math.max(max, at) - Math.min(min, at) + 1 <= ROOM_SIDE_MAX_TILES;
  return fits(extent.minX, extent.maxX, x) && fits(extent.minZ, extent.maxZ, z);
}

/** Max orthographic vertical extent when zoomed out in hub/commons (25×25). */
export const HUB_MAX_ZOOM_FRUSTUM = 22.9;
/** +100% zoom-out vs normal room cap while Telescope is held. */
export const TELESCOPE_ZOOM_MULTIPLIER = 2;
/** Telescope hold-to-zoom in hub/commons and chamber (default spawn). */
export const HUB_TELESCOPE_ZOOM_FRUSTUM =
  HUB_MAX_ZOOM_FRUSTUM * TELESCOPE_ZOOM_MULTIPLIER;
/** Portrait Pay / mobile: same +100% multiplier as landscape. */
export const TELESCOPE_PORTRAIT_ZOOM_MULTIPLIER = TELESCOPE_ZOOM_MULTIPLIER;
export const HUB_TELESCOPE_ZOOM_FRUSTUM_PORTRAIT = HUB_TELESCOPE_ZOOM_FRUSTUM;
/** Same hold ceiling as hub - chamber normal cap is {@link CHAMBER_MAX_ZOOM_FRUSTUM}. */
export const CHAMBER_TELESCOPE_ZOOM_FRUSTUM = HUB_TELESCOPE_ZOOM_FRUSTUM;

const CHAMBER_BOUNDS: RoomBounds = {
  minX: -6,
  maxX: 6,
  minZ: -6,
  maxZ: 6,
};

/** Max orthographic half-height when zoomed out in the chamber (world units). */
export const CHAMBER_MAX_ZOOM_FRUSTUM = 18.9;
/** Far enough out for a phone held upright to show the games on both sides of the way. */
export const ARCADE_MAX_ZOOM_FRUSTUM = 22.9;
export const ARCADE_MAX_ZOOM_FRUSTUM_PORTRAIT = 31;
/**
 * Player rooms use this fixed zoom-out instead of scaling with the floor.
 * A wide expanded room used to reach a frustum around 67.
 */
export const PLAYER_ROOM_MAX_ZOOM_FRUSTUM = 18.7;
export const CHAMBER_TELESCOPE_ZOOM_FRUSTUM_PORTRAIT =
  CHAMBER_MAX_ZOOM_FRUSTUM * TELESCOPE_PORTRAIT_ZOOM_MULTIPLIER;

/** Must match server `CHAMBER_DEFAULT_SPAWN` - session start / re-login arrival tile. */
export const CHAMBER_DEFAULT_SPAWN = { x: -5, z: 0 } as const;

const CANVAS_BOUNDS: RoomBounds = {
  minX: -15,
  maxX: 15,
  minZ: -15,
  maxZ: 15,
};

/** 500×500 floor canvas - full global grid (−250…249); stream pans across regions at partial zoom. */
const PIXEL_BOUNDS: RoomBounds = {
  minX: -250,
  maxX: 249,
  minZ: -250,
  maxZ: 249,
};

/** Hub return teleporter tile in Pixel; players spawn one tile toward +Z (in front of it). */
export const PIXEL_HUB_TELEPORTER = { x: 0, z: -12 } as const;
export const PIXEL_DEFAULT_SPAWN = { x: 0, z: -11 } as const;

export type DoorDef = {
  x: number;
  z: number;
  targetRoomId: string;
  spawnX: number;
  spawnZ: number;
};

const HUB_DOORS: DoorDef[] = [
  {
    x: 12,
    z: 0,
    targetRoomId: CHAMBER_ROOM_ID,
    spawnX: CHAMBER_DEFAULT_SPAWN.x,
    spawnZ: CHAMBER_DEFAULT_SPAWN.z,
  },
  {
    x: -12,
    z: 0,
    targetRoomId: PUBLIC_DIRECTORY_ROOM_ID,
    spawnX: 0,
    spawnZ: -1,
  },
  {
    x: -1,
    z: -12,
    targetRoomId: CANVAS_ROOM_ID,
    spawnX: 0,
    spawnZ: 14,
  },
  {
    x: 0,
    z: 12,
    targetRoomId: PIXEL_ROOM_ID,
    spawnX: PIXEL_DEFAULT_SPAWN.x,
    spawnZ: PIXEL_DEFAULT_SPAWN.z,
  },
];

const CHAMBER_DOORS: DoorDef[] = [
  {
    x: -6,
    z: 0,
    targetRoomId: HUB_ROOM_ID,
    spawnX: 11,
    spawnZ: 0,
  },
];

const CANVAS_DOORS: DoorDef[] = [
  {
    x: 0,
    z: 15,
    targetRoomId: HUB_ROOM_ID,
    spawnX: -1,
    spawnZ: -11,
  },
];

const PIXEL_DOORS: DoorDef[] = [
  {
    x: PIXEL_HUB_TELEPORTER.x,
    z: PIXEL_HUB_TELEPORTER.z,
    targetRoomId: HUB_ROOM_ID,
    spawnX: 0,
    spawnZ: 11,
  },
];

export function normalizeRoomId(roomId: string): string {
  if (roomId === "lobby") return HUB_ROOM_ID;
  return roomId;
}

const clientRoomBoundsById = new Map<string, RoomBounds>();

/** Set from server `welcome.roomBounds` for non-built-in rooms (custom codes). */
export function registerClientRoomBounds(roomId: string, bounds: RoomBounds): void {
  clientRoomBoundsById.set(normalizeRoomId(roomId), { ...bounds });
}

export function isBuiltinRoomId(roomId: string): boolean {
  const id = normalizeRoomId(roomId);
  if (WORLDCUP_ENABLED_CLIENT && id === WORLDCUP_FIELD_ROOM_ID) return true;
  if (id === LAND_ROOM_ID) return true;
  return id === HUB_ROOM_ID || id === CHAMBER_ROOM_ID || id === CANVAS_ROOM_ID || id === PIXEL_ROOM_ID;
}

/** Player-created and other custom rooms share one zoom-out cap. */
export function usesPlayerRoomZoomCap(roomId: string): boolean {
  const id = normalizeRoomId(roomId);
  if (!id || isBuiltinRoomId(id) || isLandRoomId(id)) return false;
  if (id === PUBLIC_DIRECTORY_ROOM_ID) return false;
  if (isPlaySpaceRoomId(id)) return false;
  if (id === "tutorial" || id === "tutorial-staging") return false;
  if (id === "cosmetic-gallery") return false;
  if (isMatchPitchRoomId(id)) return false;
  return true;
}

export function getRoomBaseBounds(roomId: string): RoomBounds {
  const id = normalizeRoomId(roomId);
  switch (id) {
    case HUB_ROOM_ID:
      return HUB_BOUNDS;
    case CHAMBER_ROOM_ID:
      return CHAMBER_BOUNDS;
    case CANVAS_ROOM_ID:
      return CANVAS_BOUNDS;
    case PIXEL_ROOM_ID:
      return PIXEL_BOUNDS;
    default: {
      if (id === LAND_ROOM_ID) return { ...LAND_PLAZA };
      // worldcup: field room bounds when enabled
      if (WORLDCUP_ENABLED_CLIENT && id === WORLDCUP_FIELD_ROOM_ID) {
        return { ...WORLDCUP_FIELD_BOUNDS };
      }
      if (isPlaySpaceRoomId(id)) {
        // Template-sourced Play Spaces carry welcome.roomBounds (often larger than
        // the default PLAY_SPACE_BOUNDS). Prefer the registered size so base-grid
        // floors from a user room template are not treated as off-map and culled.
        const registered = clientRoomBoundsById.get(id);
        return registered ? { ...registered } : { ...PLAY_SPACE_BOUNDS };
      }
      const b = clientRoomBoundsById.get(id);
      return b ? { ...b } : HUB_BOUNDS;
    }
  }
}

export function getDoorsForRoom(roomId: string): DoorDef[] {
  const id = normalizeRoomId(roomId);
  if (id === HUB_ROOM_ID) {
    // worldcup: add the field door to the hub when enabled
    return WORLDCUP_ENABLED_CLIENT
      ? [...HUB_DOORS, { ...WORLDCUP_HUB_FIELD_DOOR }]
      : HUB_DOORS;
  }
  if (id === CHAMBER_ROOM_ID) return CHAMBER_DOORS;
  if (id === CANVAS_ROOM_ID) return CANVAS_DOORS;
  if (id === PIXEL_ROOM_ID) return PIXEL_DOORS;
  if (id === PUBLIC_DIRECTORY_ROOM_ID) {
    return [
      {
        x: 0,
        z: -2,
        targetRoomId: HUB_ROOM_ID,
        spawnX: -11,
        spawnZ: 0,
      },
    ];
  }
  // worldcup: field room door back to the hub
  if (WORLDCUP_ENABLED_CLIENT && id === WORLDCUP_FIELD_ROOM_ID) {
    return [{ ...WORLDCUP_FIELD_HUB_DOOR }];
  }
  return [];
}
