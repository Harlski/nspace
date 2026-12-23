import { LUNA_PER_NIM } from "./payoutGateway.js";

/**
 * How big a show a mined gold block gets. Only the look: the payout is rolled elsewhere.
 *
 * Rolls are even between 0.02 and 2 NIM, so with these floors about 37% of mines are
 * `small`, 38% `good`, 20% `great` and 5% (1 in 20) `jackpot`.
 */
export type MineTier = "small" | "good" | "great" | "jackpot";

function envNim(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  const n = raw ? Number(raw) : NaN;
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

/** Smallest payout, in NIM, that counts as a jackpot. */
export const MINE_JACKPOT_MIN_NIM = envNim("MINE_JACKPOT_MIN_NIM", 1.9);
const GREAT_MIN_NIM = 1.5;
const GOOD_MIN_NIM = 0.75;

/** From what is really paid, so a payout cut short by the daily limit never shows a jackpot. */
export function mineTierForLuna(luna: bigint, jackpotMinNim = MINE_JACKPOT_MIN_NIM): MineTier {
  const nim = Number(luna) / Number(LUNA_PER_NIM);
  if (nim >= jackpotMinNim) return "jackpot";
  if (nim >= GREAT_MIN_NIM) return "great";
  if (nim >= GOOD_MIN_NIM) return "good";
  return "small";
}

/** Big enough that the rest of the room sees the burst too (never the amount). */
export function mineTierIsShared(tier: MineTier): boolean {
  return tier === "great" || tier === "jackpot";
}
