import { compareSemverDesc } from "../patchnotes/collectPatchnotes.js";

const SEEN_KEY = "nspace_updates_seen";
const OFF_KEY = "nspace_updates_splash_off";

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* private window: it may show again */
  }
}

/** The splash shows once for each release, until the player turns it off. */
export function shouldShowSplash(version: string): boolean {
  if (read(OFF_KEY) === "1") return false;
  const seen = read(SEEN_KEY);
  return !seen || compareSemverDesc(version, seen) < 0;
}

export function markUpdateSeen(version: string): void {
  const seen = read(SEEN_KEY);
  if (!seen || compareSemverDesc(version, seen) < 0) write(SEEN_KEY, version);
}

export function turnSplashOff(): void {
  write(OFF_KEY, "1");
}
