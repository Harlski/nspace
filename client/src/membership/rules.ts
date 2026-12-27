/** When the banner may slide in, and which level an amount is. Pure. */
import type { MembershipInfo, MembershipLevelInfo } from "./api.js";

const DAY_MS = 86_400_000;
export const NUDGE_AFTER_MS = 4 * 60_000;
export const NUDGE_AGAIN_MS = 14 * DAY_MS;
export const ENDS_SOON_MS = 3 * DAY_MS;

export type BannerKind = "nudge" | "ends-soon";
/** What this browser remembers: when the nudge was last shown, and for which end date the reminder was. */
export type BannerMemory = { nudgedAt: number; remindedFor: number };

export function bannerDue(info: MembershipInfo, seen: BannerMemory, playedMs: number, now: number): BannerKind | null {
  if (!info.open) return null;
  if (info.level && info.endsAt !== null) {
    return info.endsAt - now < ENDS_SOON_MS && seen.remindedFor !== info.endsAt ? "ends-soon" : null;
  }
  return info.nudge && playedMs >= NUDGE_AFTER_MS && now - seen.nudgedAt >= NUDGE_AGAIN_MS ? "nudge" : null;
}

/** `levels` go from low to high. */
export function levelFor(levels: readonly MembershipLevelInfo[], cents: number): MembershipLevelInfo | null {
  return [...levels].reverse().find((l) => cents >= l.fromCents) ?? null;
}

/** "7.50" or "7,5" in cents; null when it is no amount within the limits. */
export function parseDollars(text: string, limits: { min: number; max: number }): number | null {
  const m = /^\s*\$?\s*(\d{1,6})(?:[.,](\d{1,2}))?\s*$/.exec(text);
  if (!m) return null;
  const cents = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  return cents >= limits.min && cents <= limits.max ? cents : null;
}

const DOLLAR_STEPS = [1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 15, 20, 25, 30, 40, 50, 75, 100];

/** Stops of the slider in cents: close together where the levels are. */
export function amountSteps(limits: { min: number; max: number }): number[] {
  const inside = DOLLAR_STEPS.map((d) => d * 100).filter((c) => c > limits.min && c < limits.max);
  return [limits.min, ...inside, limits.max];
}

/** The stop nearest to an amount someone typed. */
export function nearestStep(steps: readonly number[], cents: number): number {
  let best = 0;
  steps.forEach((s, i) => {
    if (Math.abs(s - cents) < Math.abs(steps[best]! - cents)) best = i;
  });
  return best;
}
