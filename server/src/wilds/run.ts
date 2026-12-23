/**
 * Per-player Wilds state shared by every zone: the bag (kept between runs), HP, and the current
 * run (abilities, barrier unlocks, furthest zone). Zones only hold what lies on their ground.
 */
import {
  ABILITIES,
  ABILITY_CHOICES,
  ABILITY_IDS,
  MAX_LEVEL,
  PLAYER_COMBAT,
  abilityStats,
  isAbilityId,
  sanitizeInventory,
  xpToNext,
  type AbilityId,
  type AbilityStacks,
  type Inventory,
} from "./defs.js";

export type RunState = {
  /** Furthest zone index reached this run; 0 = no run in progress. */
  reached: number;
  /** Zone indexes whose ability pick is done this run. */
  picked: number[];
  abilities: AbilityStacks;
  /** Barrier `unlockId`s paid this run. */
  unlocked: string[];
  /**
   * Pending pick, kept across reconnects so it cannot be rerolled. `zone` is the zone whose
   * entry pick this is, or {@link LEVEL_OFFER} for a hidden level-up.
   */
  offer: { zone: number; options: AbilityId[] } | null;
  secondWindUsed: boolean;
  /** Experience toward the next level (shown as the XP bar). */
  xp: number;
  /** Level, starting at 1 (shown; the cap is not). */
  level: number;
  /** Level-up picks earned but not offered yet (one offer is shown at a time). */
  pendingPicks: number;
};

/** `offer.zone` value of a level-up pick (zones are 1-based). */
export const LEVEL_OFFER = 0;

/** Today's ranked run while it is in progress. */
export type RankedRun = {
  /** UTC day (YYYY-MM-DD) the run counts for. */
  day: string;
  startedAt: number;
  /** Milliseconds after the start at which each zone (by index) was first reached. */
  reachedAt: Record<string, number>;
  /** The main bag, set aside for the run (a ranked run starts with an empty bag). */
  stash: Inventory;
  /** The main run (levels, abilities), set aside while the ranked run starts from level 1. */
  runStash: RunState | null;
};

export type WildsProfile = {
  inv: Inventory;
  hp: number;
  run: RunState;
  /** Reached the summit once: every zone stays open for camp-stone travel. Never reset. */
  cleared: boolean;
  /** UTC day of the last ranked run started (one per day). */
  rankedDay: string | null;
  ranked: RankedRun | null;
};

export function freshRun(): RunState {
  return {
    reached: 0,
    picked: [],
    abilities: {},
    unlocked: [],
    offer: null,
    secondWindUsed: false,
    xp: 0,
    level: 1,
    pendingPicks: 0,
  };
}

export function freshProfile(): WildsProfile {
  return {
    inv: {},
    hp: PLAYER_COMBAT.maxHp,
    run: freshRun(),
    cleared: false,
    rankedDay: null,
    ranked: null,
  };
}

export function maxHpOf(p: WildsProfile): number {
  return abilityStats(p.run.abilities).maxHp;
}

/** Whether an ability that takes several picks has them all. One-pick abilities never count. */
export function isMaxedStack(run: RunState, id: AbilityId): boolean {
  const { maxStacks } = ABILITIES[id];
  return maxStacks > 1 && (run.abilities[id] ?? 0) >= maxStacks;
}

/** Up to {@link ABILITY_CHOICES} distinct abilities that are not maxed out yet. */
export function rollOffer(run: RunState, rng: () => number): AbilityId[] {
  const pool = ABILITY_IDS.filter((id) => (run.abilities[id] ?? 0) < ABILITIES[id].maxStacks);
  const out: AbilityId[] = [];
  while (out.length < ABILITY_CHOICES && pool.length > 0) {
    const i = Math.floor(rng() * pool.length);
    out.push(pool.splice(Math.min(i, pool.length - 1), 1)[0]!);
  }
  return out;
}

/**
 * Adds hidden experience; returns how many levels were gained. Each level queues one pick.
 */
export function addXp(run: RunState, amount: number): number {
  if (!(amount > 0) || run.level >= MAX_LEVEL) return 0;
  run.xp += amount;
  let gained = 0;
  while (run.level < MAX_LEVEL && run.xp >= xpToNext(run.level)) {
    run.xp -= xpToNext(run.level);
    run.level += 1;
    run.pendingPicks += 1;
    gained += 1;
  }
  if (run.level >= MAX_LEVEL) run.xp = 0;
  return gained;
}

/**
 * Show the next pick if none is showing: this zone's entry pick first, then queued level-ups.
 * A stale entry pick from another zone is dropped (it is re-offered if you go back there).
 */
export function nextOffer(run: RunState, zone: number, rng: () => number): void {
  if (run.offer && run.offer.zone !== LEVEL_OFFER && run.offer.zone !== zone) run.offer = null;
  if (run.offer) return;
  if (zone > 0 && !run.picked.includes(zone)) {
    const options = rollOffer(run, rng);
    if (options.length > 0) {
      run.offer = { zone, options };
      return;
    }
    run.picked.push(zone);
  }
  while (run.pendingPicks > 0) {
    run.pendingPicks -= 1;
    const options = rollOffer(run, rng);
    if (options.length > 0) {
      run.offer = { zone: LEVEL_OFFER, options };
      return;
    }
  }
}

export function sanitizeRun(raw: unknown): RunState {
  const r = freshRun();
  if (!raw || typeof raw !== "object") return r;
  const o = raw as Record<string, unknown>;
  const reached = Math.floor(Number(o.reached));
  r.reached = Number.isFinite(reached) && reached > 0 ? Math.min(99, reached) : 0;
  if (Array.isArray(o.picked)) {
    r.picked = o.picked.map(Number).filter((n) => Number.isInteger(n) && n > 0 && n < 100);
  }
  if (o.abilities && typeof o.abilities === "object") {
    for (const [k, v] of Object.entries(o.abilities as Record<string, unknown>)) {
      const n = Math.floor(Number(v));
      if (isAbilityId(k) && n > 0) r.abilities[k] = Math.min(ABILITIES[k].maxStacks, n);
    }
  }
  if (Array.isArray(o.unlocked)) {
    r.unlocked = o.unlocked.filter((v): v is string => typeof v === "string").slice(0, 64);
  }
  const offer = o.offer as Record<string, unknown> | null | undefined;
  if (offer && typeof offer === "object" && Array.isArray(offer.options)) {
    const zone = Math.floor(Number(offer.zone));
    const options = offer.options.filter(isAbilityId).slice(0, ABILITY_CHOICES);
    if (Number.isFinite(zone) && zone >= 0 && options.length > 0) r.offer = { zone, options };
  }
  r.secondWindUsed = o.secondWindUsed === true;
  const level = Math.floor(Number(o.level));
  r.level = Number.isFinite(level) ? Math.max(1, Math.min(MAX_LEVEL, level)) : 1;
  const xp = Math.floor(Number(o.xp));
  r.xp = Number.isFinite(xp) && xp > 0 ? Math.min(xp, xpToNext(r.level) - 1) : 0;
  const pending = Math.floor(Number(o.pendingPicks));
  r.pendingPicks = Number.isFinite(pending) && pending > 0 ? Math.min(MAX_LEVEL, pending) : 0;
  return r;
}

export function sanitizeProfile(raw: unknown): WildsProfile {
  const p = freshProfile();
  if (!raw || typeof raw !== "object") return p;
  const o = raw as Record<string, unknown>;
  p.inv = sanitizeInventory(o.inv);
  p.run = sanitizeRun(o.run);
  p.cleared = o.cleared === true;
  p.rankedDay = typeof o.rankedDay === "string" && DAY_RE.test(o.rankedDay) ? o.rankedDay : null;
  p.ranked = sanitizeRanked(o.ranked);
  const hp = Number(o.hp);
  if (Number.isFinite(hp)) p.hp = Math.max(1, Math.min(maxHpOf(p), Math.round(hp)));
  return p;
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

function sanitizeRanked(raw: unknown): RankedRun | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const startedAt = Number(o.startedAt);
  if (typeof o.day !== "string" || !DAY_RE.test(o.day) || !Number.isFinite(startedAt)) return null;
  const reachedAt: Record<string, number> = {};
  if (o.reachedAt && typeof o.reachedAt === "object") {
    for (const [k, v] of Object.entries(o.reachedAt as Record<string, unknown>)) {
      const zone = Number(k);
      const ms = Number(v);
      if (Number.isInteger(zone) && zone > 0 && zone < 100 && Number.isFinite(ms) && ms >= 0) {
        reachedAt[String(zone)] = ms;
      }
    }
  }
  if (!reachedAt["1"] && reachedAt["1"] !== 0) reachedAt["1"] = 0;
  return {
    day: o.day,
    startedAt,
    reachedAt,
    stash: sanitizeInventory(o.stash),
    runStash: o.runStash && typeof o.runStash === "object" ? sanitizeRun(o.runStash) : null,
  };
}
