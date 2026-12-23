import { getDayNightModeSetting, type DayNightModeSetting } from "./adminRuntimeSettingsStore.js";

/**
 * Day and night in the Hub and the Commons. Follows the server clock, so every player sees the
 * same time of day and nothing has to be stored. The client draws it (`client/src/dayNight/`).
 */

/** One full day in the game. Short enough to see it change in a normal visit. */
export const DAY_NIGHT_CYCLE_MS = 48 * 60_000;
const FAST_CYCLE_MS = 60_000;

/**
 * Wire shape on `welcome.dayNight` and `dayNightState`; null = the plain sky.
 * `phase` is 0..1 through the day at the moment of sending; `cycleMs` null = time stands still.
 */
export type DayNightState = { phase: number; cycleMs: number | null };

/** Middle of each part of the day; the parts are in `client/src/dayNight/sky.ts`. */
const FIXED_PHASE = { day: 0.25, sunset: 0.6, night: 0.77, sunrise: 0.95 } as const;

export function dayNightStateFor(mode: DayNightModeSetting, nowMs: number): DayNightState | null {
  if (mode === "off") return null;
  if (mode === "auto" || mode === "fast") {
    const cycleMs = mode === "fast" ? FAST_CYCLE_MS : DAY_NIGHT_CYCLE_MS;
    return { phase: (nowMs % cycleMs) / cycleMs, cycleMs };
  }
  return { phase: FIXED_PHASE[mode], cycleMs: null };
}

export function currentDayNightState(nowMs = Date.now()): DayNightState | null {
  return dayNightStateFor(getDayNightModeSetting(), nowMs);
}
