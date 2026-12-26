/**
 * Set before leaving for another mini-app in the same WebView, and before the page reloads into a
 * new build; consumed on next Nimiq Space load.
 */
const STORAGE_KEY = "nspace_game_return_resume_v1";

/** How long after leaving we still auto-enter the game (server resume window is 10 min). */
const AUTO_RESUME_MAX_AGE_MS = 10 * 60 * 1000;

type ResumeMarker = { at: number; address?: string };

function readMarker(): ResumeMarker | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const o = JSON.parse(raw) as ResumeMarker;
    if (!o || typeof o.at !== "number" || !Number.isFinite(o.at)) return null;
    return o;
  } catch {
    return null;
  }
}

/**
 * Call immediately before leaving the page. `address`: who to come back as, for a browser that
 * remembers more than one account (default: the last one used).
 */
export function markGameReturnResume(address?: string): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ at: Date.now(), address }));
  } catch {
    /* ignore quota / private mode */
  }
}

/**
 * Set when the player left the game recently and should skip the login menu.
 * Clears the marker when consumed.
 */
export function consumeGameReturnResume(): { address?: string } | null {
  const m = readMarker();
  if (!m) return null;
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
  if (Date.now() - m.at > AUTO_RESUME_MAX_AGE_MS) return null;
  return typeof m.address === "string" ? { address: m.address } : {};
}
