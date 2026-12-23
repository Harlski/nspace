/**
 * Live link: turns a player room's contents into what its zone on the Land map should hold.
 * One way only - the room is the original, the zone is a view of it. Pure.
 */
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

export type ZoneContents = {
  /** Block key -> props. */
  blocks: Map<string, TerrainProps>;
  /** Tile key -> colour. A tile missing here is a hole. */
  floor: Map<string, number>;
  noWalk: Set<string>;
  signs: SignText[];
};

export type MirrorOptions = {
  sourceRoomId: string;
  landRoomId: string;
  /** Added to room tiles to get map tiles. */
  dx: number;
  dz: number;
  /** Whether a teleporter to this room may be shown to everyone. */
  mayExposeRoom: (roomId: string) => boolean;
};

function shiftKey(key: string, dx: number, dz: number): string {
  const [x, z, ...rest] = key.split(",");
  return [Number(x) + dx, Number(z) + dz, ...rest].join(",");
}

/**
 * Props safe to repeat on the public map, or null to leave the block out.
 * Dropped: mineable rewards and unlock pads (a copy would pay out or charge twice), sale
 * displays (their goods are bound to the original), and teleporters into private rooms (the
 * target id is that room's join code).
 */
export function mirrorProps(props: TerrainProps, o: MirrorOptions): TerrainProps | null {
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
    // The zone decides who may edit; a lock would outlive the link and bind its owner.
    locked: _locked,
    ...out
  } = props;
  if (out.gate) {
    out.gate = { ...out.gate, exitX: out.gate.exitX + o.dx, exitZ: out.gate.exitZ + o.dz };
  }
  const tp = out.teleporter;
  if (tp) {
    if (!("targetRoomId" in tp)) return null;
    if (tp.targetRoomId === o.sourceRoomId) {
      out.teleporter = {
        ...tp,
        targetRoomId: o.landRoomId,
        targetX: tp.targetX + o.dx,
        targetZ: tp.targetZ + o.dz,
        ...(tp.pairedPeerKey ? { pairedPeerKey: shiftKey(tp.pairedPeerKey, o.dx, o.dz) } : {}),
      };
      delete out.teleporter.targetRoomDisplayName;
    } else if (!o.mayExposeRoom(tp.targetRoomId)) {
      return null;
    }
  }
  return out;
}

export function mirrorRoom(room: RoomContents, o: MirrorOptions): ZoneContents {
  const blocks = new Map<string, TerrainProps>();
  for (const [key, props] of room.placed) {
    const [x, z] = key.split(",");
    if (room.billboardTiles.has(`${x},${z}`)) continue;
    const safe = mirrorProps(props, o);
    if (safe) blocks.set(shiftKey(key, o.dx, o.dz), safe);
  }
  const floor = new Map<string, number>();
  const { minX, minZ, maxX, maxZ } = room.bounds;
  for (let x = minX; x <= maxX; x++) {
    for (let z = minZ; z <= maxZ; z++) {
      const k = `${x},${z}`;
      if (room.removedFloor.has(k)) continue;
      floor.set(`${x + o.dx},${z + o.dz}`, room.floorColors.get(k) ?? ROOM_DEFAULT_FLOOR_RGB);
    }
  }
  return {
    blocks,
    floor,
    noWalk: new Set([...room.noWalk].map((k) => shiftKey(k, o.dx, o.dz))),
    signs: room.signs.map((s) => ({
      ...s,
      // Not the original id: that one contains the id of the room shown, which is its join code.
      id: `${o.landRoomId}:${s.x + o.dx},${s.z + o.dz}`,
      x: s.x + o.dx,
      z: s.z + o.dz,
    })),
  };
}
