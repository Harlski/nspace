/**
 * Gold rooms: a player pays for a Space to turn gold for a while, and everyone else mines it.
 * Self-contained - grep "goldRoom". The rules live here; `rooms.ts` is the adapter.
 */
function envInt(name: string, fallback: number): number {
  const n = Math.floor(Number(process.env[name]?.trim() || NaN));
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function envNumber(name: string, fallback: number): number {
  const n = Number(process.env[name]?.trim() || NaN);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export type GoldRoomMode = "public" | "admin" | "off";

/**
 * Who can gift until an admin sets it on `/admin/land`: `GOLD_ROOMS_ENABLED` = `1`, `admin` or `0`.
 * Unset: off in production, on elsewhere.
 */
export function goldRoomModeFromEnv(): GoldRoomMode {
  const v = String(process.env.GOLD_ROOMS_ENABLED ?? "").trim().toLowerCase();
  if (v === "admin") return "admin";
  if (!v) return process.env.NODE_ENV === "production" ? "off" : "public";
  return v === "1" || v === "on" || v === "true" ? "public" : "off";
}

/** How long a room can stay gold. */
export const GOLD_MINUTES = [10, 20, 30] as const;
/** Read when needed: `.env` is loaded after this file. */
export const goldUsdPerMinute = (): number => envNumber("GOLD_ROOM_USD_PER_MINUTE", 0.3);
/** Time for the Resident and the players to get there. */
export const goldSoonMs = (): number => envInt("GOLD_ROOM_SOON_SECONDS", 300) * 1000;
/** Gold comes in waves, so it lasts the whole time and latecomers still find some. */
export const GOLD_WAVE_MS = 100_000;
export const GOLD_BLOCKS_PER_WAVE = 10;
/** Spots a Space must offer to be picked, and how many we like to have. */
export const GOLD_MIN_SPOTS = GOLD_BLOCKS_PER_WAVE;
export const GOLD_GOOD_SPOTS = 24;
export const GOLD_NAME_MAX = 20;
/** Time to pay before the request is dropped from the player's screen. */
export const GOLD_PAY_MS = 10 * 60_000;
/** Paid or not, one player can have this many requests open, so nobody floods the payment service. */
export const GOLD_MAX_OPEN = 5;

export function goldBlocks(minutes: number, waveMs = GOLD_WAVE_MS): number {
  return Math.round((minutes * 60_000) / waveMs) * GOLD_BLOCKS_PER_WAVE;
}

/**
 * Rooms the house pays for when somebody subscribes on Twitch: short and quick. What is not
 * mined was never paid out, so it stays in the payout wallet.
 */
export const GOLD_SUB_MINUTES = 5;
export const GOLD_SUB_WAVE_MS = 30_000;
export const GOLD_SUB_SOON_MS = 60_000;
/** How long one may wait for the payout wallet to be topped up. */
export const GOLD_SUB_FUNDS_WAIT_MS = 60 * 60_000;
export const GOLD_SUB_FUNDS_CHECK_MS = 20_000;
/** Until an admin sets them on `/admin/land`. */
export const GOLD_SUB_DEFAULTS = { on: false, usd: 0.5, dailyUsd: 5 };
export const GOLD_SUB_USD_MAX = 20;
export const GOLD_SUB_DAILY_USD_MAX = 500;

/** How long a new sub is thanked over the Resident's head, also when no gold comes of it. */
export const GOLD_SUB_THANKS_MS = 60_000;

function excludedWallets(): string[] {
  return String(process.env.GOLD_ROOM_EXCLUDED_WALLETS ?? "")
    .split(",")
    .map((s) => s.replace(/\s+/g, "").toUpperCase())
    .filter(Boolean);
}

/** Wallets that never mine gold: the Resident above all. */
export function isGoldExcluded(address: string): boolean {
  return excludedWallets().includes(address.replace(/\s+/g, "").toUpperCase());
}

/** The Resident is the first of them. It carries the thank-you for a Twitch sub over its head. */
export const residentWallet = (): string | null => excludedWallets()[0] ?? null;

/** Same rule as land: pretend payments only outside production, and only without a payment service. */
export function goldTestPayments(paymentsConfigured: boolean): boolean {
  if ((process.env.NODE_ENV || "development") === "production") return false;
  const v = process.env.GOLD_ROOM_TEST_PAYMENTS?.trim().toLowerCase();
  if (!v) return !paymentsConfigured;
  return v === "1" || v === "true" || v === "on";
}
