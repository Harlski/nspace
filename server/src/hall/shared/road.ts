/** The Long Run: when a tile of the road holds. The server and the client have the same file (`hallShared.test.ts`). */
import type { Tile, Track } from "./hops.js";

export const PLAIN = 0;
/** Falls a moment after somebody lands on it. */
export const CRACKED = 1;
/** Comes and goes. */
export const BLINKS = 2;
/** Like a plain one: here the road waits a moment. */
export const ISLAND = 3;
/** `falls`: when it lets go, 0 as long as that is not decided. `turn`: where a tile that blinks is in its turn. */
export type RoadTile = Tile & { kind: number; falls: number; turn: number };

/** How long a cracked tile holds. With others somebody else may have cracked it, and it has to be seen in time. */
export const holdsMs = (together: boolean): number => (together ? 1000 : 650);
/** With others a cracked tile grows again so long after it fell, or nobody could come after whoever was first. */
export const REGROWS_MS = 1000;
/** A tile that falls shakes for so long before. */
export const SHAKES_MS = 900;
const TURN_MS = 2400;
const THERE_MS = 1560;
/** It is there for so long, or it comes back in so long (then below 0). */
export function blinkLeft(turn: number, t: number): number {
  const at = (((t + turn) % TURN_MS) + TURN_MS) % TURN_MS;
  return at < THERE_MS ? THERE_MS - at : at - TURN_MS;
}

export function holds(tile: RoadTile | undefined, t: number): boolean {
  if (!tile || (tile.falls > 0 && tile.falls <= t)) return false;
  return tile.kind !== BLINKS || blinkLeft(tile.turn, t) > 0;
}

/** Nobody steps on a tile that would be gone before they can go on. The next press or the next moment does it. */
const STAYS_MS = 300;
const carries = (tile: RoadTile | undefined, lands: number): boolean => holds(tile, lands) && (tile!.kind !== BLINKS || blinkLeft(tile!.turn, lands) >= STAYS_MS);

/** There is something under them. In the air nothing can go wrong: what counts is where they land. */
export function carried(at: (x: number, z: number) => RoadTile | undefined, track: Track, t: number): boolean {
  const { to, p } = track.pose(t);
  return p < 1 || holds(at(to.x, to.z), t);
}

/** Over a gap of one tile they jump by themselves. */
export const STEP_MS = 145;
export const JUMP_MS = 250;
export function leads(at: (x: number, z: number) => RoadTile | undefined, from: Tile, way: Tile, starts: number): (Tile & { ms: number }) | null {
  const near = { x: from.x + way.x, z: from.z + way.z };
  if (carries(at(near.x, near.z), starts + STEP_MS)) return { ...near, ms: STEP_MS };
  const far = { x: near.x + way.x, z: near.z + way.z };
  return carries(at(far.x, far.z), starts + JUMP_MS) ? { ...far, ms: JUMP_MS } : null;
}

export const packRoad = (tiles: Iterable<RoadTile>): number[] => [...tiles].flatMap((k) => [k.x, k.z, k.kind, k.falls, k.turn]);
export function unpackRoad(packed: readonly number[]): RoadTile[] {
  const out: RoadTile[] = [];
  for (let i = 0; i + 4 < packed.length; i += 5) out.push({ x: packed[i]!, z: packed[i + 1]!, kind: packed[i + 2]!, falls: packed[i + 3]!, turn: packed[i + 4]! });
  return out;
}
