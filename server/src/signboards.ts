/**
 * Signboard management - admin-placed signs with messages that appear on hover/click
 * Data persists to disk as JSON
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, "..", "data");
const SIGNBOARDS_FILE = path.join(DATA_DIR, "signboards.json");

/** Max UTF-16 code units for signboard message text (client UI matches). */
export const SIGNBOARD_MESSAGE_MAX_LEN = 256;

export type Signboard = {
  id: string; // unique ID (UUID or timestamp-based)
  roomId: string;
  x: number;
  z: number;
  message: string;
  createdBy: string; // wallet address
  createdAt: number; // timestamp
  updatedAt: number; // timestamp
};

type SignboardsData = {
  signboards: Signboard[];
};

let signboards: Signboard[] = [];
let dirty = false;

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function loadSignboards(): void {
  ensureDataDir();
  if (!fs.existsSync(SIGNBOARDS_FILE)) {
    console.log("[signboards] No existing data file, starting fresh");
    return;
  }
  try {
    const raw = fs.readFileSync(SIGNBOARDS_FILE, "utf-8");
    const data: SignboardsData = JSON.parse(raw);
    signboards = data.signboards || [];
    console.log(`[signboards] Loaded ${signboards.length} signboards`);
  } catch (err) {
    console.error("[signboards] Failed to load:", err);
  }
}

function saveSignboards(): void {
  ensureDataDir();
  try {
    const data: SignboardsData = { signboards };
    const tmp = `${SIGNBOARDS_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), "utf-8");
    fs.renameSync(tmp, SIGNBOARDS_FILE);
    dirty = false;
    console.log(`[signboards] Saved ${signboards.length} signboards`);
  } catch (err) {
    console.error("[signboards] Failed to save:", err);
  }
}

export function flushSignboardsSync(): void {
  if (dirty) saveSignboards();
}

/** Create a new signboard */
export function createSignboard(
  roomId: string,
  x: number,
  z: number,
  message: string,
  createdBy: string
): Signboard {
  const now = Date.now();
  const signboard: Signboard = {
    id: `${roomId}_${x}_${z}_${now}`,
    roomId,
    x,
    z,
    message,
    createdBy,
    createdAt: now,
    updatedAt: now,
  };
  signboards.push(signboard);
  dirty = true;
  return signboard;
}

/** Update a signboard's message */
export function updateSignboard(id: string, message: string): boolean {
  const signboard = signboards.find((s) => s.id === id);
  if (!signboard) return false;
  signboard.message = message;
  signboard.updatedAt = Date.now();
  dirty = true;
  return true;
}

/** Update a signboard's position */
export function updateSignboardPosition(id: string, x: number, z: number): boolean {
  const signboard = signboards.find((s) => s.id === id);
  if (!signboard) return false;
  signboard.x = x;
  signboard.z = z;
  signboard.updatedAt = Date.now();
  dirty = true;
  return true;
}

/** Delete a signboard */
export function deleteSignboard(id: string): boolean {
  const idx = signboards.findIndex((s) => s.id === id);
  if (idx === -1) return false;
  signboards.splice(idx, 1);
  dirty = true;
  return true;
}

/**
 * Make `signs` the only signboards of `roomId` inside `area`. For signs copied from elsewhere,
 * which keep their own id and author. True when anything changed.
 */
export function replaceSignboardsInArea(
  roomId: string,
  area: { minX: number; minZ: number; maxX: number; maxZ: number },
  signs: Array<Omit<Signboard, "roomId">>
): boolean {
  const inside = (s: Signboard): boolean =>
    s.roomId === roomId && s.x >= area.minX && s.x <= area.maxX && s.z >= area.minZ && s.z <= area.maxZ;
  const facts = (s: Omit<Signboard, "roomId">): string => JSON.stringify([s.id, s.x, s.z, s.message, s.createdBy]);
  const now = signboards.filter(inside).map(facts).sort();
  const want = signs.map(facts).sort();
  if (now.length === want.length && now.every((f, i) => f === want[i])) return false;
  signboards = signboards.filter((s) => !inside(s));
  for (const s of signs) signboards.push({ ...s, roomId });
  dirty = true;
  return true;
}

/** Get all signboards for a room */
export function getSignboardsForRoom(roomId: string): Signboard[] {
  return signboards.filter((s) => s.roomId === roomId);
}

/** Get signboard at specific position */
export function getSignboardAt(
  roomId: string,
  x: number,
  z: number
): Signboard | null {
  return (
    signboards.find((s) => s.roomId === roomId && s.x === x && s.z === z) ||
    null
  );
}

/** Get signboard by id */
export function getSignboardById(id: string): Signboard | null {
  const t = String(id ?? "").trim();
  if (!t) return null;
  return signboards.find((s) => s.id === t) ?? null;
}

/** Get all signboards */
export function getAllSignboards(): Signboard[] {
  return [...signboards];
}

// Auto-save every 10 seconds if dirty
setInterval(() => {
  if (dirty) saveSignboards();
}, 10_000);
