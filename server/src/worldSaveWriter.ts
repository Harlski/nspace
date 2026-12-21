import fs from "node:fs";
import path from "node:path";
import { parentPort, workerData } from "node:worker_threads";
import type { TerrainProps } from "./grid.js";
import type { AttentionMarker } from "./attentionMarker/index.js";

// The worker imports no game runtime. postMessage snapshots the maps (including
// mutable block props) before the game can continue editing them.
export type RoomSnapshot = {
  id: string;
  spawns?: Map<string, { x: number; z: number; y?: number }>;
  geometry?: {
    placed?: Map<string, TerrainProps>;
    extra?: Map<string, number>;
    colors?: Map<string, number>;
    removed?: Set<string>;
    markers: AttentionMarker[];
    noWalk: string[];
  };
};

export type SaveBatch = { dir: string; rooms: RoomSnapshot[]; full: boolean };
export type WriteStats = { serializeMs: number; diskMs: number; bytes: number; files: number };
export type WriteResult = { stats?: WriteStats; error?: string };

export function roomIdFromFileName(fileName: string): string | null {
  if (!fileName.endsWith(".json")) return null;
  try {
    return decodeURIComponent(fileName.slice(0, -5));
  } catch {
    return null;
  }
}

function floor(map?: Map<string, number>) {
  const entries = [];
  for (const [key, colorRgb] of map ?? []) {
    const [x, z] = key.split(",").map(Number);
    entries.push({ x, z, colorRgb });
  }
  return entries.sort((a, b) => a.x - b.x || a.z - b.z || a.colorRgb - b.colorRgb);
}

function geometryPayload(roomId: string, g: NonNullable<RoomSnapshot["geometry"]>) {
  const obstacles = [];
  for (const [tile, props] of g.placed ?? []) {
    if (!(props as { devSeed?: boolean }).devSeed) obstacles.push({ tile, props });
  }
  if (!obstacles.length && !g.extra?.size && !g.colors?.size && !g.removed?.size &&
      !g.markers.length && !g.noWalk.length) return null;
  return {
    version: 1, roomId, obstacles, extraFloor: floor(g.extra),
    baseFloorColors: g.colors?.size ? floor(g.colors) : undefined,
    removedBaseFloor: g.removed?.size ? [...g.removed].sort() : undefined,
    attentionMarkers: g.markers.length ? g.markers : undefined,
    noWalkFloor: g.noWalk.length ? g.noWalk : undefined,
  };
}

function spawnPayload(roomId: string, positions: NonNullable<RoomSnapshot["spawns"]>) {
  if (!positions.size) return null;
  const spawns = Object.create(null);
  for (const [addr, { x, y, z }] of positions) {
    spawns[addr] = Number.isFinite(y) ? { x, z, y } : { x, z };
  }
  return { version: 1, roomId, spawns };
}

export function writeBatch(batch: SaveBatch): WriteStats {
  const stats = { serializeMs: 0, diskMs: 0, bytes: 0, files: 0 };
  const start = performance.now();
  const geometry = path.join(batch.dir, "rooms");
  const positions = path.join(batch.dir, "spawns");
  const keep = new Set<string>();
  fs.mkdirSync(geometry, { recursive: true });
  fs.mkdirSync(positions, { recursive: true });

  stats.diskMs = performance.now() - start;

  function save(dir: string, id: string, payload: () => unknown) {
    const target = path.join(dir, encodeURIComponent(id) + ".json");
    const before = performance.now();
    const value = payload();
    const text = value ? JSON.stringify(value) : null;
    if (text !== null) stats.bytes += Buffer.byteLength(text);
    const diskStart = performance.now();
    stats.serializeMs += diskStart - before;
    if (text === null) {
      if (fs.existsSync(target)) fs.unlinkSync(target);
      stats.diskMs += performance.now() - diskStart;
      return;
    }
    keep.add(target);
    const tmp = target + ".tmp";
    fs.writeFileSync(tmp, text, "utf8");
    fs.renameSync(tmp, target);
    stats.files++;
    stats.diskMs += performance.now() - diskStart;
  }

  for (const { id, geometry: g, spawns } of batch.rooms) {
    if (g) save(geometry, id, () => geometryPayload(id, g));
    if (spawns) save(positions, id, () => spawnPayload(id, spawns));
  }
  // Only an authoritative full snapshot can remove orphaned room files.
  if (batch.full) {
    const pruneStart = performance.now();
    for (const dir of [geometry, positions]) {
      for (const name of fs.readdirSync(dir)) {
        if (!roomIdFromFileName(name)) continue;
        const file = path.join(dir, name);
        if (!keep.has(file)) fs.unlinkSync(file);
      }
    }
    stats.diskMs += performance.now() - pruneStart;
  }
  return stats;
}

if (parentPort && workerData?.worldSaveWriter === true) {
  const port = parentPort;
  port.on("message", ({ batch, state }: { batch: SaveBatch; state: Int32Array }) => {
    // Shutdown can cancel a queued job before it starts, or wait for an active writer.
    if (Atomics.compareExchange(state, 0, 0, 1) !== 0) return;
    let result: WriteResult;
    try {
      result = { stats: writeBatch(batch) };
    } catch (error) {
      result = { error: String(error) };
    } finally {
      Atomics.store(state, 0, 2);
      Atomics.notify(state, 0);
    }
    port.postMessage(result);
  });
}
