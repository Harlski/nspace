import { reportSlowWork } from "./adminSystemMonitor.js";
import { listOpenMiningChallengeWallets, miningClaimDenialReason } from "./miningChallenge.js";
import { isMiningBanned, listMiningBannedWalletKeys } from "./moderationStore.js";
import { normalizeWalletKey } from "./playerWalletLabel.js";

/**
 * Block-claim mining payouts use grid coordinates, which are negative west and north of a room's
 * middle; other rewards use sentinel tile keys.
 */
export function isBlockClaimMiningPayoutTileKey(tileKey: string): boolean {
  return /^-?\d+,-?\d+(,-?\d+)?$/.test(String(tileKey ?? "").trim());
}

/**
 * When true, keep the pay-intent in backlog and do not deliver or send on-chain. The gold of the
 * tutorial is mined too, but comes as a priority payout and is never held.
 */
export function shouldHoldMiningPayoutForBannedWallet(
  recipientAddress: string,
  tileKey: string,
  priority?: boolean
): boolean {
  if (priority === true) return false;
  if (!isBlockClaimMiningPayoutTileKey(tileKey)) return false;
  const key = normalizeWalletKey(recipientAddress);
  if (!key) return false;
  if (miningClaimDenialReason(key) !== null) return true;
  return isMiningBanned(key);
}

/** Wallets whose block-claim payouts must stay held: Mining Restriction or an open Mining Challenge. */
export function listMiningPayoutHeldWalletKeys(): string[] {
  const started = performance.now();
  const held = new Set(listMiningBannedWalletKeys());
  for (const wallet of listOpenMiningChallengeWallets()) held.add(wallet);
  const wallets = [...held];
  reportSlowWork("mining restriction refresh", started);
  return wallets;
}
