/**
 * Per-player Wilds state shared by every zone: the bag (kept between runs), HP, and the current
 * run (abilities, barrier unlocks, furthest zone). Zones only hold what lies on their ground.
 */
import {
  ABILITIES,
  ABILITY_CHOICES,
  ABILITY_IDS,
  PLAYER_COMBAT,
  abilityStats,
  isAbilityId,
  sanitizeInventory,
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
  /** Pending pick, kept across reconnects so it cannot be rerolled. */
  offer: { zone: number; options: AbilityId[] } | null;
  secondWindUsed: boolean;
};

export type WildsProfile = {
  inv: Inventory;
  hp: number;
  run: RunState;
};

export function freshRun(): RunState {
  return { reached: 0, picked: [], abilities: {}, unlocked: [], offer: null, secondWindUsed: false };
}

export function freshProfile(): WildsProfile {
  return { inv: {}, hp: PLAYER_COMBAT.maxHp, run: freshRun() };
}

export function maxHpOf(p: WildsProfile): number {
  return abilityStats(p.run.abilities).maxHp;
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
    if (Number.isFinite(zone) && options.length > 0) r.offer = { zone, options };
  }
  r.secondWindUsed = o.secondWindUsed === true;
  return r;
}

export function sanitizeProfile(raw: unknown): WildsProfile {
  const p = freshProfile();
  if (!raw || typeof raw !== "object") return p;
  const o = raw as Record<string, unknown>;
  p.inv = sanitizeInventory(o.inv);
  p.run = sanitizeRun(o.run);
  const hp = Number(o.hp);
  if (Number.isFinite(hp)) p.hp = Math.max(1, Math.min(maxHpOf(p), Math.round(hp)));
  return p;
}
