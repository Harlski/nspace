import { resolveBlockColorRgb } from "./blockColors.js";
import {
  getRoomBaseBounds,
  HUB_ROOM_ID,
  normalizeRoomId,
} from "./roomLayouts.js";
import { isUnlockPadPassableForMover } from "./unlockPad/index.js";

/** Integer tile indices on the floor plane: x = column (world X), y = row (world Z). */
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

/** Inclusive tile coordinate bounds: 500×500 grid (–250…249 on each axis). */
export const TILE_COORD_MIN = -250;
export const TILE_COORD_MAX = 249;

function clamp(v: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, v));
}

export function inTileBounds(x: number, z: number): boolean {
  return (
    x >= TILE_COORD_MIN &&
    x <= TILE_COORD_MAX &&
    z >= TILE_COORD_MIN &&
    z <= TILE_COORD_MAX
  );
}

export function isBaseTile(x: number, z: number, roomId: string): boolean {
  const b = getRoomBaseBounds(roomId);
  return (
    x >= b.minX &&
    x <= b.maxX &&
    z >= b.minZ &&
    z <= b.maxZ
  );
}

/** Extra floor tile keys (`Set`) or keyed map (`Map` values are ignored). */
export type ExtraWalkableRef =
  | ReadonlySet<string>
  | ReadonlyMap<string, unknown>;

/** Tile is walkable: base floor for this room or an extra floor tile (within world bounds). */
export function isWalkableTile(
  x: number,
  z: number,
  extraWalkable: ExtraWalkableRef,
  roomId: string,
  /** Base tiles carved out in custom rooms (tileKey); omit when none. */
  baseRemoved?: ReadonlySet<string> | null,
  /** Soft-blocked floor (No-Walk): mesh stays, walk intents reject (ADR 0011). */
  noWalkFloor?: ReadonlySet<string> | null
): boolean {
  if (!inTileBounds(x, z)) {
    return false;
  }
  const k = tileKey(x, z);
  if (noWalkFloor?.has(k)) return false;
  if (isBaseTile(x, z, roomId)) {
    if (baseRemoved?.has(k)) return false;
    return true;
  }
  return extraWalkable.has(k);
}

export function snapToTile(x: number, z: number): { x: number; z: number } {
  return {
    x: Math.round(clamp(x, TILE_COORD_MIN, TILE_COORD_MAX)),
    z: Math.round(clamp(z, TILE_COORD_MIN, TILE_COORD_MAX)),
  };
}

/** Cardinal adjacency on integer tiles (Manhattan distance 1); excludes diagonals. */
export function isOrthogonallyAdjacentToTile(
  playerX: number,
  playerZ: number,
  tileX: number,
  tileZ: number
): boolean {
  const t = snapToTile(playerX, playerZ);
  return Math.abs(t.x - tileX) + Math.abs(t.z - tileZ) === 1;
}

/**
 * Orthogonal path along tile centers (horizontal first, then vertical).
 * World floor uses X and Z; each step is one adjacent tile edge (Manhattan).
 */
export function tileKey(x: number, z: number): string {
  return `${x},${z}`;
}

/** Unique key for a placed obstacle instance at tile + vertical level (0..2). */
export function blockKey(x: number, z: number, y: number): string {
  return `${x},${z},${y}`;
}

export function manhattanPathTiles(
  sx: number,
  sz: number,
  tx: number,
  tz: number
): { x: number; z: number }[] {
  const path: { x: number; z: number }[] = [];
  let x = sx;
  let z = sz;
  path.push({ x, z });
  while (x !== tx) {
    x += Math.sign(tx - x);
    path.push({ x, z });
  }
  while (z !== tz) {
    z += Math.sign(tz - z);
    path.push({ x, z });
  }
  return path;
}

/** Cardinal + diagonal steps (same step count in BFS; diagonals shorten many routes). */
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

/** Cardinal-only: used for terrain floor (layer 0) so path segments never cut L-corners in 3D. */
const DIRS4: readonly [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

function isPassableTile(
  x: number,
  z: number,
  blocked: ReadonlySet<string>,
  extraWalkable: ExtraWalkableRef,
  roomId: string,
  baseRemoved?: ReadonlySet<string> | null,
  noWalkFloor?: ReadonlySet<string> | null
): boolean {
  if (!isWalkableTile(x, z, extraWalkable, roomId, baseRemoved, noWalkFloor)) return false;
  if (blocked.has(tileKey(x, z))) return false;
  return true;
}

/** Safety cap for very large maps (500×500 worst-case search space). */
const PATHFIND_MAX_STEPS = 500_000;
/** Goal-side probe cap in {@link pathfindTerrain}; pockets larger than this fall back to A*. */
const PATHFIND_GOAL_PROBE_MAX = 1024;

/**
 * 8-neighbour BFS (cardinal + diagonal). Diagonal moves require both adjacent
 * cardinal tiles to be passable so we never cut through a blocked corner.
 * `blocked` = solid obstacle keys; `extraWalkable` = extra floor outside the base room.
 */
export function pathfindTiles(
  sx: number,
  sz: number,
  tx: number,
  tz: number,
  blocked: ReadonlySet<string>,
  extraWalkable: ExtraWalkableRef,
  roomId: string,
  baseRemoved?: ReadonlySet<string> | null,
  noWalkFloor?: ReadonlySet<string> | null
): { x: number; z: number }[] | null {
  const sk = tileKey(sx, sz);
  const gk = tileKey(tx, tz);
  if (
    !isWalkableTile(sx, sz, extraWalkable, roomId, baseRemoved, noWalkFloor) ||
    !isWalkableTile(tx, tz, extraWalkable, roomId, baseRemoved, noWalkFloor)
  ) {
    return null;
  }
  if (blocked.has(gk) || blocked.has(sk)) return null;

  const queue: { x: number; z: number }[] = [{ x: sx, z: sz }];
  const cameFrom = new Map<string, string | null>();
  cameFrom.set(sk, null);
  let steps = 0;

  let queueHead = 0;
  while (queueHead < queue.length) {
    if (++steps > PATHFIND_MAX_STEPS) {
      return null;
    }
    const cur = queue[queueHead++]!;
    const ck = tileKey(cur.x, cur.z);
    if (ck === gk) {
      const out: { x: number; z: number }[] = [];
      let k: string | null = gk;
      while (k !== null) {
        const [x, z] = k.split(",").map(Number);
        out.unshift({ x: x!, z: z! });
        k = cameFrom.get(k) ?? null;
      }
      return out;
    }
    for (const [dx, dz] of DIRS8) {
      const nx = cur.x + dx;
      const nz = cur.z + dz;
      if (!isWalkableTile(nx, nz, extraWalkable, roomId, baseRemoved, noWalkFloor)) continue;
      const nk = tileKey(nx, nz);
      if (cameFrom.has(nk)) continue;
      if (blocked.has(nk)) continue;
      if (dx !== 0 && dz !== 0) {
        if (!isPassableTile(cur.x + dx, cur.z, blocked, extraWalkable, roomId, baseRemoved, noWalkFloor))
          continue;
        if (!isPassableTile(cur.x, cur.z + dz, blocked, extraWalkable, roomId, baseRemoved, noWalkFloor))
          continue;
      }
      cameFrom.set(nk, ck);
      queue.push({ x: nx, z: nz });
    }
  }
  return null;
}

/** Match client block vertical extent (world units). */
const BLOCK_SIZE = 0.82;

export type TerrainProps = {
  passable: boolean;
  half: boolean;
  quarter: boolean;
  hex: boolean;
  pyramid: boolean;
  sphere: boolean;
  ramp: boolean;
  rampDir: number;
  colorRgb: number;
  /** Legacy persisted palette index (migration). */
  colorId?: number;
  locked?: boolean;
  /** Seeded at startup for local dev only; never written to the world save. */
  devSeed?: boolean;
  /**
   * One-way teleporter: `pending` until destination is set; then warps to target tile.
   */
  teleporter?:
    | { pending: true }
    | {
        targetRoomId: string;
        targetX: number;
        targetZ: number;
        /** Denormalized label for clients that do not have the room in their catalog (e.g. private). */
        targetRoomDisplayName?: string;
        /** Directory hall: owner wallet for the inline identicon beside the room name. */
        targetRoomOwnerAddress?: string;
        /** Directory hall: people currently in the destination room. */
        targetRoomPlayerCount?: number;
        /** Directory hall: true when at least one real player is in the destination. */
        targetRoomOccupied?: boolean;
        /** Same-room bidirectional pair: `blockKey` of the other teleporter; deleting either removes both. */
        pairedPeerKey?: string;
      };
  // Experimental: Claimable/minable blocks
  claimable?: boolean;
  /** Tutorial layout marker for per-wallet assigned faucet slots. */
  tutorialMineSlot?: boolean;
  active?: boolean;
  cooldownMs?: number; // Cooldown period in milliseconds
  lastClaimedAt?: number; // Timestamp of last claim
  /** When `active` becomes true again (persisted; survives process restarts). */
  claimReactivateAtMs?: number;
  claimedBy?: string; // Address of player who last claimed
  /**
   * Solid gate: `authorizedAddresses` (max {@link GATE_AUTH_MAX}) may open; `adminAddress` manages ACL.
   * Legacy persisted tiles may use only `authorizedAddress` (treated as sole opener + admin).
   */
  gate?: {
    adminAddress?: string;
    authorizedAddress?: string;
    authorizedAddresses?: string[];
    exitX: number;
    exitZ: number;
  };
  /**
   * Unlock Pad: solid until the wallet has a durable grant for `instanceId`, then walkable for
   * that wallet only. See docs/adr/0007-unlock-pad.md.
   */
  unlockPad?: {
    amountLuna: string;
    recipient: string;
    buttonLabel: string;
    proofMode: "optimistic" | "payment_intent";
    instanceId: string;
  };
  /** Sale Display foot — exclusive stack occupancy. */
  saleDisplayId?: string;
  /** Ephemeral: gate passage for {@link TerrainProps.gateOpen.openedBy} until `untilMs`. */
  gateOpen?: {
    openedBy: string;
    untilMs: number;
  };
  /**
   * Pyramid only: multiplier on default inscribed base radius (`1` = default footprint).
   */
  pyramidBaseScale?: number;
  /**
   * Hex prism only: multiplier on inscribed radius (`1` = default footprint).
   */
  hexRadiusScale?: number;
  /**
   * Sphere only: multiplier on radius (`1` = default size).
   */
  sphereRadiusScale?: number;
  /**
   * Plain cube only: 0–3 = 0°, 90°, 180°, 270° per axis (visual; walk height unchanged).
   */
  cubeRotX?: number;
  cubeRotY?: number;
  cubeRotZ?: number;
  /** @deprecated Migrated to `cubeRotX` on load. */
  cubePitch?: number;
};

export function normalizeWalletKey(addr: string): string {
  return String(addr).replace(/\s+/g, "").toUpperCase();
}

/** Max distinct wallets allowed to open a gate (UI table rows). */
export const GATE_AUTH_MAX = 5;

export type GateConfigNormalized = {
  adminAddress: string;
  authorizedAddresses: string[];
  exitX: number;
  exitZ: number;
};

/**
 * Canonical gate ACL from stored props (migrates legacy `authorizedAddress`).
 * Returns null only when there is no usable opener/admin.
 */
export function normalizeGateConfig(
  g: NonNullable<TerrainProps["gate"]>
): GateConfigNormalized | null {
  const exitX = g.exitX;
  const exitZ = g.exitZ;
  const legacy = g.authorizedAddress
    ? normalizeWalletKey(String(g.authorizedAddress))
    : "";
  let auths: string[] = [];
  if (Array.isArray(g.authorizedAddresses)) {
    for (const a of g.authorizedAddresses) {
      const c = normalizeWalletKey(String(a));
      if (c) auths.push(c);
    }
  }
  if (legacy && !auths.includes(legacy)) auths.unshift(legacy);
  auths = [...new Set(auths)].filter(Boolean).slice(0, GATE_AUTH_MAX);
  let admin = g.adminAddress ? normalizeWalletKey(String(g.adminAddress)) : "";
  if (!admin) admin = legacy;
  if (!admin && auths.length > 0) admin = auths[0]!;
  if (!admin) return null;
  if (!auths.includes(admin)) {
    auths = [admin, ...auths.filter((x) => x !== admin)].slice(0, GATE_AUTH_MAX);
  }
  if (auths.length === 0) auths = [admin];
  return { adminAddress: admin, authorizedAddresses: auths, exitX, exitZ };
}

/** Payload for obstacle broadcasts (always includes admin + list). */
export function gateWirePayload(
  g: NonNullable<TerrainProps["gate"]>
): GateConfigNormalized {
  const n = normalizeGateConfig(g);
  if (n) return n;
  const leg = normalizeWalletKey(String(g.authorizedAddress || ""));
  return {
    adminAddress: leg,
    authorizedAddresses: leg ? [leg] : [],
    exitX: g.exitX,
    exitZ: g.exitZ,
  };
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

const PYRAMID_BASE_SCALE_MIN = 1;
const PYRAMID_BASE_SCALE_MAX = 1.65;

export function clampPyramidBaseScale(v: number): number {
  const x = Number(v);
  if (!Number.isFinite(x)) return 1;
  return Math.max(
    PYRAMID_BASE_SCALE_MIN,
    Math.min(PYRAMID_BASE_SCALE_MAX, x)
  );
}

const HEX_RADIUS_SCALE_MIN = 0.25;
const HEX_RADIUS_SCALE_MAX = 1;
const SPHERE_RADIUS_SCALE_MIN = 0.25;
const SPHERE_RADIUS_SCALE_MAX = 1;

export function clampHexRadiusScale(v: number): number {
  const x = Number(v);
  if (!Number.isFinite(x)) return 1;
  return Math.max(
    HEX_RADIUS_SCALE_MIN,
    Math.min(HEX_RADIUS_SCALE_MAX, x)
  );
}

export function clampSphereRadiusScale(v: number): number {
  const x = Number(v);
  if (!Number.isFinite(x)) return 1;
  return Math.max(
    SPHERE_RADIUS_SCALE_MIN,
    Math.min(SPHERE_RADIUS_SCALE_MAX, x)
  );
}

export function isPlainCubeTerrain(parts: {
  hex: boolean;
  pyramid: boolean;
  sphere: boolean;
  ramp: boolean;
}): boolean {
  return !parts.hex && !parts.pyramid && !parts.sphere && !parts.ramp;
}

export function clampCubePitch(v: unknown): number {
  const n = Math.floor(Number(v));
  if (!Number.isFinite(n) || n !== 1) return 0;
  return 1;
}

export type CubeRotation = {
  cubeRotX: number;
  cubeRotY: number;
  cubeRotZ: number;
};

export function clampCubeRotStep(v: unknown): number {
  const n = Math.floor(Number(v));
  if (!Number.isFinite(n)) return 0;
  return ((n % 4) + 4) % 4;
}

export function normalizeCubeRotation(src: {
  cubeRotX?: unknown;
  cubeRotY?: unknown;
  cubeRotZ?: unknown;
  cubePitch?: unknown;
}): CubeRotation {
  const rotX =
    src.cubeRotX !== undefined
      ? clampCubeRotStep(src.cubeRotX)
      : clampCubePitch(src.cubePitch) === 1
        ? 1
        : 0;
  return {
    cubeRotX: rotX,
    cubeRotY: clampCubeRotStep(src.cubeRotY ?? 0),
    cubeRotZ: clampCubeRotStep(src.cubeRotZ ?? 0),
  };
}

export function cubeRotationForPlainCube(
  parts: { hex: boolean; pyramid: boolean; sphere: boolean; ramp: boolean },
  src: {
    cubeRotX?: unknown;
    cubeRotY?: unknown;
    cubeRotZ?: unknown;
    cubePitch?: unknown;
  }
): CubeRotation {
  if (!isPlainCubeTerrain(parts)) {
    return { cubeRotX: 0, cubeRotY: 0, cubeRotZ: 0 };
  }
  return normalizeCubeRotation(src);
}

/** Canonicalize prism shape flags (ramp wins, then sphere, pyramid, then hex). */
export function normalizeBlockPrismParts(input: {
  hex?: boolean;
  pyramid?: boolean;
  sphere?: boolean;
  ramp?: boolean;
}): { hex: boolean; pyramid: boolean; sphere: boolean; ramp: boolean } {
  const ramp = Boolean(input.ramp);
  if (ramp) return { hex: false, pyramid: false, sphere: false, ramp: true };
  const sphere = Boolean(input.sphere);
  if (sphere) return { hex: false, pyramid: false, sphere: true, ramp: false };
  const pyramid = Boolean(input.pyramid);
  if (pyramid) return { hex: false, pyramid: true, sphere: false, ramp: false };
  return { hex: Boolean(input.hex), pyramid: false, sphere: false, ramp: false };
}

export function coerceTerrainColorFields(p: TerrainProps): TerrainProps {
  return { ...p, colorRgb: resolveBlockColorRgb(p) };
}

export function coerceTerrainPrismFields(p: TerrainProps): TerrainProps {
  const n = normalizeBlockPrismParts(p);
  const merged = { ...p, ...n };
  let out: TerrainProps = merged;
  if (!merged.pyramid) {
    out = { ...out, pyramidBaseScale: 1 };
  } else {
    out = {
      ...out,
      pyramidBaseScale: clampPyramidBaseScale(merged.pyramidBaseScale ?? 1),
    };
  }
  if (!merged.hex) {
    out = { ...out, hexRadiusScale: 1 };
  } else {
    out = {
      ...out,
      hexRadiusScale: clampHexRadiusScale(
        merged.hexRadiusScale ??
          (merged as { hexHeightScale?: number }).hexHeightScale ??
          1
      ),
    };
  }
  if (!merged.sphere) {
    out = { ...out, sphereRadiusScale: 1 };
  } else {
    out = {
      ...out,
      sphereRadiusScale: clampSphereRadiusScale(merged.sphereRadiusScale ?? 1),
    };
  }
  if (!isPlainCubeTerrain(n)) {
    out = { ...out, cubeRotX: 0, cubeRotY: 0, cubeRotZ: 0 };
  } else {
    const rot = normalizeCubeRotation(merged);
    out = { ...out, ...rot };
  }
  return coerceTerrainColorFields(out);
}

export function terrainObstacleHeight(p: TerrainProps): number {
  if (p.quarter) return BLOCK_SIZE * 0.25;
  if (p.half) return BLOCK_SIZE * 0.5;
  return BLOCK_SIZE;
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
  /** Gates / Unlock Pads are passages, not standable platforms. */
  if (base.gate) return false;
  if (base.unlockPad) return false;
  return !hasStackBlockAtLevel(placed, x, z, 1);
}

const TILE_COLUMN_HALF = 0.5;
const STAND_ON_TOP_BELOW = 0.22;
const STAND_ON_TOP_ABOVE = 0.5;

/**
 * Whether the avatar is on floor (layer 0) or on top of a level-0 solid (layer 1).
 * Uses feet height and tile occupancy; when `snapToTile` rounds to an empty neighbor
 * near a block edge, still detects layer 1 so pathfinding matches actual stance.
 */
export type PathfindMoverContext = { address: string; nowMs: number };

export function inferTerrainStartLayer(
  px: number,
  pz: number,
  py: number,
  placed: ReadonlyMap<string, TerrainProps>,
  moverCtx?: PathfindMoverContext | null,
  roomId?: string
): 0 | 1 {
  const t = snapToTile(px, pz);
  const propHere = floorLevelTerrain(placed, t.x, t.z);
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
    if (propHere.gate) return 0;
    if (propHere.unlockPad) return 0;
    const h = terrainObstacleHeight(propHere);
    if (py >= h - STAND_ON_TOP_BELOW) return 1;
    return 0;
  }
  if (py < 0.06) return 0;
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const sx = t.x + dx;
      const sz = t.z + dz;
      if (!inTileBounds(sx, sz)) continue;
      if (
        Math.max(Math.abs(px - sx), Math.abs(pz - sz)) >
        TILE_COLUMN_HALF + 1e-3
      ) {
        continue;
      }
      const prop = floorLevelTerrain(placed, sx, sz);
      if (!prop || prop.passable || prop.ramp) continue;
      if (!level1SurfaceOpen(placed, sx, sz)) continue;
      const h = terrainObstacleHeight(prop);
      if (
        py >= h - STAND_ON_TOP_BELOW &&
        py <= h + STAND_ON_TOP_ABOVE
      ) {
        return 1;
      }
    }
  }
  return 0;
}

export function floorWalkableTerrain(
  x: number,
  z: number,
  placed: ReadonlyMap<string, TerrainProps>,
  extraWalkable: ExtraWalkableRef,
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

/** Like {@link floorWalkableTerrain}, but a gate that is open for `moverAddress` counts as walkable. */
export function floorWalkableTerrainForMover(
  x: number,
  z: number,
  placed: ReadonlyMap<string, TerrainProps>,
  extraWalkable: ExtraWalkableRef,
  roomId: string,
  baseRemoved: ReadonlySet<string> | null | undefined,
  moverAddress: string | null,
  nowMs: number,
  noWalkFloor?: ReadonlySet<string> | null
): boolean {
  if (!isWalkableTile(x, z, extraWalkable, roomId, baseRemoved, noWalkFloor)) return false;
  const p = placed.get(tileKey(x, z)) ?? placed.get(blockKey(x, z, 0));
  if (!p) return true;
  if (p.passable || p.ramp) return true;
  if (isGatePassableForMover(p, moverAddress, nowMs, roomId)) return true;
  if (isUnlockPadPassableForMover(p, roomId, moverAddress)) return true;
  return false;
}

/** Empty walkable floor tile suitable for placing a passable teleporter obstacle. */
export function canPlaceTeleporterFoot(
  roomId: string,
  x: number,
  z: number,
  placed: ReadonlyMap<string, TerrainProps>,
  extraWalkable: ExtraWalkableRef,
  baseRemoved?: ReadonlySet<string> | null,
  noWalkFloor?: ReadonlySet<string> | null
): boolean {
  if (!floorWalkableTerrain(x, z, placed, extraWalkable, roomId, baseRemoved, noWalkFloor)) return false;
  const prefix = `${x},${z},`;
  for (const key of placed.keys()) {
    if (key.startsWith(prefix)) return false;
  }
  return true;
}

export function teleporterInColumn(
  placed: ReadonlyMap<string, TerrainProps>,
  x: number,
  z: number
): boolean {
  const prefix = `${x},${z},`;
  for (const [key, props] of placed) {
    if (key.startsWith(prefix) && props.teleporter) return true;
  }
  return false;
}

/**
 * Player teleporters: floor (y=0) or one block up (y=1) only; never on y=2 or atop another teleporter.
 */
export function canPlaceTeleporterAt(
  roomId: string,
  x: number,
  z: number,
  yLevel: number,
  placed: ReadonlyMap<string, TerrainProps>,
  extraWalkable: ExtraWalkableRef,
  baseRemoved?: ReadonlySet<string> | null,
  noWalkFloor?: ReadonlySet<string> | null
): boolean {
  if (yLevel > 1) return false;
  if (teleporterInColumn(placed, x, z)) return false;
  if (yLevel === 0) {
    return canPlaceTeleporterFoot(
      roomId,
      x,
      z,
      placed,
      extraWalkable,
      baseRemoved,
      noWalkFloor
    );
  }
  const below = placed.get(`${x},${z},0`);
  if (!below || below.teleporter) return false;
  return true;
}

const RAMP_NEIGHBOR: readonly [number, number][] = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];

/** Ramp tile at (rx,rz) slopes toward the neighboring solid at (sx,sz). */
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

/**
 * Floor layer may only step onto a ramp tile from the low-side neighbor (opposite `rampDir`),
 * walking in the same direction the ramp faces (toward the solid). Entering from the sides or
 * from behind the solid is not allowed.
 */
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

/**
 * From a ramp cell (layer 0), only step to the **low-side** floor neighbor, or onto an
 * adjacent ramp (same entry rules as {@link canEnterRampFrom}). Sideways / high-side
 * floor steps were graph-legal but collide with the solid the ramp faces - e.g. reversing
 * mid-descent could route into the block behind the slope and soft-lock movement.
 */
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
 * Pathfind with floor (layer 0) and block tops (layer 1). Ramps connect floor to a
 * neighboring solid block's top. On floor, you may only **enter** a ramp tile from the
 * low-side neighbor (opposite `rampDir`), walking toward the solid. Descent from a block
 * top to the floor is only allowed onto an adjacent ramp that faces that solid.
 *
 * Floor steps use **cardinal neighbors only** (no diagonal BFS edges): diagonal graph moves
 * still produced straight-line motion between tile centers that could pass through
 * corner-blocking geometry; cardinals keep each segment axis-aligned in XZ.
 */
export function pathfindTerrain(
  sx: number,
  sz: number,
  startLayer: 0 | 1,
  tx: number,
  tz: number,
  goalLayer: 0 | 1,
  placed: ReadonlyMap<string, TerrainProps>,
  extraWalkable: ExtraWalkableRef,
  roomId: string,
  baseRemoved?: ReadonlySet<string> | null,
  moverCtx?: PathfindMoverContext | null,
  noWalkFloor?: ReadonlySet<string> | null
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

  const isValidTerrainGoalLocal = (
    gx: number,
    gz: number,
    gl: 0 | 1
  ): boolean => {
    if (gl === 0) return fw(gx, gz);
    return level1SurfaceOpen(placed, gx, gz);
  };

  if (!isValidTerrainGoalLocal(tx, tz, goalLayer)) {
    return null;
  }
  if (startLayer === 0) {
    if (!fw(sx, sz)) return null;
  } else {
    if (!level1SurfaceOpen(placed, sx, sz)) return null;
  }

  const startKey = terrainNodeId(sx, sz, startLayer);
  const goalKey = terrainNodeId(tx, tz, goalLayer);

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
  let probeActive = startKey !== goalKey;
  const probeSeen = new Set<number>([goalKey]);
  const probeQueue: { x: number; z: number; layer: 0 | 1 }[] = [
    { x: tx, z: tz, layer: goalLayer },
  ];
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
    if (ck === goalKey) {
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

/** Remove persisted `gateOpen` once past `untilMs` (process restarts). */
export function stripStaleGateOpenOnLoad(
  p: TerrainProps,
  nowMs: number
): TerrainProps {
  if (!p.gateOpen) return p;
  if (nowMs >= p.gateOpen.untilMs) {
    const { gateOpen: _go, ...rest } = p;
    return rest as TerrainProps;
  }
  return p;
}

/** Legacy paired teleporters stored `pairId`; strip on load. */
export function normalizeTeleporterPropsForLoad(p: TerrainProps): TerrainProps {
  const base: TerrainProps = {
    ...p,
    pyramid: p.pyramid ?? false,
    sphere: p.sphere ?? false,
    hex: p.hex ?? false,
    ramp: p.ramp ?? false,
    pyramidBaseScale: p.pyramidBaseScale,
  };
  const tp = base.teleporter;
  const now = Date.now();
  if (!tp) return stripStaleGateOpenOnLoad(coerceTerrainPrismFields(base), now);
  if ("pending" in tp && tp.pending)
    return stripStaleGateOpenOnLoad(coerceTerrainPrismFields(base), now);
  if ("pairId" in tp) {
    const t = tp as {
      pairId: string;
      targetRoomId: string;
      targetX: number;
      targetZ: number;
    };
    return stripStaleGateOpenOnLoad(
      coerceTerrainPrismFields({
        ...base,
        teleporter: {
          targetRoomId: t.targetRoomId,
          targetX: t.targetX,
          targetZ: t.targetZ,
        },
      }),
      now
    );
  }
  return stripStaleGateOpenOnLoad(coerceTerrainPrismFields(base), now);
}
