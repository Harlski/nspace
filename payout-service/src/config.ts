import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __configDir = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__configDir, "../../.env") });
dotenv.config({ path: path.join(__configDir, "../.env"), override: true });

export const LUNA_PER_NIM = 100_000n;

export type AppConfig = {
  host: string;
  port: number;
  apiSecret: string;
  /** Base URL of the game server for analytics event callbacks (optional). */
  gameServerInternalUrl: string | null;
  dataDir: string;
  nimNetwork: string;
  defaultTxMessage: string;
  processIntervalMs: number;
  balanceCacheMs: number;
  maxBackoffMs: number;
  deadLetterAfterAttempts: number;
  /** Bulk-combine pending jobs per recipient when oldest job age reaches this (0 = off). */
  autoBulkAfterMs: number;
  /** How often to scan for stale pending jobs eligible for auto bulk (ms). */
  autoBulkCheckIntervalMs: number;
  /** How often to reconcile broadcast-but-unconfirmed payouts against the chain (0 = off). */
  reconcileIntervalMs: number;
  /** How long a broadcast payout may stay unconfirmed before it is escalated to
   *  manual review instead of being re-queued (guards against double-paying a tx
   *  the node has merely pruned from its lookup index). */
  unconfirmedReviewMs: number;
};

function req(name: string, v: string | undefined): string {
  const t = String(v ?? "").trim();
  if (!t) throw new Error(`Missing required environment variable: ${name}`);
  return t;
}

/**
 * A number from the environment, never below `min`. An empty line or a typo counts as not set: as 0 or
 * NaN it would stop payouts, or give them up after one attempt, without a word.
 */
export function numberSetting(name: string, fallback: number, min: number): number {
  const raw = String(process.env[name] ?? "").trim();
  const value = raw === "" ? fallback : Number(raw);
  if (Number.isFinite(value)) return Math.max(min, value);
  console.warn(`[payout-service] ${name} is not a number, using ${fallback}`);
  return fallback;
}

export function loadConfig(): AppConfig {
  const port = Number(process.env.PORT ?? "3091");
  if (!Number.isFinite(port) || port < 1) throw new Error("Invalid PORT");

  const dataDir = process.env.NIM_PAYOUT_DATA_DIR
    ? path.resolve(process.env.NIM_PAYOUT_DATA_DIR)
    : path.join(__configDir, "..", "data");

  const gameServerRaw = String(process.env.GAME_SERVER_INTERNAL_URL ?? "").trim();
  const gameServerInternalUrl = gameServerRaw
    ? gameServerRaw.replace(/\/+$/, "")
    : null;

  return {
    host: String(process.env.HOST ?? "127.0.0.1").trim() || "127.0.0.1",
    port,
    apiSecret: req(
      "PAYOUT_SERVICE_API_SECRET",
      process.env.PAYOUT_SERVICE_API_SECRET
    ),
    gameServerInternalUrl,
    dataDir,
    nimNetwork: String(process.env.NIM_NETWORK ?? "testalbatross").toLowerCase(),
    defaultTxMessage: String(
      process.env.NIM_PAYOUT_TX_MESSAGE ?? "You mined NIM on Nimiq.Space!"
    ).trim(),
    processIntervalMs: numberSetting("NIM_PAYOUT_PROCESS_INTERVAL_MS", 2000, 500),
    balanceCacheMs: numberSetting("NIM_BALANCE_CACHE_MS", 20_000, 0),
    maxBackoffMs: numberSetting("NIM_PAYOUT_MAX_BACKOFF_MS", 3_600_000, 1000),
    deadLetterAfterAttempts: numberSetting("NIM_PAYOUT_DEAD_LETTER_ATTEMPTS", 80, 1),
    autoBulkAfterMs: numberSetting("NIM_PAYOUT_AUTO_BULK_AFTER_MS", 28_800_000, 0),
    autoBulkCheckIntervalMs: numberSetting("NIM_PAYOUT_AUTO_BULK_CHECK_MS", 300_000, 60_000),
    reconcileIntervalMs: numberSetting("NIM_PAYOUT_RECONCILE_INTERVAL_MS", 60_000, 0),
    unconfirmedReviewMs: numberSetting("NIM_PAYOUT_UNCONFIRMED_REVIEW_MS", 10_800_000, 600_000),
  };
}
