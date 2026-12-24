/**
 * Teleport arrivals: when the room you arrive in has a door or teleporter back to the room you
 * left, you arrive standing on it, so a round trip never makes you walk back to the portal.
 */
export type Tile = { x: number; z: number };
export type ReturnDoor = Tile & { targetRoomId: string };
export type ReturnTeleporter = Tile & { targetRoomId: string; targetX: number; targetZ: number };

/**
 * In a player's room the landing tile is the author's choice (the start of a course, say). A
 * way back this close to it still counts as "the other side"; one further off does not.
 */
export const AUTHORED_LANDING_SLACK = 3;

const cheb = (a: Tile, b: Tile): number => Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));

/**
 * The tile to arrive on, or null to keep `landing`.
 * Order: a built-in door back, a teleporter aimed at the very tile you left, then the
 * teleporter back that is nearest to `landing`.
 */
export function pickReturnTile(opts: {
  fromRoomId: string;
  from: Tile;
  landing: Tile;
  /** True where `landing` was picked by the room's author. */
  authoredLanding: boolean;
  doors: readonly ReturnDoor[];
  teleporters: readonly ReturnTeleporter[];
  canStandOn: (tile: Tile) => boolean;
}): Tile | null {
  const { fromRoomId, from, landing } = opts;
  const usable = (t: { targetRoomId: string } & Tile): boolean =>
    t.targetRoomId === fromRoomId && opts.canStandOn(t);
  const door = opts.doors.find(usable);
  if (door) return { x: door.x, z: door.z };
  const back = opts.teleporters.filter(usable);
  const paired = back.find((t) => t.targetX === from.x && t.targetZ === from.z);
  if (paired) return { x: paired.x, z: paired.z };
  let best: ReturnTeleporter | null = null;
  for (const t of back) {
    if (opts.authoredLanding && cheb(t, landing) > AUTHORED_LANDING_SLACK) continue;
    if (!best || cheb(t, landing) < cheb(best, landing)) best = t;
  }
  return best ? { x: best.x, z: best.z } : null;
}
