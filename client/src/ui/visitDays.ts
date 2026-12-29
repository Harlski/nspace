import { t } from "@nspace/i18n";

const whole = (v: unknown): number => (typeof v === "number" && v >= 1 ? Math.floor(v) : 0);

/**
 * "43 days here", which only grows, and the days in a row beside it. A streak that ended is not
 * mentioned: what is left of it is the longest one.
 */
export function visitDaysText(
  v: { daysHere?: number; streakDays?: number; bestStreakDays?: number } | undefined
): { days: string; runs: string } | null {
  const days = whole(v?.daysHere);
  if (!days) return null;
  const now = whole(v?.streakDays);
  const best = whole(v?.bestStreakDays);
  const runs = [
    now > 1 ? t("days.inARow", { days: now }) : "",
    best > 1 && best > now ? t("days.longest", { days: best }) : "",
  ];
  return { days: t(days === 1 ? "days.hereOne" : "days.here", { days }), runs: runs.filter(Boolean).join(" · ") };
}
