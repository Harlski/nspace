/** The Patrons as the board and its window show them, kept fresh while something shows them. */
import { apiUrl } from "../net/apiBase.js";

export type Patron = { name: string; wallet: string };

const FRESH_MS = 30_000;

let patrons: readonly Patron[] | null = null;
let askedAt = -Infinity;
let asking: Promise<void> | null = null;

async function ask(): Promise<void> {
  askedAt = performance.now();
  try {
    const r = await fetch(apiUrl("/api/membership/patrons"));
    if (r.ok) patrons = ((await r.json()) as { patrons: Patron[] }).patrons;
  } catch {
    /* keep what is shown; the next look asks again */
  }
}

export function refreshPatrons(): Promise<void> {
  return (asking ??= ask().finally(() => (asking = null)));
}

/** Null until the first answer. Asks again by itself when the list is getting old. */
export function currentPatrons(): readonly Patron[] | null {
  if (performance.now() - askedAt > FRESH_MS) void refreshPatrons();
  return patrons;
}
