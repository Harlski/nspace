import {
  CANVAS_ROOM_ID,
  getRoomBaseBounds,
  HUB_ROOM_ID,
  isHubSpawnSafeZone,
  normalizeRoomId,
  type RoomBounds,
} from "./roomLayouts.js";
import { TILE_COORD_MAX, TILE_COORD_MIN } from "./constants.js";

/**
 * Integer coordinates of a floor tile: `x` = column (world X), `y` = row (world Z).
 * (Named x/y for the 2D grid; Three.js floor height is still world Y.)
 */
export type FloorTile = { x: number; y: number };

export type FloorBrushSize = 1 | 2;

/** Tile coords covered by an N×N floor brush anchored at the picked tile. */
export function floorBrushTiles(
  anchorX: number,
  anchorZ: number,
  size: FloorBrushSize
): { x: number; z: number }[] {
  const ax = Math.floor(anchorX);
  const az = Math.floor(anchorZ);
  const half = Math.floor(size / 2);
  const startX = size % 2 === 1 ? ax - half : ax;
  const startZ = size % 2 === 1 ? az - half : az;
  const tiles: { x: number; z: number }[] = [];
  for (let dx = 0; dx < size; dx++) {
    for (let dz = 0; dz < size; dz++) {
      tiles.push({ x: startX + dx, z: startZ + dz });
    }
  }
  return tiles;
}

export function tileKey(x: number, y: number): string {
  return `${x},${y}`;
}

/** Unique key for a placed obstacle instance at tile + vertical level (0..2). */
export function blockKey(x: number, z: number, yLevel: number): string {
  return `${x},${z},${yLevel}`;
}

export function isBaseTile(x: number, y: number, roomId: string): boolean {
  const b = getRoomBaseBounds(roomId);
  return (
    x >= b.minX &&
    x <= b.maxX &&
    y >= b.minZ &&
    y <= b.maxZ
  );
}

/** Walkable: base floor for this room or an extra tile outside it (within tile bounds). */
export function isWalkableTile(
  x: number,
  y: number,
  extraWalkable: ReadonlySet<string>,
  roomId: string,
  baseRemoved?: ReadonlySet<string> | null,
  /** Soft-blocked floor (No-Walk): mesh stays, walk intents reject (ADR 0011). */
  noWalkFloor?: ReadonlySet<string> | null
): boolean {
  if (
    x < TILE_COORD_MIN ||
    x > TILE_COORD_MAX ||
    y < TILE_COORD_MIN ||
    y > TILE_COORD_MAX
  ) {
    return false;
  }
  const k = tileKey(x, y);
  if (noWalkFloor?.has(k)) return false;
  if (isBaseTile(x, y, roomId)) {
    if (baseRemoved?.has(k)) return false;
    return true;
  }
  return extraWalkable.has(k);
}

/** Base room bounds expanded to include every extra-floor tile (matches server `walkBounds`). */
export function walkBoundsForRoom(
  baseBounds: RoomBounds,
  extraWalkable: ReadonlySet<string>
): RoomBounds {
  let { minX, maxX, minZ, maxZ } = baseBounds;
  for (const k of extraWalkable) {
    const parts = k.split(",");
    const x = Number(parts[0]);
    const z = Number(parts[1]);
    if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
  }
  return { minX, maxX, minZ, maxZ };
}

export function snapFloorTile(wx: number, wz: number): FloorTile {
  const x = Math.round(
    Math.max(TILE_COORD_MIN, Math.min(TILE_COORD_MAX, wx))
  );
  const y = Math.round(
    Math.max(TILE_COORD_MIN, Math.min(TILE_COORD_MAX, wz))
  );
  return { x, y };
}

/** Cardinal adjacency: player's snapped floor tile shares an edge with the block tile (not diagonal). */
export function isOrthogonallyAdjacentToFloorTile(
  wx: number,
  wz: number,
  blockX: number,
  blockZ: number
): boolean {
  const t = snapFloorTile(wx, wz);
  return Math.abs(t.x - blockX) + Math.abs(t.y - blockZ) === 1;
}

/**
 * Orthogonal path along tile centers (horizontal first, then vertical).
 * Same rules as the server when there are no obstacles.
 */
export function manhattanPathTiles(
  sx: number,
  sy: number,
  tx: number,
  ty: number
): FloorTile[] {
  const path: FloorTile[] = [];
  let x = sx;
  let y = sy;
  path.push({ x, y });
  while (x !== tx) {
    x += Math.sign(tx - x);
    path.push({ x, y });
  }
  while (y !== ty) {
    y += Math.sign(ty - y);
    path.push({ x, y });
  }
  return path;
}

const DIRS8: readonly [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

/** Cardinal-only for terrain floor (layer 0); matches server `pathfindTerrain`. */
const DIRS4: readonly [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

function isPassableTile(
  x: number,
  y: number,
  blocked: ReadonlySet<string>,
  extraWalkable: ReadonlySet<string>,
  roomId: string,
  baseRemoved?: ReadonlySet<string> | null,
  noWalkFloor?: ReadonlySet<string> | null
): boolean {
  if (!isWalkableTile(x, y, extraWalkable, roomId, baseRemoved, noWalkFloor)) return false;
  if (blocked.has(tileKey(x, y))) return false;
  return true;
}

const PATHFIND_MAX_STEPS = 500_000;
/** Goal-side probe cap in {@link pathfindTerrain}; pockets larger than this fall back to A*. */
const PATHFIND_GOAL_PROBE_MAX = 1024;

/**
 * 8-neighbour BFS; diagonal steps require both flanking cardinals passable (no corner cutting).
 */
export function pathfindTiles(
  sx: number,
  sy: number,
  tx: number,
  ty: number,
  blocked: ReadonlySet<string>,
  extraWalkable: ReadonlySet<string>,
  roomId: string,
  baseRemoved?: ReadonlySet<string> | null,
  noWalkFloor?: ReadonlySet<string> | null
): FloorTile[] | null {
  const sk = tileKey(sx, sy);
  const gk = tileKey(tx, ty);
  if (
    !isWalkableTile(sx, sy, extraWalkable, roomId, baseRemoved, noWalkFloor) ||
    !isWalkableTile(tx, ty, extraWalkable, roomId, baseRemoved, noWalkFloor)
  ) {
    return null;
  }
  if (blocked.has(gk) || blocked.has(sk)) return null;

  const queue: FloorTile[] = [{ x: sx, y: sy }];
  const cameFrom = new Map<string, string | null>();
  cameFrom.set(sk, null);
  let steps = 0;

  let queueHead = 0;
  while (queueHead < queue.length) {
    if (++steps > PATHFIND_MAX_STEPS) {
      return null;
    }
    const cur = queue[queueHead++]!;
    const ck = tileKey(cur.x, cur.y);
    if (ck === gk) {
      const out: FloorTile[] = [];
      let k: string | null = gk;
      while (k !== null) {
        const [x, y] = k.split(",").map(Number);
        out.unshift({ x: x!, y: y! });
        k = cameFrom.get(k) ?? null;
      }
      return out;
    }
    for (const [dx, dy] of DIRS8) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!isWalkableTile(nx, ny, extraWalkable, roomId, baseRemoved, noWalkFloor)) continue;
      const nk = tileKey(nx, ny);
      if (cameFrom.has(nk)) continue;
      if (blocked.has(nk)) continue;
      if (dx !== 0 && dy !== 0) {
        if (
          !isPassableTile(
            cur.x + dx,
            cur.y,
            blocked,
            extraWalkable,
            roomId,
            baseRemoved,
            noWalkFloor
          )
        )
          continue;
        if (
          !isPassableTile(
            cur.x,
            cur.y + dy,
            blocked,
            extraWalkable,
            roomId,
            baseRemoved,
            noWalkFloor
          )
        )
          continue;
      }
      cameFrom.set(nk, ck);
      queue.push({ x: nx, y: ny });
    }
  }
  return null;
}

/** Match server block vertical extent (world units). */
const TERRAIN_BLOCK = 0.82;

export type TerrainProps = {
  passable: boolean;
  half: boolean;
  quarter: boolean;
  hex: boolean;
  pyramid: boolean;
  /** Pyramid only; default 1 when omitted. */
  pyramidBaseScale?: number;
  /** Hex prism only; default 1 when omitted. */
  hexRadiusScale?: number;
  /** Sphere only; default 1 when omitted. */
  sphereRadiusScale?: number;
  sphere: boolean;
  ramp: boolean;
  rampDir: number;
  cubeRotX?: number;
  cubeRotY?: number;
  cubeRotZ?: number;
  /** @deprecated */
  cubePitch?: number;
  colorRgb: number;
  colorId?: number;
  teleporter?:
    | { pending: true }
    | {
        targetRoomId: string;
        targetX: number;
        targetZ: number;
        targetRoomDisplayName?: string;
        targetRoomOwnerAddress?: string;
        targetRoomPlayerCount?: number;
        targetRoomOccupied?: boolean;
      };
  gate?: {
    adminAddress?: string;
    authorizedAddress?: string;
    authorizedAddresses?: string[];
    exitX: number;
    exitZ: number;
  };
  gateOpen?: {
    openedBy: string;
    untilMs: number;
  };
  unlockPad?: {
    amountLuna: string;
    recipient: string;
    buttonLabel: string;
    proofMode: "optimistic" | "payment_intent";
    instanceId: string;
  };
  /** Sale Display foot — exclusive stack occupancy. */
  saleDisplayId?: string;
};

export function normalizeWalletKey(addr: string): string {
  return String(addr).replace(/\s+/g, "").toUpperCase();
}

export function isGatePassableForMover(
  p: TerrainProps | undefined,
  moverAddress: string | null,
  nowMs: number,
  roomId?: string
): boolean {
  if (!p?.gate || !p.gateOpen) return false;
  if (nowMs >= p.gateOpen.untilMs) return false;
  if (!moverAddress) return false;
  if (
    roomId !== undefined &&
    normalizeRoomId(roomId) === HUB_ROOM_ID
  ) {
    return true;
  }
  return (
    normalizeWalletKey(moverAddress) ===
    normalizeWalletKey(p.gateOpen.openedBy)
  );
}

export function terrainObstacleHeight(p: TerrainProps): number {
  if (p.quarter) return TERRAIN_BLOCK * 0.25;
  if (p.half) return TERRAIN_BLOCK * 0.5;
  return TERRAIN_BLOCK;
}

function isSolidTerrain(p: TerrainProps | undefined): p is TerrainProps {
  return p != null && !p.passable && !p.ramp;
}

function floorLevelTerrain(
  placed: ReadonlyMap<string, TerrainProps>,
  x: number,
  z: number
): TerrainProps | undefined {
  return placed.get(tileKey(x, z)) ?? placed.get(blockKey(x, z, 0));
}

function hasStackBlockAtLevel(
  placed: ReadonlyMap<string, TerrainProps>,
  x: number,
  z: number,
  y: number
): boolean {
  return placed.has(blockKey(x, z, y));
}

/** Level-1 path node is top of level-0 solid only when not occupied by a stacked block. */
export function level1SurfaceOpen(
  placed: ReadonlyMap<string, TerrainProps>,
  x: number,
  z: number
): boolean {
  const base = floorLevelTerrain(placed, x, z);
  if (!isSolidTerrain(base)) return false;
  /** Gates / Unlock Pads are passages, not standable platforms; matches server. */
  if (base.gate) return false;
  if (base.unlockPad) return false;
  return !hasStackBlockAtLevel(placed, x, z, 1);
}

const TILE_COLUMN_HALF = 0.5;
const STAND_ON_TOP_BELOW = 0.22;
const STAND_ON_TOP_ABOVE = 0.5;

function inWorldTileBounds(x: number, z: number): boolean {
  return (
    x >= TILE_COORD_MIN &&
    x <= TILE_COORD_MAX &&
    z >= TILE_COORD_MIN &&
    z <= TILE_COORD_MAX
  );
}

/**
 * Same logic as server `inferTerrainStartLayer` (see server `grid.ts`).
 */
export type PathfindMoverContext = {
  address: string;
  nowMs: number;
  unlockedPadInstanceIds?: ReadonlySet<string>;
};

export function isUnlockPadPassableForMover(
  p: TerrainProps | undefined,
  unlockedPadInstanceIds: ReadonlySet<string> | null | undefined
): boolean {
  const id = p?.unlockPad?.instanceId?.trim();
  if (!id || !unlockedPadInstanceIds) return false;
  return unlockedPadInstanceIds.has(id);
}

export function inferTerrainStartLayer(
  wx: number,
  wz: number,
  wy: number,
  placed: ReadonlyMap<string, TerrainProps>,
  moverCtx?: PathfindMoverContext | null,
  roomId?: string
): 0 | 1 {
  const t = snapFloorTile(wx, wz);
  const propHere = floorLevelTerrain(placed, t.x, t.y);
  if (propHere?.ramp) return 0;
  if (propHere && !propHere.passable && !propHere.ramp) {
    if (
      moverCtx &&
      isGatePassableForMover(
        propHere,
        moverCtx.address,
        moverCtx.nowMs,
        roomId
      )
    ) {
      return 0;
    }
    if (
      moverCtx &&
      isUnlockPadPassableForMover(propHere, moverCtx.unlockedPadInstanceIds)
    ) {
      return 0;
    }
    if (propHere.gate) return 0;
    if (propHere.unlockPad) return 0;
    const h = terrainObstacleHeight(propHere);
    if (wy >= h - STAND_ON_TOP_BELOW) return 1;
    return 0;
  }
  if (wy < 0.06) return 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const sx = t.x + dx;
      const sz = t.y + dy;
      if (!inWorldTileBounds(sx, sz)) continue;
      if (
        Math.max(Math.abs(wx - sx), Math.abs(wz - sz)) >
        TILE_COLUMN_HALF + 1e-3
      ) {
        continue;
      }
      const prop = floorLevelTerrain(placed, sx, sz);
      if (!prop || prop.passable || prop.ramp) continue;
      if (!level1SurfaceOpen(placed, sx, sz)) continue;
      const h = terrainObstacleHeight(prop);
      if (
        wy >= h - STAND_ON_TOP_BELOW &&
        wy <= h + STAND_ON_TOP_ABOVE
      ) {
        return 1;
      }
    }
  }
  return 0;
}

/** Layer-0 floor where avatars can stand (empty tile or passable/ramp obstacle). Used for pathfinding and build hints. */
export function floorWalkableTerrain(
  x: number,
  z: number,
  placed: ReadonlyMap<string, TerrainProps>,
  extraWalkable: ReadonlySet<string>,
  roomId: string,
  baseRemoved?: ReadonlySet<string> | null,
  noWalkFloor?: ReadonlySet<string> | null
): boolean {
  if (!isWalkableTile(x, z, extraWalkable, roomId, baseRemoved, noWalkFloor)) return false;
  const p = placed.get(tileKey(x, z)) ?? placed.get(blockKey(x, z, 0));
  if (!p) return true;
  if (p.passable || p.ramp) return true;
  return false;
}

/**
 * Per-neighbor clearance for a gate at `(gx,gz)` with exit tile `(ex,ez)` (cardinal neighbor).
 * **Walkability** here is for green/red hints only; server placement allows unwalkable exit/front.
 */
export function gatePassageNeighborHintsOk(opts: {
  roomId: string;
  gx: number;
  gz: number;
  ex: number;
  ez: number;
  placed: ReadonlyMap<string, TerrainProps>;
  extraWalkable: ReadonlySet<string>;
  baseRemoved?: ReadonlySet<string> | null;
  noWalkFloor?: ReadonlySet<string> | null;
  signboardOnGateTile: boolean;
  playerOnTile: (x: number, z: number) => boolean;
}): { exitOk: boolean; frontOk: boolean } {
  const nRoom = normalizeRoomId(opts.roomId);
  if (nRoom === CANVAS_ROOM_ID) {
    return { exitOk: false, frontOk: false };
  }
  const { gx, gz, ex, ez } = opts;
  const adj =
    Math.abs(ex - gx) + Math.abs(ez - gz) === 1 &&
    inWorldTileBounds(gx, gz) &&
    inWorldTileBounds(ex, ez);
  if (!adj) {
    return { exitOk: false, frontOk: false };
  }
  const frontX = gx * 2 - ex;
  const frontZ = gz * 2 - ez;
  const frontAdj =
    Math.abs(frontX - gx) + Math.abs(frontZ - gz) === 1 &&
    inWorldTileBounds(frontX, frontZ);
  if (!frontAdj) {
    return { exitOk: false, frontOk: false };
  }

  const anchorOk =
    !opts.signboardOnGateTile &&
    !(nRoom === HUB_ROOM_ID && isHubSpawnSafeZone(gx, gz)) &&
    !opts.playerOnTile(gx, gz);

  const exitOk =
    anchorOk &&
    floorWalkableTerrain(
      ex,
      ez,
      opts.placed,
      opts.extraWalkable,
      opts.roomId,
      opts.baseRemoved,
      opts.noWalkFloor
    ) &&
    !(nRoom === HUB_ROOM_ID && isHubSpawnSafeZone(ex, ez)) &&
    !opts.playerOnTile(ex, ez);

  const frontOk =
    anchorOk &&
    floorWalkableTerrain(
      frontX,
      frontZ,
      opts.placed,
      opts.extraWalkable,
      opts.roomId,
      opts.baseRemoved,
      opts.noWalkFloor
    ) &&
    !(nRoom === HUB_ROOM_ID && isHubSpawnSafeZone(frontX, frontZ)) &&
    !opts.playerOnTile(frontX, frontZ);

  return { exitOk, frontOk };
}

export function floorWalkableTerrainForMover(
  x: number,
  z: number,
  placed: ReadonlyMap<string, TerrainProps>,
  extraWalkable: ReadonlySet<string>,
  roomId: string,
  baseRemoved: ReadonlySet<string> | null | undefined,
  moverAddress: string | null,
  nowMs: number,
  unlockedPadInstanceIds?: ReadonlySet<string> | null,
  noWalkFloor?: ReadonlySet<string> | null
): boolean {
  if (!isWalkableTile(x, z, extraWalkable, roomId, baseRemoved, noWalkFloor)) return false;
  const p = placed.get(tileKey(x, z)) ?? placed.get(blockKey(x, z, 0));
  if (!p) return true;
  if (p.passable || p.ramp) return true;
  if (isGatePassableForMover(p, moverAddress, nowMs, roomId)) return true;
  if (isUnlockPadPassableForMover(p, unlockedPadInstanceIds)) return true;
  return false;
}

const RAMP_NEIGHBOR: readonly [number, number][] = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];

function rampFacesSolid(
  p: TerrainProps | undefined,
  rx: number,
  rz: number,
  solidX: number,
  solidZ: number
): boolean {
  if (!p?.ramp) return false;
  const dir = RAMP_NEIGHBOR[p.rampDir & 3]!;
  return rx + dir[0] === solidX && rz + dir[1] === solidZ;
}

/** Match server: only enter a ramp tile from the low-side neighbor (opposite `rampDir`). */
function canEnterRampFrom(
  curX: number,
  curZ: number,
  rampX: number,
  rampZ: number,
  ramp: TerrainProps
): boolean {
  if (!ramp.ramp) return true;
  const [rdx, rdz] = RAMP_NEIGHBOR[ramp.rampDir & 3]!;
  return curX === rampX - rdx && curZ === rampZ - rdz;
}

/** Match server `canLeaveRampToFloorNeighbor` (see server `grid.ts`). */
function canLeaveRampToFloorNeighbor(
  rampX: number,
  rampZ: number,
  ramp: TerrainProps,
  nx: number,
  nz: number,
  pNeighbor: TerrainProps | undefined
): boolean {
  if (!ramp.ramp) return true;
  const [rdx, rdz] = RAMP_NEIGHBOR[ramp.rampDir & 3]!;
  const lowX = rampX - rdx;
  const lowZ = rampZ - rdz;
  if (nx === lowX && nz === lowZ) return true;
  if (pNeighbor?.ramp) {
    return canEnterRampFrom(rampX, rampZ, nx, nz, pNeighbor);
  }
  return false;
}

export function inferStartLayerClient(
  wx: number,
  wz: number,
  wy: number,
  placed: ReadonlyMap<string, TerrainProps>,
  moverCtx?: PathfindMoverContext | null,
  roomId?: string
): 0 | 1 {
  return inferTerrainStartLayer(
    wx,
    wz,
    wy,
    placed,
    moverCtx ?? undefined,
    roomId
  );
}

export function waypointWorldY(
  layer: 0 | 1,
  gx: number,
  gz: number,
  placed: ReadonlyMap<string, TerrainProps>
): number {
  if (layer === 0) return 0;
  const p = floorLevelTerrain(placed, gx, gz);
  if (!p || p.passable || p.ramp) return 0;
  return terrainObstacleHeight(p);
}

/** Numeric A* node id (x, z within ±1024 tiles; layer 0|1). */
function terrainNodeId(x: number, z: number, layer: 0 | 1): number {
  return ((x + 1024) * 2048 + (z + 1024)) * 2 + layer;
}

function terrainNodeFromId(id: number): { x: number; z: number; layer: 0 | 1 } {
  const layer = (id % 2) as 0 | 1;
  const xz = (id - layer) / 2;
  const zz = xz % 2048;
  return { x: (xz - zz) / 2048 - 1024, z: zz - 1024, layer };
}

type TerrainOpenNode = { x: number; z: number; layer: 0 | 1; g: number; f: number };

/** Binary min-heap on f (ties: deeper g first) for {@link pathfindTerrain}. */
class TerrainOpenHeap {
  private readonly items: TerrainOpenNode[] = [];
  get size(): number {
    return this.items.length;
  }
  private less(a: TerrainOpenNode, b: TerrainOpenNode): boolean {
    return a.f < b.f || (a.f === b.f && a.g > b.g);
  }
  push(n: TerrainOpenNode): void {
    const it = this.items;
    it.push(n);
    let i = it.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (!this.less(it[i]!, it[parent]!)) break;
      const tmp = it[i]!;
      it[i] = it[parent]!;
      it[parent] = tmp;
      i = parent;
    }
  }
  pop(): TerrainOpenNode | undefined {
    const it = this.items;
    if (it.length === 0) return undefined;
    const top = it[0]!;
    const last = it.pop()!;
    if (it.length > 0) {
      it[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < it.length && this.less(it[l]!, it[m]!)) m = l;
        if (r < it.length && this.less(it[r]!, it[m]!)) m = r;
        if (m === i) break;
        const tmp = it[i]!;
        it[i] = it[m]!;
        it[m] = tmp;
        i = m;
      }
    }
    return top;
  }
}

/**
 * Same rules as server `pathfindTerrain` (including ramp entry from low side only);
 * second coordinate is world Z (`FloorTile.y`). Floor layer uses cardinal steps only.
 *
 * With `beside` the goal is the nearest open tile next to `tx,tz`, floor or block top (only here,
 * the server gets the tile that was found).
 */
export function pathfindTerrain(
  sx: number,
  sz: number,
  startLayer: 0 | 1,
  tx: number,
  tz: number,
  goalLayer: 0 | 1,
  placed: ReadonlyMap<string, TerrainProps>,
  extraWalkable: ReadonlySet<string>,
  roomId: string,
  baseRemoved?: ReadonlySet<string> | null,
  moverCtx?: PathfindMoverContext | null,
  noWalkFloor?: ReadonlySet<string> | null,
  beside = false
): { x: number; z: number; layer: 0 | 1 }[] | null {
  const fw = (x: number, z: number): boolean =>
    moverCtx
      ? floorWalkableTerrainForMover(
          x,
          z,
          placed,
          extraWalkable,
          roomId,
          baseRemoved ?? null,
          moverCtx.address,
          moverCtx.nowMs,
          moverCtx.unlockedPadInstanceIds,
          noWalkFloor
        )
      : floorWalkableTerrain(
          x,
          z,
          placed,
          extraWalkable,
          roomId,
          baseRemoved,
          noWalkFloor
        );

  const goals = new Set<number>();
  const addGoal = (x: number, z: number, layer: 0 | 1): void => {
    const open = layer === 0 ? fw(x, z) : level1SurfaceOpen(placed, x, z);
    if (open) goals.add(terrainNodeId(x, z, layer));
  };
  if (beside) {
    for (const [dx, dz] of DIRS4) {
      addGoal(tx + dx, tz + dz, 0);
      addGoal(tx + dx, tz + dz, 1);
    }
  } else {
    addGoal(tx, tz, goalLayer);
  }
  if (goals.size === 0) {
    return null;
  }

  if (startLayer === 0) {
    if (!fw(sx, sz)) return null;
  } else {
    if (!level1SurfaceOpen(placed, sx, sz)) return null;
  }

  const startKey = terrainNodeId(sx, sz, startLayer);

  // A* (unit step cost, Manhattan heuristic): every move is one cardinal tile step, so the
  // heuristic is consistent and the result is still a shortest route, while far goals in big
  // rooms explore a fraction of the tiles a plain BFS would.
  const heuristic = (x: number, z: number): number =>
    Math.abs(x - tx) + Math.abs(z - tz);
  const open = new TerrainOpenHeap();
  const gScore = new Map<number, number>();
  const closed = new Set<number>();
  const cameFrom = new Map<number, number | null>();
  cameFrom.set(startKey, null);
  gScore.set(startKey, 0);
  open.push({ x: sx, z: sz, layer: startLayer, g: 0, f: heuristic(sx, sz) });
  const relax = (
    nk: number,
    nx: number,
    nz: number,
    layer: 0 | 1,
    fromKey: number,
    g: number
  ): void => {
    if (closed.has(nk)) return;
    const prev = gScore.get(nk);
    if (prev !== undefined && prev <= g) return;
    gScore.set(nk, g);
    cameFrom.set(nk, fromKey);
    open.push({ x: nx, z: nz, layer, g, f: g + heuristic(nx, nz) });
  };
  /** Emit every node one step from (cx, cz, clayer); `skip` prunes before the costly checks. */
  const expand = (
    cx: number,
    cz: number,
    clayer: 0 | 1,
    visit: (nk: number, nx: number, nz: number, layer: 0 | 1) => void,
    skip: (nk: number) => boolean
  ): void => {
    if (clayer === 0) {
      const pCurFloor = floorLevelTerrain(placed, cx, cz);
      for (const [dx, dz] of DIRS4) {
        const nx = cx + dx;
        const nz = cz + dz;
        if (!isWalkableTile(nx, nz, extraWalkable, roomId, baseRemoved, noWalkFloor)) continue;
        const n0 = terrainNodeId(nx, nz, 0);
        if (skip(n0)) continue;
        if (!fw(nx, nz)) continue;
        const pTarget = floorLevelTerrain(placed, nx, nz);
        if (
          pCurFloor?.ramp &&
          !canLeaveRampToFloorNeighbor(
            cx,
            cz,
            pCurFloor,
            nx,
            nz,
            pTarget
          )
        ) {
          continue;
        }
        if (
          pTarget?.ramp &&
          !canEnterRampFrom(cx, cz, nx, nz, pTarget)
        ) {
          continue;
        }
        visit(n0, nx, nz, 0);
      }

      const pr = pCurFloor;
      if (pr?.ramp) {
        const dir = RAMP_NEIGHBOR[pr.rampDir & 3]!;
        const nx = cx + dir[0]!;
        const nz = cz + dir[1]!;
        const np = floorLevelTerrain(placed, nx, nz);
        if (isSolidTerrain(np) && level1SurfaceOpen(placed, nx, nz)) {
          const topKey = terrainNodeId(nx, nz, 1);
          visit(topKey, nx, nz, 1);
        }
      }
    } else {
      const pHere = floorLevelTerrain(placed, cx, cz);
      if (!isSolidTerrain(pHere)) return;
      const h0 = terrainObstacleHeight(pHere);

      for (const [dx, dz] of RAMP_NEIGHBOR) {
        const nx = cx + dx;
        const nz = cz + dz;
        if (!isWalkableTile(nx, nz, extraWalkable, roomId, baseRemoved, noWalkFloor)) continue;
        const pN = floorLevelTerrain(placed, nx, nz);
        if (fw(nx, nz) && rampFacesSolid(pN, nx, nz, cx, cz)) {
          const fk = terrainNodeId(nx, nz, 0);
          visit(fk, nx, nz, 0);
        }
        if (isSolidTerrain(pN) && level1SurfaceOpen(placed, nx, nz)) {
          if (terrainObstacleHeight(pN) === h0) {
            const tk = terrainNodeId(nx, nz, 1);
            visit(tk, nx, nz, 1);
          }
        }
      }
    }
  };

  // Goal-side probe, stepped alongside the A*: a flood out from the goal with the same
  // moves. If it runs dry without meeting the start, the goal sits in a closed pocket (a
  // block top with no ramp, a walled-off patch) and we stop at once, instead of the A*
  // draining every tile reachable from the start (~140 ms in the Commons) on each click.
  // Moves are symmetric (floor steps, ramps up/down, level-1 steps), so the pocket the
  // goal can reach is exactly the set of tiles that can reach the goal.
  let probeActive = !goals.has(startKey);
  const probeSeen = new Set<number>(goals);
  const probeQueue: { x: number; z: number; layer: 0 | 1 }[] = [...goals].map(terrainNodeFromId);
  let probeHead = 0;
  const probeVisit = (nk: number, nx: number, nz: number, layer: 0 | 1): void => {
    if (probeSeen.has(nk)) return;
    probeSeen.add(nk);
    if (nk === startKey) {
      probeActive = false;
      return;
    }
    probeQueue.push({ x: nx, z: nz, layer });
  };
  const probeSkip = (nk: number): boolean => probeSeen.has(nk);

  let steps = 0;

  while (open.size > 0) {
    if (++steps > PATHFIND_MAX_STEPS) return null;
    const cur = open.pop()!;
    const ck = terrainNodeId(cur.x, cur.z, cur.layer);
    if (closed.has(ck) || gScore.get(ck) !== cur.g) continue;
    closed.add(ck);
    if (goals.has(ck)) {
      const out: { x: number; z: number; layer: 0 | 1 }[] = [];
      let k: number | null = ck;
      while (k !== null) {
        out.push(terrainNodeFromId(k));
        k = cameFrom.get(k) ?? null;
      }
      out.reverse();
      return out;
    }

    if (probeActive) {
      if (probeHead >= probeQueue.length) return null;
      const pn = probeQueue[probeHead++]!;
      expand(pn.x, pn.z, pn.layer, probeVisit, probeSkip);
      if (probeSeen.size > PATHFIND_GOAL_PROBE_MAX) probeActive = false;
    }
    expand(
      cur.x,
      cur.z,
      cur.layer,
      (nk, nx, nz, layer) => relax(nk, nx, nz, layer, ck, cur.g + 1),
      (nk) => closed.has(nk)
    );
  }
  return null;
}
