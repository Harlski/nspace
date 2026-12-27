/** The knockout, kept for this tab: phones like to throw a page away and load it again. */
import type { Knockout } from "./story.js";

const KEY = "nspace_wildsKnockout";

type Saved = { address: string; knockout: Knockout };

export function keepKnockout(address: string, knockout: Knockout): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ address, knockout } satisfies Saved));
  } catch {
    /* storage optional */
  }
}

/** What happened to `address`; somebody else may have logged in since. */
export function recallKnockout(address: string): Knockout | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Saved | null;
    return saved?.address === address ? saved.knockout : null;
  } catch {
    return null;
  }
}

export function forgetKnockout(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* storage optional */
  }
}
