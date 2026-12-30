/**
 * One window at a time: opening a window closes the one that was open, however it was opened (Bottom
 * Bar, menu, shortcut or another window). Each window calls `windowOpened` before it adds itself to
 * the back button, and `windowClosed` when it closes.
 *
 * Some belong together: a window opened `over` another keeps it open underneath, and closes with it.
 */
export type WindowId =
  | import("../connected/shared.js").WorldPanel
  | "profile"
  | "achievements"
  | "bag"
  | "forum"
  | "rooms"
  | "online"
  | "membership"
  | "patrons"
  | "sound"
  | "language"
  | "privacy"
  | "blocked"
  | "private-messages"
  | "links"
  | "gate"
  | "prefabs"
  | "prefab-save"
  | "sale-display"
  | "billboard"
  | "unlock-pad"
  | "teleporter"
  | "play-space"
  | "play-space-template"
  | "wallet"
  | "sign-in"
  | "country"
  | "leaderboard"
  | "shaper"
  | "checkout"
  | "gold"
  | "land"
  | "wilds"
  | "admin"
  | "sign";

type OpenWindow = { id: WindowId; close: () => void };

let stack: OpenWindow[] = [];
const listeners = new Set<() => void>();
const changed = (): void => listeners.forEach((fn) => fn());

export function windowOpened(id: WindowId, close: () => void, over?: WindowId): void {
  const others = stack.filter((w) => w.id !== id);
  const keep = over !== undefined && others.at(-1)?.id === over;
  // First the new state, so that the closing windows find themselves already gone.
  stack = keep ? [...others, { id, close }] : [{ id, close }];
  if (!keep) for (const w of others.reverse()) w.close();
  changed();
}

export function windowClosed(id: WindowId): void {
  const at = stack.findIndex((w) => w.id === id);
  if (at < 0) return;
  const above = stack.slice(at + 1);
  stack = stack.slice(0, at);
  for (const w of above.reverse()) w.close();
  changed();
}

export function closeWindows(): void {
  const all = stack;
  stack = [];
  for (const w of all.reverse()) w.close();
  if (all.length) changed();
}

/** The window in front. */
export const topWindow = (): WindowId | null => stack.at(-1)?.id ?? null;

export function onWindowsChanged(fn: () => void): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}
