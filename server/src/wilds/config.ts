/**
 * Wilds: development room for gathering (trees, rocks, fishing), resource-cost building,
 * and tick-based PvE combat. Feature-flagged and self-contained - grep "wilds".
 */

function envFlag(name: string, defaultOn: boolean): boolean {
  const raw = process.env[name];
  if (raw === undefined || raw === null || raw.trim() === "") return defaultOn;
  const v = raw.trim().toLowerCase();
  return !(v === "0" || v === "false" || v === "off" || v === "no");
}

function envNumber(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Master switch. On by default outside production; set `WILDS_ENABLED=1` to force it on in
 * production or `WILDS_ENABLED=0` to remove the room entirely.
 */
export const WILDS_ENABLED = envFlag(
  "WILDS_ENABLED",
  (process.env.NODE_ENV || "development") !== "production"
);

/** Commands of the client's dev panel (`wildsDevKnockout`). Never in production. */
export const WILDS_DEV_COMMANDS =
  WILDS_ENABLED && (process.env.NODE_ENV || "development") !== "production";

export const WILDS_ROOM_ID = "dev-wilds";
export const WILDS_DISPLAY_NAME = "Wilds (dev)";

/**
 * Multiplier applied to each action's base NIM reward (luna). Default 0: no NIM is paid.
 * Any future value should stay heavily reduced compared with mining payouts.
 */
export const WILDS_NIM_REWARD_SCALE = Math.max(
  0,
  envNumber("WILDS_NIM_REWARD_SCALE", 0)
);

/** Engine tick (ms). The room loop runs at 50 ms; Wilds steps every other tick. */
export const WILDS_TICK_MS = 100;

/**
 * Camp-stone fast travel while you still own an unrecovered grave. Off by default: after a
 * knockout you walk back to your bag. Turn on (`WILDS_GRAVE_FAST_TRAVEL=1`) if players find
 * the walk back too harsh.
 */
export const WILDS_GRAVE_FAST_TRAVEL = envFlag("WILDS_GRAVE_FAST_TRAVEL", false);
