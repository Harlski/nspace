/**
 * How far the isometric camera sees over the ground, from its orthographic half-extents.
 *
 * The camera looks along (-1, -1, -1), so the ground is foreshortened vertically by
 * sin(35.26 deg) = 1/sqrt(3): one view unit up or down covers sqrt(3) units of ground,
 * and ground that far towards the bottom of the screen is sqrt(2) units nearer.
 */

/** View-space room kept in front of the camera for blocks, labels and effects. */
const CAMERA_FRONT_MARGIN = 14;

/**
 * Camera distance from the look-at point that keeps everything in view in front of
 * the camera. Distance does not change an orthographic picture; ground behind the
 * camera, though, is clipped and cannot be picked.
 */
export function isoCameraDistance(
  baseDistance: number,
  viewBelowCenter: number
): number {
  return Math.max(
    baseDistance,
    Math.max(0, viewBelowCenter) * Math.SQRT2 + CAMERA_FRONT_MARGIN
  );
}

/** Half-extent along world X and Z of the ground in view at a corner-on yaw. */
export function isoGroundHalfExtent(
  viewHalfW: number,
  viewHalfH: number
): number {
  return (viewHalfW + viewHalfH * Math.sqrt(3)) * Math.SQRT1_2;
}

/** Distance over the ground from the middle of the view to its corners. */
export function isoGroundReach(viewHalfW: number, viewHalfH: number): number {
  return Math.hypot(viewHalfW, viewHalfH * Math.sqrt(3));
}
