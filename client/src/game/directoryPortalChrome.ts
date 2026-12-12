/**
 * Public Rooms portal chrome.
 *
 * The room name (and the occupancy count stacked on it) stays hidden until the
 * viewer is within {@link DIRECTORY_NAME_REVEAL_BLOCKS} of that teleporter.
 * The owner's identicon stays visible and sits in the top center of the pillar.
 * Its world size follows a screen-constant target, then clamps to a portion of
 * the pillar width so a zoomed-out view cannot grow it past the teleporter.
 */

/** Horizontal distance, in tiles, at which a directory room name appears. */
export const DIRECTORY_NAME_REVEAL_BLOCKS = 3;

/** Preferred on-screen height of the in-portal identicon before the pillar cap. */
export const DIRECTORY_IDENTICON_TARGET_PX = 40;

/**
 * Largest identicon diameter as a fraction of the teleporter pillar width.
 * The face is square, so this also keeps it inside the pillar height.
 */
export const DIRECTORY_IDENTICON_MAX_PORTION = 0.78;

/** Downward hover, as a fraction of the identicon diameter. */
const IDENTICON_HOVER_PORTION = 0.1;
/** Extra gap below the pillar top so the face sits inside the column, not on the rim. */
const IDENTICON_TOP_INSET_PORTION = 0.22;
const IDENTICON_HOVER_RAD_PER_SEC = 2.2;

/**
 * True when the viewer is within `revealBlocks` (inclusive) of the portal
 * tile, measured on the floor (XZ). Vertical position does not count.
 */
export function directoryRoomNameVisible(
  playerX: number,
  playerZ: number,
  portalX: number,
  portalZ: number,
  revealBlocks = DIRECTORY_NAME_REVEAL_BLOCKS,
): boolean {
  const dx = playerX - portalX;
  const dz = playerZ - portalZ;
  const reach = revealBlocks * revealBlocks;
  return dx * dx + dz * dz <= reach;
}

/**
 * World-unit diameter for the identicon.
 * `worldPerPixel` is the current ortho scale (world units per screen pixel).
 * Zoomed in, the preferred pixel size is a smaller slice of the pillar.
 * Zoomed out, the pillar cap wins so the face stays inside the teleporter.
 */
export function directoryIdenticonWorldSize(
  worldPerPixel: number,
  portalWidth: number,
  targetPx = DIRECTORY_IDENTICON_TARGET_PX,
  maxPortion = DIRECTORY_IDENTICON_MAX_PORTION,
): number {
  const preferred = Math.max(0, worldPerPixel) * Math.max(0, targetPx);
  const cap = Math.max(0, portalWidth) * Math.max(0, maxPortion);
  return Math.min(preferred, cap);
}

/** How far the identicon dips below the top of the pillar at `timeSec`. */
export function directoryIdenticonDip(
  timeSec: number,
  phase: number,
  diameter: number,
): number {
  const amp = Math.max(0, diameter) * IDENTICON_HOVER_PORTION;
  const wave = (Math.sin(timeSec * IDENTICON_HOVER_RAD_PER_SEC + phase) + 1) * 0.5;
  return wave * amp;
}

/**
 * Marker-local Y for an identicon whose pillar is centered on the marker.
 * `dip` moves the face down into the portal so the hover never clears the top.
 */
export function directoryIdenticonLocalY(
  portalHeight: number,
  diameter: number,
  dip: number,
): number {
  const topInset = Math.max(0, diameter) * IDENTICON_TOP_INSET_PORTION;
  return portalHeight / 2 - Math.max(0, diameter) / 2 - topInset - Math.max(0, dip);
}
