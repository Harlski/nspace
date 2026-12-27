import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ANALYTICS_EVENT_KINDS } from "./eventLog.js";

/**
 * Read side of `/admin/chat`: room chat and whisper lines from the Event Log.
 *
 * Day files can be tens of MB, and chat is a tiny fraction of them, so each file
 * is scanned once into an in-memory index of only its chat, whisper and backlog
 * records. Event files are append-only: on later queries only the bytes added
 * since the last scan are read. Past days never change, so they are never
 * re-read while cached.
 */

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const DAY_MS = 86_400_000;
export const ADMIN_CHAT_DEFAULT_WINDOW_MS = 7 * DAY_MS;
export const ADMIN_CHAT_MAX_WINDOW_MS = 30 * DAY_MS;
export const ADMIN_CHAT_MAX_LIMIT = 200;
/** Lines shown before and after a message in its conversation context. */
export const ADMIN_CHAT_CONTEXT_LINES = 12;
/** Sender facet size. */
const SENDER_FACET_MAX = 60;
/** Index entries for files untouched this long and outside the max window are dropped. */
const CACHE_IDLE_EVICT_MS = 10 * 60_000;
/** Bytes read and scanned before the event loop gets a turn. */
const SCAN_SLICE_BYTES = 128 * 1024;

export type AdminChatKind = "chat" | "whisper";
export type AdminChatKindFilter = AdminChatKind | "all";

export type AdminChatMessageRow = {
  kind: AdminChatKind;
  at: number;
  roomId: string;
  fromAddress: string;
  displayName: string | null;
  text: string;
  hasOriginal: boolean;
  /** Whisper recipient (null for room chat). */
  toAddress: string | null;
  toName: string | null;
};

export type AdminChatMessageDetail = AdminChatMessageRow & {
  textOriginal: string | null;
  audienceLive: string[];
  audienceBacklog: string[];
  /** Surrounding lines (same room, or the same whisper pair), oldest first, including this one. */
  context: AdminChatMessageRow[];
};

export type AdminChatFacets = {
  rooms: Array<{ roomId: string; count: number }>;
  senders: Array<{ wallet: string; count: number; displayName: string | null }>;
};

export type AdminChatQueryResult = {
  messages: AdminChatMessageRow[];
  nextCursor: string | null;
  /** Messages matching every filter in the window. */
  total: number;
  facets: AdminChatFacets;
  window: { from: number; to: number };
};

export type AdminChatQuery = {
  logDir?: string;
  fromTs?: number;
  toTs?: number;
  roomId?: string;
  /** Room chat: sender. Whispers: sender or recipient. */
  wallet?: string;
  /** Case-insensitive text search (shown text, original text, sender name). */
  q?: string;
  kind?: AdminChatKindFilter;
  /** Only lines the profanity filter or a substitution rewrote. */
  filteredOnly?: boolean;
  cursor?: string;
  limit?: number;
};

type IndexedMessage = {
  kind: AdminChatKind;
  at: number;
  roomId: string;
  fromAddress: string;
  displayName: string | null;
  text: string;
  textOriginal: string | null;
  audienceLive: string[] | null;
  toAddress: string | null;
  toName: string | null;
  /** Lowercased text + original + names for search. */
  haystack: string;
};

type FileIndex = {
  size: number;
  /** Bytes consumed so far (always ends at a line break). */
  offset: number;
  messages: IndexedMessage[];
  /** messageKey → recipient wallets that got the line as join backlog. */
  backlog: Map<string, Set<string>>;
  lastUsed: number;
};

const fileCache = new Map<string, FileIndex>();
const inflight = new Map<string, Promise<FileIndex>>();

function resolveLogDir(logDir?: string): string {
  if (logDir) return path.resolve(logDir);
  return process.env.EVENT_LOG_DIR
    ? path.resolve(process.env.EVENT_LOG_DIR)
    : path.join(__dirname, "..", "data", "events");
}

function normalizeWallet(raw: unknown): string {
  return String(raw ?? "")
    .replace(/\s+/g, "")
    .trim()
    .toUpperCase();
}

function cleanName(raw: unknown): string | null {
  return typeof raw === "string" && raw.trim() ? raw.trim() : null;
}

function messageKey(roomId: string, fromAddress: string, at: number): string {
  return `${roomId}\0${normalizeWallet(fromAddress)}\0${at}`;
}

function parseCursor(
  cursor: string | undefined
): { at: number; fromAddress: string; roomId: string } | null {
  if (!cursor) return null;
  try {
    const decoded = Buffer.from(cursor, "base64url").toString("utf8");
    const parts = decoded.split("\0");
    if (parts.length !== 3) return null;
    const at = Number(parts[2]);
    if (!Number.isFinite(at)) return null;
    return { roomId: parts[0]!, fromAddress: parts[1]!, at };
  } catch {
    return null;
  }
}

function encodeCursor(roomId: string, fromAddress: string, at: number): string {
  return Buffer.from(`${roomId}\0${normalizeWallet(fromAddress)}\0${at}`, "utf8").toString(
    "base64url"
  );
}

function clampQueryWindow(fromTs?: number, toTs?: number): { from: number; to: number } {
  const now = Date.now();
  const to = toTs != null && Number.isFinite(toTs) ? Math.min(toTs, now) : now;
  let from =
    fromTs != null && Number.isFinite(fromTs) ? Math.min(fromTs, to) : to - ADMIN_CHAT_DEFAULT_WINDOW_MS;
  if (to - from > ADMIN_CHAT_MAX_WINDOW_MS) {
    from = to - ADMIN_CHAT_MAX_WINDOW_MS;
  }
  return { from, to };
}

function listEventFilesInRange(logDir: string, from: number, to: number): string[] {
  if (!fs.existsSync(logDir)) return [];
  const startDay = new Date(from);
  startDay.setUTCHours(0, 0, 0, 0);
  const endDay = new Date(to);
  endDay.setUTCHours(0, 0, 0, 0);
  const files: string[] = [];
  for (let t = startDay.getTime(); t <= endDay.getTime(); t += DAY_MS) {
    const d = new Date(t);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, "0");
    const day = String(d.getUTCDate()).padStart(2, "0");
    const file = path.join(logDir, `events-${y}-${m}-${day}.jsonl`);
    if (fs.existsSync(file)) files.push(file);
  }
  return files;
}

/** Newest first; ties broken by sender then room (stable cursor order). */
function compareRows(
  a: { at: number; fromAddress: string; roomId: string },
  b: { at: number; fromAddress: string; roomId: string }
): number {
  if (b.at !== a.at) return b.at - a.at;
  if (b.fromAddress !== a.fromAddress) return b.fromAddress < a.fromAddress ? -1 : 1;
  if (b.roomId !== a.roomId) return b.roomId < a.roomId ? -1 : 1;
  return 0;
}

type RawRecord = {
  ts?: number;
  kind?: string;
  address?: string;
  roomId?: string;
  payload?: Record<string, unknown>;
};

function ingestLines(idx: FileIndex, chunk: string): void {
  for (const line of chunk.split("\n")) {
    // Cheap pre-filter: chat-ish records are a small share of every day file.
    // JSON.stringify writes `"kind":"…"` without spaces.
    if (!line.includes('"kind":"chat') && !line.includes('"kind":"whisper"')) continue;
    let rec: RawRecord;
    try {
      rec = JSON.parse(line) as RawRecord;
    } catch {
      continue;
    }
    const kind = rec.kind;
    const roomId = String(rec.roomId ?? "");
    const payload = rec.payload ?? {};
    if (kind === ANALYTICS_EVENT_KINDS.chat || kind === ANALYTICS_EVENT_KINDS.whisper) {
      const text = String(payload.text ?? "").trim();
      if (!text) continue;
      const at = Number(payload.at ?? rec.ts);
      if (!Number.isFinite(at)) continue;
      const original =
        typeof payload.textOriginal === "string" && payload.textOriginal.trim()
          ? payload.textOriginal
          : null;
      const isWhisper = kind === ANALYTICS_EVENT_KINDS.whisper;
      const displayName = cleanName(isWhisper ? payload.fromName : payload.displayName);
      const toName = isWhisper ? cleanName(payload.toName) : null;
      const textOriginal = original && original !== text ? original : null;
      idx.messages.push({
        kind: isWhisper ? "whisper" : "chat",
        at,
        roomId,
        fromAddress: normalizeWallet(rec.address),
        displayName,
        text,
        textOriginal,
        audienceLive: Array.isArray(payload.audienceLive)
          ? (payload.audienceLive as unknown[]).map(normalizeWallet).filter(Boolean)
          : null,
        toAddress: isWhisper ? normalizeWallet(payload.toAddress) || null : null,
        toName,
        haystack: [text, textOriginal ?? "", displayName ?? "", toName ?? ""]
          .join("\n")
          .toLowerCase(),
      });
      continue;
    }
    if (kind === ANALYTICS_EVENT_KINDS.chatBacklogDelivered) {
      const lines = payload.lines;
      if (!Array.isArray(lines)) continue;
      const recipient = normalizeWallet(rec.address);
      for (const ref of lines as Array<{ at?: unknown; fromAddress?: unknown }>) {
        const at = Number(ref?.at);
        const fromAddress = normalizeWallet(ref?.fromAddress);
        if (!Number.isFinite(at) || !fromAddress) continue;
        const key = messageKey(roomId, fromAddress, at);
        let set = idx.backlog.get(key);
        if (!set) {
          set = new Set();
          idx.backlog.set(key, set);
        }
        set.add(recipient);
      }
    }
  }
}

/** Index `[idx.offset, end)` one slice at a time: awaiting each read lets rooms tick in between. */
async function ingestRange(idx: FileIndex, filePath: string, end: number): Promise<void> {
  const fh = await fs.promises.open(filePath, "r");
  try {
    let buf = Buffer.allocUnsafe(Math.min(SCAN_SLICE_BYTES, end - idx.offset));
    while (idx.offset < end) {
      const want = Math.min(buf.length, end - idx.offset);
      const { bytesRead } = await fh.read(buf, 0, want, idx.offset);
      if (bytesRead === 0) break;
      // Only consume complete lines; the rest is read again with the next slice,
      // and a half-written tail is picked up by the next query.
      const consumed = buf.lastIndexOf(10, bytesRead - 1) + 1;
      if (consumed > 0) {
        ingestLines(idx, buf.toString("utf8", 0, consumed));
        idx.offset += consumed;
      } else if (bytesRead < buf.length || idx.offset + bytesRead >= end) {
        break;
      } else {
        // One line longer than the slice: retry with room for more of it.
        buf = Buffer.allocUnsafe(Math.min(buf.length * 2, end - idx.offset));
      }
    }
  } finally {
    await fh.close();
  }
}

async function refreshFileIndex(filePath: string): Promise<FileIndex> {
  let stat: fs.Stats;
  try {
    stat = await fs.promises.stat(filePath);
  } catch {
    fileCache.delete(filePath);
    return { size: 0, offset: 0, messages: [], backlog: new Map(), lastUsed: Date.now() };
  }
  let idx = fileCache.get(filePath);
  if (!idx || stat.size < idx.offset) {
    // New, or truncated/replaced: (re)build from the start.
    idx = { size: 0, offset: 0, messages: [], backlog: new Map(), lastUsed: Date.now() };
    fileCache.set(filePath, idx);
  }
  idx.lastUsed = Date.now();
  if (stat.size > idx.offset) {
    await ingestRange(idx, filePath, stat.size);
    idx.size = stat.size;
  }
  return idx;
}

function getFileIndex(filePath: string): Promise<FileIndex> {
  const running = inflight.get(filePath);
  if (running) return running;
  const p = refreshFileIndex(filePath).finally(() => inflight.delete(filePath));
  inflight.set(filePath, p);
  return p;
}

function evictStale(): void {
  const now = Date.now();
  const oldestKeptDay = now - ADMIN_CHAT_MAX_WINDOW_MS - 2 * DAY_MS;
  for (const [file, idx] of fileCache) {
    const m = /events-(\d{4})-(\d{2})-(\d{2})\.jsonl$/.exec(file);
    const day = m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : 0;
    if (day < oldestKeptDay && now - idx.lastUsed > CACHE_IDLE_EVICT_MS) fileCache.delete(file);
  }
}

async function loadIndexes(logDir: string, from: number, to: number): Promise<FileIndex[]> {
  const files = listEventFilesInRange(logDir, from, to);
  const out: FileIndex[] = [];
  for (const f of files) {
    const cachedFresh = fileCache.has(f);
    out.push(await getFileIndex(f));
    // Let the event loop breathe between big cold file scans.
    if (!cachedFresh) await new Promise<void>((r) => setImmediate(r));
  }
  evictStale();
  return out;
}

function toRow(m: IndexedMessage): AdminChatMessageRow {
  return {
    kind: m.kind,
    at: m.at,
    roomId: m.roomId,
    fromAddress: m.fromAddress,
    displayName: m.displayName,
    text: m.text,
    hasOriginal: m.textOriginal != null,
    toAddress: m.toAddress,
    toName: m.toName,
  };
}

/** Scan the cached indexes for the default window so the first page view is fast. */
export async function warmAdminChatIndex(opts?: { logDir?: string; windowMs?: number }): Promise<void> {
  const logDir = resolveLogDir(opts?.logDir);
  const to = Date.now();
  await loadIndexes(logDir, to - (opts?.windowMs ?? ADMIN_CHAT_DEFAULT_WINDOW_MS), to);
}

/** Test hook: forget every cached file index. */
export function resetAdminChatIndexForTests(): void {
  fileCache.clear();
  inflight.clear();
}

export async function queryAdminChatMessages(opts: AdminChatQuery): Promise<AdminChatQueryResult> {
  const logDir = resolveLogDir(opts.logDir);
  const { from, to } = clampQueryWindow(opts.fromTs, opts.toTs);
  const limit = Math.min(ADMIN_CHAT_MAX_LIMIT, Math.max(1, Math.floor(opts.limit ?? 50)));
  const cursor = parseCursor(opts.cursor);
  const kind: AdminChatKindFilter = opts.kind === "whisper" || opts.kind === "all" ? opts.kind : "chat";
  const roomFilter = opts.roomId ? opts.roomId.trim() : "";
  const walletFilter = opts.wallet ? normalizeWallet(opts.wallet) : "";
  const needle = String(opts.q ?? "").trim().toLowerCase();
  const filteredOnly = Boolean(opts.filteredOnly);

  const indexes = await loadIndexes(logDir, from, to);

  const matched: IndexedMessage[] = [];
  const roomCounts = new Map<string, number>();
  const senderCounts = new Map<string, number>();
  const senderNames = new Map<string, { at: number; name: string }>();

  for (const idx of indexes) {
    for (const m of idx.messages) {
      if (m.at < from || m.at > to) continue;
      if (kind !== "all" && m.kind !== kind) continue;
      if (filteredOnly && m.textOriginal == null) continue;
      if (needle && !m.haystack.includes(needle)) continue;
      const roomOk = !roomFilter || m.roomId === roomFilter;
      const walletOk =
        !walletFilter || m.fromAddress === walletFilter || (m.kind === "whisper" && m.toAddress === walletFilter);
      // Facets ignore their own dimension so the picker still offers alternatives.
      if (walletOk) roomCounts.set(m.roomId, (roomCounts.get(m.roomId) ?? 0) + 1);
      if (roomOk) {
        senderCounts.set(m.fromAddress, (senderCounts.get(m.fromAddress) ?? 0) + 1);
        const prev = senderNames.get(m.fromAddress);
        if (m.displayName && (!prev || m.at > prev.at)) senderNames.set(m.fromAddress, { at: m.at, name: m.displayName });
      }
      if (roomOk && walletOk) matched.push(m);
    }
  }

  matched.sort(compareRows);

  let startIdx = 0;
  if (cursor) {
    startIdx = matched.findIndex((r) => compareRows(cursor, r) < 0);
    if (startIdx < 0) startIdx = matched.length;
  }

  const page = matched.slice(startIdx, startIdx + limit).map(toRow);
  const last = page[page.length - 1];
  const nextCursor =
    startIdx + limit < matched.length && last ? encodeCursor(last.roomId, last.fromAddress, last.at) : null;

  const rooms = [...roomCounts.entries()]
    .map(([roomId, count]) => ({ roomId, count }))
    .sort((a, b) => b.count - a.count || a.roomId.localeCompare(b.roomId));
  const senders = [...senderCounts.entries()]
    .map(([wallet, count]) => ({ wallet, count, displayName: senderNames.get(wallet)?.name ?? null }))
    .sort((a, b) => b.count - a.count || a.wallet.localeCompare(b.wallet))
    .slice(0, SENDER_FACET_MAX);

  return { messages: page, nextCursor, total: matched.length, facets: { rooms, senders }, window: { from, to } };
}

export async function getAdminChatMessageDetail(opts: {
  logDir?: string;
  roomId: string;
  fromAddress: string;
  at: number;
  kind?: AdminChatKind;
}): Promise<AdminChatMessageDetail | null> {
  const logDir = resolveLogDir(opts.logDir);
  const at = Number(opts.at);
  if (!Number.isFinite(at)) return null;
  const fromAddress = normalizeWallet(opts.fromAddress);
  const roomId = String(opts.roomId ?? "").trim();
  if (!roomId || !fromAddress) return null;

  // Neighbouring days cover context near midnight and backlog deliveries
  // (join backlog only replays the last few minutes of a room).
  const nearby = await loadIndexes(logDir, at - DAY_MS, Math.min(Date.now(), at + DAY_MS));
  let target: IndexedMessage | null = null;
  for (const idx of nearby) {
    for (const m of idx.messages) {
      if (m.at !== at || m.fromAddress !== fromAddress || m.roomId !== roomId) continue;
      if (opts.kind && m.kind !== opts.kind) continue;
      target = m;
      break;
    }
    if (target) break;
  }
  if (!target) return null;
  const found = target;

  const thread: IndexedMessage[] = [];
  for (const idx of nearby) {
    for (const m of idx.messages) {
      if (m.kind !== found.kind) continue;
      if (found.kind === "chat") {
        if (m.roomId === found.roomId) thread.push(m);
      } else if (
        (m.fromAddress === found.fromAddress && m.toAddress === found.toAddress) ||
        (m.fromAddress === found.toAddress && m.toAddress === found.fromAddress)
      ) {
        thread.push(m);
      }
    }
  }
  thread.sort((a, b) => -compareRows(a, b));
  const pos = thread.indexOf(found);
  const context = thread
    .slice(Math.max(0, pos - ADMIN_CHAT_CONTEXT_LINES), pos + ADMIN_CHAT_CONTEXT_LINES + 1)
    .map(toRow);

  const audienceBacklog = new Set<string>();
  if (found.kind === "chat") {
    const key = messageKey(roomId, fromAddress, at);
    for (const idx of nearby) {
      for (const w of idx.backlog.get(key) ?? []) audienceBacklog.add(w);
    }
  }

  return {
    ...toRow(found),
    textOriginal: found.textOriginal,
    audienceLive: [...new Set(found.audienceLive ?? [])].sort(),
    audienceBacklog: [...audienceBacklog].sort(),
    context,
  };
}
