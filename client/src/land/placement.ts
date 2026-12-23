/** Aiming a purchase. Pure. */
import {
  LAND_GAP,
  LAND_MAX,
  LAND_MIN,
  fitRoom,
  rectDepth,
  rectFrom,
  rectWidth,
  tilesToParts,
  type LandGrid,
  type LandProblem,
  type LandRect,
  type LandTile,
} from "./rules.js";

/**
 * `area` is what the buyer points at, `tiles` the part of it they would get. `growId` is the zone
 * it extends (0: a new one) and `joins` the buyer's other zones that become part of that one.
 */
export type LandSpot = {
  area: LandRect;
  tiles: LandTile[];
  problem: LandProblem | "no_room" | null;
  growId: number;
  joins: number[];
};

/** Id and tiles of a zone. */
export type LandPlot = { id: number; parts: readonly LandRect[] };

export type LandAim = {
  at: LandTile;
  w: number;
  h: number;
  /** The buyer's zones when extending whichever is pointed at, or null for a new zone. */
  extend: readonly LandPlot[] | null;
  /** Only a spot where every tile is free will do. */
  whole: boolean;
  /** How many tiles the selection may move to find one. */
  reach: number;
};

/** Far enough to find free land from anywhere on the map. */
export const REACH_ANYWHERE = LAND_MAX - LAND_MIN;

/** Tiles between two rectangles: 0 when they touch or overlap. */
function gapBetween(a: LandRect, b: LandRect): number {
  return Math.max(0, a.minX - b.maxX - 1, b.minX - a.maxX - 1, a.minZ - b.maxZ - 1, b.minZ - a.maxZ - 1);
}

/** Whether only a path lies between these tiles and one of the zones. */
export function besideZone(tiles: readonly LandTile[], zones: readonly LandPlot[]): boolean {
  const parts = tilesToParts(tiles);
  return zones.some((z) => z.parts.some((p) => parts.some((q) => gapBetween(p, q) <= LAND_GAP)));
}

/** What `area` adds to the zone it touches, trying the one closest to the pointer first. */
function growSpot(grid: LandGrid, area: LandRect, at: LandTile, zones: readonly LandPlot[]): LandSpot {
  const point = rectFrom(at.x, at.z, 1, 1);
  const away = (z: LandPlot): number => Math.min(...z.parts.map((p) => gapBetween(p, point)));
  const near = zones
    .filter((z) => z.parts.some((p) => gapBetween(p, area) === 0))
    .sort((a, b) => away(a) - away(b));
  const mine = zones.map((z) => z.id);
  let first: LandSpot | null = null;
  for (const z of near) {
    const spot = { area, growId: z.id, ...grid.quote(area, z.id, mine) };
    if (!spot.problem) return spot;
    first ??= spot;
  }
  return first ?? { area, tiles: [], problem: "not_touching", growId: 0, joins: [] };
}

/**
 * The selection centred on `at`. When it would get nothing for want of a path beside it (or is
 * not all free and has to be), the closest one within reach that works.
 */
export function aimLand(grid: LandGrid, a: LandAim): LandSpot {
  const x0 = a.at.x - Math.floor((a.w - 1) / 2);
  const z0 = a.at.z - Math.floor((a.h - 1) / 2);
  const look = (dx: number, dz: number): LandSpot => {
    const area = rectFrom(x0 + dx, z0 + dz, a.w, a.h);
    if (a.extend) return growSpot(grid, area, a.at, a.extend);
    const spot = { area, growId: 0, ...grid.quote(area) };
    if (!spot.problem && a.whole && spot.tiles.length < rectWidth(area) * rectDepth(area)) return { ...spot, problem: "no_room" };
    return spot;
  };
  const wanted = look(0, 0);
  if (wanted.problem !== "not_connected" && !a.whole) return wanted;
  if (!wanted.problem) return wanted;
  for (let r = 1; r <= a.reach; r++) {
    let best: LandSpot | null = null;
    let bestD = Infinity;
    // Only the outline of the square at distance r; everything inside was tried already.
    for (let d = -r; d <= r; d++) {
      for (const [dx, dz] of [[d, -r], [d, r], [-r, d], [r, d]] as const) {
        const far = dx * dx + dz * dz;
        if (far >= bestD) continue;
        const spot = look(dx, dz);
        if (spot.problem) continue;
        best = spot;
        bestD = far;
      }
    }
    if (best) return best;
  }
  return wanted;
}

/** Where a room lands when its middle is held at `at`: its area, and whether all of it is on one of these zones. */
export type RoomSpot = { area: LandRect; ok: boolean };

/** How far outside a zone the pointer may be and still mean the edge of it. */
const ROOM_SNAP_TILES = 8;

/** The closest place on the owner's land where the whole room fits, or right at `at` when that is far off. */
export function aimRoom(zones: readonly LandPlot[], at: LandTile, w: number, h: number, reach = Math.ceil(Math.max(w, h) / 2) + ROOM_SNAP_TILES): RoomSpot {
  const want = { x: at.x - Math.floor((w - 1) / 2), z: at.z - Math.floor((h - 1) / 2) };
  let best: LandTile | null = null;
  let bestD = Infinity;
  for (const z of zones) {
    const spot = fitRoom(z.parts, w, h, want);
    const d = spot ? Math.max(Math.abs(spot.x - want.x), Math.abs(spot.z - want.z)) : Infinity;
    if (d < bestD) [best, bestD] = [spot, d];
  }
  const ok = best !== null && bestD <= reach;
  const corner = ok ? best! : want;
  return { area: rectFrom(corner.x, corner.z, w, h), ok };
}
