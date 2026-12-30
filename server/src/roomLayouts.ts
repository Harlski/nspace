/** Per-room rectangular base floor (integer tile indices, inclusive). */
import { getConnectedModeSetting, isPublicRoomsHallEnabled } from "./adminRuntimeSettingsStore.js";
import {
  getBuiltinRoomDisplayName,
  getBuiltinRoomIsPublic,
} from "./builtinRoomNames.js";
import {
  createDynamicRoom,
  createOfficialDynamicRoom,
  getDynamicRoomLand,
  getDynamicRoomBounds,
  hasDynamicRoom,
  listDeletedDynamicRooms,
  listDynamicRooms,
  loadRoomRegistry,
  type RoomBackgroundNeutral,
} from "./roomRegistry.js";
import {
  HUB_TO_DIRECTORY_DOOR,
  PUBLIC_DIRECTORY_DOOR,
  PUBLIC_DIRECTORY_ROOM_ID,
  getPublicDirectoryBounds,
} from "./publicDirectory.js";
// worldcup: seasonal soccer field room (feature-flagged, deletable)
import {
  WORLDCUP_ENABLED,
  FIELD_ROOM_ID as WORLDCUP_FIELD_ROOM_ID,
  FIELD_BOUNDS as WORLDCUP_FIELD_BOUNDS,
  HUB_FIELD_DOOR as WORLDCUP_HUB_FIELD_DOOR,
  FIELD_HUB_DOOR as WORLDCUP_FIELD_HUB_DOOR,
  isMatchPitchRoomId as isWorldcupMatchPitchId,
} from "./worldcup/config.js";
import { GAME_WORLD_BOUNDS, isGameWorldRoomId } from "./gameWorlds.js";
import { isInviteLobbyRoomId as isDirectInviteLobbyId } from "./directInvite/config.js";
import { PLAY_SPACE_BOUNDS } from "./directInvite/playSpaceLayout.js";
import { TUTORIAL_ROOM_ID, TUTORIAL_STAGING_ROOM_ID } from "./tutorial/roomIds.js";
import { TUTORIAL_DEFAULT_BOUNDS } from "./tutorialTemplate/bootstrapShell.js";
import {
  COSMETIC_GALLERY_BOUNDS,
  COSMETIC_GALLERY_ROOM_ID,
  isCosmeticGalleryRoom,
  isShaperReachable,
} from "./cosmeticGallery.js";
import { ATELIER_EXIT_DOOR } from "./shaperAtelier.js";
// wilds: dev gathering / combat room (feature-flagged, deletable - grep "wilds")
import {
  WILDS_DISPLAY_NAME,
  WILDS_ENABLED,
  WILDS_ROOM_ID,
} from "./wilds/config.js";
// land: shared map of player-owned zones (feature-flagged pilot - grep "land")
import { landExists } from "./land/access.js";
import { LAND_DISPLAY_NAME, LAND_HUB_DOOR, LAND_ROOM_ID } from "./land/config.js";
import { LAND_PLAZA } from "./land/rules.js";
import { WILDS_BOUNDS, WILDS_HUB_DOOR, ZONES as WILDS_ZONES } from "./wilds/layout.js";
import { OVERSPACE_BOUNDS, OVERSPACE_ROOM_ID } from "./wilds/overspace.js";
import { ARCADE_ROOM_ID, ARCADE_ROOM_IDS, arcadePlan, isArcadeRoomId } from "./guests/arcadeRoom.js";
import { EXPERIENCE_HALL_ROOM_ID, HALL_EXIT, hallBounds } from "./hall/rooms.js";

const WILDS_ZONE_ROOM_IDS: ReadonlySet<string> = new Set(WILDS_ZONES.map((z) => z.roomId));

export type RoomBounds = {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
};

export type PlaySpaceRoomRuntime = {
  backgroundHueDeg: number | null;
  backgroundNeutral: RoomBackgroundNeutral | null;
  joinSpawn: { x: number; z: number } | null;
};

const playSpaceBoundsByRoomId = new Map<string, RoomBounds>();
const playSpaceRuntimeByRoomId = new Map<string, PlaySpaceRoomRuntime>();

export function registerPlaySpaceRoomRuntime(
  roomId: string,
  runtime: PlaySpaceRoomRuntime & { bounds: RoomBounds }
): void {
  const id = roomId.trim();
  playSpaceBoundsByRoomId.set(id, { ...runtime.bounds });
  playSpaceRuntimeByRoomId.set(id, {
    backgroundHueDeg: runtime.backgroundHueDeg,
    backgroundNeutral: runtime.backgroundNeutral,
    joinSpawn: runtime.joinSpawn,
  });
}

export function clearPlaySpaceRoomRuntime(roomId: string): void {
  const id = roomId.trim();
  playSpaceBoundsByRoomId.delete(id);
  playSpaceRuntimeByRoomId.delete(id);
}

export function getPlaySpaceRoomRuntime(roomId: string): PlaySpaceRoomRuntime | null {
  return playSpaceRuntimeByRoomId.get(roomId.trim()) ?? null;
}

/** Update Join Spawn for a play-space-style room (tutorial, invite lobby). */
export function setPlaySpaceJoinSpawn(
  roomId: string,
  joinSpawn: { x: number; z: number } | null
): boolean {
  const id = roomId.trim();
  const runtime = playSpaceRuntimeByRoomId.get(id);
  if (!runtime) return false;
  runtime.joinSpawn =
    joinSpawn == null
      ? null
      : { x: Math.floor(joinSpawn.x), z: Math.floor(joinSpawn.z) };
  return true;
}

/** Update ambient sky for a play-space-style room (tutorial, invite lobby). */
export function setPlaySpaceBackground(
  roomId: string,
  state: {
    hueDeg?: number | null;
    neutral?: RoomBackgroundNeutral | null;
  }
): boolean {
  const id = roomId.trim();
  const runtime = playSpaceRuntimeByRoomId.get(id);
  if (!runtime) return false;
  if (state.hueDeg !== undefined) {
    runtime.backgroundHueDeg = state.hueDeg;
    if (state.hueDeg !== null) {
      runtime.backgroundNeutral = null;
    }
  }
  if (state.neutral !== undefined) {
    runtime.backgroundNeutral = state.neutral;
    if (state.neutral !== null) {
      runtime.backgroundHueDeg = null;
    }
  }
  return true;
}

export const HUB_ROOM_ID = "hub";
/** Smaller instance space reachable from the hub. */
export const CHAMBER_ROOM_ID = "chamber";
/** Collaborative canvas room where players claim tiles with their identicons. */
export const CANVAS_ROOM_ID = "canvas";
/** Floor-only collaborative paint board (no object placement). */
export const PIXEL_ROOM_ID = "pixel";

/**
 * Hub center 4×4 tiles (inclusive indices) - no blocks may be placed here.
 * Centered on spawn (0,0): x,z ∈ [-2, 1].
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

const CHAMBER_BOUNDS: RoomBounds = {
  minX: -6,
  maxX: 6,
  minZ: -6,
  maxZ: 6,
};

/** Default spawn for the chamber (hub east door arrival). All sessions start here. */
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
  /** Arrival tile in the destination room: the door back, where that room has one. */
  spawnX: number;
  spawnZ: number;
};

/** Both ends of the built-in links: each door puts you on the door at the other end. */
const HUB_CHAMBER_DOOR = { x: 12, z: 0 } as const;
const CHAMBER_HUB_DOOR = { x: -6, z: 0 } as const;
const HUB_CANVAS_DOOR = { x: -1, z: -12 } as const;
const CANVAS_HUB_DOOR = { x: 0, z: 15 } as const;
const HUB_PIXEL_DOOR = { x: 0, z: 12 } as const;

const HUB_DOORS: DoorDef[] = [
  {
    ...HUB_CHAMBER_DOOR,
    targetRoomId: CHAMBER_ROOM_ID,
    spawnX: CHAMBER_HUB_DOOR.x,
    spawnZ: CHAMBER_HUB_DOOR.z,
  },
  {
    ...HUB_CANVAS_DOOR,
    targetRoomId: CANVAS_ROOM_ID,
    spawnX: CANVAS_HUB_DOOR.x,
    spawnZ: CANVAS_HUB_DOOR.z,
  },
  {
    ...HUB_PIXEL_DOOR,
    targetRoomId: PIXEL_ROOM_ID,
    spawnX: PIXEL_HUB_TELEPORTER.x,
    spawnZ: PIXEL_HUB_TELEPORTER.z,
  },
];

const CHAMBER_DOORS: DoorDef[] = [
  {
    ...CHAMBER_HUB_DOOR,
    targetRoomId: HUB_ROOM_ID,
    spawnX: HUB_CHAMBER_DOOR.x,
    spawnZ: HUB_CHAMBER_DOOR.z,
  },
];

/** East-edge Hub door into The Shaper (only while The Shaper is reachable). */
export const CHAMBER_SHAPER_DOOR = { x: 6, z: 0 } as const;

/** Hub tile where players land when leaving the maze (also used when maze entry is denied). */
export const HUB_MAZE_EXIT_SPAWN = { x: -1, z: -11 } as const;

/** Everyone starts the maze here, on its door. */
export const MAZE_START = CANVAS_HUB_DOOR;

const CANVAS_DOORS: DoorDef[] = [
  {
    ...CANVAS_HUB_DOOR,
    targetRoomId: HUB_ROOM_ID,
    spawnX: HUB_CANVAS_DOOR.x,
    spawnZ: HUB_CANVAS_DOOR.z,
  },
];

const PIXEL_DOORS: DoorDef[] = [
  {
    x: PIXEL_HUB_TELEPORTER.x,
    z: PIXEL_HUB_TELEPORTER.z,
    targetRoomId: HUB_ROOM_ID,
    spawnX: HUB_PIXEL_DOOR.x,
    spawnZ: HUB_PIXEL_DOOR.z,
  },
];

const BUILTIN_ROOM_IDS = new Set([
  HUB_ROOM_ID,
  CHAMBER_ROOM_ID,
  CANVAS_ROOM_ID,
  PIXEL_ROOM_ID,
  PUBLIC_DIRECTORY_ROOM_ID,
  TUTORIAL_ROOM_ID,
  TUTORIAL_STAGING_ROOM_ID,
  // wilds: reserve the zone ids even when disabled so no player room can claim them
  ...WILDS_ZONE_ROOM_IDS,
  OVERSPACE_ROOM_ID,
  // land: reserved even when disabled, for the same reason
  LAND_ROOM_ID,
  EXPERIENCE_HALL_ROOM_ID,
  ...ARCADE_ROOM_IDS,
]);
loadRoomRegistry(BUILTIN_ROOM_IDS);

/** wilds: true for any Wilds zone room (zone 1 is `WILDS_ROOM_ID`) while the feature is on. */
export function isWildsRoomId(roomId: string): boolean {
  return WILDS_ENABLED && WILDS_ZONE_ROOM_IDS.has(normalizeRoomId(roomId));
}

/** wilds: the island knocked-out players come to. Not a zone: no enemies, no Wilds HUD. */
export function isOverspaceRoomId(roomId: string): boolean {
  return WILDS_ENABLED && normalizeRoomId(roomId) === OVERSPACE_ROOM_ID;
}

/** land: true for the Land map while there is one, and for official rooms that sell (or sold) land. */
export function isLandRoomId(roomId: string): boolean {
  const id = normalizeRoomId(roomId);
  return id === LAND_ROOM_ID ? landExists() : getDynamicRoomLand(id) !== null;
}

/** Legacy default websocket room id maps to hub. */
export function normalizeRoomId(roomId: string): string {
  if (roomId === "lobby") return HUB_ROOM_ID;
  return roomId;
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
    case PUBLIC_DIRECTORY_ROOM_ID:
      return getPublicDirectoryBounds();
    case TUTORIAL_ROOM_ID:
    case TUTORIAL_STAGING_ROOM_ID:
      return { ...TUTORIAL_DEFAULT_BOUNDS };
    default:
      if (isWildsRoomId(id)) {
        // wilds: open-world zones are larger than the skeleton zones
        const zone = WILDS_ZONES.find((z) => z.roomId === normalizeRoomId(id));
        return { ...(zone?.bounds ?? WILDS_BOUNDS) };
      }
      if (isOverspaceRoomId(id)) return { ...OVERSPACE_BOUNDS };
      // land: only the plaza is base floor; zones and paths are extra floor laid as they are unlocked
      if (id === LAND_ROOM_ID) return { ...LAND_PLAZA };
      if (isCosmeticGalleryRoom(id)) {
        return { ...COSMETIC_GALLERY_BOUNDS };
      }
      // hall: the Experience Hall, the room of a run in there, and the Arcade
      const hall = hallBounds(id);
      if (hall) return hall;
      // worldcup: field room + ephemeral 1v1 Match Pitches reuse the field bounds when enabled
      if (
        WORLDCUP_ENABLED &&
        (id === WORLDCUP_FIELD_ROOM_ID || isWorldcupMatchPitchId(id))
      ) {
        return WORLDCUP_FIELD_BOUNDS;
      }
      if (isGameWorldRoomId(id)) return GAME_WORLD_BOUNDS;
      // directInvite: ephemeral Play Space lounge (shared template, not the soccer pitch)
      if (isDirectInviteLobbyId(id)) {
        return playSpaceBoundsByRoomId.get(id) ?? PLAY_SPACE_BOUNDS;
      }
      return getDynamicRoomBounds(id) ?? HUB_BOUNDS;
  }
}

/** The Public Rooms hall while an admin has it switched off: nobody may enter or see it. */
export function isClosedPublicRoomsHall(roomId: string): boolean {
  return normalizeRoomId(roomId) === PUBLIC_DIRECTORY_ROOM_ID && !isPublicRoomsHallEnabled();
}

/** Door tiles (walkable base cells); stepping on them triggers a client transfer. */
export function getDoorsForRoom(roomId: string): DoorDef[] {
  const id = normalizeRoomId(roomId);
  if (id === HUB_ROOM_ID) {
    // worldcup: add the field door to the hub when enabled
    const doors = WORLDCUP_ENABLED
      ? [...HUB_DOORS, WORLDCUP_HUB_FIELD_DOOR]
      : [...HUB_DOORS];
    if (isPublicRoomsHallEnabled()) {
      doors.push({
        x: HUB_TO_DIRECTORY_DOOR.x,
        z: HUB_TO_DIRECTORY_DOOR.z,
        targetRoomId: PUBLIC_DIRECTORY_ROOM_ID,
        spawnX: PUBLIC_DIRECTORY_DOOR.x,
        spawnZ: PUBLIC_DIRECTORY_DOOR.z,
      });
    }
    return doors;
  }
  if (id === PUBLIC_DIRECTORY_ROOM_ID) {
    return [
      {
        x: PUBLIC_DIRECTORY_DOOR.x,
        z: PUBLIC_DIRECTORY_DOOR.z,
        targetRoomId: HUB_ROOM_ID,
        spawnX: HUB_TO_DIRECTORY_DOOR.x,
        spawnZ: HUB_TO_DIRECTORY_DOOR.z,
      },
    ];
  }
  if (id === CHAMBER_ROOM_ID) {
    if (!isShaperReachable()) return CHAMBER_DOORS;
    return [
      ...CHAMBER_DOORS,
      {
        x: CHAMBER_SHAPER_DOOR.x,
        z: CHAMBER_SHAPER_DOOR.z,
        targetRoomId: COSMETIC_GALLERY_ROOM_ID,
        spawnX: ATELIER_EXIT_DOOR.x,
        spawnZ: ATELIER_EXIT_DOOR.z,
      },
    ];
  }
  // The Shaper: the Atelier entry arch leads back to the Hub, onto the Shaper door.
  if (isCosmeticGalleryRoom(id)) {
    return [
      {
        x: ATELIER_EXIT_DOOR.x,
        z: ATELIER_EXIT_DOOR.z,
        targetRoomId: CHAMBER_ROOM_ID,
        spawnX: CHAMBER_SHAPER_DOOR.x,
        spawnZ: CHAMBER_SHAPER_DOOR.z,
      },
    ];
  }
  if (id === CANVAS_ROOM_ID) return CANVAS_DOORS;
  if (id === PIXEL_ROOM_ID) return PIXEL_DOORS;
  // wilds: west-edge door back to the Hub (chamber) default spawn
  if (isWildsRoomId(id)) {
    return [
      {
        x: WILDS_HUB_DOOR.x,
        z: WILDS_HUB_DOOR.z,
        targetRoomId: CHAMBER_ROOM_ID,
        spawnX: CHAMBER_DEFAULT_SPAWN.x,
        spawnZ: CHAMBER_DEFAULT_SPAWN.z,
      },
    ];
  }
  if (isLandRoomId(id)) {
    return [
      {
        x: LAND_HUB_DOOR.x,
        z: LAND_HUB_DOOR.z,
        targetRoomId: CHAMBER_ROOM_ID,
        spawnX: CHAMBER_DEFAULT_SPAWN.x,
        spawnZ: CHAMBER_DEFAULT_SPAWN.z,
      },
    ];
  }
  if (id === EXPERIENCE_HALL_ROOM_ID) {
    return [{ ...HALL_EXIT, targetRoomId: CHAMBER_ROOM_ID, spawnX: CHAMBER_DEFAULT_SPAWN.x, spawnZ: CHAMBER_DEFAULT_SPAWN.z }];
  }
  // guests: the gateway. Whoever has no account is asked to sign in there instead.
  if (isArcadeRoomId(id)) {
    return arcadePlan().gateway.map((t) => ({ ...t, targetRoomId: CHAMBER_ROOM_ID, spawnX: CHAMBER_DEFAULT_SPAWN.x, spawnZ: CHAMBER_DEFAULT_SPAWN.z }));
  }
  // worldcup: field room door back to the hub
  if (WORLDCUP_ENABLED && id === WORLDCUP_FIELD_ROOM_ID) {
    return [WORLDCUP_FIELD_HUB_DOOR];
  }
  return [];
}

/** hall: there is one while its switch is not off. Who may enter: `isClosedHall`. */
const hallExists = (): boolean => getConnectedModeSetting("hallMode") !== "off";
/** guests: the same for the Arcade. Who may enter: `arcadeOpen`. */
const arcadeExists = (): boolean => getConnectedModeSetting("guestMode") !== "off";

export function hasRoom(roomId: string): boolean {
  const id = normalizeRoomId(roomId);
  if (id === EXPERIENCE_HALL_ROOM_ID) return hallExists();
  if (isArcadeRoomId(id)) return arcadeExists();
  if (WILDS_ZONE_ROOM_IDS.has(id) || id === OVERSPACE_ROOM_ID) return WILDS_ENABLED;
  if (id === LAND_ROOM_ID) return landExists();
  if (BUILTIN_ROOM_IDS.has(id)) return true;
  if (isCosmeticGalleryRoom(id)) return true;
  // worldcup: field room is a valid destination when enabled
  if (WORLDCUP_ENABLED && id === WORLDCUP_FIELD_ROOM_ID) return true;
  return hasDynamicRoom(id);
}

/** True for wallet-created rooms (registry), not Hub/Chamber/Canvas. */
export function isPlayerCreatedRoom(roomId: string): boolean {
  return hasDynamicRoom(normalizeRoomId(roomId));
}

export function isBuiltinRoomId(roomId: string): boolean {
  const id = normalizeRoomId(roomId);
  if (WILDS_ZONE_ROOM_IDS.has(id) || id === OVERSPACE_ROOM_ID) return WILDS_ENABLED;
  if (id === LAND_ROOM_ID) return landExists();
  if (WORLDCUP_ENABLED && id === WORLDCUP_FIELD_ROOM_ID) return true;
  return BUILTIN_ROOM_IDS.has(id);
}

export type RoomDefinition = {
  id: string;
  bounds: RoomBounds;
  ownerAddress: string | null;
  displayName: string;
  isPublic: boolean;
  isBuiltin: boolean;
  /** Admin-created official room (dynamic id); not Hub/Chamber/Canvas. */
  isOfficial?: boolean;
  /** Soft-deleted rooms (admin restore list only). */
  isDeleted?: boolean;
  /** Dynamic rooms only: custom scene background hue, or null for default. */
  backgroundHueDeg?: number | null;
  /** Dynamic rooms only: solid neutral sky; overrides hue when non-null. */
  backgroundNeutral?: RoomBackgroundNeutral | null;
};

export function listDeletedRoomDefinitions(): RoomDefinition[] {
  return listDeletedDynamicRooms().map((r) => ({
    id: r.id,
    bounds: r.bounds,
    ownerAddress: r.ownerAddress,
    displayName: r.displayName,
    isPublic: r.isPublic,
    isBuiltin: false as const,
    isOfficial: r.isOfficial,
    isDeleted: true as const,
    backgroundHueDeg: r.backgroundHueDeg,
    backgroundNeutral: r.backgroundNeutral,
  }));
}

export function listRoomDefinitions(): RoomDefinition[] {
  return [
    {
      id: HUB_ROOM_ID,
      bounds: HUB_BOUNDS,
      ownerAddress: null,
      displayName: getBuiltinRoomDisplayName(HUB_ROOM_ID, "Commons"),
      isPublic: getBuiltinRoomIsPublic(HUB_ROOM_ID),
      isBuiltin: true,
    },
    {
      id: CHAMBER_ROOM_ID,
      bounds: CHAMBER_BOUNDS,
      ownerAddress: null,
      displayName: getBuiltinRoomDisplayName(CHAMBER_ROOM_ID, "Hub"),
      isPublic: getBuiltinRoomIsPublic(CHAMBER_ROOM_ID),
      isBuiltin: true,
    },
    {
      id: CANVAS_ROOM_ID,
      bounds: CANVAS_BOUNDS,
      ownerAddress: null,
      displayName: getBuiltinRoomDisplayName(CANVAS_ROOM_ID, "Canvas"),
      isPublic: getBuiltinRoomIsPublic(CANVAS_ROOM_ID),
      isBuiltin: true,
    },
    {
      id: PIXEL_ROOM_ID,
      bounds: PIXEL_BOUNDS,
      ownerAddress: null,
      displayName: getBuiltinRoomDisplayName(PIXEL_ROOM_ID, "Pixel"),
      isPublic: getBuiltinRoomIsPublic(PIXEL_ROOM_ID),
      isBuiltin: true,
    },
    {
      id: PUBLIC_DIRECTORY_ROOM_ID,
      bounds: getPublicDirectoryBounds(),
      ownerAddress: null,
      displayName: getBuiltinRoomDisplayName(
        PUBLIC_DIRECTORY_ROOM_ID,
        "Public Rooms"
      ),
      isPublic: getBuiltinRoomIsPublic(PUBLIC_DIRECTORY_ROOM_ID),
      isBuiltin: true,
    },
    // worldcup: list the soccer field as a built-in room when enabled
    ...(WORLDCUP_ENABLED
      ? [
          {
            id: WORLDCUP_FIELD_ROOM_ID,
            bounds: WORLDCUP_FIELD_BOUNDS,
            ownerAddress: null,
            displayName: getBuiltinRoomDisplayName(
              WORLDCUP_FIELD_ROOM_ID,
              "Free Play Field"
            ),
            isPublic: getBuiltinRoomIsPublic(WORLDCUP_FIELD_ROOM_ID),
            isBuiltin: true as const,
          },
        ]
      : []),
    // wilds: only zone 1 is listed; later zones are reached through waystones, the Overspace by a knockout
    ...(WILDS_ENABLED
      ? [
          {
            id: WILDS_ROOM_ID,
            bounds: WILDS_BOUNDS,
            ownerAddress: null,
            displayName: getBuiltinRoomDisplayName(WILDS_ROOM_ID, WILDS_DISPLAY_NAME),
            isPublic: getBuiltinRoomIsPublic(WILDS_ROOM_ID),
            isBuiltin: true as const,
          },
        ]
      : []),
    ...(landExists()
      ? [
          {
            id: LAND_ROOM_ID,
            bounds: { ...LAND_PLAZA },
            ownerAddress: null,
            displayName: getBuiltinRoomDisplayName(LAND_ROOM_ID, LAND_DISPLAY_NAME),
            isPublic: getBuiltinRoomIsPublic(LAND_ROOM_ID),
            isBuiltin: true as const,
          },
        ]
      : []),
    ...(hallExists()
      ? [
          {
            id: EXPERIENCE_HALL_ROOM_ID,
            bounds: hallBounds(EXPERIENCE_HALL_ROOM_ID)!,
            ownerAddress: null,
            displayName: getBuiltinRoomDisplayName(EXPERIENCE_HALL_ROOM_ID, "Experience Hall"),
            isPublic: getBuiltinRoomIsPublic(EXPERIENCE_HALL_ROOM_ID),
            isBuiltin: true as const,
          },
        ]
      : []),
    // guests: the others open when the first one is full, and nobody has to choose between them
    ...(arcadeExists()
      ? [
          {
            id: ARCADE_ROOM_ID,
            bounds: hallBounds(ARCADE_ROOM_ID)!,
            ownerAddress: null,
            displayName: getBuiltinRoomDisplayName(ARCADE_ROOM_ID, "Arcade"),
            isPublic: getBuiltinRoomIsPublic(ARCADE_ROOM_ID),
            isBuiltin: true as const,
          },
        ]
      : []),
    // Always list Tutorial / Tutorial Staging so layout + admin teleporter preview work
    // even when the learner flow is off (TUTORIAL_ENABLED / admin toggle). Catalog UIs
    // still hide these rooms; forcing incomplete Pay wallets remains feature-gated.
    {
      id: TUTORIAL_ROOM_ID,
      bounds: { ...TUTORIAL_DEFAULT_BOUNDS },
      ownerAddress: null,
      displayName: getBuiltinRoomDisplayName(TUTORIAL_ROOM_ID, "Tutorial Room"),
      isPublic: false,
      isBuiltin: true as const,
    },
    {
      id: TUTORIAL_STAGING_ROOM_ID,
      bounds: { ...TUTORIAL_DEFAULT_BOUNDS },
      ownerAddress: null,
      displayName: getBuiltinRoomDisplayName(
        TUTORIAL_STAGING_ROOM_ID,
        "Tutorial Staging"
      ),
      isPublic: false,
      isBuiltin: true as const,
    },
    ...listDynamicRooms().map((r) => ({
      id: r.id,
      bounds: r.bounds,
      ownerAddress: r.ownerAddress,
      displayName: r.displayName,
      isPublic: r.isPublic,
      isBuiltin: false as const,
      isOfficial: r.isOfficial,
      backgroundHueDeg: r.backgroundHueDeg,
      backgroundNeutral: r.backgroundNeutral,
    })),
  ];
}

/** Side limits (tiles) for rooms made from the create form. Mirrored in client `roomLayouts.ts`. */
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

function roomSideError(width: number, height: number): string | null {
  if (!Number.isFinite(width) || !Number.isFinite(height)) {
    return "Width/height must be numbers.";
  }
  if (
    Math.min(width, height) < ROOM_SIDE_MIN_TILES ||
    Math.max(width, height) > ROOM_SIDE_MAX_TILES
  ) {
    return `Width/height must be between ${ROOM_SIDE_MIN_TILES} and ${ROOM_SIDE_MAX_TILES} tiles.`;
  }
  return null;
}

export function createRoomWithSize(
  widthTiles: number,
  heightTiles: number,
  ownerAddress: string,
  maxOwnedRoomsPerPlayer: number,
  displayName: string,
  isPublic: boolean
): { ok: true; id: string; bounds: RoomBounds } | { ok: false; reason: string; full?: boolean } {
  const width = Math.floor(widthTiles);
  const height = Math.floor(heightTiles);
  const sideError = roomSideError(width, height);
  if (sideError) return { ok: false, reason: sideError };
  const halfW = Math.floor(width / 2);
  const halfH = Math.floor(height / 2);
  const bounds: RoomBounds = {
    minX: -halfW,
    maxX: -halfW + width - 1,
    minZ: -halfH,
    maxZ: -halfH + height - 1,
  };
  const created = createDynamicRoom(
    bounds,
    BUILTIN_ROOM_IDS,
    ownerAddress,
    maxOwnedRoomsPerPlayer,
    displayName,
    isPublic
  );
  if (!created.ok) return created;
  const id = created.id;
  return { ok: true, id, bounds };
}

/** Admin-only: same geometry rules as {@link createRoomWithSize}; no per-player cap; marked official. */
export function createOfficialRoomWithSize(
  widthTiles: number,
  heightTiles: number,
  displayName: string,
  isPublic: boolean
): { ok: true; id: string; bounds: RoomBounds } | { ok: false; reason: string } {
  const width = Math.floor(widthTiles);
  const height = Math.floor(heightTiles);
  const sideError = roomSideError(width, height);
  if (sideError) return { ok: false, reason: sideError };
  const halfW = Math.floor(width / 2);
  const halfH = Math.floor(height / 2);
  const bounds: RoomBounds = {
    minX: -halfW,
    maxX: -halfW + width - 1,
    minZ: -halfH,
    maxZ: -halfH + height - 1,
  };
  const created = createOfficialDynamicRoom(
    bounds,
    BUILTIN_ROOM_IDS,
    displayName,
    isPublic
  );
  if (!created.ok) return created;
  return { ok: true, id: created.id, bounds };
}