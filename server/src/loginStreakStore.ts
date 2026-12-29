import fs from "node:fs";
import path from "node:path";
import { bufferedRows } from "./jsonFileCache.js";
import { checkStoreFile } from "./storeGuard.js";
import { DATA_FOLDER } from "./dataFolder.js";

function storeFilePath(): string {
  return process.env.LOGIN_STREAK_STORE_FILE
    ? path.resolve(process.env.LOGIN_STREAK_STORE_FILE)
    : path.join(DATA_FOLDER, "login-streaks.json");
}

type Row = {
  lastLoginDayUtc: string;
  streakDays: number;
  /** The longest run so far. Missing in rows from before it was counted. */
  bestStreakDays?: number;
  /** All days with a visit, in a row or not. Missing in rows from before it was counted. */
  daysHere?: number;
  updatedAt: number;
};

type StoreFile = { streaks: Record<string, Row> };

/** Avoid rewriting the whole ledger on every same-UTC-day room enter. */
const creditedToday = new Map<string, { day: string; streakDays: number }>();

export function _resetLoginStreakMemoryForTests(): void {
  creditedToday.clear();
}

function normalizeStreakWallet(raw: string): string {
  return String(raw || "")
    .replace(/\s+/g, "")
    .trim()
    .toUpperCase();
}

function isGuestWallet(addr: string): boolean {
  return addr.startsWith("GUEST:");
}

function ensureDir(): void {
  const dir = path.dirname(storeFilePath());
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function readStore(): StoreFile {
  const storeFile = storeFilePath();
  if (!fs.existsSync(storeFile)) return { streaks: {} };
  try {
    const raw = fs.readFileSync(storeFile, "utf8");
    const streaks = (JSON.parse(raw) as Partial<StoreFile> | null)?.streaks;
    if (streaks && typeof streaks === "object") return { streaks };
  } catch {
    /* fall through */
  }
  checkStoreFile(storeFile);
  return { streaks: {} };
}

function writeStore(data: StoreFile): void {
  ensureDir();
  const storeFile = storeFilePath();
  const tmp = `${storeFile}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 0), "utf8");
  fs.renameSync(tmp, storeFile);
}

const store = bufferedRows<Row>(
  storeFilePath,
  () => readStore().streaks,
  (streaks) => writeStore({ streaks })
);

export function flushLoginStreaksSync(): void {
  store.flush();
}

/** `YYYY-MM-DD` in UTC for the given instant. */
export function utcCalendarDay(d = new Date()): string {
  return d.toISOString().slice(0, 10);
}

/** Previous UTC calendar day string for `day` (`YYYY-MM-DD`). */
export function prevUtcCalendarDay(day: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day.trim());
  if (!m) return day;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const t = Date.UTC(y, mo - 1, d - 1);
  return new Date(t).toISOString().slice(0, 10);
}

/**
 * Credit a UTC calendar day of wallet presence.
 * Call after `/api/auth/verify` and on wallet WebSocket room enter (cached JWT reconnects).
 * Multiple credits the same UTC day do not increment. Guests are ignored.
 */
export function recordLoginStreakForWallet(
  normalizedAddress: string,
  at: Date = new Date()
): {
  streakDays: number;
} {
  const addr = normalizeStreakWallet(normalizedAddress);
  if (!addr || addr.length < 4 || isGuestWallet(addr)) return { streakDays: 0 };

  const today = utcCalendarDay(at);
  const mem = creditedToday.get(addr);
  if (mem && mem.day === today) return { streakDays: mem.streakDays };

  const cur = store.all()[addr];
  if (cur && cur.lastLoginDayUtc === today) {
    const days =
      typeof cur.streakDays === "number" && cur.streakDays >= 1
        ? cur.streakDays
        : 1;
    creditedToday.set(addr, { day: today, streakDays: days });
    return { streakDays: days };
  }

  let streakDays = 1;
  if (cur && typeof cur.lastLoginDayUtc === "string") {
    if (cur.lastLoginDayUtc === prevUtcCalendarDay(today)) {
      const prev =
        typeof cur.streakDays === "number" && cur.streakDays >= 1
          ? cur.streakDays
          : 1;
      streakDays = prev + 1;
    } else {
      streakDays = 1;
    }
  }

  const before = visitsOf(cur);
  store.set(addr, {
    lastLoginDayUtc: today,
    streakDays,
    bestStreakDays: Math.max(before.bestStreakDays, streakDays),
    daysHere: before.daysHere + 1,
    updatedAt: at.getTime(),
  });
  creditedToday.set(addr, { day: today, streakDays });
  return { streakDays };
}

export type VisitDays = { streakDays: number; bestStreakDays: number; daysHere: number };

const wholeDays = (v: unknown): number => (typeof v === "number" && v >= 1 ? Math.floor(v) : 0);

/** A row from before both were counted still proves the days of its streak. */
function visitsOf(row: Row | undefined): VisitDays {
  const streakDays = wholeDays(row?.streakDays);
  const bestStreakDays = Math.max(wholeDays(row?.bestStreakDays), streakDays);
  return { streakDays, bestStreakDays, daysHere: Math.max(wholeDays(row?.daysHere), bestStreakDays) };
}

/** Days here only grow. The streak is over once a whole UTC day went by without a visit. */
export function getVisitDaysForWallet(normalizedAddress: string, at: Date = new Date()): VisitDays {
  const addr = normalizeStreakWallet(normalizedAddress);
  if (!addr || addr.length < 4 || isGuestWallet(addr)) return { streakDays: 0, bestStreakDays: 0, daysHere: 0 };
  const row = store.all()[addr];
  const today = utcCalendarDay(at);
  const runs = row?.lastLoginDayUtc === today || row?.lastLoginDayUtc === prevUtcCalendarDay(today);
  return { ...visitsOf(row), ...(runs ? {} : { streakDays: 0 }) };
}

export type LoginStreakRow = {
  wallet: string;
  streakDays: number;
  lastLoginDayUtc: string;
};

export function getTopLoginStreaks(limit: number): LoginStreakRow[] {
  const cap = Math.min(50, Math.max(1, Math.floor(limit)));
  const streaks = store.all();
  const rows: LoginStreakRow[] = [];
  for (const [wallet, r] of Object.entries(streaks)) {
    if (!r || typeof r.streakDays !== "number" || r.streakDays < 1) continue;
    if (typeof r.lastLoginDayUtc !== "string") continue;
    rows.push({
      wallet,
      streakDays: r.streakDays,
      lastLoginDayUtc: r.lastLoginDayUtc,
    });
  }
  rows.sort((a, b) => {
    if (b.streakDays !== a.streakDays) return b.streakDays - a.streakDays;
    return b.lastLoginDayUtc.localeCompare(a.lastLoginDayUtc);
  });
  const seen = new Set<string>();
  const deduped: LoginStreakRow[] = [];
  for (const r of rows) {
    const w = String(r.wallet || "")
      .replace(/\s+/g, "")
      .trim()
      .toUpperCase();
    if (!w || seen.has(w)) continue;
    seen.add(w);
    deduped.push({ ...r, wallet: w });
    if (deduped.length >= cap) break;
  }
  return deduped;
}

/** Current login streak length for a wallet (0 when unknown or never logged in). */
export function getLoginStreakDaysForWallet(normalizedAddress: string): number {
  const addr = normalizeStreakWallet(normalizedAddress);
  if (!addr || addr.length < 4 || isGuestWallet(addr)) return 0;
  const cur = store.all()[addr];
  if (!cur || typeof cur.streakDays !== "number" || cur.streakDays < 1) return 0;
  return cur.streakDays;
}
