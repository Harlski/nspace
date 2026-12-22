import { getHolidayModeSetting, type HolidayModeSetting } from "./adminRuntimeSettingsStore.js";

/**
 * Holiday Dressing calendar.
 *
 * Says which seasonal look the Commons wears right now. The look itself is drawn by the
 * client over the room's own blocks: nothing is placed, saved or made solid, so when the
 * date passes the room is exactly as it was.
 */

export type HolidayTheme = "christmas" | "new-year";

/** Wire shape on `welcome.holiday` and `holidayState`; null = no decorations. */
export type HolidayState = { theme: HolidayTheme; fireworks: boolean };

type MonthDay = readonly [month: number, day: number];

/** Every year, UTC, both days included. A season may run over New Year. */
const SEASONS: readonly { theme: HolidayTheme; from: MonthDay; to: MonthDay }[] = [
  { theme: "christmas", from: [12, 1], to: [12, 27] },
  { theme: "new-year", from: [12, 28], to: [1, 3] },
];

/** Dec 31 and Jan 1 (UTC), so every time zone sees them around its own midnight. */
const FIREWORK_DAYS: readonly MonthDay[] = [
  [12, 31],
  [1, 1],
];

function inSeason(md: number, from: MonthDay, to: MonthDay): boolean {
  const a = from[0] * 100 + from[1];
  const b = to[0] * 100 + to[1];
  return a <= b ? md >= a && md <= b : md >= a || md <= b;
}

export function holidayStateFor(mode: HolidayModeSetting, nowMs: number): HolidayState | null {
  if (mode === "off") return null;
  // Forced from admin: show everything the theme has, so it can be checked on any day.
  if (mode !== "auto") return { theme: mode, fireworks: mode === "new-year" };
  const d = new Date(nowMs);
  const md = (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
  const season = SEASONS.find((s) => inSeason(md, s.from, s.to));
  if (!season) return null;
  return {
    theme: season.theme,
    fireworks:
      season.theme === "new-year" && FIREWORK_DAYS.some(([m, day]) => m * 100 + day === md),
  };
}

export function currentHolidayState(nowMs = Date.now()): HolidayState | null {
  return holidayStateFor(getHolidayModeSetting(), nowMs);
}
