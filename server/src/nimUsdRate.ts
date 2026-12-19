/**
 * Live NIM → USD rate for USD-based shop pricing.
 *
 * Read paths are synchronous and never hit the network: {@link getNimUsdRate} returns the last
 * rate fetched by the background refresher (CoinGecko `simple/price`, same coin id and API-key env
 * as `nim-chart-service`). `NIM_USD_RATE_OVERRIDE=0.0005` pins the rate (tests, or a manual fallback).
 */

export type NimUsdRateSource = "coingecko" | "override" | "stored";

export type NimUsdRate = {
  /** USD for 1 NIM. */
  usd: number;
  atMs: number;
  source: NimUsdRateSource;
};

const DEFAULT_REFRESH_MS = 10 * 60_000;
const FETCH_TIMEOUT_MS = 8_000;

let cached: NimUsdRate | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let inFlight: Promise<NimUsdRate | null> | null = null;
let lastError: string | null = null;
const listeners = new Set<(rate: NimUsdRate) => void>();

function validRate(n: unknown): n is number {
  return typeof n === "number" && Number.isFinite(n) && n > 0 && n < 1_000_000;
}

function overrideRate(): NimUsdRate | null {
  const raw = String(process.env.NIM_USD_RATE_OVERRIDE ?? "").trim();
  if (!raw) return null;
  const n = Number(raw);
  return validRate(n) ? { usd: n, atMs: Date.now(), source: "override" } : null;
}

/** Last known rate (override first), or null when none has ever been loaded. */
export function getNimUsdRate(): NimUsdRate | null {
  return overrideRate() ?? cached;
}

export function nimUsdRateLastError(): string | null {
  return lastError;
}

/** Seed from a persisted rate at boot; ignored when a newer one is already cached. */
export function seedNimUsdRate(rate: { usd: number; atMs: number }): void {
  if (!validRate(rate.usd) || !Number.isFinite(rate.atMs)) return;
  if (cached && cached.atMs >= rate.atMs) return;
  cached = { usd: rate.usd, atMs: rate.atMs, source: "stored" };
}

/** Called after every successful fetch (used to persist the rate). */
export function onNimUsdRate(fn: (rate: NimUsdRate) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function coingeckoRequest(): { url: string; headers: Record<string, string> } {
  const coin = String(process.env.COINGECKO_COIN_ID ?? "").trim() || "nimiq-2";
  const pro = String(process.env.COINGECKO_API_KEY ?? "").trim();
  const demo = String(process.env.COINGECKO_DEMO_API_KEY ?? "").trim();
  const base = pro ? "https://pro-api.coingecko.com/api/v3" : "https://api.coingecko.com/api/v3";
  const headers: Record<string, string> = { accept: "application/json" };
  if (pro) headers["x-cg-pro-api-key"] = pro;
  else if (demo) headers["x-cg-demo-api-key"] = demo;
  const u = new URL(`${base}/simple/price`);
  u.searchParams.set("ids", coin);
  u.searchParams.set("vs_currencies", "usd");
  return { url: u.toString(), headers };
}

async function fetchRate(): Promise<NimUsdRate> {
  const { url, headers } = coingeckoRequest();
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    const r = await fetch(url, { headers, signal: ctrl.signal });
    if (!r.ok) throw new Error(`coingecko_${r.status}`);
    const j = (await r.json()) as Record<string, { usd?: unknown } | undefined>;
    const usd = Object.values(j)[0]?.usd;
    if (!validRate(usd)) throw new Error("coingecko_bad_shape");
    return { usd, atMs: Date.now(), source: "coingecko" };
  } finally {
    clearTimeout(t);
  }
}

/** Fetch now (deduped). Keeps the previous rate on failure and returns whatever is current. */
export function refreshNimUsdRate(): Promise<NimUsdRate | null> {
  if (inFlight) return inFlight;
  inFlight = (async () => {
    try {
      const rate = await fetchRate();
      cached = rate;
      lastError = null;
      for (const fn of listeners) {
        try {
          fn(rate);
        } catch (e) {
          console.error("[nim-usd] listener", e);
        }
      }
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e);
      console.warn(`[nim-usd] refresh failed (${lastError}); keeping last rate`);
    } finally {
      inFlight = null;
    }
    return getNimUsdRate();
  })();
  return inFlight;
}

export function startNimUsdRateRefresher(): void {
  if (timer) return;
  const ms = Number(process.env.NIM_USD_RATE_REFRESH_MS);
  const every = Number.isFinite(ms) && ms >= 60_000 ? ms : DEFAULT_REFRESH_MS;
  void refreshNimUsdRate();
  timer = setInterval(() => void refreshNimUsdRate(), every);
  timer.unref?.();
}

export function _resetNimUsdRateForTests(rate: NimUsdRate | null = null): void {
  cached = rate;
  lastError = null;
  inFlight = null;
  if (timer) clearInterval(timer);
  timer = null;
  listeners.clear();
}
