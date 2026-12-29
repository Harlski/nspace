import { Worker } from "node:worker_threads";
import { roomIdFromFileName, writeBatch, type RoomSnapshot, type SaveBatch, type WriteResult } from "./worldSaveWriter.js";
import { recordWorldSave, type SaveReason, reportSlowWork } from "./adminSystemMonitor.js";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  normalizeTeleporterPropsForLoad,
  type TerrainProps,
} from "./grid.js";
import { isInviteLobbyRoomId } from "./directInvite/config.js";
import { hallBounds } from "./hall/rooms.js";
import { ChunkIndexedMap } from "./chunkIndexedMap.js";
import {
  clampColorRgb,
  DEFAULT_EXTRA_FLOOR_COLOR_RGB,
} from "./blockColors.js";
import {
  getAttentionMarkerStore,
  listRoomAttentionMarkers,
  replaceRoomAttentionMarkers,
  type AttentionMarker,
} from "./attentionMarker/index.js";
import {
  getNoWalkFloorStore,
  listRoomNoWalkFloorKeys,
  replaceRoomNoWalkFloor,
} from "./noWalkFloor/index.js";
import { DATA_FOLDER } from "./dataFolder.js";

export type ExtraFloorColorMap = Map<string, number>;

type PersistedExtraFloorEntry =
  | string
  | { x: number; z: number; colorRgb?: number; tile?: string; tileKey?: string };

function normalizeTileKeyFromString(raw: string): string | null {
  const parts = raw.trim().split(",").map((p) => p.trim());
  if (parts.length !== 2) return null;
  const x = Number(parts[0]);
  const z = Number(parts[1]);
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
  return `${Math.round(x)},${Math.round(z)}`;
}

function extraFloorColorFromEntry(
  colorRgb: unknown
): number {
  if (colorRgb !== undefined && Number.isFinite(Number(colorRgb))) {
    return clampColorRgb(Number(colorRgb));
  }
  return DEFAULT_EXTRA_FLOOR_COLOR_RGB;
}

function loadExtraFloorEntries(entries: unknown): ExtraFloorColorMap {
  const map: ExtraFloorColorMap = new ChunkIndexedMap();
  if (entries == null) return map;

  if (!Array.isArray(entries)) {
    if (typeof entries === "object") {
      for (const [rawKey, value] of Object.entries(entries)) {
        const k = normalizeTileKeyFromString(rawKey);
        if (k) map.set(k, extraFloorColorFromEntry(value));
      }
    }
    return map;
  }

  for (const entry of entries) {
    if (typeof entry === "string") {
      const k = normalizeTileKeyFromString(entry);
      if (k) map.set(k, DEFAULT_EXTRA_FLOOR_COLOR_RGB);
      continue;
    }
    if (entry && typeof entry === "object") {
      const o = entry as PersistedExtraFloorEntry & {
        x?: unknown;
        z?: unknown;
        colorRgb?: unknown;
        tile?: unknown;
        tileKey?: unknown;
      };
      const tileStr =
        typeof o.tile === "string"
          ? o.tile
          : typeof o.tileKey === "string"
            ? o.tileKey
            : null;
      if (tileStr) {
        const k = normalizeTileKeyFromString(tileStr);
        if (k) map.set(k, extraFloorColorFromEntry(o.colorRgb));
        continue;
      }
      const x = Number(o.x);
      const z = Number(o.z);
      if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
      const k = `${Math.round(x)},${Math.round(z)}`;
      map.set(k, extraFloorColorFromEntry(o.colorRgb));
    }
  }
  return map;
}

/** Merge extra floor from legacy `world-state.json` when split room files omit tiles. */
function mergeLegacyExtraFloorFromFile(
  roomExtraFloor: Map<string, ExtraFloorColorMap>,
  normalizeRoomId: (id: string) => string
): void {
  if (!fs.existsSync(STATE_FILE)) return;
  try {
    const raw = JSON.parse(fs.readFileSync(STATE_FILE, "utf8")) as PersistedFile;
    if (raw.version !== 1 || !raw.rooms || typeof raw.rooms !== "object") return;
    let merged = 0;
    for (const [ridRaw, room] of Object.entries(raw.rooms)) {
      const roomId = normalizeRoomId(ridRaw);
      const legacy = loadExtraFloorEntries(room.extraFloor);
      if (legacy.size === 0) continue;
      let current = roomExtraFloor.get(roomId);
      if (!current) {
        roomExtraFloor.set(roomId, legacy);
        merged += legacy.size;
        continue;
      }
      for (const [k, color] of legacy) {
        if (!current.has(k)) {
          current.set(k, color);
          merged++;
        }
      }
    }
    if (merged > 0) {
      console.log(
        `[world] merged ${merged} extra floor tile(s) from legacy ${STATE_FILE}`
      );
    }
  } catch (e) {
    console.warn("[world] legacy extra-floor merge skipped", e);
  }
}

/** Directory for `world-state.json`. Override with `WORLD_STATE_DIR`. */
const DATA_DIR = process.env.WORLD_STATE_DIR
  ? path.resolve(process.env.WORLD_STATE_DIR)
  : DATA_FOLDER;

const STATE_FILE = path.join(DATA_DIR, "world-state.json");
const ROOMS_DIR = path.join(DATA_DIR, "rooms");
const SPAWNS_DIR = path.join(DATA_DIR, "spawns");
/** One-time marker: Pixel room base floor reset from random seed to neutral gray. */
const PIXEL_NEUTRAL_FLOOR_FLAG = path.join(DATA_DIR, ".pixel-neutral-floor-v1");
/** One-time marker: drop explicit neutral entries - implicit default on client. */
const PIXEL_IMPLICIT_FLOOR_FLAG = path.join(DATA_DIR, ".pixel-implicit-floor-v2");
/** One-time marker: checkerboard implicit floor + spawn square (drop redundant paints). */
const PIXEL_CHECKERBOARD_FLOOR_FLAG = path.join(DATA_DIR, ".pixel-checkerboard-v3");

const STATE_VERSION = 1 as const;

type PersistedRoom = {
  obstacles: Array<{ tile: string; props: TerrainProps }>;
  extraFloor: PersistedExtraFloorEntry[];
  /** Custom tint on core/base walkable floor tiles. */
  baseFloorColors?: PersistedExtraFloorEntry[];
  /** Carved-out base tiles in custom rooms (tileKey "x,z"). */
  removedBaseFloor?: string[];
  /** Last disconnect position; `y` is feet height (on block top or floor). */
  spawns: Record<string, { x: number; z: number; y?: number }>;
};

type PersistedFile = {
  version: typeof STATE_VERSION;
  rooms: Record<string, PersistedRoom>;
};

type PersistedRoomGeometry = {
  version: typeof STATE_VERSION;
  roomId: string;
  obstacles: Array<{ tile: string; props: TerrainProps }>;
  extraFloor: PersistedExtraFloorEntry[];
  baseFloorColors?: PersistedExtraFloorEntry[];
  removedBaseFloor?: string[];
  attentionMarkers?: AttentionMarker[];
  /** Soft-blocked floor tile keys `"x,z"` (ADR 0011). */
  noWalkFloor?: string[];
};

type PersistedRoomSpawns = {
  version: typeof STATE_VERSION;
  roomId: string;
  spawns: Record<string, { x: number; z: number; y?: number }>;
};

function ensureDataDir(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function loadLegacyWorldState(
  roomPlaced: Map<string, Map<string, TerrainProps>>,
  roomExtraFloor: Map<string, ExtraFloorColorMap>,
  roomBaseFloorColors: Map<string, ExtraFloorColorMap>,
  roomBaseFloorRemoved: Map<string, Set<string>>,
  lastSpawnByRoom: Map<string, Map<string, { x: number; z: number; y?: number }>>,
  normalizeRoomId: (id: string) => string
): void {
  if (!fs.existsSync(STATE_FILE)) {
    console.log(`[world] no saved state (${STATE_FILE})`);
    return;
  }
  try {
    const raw = JSON.parse(fs.readFileSync(STATE_FILE, "utf8")) as PersistedFile;
    if (raw.version !== 1 || !raw.rooms || typeof raw.rooms !== "object") {
      console.warn("[world] invalid state file, skipping load");
      return;
    }
    for (const [ridRaw, room] of Object.entries(raw.rooms)) {
      const roomId = normalizeRoomId(ridRaw);
      const placed = new ChunkIndexedMap<TerrainProps>();
      for (const o of room.obstacles ?? []) {
        if (typeof o?.tile === "string" && o.props && typeof o.props === "object") {
          const props = o.props as TerrainProps;
          placed.set(
            o.tile,
            normalizeTeleporterPropsForLoad({
              ...props,
              locked: props.locked ?? false,
            })
          );
        }
      }
      roomPlaced.set(roomId, placed);

      const ex = loadExtraFloorEntries(room.extraFloor);
      roomExtraFloor.set(roomId, ex);

      roomBaseFloorColors.set(roomId, loadExtraFloorEntries(room.baseFloorColors));

      const rb = new Set<string>(room.removedBaseFloor ?? []);
      roomBaseFloorRemoved.set(roomId, rb);

      const spawns = new Map<string, { x: number; z: number; y?: number }>();
      if (room.spawns && typeof room.spawns === "object") {
        for (const [addr, p] of Object.entries(room.spawns)) {
          if (
            p &&
            typeof p === "object" &&
            Number.isFinite(p.x) &&
            Number.isFinite(p.z)
          ) {
            const y =
              typeof p.y === "number" && Number.isFinite(p.y) ? p.y : undefined;
            spawns.set(addr, y !== undefined ? { x: p.x, z: p.z, y } : { x: p.x, z: p.z });
          }
        }
      }
      lastSpawnByRoom.set(roomId, spawns);
    }
    // The first split save must include every legacy room, even if only one was edited.
    pending.full = true;
    count(pending, "legacy");
    console.log(`[world] loaded legacy state from ${STATE_FILE}`);
  } catch (e) {
    console.error("[world] failed to load legacy state", e);
  }
}

function hasSplitState(): boolean {
  const hasRooms =
    fs.existsSync(ROOMS_DIR) &&
    fs.readdirSync(ROOMS_DIR).some((name) => name.endsWith(".json"));
  const hasSpawns =
    fs.existsSync(SPAWNS_DIR) &&
    fs.readdirSync(SPAWNS_DIR).some((name) => name.endsWith(".json"));
  return hasRooms || hasSpawns;
}

function loadSplitWorldState(
  roomPlaced: Map<string, Map<string, TerrainProps>>,
  roomExtraFloor: Map<string, ExtraFloorColorMap>,
  roomBaseFloorColors: Map<string, ExtraFloorColorMap>,
  roomBaseFloorRemoved: Map<string, Set<string>>,
  lastSpawnByRoom: Map<string, Map<string, { x: number; z: number; y?: number }>>,
  normalizeRoomId: (id: string) => string
): void {
  if (fs.existsSync(ROOMS_DIR)) {
    for (const fileName of fs.readdirSync(ROOMS_DIR)) {
      const fileRoomId = roomIdFromFileName(fileName);
      if (!fileRoomId) continue;
      const roomId = normalizeRoomId(fileRoomId);
      const filePath = path.join(ROOMS_DIR, fileName);
      try {
        const raw = JSON.parse(fs.readFileSync(filePath, "utf8")) as PersistedRoomGeometry;
        if (raw.version !== 1) continue;
        const placed = new ChunkIndexedMap<TerrainProps>();
        for (const o of raw.obstacles ?? []) {
          if (typeof o?.tile !== "string" || !o.props || typeof o.props !== "object") {
            continue;
          }
          const props = o.props as TerrainProps;
          placed.set(
            o.tile,
            normalizeTeleporterPropsForLoad({
              ...props,
              locked: props.locked ?? false,
            })
          );
        }
        roomPlaced.set(roomId, placed);
        roomExtraFloor.set(roomId, loadExtraFloorEntries(raw.extraFloor));
        roomBaseFloorColors.set(
          roomId,
          loadExtraFloorEntries(raw.baseFloorColors)
        );
        roomBaseFloorRemoved.set(
          roomId,
          new Set<string>(raw.removedBaseFloor ?? [])
        );
        replaceRoomAttentionMarkers(roomId, raw.attentionMarkers ?? []);
        replaceRoomNoWalkFloor(roomId, raw.noWalkFloor ?? []);
      } catch (e) {
        console.error(`[world] failed to load room file ${filePath}`, e);
      }
    }
  }

  if (fs.existsSync(SPAWNS_DIR)) {
    for (const fileName of fs.readdirSync(SPAWNS_DIR)) {
      const fileRoomId = roomIdFromFileName(fileName);
      if (!fileRoomId) continue;
      const roomId = normalizeRoomId(fileRoomId);
      const filePath = path.join(SPAWNS_DIR, fileName);
      try {
        const raw = JSON.parse(fs.readFileSync(filePath, "utf8")) as PersistedRoomSpawns;
        if (raw.version !== 1 || !raw.spawns || typeof raw.spawns !== "object") continue;
        const spawns = new Map<string, { x: number; z: number; y?: number }>();
        for (const [addr, p] of Object.entries(raw.spawns)) {
          if (
            p &&
            typeof p === "object" &&
            Number.isFinite(p.x) &&
            Number.isFinite(p.z)
          ) {
            const y =
              typeof p.y === "number" && Number.isFinite(p.y) ? p.y : undefined;
            spawns.set(addr, y !== undefined ? { x: p.x, z: p.z, y } : { x: p.x, z: p.z });
          }
        }
        lastSpawnByRoom.set(roomId, spawns);
      } catch (e) {
        console.error(`[world] failed to load spawn file ${filePath}`, e);
      }
    }
  }
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;
const SAVE_BATCH_MS = 400;

let refs: {
  roomPlaced: Map<string, Map<string, TerrainProps>>;
  roomExtraFloor: Map<string, ExtraFloorColorMap>;
  roomBaseFloorColors: Map<string, ExtraFloorColorMap>;
  roomBaseFloorRemoved: Map<string, Set<string>>;
  lastSpawnByRoom: Map<string, Map<string, { x: number; z: number; y?: number }>>;
  normalizeRoomId: (id: string) => string;
} | null = null;

export function registerWorldStateRefs(
  roomPlaced: Map<string, Map<string, TerrainProps>>,
  roomExtraFloor: Map<string, ExtraFloorColorMap>,
  roomBaseFloorColors: Map<string, ExtraFloorColorMap>,
  roomBaseFloorRemoved: Map<string, Set<string>>,
  lastSpawnByRoom: Map<string, Map<string, { x: number; z: number; y?: number }>>,
  normalizeRoomId: (id: string) => string
): void {
  refs = {
    roomPlaced,
    roomExtraFloor,
    roomBaseFloorColors,
    roomBaseFloorRemoved,
    lastSpawnByRoom,
    normalizeRoomId,
  };
}

/**
 * Load obstacles, extra floor tiles, and last spawn positions from disk.
 * Safe to call once at startup before clients connect.
 */
export function loadWorldState(
  roomPlaced: Map<string, Map<string, TerrainProps>>,
  roomExtraFloor: Map<string, ExtraFloorColorMap>,
  roomBaseFloorColors: Map<string, ExtraFloorColorMap>,
  roomBaseFloorRemoved: Map<string, Set<string>>,
  lastSpawnByRoom: Map<string, Map<string, { x: number; z: number; y?: number }>>,
  normalizeRoomId: (id: string) => string
): void {
  if (hasSplitState()) {
    loadSplitWorldState(
      roomPlaced,
      roomExtraFloor,
      roomBaseFloorColors,
      roomBaseFloorRemoved,
      lastSpawnByRoom,
      normalizeRoomId
    );
    mergeLegacyExtraFloorFromFile(roomExtraFloor, normalizeRoomId);
    console.log(`[world] loaded split state from ${ROOMS_DIR} + ${SPAWNS_DIR}`);
    return;
  }
  loadLegacyWorldState(
    roomPlaced,
    roomExtraFloor,
    roomBaseFloorColors,
    roomBaseFloorRemoved,
    lastSpawnByRoom,
    normalizeRoomId
  );
}

type SaveKind = "room" | "spawns";
type Change = { roomId: string; kind: SaveKind; reason?: SaveReason };

function newQueue() {
  return {
    full: false,
    dirty: new Map<string, Set<SaveKind>>(),
    reasons: {} as Partial<Record<SaveReason, number>>,
    since: 0,
  };
}
type Queue = ReturnType<typeof newQueue>;
let pending = newQueue();
let writer: Worker | undefined;
let active: { queue: Queue; state: Int32Array; started: number; snapshotMs: number; rooms: number } | undefined;
let failures = 0;

function addRoom(queue: Queue, id: string, kind: SaveKind) {
  let kinds = queue.dirty.get(id);
  if (!kinds) {
    kinds = new Set();
    queue.dirty.set(id, kinds);
  }
  kinds.add(kind);
}

function count(queue: Queue, reason: SaveReason, n = 1) {
  queue.reasons[reason] = (queue.reasons[reason] ?? 0) + n;
}

export function scheduleRoomSave(roomId: string, reason: SaveReason): void {
  schedulePersistWorldState({ roomId, kind: "room", reason });
}

/** Laid when somebody comes, gone afterwards: Play Spaces and the Experience Hall. */
const neverSaved = (id: string): boolean => isInviteLobbyRoomId(id) || hallBounds(id) !== null;

export function schedulePersistWorldState(change?: Change): void {
  if (!refs) return;
  const id = change && refs.normalizeRoomId(change.roomId);
  if (id !== undefined && neverSaved(id)) return;
  if (!pending.since) pending.since = performance.now();
  count(pending, change?.reason ?? "manual");
  if (change && id !== undefined) addRoom(pending, id, change.kind);
  else pending.full = true;
  armTimer();
}

// Fixed window from the first request. Edits while writing form the next batch.
function armTimer() {
  if (active || saveTimer || !pending.since) return;
  const delay = failures
    ? Math.min(30_000, 1000 * 2 ** (failures - 1))
    : Math.max(0, pending.since + SAVE_BATCH_MS - performance.now());
  saveTimer = setTimeout(dispatch, delay);
}

function snapshot(queue: Queue): SaveBatch {
  if (!refs) throw new Error("World state is not registered");
  const {
    roomPlaced, roomExtraFloor, roomBaseFloorColors, roomBaseFloorRemoved,
    lastSpawnByRoom, normalizeRoomId,
  } = refs;
  const ids = new Set(queue.dirty.keys());
  if (queue.full) {
    for (const store of [roomPlaced, roomExtraFloor, roomBaseFloorColors, roomBaseFloorRemoved,
      lastSpawnByRoom, getAttentionMarkerStore(), getNoWalkFloorStore()]) {
      for (const id of store.keys()) ids.add(id);
    }
  }
  const rooms: RoomSnapshot[] = [];
  for (const key of ids) {
    const id = normalizeRoomId(key);
    if (neverSaved(id)) continue;
    const kinds = queue.dirty.get(key);
    const room: RoomSnapshot = { id };
    if (queue.full || kinds?.has("spawns")) room.spawns = lastSpawnByRoom.get(key) ?? new Map();
    if (queue.full || kinds?.has("room")) {
      room.geometry = {
        placed: roomPlaced.get(key), extra: roomExtraFloor.get(key),
        colors: roomBaseFloorColors.get(key), removed: roomBaseFloorRemoved.get(key),
        markers: listRoomAttentionMarkers(id), noWalk: listRoomNoWalkFloorKeys(id),
      };
    }
    rooms.push(room);
  }
  return { dir: DATA_DIR, rooms, full: queue.full };
}

function getWriter() {
  if (writer) return writer;
  const entry = fileURLToPath(import.meta.url).endsWith(".ts") ? "./worldSaveWriter.ts" : "./worldSaveWriter.js";
  const worker = new Worker(new URL(entry, import.meta.url), { workerData: { worldSaveWriter: true } });
  worker.on("message", (result: WriteResult) => {
    if (writer !== worker) return;
    worker.unref();
    finish(result);
  });
  function lost(error: Error) {
    if (writer !== worker) return;
    writer = undefined;
    if (active) finish({ error: String(error) });
  }
  worker.on("error", lost);
  worker.on("exit", code => lost(new Error("World writer exited with status " + code)));
  writer = worker;
  return worker;
}

function dispatch() {
  saveTimer = null;
  const started = performance.now();
  const queue = pending;
  pending = newQueue();
  const state = new Int32Array(new SharedArrayBuffer(4));
  active = { queue, state, started, snapshotMs: 0, rooms: 0 };
  try {
    const batch = snapshot(queue);
    active.rooms = batch.rooms.length;
    const worker = getWriter();
    worker.ref();
    worker.postMessage({ batch, state });
    active.snapshotMs = performance.now() - started;
    reportSlowWork("world snapshot", started);
  } catch (error) {
    writer?.unref();
    finish({ error: String(error) });
  }
}

function finish(result: WriteResult) {
  if (!active) return;
  const { queue, started, rooms, snapshotMs } = active;
  active = undefined;
  recordWorldSave({
    t: Date.now(), mode: "worker", full: queue.full, rooms, reasons: queue.reasons,
    waitMs: started - queue.since, snapshotMs, elapsedMs: performance.now() - started,
    ok: !result.error, ...result.stats,
  });
  if (result.error) {
    console.error("[world] background save failed; retrying", result.error);
    failures++;
    // Retry the current state of the affected rooms, never the stale snapshot.
    pending.full ||= queue.full;
    pending.since = queue.since;
    for (const [id, kinds] of queue.dirty) for (const kind of kinds) addRoom(pending, id, kind);
    for (const key of Object.keys(queue.reasons) as SaveReason[]) count(pending, key, queue.reasons[key]);
  } else {
    failures = 0;
  }
  armTimer();
}

export function hasPixelNeutralFloorMigration(): boolean {
  return fs.existsSync(PIXEL_NEUTRAL_FLOOR_FLAG);
}

export function markPixelNeutralFloorMigration(): void {
  ensureDataDir();
  fs.writeFileSync(PIXEL_NEUTRAL_FLOOR_FLAG, new Date().toISOString(), "utf8");
}

export function hasPixelImplicitFloorMigration(): boolean {
  return fs.existsSync(PIXEL_IMPLICIT_FLOOR_FLAG);
}

export function markPixelImplicitFloorMigration(): void {
  ensureDataDir();
  fs.writeFileSync(PIXEL_IMPLICIT_FLOOR_FLAG, new Date().toISOString(), "utf8");
}

export function hasPixelCheckerboardFloorMigration(): boolean {
  return fs.existsSync(PIXEL_CHECKERBOARD_FLOOR_FLAG);
}

export function markPixelCheckerboardFloorMigration(): void {
  ensureDataDir();
  fs.writeFileSync(PIXEL_CHECKERBOARD_FLOOR_FLAG, new Date().toISOString(), "utf8");
}

export function flushPersistWorldStateSync(): void {
  if (!refs) return;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  // Never let a background rename overwrite the final snapshot. The worker
  // signals directly because the main thread cannot process messages here.
  if (active) {
    const { state } = active;
    if (Atomics.compareExchange(state, 0, 0, 2) === 1) {
      if (Atomics.wait(state, 0, 1, 30_000) === "timed-out") {
        throw new Error("Timed out waiting for world writer during shutdown");
      }
    }
    active = undefined;
  }
  void writer?.terminate();
  writer = undefined;
  const started = performance.now();
  pending.full = true;
  count(pending, "shutdown");
  const batch = snapshot(pending);
  const snapshotMs = performance.now() - started;
  const stats = writeBatch(batch);
  recordWorldSave({
    t: Date.now(), mode: "sync", full: true, rooms: batch.rooms.length, reasons: pending.reasons,
    waitMs: 0, snapshotMs, elapsedMs: performance.now() - started, ok: true, ...stats,
  });
  pending = newQueue();
  failures = 0;
}
