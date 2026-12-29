import { CANVAS_ROOM_ID, isOverspaceRoomId, isWildsRoomId, normalizeRoomId } from "./roomLayouts.js";
import { isTutorialRuntimeRoomId, isTutorialStagingRoomId } from "./tutorial/config.js";
import { compactWalletKey } from "./walletAddresses.js";
import { WILDS_ROOM_ID } from "./wilds/config.js";

export type OnlineRealPlayer = {
  address: string;
  displayName: string;
  roomId: string;
  nimiqPay: boolean;
};

/** One row of the in-game Online menu. */
export type OnlinePlayerWire = {
  /** Wallet, for the face and for `joinPlayer`; "" for guests. */
  address: string;
  displayName: string;
  /** Null when the viewer may not know where the player is (private rooms, Play Spaces). */
  roomName: string | null;
  self: boolean;
  /** In the viewer's room. */
  here: boolean;
  canJoin: boolean;
};

export type OnlineRoomAccess = { roomName: string | null; canJoin: boolean };

/** Rooms you must get into yourself: the maze, the tutorial, the Overspace, and every Wilds zone after the first. */
export function isEarnedEntryRoom(roomIdRaw: string): boolean {
  const roomId = normalizeRoomId(roomIdRaw);
  return (
    roomId === CANVAS_ROOM_ID ||
    isTutorialRuntimeRoomId(roomId) ||
    isTutorialStagingRoomId(roomId) ||
    isOverspaceRoomId(roomId) ||
    (isWildsRoomId(roomId) && roomId !== WILDS_ROOM_ID)
  );
}

/**
 * Everyone counted as online, for `viewer`: themselves, who they can visit, their room, the rest.
 * `keptApart`: one of the two blocked the other. In another room they look as if theirs was private.
 */
export function listOnlinePlayersFor(
  viewer: string,
  viewerRoomId: string,
  online: readonly OnlineRealPlayer[],
  accessFor: (roomId: string) => OnlineRoomAccess,
  keptApart: (address: string) => boolean = () => false
): OnlinePlayerWire[] {
  const access = new Map<string, OnlineRoomAccess>();
  const me = compactWalletKey(viewer);
  const out = online.map((p) => {
    let room = access.get(p.roomId);
    if (!room) access.set(p.roomId, (room = accessFor(p.roomId)));
    const self = compactWalletKey(p.address) === me;
    const here = normalizeRoomId(p.roomId) === normalizeRoomId(viewerRoomId);
    if (!here && keptApart(p.address)) room = { roomName: null, canJoin: false };
    const guest = p.address.startsWith("guest:");
    return {
      address: guest ? "" : p.address,
      displayName: p.displayName,
      roomName: room.roomName,
      self,
      here,
      canJoin: room.canJoin && !here && !guest,
    };
  });
  return out.sort(
    (a, b) =>
      Number(b.self) - Number(a.self) ||
      Number(b.canJoin) - Number(a.canJoin) ||
      Number(b.here) - Number(a.here) ||
      a.displayName.localeCompare(b.displayName)
  );
}
