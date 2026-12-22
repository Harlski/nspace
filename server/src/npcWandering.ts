import { getBuiltinRoomIsPublic } from "./builtinRoomNames.js";
import { getDynamicRoomListingMeta } from "./roomRegistry.js";
import { CANVAS_ROOM_ID, CHAMBER_ROOM_ID, HUB_ROOM_ID, isClosedPublicRoomsHall, normalizeRoomId, type RoomBounds } from "./roomLayouts.js";
import { PUBLIC_DIRECTORY_ROOM_ID } from "./publicDirectory.js";

const socialRooms = new Set([HUB_ROOM_ID, CHAMBER_ROOM_ID, CANVAS_ROOM_ID, PUBLIC_DIRECTORY_ROOM_ID]);

/** Being listed in the directory alone never opts a player-owned room in. */
export function allowsWanderers(roomId: string): boolean {
  const id = normalizeRoomId(roomId);
  if (isClosedPublicRoomsHall(id)) return false;
  if (socialRooms.has(id)) return getBuiltinRoomIsPublic(id);
  const room = getDynamicRoomListingMeta(id);
  return !!room && room.isOfficial && room.isPublic && room.ownerAddress === null;
}

export type Tile = { x: number; z: number };
type CanStand = (x: number, z: number) => boolean;
type Random = () => number;
const directions = [
  [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1],
] as const;
const turns = [0, 1, -1, 2, -2, 3, -3, 4];
export const NPC_REST_MS = 10_000;

export function pickNpcSpawn(bounds: RoomBounds, canStand: CanStand, random: Random): Tile | null {
  // Never fall back to a full room scan when a room is heavily built up.
  for (let i = 0; i < 48; i++) {
    const x = bounds.minX + Math.floor(random() * (bounds.maxX - bounds.minX + 1));
    const z = bounds.minZ + Math.floor(random() * (bounds.maxZ - bounds.minZ + 1));
    if (canStand(x, z)) return { x, z };
  }
  return null;
}

export function canStep(from: Tile, to: Tile, canStand: CanStand): boolean {
  if (!canStand(to.x, to.z)) return false;
  return from.x === to.x || from.z === to.z ||
    (canStand(from.x, to.z) && canStand(to.x, from.z));
}

/** Prefer forward motion, turn around obstacles, and rest at a dead end.
 * At most 5 × 8 candidate tiles regardless of the size of the room. */
export function planWander(start: Tile, canStand: CanStand, random: Random): Tile[] {
  const route: Tile[] = [];
  let from = start;
  let heading = Math.floor(random() * 8);
  for (let step = 0; step < 5; step++) {
    const side = random() < 0.5 ? -1 : 1;
    if (step && random() < 0.25) heading += side;
    let next: Tile | undefined;
    for (const turn of turns) {
      const direction = (heading + side * turn + 8) % 8;
      const [dx, dz] = directions[direction]!;
      const x = from.x + dx;
      const z = from.z + dz;
      if (x === start.x && z === start.z) continue;
      if (route.some(p => p.x === x && p.z === z)) continue;
      const candidate = { x, z };
      if (!canStep(from, candidate, canStand)) continue;
      next = candidate;
      heading = direction;
      break;
    }
    if (!next) break;
    route.push(next);
    from = next;
  }
  return route;
}

type Pose = Tile & { vx: number; vz: number };
export type Wanderer<P extends Pose> = {
  player: P;
  origin: Tile;
  path: Tile[];
  idleUntil: number;
  nextChatTime: number;
};

/** Recheck the active segment against live builds. A newly blocked crossing
 * returns the avatar to the last tile centre instead of clipping through it. */
export function advanceWanderer(
  bot: Wanderer<Pose>, now: number, dt: number, speed: number, canStand: CanStand,
): boolean {
  const next = bot.path[0];
  if (!next) return false;
  const p = bot.player;
  if (!canStep(bot.origin, next, canStand)) {
    p.x = bot.origin.x;
    p.z = bot.origin.z;
    bot.path.length = 0;
  } else {
    const distance = Math.hypot(next.x - p.x, next.z - p.z);
    if (distance > speed * dt) {
      p.vx = (next.x - p.x) * speed / distance;
      p.vz = (next.z - p.z) * speed / distance;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      return true;
    }
    p.x = next.x;
    p.z = next.z;
    bot.origin = next;
    bot.path.shift();
  }
  if (!bot.path.length) {
    p.vx = 0;
    p.vz = 0;
    bot.idleUntil = now + NPC_REST_MS;
  }
  return true;
}
