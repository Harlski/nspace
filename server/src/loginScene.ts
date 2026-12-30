import type { RoomLayoutSnapshot } from "./rooms.js";

/**
 * What the login screen may know about the room it shows behind the card. Anyone can ask for it
 * without signing in, so this lists what goes out instead of what stays in: no wallets, no
 * writing on signs, no ids of rooms that are not public (a private room's id is its join code).
 */

/** Shape, colour and state of a block: everything that decides how it looks. */
const BLOCK_LOOK = [
  "x", "z", "y", "passable", "half", "quarter", "hex", "pyramid", "pyramidBaseScale", "hexRadiusScale",
  "sphere", "sphereRadiusScale", "ramp", "rampDir", "cubeRotX", "cubeRotY", "cubeRotZ", "colorRgb",
  "signboardId", "claimable", "active", "cooldownMs", "claimReactivateAtMs",
] as const;
const BILLBOARD_LOOK = [
  "id", "anchorX", "anchorZ", "orientation", "yawSteps", "slides", "intervalMs", "advertId", "advertIds",
  "slideshowEpochMs", "rotationSetId", "rotationRevision", "slideDurationsMs", "billboardKind", "gameId", "liveChart",
] as const;
const VOXEL_TEXT_PRIVATE: ReadonlySet<string> = new Set(["ownerAddress", "ownerName"]);

function pick<T extends object>(from: T, keys: readonly (keyof T & string)[]): Partial<T> {
  const out: Partial<T> = {};
  for (const k of keys) if (from[k] !== undefined && (from[k] !== false || k === "passable")) out[k] = from[k];
  return out;
}

export function publicRoomScene(s: RoomLayoutSnapshot, isPublicRoom: (roomId: string) => boolean) {
  return {
    roomId: s.roomId,
    roomBounds: s.roomBounds,
    doors: s.doors.filter((d) => isPublicRoom(d.targetRoomId)),
    placeRadiusBlocks: s.placeRadiusBlocks,
    obstacles: s.obstacles.map((o) => {
      const t = o.teleporter;
      if (!t) return pick(o, BLOCK_LOOK);
      const shown =
        "targetRoomId" in t && isPublicRoom(t.targetRoomId)
          ? {
              targetRoomId: t.targetRoomId,
              targetX: t.targetX,
              targetZ: t.targetZ,
              ...(t.targetRoomDisplayName ? { targetRoomDisplayName: t.targetRoomDisplayName } : {}),
            }
          : { targetRoomId: "", targetX: 0, targetZ: 0 };
      return { ...pick(o, BLOCK_LOOK), teleporter: "pending" in t ? { pending: true as const } : shown };
    }),
    extraFloorTiles: s.extraFloorTiles,
    baseFloorColorTiles: s.baseFloorColorTiles,
    removedBaseFloorTiles: s.removedBaseFloorTiles,
    signboards: s.signboards.map(({ id, x, z }) => ({ id, x, z, message: "", createdBy: "", createdAt: 0 })),
    attentionMarkers: s.attentionMarkers,
    billboards: s.billboards.map((b) => pick(b, BILLBOARD_LOOK)),
    voxelTexts: s.voxelTexts.map((v) =>
      Object.fromEntries(Object.entries(v).filter(([k]) => !VOXEL_TEXT_PRIVATE.has(k)))
    ),
    roomBackgroundHueDeg: s.roomBackgroundHueDeg,
    roomBackgroundNeutral: s.roomBackgroundNeutral,
    /** Where players arrive: the view starts there. */
    spawn: { x: s.joinSpawn.x, z: s.joinSpawn.z },
  };
}
