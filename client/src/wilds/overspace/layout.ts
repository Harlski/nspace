/** The Overspace island. Mirrors `server/src/wilds/overspace.ts` (compared in overspace.test.ts). */
export type Tile = { x: number; z: number };

export const OVERSPACE_ROOM_ID = "dev-wilds-overspace";

export function isOverspaceRoomId(roomId: string | null | undefined): boolean {
  return roomId === OVERSPACE_ROOM_ID;
}

/** Where the portal stands. */
export const PORTAL: Tile = { x: 4, z: 1 };
/** Where the first player to arrive stands. */
export const SPAWN: Tile = { x: -2, z: -2 };
/** Tiles taken by scenery; each look puts its own things there. */
export const SCENERY: readonly Tile[] = [
  { x: 0, z: -5 },
  { x: 4, z: -3 },
  { x: 1, z: 4 },
  { x: -4, z: 3 },
  { x: 0, z: 1 },
];

const ISLAND_R2 = 25;
const REACH = Math.floor(Math.sqrt(ISLAND_R2));

export function onIsland(x: number, z: number): boolean {
  return x * x + z * z <= ISLAND_R2;
}

export const ISLAND: readonly Tile[] = (() => {
  const out: Tile[] = [];
  for (let x = -REACH; x <= REACH; x++) for (let z = -REACH; z <= REACH; z++) if (onIsland(x, z)) out.push({ x, z });
  return out;
})();

/** Tiles with open air next to them. */
export const RIM: readonly Tile[] = ISLAND.filter(
  ({ x, z }) => !onIsland(x + 1, z) || !onIsland(x - 1, z) || !onIsland(x, z + 1) || !onIsland(x, z - 1)
);
