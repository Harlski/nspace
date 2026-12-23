/**
 * Walks started from the minimap. The player points at a rough spot, often in a
 * part of the room their client has not loaded, so the tile may be a wall, a
 * closed building or empty sky. The server walks them as close as it can get.
 */

/** How far from the picked spot (tiles) to look for somewhere to stand. */
export const MAP_WALK_MAX_RADIUS = 40;
/** After a spot turns out to be closed off, look this much further out. */
const CLOSED_OFF_STEP = 4;
/** Stop trying further spots once this much time went into the search. */
const SEARCH_BUDGET_MS = 40;

/** Nearest tile to (x, z) for which `route` finds a way, trying closest spots first. */
export function findMapWalk<T>(
  x: number,
  z: number,
  walkable: (x: number, z: number) => boolean,
  route: (x: number, z: number) => T | null,
  nowMs: () => number = () => performance.now()
): { x: number; z: number; route: T } | null {
  const startedAt = nowMs();
  let r = 0;
  while (r <= MAP_WALK_MAX_RADIUS) {
    const spot = nearestOnRing(x, z, r, walkable);
    if (!spot) {
      r++;
      continue;
    }
    const found = route(spot.x, spot.z);
    if (found) return { ...spot, route: found };
    if (nowMs() - startedAt > SEARCH_BUDGET_MS) return null;
    r += CLOSED_OFF_STEP;
  }
  return null;
}

function nearestOnRing(
  x: number,
  z: number,
  r: number,
  walkable: (x: number, z: number) => boolean
): { x: number; z: number } | null {
  let best: { x: number; z: number } | null = null;
  let bestD = Infinity;
  const consider = (dx: number, dz: number): void => {
    const d = dx * dx + dz * dz;
    if (d >= bestD || !walkable(x + dx, z + dz)) return;
    bestD = d;
    best = { x: x + dx, z: z + dz };
  };
  for (let i = -r; i <= r; i++) {
    consider(i, -r);
    consider(i, r);
    consider(-r, i);
    consider(r, i);
  }
  return best;
}
