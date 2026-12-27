import { formatLunaAsNimLabel } from "../unlockPad/nimLuna.js";
import type { ShopEntry } from "./api.js";

/** NIM amount for a price; null when the entry has no payable price. */
export function shopPriceNim(priceLuna: string): string | null {
  return formatLunaAsNimLabel(priceLuna) || null;
}

/** The daily shelf changes at 00:00 UTC (see `utcDayKey` on the server). */
export function shopRefreshLabel(now: Date = new Date()): string {
  const minutesLeft = 24 * 60 - (now.getUTCHours() * 60 + now.getUTCMinutes());
  return minutesLeft >= 60
    ? `New in ${Math.floor(minutesLeft / 60)}h`
    : `New in ${minutesLeft}m`;
}

/** False when every purchasable entry is already on the shelf, so tomorrow looks the same. */
export function shopRotatesDaily(
  shop: readonly ShopEntry[],
  featured: readonly ShopEntry[]
): boolean {
  const purchasable = shop.filter(
    (e) => e.collection.trim().toLowerCase() !== "achievements"
  );
  return purchasable.length > featured.length;
}
