/** Which blocks of a Space can turn to gold, and where temporary ones can stand (pure). */
import type { TerrainProps } from "../grid.js";
import { partsTiles, type LandRect } from "../land/rules.js";

export type SpotMap = {
  blocks: ReadonlyMap<string, TerrainProps>;
  /** Tiles anybody can walk on. A gate counts as closed. */
  walkable(x: number, z: number): boolean;
  /** Public ground that belongs to no Space: where everybody can come from. */
  path(x: number, z: number): boolean;
  /** Tiles that must stay as they are: signs, doors, where newcomers stand. */
  keepClear(x: number, z: number): boolean;
};

export type Spots = {
  /** Keys of blocks already there that players can reach the side of. */
  blocks: string[];
  /** Tiles where a temporary block closes nobody in. */
  free: Array<{ x: number; z: number }>;
  /** Keys of floor tiles players walk over that can turn solid gold and close nobody in. */
  paving: string[];
};

const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const AROUND = [...SIDES, [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
const at = (x: number, z: number): string => `${x},${z}`;

/** The block on the floor of a tile. Signposts and old saves use a key without a level. */
function floorKey(blocks: ReadonlyMap<string, TerrainProps>, x: number, z: number): string | null {
  const k = at(x, z);
  return blocks.has(k) ? k : blocks.has(`${k},0`) ? `${k},0` : null;
}

function canBeGold(p: TerrainProps): boolean {
  const q = p as TerrainProps & { claimable?: boolean; teleporter?: unknown; gate?: unknown; unlockPad?: unknown; saleDisplayId?: unknown };
  return !(p.ramp || q.claimable || q.teleporter || q.gate || q.unlockPad || q.saleDisplayId || p.die);
}

export function findSpots(parts: readonly LandRect[], map: SpotMap): Spots {
  const tiles = partsTiles(parts);
  const inside = new Set(tiles.map((t) => at(t.x, t.z)));

  // Everything players can walk to from outside, without leaving the Space again.
  const reach = new Set<string>();
  const queue: Array<{ x: number; z: number }> = [];
  for (const t of tiles) {
    if (!map.walkable(t.x, t.z)) continue;
    if (SIDES.some(([dx, dz]) => !inside.has(at(t.x + dx, t.z + dz)) && map.path(t.x + dx, t.z + dz))) {
      reach.add(at(t.x, t.z));
      queue.push(t);
    }
  }
  for (let t = queue.pop(); t; t = queue.pop()) {
    for (const [dx, dz] of SIDES) {
      const n = { x: t.x + dx, z: t.z + dz };
      const k = at(n.x, n.z);
      if (!inside.has(k) || reach.has(k) || !map.walkable(n.x, n.z)) continue;
      reach.add(k);
      queue.push(n);
    }
  }

  const blocks: string[] = [];
  for (const t of tiles) {
    const k = floorKey(map.blocks, t.x, t.z);
    if (!k || map.keepClear(t.x, t.z) || map.blocks.get(k)!.passable || !canBeGold(map.blocks.get(k)!)) continue;
    const standable = SIDES.some(([dx, dz]) => {
      const x = t.x + dx;
      const z = t.z + dz;
      return reach.has(at(x, z)) || (!inside.has(at(x, z)) && map.path(x, z));
    });
    if (standable) blocks.push(k);
  }

  // Every second tile in both directions, with open floor all round: whatever is put there,
  // the rows in between stay free, so nobody and nothing is ever closed in.
  const open = (x: number, z: number): boolean => {
    const k = floorKey(map.blocks, x, z);
    return reach.has(at(x, z)) && (k === null || !map.blocks.get(k)!.ramp);
  };
  const grids: Array<Array<{ x: number; z: number }>> = [[], [], [], []];
  for (const t of tiles) {
    if (!open(t.x, t.z) || map.keepClear(t.x, t.z)) continue;
    if (map.blocks.has(`${at(t.x, t.z)},1`) || map.blocks.has(`${at(t.x, t.z)},2`)) continue;
    const k = floorKey(map.blocks, t.x, t.z);
    if (k && !canBeGold(map.blocks.get(k)!)) continue;
    if (!AROUND.every(([dx, dz]) => open(t.x + dx, t.z + dz))) continue;
    grids[(t.x & 1) * 2 + (t.z & 1)]!.push(t);
  }
  const free: Spots["free"] = [];
  const paving: string[] = [];
  for (const t of grids.reduce((a, b) => (b.length > a.length ? b : a))) {
    const k = floorKey(map.blocks, t.x, t.z);
    if (k) paving.push(k);
    else free.push(t);
  }
  return { blocks, free, paving };
}
