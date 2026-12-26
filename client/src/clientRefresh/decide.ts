/**
 * When may a page that runs an old build reload itself? Pure, so that every rule can be tested.
 * How it is wired: `index.ts`. What counts as "in the middle of something": `safety.ts`.
 */

/** A tab that was put away this long is not coming straight back. */
export const HIDDEN_MS = 30_000;
/** No key, click or tap for this long in a room. */
export const IDLE_MS = 2 * 60_000;
/** After this long without a quiet moment, reload anyway, with a warning first. */
export const MAX_WAIT_MS = 20 * 60_000;
export const WARNING_MS = 30_000;
/** Build mode or an open window that nobody has touched for this long is not in use any more. */
export const ENGAGED_STALE_MS = 10 * 60_000;
/** At the login screen: not between reaching for a button and pressing it. */
export const MENU_QUIET_MS = 1_500;

export type RefreshPlace = "menu" | "entering" | "room";

export type RefreshInput = {
  now: number;
  place: RefreshPlace;
  /** Something that must never be cut short: see `ReloadHold`. */
  held: boolean;
  /** Building, playing or in an open window: counts for as long as the player is active. */
  engaged: boolean;
  /** This tab already tried this build, or the player could not be brought back: only offer it. */
  offerOnly: boolean;
  /** Just changed room or reconnected: the screen is changing anyway. */
  moment: boolean;
  pendingSince: number;
  lastInputAt: number;
  hiddenSince: number | null;
  /** When the warning before a forced reload went up. */
  warnedAt: number | null;
};

export type RefreshStep = "wait" | "warn" | "reload";

export function nextRefreshStep(s: RefreshInput): RefreshStep {
  if (s.offerOnly || s.held || s.place === "entering") return "wait";
  const quietMs = s.now - s.lastInputAt;
  if (s.engaged && quietMs < ENGAGED_STALE_MS) return "wait";
  if (s.place === "menu") return quietMs >= MENU_QUIET_MS ? "reload" : "wait";
  if (s.moment || quietMs >= IDLE_MS) return "reload";
  if (s.hiddenSince !== null && s.now - s.hiddenSince >= HIDDEN_MS) return "reload";
  if (s.now - s.pendingSince < MAX_WAIT_MS) return "wait";
  return s.warnedAt !== null && s.now - s.warnedAt >= WARNING_MS ? "reload" : "warn";
}

/** The build named by `version.json`, or null for anything else (an error page, half a file). */
export function parseBuild(body: string): string | null {
  try {
    const build = (JSON.parse(body) as { build?: unknown } | null)?.build;
    return typeof build === "string" && /^[0-9a-f]{12}$/.test(build) ? build : null;
  } catch {
    return null;
  }
}

const TRIED_KEY = "nspace.refreshTried";
const TRIED_MAX = 10;
/** Reading `window.sessionStorage` can throw by itself, so it is passed as a function. */
type TabStorage = () => Pick<Storage, "getItem" | "setItem">;

function readTried(storage: ReturnType<TabStorage>): string[] {
  const list: unknown = JSON.parse(storage.getItem(TRIED_KEY) ?? "[]");
  return Array.isArray(list) ? list.filter((b): b is string => typeof b === "string") : [];
}

/**
 * One automatic reload for each build: a cache that still serves the old page must not make a
 * loop. Blocked storage counts as tried, because the next page could not know.
 */
export function wasTried(build: string, storage: TabStorage): boolean {
  try {
    const s = storage();
    const tried = readTried(s);
    s.setItem(TRIED_KEY, JSON.stringify(tried));
    return tried.includes(build);
  } catch {
    return true;
  }
}

/** @returns false when it could not be remembered. */
export function rememberTried(build: string, storage: TabStorage): boolean {
  try {
    const s = storage();
    const others = readTried(s).filter((b) => b !== build);
    s.setItem(TRIED_KEY, JSON.stringify([...others, build].slice(-TRIED_MAX)));
    return readTried(s).includes(build);
  } catch {
    return false;
  }
}
