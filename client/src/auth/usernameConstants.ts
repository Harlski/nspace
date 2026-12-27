/** Matches server `playerProfileStore` username rules. */
export const USERNAME_MIN_LEN = 1;
export const USERNAME_MAX_LEN = 12;
export const USERNAME_PROMPT_MAX_DEFERRALS = 5;

/** The one username with a space; the server gives it to one wallet only. */
const CREATOR_USERNAME = "the creator";

/** What the name field keeps while typing: letters and digits, and a space only on the way to the name above. */
export function cleanUsernameInput(s: string): string {
  return s && CREATOR_USERNAME.startsWith(s.toLowerCase()) ? s : s.replace(/[^a-zA-Z0-9]/g, "");
}

export function isValidUsernameCandidate(s: string): boolean {
  const t = s.trim();
  if (t.length < USERNAME_MIN_LEN || t.length > USERNAME_MAX_LEN) return false;
  if (t.toLowerCase() === CREATOR_USERNAME) return true;
  if (/^\[NPC\]/i.test(t)) return false;
  return /^[a-zA-Z0-9]+$/.test(t);
}
