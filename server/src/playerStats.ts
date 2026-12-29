/**
 * `GET /api/me/stats` — the signed-in player's own stats page (`/stats`).
 *
 * Everything here is read from data the server already keeps for other features:
 * achievement counters / completions / seen keys (SQLite, indexed by wallet), the
 * login streak, Daily Earn Allowance, maze records, owned rooms, and the payout
 * service's in-memory earnings index. Nothing new is written per player.
 *
 * Results are cached per wallet for {@link PLAYER_STATS_CACHE_MS}; the page does not
 * poll, so a visit costs one build at most every 30 seconds per wallet.
 */
import {
  getPlayerActivitySnapshot,
  getPublicAchievementSummary,
  totalPointsForWallet,
} from "./achievementStore.js";
import { peekDailyEarnRemaining } from "./dailyEarnAllowance.js";
import { getVisitDaysForWallet } from "./loginStreakStore.js";
import { getMazeBestMsForWallet } from "./mazeRecords.js";
import { nimiqIdenticonDataUrl } from "./nimiqIdenticonServer.js";
import {
  fetchWalletEarningsFromService,
  isPayoutServiceClientConfigured,
  type WalletEarningsFromService,
} from "./payoutServiceClient.js";
import { getEffectivePlayerDisplayName } from "./playerProfileStore.js";
import { listRoomsOwnedBy } from "./roomRegistry.js";

export const PLAYER_STATS_CACHE_MS = 30_000;
const CACHE_MAX_WALLETS = 2_000;
const POINTS_PER_LEVEL = 100;

export type PlayerStatsPayload = {
  wallet: string;
  displayName: string;
  identicon: string;
  memberSince: number | null;
  level: {
    level: number;
    points: number;
    /** Points earned inside the current level (0–99). */
    intoLevel: number;
    perLevel: number;
  };
  today: {
    earnedLuna: string;
    /** `null` = no daily ceiling at this Level. */
    allowanceLuna: string | null;
  };
  streakDays: number;
  bestStreakDays: number;
  /** All days with a visit, in a row or not. */
  daysHere: number;
  achievements: {
    completed: number;
    total: number;
    recent: Array<{ title: string; points: number; completedAt: string }>;
  };
  activity: {
    blocksPlaced: number;
    blocksMined: number;
    pixelsPainted: number;
    matchesPlayed: number;
    matchesWon: number;
    goalsScored: number;
    chatMessages: number;
    roomsVisited: number;
    tilesExplored: number;
    roomsOwned: number;
    billboardMinutes: number;
    mazeBestMs: number | null;
  };
  /** `null` when the payout service is not reachable or not configured. */
  earnings: WalletEarningsFromService | null;
  generatedAt: number;
};

const cache = new Map<string, { at: number; payload: PlayerStatsPayload }>();
const inFlight = new Map<string, Promise<PlayerStatsPayload>>();

function normalize(w: string): string {
  return String(w || "").replace(/\s+/g, "").toUpperCase();
}

async function buildPlayerStats(wallet: string): Promise<PlayerStatsPayload> {
  const points = totalPointsForWallet(wallet);
  const activity = getPlayerActivitySnapshot(wallet);
  const c = activity.counters;
  const allowance = peekDailyEarnRemaining({ wallet, achievementPoints: points });
  const recent = getPublicAchievementSummary(wallet, 3).recentHighlights;

  let earnings: WalletEarningsFromService | null = null;
  if (isPayoutServiceClientConfigured()) {
    try {
      const r = await fetchWalletEarningsFromService(wallet);
      if (r.ok) earnings = r.data;
    } catch {
      earnings = null;
    }
  }

  const memberCandidates = [activity.firstActivityAt, earnings?.firstSentAt ?? null].filter(
    (v): v is number => typeof v === "number" && v > 0
  );

  let identicon = "";
  try {
    identicon = await nimiqIdenticonDataUrl(wallet);
  } catch {
    identicon = "";
  }

  return {
    wallet,
    displayName: getEffectivePlayerDisplayName(wallet),
    identicon,
    memberSince: memberCandidates.length ? Math.min(...memberCandidates) : null,
    level: {
      level: allowance.level,
      points,
      intoLevel: points % POINTS_PER_LEVEL,
      perLevel: POINTS_PER_LEVEL,
    },
    today: {
      earnedLuna: allowance.spentLuna.toString(),
      allowanceLuna: allowance.ceilingLuna === null ? null : allowance.ceilingLuna.toString(),
    },
    ...getVisitDaysForWallet(wallet),
    achievements: {
      completed: activity.completedCount,
      total: activity.totalAchievements,
      recent: recent.map((h) => ({ title: h.title, points: h.points, completedAt: h.completedAt })),
    },
    activity: {
      blocksPlaced: c.blocks_placed ?? 0,
      blocksMined: c.blocks_mined ?? 0,
      pixelsPainted: c.pixels_painted ?? 0,
      matchesPlayed: c.matches_played ?? 0,
      matchesWon: c.matches_won ?? 0,
      goalsScored: c.field_goals_scored ?? 0,
      chatMessages: c.chat_messages_sent ?? 0,
      roomsVisited: activity.roomsVisited,
      tilesExplored: activity.tilesExplored,
      roomsOwned: listRoomsOwnedBy(wallet).length,
      billboardMinutes: Math.floor((c.billboard_dwell_ms ?? 0) / 60_000),
      mazeBestMs: getMazeBestMsForWallet(wallet),
    },
    earnings,
    generatedAt: Date.now(),
  };
}

export async function getPlayerStats(
  wallet: string,
  now: number = Date.now()
): Promise<PlayerStatsPayload> {
  const key = normalize(wallet);
  const hit = cache.get(key);
  if (hit && now - hit.at < PLAYER_STATS_CACHE_MS) return hit.payload;
  const pending = inFlight.get(key);
  if (pending) return pending;
  const p = buildPlayerStats(wallet)
    .then((payload) => {
      if (cache.size >= CACHE_MAX_WALLETS) {
        // Drop the oldest entries (Map keeps insertion order).
        for (const k of cache.keys()) {
          cache.delete(k);
          if (cache.size < CACHE_MAX_WALLETS * 0.9) break;
        }
      }
      cache.delete(key);
      cache.set(key, { at: Date.now(), payload });
      return payload;
    })
    .finally(() => inFlight.delete(key));
  inFlight.set(key, p);
  return p;
}

export function _resetPlayerStatsCacheForTests(): void {
  cache.clear();
  inFlight.clear();
}
