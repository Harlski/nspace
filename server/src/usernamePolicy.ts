import { BEAT_THE_CREATOR_WALLET } from "./achievementDefinitions.js";
import { isProfane } from "./profanityFilter.js";

export const USERNAME_MIN_LEN = 1;
export const USERNAME_MAX_LEN = 12;

/** Exact-match reserved names (lowercase). Impersonation / staff labels. */
const RESTRICTED_USERNAMES = new Set([
  "admin",
  "administrator",
  "dev",
  "developer",
  "helpdesk",
  "mod",
  "moderator",
  "nimiq",
  "nimiqspace",
  "nspace",
  "npc",
  "official",
  "owner",
  "staff",
  "support",
  "system",
]);

const compact = (s: string): string => s.replace(/\s+/g, "").toUpperCase();

/** The one username with a space. It belongs to one wallet, and nobody else gets it in any spelling. */
export const CREATOR_USERNAME = "The Creator";
const isCreatorName = (s: string): boolean => compact(s) === compact(CREATOR_USERNAME);

/** The name to save for what was typed: trimmed, and the Creator's always spelled the same. */
export function canonicalUsername(raw: string): string {
  const t = String(raw ?? "").trim();
  return isCreatorName(t) ? CREATOR_USERNAME : t;
}

export type UsernamePolicyError =
  | "invalid_username"
  | "username_profanity"
  | "username_restricted";

function isValidUsernameFormat(s: string): boolean {
  if (s.length < USERNAME_MIN_LEN || s.length > USERNAME_MAX_LEN) return false;
  if (/^\[NPC\]/i.test(s)) return false;
  return /^[a-zA-Z0-9]+$/.test(s);
}

/** Returns a policy error code, or null when the candidate is allowed. */
export function usernameAssignmentError(raw: string, wallet = ""): UsernamePolicyError | null {
  const next = String(raw ?? "").trim();
  if (isCreatorName(next)) return compact(wallet) === compact(BEAT_THE_CREATOR_WALLET) ? null : "username_restricted";
  if (!isValidUsernameFormat(next)) return "invalid_username";
  const lower = next.toLowerCase();
  if (RESTRICTED_USERNAMES.has(lower)) return "username_restricted";
  if (isProfane(next)) return "username_profanity";
  return null;
}
