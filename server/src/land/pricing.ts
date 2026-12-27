/** What a tile costs, and how much one player may own. Set by admins in /admin/land: a default, and per room if wanted. Pure. */

export type LandPricing = {
  /** Full price of one tile. 1 NIM = 100,000 luna. */
  priceLuna: number;
  /** Lower the price while nobody buys. Off unless an admin turns it on. */
  discountOn: boolean;
  /** Every this many days without a sale... */
  everyDays: number;
  /** ...take this much off... */
  stepPercent: number;
  /** ...but never more than this. */
  maxPercent: number;
  /** The wait counts from the last sale, or from when the discount was turned on if later. */
  since: number;
  /** Most tiles one player may own in a room; 0 for no limit. */
  maxTiles: number;
};

export const DEFAULT_LAND_PRICING: LandPricing = {
  priceLuna: 20 * 100_000,
  discountOn: false,
  everyDays: 7,
  stepPercent: 10,
  maxPercent: 50,
  since: 0,
  maxTiles: 0,
};

/** Highest price per tile: 1,000,000 NIM. */
const MAX_PRICE_LUNA = 1_000_000 * 100_000;
const DAY_MS = 86_400_000;

export function discountPercent(p: LandPricing, now: number): number {
  if (!p.discountOn) return 0;
  const steps = Math.floor(Math.max(0, now - p.since) / (p.everyDays * DAY_MS));
  return Math.min(p.maxPercent, steps * p.stepPercent);
}

/** Price of one tile right now, in luna. */
export function currentPriceLuna(p: LandPricing, now: number, memberPercent = 0): number {
  // A member's discount and the waiting discount do not add up: the better one counts.
  const off = Math.max(discountPercent(p, now), memberPercent);
  return Math.max(1, Math.floor((p.priceLuna * (100 - off)) / 100));
}

/** Check what an admin sent. Returns the new pricing, or what is wrong with it. */
export function changePricing(old: LandPricing, raw: unknown, now: number): LandPricing | { error: string } {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const whole = (key: string, lo: number, hi: number): number | null => {
    const n = o[key];
    return typeof n === "number" && Number.isInteger(n) && n >= lo && n <= hi ? n : null;
  };
  const priceLuna = whole("priceLuna", 1, MAX_PRICE_LUNA);
  if (priceLuna === null) return { error: "Land price must be between 0.00001 and 1,000,000 NIM." };
  if (typeof o.discountOn !== "boolean") return { error: "Say whether the land discount is on." };
  const everyDays = whole("everyDays", 1, 365);
  if (everyDays === null) return { error: "Days without a sale must be 1 to 365." };
  const stepPercent = whole("stepPercent", 1, 90);
  const maxPercent = whole("maxPercent", 1, 90);
  if (stepPercent === null || maxPercent === null) return { error: "Discounts must be 1 to 90 percent." };
  if (stepPercent > maxPercent) return { error: "The largest discount cannot be below one step." };
  const maxTiles = o.maxTiles === undefined ? old.maxTiles : whole("maxTiles", 0, 1_000_000);
  if (maxTiles === null) return { error: "The limit per player must be 0 (no limit) to 1,000,000 tiles." };
  const since = o.discountOn && !old.discountOn ? now : old.since;
  return { priceLuna, discountOn: o.discountOn, everyDays, stepPercent, maxPercent, since, maxTiles };
}
