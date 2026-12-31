/**
 * Achievement Availability: Complete, in progress, or Temporarily unavailable
 * when a live feature dependency (Shop / The Shaper / a season) is off.
 * Distinct from Football seasonal pause, which does not use this label.
 */

import type { HallGameSwitch } from "./hall/catalog.js";

export type AchievementAvailability =
  | "complete"
  | "in_progress"
  | "temporarily_unavailable";

export type AchievementFeatureDependency =
  | "shop"
  | "shaper"
  | "wilds"
  | "land"
  | "dayNight"
  | "christmas"
  | "fireworks"
  | AchievementGame;

/** One game: its switch in the Experience Hall, or a community game. */
export type AchievementGame = HallGameSwitch | "game:big-bounce" | "game:hush";
const isGame = (d: AchievementFeatureDependency): d is AchievementGame => d.includes(":");

/** Which features are on for one player right now. Left out = off. */
export type AchievementFeatureFlags = {
  shopOpen: boolean;
  shaperReachable: boolean;
  wilds?: boolean;
  land?: boolean;
  dayNight?: boolean;
  /** The Hub and the Commons wear their Christmas decorations. */
  christmas?: boolean;
  /** It is a New Year fireworks day. */
  fireworks?: boolean;
  /** This player can play this game. */
  game?: (game: AchievementGame) => boolean;
};

/**
 * Features players do not hear of until they are switched on. Their achievements are left out
 * of the list while off, instead of showing as Temporarily unavailable.
 */
const HIDDEN_WHILE_OFF: ReadonlySet<AchievementFeatureDependency> = new Set([
  "wilds",
  "land",
  "dayNight",
]);

export const TEMPORARILY_UNAVAILABLE_LABEL = "Temporarily unavailable";

export function isFeatureDependencyOff(opts: {
  featureDependency?: AchievementFeatureDependency;
} & AchievementFeatureFlags): boolean {
  switch (opts.featureDependency) {
    case undefined:
      return false;
    case "shop":
      return !opts.shopOpen;
    case "shaper":
      return !opts.shaperReachable;
    default:
      return isGame(opts.featureDependency) ? !opts.game?.(opts.featureDependency) : !opts[opts.featureDependency];
  }
}

/** Incomplete, and about a feature the player should not hear of yet. */
export function isAchievementHidden(opts: {
  completed: boolean;
  featureDependency?: AchievementFeatureDependency;
} & AchievementFeatureFlags): boolean {
  if (opts.completed || !opts.featureDependency) return false;
  return (isGame(opts.featureDependency) || HIDDEN_WHILE_OFF.has(opts.featureDependency)) && isFeatureDependencyOff(opts);
}

export function achievementAvailability(opts: {
  completed: boolean;
  featureDependency?: AchievementFeatureDependency;
} & AchievementFeatureFlags): AchievementAvailability {
  if (opts.completed) return "complete";
  if (isFeatureDependencyOff(opts)) return "temporarily_unavailable";
  return "in_progress";
}

/** Incomplete Temporarily unavailable rows drop out of Progress Overview fractions. */
export function countsTowardProgressOverview(opts: {
  completed: boolean;
  availability?: AchievementAvailability | null;
}): boolean {
  if (opts.completed) return true;
  return opts.availability !== "temporarily_unavailable";
}

/** Skip Completing (and progress unlock) while incomplete and Temporarily unavailable. */
export function shouldIgnoreAchievementProgress(opts: {
  completed: boolean;
  featureDependency?: AchievementFeatureDependency;
} & AchievementFeatureFlags): boolean {
  if (opts.completed) return false;
  return isFeatureDependencyOff(opts);
}
