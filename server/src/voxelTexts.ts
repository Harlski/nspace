import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { normalizeVoxelTextSpec, type VoxelTextSpec } from "./voxelTextSpec.js";

export type { VoxelTextSpec } from "./voxelTextSpec.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
/** Bumped when old files need rewriting; the previous file is kept as `.v<n>.bak`. */
const FILE_VERSION = 2;
const SAVE_DEBOUNCE_MS = 300;

function storeFile(): string {
  return process.env.VOXEL_TEXT_STORE_FILE
    ? path.resolve(process.env.VOXEL_TEXT_STORE_FILE)
    : path.join(__dirname, "..", "data", "voxel-texts.json");
}

type PersistedVoxelTexts = {
  version?: number;
  voxelTexts?: unknown[];
};

/** room id → text id → spec. Specs are replaced, never mutated, so they can be shared freely. */
const byRoom = new Map<string, Map<string, VoxelTextSpec>>();
let saveTimer: ReturnType<typeof setTimeout> | null = null;

function normalizeRoomKey(roomId: string): string {
  return String(roomId).trim().toLowerCase();
}

function put(spec: VoxelTextSpec): void {
  let room = byRoom.get(spec.roomId);
  if (!room) byRoom.set(spec.roomId, (room = new Map()));
  room.set(spec.id, spec);
}

function persistNow(): void {
  const file = storeFile();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const voxelTexts: VoxelTextSpec[] = [];
  for (const room of byRoom.values()) voxelTexts.push(...room.values());
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify({ version: FILE_VERSION, voxelTexts }), "utf8");
  fs.renameSync(tmp, file);
}

function scheduleSave(): void {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      persistNow();
    } catch (err) {
      console.error("[voxelTexts] Failed to save:", err);
    }
  }, SAVE_DEBOUNCE_MS);
}

export function loadVoxelTexts(): void {
  byRoom.clear();
  const file = storeFile();
  if (!fs.existsSync(file)) {
    // A fresh install greets players with one sign in the Commons.
    const seed = normalizeVoxelTextSpec({
      id: "space-sign",
      text: "SPACE",
      roomId: "hub",
      x: 0,
      y: 0.55,
      z: -10.5,
      unit: 0.1875,
      emissive: 0x3b82f6,
      emissiveIntensity: 0.08,
    });
    if (seed) put(seed);
    scheduleSave();
    return;
  }
  try {
    const raw = JSON.parse(fs.readFileSync(file, "utf8")) as PersistedVoxelTexts;
    let skipped = 0;
    let count = 0;
    for (const item of raw.voxelTexts ?? []) {
      const spec = normalizeVoxelTextSpec(item);
      if (!spec) {
        skipped += 1;
        continue;
      }
      put(spec);
      count += 1;
    }
    const version = Number(raw.version ?? 1);
    if (version < FILE_VERSION) {
      const backup = `${file}.v${version}.bak`;
      if (!fs.existsSync(backup)) fs.copyFileSync(file, backup);
      scheduleSave();
      console.log(`[voxelTexts] Upgraded ${count} texts from v${version} (kept ${path.basename(backup)})`);
    }
    console.log(
      `[voxelTexts] Loaded ${count} voxel text objects${skipped ? `, skipped ${skipped} invalid` : ""}`
    );
  } catch (err) {
    // Later saves replace the file, so keep a copy of whatever was there.
    console.error("[voxelTexts] Failed to load:", err);
    try {
      fs.copyFileSync(file, `${file}.unreadable-${Date.now()}.bak`);
    } catch {
      /* nothing readable to keep */
    }
  }
}

export function flushVoxelTextsSync(): void {
  if (!saveTimer) return;
  clearTimeout(saveTimer);
  saveTimer = null;
  try {
    persistNow();
  } catch (err) {
    console.error("[voxelTexts] Failed to flush:", err);
  }
}

export function getVoxelTextsForRoom(roomId: string): VoxelTextSpec[] {
  const room = byRoom.get(normalizeRoomKey(roomId));
  return room ? [...room.values()] : [];
}

export function countVoxelTextsForRoom(roomId: string): number {
  return byRoom.get(normalizeRoomKey(roomId))?.size ?? 0;
}

export function countVoxelTextsByOwner(roomId: string, ownerAddress: string): number {
  const room = byRoom.get(normalizeRoomKey(roomId));
  if (!room) return 0;
  let n = 0;
  for (const spec of room.values()) if (spec.ownerAddress === ownerAddress) n += 1;
  return n;
}

export function getVoxelText(roomId: string, id: string): VoxelTextSpec | null {
  return byRoom.get(normalizeRoomKey(roomId))?.get(id) ?? null;
}

export function saveVoxelText(spec: VoxelTextSpec): void {
  put(spec);
  scheduleSave();
}

export function removeVoxelText(roomId: string, id: string): boolean {
  const rid = normalizeRoomKey(roomId);
  const room = byRoom.get(rid);
  if (!room?.delete(id)) return false;
  if (room.size === 0) byRoom.delete(rid);
  scheduleSave();
  return true;
}

export function clearVoxelTextsForRoom(roomId: string): void {
  if (byRoom.delete(normalizeRoomKey(roomId))) scheduleSave();
}
