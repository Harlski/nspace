import { tileKey } from "./grid.js";

type Tile = { x: number; z: number };

/** Steps from the usual tile: room for a crowd also beside a wall, and 144 tiles to look at in the worst case. */
export const ARRIVAL_MAX_STEPS = 8;

const STEPS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/**
 * Where somebody arrives: the room's usual tile, or the nearest free one if a player stands there,
 * so people who arrive one after another see each other. Only tiles that are a short walk over open
 * floor away count, so nobody lands behind a wall or a gate. With all of them taken: the usual tile.
 */
export function pickArrivalTile(
  usual: Tile,
  isOpen: (x: number, z: number) => boolean,
  isTaken: (x: number, z: number) => boolean
): Tile {
  if (!isTaken(usual.x, usual.z)) return usual;
  const seen = new Set([tileKey(usual.x, usual.z)]);
  let edge = [usual];
  for (let step = 0; step < ARRIVAL_MAX_STEPS; step++) {
    const next: Tile[] = [];
    for (const at of edge) {
      for (const [dx, dz] of STEPS) {
        const t = { x: at.x + dx, z: at.z + dz };
        const key = tileKey(t.x, t.z);
        if (seen.has(key)) continue;
        seen.add(key);
        if (!isOpen(t.x, t.z)) continue;
        if (!isTaken(t.x, t.z)) return t;
        next.push(t);
      }
    }
    edge = next;
  }
  return usual;
}
