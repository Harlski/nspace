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

/** Luna → NIM decimal string without trailing zeros (`100n` → `"0.001"`), no grouping. */
export function lunaToNimDecimal(luna: bigint): string {
  const whole = luna / 100_000n;
  const frac = (luna % 100_000n).toString().padStart(5, "0").replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : whole.toString();
}

/**
 * Standard Nimiq payment link (`nimiq:` URI, same shape as `@nimiq/utils`
 * `createNimiqRequestLink` type URI): what Nimiq Pay's and Nimiq Wallet's QR scanners accept.
 * `message` becomes the transaction's UTF-8 data, so it must be the intent memo verbatim.
 */
export function buildNimiqPaymentLink(recipient: string, amountLuna: bigint, message: string): string {
  const address = recipient.replace(/\s+/g, "").toUpperCase();
  return `nimiq:${address}?amount=${lunaToNimDecimal(amountLuna)}&message=${encodeURIComponent(message)}`;
}
