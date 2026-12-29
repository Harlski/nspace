import fs from "node:fs";
import path from "node:path";
import { DATA_FOLDER } from "./dataFolder.js";

function compactWallet(addr: string): string {
  return addr.replace(/\s+/g, "").toUpperCase();
}

const DATA_DIR = DATA_FOLDER;
const THUMBS_FILE = path.join(DATA_DIR, "room-thumbs-up.json");

type PersistedThumbsFile = {
  version: 1;
  /** roomId -> compact wallet addresses that thumbed up */
  rooms: Record<string, string[]>;
  /** roomId -> what the owner has seen. Not with `ROOM_LIKE_NEWS_ENABLED=0`. */
  seen?: Record<string, LikesSeen>;
};

/**
 * The likes a room's owner knows about: how many there were, and when they last looked. What is on
 * top of that is new to them. A number only, so nothing here says who liked a room or when.
 */
type LikesSeen = { count: number; at?: number };

let roomThumbs = new Map<string, Set<string>>();
let likesSeen = new Map<string, LikesSeen>();
let dirty = false;

/** Tells owners about new likes. On unless `ROOM_LIKE_NEWS_ENABLED=0`; read late, after `.env`. */
function roomLikeNewsEnabled(): boolean {
  return !/^(0|false|off|no)$/i.test(process.env.ROOM_LIKE_NEWS_ENABLED?.trim() ?? "");
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function persistThumbs(): void {
  ensureDataDir();
  const rooms: Record<string, string[]> = {};
  for (const [roomId, wallets] of roomThumbs) {
    if (wallets.size === 0) continue;
    rooms[roomId] = [...wallets];
  }
  const payload: PersistedThumbsFile = {
    version: 1,
    rooms,
    ...(likesSeen.size > 0 ? { seen: Object.fromEntries(likesSeen) } : {}),
  };
  const tmp = `${THUMBS_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), "utf-8");
  fs.renameSync(tmp, THUMBS_FILE);
  dirty = false;
}

export function loadRoomThumbsUp(): void {
  ensureDataDir();
  roomThumbs = new Map();
  likesSeen = new Map();
  if (!fs.existsSync(THUMBS_FILE)) return;
  try {
    const raw = fs.readFileSync(THUMBS_FILE, "utf-8");
    const data = JSON.parse(raw) as PersistedThumbsFile;
    for (const [roomId, wallets] of Object.entries(data.rooms ?? {})) {
      const id = roomId.trim().toLowerCase();
      if (!id) continue;
      roomThumbs.set(id, new Set(wallets.map((w) => compactWallet(w)).filter(Boolean)));
    }
    console.log(`[room-thumbs] loaded ${roomThumbs.size} room(s) with votes`);
    if (!data.seen) return;
    if (!roomLikeNewsEnabled()) {
      persistThumbs(); // Switched off: nothing about it stays behind.
      return;
    }
    for (const [id, s] of Object.entries(data.seen)) {
      if (!Number.isInteger(s?.count) || s.count < 0) continue;
      likesSeen.set(id, { count: s.count, ...(Number.isFinite(s.at) ? { at: s.at } : {}) });
    }
  } catch (err) {
    console.error("[room-thumbs] failed to load:", err);
  }
}

export function flushRoomThumbsUpSync(): void {
  if (dirty) persistThumbs();
}

export function getRoomThumbsUpCount(roomId: string): number {
  const id = roomId.trim().toLowerCase();
  return roomThumbs.get(id)?.size ?? 0;
}

export function viewerHasRoomThumbedUp(roomId: string, wallet: string): boolean {
  const id = roomId.trim().toLowerCase();
  const viewer = compactWallet(wallet);
  if (!viewer) return false;
  return roomThumbs.get(id)?.has(viewer) ?? false;
}

/**
 * Toggle thumbs up for a public room. Returns null when disallowed.
 * `ownerCompact` is the room owner's wallet (compact); null for unowned rooms.
 */
export function toggleRoomThumbsUp(
  roomId: string,
  wallet: string,
  ownerCompact: string | null
): { ok: true; thumbsUpCount: number; viewerThumbedUp: boolean } | { ok: false; reason: string } {
  const id = roomId.trim().toLowerCase();
  const viewer = compactWallet(wallet);
  if (!viewer) return { ok: false, reason: "Invalid wallet." };
  if (ownerCompact && ownerCompact === viewer) {
    return { ok: false, reason: "You cannot thumbs up your own room." };
  }
  // The first change since the switch came on: the likes from before it are not news.
  if (ownerCompact && roomLikeNewsEnabled() && !likesSeen.has(id)) {
    likesSeen.set(id, { count: getRoomThumbsUpCount(id) });
  }
  let set = roomThumbs.get(id);
  if (!set) {
    set = new Set();
    roomThumbs.set(id, set);
  }
  if (set.has(viewer)) {
    set.delete(viewer);
    if (set.size === 0) roomThumbs.delete(id);
  } else {
    set.add(viewer);
  }
  dirty = true;
  persistThumbs();
  const thumbsUpCount = roomThumbs.get(id)?.size ?? 0;
  return {
    ok: true,
    thumbsUpCount,
    viewerThumbedUp: roomThumbs.get(id)?.has(viewer) ?? false,
  };
}

/**
 * For the owner's own row in the room list: the likes they know about, and how long ago they
 * looked (not known before their first look). Null while the switch is off.
 */
export function likesSeenByOwner(roomId: string): { count: number; agoMs?: number } | null {
  if (!roomLikeNewsEnabled()) return null;
  const id = roomId.trim().toLowerCase();
  const seen = likesSeen.get(id);
  if (!seen) return { count: getRoomThumbsUpCount(id) };
  return {
    count: seen.count,
    ...(seen.at === undefined ? {} : { agoMs: Math.max(0, Date.now() - seen.at) }),
  };
}

/**
 * The owner has these like counts on their screen. Counts come from the client, so one can only
 * move up to the likes there really are, and an old one takes nothing back. True when something
 * they were told about is no longer new.
 */
export function noteLikesSeen(looks: { roomId: string; count: number }[]): boolean {
  if (!roomLikeNewsEnabled()) return false;
  let changed = false;
  for (const look of looks) {
    const id = look.roomId.trim().toLowerCase();
    const now = getRoomThumbsUpCount(id);
    const before = likesSeen.get(id);
    if (!Number.isInteger(look.count) || look.count < 0 || (!before && now === 0)) continue;
    const count = Math.min(now, Math.max(before?.count ?? now, look.count));
    // A room without likes needs no entry: its first like speaks for itself.
    if (now === 0) likesSeen.delete(id);
    else likesSeen.set(id, { count, at: Date.now() });
    if (before && before.count !== count) changed = true;
    dirty = true;
  }
  // A look at nothing new only moves the time; that can wait for the next save.
  if (changed) persistThumbs();
  return changed;
}

/** The room was deleted or has another owner, who starts without news. */
export function forgetLikesSeen(roomId: string): void {
  if (likesSeen.delete(roomId.trim().toLowerCase())) persistThumbs();
}
