import type { RoomBounds } from "./roomLayouts.js";

/**
 * Longest side (tiles) the Rooms menu preview tries to show. Rooms up to this size are
 * framed whole; larger ones (the Commons) get a window of this size around their center.
 */
export const ROOM_PREVIEW_MAX_TILES = 48;

/**
 * Floor distance sent around the center of a capped room, measured across the screen and
 * along the view. The client never zooms out past it, so a capped preview runs off the
 * edges of the pane instead of ending in a cut line. The view is foreshortened, hence
 * the longer reach along it.
 */
const CAPPED_REACH = { across: 48, along: 70 };

export type RoomPreviewWindow = RoomBounds & {
  /** True when the room is larger than the window. */
  capped: boolean;
  /** Capped rooms only: how far from the center there are tiles to show. */
  reach?: { across: number; along: number };
};

type Tile = { x: number; z: number };

type PreviewableLayout = {
  roomBounds: RoomBounds;
  obstacles: ReadonlyArray<Tile>;
  extraFloorTiles: ReadonlyArray<Tile>;
};

function windowAxis(
  baseMin: number,
  baseMax: number,
  min: number,
  max: number
): { min: number; max: number; capped: boolean } {
  if (max - min + 1 <= ROOM_PREVIEW_MAX_TILES) return { min, max, capped: false };
  // Center on the base room, then slide back inside the content so no space is wasted.
  const start = Math.round((baseMin + baseMax + 1 - ROOM_PREVIEW_MAX_TILES) / 2);
  const lo = Math.max(min, Math.min(max - ROOM_PREVIEW_MAX_TILES + 1, start));
  return { min: lo, max: lo + ROOM_PREVIEW_MAX_TILES - 1, capped: true };
}

/** The part of a room its preview frames: base floor plus everything built around it. */
export function roomPreviewWindow(layout: PreviewableLayout): RoomPreviewWindow {
  const b = layout.roomBounds;
  let { minX, maxX, minZ, maxZ } = b;
  for (const list of [layout.extraFloorTiles, layout.obstacles]) {
    for (const t of list) {
      if (t.x < minX) minX = t.x;
      if (t.x > maxX) maxX = t.x;
      if (t.z < minZ) minZ = t.z;
      if (t.z > maxZ) maxZ = t.z;
    }
  }
  const x = windowAxis(b.minX, b.maxX, minX, maxX);
  const z = windowAxis(b.minZ, b.maxZ, minZ, maxZ);
  const capped = x.capped || z.capped;
  return {
    minX: x.min,
    maxX: x.max,
    minZ: z.min,
    maxZ: z.max,
    capped,
    ...(capped ? { reach: CAPPED_REACH } : {}),
  };
}

/** Obstacle fields the client already assumes when they are absent. */
const OBSTACLE_DEFAULTS: Readonly<Record<string, unknown>> = {
  y: 0,
  half: false,
  quarter: false,
  hex: false,
  pyramid: false,
  pyramidBaseScale: 1,
  hexRadiusScale: 1,
  sphere: false,
  sphereRadiusScale: 1,
  ramp: false,
  rampDir: 0,
  cubeRotX: 0,
  cubeRotY: 0,
  cubeRotZ: 0,
  locked: false,
};

function withoutDefaults<T extends object>(obstacle: T): Partial<T> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obstacle)) {
    if (v === undefined || OBSTACLE_DEFAULTS[k] === v) continue;
    // The same preview can serve every viewer. A destination id may be a private room code.
    if (k === "teleporter" && v && typeof v === "object" && "targetRoomId" in v) {
      out[k] = { targetRoomId: "", targetX: 0, targetZ: 0 };
    } else if (k === "gate" && v && typeof v === "object") {
      out[k] = { ...v, adminAddress: "", authorizedAddresses: [] };
    } else {
      out[k] = v;
    }
  }
  return out as Partial<T>;
}

/**
 * Layout payload for the Rooms menu preview: the full snapshot minus tiles the preview
 * can never show and obstacle fields that only restate a default.
 */
export function buildRoomPreviewLayout<T extends PreviewableLayout>(snapshot: T) {
  const previewWindow = roomPreviewWindow(snapshot);
  let inView = (_t: Tile): boolean => true;
  if (previewWindow.capped) {
    const cx = (previewWindow.minX + previewWindow.maxX) / 2;
    const cz = (previewWindow.minZ + previewWindow.maxZ) / 2;
    // The isometric camera looks along the x+z floor diagonal.
    const across = CAPPED_REACH.across * Math.SQRT2;
    const along = CAPPED_REACH.along * Math.SQRT2;
    inView = (t) => {
      const dx = t.x - cx;
      const dz = t.z - cz;
      return Math.abs(dx - dz) <= across && Math.abs(dx + dz) <= along;
    };
  }
  return {
    ...snapshot,
    previewWindow,
    obstacles: snapshot.obstacles.filter(inView).map(withoutDefaults),
    extraFloorTiles: snapshot.extraFloorTiles.filter(inView),
  };
}
