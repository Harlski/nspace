/**
 * Land: a shared map where players unlock zones, build only on their own, and can show one of
 * their rooms there live. Pilot: feature-flagged and self-contained - grep "land".
 */
function envFlag(name: string, defaultOn: boolean): boolean {
  const v = process.env[name]?.trim().toLowerCase();
  if (!v) return defaultOn;
  return !(v === "0" || v === "false" || v === "off" || v === "no");
}

function envInt(name: string, fallback: number): number {
  const n = Math.floor(Number(process.env[name]?.trim() || NaN));
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export const LAND_ROOM_ID = "land";
/** How far back a zone's chat reaches for someone who walks in, and how many lines at most. */
export const LAND_CHAT_WINDOW_MS = 48 * 60 * 60_000;
export const LAND_CHAT_MAX_LINES = 100;
export const LAND_NAME_MAX = 24;
/** Muted and blocked players one owner can keep. */
export const LAND_MAX_RESTRICTED = 500;
export const LAND_DISPLAY_NAME = "Land (pilot)";

/** How long land is set aside while its buyer pays. */
export const LAND_HOLD_MS = envInt("LAND_HOLD_MINUTES", 10) * 60_000;

/**
 * Pretend payments, so the map can be tried without a wallet or a payment service. Never in
 * production, and only when no payment service is set up (or `LAND_TEST_PAYMENTS=1` asks for it).
 */
export function landTestPayments(paymentsConfigured: boolean): boolean {
  if ((process.env.NODE_ENV || "development") === "production") return false;
  return envFlag("LAND_TEST_PAYMENTS", !paymentsConfigured);
}

/** Plaza door back to the Hub, and where newcomers stand. */
export const LAND_HUB_DOOR = { x: -7, z: 0 } as const;
export const LAND_SPAWN = { x: 0, z: 0 } as const;

export const LAND_PATH_COLOR_RGB = 0x5b6480;
export const LAND_PLAZA_COLOR_RGB = 0x7480a0;
export const LAND_ZONE_COLOR_RGB = 0xa9b4a0;
