import fs from "node:fs";
import readline from "node:readline";

/**
 * In-memory per-wallet earnings index built from `nim-payout-sent.jsonl`.
 *
 * The sent log is streamed once at startup; every later send is folded in by
 * `recordSentForEarnings` (called from `appendSentHistoryLine`). Wallet reads are
 * then O(1) and never touch disk, so the player-facing stats page can be opened
 * by many players without re-reading the log.
 *
 * Memory per wallet stays small: lifetime totals, a per-source total, one bucket
 * per UTC day for the last {@link EARNINGS_DAY_BUCKETS} days, and the last few sends.
 */

export const EARNINGS_DAY_BUCKETS = 30;
const RECENT_SENDS_KEPT = 5;
const DAY_MS = 86_400_000;

export type EarningsSource = "mining" | "goals" | "maze" | "bonus" | "other";

export type EarningsRecentSend = {
  sentAt: number;
  amountLuna: string;
  txHash: string;
  source: EarningsSource;
};

type WalletEarnings = {
  totalLuna: bigint;
  rewardCount: number;
  firstSentAt: number;
  lastSentAt: number;
  bySource: Map<EarningsSource, bigint>;
  /** UTC day start ms → luna sent that day (pruned to the last N days on read/write). */
  days: Map<number, bigint>;
  recent: EarningsRecentSend[];
};

export type WalletEarningsSummary = {
  totalLuna: string;
  rewardCount: number;
  firstSentAt: number | null;
  lastSentAt: number | null;
  bySource: Array<{ source: EarningsSource; luna: string }>;
  /** Oldest first, exactly {@link EARNINGS_DAY_BUCKETS} entries ending today (UTC). */
  daily: Array<{ day: string; luna: string }>;
  recent: EarningsRecentSend[];
};

const byWallet = new Map<string, WalletEarnings>();
let ready = false;
let loading: Promise<void> | null = null;
let loadedFile = "";

function normalize(w: string): string {
  return String(w || "").replace(/\s+/g, "").toUpperCase();
}

function utcDayStart(ms: number): number {
  return Math.floor(ms / DAY_MS) * DAY_MS;
}

export function earningsSourceForTileKey(tileKey: string | undefined): EarningsSource {
  const k = String(tileKey ?? "").trim();
  if (/^-?\d+,-?\d+(,-?\d+)?$/.test(k)) return "mining";
  if (k.startsWith("wc-goal-")) return "goals";
  if (k.startsWith("maze")) return "maze";
  if (k === "admin-reward") return "bonus";
  return "other";
}

function pruneDays(w: WalletEarnings, now: number): void {
  const oldest = utcDayStart(now) - (EARNINGS_DAY_BUCKETS - 1) * DAY_MS;
  for (const d of w.days.keys()) {
    if (d < oldest) w.days.delete(d);
  }
}

type SentLike = {
  recipient: string;
  amountLuna: string;
  sentAt: number;
  txHash: string;
  tileKey?: string;
};

function fold(line: SentLike, now: number): void {
  if (!/^\d+$/.test(line.amountLuna) || !line.txHash || typeof line.sentAt !== "number") return;
  const key = normalize(line.recipient);
  if (!key) return;

  const luna = BigInt(line.amountLuna);
  let w = byWallet.get(key);
  if (!w) {
    w = {
      totalLuna: 0n,
      rewardCount: 0,
      firstSentAt: line.sentAt,
      lastSentAt: line.sentAt,
      bySource: new Map(),
      days: new Map(),
      recent: [],
    };
    byWallet.set(key, w);
  }
  w.totalLuna += luna;
  w.rewardCount += 1;
  if (line.sentAt < w.firstSentAt) w.firstSentAt = line.sentAt;
  if (line.sentAt > w.lastSentAt) w.lastSentAt = line.sentAt;
  const source = earningsSourceForTileKey(line.tileKey);
  w.bySource.set(source, (w.bySource.get(source) ?? 0n) + luna);

  const day = utcDayStart(line.sentAt);
  const oldest = utcDayStart(now) - (EARNINGS_DAY_BUCKETS - 1) * DAY_MS;
  if (day >= oldest) {
    w.days.set(day, (w.days.get(day) ?? 0n) + luna);
  }

  // Bulk payouts write one line per job with the same txHash: merge them into one row.
  const sameTx = w.recent.find((r) => r.txHash === line.txHash);
  if (sameTx) {
    sameTx.amountLuna = (BigInt(sameTx.amountLuna) + luna).toString();
    if (line.sentAt > sameTx.sentAt) sameTx.sentAt = line.sentAt;
  } else {
    w.recent.push({ sentAt: line.sentAt, amountLuna: luna.toString(), txHash: line.txHash, source });
    w.recent.sort((a, b) => b.sentAt - a.sentAt);
    if (w.recent.length > RECENT_SENDS_KEPT) w.recent.length = RECENT_SENDS_KEPT;
  }
}

/** Called for every new on-chain send (after it is written to the sent log). */
export function recordSentForEarnings(line: SentLike): void {
  fold(line, Date.now());
}

/**
 * Stream the sent log once. Safe to call repeatedly; later calls reuse the first load.
 * Only the bytes present when loading starts are read: anything appended later is
 * folded live by {@link recordSentForEarnings}, so no send is counted twice. The queue
 * writes exactly one sent line per job (the job is removed when finalized).
 */
export function loadEarningsIndex(sentHistoryFile: string): Promise<void> {
  if (loading && loadedFile === sentHistoryFile) return loading;
  if (loadedFile !== sentHistoryFile) _resetEarningsIndexForTests();
  loadedFile = sentHistoryFile;
  loading = (async () => {
    const started = Date.now();
    let lines = 0;
    try {
      const size = fs.existsSync(sentHistoryFile) ? fs.statSync(sentHistoryFile).size : 0;
      if (size > 0) {
        const rl = readline.createInterface({
          input: fs.createReadStream(sentHistoryFile, { encoding: "utf8", end: size - 1 }),
          crlfDelay: Infinity,
        });
        const now = Date.now();
        for await (const raw of rl) {
          if (!raw.trim()) continue;
          try {
            fold(JSON.parse(raw) as SentLike, now);
            lines += 1;
          } catch {
            /* skip malformed line */
          }
        }
      }
    } catch (e) {
      console.error("[payout-service] earnings index load failed:", e);
    } finally {
      ready = true;
      console.log(
        `[payout-service] earnings index: ${lines} sends, ${byWallet.size} wallets in ${Date.now() - started}ms`
      );
    }
  })();
  return loading;
}

export function isEarningsIndexReady(): boolean {
  return ready;
}

export function getWalletEarningsSummary(
  walletRaw: string,
  now: number = Date.now()
): WalletEarningsSummary {
  const w = byWallet.get(normalize(walletRaw));
  const today = utcDayStart(now);
  const daily: WalletEarningsSummary["daily"] = [];
  if (w) pruneDays(w, now);
  for (let i = EARNINGS_DAY_BUCKETS - 1; i >= 0; i--) {
    const d = today - i * DAY_MS;
    daily.push({
      day: new Date(d).toISOString().slice(0, 10),
      luna: (w?.days.get(d) ?? 0n).toString(),
    });
  }
  if (!w) {
    return {
      totalLuna: "0",
      rewardCount: 0,
      firstSentAt: null,
      lastSentAt: null,
      bySource: [],
      daily,
      recent: [],
    };
  }
  return {
    totalLuna: w.totalLuna.toString(),
    rewardCount: w.rewardCount,
    firstSentAt: w.firstSentAt,
    lastSentAt: w.lastSentAt,
    bySource: [...w.bySource.entries()]
      .sort((a, b) => (b[1] > a[1] ? 1 : b[1] < a[1] ? -1 : 0))
      .map(([source, luna]) => ({ source, luna: luna.toString() })),
    daily,
    recent: w.recent.map((r) => ({ ...r })),
  };
}

export function _resetEarningsIndexForTests(): void {
  byWallet.clear();
  ready = false;
  loading = null;
  loadedFile = "";
}
