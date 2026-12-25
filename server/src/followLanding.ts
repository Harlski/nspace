/**
 * Going to a player from the Online menu: arrive next to them, but never somewhere the
 * visitor could not have walked to (behind someone's locked gate or an Unlock Pad).
 */
export type Tile = { x: number; z: number };

/** Tiles looked at in all, so a visit in a huge room costs the game loop a few ms at most. */
export const FOLLOW_SEARCH_MAX_TILES = 10_000;
/** Shut in with no way out: how far from the player to look for a spot outside. */
export const FOLLOW_OUTSIDE_RADIUS = 10;

const STEPS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/** Tiles whose square ring around `c` is exactly `r` away, nearest to `c` first. */
function ring(c: Tile, r: number): Tile[] {
  if (r === 0) return [c];
  const out: Tile[] = [];
  for (let d = -r; d <= r; d++) {
    out.push({ x: c.x + d, z: c.z - r }, { x: c.x + d, z: c.z + r });
    if (Math.abs(d) < r) out.push({ x: c.x - r, z: c.z + d }, { x: c.x + r, z: c.z + d });
  }
  const far = (t: Tile): number => Math.hypot(t.x - c.x, t.z - c.z);
  return out.sort((a, b) => far(a) - far(b));
}

/**
 * The free tile nearest to `target` that connects to `entrance`, or null to use the room's
 * usual arrival tile. Areas too big to search are taken as open.
 */
export function pickFollowLanding(opts: {
  target: Tile;
  /** Where visitors normally arrive. */
  entrance: Tile;
  /** The visitor can walk over this floor tile. */
  canWalk: (x: number, z: number) => boolean;
  /** Nothing is built on this tile. */
  isClear: (x: number, z: number) => boolean;
}): Tile | null {
  const { target, canWalk, isClear } = opts;
  const key = (t: Tile): string => `${t.x},${t.z}`;
  // Someone may have built on the arrival tile itself: the floor beside it counts then.
  let entrance: Tile | undefined;
  for (let r = 0; r <= FOLLOW_OUTSIDE_RADIUS && !entrance; r++) {
    entrance = ring(opts.entrance, r).find((t) => canWalk(t.x, t.z));
  }
  if (!entrance) return null;
  const entranceKey = key(entrance);
  const seen = new Set<string>();

  /** Walk outward from `start`: the first free tile that is not the player's own, and whether the area is open. */
  const explore = (start: Tile): { landing: Tile | null; open: boolean } => {
    const queue: Tile[] = [start];
    seen.add(key(start));
    let landing: Tile | null = null;
    let open = false;
    for (let i = 0; i < queue.length; i++) {
      const at = queue[i]!;
      const own = at.x === target.x && at.z === target.z;
      if (!landing && !own && isClear(at.x, at.z)) landing = at;
      if (key(at) === entranceKey || seen.size >= FOLLOW_SEARCH_MAX_TILES) open = true;
      if (open && landing) break;
      if (seen.size >= FOLLOW_SEARCH_MAX_TILES) break;
      for (const [dx, dz] of STEPS) {
        const next = { x: at.x + dx, z: at.z + dz };
        if (seen.has(key(next)) || !canWalk(next.x, next.z)) continue;
        seen.add(key(next));
        queue.push(next);
      }
    }
    return { landing, open };
  };

  for (let r = 0; r <= FOLLOW_OUTSIDE_RADIUS; r++) {
    for (const start of ring(target, r)) {
      if (seen.size >= FOLLOW_SEARCH_MAX_TILES) return null;
      if (seen.has(key(start)) || !canWalk(start.x, start.z)) continue;
      const { landing, open } = explore(start);
      if (open && landing) return landing;
    }
  }
  return null;
}
