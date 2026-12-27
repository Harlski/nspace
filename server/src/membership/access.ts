/** Who the membership is open to, and what that means for one player. */
import { getMembershipModeSetting } from "../adminRuntimeSettingsStore.js";
import { isAdmin } from "../config.js";
import { FREE_ROOMS, FREE_VISITS_PER_DAY, MEMBERSHIP_PERKS } from "./levels.js";
import { countVisit, membershipLevelOf, visitsUsedToday } from "./store.js";

/** Membership is for sale to this wallet, and the limits without one apply to it. */
export function membershipOpenTo(wallet: string): boolean {
  if (wallet.startsWith("guest:")) return false;
  const mode = getMembershipModeSetting();
  return mode === "on" || (mode === "admin" && isAdmin(wallet));
}

/** Rooms `wallet` may own. While membership is off everyone has `whenOff`. */
export function roomLimitFor(wallet: string, whenOff: number): number {
  const level = membershipLevelOf(wallet);
  if (!membershipOpenTo(wallet)) return Math.max(whenOff, level ? MEMBERSHIP_PERKS[level].rooms : 0);
  return level ? MEMBERSHIP_PERKS[level].rooms : FREE_ROOMS;
}

/** Visits left today from the Online menu, or null for no limit. */
export function visitsLeft(wallet: string): number | null {
  if (!membershipOpenTo(wallet) || membershipLevelOf(wallet)) return null;
  return Math.max(0, FREE_VISITS_PER_DAY - visitsUsedToday(wallet));
}

export function noteVisit(wallet: string): void {
  if (visitsLeft(wallet) !== null) countVisit(wallet);
}
