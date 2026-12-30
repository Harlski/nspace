/** How far a guest got in each game. Only this browser knows: nothing of theirs is on a board, or on the server. */
const KEY = "nspace_guest_bests_v1";

export function guestBests(): Record<string, number> {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? "null") as unknown;
    if (all && typeof all === "object") return Object.fromEntries(Object.entries(all).filter((e): e is [string, number] => Number.isSafeInteger(e[1]) && (e[1] as number) > 0));
  } catch {
    /* No storage, or something else in it. */
  }
  return {};
}

/** True when it is their best so far, and is kept. */
export function keepGuestBest(game: string, points: number): boolean {
  const all = guestBests();
  if (!Number.isSafeInteger(points) || points <= (all[game] ?? 0)) return false;
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...all, [game]: points }));
  } catch {
    /* Then it is gone with the page. */
  }
  return true;
}
