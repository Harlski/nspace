import { compareSemverDesc } from "../patchnotes/collectPatchnotes.js";

const SEEN_KEY = "nspace_updates_seen";
const OFF_KEY = "nspace_updates_splash_off";

/** Where storage is blocked, what was seen counts until the page closes. */
const unsaved = new Map<string, string>();
const seenListeners = new Set<() => void>();

function read(key: string): string | null {
  try {
    return localStorage.getItem(key) ?? unsaved.get(key) ?? null;
  } catch {
    return unsaved.get(key) ?? null;
  }
}
function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    unsaved.set(key, value);
  }
}

/** Newer than anything this player has seen. Also true with the splash turned off: the forum's dot depends on it. */
export function isUpdateNew(version: string): boolean {
  const seen = read(SEEN_KEY);
  return !seen || compareSemverDesc(version, seen) < 0;
}

/** The splash shows once for each release, until the player turns it off. */
export function shouldShowSplash(version: string): boolean {
  return read(OFF_KEY) !== "1" && isUpdateNew(version);
}

export function markUpdateSeen(version: string): void {
  if (!isUpdateNew(version)) return;
  write(SEEN_KEY, version);
  for (const fn of seenListeners) fn();
}

/** Returns the way to stop listening. */
export function onUpdateSeen(fn: () => void): () => void {
  seenListeners.add(fn);
  return () => void seenListeners.delete(fn);
}

export function turnSplashOff(): void {
  write(OFF_KEY, "1");
}
