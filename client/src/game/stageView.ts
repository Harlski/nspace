/** Where the camera stands so that a whole playing field is in view, clear of what covers the picture's edges. */
import type { RoomBounds } from "./roomLayouts.js";

/** Pixels at the edges of the picture that something else covers. */
export type Insets = { top: number; right: number; bottom: number; left: number };
export type StageView = { area: RoomBounds; insets: Insets };

export const STAGE_ZOOM_MAX = 60;
/** Closer than this, blocks and avatars get in each other's way. */
const STAGE_ZOOM_MIN = 11;
/** Avatars stand this far above the floor, and their names hang this far below it. */
const TALL = 1.3;
const BELOW = 0.5;
/** Tiles of air around it. */
const AIR = 0.35;
/** The camera looks down at 35.26 degrees. */
const SIN = 1 / Math.sqrt(3);
const COS = Math.sqrt(2 / 3);

/** What to look at on the floor, and how many tiles high the picture is then. */
export function stageCamera(
  { area, insets }: StageView,
  view: { width: number; height: number; yaw: number }
): { x: number; z: number; frustum: number } {
  const [vx, vz] = [(Math.cos(view.yaw) + Math.sin(view.yaw)) / Math.SQRT2, (Math.cos(view.yaw) - Math.sin(view.yaw)) / Math.SQRT2];
  let [left, right, low, high] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const x of [area.minX - 0.5, area.maxX + 0.5]) {
    for (const z of [area.minZ - 0.5, area.maxZ + 0.5]) {
      const across = x * vz - z * vx;
      const up = -(x * vx + z * vz) * SIN;
      left = Math.min(left, across);
      right = Math.max(right, across);
      low = Math.min(low, up);
      high = Math.max(high, up);
    }
  }
  const wide = right - left + 2 * AIR;
  const tall = high - low + (TALL + BELOW) * COS + 2 * AIR;
  // Never less than a third of the picture, whatever covers it.
  const freeW = Math.max(view.width / 3, view.width - insets.left - insets.right);
  const freeH = Math.max(view.height / 3, view.height - insets.top - insets.bottom);
  const px = Math.min(freeW / wide, freeH / tall, view.height / STAGE_ZOOM_MIN);
  // The middle of the field belongs in the middle of what is free.
  const across = (left + right) / 2 - (insets.left - insets.right) / 2 / px;
  const up = (low + high + (TALL - BELOW) * COS) / 2 + (insets.top - insets.bottom) / 2 / px;
  return {
    x: across * vz - (up / SIN) * vx,
    z: -across * vx - (up / SIN) * vz,
    frustum: Math.min(STAGE_ZOOM_MAX, view.height / px),
  };
}
