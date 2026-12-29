/**
 * Where every island lies on the world map, and the camera over it. No drawing and no DOM here.
 *
 * The map is made of flowers: a middle island with six around it. The core rooms are the flower in
 * the middle, and rings of other flowers (the regions) lie around it. A room's `slot` comes from the
 * server and never changes, so an island stays where people learned to find it.
 */
import type { AtlasRoom } from "./atlasTypes.js";

export type Point = { x: number; y: number };
export type Box = { minX: number; minY: number; maxX: number; maxY: number };
export type Camera = Point & { scale: number };
export type Place = Point & { region: number };
/** Region 0 is the core. */
export const CORE_REGION = 0;

/** Distance between neighbouring islands, in map units (screen pixels at scale 1). */
export const CELL = 190;
/** The map lies flat like the rooms do: everything is seen at an angle. */
const TILT = 0.72;
const REGION_STEP = 3.45;
const PETALS = 7;

/** Fixed places of the core rooms, the Hub in the middle. */
const CORE_ORDER = ["chamber", "hub", "directory", "canvas", "pixel", "field", "land"];

/** Unit steps of the six directions on a hex grid. */
const HEX: readonly Point[] = [0, 1, 2, 3, 4, 5].map((i) => ({
  x: Math.cos((i * Math.PI) / 3 - Math.PI / 6),
  y: Math.sin((i * Math.PI) / 3 - Math.PI / 6),
}));

/** Position `i` on ring `ring` of a hex grid with steps of 1. */
function onRing(ring: number, i: number): Point {
  const side = Math.floor(i / ring) % 6;
  const along = i % ring;
  const corner = HEX[side]!;
  const step = HEX[(side + 2) % 6]!;
  return { x: corner.x * ring + step.x * along, y: corner.y * ring + step.y * along };
}

/** A steady number from 0 to 1 for a name, for small differences that look natural. */
export function steady(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

const petal = (spot: number): Point => (spot === 0 ? { x: 0, y: 0 } : HEX[(spot - 1) % 6]!);

export function placeOf(room: Pick<AtlasRoom, "id" | "slot">): Place {
  let at: Point;
  let region = CORE_REGION;
  if (room.slot === null) {
    const spot = CORE_ORDER.indexOf(room.id);
    at = spot >= 0 ? petal(spot) : onRing(2, Math.floor(steady(room.id) * 12));
  } else {
    // Filled in turns, so that a young world already lies around the whole core.
    let ring = 1;
    let slot = Math.max(0, Math.floor(room.slot));
    let before = 0;
    while (slot >= ring * 6 * PETALS) {
      slot -= ring * 6 * PETALS;
      before += ring * 6;
      ring++;
    }
    const n = ring * 6;
    // Not next to each other but across: 0, 2, 4, 1, 3, 5.
    const turn = slot % n;
    const half = Math.ceil(n / 2);
    const which = turn < half ? turn * 2 : (turn - half) * 2 + 1;
    const spot = Math.floor(slot / n);
    const middle = onRing(ring, which);
    const p = petal(spot);
    const lean = (steady(`${room.slot}x`) - 0.5) * 0.24;
    const sway = (steady(`${room.slot}y`) - 0.5) * 0.24;
    at = { x: middle.x * REGION_STEP + p.x + lean, y: middle.y * REGION_STEP + p.y + sway };
    region = 1 + before + which;
  }
  return { x: at.x * CELL, y: at.y * CELL * TILT, region };
}

/** How wide an island is drawn. A large room is larger, but a small one is never lost. */
export const islandWidth = (room: Pick<AtlasRoom, "width" | "depth">): number =>
  Math.min(168, Math.max(96, 82 + Math.sqrt(Math.max(1, room.width * room.depth)) * 1.9));

export type Route = { a: string; b: string; kind: "way" | "sea" };

/**
 * Lines between islands: ways you can walk (a door or a teleporter, either direction), and sea routes
 * that tie every remaining island to its nearest neighbour, so that nothing floats alone.
 */
export function routesOf(rooms: ReadonlyArray<Pick<AtlasRoom, "id" | "links">>, places: ReadonlyMap<string, Point>): Route[] {
  const out: Route[] = [];
  const near = new Map<string, Set<string>>(rooms.map((r) => [r.id, new Set()]));
  for (const r of rooms) {
    for (const to of r.links) {
      if (to === r.id || !near.has(to) || near.get(r.id)!.has(to)) continue;
      near.get(r.id)!.add(to);
      near.get(to)!.add(r.id);
      out.push({ a: r.id, b: to, kind: "way" });
    }
  }
  // Prim's algorithm, where walking a real way costs nothing.
  const left = new Set(rooms.map((r) => r.id));
  const best = new Map<string, { from: string; d: number }>();
  let at = rooms[0]?.id;
  while (at !== undefined) {
    left.delete(at);
    const here = places.get(at)!;
    let next: string | undefined;
    let nextD = Infinity;
    for (const id of left) {
      const p = places.get(id)!;
      const d = near.get(at)!.has(id) ? 0 : (p.x - here.x) ** 2 + ((p.y - here.y) / TILT) ** 2;
      const b = best.get(id);
      if (!b || d < b.d) best.set(id, { from: at, d });
      const known = best.get(id)!.d;
      if (known < nextD) {
        nextD = known;
        next = id;
      }
    }
    if (next !== undefined && nextD > 0) out.push({ a: best.get(next)!.from, b: next, kind: "sea" });
    at = next;
  }
  return out;
}

// ---- camera --------------------------------------------------------------------------------------

export const MAX_SCALE = 2.6;
const MIN_SCALE = 0.08;

export type Size = { width: number; height: number };

export function boxOf(points: Iterable<Point>): Box {
  const box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const p of points) {
    box.minX = Math.min(box.minX, p.x);
    box.maxX = Math.max(box.maxX, p.x);
    box.minY = Math.min(box.minY, p.y);
    box.maxY = Math.max(box.maxY, p.y);
  }
  return box.minX === Infinity ? { minX: 0, minY: 0, maxX: 0, maxY: 0 } : box;
}

/** The camera that shows the whole box with room for islands and their names at the edges. */
export function fitCamera(box: Box, view: Size): Camera {
  const w = box.maxX - box.minX + CELL * 1.3;
  // More at the top, where the name of a region stands.
  const [over, under] = [CELL * 0.8, CELL * 0.62];
  const h = box.maxY - box.minY + over + under;
  const scale = Math.min(1.25, Math.max(MIN_SCALE, Math.min(view.width / w, view.height / h)));
  return { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY + under - over) / 2, scale };
}

/** Keeps the camera over the map and its scale between "everything" and "one island". */
export function holdCamera(cam: Camera, box: Box, view: Size): Camera {
  const min = Math.min(fitCamera(box, view).scale * 0.8, 1);
  return {
    x: Math.min(box.maxX, Math.max(box.minX, cam.x)),
    y: Math.min(box.maxY, Math.max(box.minY, cam.y)),
    scale: Math.min(MAX_SCALE, Math.max(min, cam.scale)),
  };
}

export const toScreen = (p: Point, cam: Camera, view: Size): Point => ({
  x: (p.x - cam.x) * cam.scale + view.width / 2,
  y: (p.y - cam.y) * cam.scale + view.height / 2,
});

export const toMap = (p: Point, cam: Camera, view: Size): Point => ({
  x: (p.x - view.width / 2) / cam.scale + cam.x,
  y: (p.y - view.height / 2) / cam.scale + cam.y,
});

/** Zoom so that what is under `at` (a screen point) stays there. */
export function zoomAt(cam: Camera, factor: number, at: Point, box: Box, view: Size): Camera {
  const under = toMap(at, cam, view);
  const { scale } = holdCamera({ ...cam, scale: cam.scale * factor }, box, view);
  return holdCamera(
    { x: under.x - (at.x - view.width / 2) / scale, y: under.y - (at.y - view.height / 2) / scale, scale },
    box,
    view
  );
}

/** The island next to `from` in the direction of an arrow key. */
export function neighbour(from: Point, dx: number, dy: number, places: ReadonlyMap<string, Point>): string | null {
  let best: string | null = null;
  let score = Infinity;
  for (const [id, p] of places) {
    const x = p.x - from.x;
    const y = (p.y - from.y) / TILT;
    const ahead = x * dx + y * dy;
    const aside = Math.abs(x * dy) + Math.abs(y * dx);
    if (ahead <= CELL * 0.2 || aside > ahead * 1.8) continue;
    const s = ahead + aside * 1.4;
    if (s < score) {
      score = s;
      best = id;
    }
  }
  return best;
}
