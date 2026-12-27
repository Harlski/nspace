/** Membership: what each level costs and gives, and how paid time is counted. Pure. */

export const MEMBERSHIP_LEVELS = ["supporter", "member", "patron"] as const;
export type MembershipLevel = (typeof MEMBERSHIP_LEVELS)[number];

export type MembershipPerks = {
  /** Lowest monthly amount for this level, in US cents. */
  fromCents: number;
  /** Rooms a player may own. */
  rooms: number;
  /** Off shop items and land. A deal that is better counts instead; they never add up. */
  discountPct: number;
  /** Free shop items per month paid for. */
  itemsPerMonth: number;
};

export const MEMBERSHIP_PERKS: Readonly<Record<MembershipLevel, MembershipPerks>> = {
  supporter: { fromCents: 100, rooms: 5, discountPct: 10, itemsPerMonth: 0 },
  member: { fromCents: 500, rooms: 10, discountPct: 20, itemsPerMonth: 1 },
  patron: { fromCents: 1000, rooms: 10, discountPct: 20, itemsPerMonth: 1 },
};

export const FREE_ROOMS = 3;
/** Times a day a player without a membership may go to someone from the Online menu. */
export const FREE_VISITS_PER_DAY = 3;

export const MIN_CENTS = 100;
export const DEFAULT_CENTS = 500;
export const MAX_CENTS = 10_000;
export const MONTHS_CHOICES = [1, 12] as const;
export const MONTH_MS = 30 * 86_400_000;

export function levelForCents(cents: number): MembershipLevel | null {
  let out: MembershipLevel | null = null;
  for (const l of MEMBERSHIP_LEVELS) if (cents >= MEMBERSHIP_PERKS[l].fromCents) out = l;
  return out;
}

/** The amount and length a player asked for, or null when it is not on offer. */
export function parseOrder(raw: unknown): { cents: number; months: number; level: MembershipLevel } | null {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const { cents, months } = o;
  if (typeof cents !== "number" || !Number.isInteger(cents) || cents < MIN_CENTS || cents > MAX_CENTS) return null;
  if (!MONTHS_CHOICES.includes(months as 1)) return null;
  return { cents, months: months as number, level: levelForCents(cents)! };
}

/**
 * Time a wallet has paid for, per level. The highest level runs first and the ones below wait, so
 * moving up a level never costs anyone time they already paid for.
 */
export type MembershipTime = Record<MembershipLevel, number> & { asOf: number };

export const NO_TIME: MembershipTime = { supporter: 0, member: 0, patron: 0, asOf: 0 };

const highestFirst = [...MEMBERSHIP_LEVELS].reverse();

/** What is left at `now`. */
export function settle(time: MembershipTime, now: number): MembershipTime {
  let spent = Math.max(0, now - time.asOf);
  const out = { ...time, asOf: Math.max(now, time.asOf) };
  for (const l of highestFirst) {
    const used = Math.min(out[l], spent);
    out[l] -= used;
    spent -= used;
  }
  return out;
}

export function addTime(time: MembershipTime, level: MembershipLevel, ms: number, now: number): MembershipTime {
  const out = settle(time, now);
  out[level] += ms;
  return out;
}

/** The level that counts at `now`, until when, and when the last paid day ends. */
export function currentMembership(
  time: MembershipTime,
  now: number
): { level: MembershipLevel; levelEndsAt: number; endsAt: number } | null {
  const left = settle(time, now);
  const level = highestFirst.find((l) => left[l] > 0);
  if (!level) return null;
  return {
    level,
    levelEndsAt: now + left[level],
    endsAt: now + left.supporter + left.member + left.patron,
  };
}
