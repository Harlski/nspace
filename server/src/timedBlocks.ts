import { ChunkIndexedMap } from "./chunkIndexedMap.js";
import type { TerrainProps } from "./grid.js";

const known = new WeakMap<ReadonlyMap<string, TerrainProps>, { version: number; keys: string[] }>();

/**
 * Keys of the blocks that change by themselves when their time comes, in the order of the map:
 * mined ones waiting to come back, and open gates. The room is only searched after an edit.
 */
export function timedBlockKeys(placed: ReadonlyMap<string, TerrainProps>): readonly string[] {
  const version = placed instanceof ChunkIndexedMap ? placed.version : NaN;
  const hit = known.get(placed);
  if (hit?.version === version) return hit.keys;
  const keys: string[] = [];
  for (const [k, p] of placed) {
    if ((p.claimable && p.active === false) || p.gateOpen) keys.push(k);
  }
  known.set(placed, { version, keys });
  return keys;
}
