/**
 * Login streak leaderboard for the in-game header marquee. Every client polls it, so the rows
 * are shared for a short while instead of being rebuilt from the stores per request.
 */
import { getTopLoginStreaks } from "./loginStreakStore.js";
import { nimiqIdenticonDataUrl } from "./nimiqIdenticonServer.js";
import { getEffectivePlayerDisplayNames } from "./playerProfileStore.js";
import { walletDisplayName } from "./walletDisplayName.js";

export const MARQUEE_LEADERBOARD_TTL_MS = 30_000;
const MARQUEE_LEADERBOARD_ROWS = 10;

export type MarqueeLeaderboardRow = {
  walletId: string;
  displayLabel: string;
  streakDays: number;
  identicon: string;
};

let cached: { rows: MarqueeLeaderboardRow[]; at: number } | null = null;
let building: Promise<MarqueeLeaderboardRow[]> | null = null;

/** Two players may share a display name; add the short wallet to tell them apart. */
function disambiguateLabels(wallets: string[], labels: string[]): string[] {
  const countBy = new Map<string, number>();
  for (const l of labels) {
    countBy.set(l, (countBy.get(l) ?? 0) + 1);
  }
  return labels.map((label, i) =>
    (countBy.get(label) ?? 0) <= 1 ? label : `${label} (${walletDisplayName(wallets[i]!)})`
  );
}

async function build(): Promise<MarqueeLeaderboardRow[]> {
  const top = getTopLoginStreaks(MARQUEE_LEADERBOARD_ROWS);
  const wallets = top.map((row) => row.wallet);
  const labels = disambiguateLabels(wallets, getEffectivePlayerDisplayNames(wallets));
  const rows: MarqueeLeaderboardRow[] = [];
  for (const [i, row] of top.entries()) {
    rows.push({
      walletId: row.wallet,
      displayLabel: labels[i]!,
      streakDays: row.streakDays,
      identicon: await nimiqIdenticonDataUrl(row.wallet),
    });
  }
  return rows;
}

export async function getMarqueeLeaderboard(nowMs: number = Date.now()): Promise<MarqueeLeaderboardRow[]> {
  if (cached && nowMs - cached.at < MARQUEE_LEADERBOARD_TTL_MS) return cached.rows;
  building ??= build()
    .then((rows) => {
      cached = { rows, at: nowMs };
      return rows;
    })
    .finally(() => {
      building = null;
    });
  return building;
}
