/**
 * Locally cached payout-wallet balance pulled from the Payout Service.
 * Claim fund-gating reads this cache synchronously - no network on the hot path.
 * When `NIM_PAYOUT_DEV_FAKE_BALANCE` is on, a failed pull seeds a local fake balance
 * so local play (HUD + claims) still works without chain consensus.
 * The last pulled balance is also kept on disk, so a server that starts during a Payout Service
 * outage goes on with the balance it knew, like a server that keeps running.
 */
import fs from "node:fs";
import path from "node:path";
import { outboxDir } from "./payoutOutbox.js";
import {
  fetchBalanceFromService,
  isPayoutServiceClientConfigured,
} from "./payoutServiceClient.js";

const LUNA_PER_NIM = 100_000n;

const BALANCE_CACHE_MS = Math.max(
  0,
  Number(process.env.NIM_BALANCE_CACHE_MS ?? 20_000)
);

/** Background refresh so peek is usually non-null (claim gate avoids network). */
const BALANCE_BACKGROUND_REFRESH_MS = Math.max(
  5_000,
  Number(process.env.NIM_BALANCE_BACKGROUND_REFRESH_MS ?? 45_000)
);

/** A balance pulled longer ago than this is not used after a restart. */
const SAVED_BALANCE_MAX_AGE_MS = 24 * 60 * 60_000;

/** An unchanged balance is only written again after this long, to keep its age about right. */
const SAVED_BALANCE_REWRITE_MS = 10 * 60_000;

type PulledCache = {
  luna: bigint;
  at: number;
  fromDevFake?: true;
};

let pulledBalanceCache: PulledCache | null = null;
let pullInFlight: Promise<bigint | null> | null = null;
let refreshTimer: ReturnType<typeof setInterval> | null = null;
/** What the balance file holds. */
let savedBalance: { luna: bigint; at: number } | null = null;

function savedBalanceFile(): string {
  return path.join(outboxDir(), "last-balance.json");
}

function saveBalance(luna: bigint, at: number): void {
  if (savedBalance?.luna === luna && at - savedBalance.at < SAVED_BALANCE_REWRITE_MS) return;
  try {
    const file = savedBalanceFile();
    const tmp = `${file}.${process.pid}.tmp`;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(tmp, JSON.stringify({ balanceLuna: luna.toString(), at }), "utf8");
    fs.renameSync(tmp, file);
    savedBalance = { luna, at };
  } catch (e) {
    console.error("[payout-balance] Failed to save the last balance:", e);
  }
}

/**
 * Seeds the cache from disk with the time of the original pull. As on a running server, rewards
 * waiting in the outbox are not subtracted. An empty wallet is restored as empty.
 */
function restoreSavedBalance(): void {
  if (pulledBalanceCache) return;
  try {
    const o = JSON.parse(fs.readFileSync(savedBalanceFile(), "utf8")) as {
      balanceLuna?: unknown;
      at?: unknown;
    } | null;
    if (typeof o?.balanceLuna !== "string" || !/^\d+$/.test(o.balanceLuna)) return;
    if (typeof o.at !== "number") return;
    const ageMs = Date.now() - o.at;
    if (!(ageMs >= 0 && ageMs <= SAVED_BALANCE_MAX_AGE_MS)) return;
    savedBalance = { luna: BigInt(o.balanceLuna), at: o.at };
    pulledBalanceCache = { ...savedBalance };
  } catch {
    /* missing or unreadable: the balance is unknown until the first pull */
  }
}

function envFlagOn(name: string): boolean {
  const v = String(process.env[name] ?? "")
    .trim()
    .toLowerCase();
  return v === "1" || v === "true" || v === "yes" || v === "on";
}

export function isDevFakePayoutBalanceEnabled(): boolean {
  return envFlagOn("NIM_PAYOUT_DEV_FAKE_BALANCE");
}

export function devFakePayoutBalanceLuna(): bigint {
  const raw = Number(process.env.NIM_PAYOUT_DEV_FAKE_BALANCE_NIM ?? "100");
  const nim = Number.isFinite(raw) && raw > 0 ? raw : 100;
  return BigInt(Math.round(nim * Number(LUNA_PER_NIM)));
}

export function peekPulledBalanceCacheLuna(): {
  luna: bigint;
  cachedAtMs: number;
} | null {
  if (!pulledBalanceCache) return null;
  return {
    luna: pulledBalanceCache.luna,
    cachedAtMs: pulledBalanceCache.at,
  };
}

function storePulledBalance(luna: bigint, fromDevFake?: true): bigint {
  pulledBalanceCache = {
    luna,
    at: Date.now(),
    ...(fromDevFake ? { fromDevFake: true as const } : {}),
  };
  return luna;
}

export async function pullBalanceFromService(): Promise<bigint | null> {
  if (!isPayoutServiceClientConfigured()) return null;
  if (pullInFlight) return pullInFlight;
  const p = (async () => {
    const r = await fetchBalanceFromService();
    if (!r.ok) return null;
    storePulledBalance(r.balanceLuna);
    saveBalance(r.balanceLuna, Date.now());
    return r.balanceLuna;
  })().finally(() => {
    if (pullInFlight === p) pullInFlight = null;
  });
  pullInFlight = p;
  return p;
}

export type PulledBalanceRead = {
  luna: bigint;
  fromDevFake?: true;
  /** The pull failed; this is the last known balance. */
  stale?: true;
};

/**
 * Read hot-wallet balance for HUD / claim gating.
 * Prefers live Payout Service; falls back to cache; then optional dev fake.
 */
export async function readPulledBalance(): Promise<PulledBalanceRead> {
  const now = Date.now();
  if (
    pulledBalanceCache &&
    now - pulledBalanceCache.at < BALANCE_CACHE_MS
  ) {
    return {
      luna: pulledBalanceCache.luna,
      ...(pulledBalanceCache.fromDevFake ? { fromDevFake: true as const } : {}),
    };
  }
  const pulled = await pullBalanceFromService();
  if (pulled !== null) return { luna: pulled };
  if (pulledBalanceCache) {
    return {
      luna: pulledBalanceCache.luna,
      ...(pulledBalanceCache.fromDevFake
        ? { fromDevFake: true as const }
        : { stale: true as const }),
    };
  }
  if (isDevFakePayoutBalanceEnabled()) {
    const luna = storePulledBalance(devFakePayoutBalanceLuna(), true);
    return { luna, fromDevFake: true };
  }
  throw new Error("payout_service_balance_unavailable");
}

export async function getPulledBalanceLuna(): Promise<bigint> {
  return (await readPulledBalance()).luna;
}

export function startPayoutBalancePullLoop(): void {
  if (!isPayoutServiceClientConfigured()) return;
  if (refreshTimer) return;
  restoreSavedBalance();
  const tick = (): void => {
    void pullBalanceFromService().catch(() => {
      /* next interval retries */
    });
  };
  setTimeout(tick, 3000);
  refreshTimer = setInterval(tick, BALANCE_BACKGROUND_REFRESH_MS);
}

export function resetPulledBalanceCacheForTests(): void {
  pulledBalanceCache = null;
  savedBalance = null;
  pullInFlight = null;
  if (refreshTimer) {
    clearInterval(refreshTimer);
    refreshTimer = null;
  }
}

/** Test hook: set cache without a network pull. */
export function setPulledBalanceCacheForTests(luna: bigint, atMs?: number): void {
  pulledBalanceCache = { luna, at: atMs ?? Date.now() };
}
