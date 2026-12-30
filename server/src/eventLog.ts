import { appendLine } from "./appendLine.js";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DATA_FOLDER } from "./dataFolder.js";


function getLogDir(): string {
  return process.env.EVENT_LOG_DIR
    ? path.resolve(process.env.EVENT_LOG_DIR)
    : path.join(DATA_FOLDER, "events");
}

export type EventRecord = {
  ts: number;
  kind: string;
  sessionId: string;
  address: string;
  roomId: string;
  durationMs?: number;
  payload?: Record<string, unknown>;
};

/**
 * Canonical event kinds consumed by analytics and dashboard surfaces.
 * Keep names stable to avoid breaking downstream aggregations.
 */
export const ANALYTICS_EVENT_KINDS = {
  sessionStart: "session_start",
  sessionEnd: "session_end",
  /** Fired when a client successfully starts a NIM block claim (adjacent to target). */
  beginBlockClaim: "begin_block_claim",
  claimBlock: "claim_block",
  /** Gameplay NIM credited outside `claim_block` (goal, maze). Same `claimId` counts once. */
  gameplayNimEarned: "gameplay_nim_earned",
  nimPayoutSent: "nim_payout_sent",
  nimPayoutDeadLetter: "nim_payout_dead_letter",
  placeBlock: "place_block",
  chat: "chat",
  /** Private 1:1 whisper (logged for moderation; never broadcast). */
  whisper: "whisper",
  /** Player received room chat backlog lines on welcome. */
  chatBacklogDelivered: "chat_backlog_delivered",
} as const;

/**
 * When inferring active play time from gameplay events, wall time between events is credited only
 * up to this cap so long AFK stretches do not inflate totals.
 */
const ANALYTICS_ACTIVE_PLAY_IDLE_CAP_MS = 5 * 60 * 1000;

function kindContributesToActivePlay(kind: string): boolean {
  if (kind === ANALYTICS_EVENT_KINDS.sessionStart) return false;
  if (kind === ANALYTICS_EVENT_KINDS.sessionEnd) return false;
  if (kind === ANALYTICS_EVENT_KINDS.nimPayoutSent) return false;
  if (kind === ANALYTICS_EVENT_KINDS.nimPayoutDeadLetter) return false;
  return Boolean(kind);
}


function ensureLogDir(): void {
  fs.mkdirSync(getLogDir(), { recursive: true });
}

function todayFile(): string {
  const d = new Date();
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return path.join(getLogDir(), `events-${y}-${m}-${day}.jsonl`);
}

function appendRecord(rec: EventRecord): void {
  ensureLogDir();
  appendLine(todayFile(), JSON.stringify(rec));
}

export function beginSession(
  address: string,
  roomId: string,
  opts?: {
    nimiqPay?: boolean;
    /** Where the player appears, so a replay can start there. */
    spawn?: { x: number; z: number };
    device?: string;
    /** `?stream=1` viewer, not someone playing. */
    streamObserver?: boolean;
    /** The version of the terms a guest agreed to. With an account it is in the profile. */
    terms?: string;
  }
): {
  sessionId: string;
  startedAt: number;
} {
  const sessionId = crypto.randomBytes(12).toString("hex");
  const startedAt = Date.now();
  const payload: Record<string, unknown> = {
    ...(opts?.nimiqPay ? { nimiqPay: true } : {}),
    ...(opts?.spawn ? { x: opts.spawn.x, z: opts.spawn.z } : {}),
    ...(opts?.device ? { device: opts.device } : {}),
    ...(opts?.streamObserver ? { streamObserver: true } : {}),
    ...(opts?.terms ? { terms: opts.terms } : {}),
  };
  appendRecord({
    ts: startedAt,
    kind: "session_start",
    sessionId,
    address,
    roomId,
    ...(Object.keys(payload).length > 0 ? { payload } : {}),
  });
  return { sessionId, startedAt };
}

export function endSession(
  sessionId: string,
  address: string,
  roomId: string,
  startedAt: number
): void {
  const ts = Date.now();
  appendRecord({
    ts,
    kind: "session_end",
    sessionId,
    address,
    roomId,
    durationMs: ts - startedAt,
  });
}

export function logGameplayEvent(
  sessionId: string,
  address: string,
  roomId: string,
  kind: string,
  payload: Record<string, unknown>
): void {
  appendRecord({
    ts: Date.now(),
    kind,
    sessionId,
    address,
    roomId,
    payload,
  });
}

function listEventFiles(maxDays: number): string[] {
  if (!fs.existsSync(getLogDir())) return [];
  const files = fs
    .readdirSync(getLogDir())
    .filter((f) => f.startsWith("events-") && f.endsWith(".jsonl"));
  files.sort();
  return files.slice(-Math.max(1, maxDays)).map((f) => path.join(getLogDir(), f));
}

/** The last records of the newest event file, oldest first; reads at most `maxBytes`. */
export function readNewestEventRecords(maxBytes: number): EventRecord[] {
  const file = listEventFiles(1)[0];
  if (!file) return [];
  const fd = fs.openSync(file, "r");
  try {
    const { size } = fs.fstatSync(fd);
    const buf = Buffer.alloc(Math.min(size, maxBytes));
    const read = fs.readSync(fd, buf, 0, buf.length, size - buf.length);
    return parseEventRecords(buf.toString("utf8", 0, read));
  } finally {
    fs.closeSync(fd);
  }
}

function parseEventRecords(raw: string): EventRecord[] {
  const out: EventRecord[] = [];
  for (const line of raw.split("\n")) {
    const t = line.trim();
    if (!t) continue;
    try {
      out.push(JSON.parse(t) as EventRecord);
    } catch {
      /* skip corrupt */
    }
  }
  return out;
}

/**
 * Lines of a log file, one batch per chunk read, so the game keeps running during a long scan.
 * Split on "\n" only: chat text may hold other line separators (U+2028).
 */
async function* readEventLines(filePath: string): AsyncGenerator<string[]> {
  let rest = "";
  try {
    const chunks = fs.createReadStream(filePath, {
      encoding: "utf8",
      highWaterMark: 256 * 1024,
    });
    for await (const chunk of chunks) {
      const lines = (rest + chunk).split("\n");
      rest = lines.pop()!;
      yield lines;
    }
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
  }
  yield [rest];
}

/**
 * Leading fields of a line as `appendRecord` writes them, up to the session id (1) and address (2).
 * Lines in any other shape do not match and must be parsed.
 */
const EVENT_LINE_OWNER =
  /^\{"ts":[^,"]*,"kind":"[^"\\]*","sessionId":"([^"\\]*)","address":"([^"\\]*)"/;

/** Event log path for a UTC calendar day (`YYYY-MM-DD`). */
export function eventLogFileForUtcDay(day: string): string {
  const safe = String(day || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(safe)) {
    throw new Error("invalid_utc_day");
  }
  return path.join(getLogDir(), `events-${safe}.jsonl`);
}


function formatLunaToNim(amountLuna: string): string | null {
  if (!/^\d+$/.test(amountLuna)) return null;
  const luna = BigInt(amountLuna);
  const whole = luna / 100000n;
  const frac = (luna % 100000n).toString().padStart(5, "0");
  return `${whole.toString()}.${frac}`;
}

export type ConnectNoticeVisitStats = {
  nimEarnedLabel: string;
  activeMs: number;
  /** Present on lastVisit when known (session wall-clock). */
  startedAt?: number;
  endedAt?: number;
};

export type ConnectNoticePlayerStats = {
  lastVisit: ConnectNoticeVisitStats | null;
  today: ConnectNoticeVisitStats;
};

function nimEarnedLabelFromLuna(total: bigint): string {
  const raw = formatLunaToNim(total.toString());
  if (!raw) return "0 NIM";
  const trimmed = raw.replace(/0+$/, "").replace(/\.$/, "") || "0";
  return `${trimmed} NIM`;
}

function utcDayStartMs(nowMs: number): number {
  const d = new Date(nowMs);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

/** Event-log wallets match profile keys: spaces removed, then uppercase. */
function compactEventAddress(address: string): string {
  return String(address || "").replace(/\s+/g, "").trim().toUpperCase();
}

/** Previous ended session + today (UTC) NIM/active totals for Connect Notice copy. */
export async function getConnectNoticeStatsForAddress(
  address: string,
  nowMs: number = Date.now()
): Promise<ConnectNoticePlayerStats> {
  const addr = compactEventAddress(address);
  const emptyToday: ConnectNoticeVisitStats = {
    nimEarnedLabel: "0 NIM",
    activeMs: 0,
  };
  if (!addr) {
    return { lastVisit: null, today: emptyToday };
  }

  const dayStart = utcDayStartMs(nowMs);
  const dayEnd = dayStart + 86_400_000;

  type SessionAcc = {
    startedAt: number;
    endedAt: number | null;
    lastActivityTs: number;
    activeMs: number;
    nimLuna: bigint;
  };
  const sessions = new Map<string, SessionAcc>();
  let todayNimLuna = 0n;
  let todayActiveMs = 0;

  for (const fp of listEventFiles(3)) {
    for await (const lines of readEventLines(fp)) {
      for (const line of lines) {
        // Most lines belong to others, so read the owner first and parse only what can count.
        const owner = EVENT_LINE_OWNER.exec(line);
        if (
          owner &&
          !sessions.has(owner[1]!) &&
          compactEventAddress(owner[2]!) !== addr
        ) {
          continue;
        }
        let rec: EventRecord;
        try {
          rec = JSON.parse(line.trim()) as EventRecord;
        } catch {
          continue; // blank or corrupt
        }

        if (rec.sessionId && sessions.has(rec.sessionId)) {
          const live = sessions.get(rec.sessionId)!;
          if (live.endedAt == null && kindContributesToActivePlay(rec.kind)) {
            const gap = rec.ts - live.lastActivityTs;
            if (gap >= 0) {
              live.activeMs += Math.min(gap, ANALYTICS_ACTIVE_PLAY_IDLE_CAP_MS);
            }
            live.lastActivityTs = rec.ts;
          }
        }

        if (compactEventAddress(rec.address) !== addr) continue;

        if (rec.kind === ANALYTICS_EVENT_KINDS.sessionStart) {
          sessions.set(rec.sessionId, {
            startedAt: rec.ts,
            endedAt: null,
            lastActivityTs: rec.ts,
            activeMs: 0,
            nimLuna: 0n,
          });
          continue;
        }

        if (rec.kind === ANALYTICS_EVENT_KINDS.sessionEnd) {
          const cur = sessions.get(rec.sessionId);
          if (cur) {
            const gap = rec.ts - cur.lastActivityTs;
            if (gap >= 0) {
              cur.activeMs += Math.min(gap, ANALYTICS_ACTIVE_PLAY_IDLE_CAP_MS);
            }
            cur.endedAt = rec.ts;
            cur.lastActivityTs = rec.ts;
          }
          continue;
        }

        if (rec.kind === ANALYTICS_EVENT_KINDS.nimPayoutSent) {
          const p = rec.payload ?? {};
          const amountLuna =
            typeof p.amountLuna === "string" && /^\d+$/.test(p.amountLuna)
              ? BigInt(p.amountLuna)
              : 0n;
          const sentAt =
            typeof p.sentAt === "number" && Number.isFinite(p.sentAt) ? p.sentAt : rec.ts;
          if (sentAt >= dayStart && sentAt < dayEnd) {
            todayNimLuna += amountLuna;
          }
          const cur = sessions.get(rec.sessionId);
          if (cur) cur.nimLuna += amountLuna;
        }
      }
    }
  }

  let lastEnded: SessionAcc | null = null;
  let lastEndedAt = -1;
  for (const s of sessions.values()) {
    if (s.startedAt >= dayStart && s.startedAt < dayEnd && s.endedAt != null) {
      const wall = Math.max(0, s.endedAt - s.startedAt);
      todayActiveMs += Math.min(s.activeMs, wall);
    }
    if (s.endedAt != null && s.endedAt > lastEndedAt) {
      lastEndedAt = s.endedAt;
      lastEnded = s;
    }
  }

  const today: ConnectNoticeVisitStats = {
    nimEarnedLabel: nimEarnedLabelFromLuna(todayNimLuna),
    activeMs: todayActiveMs,
  };

  let lastVisit: ConnectNoticeVisitStats | null = null;
  if (lastEnded?.endedAt != null) {
    const wall = Math.max(0, lastEnded.endedAt - lastEnded.startedAt);
    lastVisit = {
      nimEarnedLabel: nimEarnedLabelFromLuna(lastEnded.nimLuna),
      activeMs: Math.min(lastEnded.activeMs, wall),
      startedAt: lastEnded.startedAt,
      endedAt: lastEnded.endedAt,
    };
  }

  return { lastVisit, today };
}

/** No-op for sync-per-line writer; hook for future buffering. */
export function flushEventLogSync(): void {
  /* sync append - nothing to flush */
}
