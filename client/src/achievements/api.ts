import { apiUrl } from "../net/apiBase.js";
import { answerLimit } from "../net/answerLimit.js";
import { createAccountMemory } from "../auth/accountMemory.js";
import { loadCachedSession } from "../auth/session.js";

export type AchievementProgress = {
  achievementId: string;
  title: string;
  description: string;
  category: string;
  categoryGroup?: string | null;
  points: number;
  completed: boolean;
  completedAt: string | null;
  progress: number;
  threshold: number;
  rewardSku: string | null;
  rewardDisplayName: string | null;
  rewardPresetId: string | null;
  sortOrder: number;
  availability?: "complete" | "in_progress" | "temporarily_unavailable";
};

export type AchievementMeResponse = {
  totalPoints: number;
  achievements: AchievementProgress[];
  telescopeUnlocked?: boolean;
};

export type AchievementHighlight = {
  achievementId: string;
  title: string;
  points: number;
  completedAt: string;
};

export type AchievementUnlockMessage = {
  achievementId: string;
  title: string;
  description: string;
  points: number;
  rewardSku: string | null;
  rewardDisplayName: string | null;
  totalPoints: number;
};

const ACHIEVEMENTS_SESSION_CACHE_MS = 60_000;

const memory = createAccountMemory(async (token): Promise<AchievementMeResponse> => {
  const r = await fetch(apiUrl("/api/achievements/me"), {
    headers: { authorization: `Bearer ${token}` },
    signal: answerLimit(),
  });
  if (!r.ok) throw new Error(`achievements_${r.status}`);
  return (await r.json()) as AchievementMeResponse;
});

function sessionToken(): string | null {
  return loadCachedSession()?.token ?? null;
}

/** The server said that something changed: `change` puts it into the list we remember. */
export function achievementsChanged(
  change: (known: AchievementMeResponse) => AchievementMeResponse
): void {
  memory.changed(change);
}

/** What {@link fetchMyAchievements} last got for this account, however old. */
export function lastKnownAchievements(): AchievementMeResponse | null {
  return memory.known(sessionToken())?.data ?? null;
}

export async function fetchMyAchievements(opts?: {
  force?: boolean;
}): Promise<AchievementMeResponse | null> {
  const token = sessionToken();
  if (!token) return null;
  return memory.get(token, opts?.force ? 0 : ACHIEVEMENTS_SESSION_CACHE_MS).catch(() => null);
}
