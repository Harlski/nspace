import { LUNA_PER_NIM } from "./payoutGateway.js";

/**
 * Which mined gold blocks have "a lot of gold" for the achievements that count them. Nothing else depends on the size of a
 * payout: every block shows the same burst, to the miner and to the room.
 */
function envNim(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  const n = raw ? Number(raw) : NaN;
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

/** Smallest payout, in NIM, that counts. Rolls are even between 0.02 and 2 NIM: about 1 in 20. */
export const MINE_JACKPOT_MIN_NIM = envNim("MINE_JACKPOT_MIN_NIM", 1.9);

/** From what is really paid, so a payout cut short by the daily limit does not count. */
export function isJackpot(luna: bigint, minNim = MINE_JACKPOT_MIN_NIM): boolean {
  return Number(luna) / Number(LUNA_PER_NIM) >= minNim;
}
