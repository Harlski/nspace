import { isArcadeRoom } from "../guest/session.js";
import {
  ARCADE_MAX_ZOOM_FRUSTUM,
  ARCADE_MAX_ZOOM_FRUSTUM_PORTRAIT,
  CHAMBER_MAX_ZOOM_FRUSTUM,
  CHAMBER_ROOM_ID,
  CHAMBER_TELESCOPE_ZOOM_FRUSTUM,
  CHAMBER_TELESCOPE_ZOOM_FRUSTUM_PORTRAIT,
  HUB_MAX_ZOOM_FRUSTUM,
  HUB_ROOM_ID,
  PUBLIC_DIRECTORY_ROOM_ID,
  HUB_TELESCOPE_ZOOM_FRUSTUM,
  HUB_TELESCOPE_ZOOM_FRUSTUM_PORTRAIT,
  PLAYER_ROOM_MAX_ZOOM_FRUSTUM,
  normalizeRoomId,
  usesPlayerRoomZoomCap,
  type RoomBounds,
} from "./roomLayouts.js";
import {
  NON_ADMIN_MAX_ZOOM_FRUSTUM,
  SPATIAL_TELESCOPE_ZOOM_FRUSTUM,
  roomUsesSpatialInterest,
} from "./interestChunks.js";
import { LAND_MAX_ZOOM_FRUSTUM, isLandRoomId } from "../land/types.js";

export function roomFrustumCap(roomId: string): number | null {
  const id = normalizeRoomId(roomId);
  if (id === HUB_ROOM_ID || id === PUBLIC_DIRECTORY_ROOM_ID) return HUB_MAX_ZOOM_FRUSTUM;
  if (isLandRoomId(id)) return LAND_MAX_ZOOM_FRUSTUM;
  if (id === CHAMBER_ROOM_ID) return CHAMBER_MAX_ZOOM_FRUSTUM;
  if (isArcadeRoom(id)) return ARCADE_MAX_ZOOM_FRUSTUM;
  if (usesPlayerRoomZoomCap(id)) return PLAYER_ROOM_MAX_ZOOM_FRUSTUM;
  return null;
}

function telescopeFrustumForRoom({
  roomId,
  roomBounds,
  mobilePortrait,
}: Pick<ZoomLimitContext, "roomId" | "roomBounds" | "mobilePortrait">): number | null {
  const id = normalizeRoomId(roomId);
  if (id === HUB_ROOM_ID || isLandRoomId(id)) {
    return mobilePortrait
      ? HUB_TELESCOPE_ZOOM_FRUSTUM_PORTRAIT
      : HUB_TELESCOPE_ZOOM_FRUSTUM;
  }
  if (id === CHAMBER_ROOM_ID) {
    return mobilePortrait
      ? CHAMBER_TELESCOPE_ZOOM_FRUSTUM_PORTRAIT
      : CHAMBER_TELESCOPE_ZOOM_FRUSTUM;
  }
  // Not the room's own size: Pixel is 500 tiles wide, and fitting it leaves a speck.
  if (roomUsesSpatialInterest(roomBounds)) return SPATIAL_TELESCOPE_ZOOM_FRUSTUM;
  return null;
}

export type ZoomLimitContext = {
  zoomMax: number;
  roomZoomMax: number;
  roomId: string;
  roomBounds: RoomBounds;
  mapOverviewUnlocked: boolean;
  streamPresentationActive: boolean;
  telescopeHoldActive: boolean;
  /** Mobile portrait (Pay / mobile-play host) - wider Telescope hold (+100% vs normal cap). */
  mobilePortrait: boolean;
};

/** Max zoom-out without Telescope (room caps beat persisted zoomMax). */
export function normalZoomMax(ctx: ZoomLimitContext): number {
  let max = Math.max(ctx.zoomMax, ctx.roomZoomMax);
  // Room hard caps apply to players; admins (map overview unlocked) keep their
  // custom Max frustum from the admin camera panel.
  if (!ctx.mapOverviewUnlocked) {
    // A phone held upright shows the games on both sides of the way.
    if (isArcadeRoom(ctx.roomId) && ctx.mobilePortrait) return ARCADE_MAX_ZOOM_FRUSTUM_PORTRAIT;
    const cap = roomFrustumCap(ctx.roomId);
    if (cap != null) max = Math.min(max, cap);
  }
  if (
    !ctx.mapOverviewUnlocked &&
    !ctx.streamPresentationActive &&
    roomUsesSpatialInterest(ctx.roomBounds)
  ) {
    max = Math.min(max, NON_ADMIN_MAX_ZOOM_FRUSTUM);
  }
  return max;
}

export function telescopeHoldZoomCeiling(ctx: ZoomLimitContext): number | null {
  if (!ctx.telescopeHoldActive) return null;
  return telescopeFrustumForRoom(ctx);
}

export function effectiveZoomMax(ctx: ZoomLimitContext): number {
  let max = normalZoomMax(ctx);
  const tele = telescopeHoldZoomCeiling(ctx);
  if (tele != null) max = Math.max(max, tele);
  return max;
}

/** Frustum to animate toward while Telescope is held (null = no extra zoom in this room). */
export function telescopeHoldTargetFrustum(
  ctx: Omit<ZoomLimitContext, "telescopeHoldActive">
): number | null {
  return telescopeFrustumForRoom(ctx);
}

/** True when hold would widen the view from `frustumSize`. */
export function telescopeHoldWouldWiden(
  ctx: Omit<ZoomLimitContext, "telescopeHoldActive">,
  frustumSize: number
): boolean {
  const target = telescopeHoldTargetFrustum(ctx);
  return target != null && frustumSize < target - 0.05;
}
