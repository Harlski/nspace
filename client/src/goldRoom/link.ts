/** `/gift` opens the gift window and `/gold` goes to the gold room, also when signing in comes first. */
const KEY = "nspace_gold_link";

export type GoldLink = "gift" | "gold";

/** Call at start-up. Remembers the link and leaves a clean address behind. */
export function noteGoldLink(pathname: string): void {
  const m = /^\/(gift|gold)\/?$/.exec(pathname);
  if (!m) return;
  try {
    sessionStorage.setItem(KEY, m[1]!);
  } catch {
    // Private mode: the game simply starts as usual.
  }
  history.replaceState(null, "", `/${location.search}`);
}

export function takeGoldLink(): GoldLink | null {
  try {
    const v = sessionStorage.getItem(KEY);
    if (v) sessionStorage.removeItem(KEY);
    return v === "gift" || v === "gold" ? v : null;
  } catch {
    return null;
  }
}
