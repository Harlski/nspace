/**
 * Dev-only shop price override: `COSMETIC_DEV_PRICE_NIM=0.001` makes every purchasable Catalog
 * Entry cost that much, so real-wallet checkout can be tested for pennies. Ignored when
 * `NODE_ENV=production`, never written to the catalog (admin edits keep the real price).
 */

const LUNA_PER_NIM = 100_000n;

/** Parse "0.001" style NIM into luna (5 decimals); null when unset, invalid or < 1 luna. */
export function parseNimToLuna(raw: string): bigint | null {
  const m = /^(\d+)(?:\.(\d{1,5}))?$/.exec(raw.trim());
  if (!m) return null;
  const whole = BigInt(m[1]!);
  const frac = BigInt((m[2] ?? "").padEnd(5, "0") || "0");
  const luna = whole * LUNA_PER_NIM + frac;
  return luna >= 1n ? luna : null;
}

export function devShopPriceLuna(): bigint | null {
  if (process.env.NODE_ENV === "production") return null;
  const raw = process.env.COSMETIC_DEV_PRICE_NIM;
  if (!raw) return null;
  return parseNimToLuna(raw);
}

/** Apply the dev price to a priced, shop-purchasable entry (free and achievement rows untouched). */
export function withDevShopPrice<T extends { priceLuna: string; collection: string }>(entry: T): T {
  const dev = devShopPriceLuna();
  if (dev == null) return entry;
  if (entry.collection.trim().toLowerCase() === "achievements") return entry;
  let real: bigint;
  try {
    real = BigInt(entry.priceLuna);
  } catch {
    return entry;
  }
  if (real <= 0n) return entry;
  return { ...entry, priceLuna: dev.toString() };
}
