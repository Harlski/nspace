import { randomInt } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { RoomBounds } from "./roomLayouts.js";
import { forgetLikesSeen } from "./roomThumbsUp.js";
import { walletDisplayName } from "./walletDisplayName.js";

const DATA_DIR = DATA_FOLDER;
const ROOM_REGISTRY_FILE = path.join(DATA_DIR, "rooms.json");

/** A fixed room background: a color (`#rrggbb`), or one of the three there were before. */
export type RoomBackgroundNeutral = "black" | "white" | "gray" | `#${string}`;

export const isFixedBackground = (v: unknown): v is RoomBackgroundNeutral =>
  v === "black" || v === "white" || v === "gray" || (typeof v === "string" && /^#[0-9a-f]{6}$/.test(v));

export type PersistedRoomDef = {
  id: string;
  bounds: RoomBounds;
  /** Present in v2+; omitted in legacy v1 files. */
  ownerAddress?: string;
  displayName?: string;
  isPublic?: boolean;
  /** v4+: soft-delete timestamp (ms); absent or null = active. */
  deletedAt?: number | null;
  /** v5+: admin-created room listed with built-in “official” rooms; does not count toward player room cap. */
  isOfficial?: boolean;
  /** Optional custom sky hue (degrees 0–359) for dynamic rooms; omitted = default water tone. */
  backgroundHueDeg?: number | null;
  /** Fixed color when set; takes precedence over hue. */
  backgroundNeutral?: RoomBackgroundNeutral | null;
  /** v6+: default tile where new visitors spawn when they have no saved position; omitted = room center. */
  joinSpawnX?: number | null;
  joinSpawnZ?: number | null;
  /** v7+: extra wallets (compact NQ) allowed to build/edit in this room beyond owner/admin. */
  builderAddresses?: string[];
  /** v8+: when false, deployable cosmetics cannot be used in this room (default true). */
  deployablesAllowed?: boolean;
  /** Official rooms with land around them; omitted = none. */
  land?: RoomLand;
};

export type RoomLand = "selling" | "closed";

type PersistedRoomsFileV1 = {
  version: 1;
  rooms: PersistedRoomDef[];
};

type PersistedRoomsFileV2 = {
  version: 2;
  rooms: PersistedRoomDef[];
};

type PersistedRoomsFileV3 = {
  version: 3;
  rooms: PersistedRoomDef[];
};

type PersistedRoomsFileV4 = {
  version: 4;
  rooms: PersistedRoomDef[];
};

type PersistedRoomsFileV5 = {
  version: 5;
  rooms: PersistedRoomDef[];
};

type PersistedRoomsFileV6 = {
  version: 6;
  rooms: PersistedRoomDef[];
};

type PersistedRoomsFileV7 = {
  version: 7;
  rooms: PersistedRoomDef[];
};

type PersistedRoomsFileV8 = {
  version: 8;
  rooms: PersistedRoomDef[];
};

type PersistedRoomsFile =
  | PersistedRoomsFileV1
  | PersistedRoomsFileV2
  | PersistedRoomsFileV3
  | PersistedRoomsFileV4
  | PersistedRoomsFileV5
  | PersistedRoomsFileV6
  | PersistedRoomsFileV7
  | PersistedRoomsFileV8;

/** Max wallets on a single room's builder allowlist. */
export const MAX_ROOM_BUILDERS = 50;

type DynamicRoomEntry = {
  bounds: RoomBounds;
  /** Wallet that created the room; null for legacy entries without owner. */
  ownerAddress: string | null;
  displayName: string;
  /** When false, room is hidden from the public catalog but joinable by code. */
  isPublic: boolean;
  /** When set, room is soft-deleted (hidden from play; restorable by admin). */
  deletedAt: number | null;
  /** Admin-created; listed as official; omitted from per-player owned-room counts. */
  isOfficial: boolean;
  /** Custom scene background hue (0–359), or null when using neutral or default. */
  backgroundHueDeg: number | null;
  /** Solid neutral background; when non-null, overrides hue for rendering. */
  backgroundNeutral: RoomBackgroundNeutral | null;
  /** Custom default join tile (integers); both null = use room bounds center. */
  joinSpawnX: number | null;
  joinSpawnZ: number | null;
  /** Extra wallets (compact NQ keys) allowed to build/edit beyond owner/admin. */
  builderAddresses: string[];
  /** When false, players cannot deploy tile cosmetics in this room. */
  deployablesAllowed: boolean;
  /** Official rooms: land around the room is for sale, was (some is owned), or never (null). */
  land: RoomLand | null;
};

import { JOIN_CODE_CHARS, JOIN_CODE_LENGTH } from "./joinCode.js";
import { DATA_FOLDER } from "./dataFolder.js";

const dynamicRooms = new Map<string, DynamicRoomEntry>();

export { JOIN_CODE_LENGTH as WALLET_ROOM_CODE_LENGTH };

function ensureDataDir(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function normalizeRoomIdRaw(roomId: string): string {
  return roomId.trim().toLowerCase();
}

function compactAddress(addr: string): string {
  return String(addr).replace(/\s+/g, "").toUpperCase();
}

/** Compact + validate a Nimiq user address (NQ + 34 base32 chars); null if malformed. */
function normalizeBuilderAddress(addr: unknown): string | null {
  if (typeof addr !== "string") return null;
  const c = compactAddress(addr);
  return /^NQ[0-9A-Z]{34}$/.test(c) ? c : null;
}

/** Dedupe + validate a builder allowlist; caps at {@link MAX_ROOM_BUILDERS}. */
export function sanitizeBuilderAddresses(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of list) {
    const c = normalizeBuilderAddress(raw);
    if (!c || seen.has(c)) continue;
    seen.add(c);
    out.push(c);
    if (out.length >= MAX_ROOM_BUILDERS) break;
  }
  return out;
}

/** Validate a single wallet address for an ownership transfer (compact NQ). */
export function normalizeOwnerAddressPatch(
  v: unknown
): { ok: true; owner: string } | { ok: false; reason: string } {
  const c = normalizeBuilderAddress(v);
  if (!c) {
    return {
      ok: false,
      reason: `Invalid new owner wallet address: ${String(v).slice(0, 48)}`,
    };
  }
  return { ok: true, owner: c };
}

export function normalizeBuilderAddressesPatch(
  v: unknown
): { ok: true; builders: string[] } | { ok: false; reason: string } {
  if (!Array.isArray(v)) {
    return { ok: false, reason: "Builder list must be an array of wallet addresses." };
  }
  if (v.length > MAX_ROOM_BUILDERS) {
    return {
      ok: false,
      reason: `A room can have at most ${MAX_ROOM_BUILDERS} builders.`,
    };
  }
  for (const raw of v) {
    if (normalizeBuilderAddress(raw) === null) {
      return {
        ok: false,
        reason: `Invalid wallet address: ${String(raw).slice(0, 48)}`,
      };
    }
  }
  return { ok: true, builders: sanitizeBuilderAddresses(v) };
}

function isValidBounds(bounds: RoomBounds): boolean {
  return (
    Number.isFinite(bounds.minX) &&
    Number.isFinite(bounds.maxX) &&
    Number.isFinite(bounds.minZ) &&
    Number.isFinite(bounds.maxZ) &&
    bounds.minX <= bounds.maxX &&
    bounds.minZ <= bounds.maxZ
  );
}

function validateDisplayName(raw: string): string | null {
  const t = raw.trim();
  if (t.length < 1 || t.length > 48) return null;
  if (/[\x00-\x1f]/.test(t)) return null;
  try {
    return t.normalize("NFC");
  } catch {
    return t;
  }
}

function normalizePersistedBackgroundHueDeg(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) return null;
  return Math.round(((n % 360) + 360) % 360);
}

export function normalizeBackgroundHuePatch(
  v: unknown
): { ok: true; hue: number | null } | { ok: false; reason: string } {
  if (v === null) return { ok: true, hue: null };
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) {
    return { ok: false, reason: "Background hue must be a number or null." };
  }
  return { ok: true, hue: Math.round(((n % 360) + 360) % 360) };
}

function normalizePersistedBackgroundNeutral(
  v: unknown
): RoomBackgroundNeutral | null {
  return isFixedBackground(v) ? v : null;
}

export function normalizeBackgroundNeutralPatch(
  v: unknown
):
  | { ok: true; neutral: RoomBackgroundNeutral | null }
  | { ok: false; reason: string } {
  if (v === null) return { ok: true, neutral: null };
  if (isFixedBackground(v)) return { ok: true, neutral: v };
  return {
    ok: false,
    reason: "Background must be a color (#rrggbb), black, white, gray, or null.",
  };
}

function generateUniqueRoomId(defaultRoomIds: ReadonlySet<string>): string {
  for (let attempt = 0; attempt < 400; attempt++) {
    let code = "";
    for (let i = 0; i < JOIN_CODE_LENGTH; i++) {
      code += JOIN_CODE_CHARS[randomInt(JOIN_CODE_CHARS.length)]!;
    }
    const id = code.toLowerCase();
    if (!defaultRoomIds.has(id) && !dynamicRooms.has(id)) return id;
  }
  return "";
}

function persistRoomsFile(): void {
  ensureDataDir();
  const payload: PersistedRoomsFileV8 = {
    version: 8,
    rooms: [...dynamicRooms.entries()].map(([id, entry]) => ({
      id,
      bounds: entry.bounds,
      displayName: entry.displayName,
      isPublic: entry.isPublic,
      isOfficial: entry.isOfficial,
      ...(entry.ownerAddress ? { ownerAddress: entry.ownerAddress } : {}),
      ...(entry.deletedAt != null ? { deletedAt: entry.deletedAt } : {}),
      ...(entry.backgroundHueDeg != null
        ? { backgroundHueDeg: entry.backgroundHueDeg }
        : {}),
      ...(entry.backgroundNeutral != null
        ? { backgroundNeutral: entry.backgroundNeutral }
        : {}),
      ...(entry.joinSpawnX != null && entry.joinSpawnZ != null
        ? { joinSpawnX: entry.joinSpawnX, joinSpawnZ: entry.joinSpawnZ }
        : {}),
      ...(entry.builderAddresses.length
        ? { builderAddresses: entry.builderAddresses }
        : {}),
      ...(entry.deployablesAllowed === false ? { deployablesAllowed: false } : {}),
      ...(entry.land ? { land: entry.land } : {}),
    })),
  };
  const tmp = `${ROOM_REGISTRY_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(payload), "utf8");
  fs.renameSync(tmp, ROOM_REGISTRY_FILE);
}

export function loadRoomRegistry(defaultRoomIds: ReadonlySet<string>): void {
  dynamicRooms.clear();
  if (!fs.existsSync(ROOM_REGISTRY_FILE)) return;
  try {
    const raw = JSON.parse(
      fs.readFileSync(ROOM_REGISTRY_FILE, "utf8")
    ) as PersistedRoomsFile;
    if (
      raw.version !== 1 &&
      raw.version !== 2 &&
      raw.version !== 3 &&
      raw.version !== 4 &&
      raw.version !== 5 &&
      raw.version !== 6 &&
      raw.version !== 7 &&
      raw.version !== 8
    ) {
      return;
    }
    if (!Array.isArray(raw.rooms)) return;
    for (const r of raw.rooms) {
      const id = normalizeRoomIdRaw(String(r.id ?? ""));
      if (!id || defaultRoomIds.has(id)) continue;
      if (!isValidBounds(r.bounds)) continue;
      let owner: string | null = null;
      if (
        raw.version >= 2 &&
        typeof r.ownerAddress === "string" &&
        r.ownerAddress.trim()
      ) {
        owner = compactAddress(r.ownerAddress);
      }
      let displayName: string;
      if (
        raw.version >= 3 &&
        typeof r.displayName === "string" &&
        r.displayName.trim()
      ) {
        displayName = r.displayName.trim();
      } else if (owner && typeof r.ownerAddress === "string") {
        displayName = `${walletDisplayName(r.ownerAddress)}'s room`;
      } else {
        displayName = `Room ${id.toUpperCase()}`;
      }
      const isPublic = raw.version >= 3 ? r.isPublic !== false : true;

      let deletedAt: number | null = null;
      if (
        raw.version >= 4 &&
        typeof r.deletedAt === "number" &&
        Number.isFinite(r.deletedAt)
      ) {
        deletedAt = r.deletedAt;
      }

      const isOfficial = r.isOfficial === true;
      const backgroundHueDeg = normalizePersistedBackgroundHueDeg(
        r.backgroundHueDeg
      );
      const backgroundNeutral = normalizePersistedBackgroundNeutral(
        (r as { backgroundNeutral?: unknown }).backgroundNeutral
      );

      let joinSpawnX: number | null = null;
      let joinSpawnZ: number | null = null;
      if (raw.version >= 6) {
        const jx = (r as { joinSpawnX?: unknown }).joinSpawnX;
        const jz = (r as { joinSpawnZ?: unknown }).joinSpawnZ;
        if (
          typeof jx === "number" &&
          Number.isFinite(jx) &&
          typeof jz === "number" &&
          Number.isFinite(jz)
        ) {
          joinSpawnX = Math.floor(jx);
          joinSpawnZ = Math.floor(jz);
        }
      }

      const builderAddresses =
        raw.version >= 7
          ? sanitizeBuilderAddresses(
              (r as { builderAddresses?: unknown }).builderAddresses
            )
          : [];

      const deployablesAllowed =
        raw.version >= 8
          ? (r as { deployablesAllowed?: unknown }).deployablesAllowed !== false
          : true;

      dynamicRooms.set(id, {
        bounds: {
          minX: Math.floor(r.bounds.minX),
          maxX: Math.floor(r.bounds.maxX),
          minZ: Math.floor(r.bounds.minZ),
          maxZ: Math.floor(r.bounds.maxZ),
        },
        ownerAddress: owner,
        displayName,
        isPublic,
        deletedAt,
        isOfficial,
        backgroundHueDeg,
        backgroundNeutral,
        joinSpawnX,
        joinSpawnZ,
        builderAddresses,
        deployablesAllowed,
        land: isOfficial && (r.land === "selling" || r.land === "closed") ? r.land : null,
      });
    }
  } catch (err) {
    console.error("[rooms] failed to load room registry", err);
  }
}

export function listDynamicRooms(): Array<{
  id: string;
  bounds: RoomBounds;
  ownerAddress: string | null;
  displayName: string;
  isPublic: boolean;
  isOfficial: boolean;
  backgroundHueDeg: number | null;
  backgroundNeutral: RoomBackgroundNeutral | null;
}> {
  return [...dynamicRooms.entries()]
    .filter(([, entry]) => !entry.deletedAt)
    .map(([id, entry]) => ({
      id,
      bounds: { ...entry.bounds },
      ownerAddress: entry.ownerAddress,
      displayName: entry.displayName,
      isPublic: entry.isPublic,
      isOfficial: entry.isOfficial,
      backgroundHueDeg: entry.backgroundHueDeg,
      backgroundNeutral: entry.backgroundNeutral,
    }));
}

/** Soft-deleted rooms (admin restore list). */
export function listDeletedDynamicRooms(): Array<{
  id: string;
  bounds: RoomBounds;
  ownerAddress: string | null;
  displayName: string;
  isPublic: boolean;
  isOfficial: boolean;
  deletedAt: number;
  backgroundHueDeg: number | null;
  backgroundNeutral: RoomBackgroundNeutral | null;
}> {
  const out: Array<{
    id: string;
    bounds: RoomBounds;
    ownerAddress: string | null;
    displayName: string;
    isPublic: boolean;
    isOfficial: boolean;
    deletedAt: number;
    backgroundHueDeg: number | null;
    backgroundNeutral: RoomBackgroundNeutral | null;
  }> = [];
  for (const [id, entry] of dynamicRooms.entries()) {
    if (!entry.deletedAt) continue;
    out.push({
      id,
      bounds: { ...entry.bounds },
      ownerAddress: entry.ownerAddress,
      displayName: entry.displayName,
      isPublic: entry.isPublic,
      isOfficial: entry.isOfficial,
      deletedAt: entry.deletedAt,
      backgroundHueDeg: entry.backgroundHueDeg,
      backgroundNeutral: entry.backgroundNeutral,
    });
  }
  return out;
}

export function countRoomsOwnedBy(ownerAddress: string): number {
  const want = compactAddress(ownerAddress);
  let n = 0;
  for (const entry of dynamicRooms.values()) {
    if (entry.deletedAt) continue;
    if (entry.isOfficial) continue;
    if (entry.ownerAddress && compactAddress(entry.ownerAddress) === want) {
      n += 1;
    }
  }
  return n;
}

export function listRoomsOwnedBy(ownerAddress: string): Array<{
  id: string;
  displayName: string;
  isPublic: boolean;
}> {
  const want = compactAddress(ownerAddress);
  if (!want) return [];
  const out: Array<{
    id: string;
    displayName: string;
    isPublic: boolean;
  }> = [];
  for (const [id, entry] of dynamicRooms.entries()) {
    if (entry.deletedAt) continue;
    if (entry.isOfficial) continue;
    if (!entry.ownerAddress || compactAddress(entry.ownerAddress) !== want) continue;
    out.push({
      id,
      displayName: entry.displayName,
      isPublic: entry.isPublic,
    });
  }
  out.sort((a, b) => a.displayName.localeCompare(b.displayName) || a.id.localeCompare(b.id));
  return out;
}

export function getDynamicRoomBounds(roomId: string): RoomBounds | null {
  const id = normalizeRoomIdRaw(roomId);
  const entry = dynamicRooms.get(id);
  return entry ? { ...entry.bounds } : null;
}

export function hasDynamicRoom(roomId: string): boolean {
  const id = normalizeRoomIdRaw(roomId);
  const e = dynamicRooms.get(id);
  return !!e && !e.deletedAt;
}

/** Compact owner address for an active dynamic room, or null if none / not dynamic. */
export function getDynamicRoomOwnerAddress(roomId: string): string | null {
  const id = normalizeRoomIdRaw(roomId);
  const entry = dynamicRooms.get(id);
  if (!entry || entry.deletedAt) return null;
  return entry.ownerAddress;
}

/** Listing fields for Knock Knock / Open House (active dynamic rooms only). */
export function getDynamicRoomListingMeta(roomId: string): {
  ownerAddress: string | null;
  isPublic: boolean;
  isOfficial: boolean;
} | null {
  const id = normalizeRoomIdRaw(roomId);
  const entry = dynamicRooms.get(id);
  if (!entry || entry.deletedAt) return null;
  return {
    ownerAddress: entry.ownerAddress,
    isPublic: entry.isPublic,
    isOfficial: entry.isOfficial,
  };
}

/** True if room exists in registry including soft-deleted entries. */
export function hasDynamicRoomEntry(roomId: string): boolean {
  return dynamicRooms.has(normalizeRoomIdRaw(roomId));
}

/** Compact builder allowlist for an active dynamic room (empty if none / not dynamic). */
export function getDynamicRoomBuilderAddresses(roomId: string): string[] {
  const id = normalizeRoomIdRaw(roomId);
  const entry = dynamicRooms.get(id);
  if (!entry || entry.deletedAt) return [];
  return [...entry.builderAddresses];
}

/** True if `address` is on the room's builder allowlist (extra build/edit grant). */
export function isDynamicRoomBuilder(roomId: string, address: string): boolean {
  const id = normalizeRoomIdRaw(roomId);
  const entry = dynamicRooms.get(id);
  if (!entry || entry.deletedAt) return false;
  return entry.builderAddresses.includes(compactAddress(address));
}

/** A room that is not public, deleted or not. Its id is its join code. */
export function isPrivateDynamicRoom(roomId: string): boolean {
  return dynamicRooms.get(normalizeRoomIdRaw(roomId))?.isPublic === false;
}

/** Owner or builder of the room, deleted or not. */
export function runsDynamicRoom(roomId: string, address: string): boolean {
  const entry = dynamicRooms.get(normalizeRoomIdRaw(roomId));
  const who = compactAddress(address);
  return Boolean(entry) && (entry!.ownerAddress === who || entry!.builderAddresses.includes(who));
}

/**
 * New player rooms: unique 6-character A–Z / 0–9 id (stored lowercase, shown uppercase).
 * Same length and charset as Play Space join codes.
 */
export function createDynamicRoom(
  bounds: RoomBounds,
  defaultRoomIds: ReadonlySet<string>,
  ownerAddress: string,
  maxOwnedRoomsPerPlayer: number,
  displayNameRaw: string,
  isPublic: boolean
): { ok: true; id: string } | { ok: false; reason: string; full?: boolean } {
  const displayName = validateDisplayName(displayNameRaw);
  if (!displayName) {
    return { ok: false, reason: "Room name must be 1–48 characters." };
  }
  if (!isValidBounds(bounds)) {
    return { ok: false, reason: "Invalid room bounds." };
  }
  const owner = compactAddress(ownerAddress);
  if (!owner) {
    return { ok: false, reason: "Missing owner for room creation." };
  }
  const owned = countRoomsOwnedBy(owner);
  if (owned >= maxOwnedRoomsPerPlayer) {
    return {
      ok: false,
      full: true,
      reason: `You can own at most ${maxOwnedRoomsPerPlayer} ${maxOwnedRoomsPerPlayer === 1 ? "room" : "rooms"}. Delete one to create another.`,
    };
  }
  const id = generateUniqueRoomId(defaultRoomIds);
  if (!id) {
    return { ok: false, reason: "Could not allocate a room code; try again." };
  }
  dynamicRooms.set(id, {
    bounds: {
      minX: Math.floor(bounds.minX),
      maxX: Math.floor(bounds.maxX),
      minZ: Math.floor(bounds.minZ),
      maxZ: Math.floor(bounds.maxZ),
    },
    ownerAddress: owner,
    displayName,
    isPublic,
    deletedAt: null,
    isOfficial: false,
    backgroundHueDeg: null,
    backgroundNeutral: null,
    joinSpawnX: null,
    joinSpawnZ: null,
    builderAddresses: [],
    deployablesAllowed: true,
    land: null,
  });
  persistRoomsFile();
  return { ok: true, id };
}

/**
 * Admin-only: new room with no player owner, listed as official, not counted toward anyone’s cap.
 */
export function createOfficialDynamicRoom(
  bounds: RoomBounds,
  defaultRoomIds: ReadonlySet<string>,
  displayNameRaw: string,
  isPublic: boolean
): { ok: true; id: string } | { ok: false; reason: string } {
  const displayName = validateDisplayName(displayNameRaw);
  if (!displayName) {
    return { ok: false, reason: "Room name must be 1–48 characters." };
  }
  if (!isValidBounds(bounds)) {
    return { ok: false, reason: "Invalid room bounds." };
  }
  const id = generateUniqueRoomId(defaultRoomIds);
  if (!id) {
    return { ok: false, reason: "Could not allocate a room code; try again." };
  }
  dynamicRooms.set(id, {
    bounds: {
      minX: Math.floor(bounds.minX),
      maxX: Math.floor(bounds.maxX),
      minZ: Math.floor(bounds.minZ),
      maxZ: Math.floor(bounds.maxZ),
    },
    ownerAddress: null,
    displayName,
    isPublic,
    deletedAt: null,
    isOfficial: true,
    backgroundHueDeg: null,
    backgroundNeutral: null,
    joinSpawnX: null,
    joinSpawnZ: null,
    builderAddresses: [],
    deployablesAllowed: true,
    land: null,
  });
  persistRoomsFile();
  return { ok: true, id };
}

/** Configured join spawn tile (integers), or null when using geometric room center. */
export function getDynamicRoomJoinSpawn(
  roomId: string
): { x: number; z: number } | null {
  const id = normalizeRoomIdRaw(roomId);
  const entry = dynamicRooms.get(id);
  if (!entry || entry.deletedAt) return null;
  if (
    entry.joinSpawnX == null ||
    entry.joinSpawnZ == null ||
    !Number.isFinite(entry.joinSpawnX) ||
    !Number.isFinite(entry.joinSpawnZ)
  ) {
    return null;
  }
  return { x: entry.joinSpawnX, z: entry.joinSpawnZ };
}

/** Who may set `joinSpawn` via `updateRoom` (official rooms: admins only). */
export function allowActorRoomJoinSpawnEdit(
  roomId: string,
  actorCompact: string,
  isAdminUser: boolean
): boolean {
  const id = normalizeRoomIdRaw(roomId);
  const entry = dynamicRooms.get(id);
  if (!entry || entry.deletedAt) return false;
  if (isAdminUser) return true;
  if (entry.isOfficial) return false;
  if (!entry.ownerAddress) return false;
  return compactAddress(entry.ownerAddress) === actorCompact;
}

export function getDynamicRoomBackgroundHueDeg(roomId: string): number | null {
  const id = normalizeRoomIdRaw(roomId);
  const entry = dynamicRooms.get(id);
  if (!entry || entry.deletedAt) return null;
  return entry.backgroundHueDeg;
}

export function getDynamicRoomBackgroundState(roomId: string): {
  hueDeg: number | null;
  neutral: RoomBackgroundNeutral | null;
} {
  const id = normalizeRoomIdRaw(roomId);
  const entry = dynamicRooms.get(id);
  if (!entry || entry.deletedAt) {
    return { hueDeg: null, neutral: null };
  }
  return {
    hueDeg: entry.backgroundHueDeg,
    neutral: entry.backgroundNeutral,
  };
}

/** Who may PATCH `backgroundHueDeg` (official rooms: admins only; else owner or admin). */
export function allowActorRoomBackgroundHueEdit(
  roomId: string,
  actorCompact: string,
  isAdminUser: boolean
): boolean {
  const id = normalizeRoomIdRaw(roomId);
  const entry = dynamicRooms.get(id);
  if (!entry || entry.deletedAt) return false;
  if (isAdminUser) return true;
  if (entry.isOfficial) return false;
  if (!entry.ownerAddress) return false;
  return compactAddress(entry.ownerAddress) === actorCompact;
}

export function getDynamicRoomDeployablesAllowed(roomId: string): boolean {
  const entry = dynamicRooms.get(normalizeRoomIdRaw(roomId));
  if (!entry) return true;
  return entry.deployablesAllowed !== false;
}

/** Null for a room without land, deleted rooms included. */
export function getDynamicRoomLand(roomId: string): RoomLand | null {
  const entry = dynamicRooms.get(normalizeRoomIdRaw(roomId));
  return entry && !entry.deletedAt ? entry.land : null;
}

/** False when it is not an official room in use. */
export function setDynamicRoomLand(roomId: string, land: RoomLand | null): boolean {
  const entry = dynamicRooms.get(normalizeRoomIdRaw(roomId));
  if (!entry || entry.deletedAt || !entry.isOfficial) return false;
  entry.land = land;
  persistRoomsFile();
  return true;
}

export function listDynamicLandRoomIds(): string[] {
  return [...dynamicRooms.keys()].filter((id) => getDynamicRoomLand(id) !== null);
}

export function updateDynamicRoomMetadata(
  roomId: string,
  patch: {
    displayName?: string;
    isPublic?: boolean;
    backgroundHueDeg?: number | null;
    backgroundNeutral?: RoomBackgroundNeutral | null;
    /** Non-null = set tile; null = clear to default (room center). */
    joinSpawn?: { x: number; z: number } | null;
    /** Replace the room's builder allowlist (admin-only). */
    builderAddresses?: string[];
    /** Transfer ownership to another wallet (compact NQ; admin-only). */
    ownerAddress?: string;
    deployablesAllowed?: boolean;
  },
  actorCompact: string,
  isAdminUser: boolean
): { ok: true } | { ok: false; reason: string } {
  if (
    patch.displayName === undefined &&
    patch.isPublic === undefined &&
    patch.backgroundHueDeg === undefined &&
    patch.backgroundNeutral === undefined &&
    patch.joinSpawn === undefined &&
    patch.builderAddresses === undefined &&
    patch.ownerAddress === undefined &&
    patch.deployablesAllowed === undefined
  ) {
    return { ok: false, reason: "Nothing to update." };
  }
  const id = normalizeRoomIdRaw(roomId);
  const entry = dynamicRooms.get(id);
  if (!entry) {
    return { ok: false, reason: "Room not found." };
  }
  if (entry.deletedAt) {
    return { ok: false, reason: "Room is deleted." };
  }
  if (
    patch.joinSpawn !== undefined &&
    !allowActorRoomJoinSpawnEdit(id, actorCompact, isAdminUser)
  ) {
    return { ok: false, reason: "Not authorized to set this room’s entry spawn." };
  }
  if (patch.builderAddresses !== undefined && !isAdminUser) {
    return {
      ok: false,
      reason: "Only admins can manage this room's builder allowlist.",
    };
  }
  if (patch.ownerAddress !== undefined) {
    if (!isAdminUser) {
      return { ok: false, reason: "Only admins can transfer room ownership." };
    }
    if (entry.isOfficial) {
      return {
        ok: false,
        reason: "Official rooms have no owner; ownership transfer is not supported.",
      };
    }
  }
  if (
    (patch.backgroundHueDeg !== undefined ||
      patch.backgroundNeutral !== undefined) &&
    entry.isOfficial &&
    !isAdminUser
  ) {
    return {
      ok: false,
      reason: "Only admins can change the background of official rooms.",
    };
  }
  if (!entry.ownerAddress) {
    const adminOfficialEdit = isAdminUser && entry.isOfficial;
    const adminOwnerAssign = isAdminUser && patch.ownerAddress !== undefined;
    if (!adminOfficialEdit && !adminOwnerAssign) {
      return { ok: false, reason: "Cannot edit this room." };
    }
  } else {
    const ownerC = compactAddress(entry.ownerAddress);
    if (!isAdminUser && ownerC !== actorCompact) {
      return { ok: false, reason: "Not authorized to edit this room." };
    }
  }
  if (patch.displayName !== undefined) {
    const v = validateDisplayName(patch.displayName);
    if (!v) {
      return { ok: false, reason: "Room name must be 1–48 characters." };
    }
    entry.displayName = v;
  }
  if (patch.isPublic !== undefined) {
    entry.isPublic = patch.isPublic;
  }
  if (patch.backgroundHueDeg !== undefined) {
    entry.backgroundHueDeg = patch.backgroundHueDeg;
    if (patch.backgroundHueDeg !== null) {
      entry.backgroundNeutral = null;
    } else {
      entry.backgroundNeutral = null;
    }
  }
  if (patch.backgroundNeutral !== undefined) {
    entry.backgroundNeutral = patch.backgroundNeutral;
    if (patch.backgroundNeutral != null) {
      entry.backgroundHueDeg = null;
    }
  }
  if (patch.joinSpawn !== undefined) {
    if (patch.joinSpawn === null) {
      entry.joinSpawnX = null;
      entry.joinSpawnZ = null;
    } else {
      entry.joinSpawnX = Math.floor(patch.joinSpawn.x);
      entry.joinSpawnZ = Math.floor(patch.joinSpawn.z);
    }
  }
  if (patch.builderAddresses !== undefined) {
    entry.builderAddresses = sanitizeBuilderAddresses(patch.builderAddresses);
  }
  if (patch.ownerAddress !== undefined) {
    const owner = compactAddress(patch.ownerAddress);
    if (owner !== entry.ownerAddress) forgetLikesSeen(id);
    entry.ownerAddress = owner;
  }
  if (patch.deployablesAllowed !== undefined) {
    entry.deployablesAllowed = patch.deployablesAllowed !== false;
  }
  dynamicRooms.set(id, entry);
  persistRoomsFile();
  return { ok: true };
}

export function softDeleteDynamicRoom(
  roomId: string,
  actorCompact: string,
  isAdminUser: boolean
): { ok: true } | { ok: false; reason: string } {
  const id = normalizeRoomIdRaw(roomId);
  const entry = dynamicRooms.get(id);
  if (!entry) {
    return { ok: false, reason: "Room not found." };
  }
  if (entry.deletedAt) {
    return { ok: false, reason: "Room already deleted." };
  }
  if (!entry.ownerAddress) {
    if (!isAdminUser) {
      return { ok: false, reason: "Cannot delete this room." };
    }
  } else {
    const ownerC = compactAddress(entry.ownerAddress);
    if (!isAdminUser && ownerC !== actorCompact) {
      return { ok: false, reason: "Not authorized to delete this room." };
    }
  }
  entry.deletedAt = Date.now();
  dynamicRooms.set(id, entry);
  persistRoomsFile();
  forgetLikesSeen(id);
  return { ok: true };
}

export function restoreDynamicRoom(
  roomId: string,
  actorIsAdmin: boolean
): { ok: true } | { ok: false; reason: string } {
  if (!actorIsAdmin) {
    return { ok: false, reason: "Only admins can restore rooms." };
  }
  const id = normalizeRoomIdRaw(roomId);
  const entry = dynamicRooms.get(id);
  if (!entry) {
    return { ok: false, reason: "Room not found." };
  }
  if (!entry.deletedAt) {
    return { ok: false, reason: "Room is not deleted." };
  }
  entry.deletedAt = null;
  dynamicRooms.set(id, entry);
  persistRoomsFile();
  return { ok: true };
}

/** Migration helper: force a dynamic room private without an actor check. */
export function forceDynamicRoomPrivate(roomId: string): boolean {
  const id = normalizeRoomIdRaw(roomId);
  const entry = dynamicRooms.get(id);
  if (!entry || entry.deletedAt || !entry.isPublic) return false;
  entry.isPublic = false;
  dynamicRooms.set(id, entry);
  persistRoomsFile();
  return true;
}
