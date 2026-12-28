/**
 * Turns a player room's contents into the blocks and floor to put on its owner's land. A one-time
 * copy: neither side knows about the other afterwards.
 */
import { randomUUID } from "node:crypto";
import { rotateDesignOffset, rotateObstacleProps } from "../designSnapshot.js";
import type { TerrainProps } from "../grid.js";

/** Floor tint of an unpainted room tile (client `TERRAIN_TILE_CORE_COLOR`). */
export const ROOM_DEFAULT_FLOOR_RGB = 0x2d3340;

export type SignText = { id: string; x: number; z: number; message: string; createdBy: string; createdAt: number; updatedAt: number };

export type RoomContents = {
  bounds: { minX: number; minZ: number; maxX: number; maxZ: number };
  placed: ReadonlyMap<string, TerrainProps>;
  floorColors: ReadonlyMap<string, number>;
  removedFloor: ReadonlySet<string>;
  noWalk: ReadonlySet<string>;
  signs: readonly SignText[];
  /** Tiles held by billboards, whose boards are not part of the block data. */
  billboardTiles: ReadonlySet<string>;
};

export type RoomCopy = {
  /** Block key -> props. */
  blocks: Map<string, TerrainProps>;
  /** Tile key -> colour. A hole in the room is missing here. */
  floor: Map<string, number>;
  noWalk: Set<string>;
  signs: SignText[];
};

export type CopyOptions = {
  sourceRoomId: string;
  landRoomId: string;
  /** Map tile the corner of the copy goes on. */
  x: number;
  z: number;
  /** Quarter turns, as for prefabs. */
  yaw: number;
  /** Whether a teleporter to this room may be shown to everyone. */
  mayExposeRoom: (roomId: string) => boolean;
};

/** Where a tile of the room ends up on the map. */
type Move = (x: number, z: number) => { x: number; z: number };

function mover({ minX, minZ, maxX, maxZ }: RoomContents["bounds"], o: CopyOptions): Move {
  return (x, z) => {
    const { dx, dz } = rotateDesignOffset(x - minX, z - minZ, maxX - minX + 1, maxZ - minZ + 1, o.yaw);
    return { x: o.x + dx, z: o.z + dz };
  };
}

function moveKey(key: string, move: Move): string {
  const [x, z, ...rest] = key.split(",");
  const to = move(Number(x), Number(z));
  return [to.x, to.z, ...rest].join(",");
}

/**
 * Props safe to copy to the public map, or null to leave the block out.
 * Dropped: mineable rewards and unlock pads (a copy would pay out or charge twice), sale
 * displays (their goods are bound to the original), and teleporters into private rooms (the
 * target id is that room's join code).
 */
function copyProps(props: TerrainProps, o: CopyOptions, move: Move): TerrainProps | null {
  if (props.saleDisplayId) return null;
  const {
    claimable: _claimable,
    active: _active,
    cooldownMs: _cooldownMs,
    lastClaimedAt: _lastClaimedAt,
    claimReactivateAtMs: _claimReactivateAtMs,
    claimedBy: _claimedBy,
    tutorialMineSlot: _tutorialMineSlot,
    unlockPad: _unlockPad,
    gateOpen: _gateOpen,
    devSeed: _devSeed,
    // The zone decides who may edit.
    locked: _locked,
    ...out
  } = rotateObstacleProps(props, o.yaw);
  if (out.gate) {
    const exit = move(out.gate.exitX, out.gate.exitZ);
    out.gate = { ...out.gate, exitX: exit.x, exitZ: exit.z };
  }
  if (out.die) {
    const home = move(out.die.homeX, out.die.homeZ);
    out.die = { ...out.die, homeX: home.x, homeZ: home.z };
  }
  const tp = out.teleporter;
  if (tp) {
    if (!("targetRoomId" in tp)) return null;
    if (tp.targetRoomId === o.sourceRoomId) {
      const to = move(tp.targetX, tp.targetZ);
      const { targetRoomDisplayName: _name, ...rest } = tp;
      out.teleporter = {
        ...rest,
        targetRoomId: o.landRoomId,
        targetX: to.x,
        targetZ: to.z,
        ...(tp.pairedPeerKey ? { pairedPeerKey: moveKey(tp.pairedPeerKey, move) } : {}),
      };
    } else if (!o.mayExposeRoom(tp.targetRoomId)) {
      return null;
    }
  }
  return out;
}

export function copyRoom(room: RoomContents, o: CopyOptions): RoomCopy {
  const { minX, minZ, maxX, maxZ } = room.bounds;
  const move = mover(room.bounds, o);
  // Floor added outside a room's walls does not come along, nor does what stands on it.
  const inside = (key: string): boolean => {
    const [x, z] = key.split(",").map(Number) as [number, number];
    return x >= minX && x <= maxX && z >= minZ && z <= maxZ;
  };
  const blocks = new Map<string, TerrainProps>();
  for (const [key, props] of room.placed) {
    if (!inside(key) || room.billboardTiles.has(key.split(",", 2).join())) continue;
    const safe = copyProps(props, o, move);
    if (safe) blocks.set(moveKey(key, move), safe);
  }
  const floor = new Map<string, number>();
  for (let x = minX; x <= maxX; x++) {
    for (let z = minZ; z <= maxZ; z++) {
      const k = `${x},${z}`;
      if (room.removedFloor.has(k)) continue;
      floor.set(moveKey(k, move), room.floorColors.get(k) ?? ROOM_DEFAULT_FLOOR_RGB);
    }
  }
  return {
    blocks,
    floor,
    noWalk: new Set([...room.noWalk].filter(inside).map((k) => moveKey(k, move))),
    signs: room.signs
      .filter((s) => inside(`${s.x},${s.z}`))
      // A new id: the old one contains the id of the room copied, which is its join code.
      .map((s) => ({ ...s, id: `land-sign-${randomUUID()}`, ...move(s.x, s.z) })),
  };
}
