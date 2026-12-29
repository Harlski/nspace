import * as THREE from "three";
import type { PlayerState } from "../types.js";
import { VoxelTextLayer } from "../voxelText/layer.js";
import type { VoxelTextSpec } from "../voxelText/spec.js";
import { formatAvatarNameLabel, nameplatePlayerLevel } from "./avatarNameLabel.js";
import { paintMemberBadge } from "./memberBadge.js";
import {
  syncCosmeticLoadoutVfx,
  spawnDeployableVfx,
  attachPersistentDeployableVfx,
  attachAvatarDepthOccluder,
  tickDeployableEffects,
  nameplateColorForPreset,
  tickCosmeticTrailForAvatar,
  tickCosmeticTrailSpawn,
  cosmeticTrailPresetForGroup,
  tickCosmeticPreviewMotion,
  buildStaticPreviewTrail,
  orientStaticPreviewTrail,
  updateCosmeticAuraForGroup,
  updateCosmeticTrailPuffsForGroup,
  disposeCosmeticTrailPuffs,
  type PersistentDeployableFx,
} from "../cosmetics/loadoutVfx.js";
import type {
  CosmeticGalleryShowcaseWire,
  CosmeticGalleryWire,
} from "../cosmetics/galleryTypes.js";
import { isCosmeticShopRoomId } from "../cosmetics/galleryTypes.js";
import type {
  AtelierInteractWire,
  AtelierTab,
  AtelierWire,
} from "../cosmetics/galleryTypes.js";
import { ATELIER_NPC_FACE_URL } from "../cosmetics/shaperVendorPanel.js";
import {
  atelierSignSprite,
  buildAtelierScene,
  type AtelierScene,
} from "../cosmetics/shaperAtelierScene.js";
import { buildAtelierMarkers, type AtelierMarkers } from "../cosmetics/shaperAtelierMarkers.js";
import { cosmeticThumbnailDataUrl } from "../cosmetics/cosmeticThumbnail.js";
import { createPresetSwatch } from "../cosmetics/presetSwatch.js";
import {
  SALE_DISPLAY_BUY_PAD_OFFSET,
  isStandingOnSaleDisplayBuyPad,
} from "../cosmetics/saleDisplayBuyPad.js";
import type { SaleDisplayWire } from "../cosmetics/saleDisplayTypes.js";
import {
  bubbleLookFor,
  nameplateLookFor,
  nameplateOrnamentPad,
  paintBubble,
  paintNameplateOrnaments,
  paintNameplatePill,
} from "../cosmetics/cosmeticLooks.js";
import type {
  BillboardState,
  MosquitoTagWire,
  ObstacleProps,
  RoomBackgroundNeutral,
} from "../net/ws.js";
import { t } from "@nspace/i18n";
import { remotePlayerIsNpc } from "../remotePlayerNpc.js";
import { walletDisplayName } from "../walletDisplayName.js";
import {
  ACHIEVEMENT_CELEBRATION_OTHERS_MS,
  ACHIEVEMENT_CELEBRATION_OWN_MS,
  ACHIEVEMENT_CELEBRATION_ICON_SCREEN_HEIGHT_PX,
} from "../achievements/celebrationPolicy.js";
import {
  nextCelebrationDelayMs,
} from "../achievements/celebrationStagger.js";
import {
  disposeAchievementCelebrationSprite,
  ensureAchievementCelebrationTexture,
  getAchievementCelebrationTexture,
  spawnAchievementCelebrationSprite,
  updateAchievementCelebrationSprite,
  type AchievementCelebrationLayout,
  type AchievementCelebrationSprite,
} from "../achievements/achievementCelebrationVfx.js";
import {
  FOG_INNER_RADIUS,
  FOG_OUTER_RADIUS,
  ROOM_ID,
  VIEW_FRUSTUM_SIZE,
} from "./constants.js";
import { gateApproachTile } from "./gateAuth.js";
import {
  attentionMarkerBounceOffset,
  attentionMarkerHoverLift,
  attentionMarkerPreviewContrastRgb,
  attentionMarkerScaleFromPercent,
  clampAttentionMarkerSizePercent,
  makeAttentionMarkerGroup,
  tintAttentionMarkerGroup,
  type AttentionMarkerWire,
} from "./attentionMarkerVisual.js";
import {
  createNoWalkFloorCueResources,
  disposeNoWalkFloorCueResources,
  makeEphemeralNoWalkFloorCueGroup,
  makeNoWalkFloorCueGroup,
  NO_WALK_FLOOR_CUE_Y,
  type NoWalkFloorCueResources,
} from "./noWalkFloorCue.js";
import { createBadTileMaterial } from "./badTileMaterial.js";
import { FogOfWarPass } from "./fogOfWar.js";
import { forEachPaddedTileOnSegment } from "./signpostHintOcclusion.js";
import { OverviewBatches } from "./overviewBatches.js";
import { ViewCull } from "./viewCull.js";
import {
  buildSignpostModel,
  createSignpostMaterial,
  signpostVariantForId,
} from "./signpostModel.js";
import { DIE_EDGE, DIE_POP_MS, dieAtRest, landedScale, makeDieMesh, rollPose, type DieWire } from "../dice/die.js";
// worldcup: seasonal soccer rendering (feature-flagged, deletable)
import type { BallWire, WorldcupPortalWire } from "../net/ws.js";
import {
  getFlagImageIfReady,
  getMosquitoImageIfReady,
  isSoleMosquitoEmoji,
  layoutLineWithMosquitoGlyphs,
  loadFlagImage,
  loadMosquitoImage,
  MOSQUITO_EMOJI,
  mosquitoNeedsTwemoji,
  soleFlagCode,
} from "../ui/flags.js";
import {
  FIELD_BOUNDS as WORLDCUP_FIELD_BOUNDS,
  FIELD_GOALS as WORLDCUP_FIELD_GOALS,
  FIELD_OUTFIELD_MARGIN as WORLDCUP_FIELD_OUTFIELD_MARGIN,
  WORLDCUP_ENABLED as WORLDCUP_ENABLED_CLIENT,
  isFieldLikeRoomId as worldcupIsFieldLikeRoomId,
  isMatchPitchRoomId as worldcupIsMatchPitchRoomId,
} from "../worldcup/config.js";
import {
  buildGoalNet as worldcupBuildGoalNet,
  buildStadium as worldcupBuildStadium,
  buildStadiumGround as worldcupBuildStadiumGround,
  frontRowStandSeat as worldcupFrontRowStandSeat,
  makePitchSurface as worldcupMakePitchSurface,
  makeSoccerBallTexture as worldcupMakeSoccerBallTexture,
  WorldcupCrowd,
} from "../worldcup/fieldVisuals.js";
import { WorldcupGoalArrow } from "../worldcup/goalArrow.js";
import type { WorldcupJoystickView } from "../worldcup/joystick.js";
import { MOSQUITO_TAG_ENABLED as MOSQUITO_TAG_ENABLED_CLIENT } from "../mosquitoTag/config.js";
import { listHasTagAddress, sameTagAddress } from "../mosquitoTag/ids.js";
import { stungPulseActive } from "../mosquitoTag/stungPulse.js";
import type { GameCall } from "../ui/gameCallCards.js";

const LS_ZOOM_MIN = "nspace_zoom_min";
const LS_ZOOM_MAX = "nspace_zoom_max";
const LS_ZOOM_FRUSTUM = "nspace_zoom_frustum";
const LS_FOG_ENABLED = "nspace_fog_enabled";
const LS_FOG_INNER = "nspace_fog_inner";
const LS_FOG_OUTER = "nspace_fog_outer";
const LS_IDENTICON_RX = "nspace_identicon_rx_deg";
const LS_IDENTICON_RY = "nspace_identicon_ry_deg";
const LS_IDENTICON_RZ = "nspace_identicon_rz_deg";
const LS_IDENTICON_SCALE = "nspace_identicon_scale";
const LS_FLOOR_TILE_QUAD = "nspace_floor_tile_quad";
const LS_BLOCK_VISUAL_SCALE = "nspace_block_visual_scale";
const DEFAULT_ZOOM_MIN = 6.5;
const DEFAULT_ZOOM_MAX = 13.44;
/** Rooms catalog preview: view-space gap left around the framed room. */
const CATALOG_PREVIEW_MARGIN = 0.75;
/** Tiny rooms are framed as if they were at least this many tiles across. */
const CATALOG_PREVIEW_MIN_TILES = 8;
/** `reach` is set for rooms too big to show whole: tiles exist only this far out. */
type CatalogPreviewWindow = RoomBounds & {
  reach?: { across: number; along: number };
};
/** Baked teleporter-picker preview pan/zoom (view-space Y, zoom scale Z). */
const LAYOUT_PREVIEW_DEFAULT_TUNE = { x: 0, y: 1.5, z: 0.3 };
/** Ortho stream camera sits above look-at; height only matters for near/far clipping. */
const STREAM_CAMERA_HEIGHT = 100;
/** Warm "you can read this" glow on signpost planks. */
const SIGNPOST_GLOW_COLOR = 0xffb347;
/** Top-down stream overview: identicon footprint spans this many floor tiles (1 tile at spotlight zoom). */
const STREAM_TOPDOWN_AVATAR_TILE_SPAN = 3;
import {
  identiconDataUrl,
  isCachedIdenticonTexture,
  loadIdenticonTexture,
  peekIdenticonTexture,
} from "./identiconTexture.js";
import {
  directoryIdenticonDip,
  directoryIdenticonLocalY,
  directoryIdenticonWorldSize,
  directoryRoomNameVisible,
} from "./directoryPortalChrome.js";
import {
  createBillboardRoot,
  disposeBillboardRoot,
  makeFallbackBillboardTexture,
  updateBillboardRootPose,
  PATRONS_BOARD_KIND,
} from "./billboardVisual.js";
import { billboardFootprintTilesXZ } from "./billboardFootprintMath.js";
import {
  captureDesignSnapshot,
  footprintFromBbox,
  footprintTiles,
  rotateDesignOffset,
  rotateObstacleProps,
  type DesignBbox,
  type DesignSnapshotV1,
} from "./designFootprint.js";
import { PrefabReplaceMarks, blocksOnTiles } from "./prefabReplaceMarks.js";
import { prefabPlaceSnapshotMatchesDesign, prefabPlaceMeshTemplateSignature, shouldApplyPrefabPlaceSnapshot } from "./prefabPlacePreview.js";
import {
  buildWardrobePreviewFloorPatch,
  collectWardrobePreviewBlocksInPatch,
  getRoomDefaultSpawnTile,
  resolveWardrobePreviewAnchorTile,
  shouldRenderWardrobePreviewBlock,
  snapWardrobePreviewCameraOrbitYaw,
  TERRAIN_WATER_COLOR,
  type WardrobePreviewFloorContext,
} from "./wardrobePreviewBackdrop.js";
import { BILLBOARD_VERTICAL_PLACEMENT_TEMP_DISABLED } from "./billboardPlacementFlags.js";
import { PatronsBoardFace } from "./patronsBoard.js";
import { pickBillboardVisitOnFootprintTile } from "./billboardVisitProximity.js";
import { billboardSlideshowPhaseIndex } from "./billboardSlideshowPhase.js";
import {
  BILLBOARD_ADVERTS_CATALOG,
  billboardPictureUrl,
  DEFAULT_BILLBOARD_CHART_FALLBACK_ADVERT_ID,
  getBillboardAdvertById,
  getFirstSlideUrlForAdvertId,
} from "./billboardAdvertsCatalog.js";
import {
  drawNimBillboardCandles,
  drawNimChartRefreshCountdown,
  ensureNimChartFontsLoaded,
  fetchNimBillboardOhlc,
  nimChartTitleForRange,
  NIM_BILLBOARD_CHART_FONT,
  NIM_BILLBOARD_CHART_H,
  NIM_BILLBOARD_CHART_W,
  type NimBillboardChartRange,
  type NimOhlcCandle,
} from "./billboardNimChart.js";
import {
  blockKey,
  type FloorTile,
  type FloorBrushSize,
  floorBrushTiles,
  floorWalkableTerrain,
  gatePassageNeighborHintsOk,
  inferStartLayerClient,
  isBaseTile,
  isGatePassableForMover,
  isUnlockPadPassableForMover,
  isWalkableTile,
  type PathfindMoverContext,
  pathfindTerrain,
  snapFloorTile,
  tileKey,
  walkBoundsForRoom,
  waypointWorldY,
  isOrthogonallyAdjacentToFloorTile,
} from "./grid.js";
import { PATH_ARRIVE_EPS, type PathWaypoint } from "./pathPosition.js";
import {
  moveOrderPlaybackActive,
  moveOrderPlaybackFinished,
  PlaybackClock,
  playbackSameWalk,
  poseIsBehindAlongPath,
  remotePoseFromMoveOrder,
  shouldAdvancePlaybackSample,
  shouldAdoptReplacementMoveOrder,
  shouldAdoptSnapshotPose,
  walkIdIncreased,
  type MoveOrderWire,
  type PlaybackHold,
  type PoseHeartbeatPlayerWire,
} from "./moveOrderPlayback.js";
import {
  shouldHardSnapSelfMeshOnSync,
  shouldSnapCameraOnSelfSync,
} from "./cameraSelfSync.js";
import {
  CameraJitterCapture,
  type CamJitDump,
} from "./cameraJitterCapture.js";
import { shouldAdoptServerVelocityOnSelfSync } from "./selfServerVelocity.js";
import { SKIP_MAX_MS, WalkAhead, type MoveAckWire, type ServerSelf } from "./walkAhead.js";
import {
  applyRemoteMoveAbort,
  type RemoteMoveAbortWire,
} from "./moveAbortPlayback.js";
import {
  MovementWatchView,
  type MovementWatchClickEvent,
  type MovementWatchWalkEvent,
} from "./movementWatchView.js";
import {
  type RoomBounds,
  CHAMBER_MAX_ZOOM_FRUSTUM,
  CHAMBER_ROOM_ID,
  HUB_MAX_ZOOM_FRUSTUM,
  HUB_ROOM_ID,
  PLAYER_ROOM_MAX_ZOOM_FRUSTUM,
  ROOM_SIDE_MAX_TILES,
  playerRoomCanGrowTo,
  usesPlayerRoomZoomCap,
  PUBLIC_DIRECTORY_ROOM_ID,
  CANVAS_ROOM_ID,
  PIXEL_ROOM_ID,
  getDoorsForRoom,
  getRoomBaseBounds,
  isBuiltinRoomId,
  isHubSpawnSafeZone,
  normalizeRoomId,
  registerClientRoomBounds,
} from "./roomLayouts.js";
import { bakeRoomModel } from "../land/roomModel.js";
import { LAND_MAX_ZOOM_FRUSTUM, isLandRoomId } from "../land/types.js";
import { isOverspaceRoomId } from "../wilds/overspace/layout.js";
import { isWildsRoomId } from "../wilds/types.js";
import type { MinimapTile, MinimapTiles } from "../ui/roomMinimap.js";
import {
  effectiveZoomMax as computeEffectiveZoomMax,
  normalZoomMax as computeNormalZoomMax,
  telescopeHoldTargetFrustum as computeTelescopeHoldTargetFrustum,
  telescopeHoldWouldWiden,
  type ZoomLimitContext,
} from "./zoomLimits.js";
import { notes } from "../ui/notes.js";
import { isMobilePortraitDocument } from "../ui/pseudoFullscreen.js";
import { TELESCOPE_HOLD_ZOOM_MS } from "../telescope/constants.js";
import {
  INTEREST_CHUNK_TILES,
  interestChunksForTileKeys,
  interestChunksFromRect,
  NON_ADMIN_MAX_INTEREST_HALF_TILES,
  TELESCOPE_MAX_INTEREST_HALF_TILES,
  NON_ADMIN_MAX_ZOOM_FRUSTUM,
  roomUsesSpatialInterest,
  tileChunkKey,
  VIEW_INTEREST_PADDING_TILES,
  type ViewInterestRect,
} from "./interestChunks.js";
import { isoCameraDistance, isoGroundHalfExtent, isoGroundReach } from "./isoCameraReach.js";
import { nextResidentChunks } from "./meshResidency.js";
import {
  BLOCK_SIZE,
  PLACED_COLOR_SURFACE_METALNESS,
  PLACED_COLOR_SURFACE_ROUGHNESS,
  applyUpperStackLayerDepthBias,
  canInstancePlacedBlock,
  instancedBlockBatchKey,
  instancedBlockEntrySig,
  instancedBlockGeometry,
  instancedBlockMaterial,
  instancedBlockWorldBounds,
  makeRampGeometry,
  placedBlockHeight,
  placedBlockStackRenderOrder,
  setInstancedBlockMatrix,
} from "./placedBlockInstancing.js";
import { PlacedObjectMap } from "./placedObjectMap.js";
import {
  type BlockStyleProps,
  roomBackgroundFixedRgb,
  clampColorRgb,
  applyPlainCubeMeshRotation,
  cubeRotationForPlainCube,
  clampHexRadiusScale,
  clampSphereRadiusScale,
  clampPyramidBaseScale,
  isPlainCubeTerrain,
  normalizeCubeRotation,
  type CubeRotation,
  DEFAULT_BLOCK_COLOR_RGB,
  normalizeBlockPrismParts,
  resolveBlockColorRgb,
  resolveTeleporterPillarColorRgb,
  DIRECTORY_OCCUPIED_PILLAR_COLOR_RGB,
  TELEPORTER_DEFAULT_PILLAR_COLOR_RGB,
} from "./blockStyle.js";
import {
  drawNqHexagonWithWhiteOutline,
  nqHexagonLogoWidthForHeight,
} from "../ui/nimiqIcons.js";
import nimiqIconsData from "nimiq-icons/icons.json";

const LERP = 12;
/**
 * Local-player render smoothing: extrapolate between sparse server snapshots using
 * velocity from state. Must match server `MOVE_SPEED` in `server/src/rooms.ts`.
 */
const SERVER_PLAYER_MOVE_SPEED = 5;
/** Max time (s) to extrapolate ahead of last snapshot (avoids runaway if WS stalls). */
const SELF_EXTRAP_MAX_AGE_SEC = 0.35;
/** Exponential smoothing toward extrapolated goal (local self only; others use {@link LERP}). */
const LERP_SELF = 20;
/** A walk that was held up on the way catches up at this speed (tiles/s): a quick run, not a jump. */
const CATCH_UP_SPEED = 20;

function glideTo(pos: THREE.Vector3, goal: THREE.Vector3, rate: number, dt: number): void {
  const share = 1 - Math.exp(-rate * dt);
  const fastest = (CATCH_UP_SPEED * dt) / Math.max(pos.distanceTo(goal), 1e-6);
  pos.lerp(goal, Math.min(share, fastest));
}
/** Do not extrapolate past the walk goal along server velocity (world units, ~last tile). */
const SELF_EXTRAP_GOAL_ALONG_BUFFER = 0.12;
/**
 * Max horizontal offset (world units) from the last server snapshot when extrapolating.
 * Without a cap, vx·Δt could approach a full tile between state ticks and path preview
 * (`inferStartLayerClient` + `pathfindTerrain`) would draw rooftop-height routes over air.
 */
const SELF_EXTRAP_MAX_OFFSET_XZ = 0.22;
/**
 * worldcup: pitch free-move needs a larger cap - state broadcasts ~120ms apart at MOVE_SPEED 5
 * (~0.6u/step) and grid path-preview safeguards do not apply on the open field.
 */
const SELF_EXTRAP_MAX_OFFSET_XZ_FIELD = 0.72;
/** Default scale on unit floor plane; >1 hides subpixel seams (tunable in admin). */
const DEFAULT_FLOOR_TILE_QUAD = 1.01;
/** 1 = match server footprint; scale geometry only (grid Y unchanged) to debug floor seam flicker. */
const DEFAULT_BLOCK_VISUAL_SCALE = 1;
/** Walkable floor tile thickness in world Y; top stays near y≈0, volume extends downward. */
const WALKABLE_FLOOR_TILE_THICKNESS = 0.16;
/** Highest block stack level; every obstacle write clamps `y` into 0..this. */
export const MAX_BLOCK_STACK_LEVEL = 2;

/** Instanced floor batches are split by chunk so frustum culling skips off-screen regions. */
const WALKABLE_FLOOR_VISUAL_CHUNK_TILES = 32;
/** World Y of the visible floor surface (slightly above y=0 to sit above void tint). */
const WALKABLE_FLOOR_TOP_Y = 0.01;
function readWebglRenderScale(): number {
  if (typeof location === "undefined") return 1;
  const query = new URLSearchParams(location.search);
  const raw = query.get("webglRenderScale");
  if (raw !== null) {
    const n = Number(raw);
    return Number.isFinite(n) ? Math.max(0.25, Math.min(1, n)) : 1;
  }
  if (query.has("stream")) return 1;
  return 1;
}

function walkableFloorTopColor(
  isPortalGlow: boolean,
  isExtra: boolean,
  extraColorRgb?: number,
  coreColorOverride?: number
): number {
  if (isPortalGlow) return TERRAIN_TILE_DOOR_COLOR;
  if (coreColorOverride !== undefined) return coreColorOverride;
  if (isExtra) return extraColorRgb ?? TERRAIN_TILE_EXTRA_COLOR;
  return TERRAIN_TILE_CORE_COLOR;
}

function createWalkableFloorTileMaterials(
  isPortalGlow: boolean,
  isExtra: boolean,
  extraColorRgb?: number,
  coreColorOverride?: number
): THREE.MeshStandardMaterial {
  const topHex = walkableFloorTopColor(
    isPortalGlow,
    isExtra,
    extraColorRgb,
    coreColorOverride
  );
  const roughTop = isPortalGlow ? 0.3 : isExtra ? 0.88 : 0.9;
  const metalTop = isPortalGlow ? 0.5 : isExtra ? 0.06 : 0.05;
  return new THREE.MeshStandardMaterial({
    color: topHex,
    roughness: roughTop,
    metalness: metalTop,
    emissive: isPortalGlow ? TERRAIN_TILE_DOOR_EMISSIVE : 0x000000,
    emissiveIntensity: isPortalGlow ? TERRAIN_TILE_DOOR_EMISSIVE_INTENSITY : 0,
  });
}

/** Lit top quads; per-tile tint via InstancedMesh.instanceColor (matches block shading). */
function createWalkableFloorVisualMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: PLACED_COLOR_SURFACE_ROUGHNESS,
    metalness: PLACED_COLOR_SURFACE_METALNESS,
  });
}

/** Horizontal instanced floor quad at tile center (wx, wz). */
function setWalkableFloorVisualInstanceTransform(
  dummy: THREE.Object3D,
  wx: number,
  wz: number,
  quadSize: number
): void {
  dummy.position.set(wx, WALKABLE_FLOOR_TOP_Y, wz);
  dummy.rotation.set(-Math.PI / 2, 0, 0);
  dummy.scale.set(quadSize, quadSize, 1);
  dummy.updateMatrix();
}

function applyWalkableFloorTileMaterials(
  mesh: THREE.Mesh,
  isPortalGlow: boolean,
  isExtra: boolean,
  extraColorRgb?: number,
  coreColorOverride?: number
): void {
  const topHex = walkableFloorTopColor(
    isPortalGlow,
    isExtra,
    extraColorRgb,
    coreColorOverride
  );
  const roughTop = isPortalGlow ? 0.3 : isExtra ? 0.88 : 0.9;
  const metalTop = isPortalGlow ? 0.5 : isExtra ? 0.06 : 0.05;
  const material = mesh.material;
  if (Array.isArray(material)) {
    for (const mat of material) mat.dispose();
    mesh.material = createWalkableFloorTileMaterials(
      isPortalGlow,
      isExtra,
      extraColorRgb,
      coreColorOverride
    );
    return;
  }
  const mat = material as THREE.MeshStandardMaterial;
  mat.color.setHex(topHex);
  mat.roughness = roughTop;
  mat.metalness = metalTop;
  if (isPortalGlow) {
    mat.emissive.setHex(TERRAIN_TILE_DOOR_EMISSIVE);
    mat.emissiveIntensity = TERRAIN_TILE_DOOR_EMISSIVE_INTENSITY;
  } else {
    mat.emissive.setHex(0x000000);
    mat.emissiveIntensity = 0;
  }
}

/**
 * Data for one walkable floor tile. Tiles are drawn only through the instanced
 * floor batches, so a tile is a plain record (no per-tile mesh or material).
 */
type WalkableFloorTile = {
  wx: number;
  wz: number;
  chunkKey: string;
  isExtra: boolean;
  isDoor: boolean;
  isPortalGlow: boolean;
  extraColorRgb: number | undefined;
  coreColorRgb: number | undefined;
};

function walkableFloorTileVisualColor(t: WalkableFloorTile): number {
  return t.isExtra
    ? (t.extraColorRgb ?? TERRAIN_TILE_EXTRA_COLOR)
    : (t.coreColorRgb ?? TERRAIN_TILE_CORE_COLOR);
}

/** Void (non-walkable) - water/sky tint; walkable tiles use dark gray palette below. */
const TERRAIN_WATER_COLOR = 0xa8d8ea;
/** Core room / expanded floor / door - black–gray tones (not grass). */
const TERRAIN_TILE_CORE_COLOR = 0x2d3340;
/** Pixel room implicit base tint when a tile has no explicit `baseFloorColor` entry. */
import { pixelImplicitFloorColorRgb } from "./pixelFloorColors.js";
import { BlockPhaseIn, type RevealedArea } from "./blockPhaseIn.js";
import { PortalFx } from "./portalFx.js";
import { RoomWarp, WARP_IN_LEAD_MS, WARP_SPREAD_MS, type RoomWarpRing } from "./roomWarp.js";
import { GroundEdges } from "./groundEdges.js";
const TERRAIN_TILE_EXTRA_COLOR = 0x3d5a4a;
/** Door tiles glow with cyan/teal portal effect */
const TERRAIN_TILE_DOOR_COLOR = 0x06b6d4;
const TERRAIN_TILE_DOOR_EMISSIVE = 0x0891b2;
const TERRAIN_TILE_DOOR_EMISSIVE_INTENSITY = 0.7;
const TERRAIN_TILE_DOOR_MARKER_COLOR = 0xf8fafc;
const TERRAIN_TILE_DOOR_MARKER_SIZE = 1;
const TERRAIN_TILE_DOOR_MARKER_HEIGHT = 2.72;
const TERRAIN_TILE_DOOR_MARKER_ALPHA_BOTTOM = 0.9;
const TERRAIN_TILE_DOOR_MARKER_ALPHA_TOP = 0;
/** The light fades out towards the top. Above this it is too faint to be what somebody taps. */
const TERRAIN_TILE_DOOR_MARKER_TAP_HEIGHT = 2;
/** Height of the middle of a drawn signpost. */
const SIGNPOST_MIDDLE_Y = 0.3;
const TAG_PARTICIPANT_MARKER_COLOR = 0x4ade80;
const TAG_PARTICIPANT_MARKER_SCALE = 0.78;
const TAG_BOOST_PAD_COLOR = 0x22c55e;
const TAG_HOLDER_MOSQUITO_SCREEN_PX = 56;
const TAG_STUNG_HALO_COLOR = 0xff2a2a;
/** What a screen point rests on: the floor plane, or a face of a placed block. */
export type SurfaceHit = {
  kind: "floor" | "top" | "side";
  x: number;
  y: number;
  z: number;
  /** World normal, horizontal and unit length for `side`. */
  nx: number;
  nz: number;
  /** From the camera's pick ray origin. */
  distance: number;
};

/**
 * Takes over primary pointer input on the world while set (camera orbit, two-finger
 * gestures and right-click stay with the game). Each handler returns true to consume.
 */
export type CanvasPointerTool = {
  pointerDown: (e: PointerEvent) => boolean;
  pointerMove: (e: PointerEvent) => boolean;
  pointerUp: (e: PointerEvent, cancelled: boolean) => boolean;
  /** A second finger landed: drop whatever the first one was doing. */
  cancel: () => void;
};

type InspectorTilePreviewPort = {
  canvas: HTMLCanvasElement;
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
  /** Floor + block parent (origin at tile center). */
  content: THREE.Group;
  blockSlot: THREE.Group;
  floor: THREE.Mesh;
  resizeObserver: ResizeObserver;
  lastSig: string;
};

type WardrobePreviewFloorTile = {
  mesh: THREE.Mesh;
  geo: THREE.PlaneGeometry;
  mat: THREE.MeshBasicMaterial;
};

type WardrobeAvatarPreviewPort = {
  canvas: HTMLCanvasElement;
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
  rootGroup: THREE.Group;
  avatarGroup: THREE.Group;
  floorTiles: WardrobePreviewFloorTile[];
  blockGroups: THREE.Group[];
  resizeObserver: ResizeObserver;
  wallet: string;
  displayName: string;
  cameraOrbitYawRad: number;
  rafId: number | null;
  previewPhaseStart: number;
  deployableFx: PersistentDeployableFx | null;
  /**
   * `"room"` — Wardrobe Preview Backdrop (sky + floor patch).
   * `"stock"` — solid Black / White / Dark green (Sale Display try-on; click to cycle).
   */
  backdropMode: "room" | "stock";
  /** Index into {@link WARDROBE_PREVIEW_STOCK_BG_RGBS} when `backdropMode === "stock"`. */
  stockBgIndex: number;
  onCanvasPointerDown: ((ev: PointerEvent) => void) | null;
  cosmetics: {
    aura: string | null;
    nameplate: string | null;
    chatBubble: string | null;
    trail: string | null;
    deployable: string | null;
  };
};

/** Ortho half-extent (vertical, world units); larger = smaller subject in frame. */
const INSPECTOR_PREVIEW_HALF_V = 1.02;
/** Light neutral backdrop; slightly cool so gold / yellow blocks stay visible. */
const INSPECTOR_TILE_PREVIEW_BG = 0xd6dbe5;
/** Slightly shrink the tile + block together vs full-size preview. */
const INSPECTOR_PREVIEW_SCENE_SCALE = 0.72;
/**
 * Sale Display Buy / try-on - solid stock backdrop (click canvas to cycle).
 * Profile Wardrobe uses the room sky + floor patch instead ({@link bindWardrobeAvatarPreviewCanvas}).
 */
/** Black → White → Dark green (press canvas to cycle). */
const WARDROBE_PREVIEW_STOCK_BG_RGBS = [0x000000, 0xffffff, 0x0b3d2e] as const;
const WARDROBE_PREVIEW_FRUSTUM_HALF_V = 1.05;
const WARDROBE_PREVIEW_CAMERA_OFFSET = 18;
const WARDROBE_PREVIEW_LOOK_AT_Y = 0.55;
const WARDROBE_PREVIEW_CHAT_BUBBLE_KEY = "wardrobePreviewChatBubble";
const WARDROBE_PREVIEW_CHAT_BUBBLE_PRESET_KEY = "wardrobePreviewChatBubblePreset";
/** Billboard object-preview plane is 40% smaller than full-size dock bake. */
const INSPECTOR_BILLBOARD_PREVIEW_SCALE = 0.6;
/** Extra shrink for Buildings-tab billboard tool thumbnail (128px bake). */
const DOCK_STRIP_BILLBOARD_THUMB_SCALE = 0.48;
/** Fixed raster size for dock tool / terrain-shape PNG thumbnails (HUD `<img>`). */
const DOCK_STRIP_THUMB_PX = 128;
/** y=0 ground plane (world). */
const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

const PATH_Y = 0.06;
const PATH_LINE_OPACITY_FULL = 0.95;
/** Time for the path line to fade out when cleared or goal reached. */
const PATH_FADE_DURATION_SEC = 0.22;

/**
 * Identicon billboard (2D sprite); half-height in world units - bottom at y=0, center at this value.
 * Diameter = 2 × this (matches former sphere footprint).
 */
const AVATAR_SPHERE_RADIUS = 0.4;

const NAME_LABEL_FONT =
  '600 20px system-ui, "Segoe UI", sans-serif';
/** Same metrics as {@link NAME_LABEL_FONT}; used when tab is hidden / NIM send flow (italic only, no icon). */
const NAME_LABEL_FONT_AWAY =
  'italic 600 20px system-ui, "Segoe UI", sans-serif';
const NAME_LABEL_TEXT_ACTIVE = "#e8edf2";
/** Slightly transparent name when inactive (away tab / NIM send flow). */
const NAME_LABEL_TEXT_AWAY = "rgba(232, 237, 242, 0.72)";
const NAME_LABEL_PILL_ACTIVE = "rgba(0,0,0,0.48)";
const NAME_LABEL_PILL_AWAY = "rgba(0,0,0,0.36)";
const CHAT_BUBBLE_FONT =
  '500 17px system-ui, "Segoe UI", sans-serif';
const NAME_LABEL_MAX_PX = 280;
/** Canvas supersampling for name pills so text stays crisp when scaled up (e.g. wardrobe preview). */
const NAME_LABEL_RASTER = 2;
/** On-screen height (px) for the name pill; scales with ortho zoom so text stays readable. */
const NAME_LABEL_SCREEN_HEIGHT_PX = 24;
/** Smaller name pills in stream cinema (top-down overview). */
const STREAM_NAME_LABEL_SCREEN_HEIGHT_PX = 14;
const STREAM_NAME_LABEL_MAX_PX = 168;
/** Sale Display product titles - smaller than avatar nameplates (24px). */
const SALE_DISPLAY_NAME_LABEL_SCREEN_HEIGHT_PX = 18;
const SALE_DISPLAY_NAME_LABEL_MAX_PX = 200;
/** Target screen height for chat bubbles (similar to name labels for consistent readability). */
const CHAT_BUBBLE_MIN_HEIGHT_PX = 30;
const CHAT_MAX_PX = 260;
const CHAT_MAX_WIDTH_SCREEN_PX = 450; // Maximum screen width when zoomed in (more generous)
const CHAT_LINE_HEIGHT_PX = 22;
/** Emoji-only bubbles scale this much larger on screen than normal chat (HUD log unchanged). */
const CHAT_BUBBLE_EMOJI_SCREEN_SCALE = 1.3;
/** Canvas supersampling: sharper sprites when scaled. */
const CHAT_BUBBLE_RASTER_NORMAL = 2;
const CHAT_BUBBLE_RASTER_EMOJI = 2;
const CHAT_VISIBLE_MS = 5000;
const CHAT_FADE_MS = 600;
/** Our own words dim over our head, as in the log, when the server takes longer than this. */
const CHAT_SENDING_DIM_MS = 400;
/** Gap between identicon bottom (y=0) and name label (screen px → world in Game). */
const NAME_GAP_BELOW_IDENTICON_PX = 2;
/** "Typing…" indicator above the name tag (world scales with zoom). */
const TYPING_DOTS_SCREEN_HEIGHT_PX = 12;
const TYPING_DOTS_RASTER = 2;
const TYPING_DOTS_W = 44;
const TYPING_DOTS_H = 16;

type ChatBubbleEntry = {
  sprite: THREE.Sprite;
  material: THREE.SpriteMaterial;
  texture: THREE.CanvasTexture;
  startedAt: number;
  texWidth: number;
  texHeight: number;
  /** Larger on-screen bubble for emoji-only messages (quick reactions). */
  emojiOnly: boolean;
  /** Our own words, which the server has not repeated yet. */
  sending: boolean;
  /** Texture version last asked to be drawn. */
  shownVersion?: number;
};

type TypingIndicatorEntry = {
  sprite: THREE.Sprite;
  material: THREE.SpriteMaterial;
  texture: THREE.CanvasTexture;
  /** Texture version last asked to be drawn. */
  shownVersion?: number;
  canvas: HTMLCanvasElement;
  /** Logical width/height in px (unscaled canvas coordinates). */
  texWidth: number;
  texHeight: number;
  lastAnimStep: number;
};

/** Same rule as HUD: only emoji / VS16 / ZWJ / spaces, no letters or digits. */
function isEmojiOnlyBubbleText(text: string): boolean {
  const t = text.trim();
  if (!t || t.length > 32) return false;
  if (/[\p{L}\p{N}]/u.test(t)) return false;
  return /^[\s\p{Extended_Pictographic}\uFE0F\u200D]+$/u.test(t);
}

function makeTypingIndicatorEntry(): TypingIndicatorEntry {
  const canvas = document.createElement("canvas");
  canvas.width = TYPING_DOTS_W * TYPING_DOTS_RASTER;
  canvas.height = TYPING_DOTS_H * TYPING_DOTS_RASTER;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.renderOrder = 1001;
  return {
    sprite,
    material: mat,
    texture: tex,
    canvas,
    texWidth: TYPING_DOTS_W,
    texHeight: TYPING_DOTS_H,
    lastAnimStep: -1,
  };
}

function drawTypingDotsToCanvas(
  entry: TypingIndicatorEntry,
  step: number
): void {
  const { canvas, texture, texHeight: h } = entry;
  const ctx = canvas.getContext("2d")!;
  const r = TYPING_DOTS_RASTER;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(r, 0, 0, r, 0, 0);
  const lit = 1 + (step % 3);
  const dotR = 2.2;
  const y = h * 0.5;
  for (let i = 0; i < 3; i++) {
    const on = i < lit;
    ctx.fillStyle = on
      ? "rgba(226, 232, 240, 0.98)"
      : "rgba(148, 163, 184, 0.4)";
    ctx.beginPath();
    ctx.arc(10 + i * 12, y, dotR, 0, Math.PI * 2);
    ctx.fill();
  }
  texture.needsUpdate = true;
}

function createNameLabelSprite(
  displayName: string,
  opts?: {
    away?: boolean;
    borderColor?: string;
    /** Nameplate Slot preset; a Look with a fill/ornament replaces the plain pill. */
    nameplatePreset?: string | null;
    /** When set, draw a circle badge with this Level to the left of the nameplate pill. */
    playerLevel?: number | null;
    /** Paid membership: the level badge becomes a coloured hexagon. */
    membership?: PlayerState["membership"];
    /** Reserve a circle inside the pill, left of the name, for an owner identicon. */
    identiconSlot?: boolean;
  }
): {
  sprite: THREE.Sprite;
  texture: THREE.CanvasTexture;
  canvas: HTMLCanvasElement;
  /** Logical pixels (pre-raster) of the reserved identicon disc. */
  identiconDisc: { cx: number; cy: number; d: number } | null;
} {
  const away = Boolean(opts?.away);
  const level = nameplatePlayerLevel(opts?.playerLevel ?? null);
  const look = nameplateLookFor(opts?.nameplatePreset ?? null);
  const padX = 10 + nameplateOrnamentPad(look);
  const radius = 9;
  const pillH = 32;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  const labelFont = away ? NAME_LABEL_FONT_AWAY : NAME_LABEL_FONT;
  const levelFont = "700 15px system-ui, Segoe UI, sans-serif";
  const identiconSlot = Boolean(opts?.identiconSlot);
  const iconD = identiconSlot ? 22 : 0;
  const iconGap = identiconSlot ? 6 : 0;
  const iconPad = identiconSlot ? 5 : 0;
  const leading = identiconSlot ? iconPad + iconD + iconGap : padX;
  ctx.font = labelFont;
  let text =
    displayName.length > 36 ? `${displayName.slice(0, 34)}…` : displayName;
  let tw = ctx.measureText(text).width;
  const maxTextW = NAME_LABEL_MAX_PX - leading - padX;
  while (tw > maxTextW && text.length > 3) {
    text = `${text.slice(0, -2)}…`;
    tw = ctx.measureText(text).width;
  }
  const pillW = Math.ceil(Math.max(36, leading + tw + padX));

  const levelText = level !== null ? String(level) : "";
  ctx.font = levelFont;
  const levelTw = level !== null ? ctx.measureText(levelText).width : 0;
  // Outside the nameplate; slightly overlaps the pill's left edge.
  const badgeR =
    level !== null ? Math.max(15, Math.ceil(levelTw / 2) + 7) : 0;
  const badgeGap = level !== null ? -8 : 0;
  const badgeSpan = level !== null ? badgeR * 2 + badgeGap : 0;

  const w = pillW + badgeSpan;
  const h = Math.max(pillH, level !== null ? badgeR * 2 : pillH);
  const r = NAME_LABEL_RASTER;
  canvas.width = Math.ceil(w * r);
  canvas.height = Math.ceil(h * r);
  ctx.setTransform(r, 0, 0, r, 0, 0);

  const pillX = badgeSpan;
  const pillY = (h - pillH) / 2;
  ctx.font = labelFont;
  ctx.textBaseline = "middle";
  if (look) {
    ctx.save();
    if (away) ctx.globalAlpha = 0.78;
    paintNameplatePill(
      ctx,
      look,
      pillX,
      pillY,
      pillW,
      pillH,
      radius,
      away ? NAME_LABEL_PILL_AWAY : NAME_LABEL_PILL_ACTIVE
    );
    ctx.restore();
  } else {
    ctx.fillStyle = away ? NAME_LABEL_PILL_AWAY : NAME_LABEL_PILL_ACTIVE;
    ctx.beginPath();
    ctx.roundRect(pillX, pillY, pillW, pillH, radius);
    ctx.fill();
    if (opts?.borderColor) {
      ctx.strokeStyle = opts.borderColor;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  if (level !== null) {
    const cx = badgeR;
    const cy = h / 2;
    if (opts?.membership) {
      ctx.save();
      if (away) ctx.globalAlpha = 0.78;
      paintMemberBadge(ctx, opts.membership, cx, cy, badgeR);
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(cx, cy, badgeR - 0.5, 0, Math.PI * 2);
      ctx.fillStyle = away ? "rgba(30, 41, 59, 0.92)" : "rgba(15, 23, 42, 0.92)";
      ctx.fill();
      ctx.strokeStyle = away
        ? "rgba(226, 232, 240, 0.65)"
        : "rgba(248, 250, 252, 0.9)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.font = levelFont;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = away ? NAME_LABEL_TEXT_AWAY : NAME_LABEL_TEXT_ACTIVE;
    ctx.fillText(levelText, cx, cy + 0.5);
  }

  const identiconDisc = identiconSlot
    ? {
        cx: pillX + iconPad + iconD / 2,
        cy: pillY + pillH / 2,
        d: iconD,
      }
    : null;
  if (identiconDisc) {
    ctx.beginPath();
    ctx.arc(identiconDisc.cx, identiconDisc.cy, iconD / 2, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(15, 23, 42, 0.55)";
    ctx.fill();
  }

  ctx.font = labelFont;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle =
    look?.text && !away ? look.text : away ? NAME_LABEL_TEXT_AWAY : NAME_LABEL_TEXT_ACTIVE;
  const textX = identiconDisc
    ? pillX + iconPad + iconD + iconGap
    : pillX + padX;
  ctx.fillText(text, textX, pillY + pillH / 2 + 0.5);
  if (look) paintNameplateOrnaments(ctx, look, pillX, pillY, pillW, pillH);
  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
    })
  );
  sprite.renderOrder = 999;
  sprite.userData.nameLabelTexW = w;
  sprite.userData.nameLabelTexH = h;
  /*
   * Name labels are decorative chrome on top of an authoritative avatar group, not part of the
   * pickable body. Per the "Client-only visuals on authoritative world objects" principle in
   * `docs/THE-LARGER-SYSTEM.md`, decorative children must not steal raycasts from the geometry
   * they sit above. Without this, the sprite (drawn with `depthTest: false` and high `renderOrder`)
   * wins avatar / right-click picks whenever a player's name plate visually overlaps the target
   * underneath - most painfully on touch (`pickClosestAvatarGroupAt` in `onPointerDown`) where a
   * tap meant for a block under another player's nameplate opens the player profile instead.
   * Suppressing the sprite raycast lets the ray continue to the body mesh (avatar still pickable
   * when the body itself is on the ray) or to the next pick step (block / floor).
   */
  sprite.userData[SKIP_BLOCK_PICK_AND_BOUNDS] = true;
  sprite.raycast = (_raycaster: THREE.Raycaster, _intersects: THREE.Intersection[]) => {};
  /* World scale set in Game.syncNameLabelScaleAndPosition from screen px + frustum. */
  sprite.scale.set(1, 1, 1);
  sprite.position.y = 0;
  return { sprite, texture: tex, canvas, identiconDisc };
}

/** Clip the reserved name-pill disc and draw the owner identicon into it. */
function paintNameLabelIdenticon(
  canvas: HTMLCanvasElement,
  texture: THREE.CanvasTexture,
  disc: { cx: number; cy: number; d: number },
  img: CanvasImageSource
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const r = NAME_LABEL_RASTER;
  ctx.setTransform(r, 0, 0, r, 0, 0);
  ctx.save();
  ctx.beginPath();
  ctx.arc(disc.cx, disc.cy, disc.d / 2 - 0.25, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(img, disc.cx - disc.d / 2, disc.cy - disc.d / 2, disc.d, disc.d);
  ctx.restore();
  texture.needsUpdate = true;
}

/** person-1 from nimiq-icons, viewBox 0 0 11 12. */
const DIRECTORY_PERSON_ICON_W = 11;
const DIRECTORY_PERSON_ICON_H = 12;
const DIRECTORY_PERSON_ICON_PATHS = [
  "M3.288 7.86A6.8 6.8 0 00.462 9.048 1.18 1.18 0 000 9.993v1.485a.24.24 0 00.239.24H10.76a.24.24 0 00.239-.24V9.993a1.18 1.18 0 00-.462-.946 6.8 6.8 0 00-2.826-1.186.24.24 0 00-.23.083c-.054.066-.581 1.381-1.982 1.381-1.358 0-1.94-1.332-1.982-1.381a.24.24 0 00-.23-.083",
  "M6.736 7.413A3.35 3.35 0 008.85 4.304v-.956a3.348 3.348 0 10-6.696 0v.956a3.342 3.342 0 004.583 3.11M3.11 4.304v-.838a.12.12 0 01.12-.12h.358c.615 0 1.86.152 2.783-.855a.12.12 0 01.176 0c.34.372.781.635 1.27.754a.104.104 0 01.078.1v.96a2.392 2.392 0 11-4.784 0z",
] as const;
/** On-screen height of the person-count chip. Glyphs land near the room-name size. */
const DIRECTORY_OCCUPANCY_SCREEN_HEIGHT_PX = 22;

/** Same preview as the server: a stable 1-12 count from the room id. */
function directoryPreviewPlayerCount(roomId: string): number {
  let hash = 2166136261;
  for (let i = 0; i < roomId.length; i++) {
    hash ^= roomId.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return 1 + ((hash >>> 0) % 12);
}

/** Owner face that hovers inside a Public Rooms teleporter. */
function createDirectoryIdenticonSprite(): THREE.Sprite {
  const mat = new THREE.SpriteMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.center.set(0.5, 0.5);
  sprite.renderOrder = 1000;
  sprite.userData[SKIP_BLOCK_PICK_AND_BOUNDS] = true;
  sprite.raycast = () => {};
  sprite.scale.set(1, 1, 1);
  return sprite;
}

/** Person icon then occupant count, stacked above a directory room name. */
function createOccupancyLabelSprite(count: number): {
  sprite: THREE.Sprite;
  texture: THREE.CanvasTexture;
} {
  const text = String(Math.max(0, Math.floor(count)));
  const padX = 8;
  const iconH = 18;
  const iconGap = 5;
  const pillH = 28;
  const font = '700 20px system-ui, "Segoe UI", sans-serif';
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  ctx.font = font;
  const tw = ctx.measureText(text).width;
  const iconW = iconH * (DIRECTORY_PERSON_ICON_W / DIRECTORY_PERSON_ICON_H);
  const pillW = Math.ceil(padX + iconW + iconGap + tw + padX);
  const r = NAME_LABEL_RASTER;
  canvas.width = Math.ceil(pillW * r);
  canvas.height = Math.ceil(pillH * r);
  ctx.setTransform(r, 0, 0, r, 0, 0);
  ctx.beginPath();
  ctx.roundRect(0, 0, pillW, pillH, 8);
  ctx.fillStyle = NAME_LABEL_PILL_ACTIVE;
  ctx.fill();
  const scale = iconH / DIRECTORY_PERSON_ICON_H;
  ctx.save();
  ctx.translate(padX, (pillH - iconH) / 2);
  ctx.scale(scale, scale);
  ctx.fillStyle = NAME_LABEL_TEXT_ACTIVE;
  for (const d of DIRECTORY_PERSON_ICON_PATHS) {
    ctx.fill(new Path2D(d));
  }
  ctx.restore();
  ctx.font = font;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = NAME_LABEL_TEXT_ACTIVE;
  ctx.fillText(text, padX + iconW + iconGap, pillH / 2 + 0.5);
  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
    })
  );
  sprite.renderOrder = 999;
  sprite.userData.nameLabelTexW = pillW;
  sprite.userData.nameLabelTexH = pillH;
  sprite.userData[SKIP_BLOCK_PICK_AND_BOUNDS] = true;
  sprite.raycast = () => {};
  sprite.scale.set(1, 1, 1);
  return { sprite, texture: tex };
}

function wrapChatLines(
  ctx: CanvasRenderingContext2D,
  raw: string,
  maxW: number
): string[] {
  const text = raw.length > 200 ? `${raw.slice(0, 198)}…` : raw;
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const tryLine = line ? `${line} ${word}` : word;
    if (ctx.measureText(tryLine).width <= maxW) {
      line = tryLine;
    } else {
      if (line) lines.push(line);
      line =
        ctx.measureText(word).width > maxW
          ? word.slice(0, Math.max(1, Math.floor(maxW / 8))) + "…"
          : word;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 5);
}

function createChatBubbleSprite(
  text: string,
  opts?: {
    emojiOnly?: boolean;
    flagCode?: string | null;
    mosquito?: boolean;
    bubblePreset?: string | null;
  }
): {
  sprite: THREE.Sprite;
  texture: THREE.CanvasTexture;
  width: number;
  height: number;
} {
  const emojiOnly = opts?.emojiOnly ?? false;
  const bubbleLook = bubbleLookFor(opts?.bubblePreset ?? null);
  const bubbleFont = bubbleLook?.font ?? CHAT_BUBBLE_FONT;
  // Sole flag, or mosquito when this client has no glyph, render as Twemoji.
  const flagCode = opts?.flagCode ?? null;
  const mosquito = opts?.mosquito === true;
  const glyphImage = Boolean(flagCode) || mosquito;
  const raster = emojiOnly
    ? CHAT_BUBBLE_RASTER_EMOJI
    : CHAT_BUBBLE_RASTER_NORMAL;
  const padX = 5;
  const padY = 4;
  const radius = bubbleLook?.radius ?? 10;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { alpha: true })!;
  ctx.font = bubbleFont;
  const lines = glyphImage
    ? [" "]
    : wrapChatLines(ctx, text.trim() || " ", CHAT_MAX_PX);
  const lineWidths = lines.map((ln) => Math.ceil(ctx.measureText(ln).width));
  const maxLineW = glyphImage
    ? CHAT_LINE_HEIGHT_PX
    : Math.max(1, ...lineWidths);
  const innerW = Math.min(CHAT_MAX_PX, maxLineW);
  const w = Math.ceil(innerW + padX * 2);
  const lineH = CHAT_LINE_HEIGHT_PX;
  const h = Math.ceil(padY * 2 + lines.length * lineH);

  canvas.width = Math.max(1, Math.floor(w * raster));
  canvas.height = Math.max(1, Math.floor(h * raster));
  ctx.setTransform(raster, 0, 0, raster, 0, 0);
  ctx.font = bubbleFont;
  ctx.textBaseline = "middle";
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  const hair = Math.max(1, 2 / raster);

  // Drop shadow (bubble)
  ctx.fillStyle = "rgba(0, 0, 0, 0.25)";
  ctx.beginPath();
  ctx.roundRect(2, 2, w, h, radius);
  ctx.fill();

  if (bubbleLook) {
    paintBubble(ctx, bubbleLook, w, h, hair);
    ctx.font = bubbleFont;
    ctx.textBaseline = "middle";
  } else {
    const gradient = ctx.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, "rgba(255, 255, 255, 0.98)");
    gradient.addColorStop(1, "rgba(248, 250, 252, 0.98)");
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, radius);
    ctx.fill();

    ctx.strokeStyle = "rgba(203, 213, 225, 0.8)";
    ctx.lineWidth = hair;
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, radius);
    ctx.stroke();
  }

  ctx.textAlign = "center";
  ctx.shadowColor = "rgba(0, 0, 0, 0.12)";
  ctx.shadowBlur = 2 / raster;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 1 / raster;
  ctx.fillStyle = bubbleLook?.text ?? "#1e293b";
  const mixedMosquito =
    !glyphImage && mosquitoNeedsTwemoji() && text.includes(MOSQUITO_EMOJI);
  if (!glyphImage) {
    lines.forEach((ln, i) => {
      if (mixedMosquito && ln.includes(MOSQUITO_EMOJI)) return;
      const cy = padY + i * lineH + lineH / 2;
      ctx.fillText(ln, w / 2, cy);
    });
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;

  if (flagCode) {
    // Draw the flag image centered (loads async, so redraw the texture once it is ready).
    const fs = lineH;
    const fx = (w - fs) / 2;
    const fy = (h - fs) / 2;
    const drawFlag = (img: HTMLImageElement): void => {
      ctx.drawImage(img, fx, fy, fs, fs);
      tex.needsUpdate = true;
    };
    const ready = getFlagImageIfReady(flagCode);
    if (ready) drawFlag(ready);
    else void loadFlagImage(flagCode).then((img) => img && drawFlag(img));
  } else if (mosquito) {
    const fs = lineH;
    const fx = (w - fs) / 2;
    const fy = (h - fs) / 2;
    const drawMosquito = (img: HTMLImageElement): void => {
      ctx.drawImage(img, fx, fy, fs, fs);
      tex.needsUpdate = true;
    };
    const ready = getMosquitoImageIfReady();
    if (ready) drawMosquito(ready);
    else void loadMosquitoImage().then((img) => img && drawMosquito(img));
  } else if (mixedMosquito) {
    const paintMixed = (img: HTMLImageElement | null): void => {
      lines.forEach((ln, i) => {
        if (!ln.includes(MOSQUITO_EMOJI)) return;
        const cy = padY + i * lineH + lineH / 2;
        if (!img) {
          ctx.fillText(ln, w / 2, cy);
          return;
        }
        const layout = layoutLineWithMosquitoGlyphs(
          ln,
          (s) => ctx.measureText(s).width,
          lineH
        );
        let x = w / 2 - layout.totalWidth / 2;
        ctx.textAlign = "left";
        for (const seg of layout.segs) {
          if (seg.kind === "text") {
            ctx.fillText(seg.text, x, cy);
          } else {
            ctx.drawImage(img, x, cy - lineH / 2, lineH, lineH);
          }
          x += seg.width;
        }
        ctx.textAlign = "center";
      });
      tex.needsUpdate = true;
    };
    const ready = getMosquitoImageIfReady();
    if (ready) paintMixed(ready);
    else void loadMosquitoImage().then((img) => paintMixed(img));
  }

  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
    })
  );
  sprite.renderOrder = 1000;
  sprite.scale.set(1, 1, 1);
  return { sprite, texture: tex, width: w, height: h };
}

function tileKeyFromInstancedPick(
  obj: THREE.Object3D,
  instanceId: number | undefined
): string | null {
  if (!(obj instanceof THREE.InstancedMesh) || instanceId === undefined) {
    return null;
  }
  const keys = obj.userData["instancedBlockTileKeys"] as string[] | undefined;
  return keys?.[instanceId] ?? null;
}

/** Used when the server does not say how long a mined block rests. */
const MINED_BLOCK_COOLDOWN_MS = 60_000;
/** Height left right after mining, and just before the block is gold again. */
const MINED_BLOCK_STUB = 0.2;
const MINED_BLOCK_NEARLY = 0.9;
const MINED_BLOCK_DARK = new THREE.Color(0x1a1a1a);
const MINED_BLOCK_WARM = new THREE.Color(0x6e5312);
/** Growing a block takes a minute: a few steps a second look smooth. */
const REGROW_STEP_MS = 200;

/** A mined gold block on its way back: a low dark stub that grows until it can be mined again. */
type RegrowingBlock = {
  body: THREE.Group;
  mat: THREE.MeshStandardMaterial;
  hVis: number;
  shrinks: boolean;
  fromMs: number;
  durationMs: number;
};

function poseRegrowingBlock(r: RegrowingBlock, nowMs: number): void {
  const k = Math.min(1, Math.max(0, (nowMs - r.fromMs) / r.durationMs));
  const height = r.shrinks ? MINED_BLOCK_STUB + (MINED_BLOCK_NEARLY - MINED_BLOCK_STUB) * k : 1;
  r.body.scale.y = height;
  r.body.position.y = (-r.hVis / 2) * (1 - height);
  r.mat.color.lerpColors(MINED_BLOCK_DARK, MINED_BLOCK_WARM, k * k);
}

/** GPU particles around active (minable) claimable blocks. */
const MINEABLE_SPARKLE_COUNT = 48;
/** How far the shell swells and shrinks around its rest size. */
const MINEABLE_SPARKLE_BREATHE = 0.065;

/**
 * Sparkles and signs that are all off screen don't need a new frame, but their redraws also
 * showed whatever changed without asking for one (a texture that finished loading, a new
 * name tag). With only those left, such a change still shows within this time.
 */
const HIDDEN_AMBIENT_REDRAW_MS = 100;

/**
 * Snow, clouds, sign glows and sparkles are slow. While nothing else moves they share about 30
 * pictures a second. Just under two frames of a 60 or 75 Hz screen, so an early frame counts.
 */
const AMBIENT_FRAME_MS = 26;

/**
 * Decorative children inside an authoritative `THREE.Group` (placed block, avatar) carrying this
 * flag are **purely visual**: omitted from build-mode selection `Box3`, and they should not
 * participate in any raycast (block picks, avatar picks, etc.). Originally introduced for placed-
 * block VFX (mineable sparkles, future auras); also applied to nameplate sprites so they do not
 * shadow taps / right-clicks aimed at geometry behind them. See "Client-only visuals on
 * authoritative world objects" in `docs/THE-LARGER-SYSTEM.md`.
 */
const SKIP_BLOCK_PICK_AND_BOUNDS = "skipBlockPickAndBounds";

function makeMineableSparklePoints(hVis: number, vis: number): THREE.Points {
  const n = MINEABLE_SPARKLE_COUNT;
  /** Tight shell just outside the mesh hull (depthTest off keeps glints visible). */
  const sphereR =
    0.42 * Math.hypot(BLOCK_SIZE * vis, hVis, BLOCK_SIZE * vis) + 0.012;
  const base = new Float32Array(n * 3);
  const phases = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const u = Math.random();
    const v = Math.random();
    const theta = 2 * Math.PI * u;
    const phi = Math.acos(2 * v - 1);
    const sinp = Math.sin(phi);
    base[i * 3] = sphereR * sinp * Math.cos(theta);
    base[i * 3 + 1] = sphereR * Math.cos(phi) * 0.9;
    base[i * 3 + 2] = sphereR * sinp * Math.sin(theta);
    phases[i] = Math.random() * Math.PI * 2;
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.BufferAttribute(base.slice(), 3));
  /** World-space point radius so glints scale with orthographic zoom like block geometry (unlike fixed px). */
  const minSpan = Math.min(BLOCK_SIZE * vis, hVis);
  const pointWorldSize = minSpan * 0.03;
  const mat = new THREE.PointsMaterial({
    /** No `map` - small hardware squares (crisp, pixel-ish when zoomed in). */
    color: 0xfffff8,
    size: pointWorldSize,
    sizeAttenuation: true,
    transparent: true,
    opacity: 1,
    depthWrite: false,
    /** Most shell points lie *behind* block faces from isometric views; depth-on discards them. */
    depthTest: false,
    toneMapped: false,
    blending: THREE.AdditiveBlending,
  });
  // The points move every frame: bounds for the widest they get.
  geom.boundingSphere = new THREE.Sphere(
    new THREE.Vector3(),
    sphereR * (1 + MINEABLE_SPARKLE_BREATHE)
  );
  const pts = new THREE.Points(geom, mat);
  pts.renderOrder = 12;
  pts.userData.isMineableSparkle = true;
  pts.userData[SKIP_BLOCK_PICK_AND_BOUNDS] = true;
  pts.userData.sparkleBasePositions = base;
  pts.userData.sparklePhases = phases;
  /** Decorative shell must not steal picks or inflate the white selection wireframe. */
  pts.raycast = (_raycaster: THREE.Raycaster, _intersects: THREE.Intersection[]) => {};
  return pts;
}

/** World-space AABB of solid block meshes only (excludes {@link SKIP_BLOCK_PICK_AND_BOUNDS} children). */
function blockGroupWorldBoundsForSelectionOutline(
  group: THREE.Object3D
): THREE.Box3 | null {
  group.updateMatrixWorld(true);
  const box = new THREE.Box3();
  let any = false;
  group.traverse((obj: THREE.Object3D) => {
    if (obj.userData[SKIP_BLOCK_PICK_AND_BOUNDS]) return;
    if (obj instanceof THREE.Mesh) {
      const b = new THREE.Box3().setFromObject(obj);
      if (b.isEmpty()) return;
      if (!any) {
        box.copy(b);
        any = true;
      } else {
        box.union(b);
      }
    }
  });
  return any ? box : null;
}

function disposePlacedBlockGroupContents(g: THREE.Object3D): void {
  g.traverse((child: THREE.Object3D) => {
    if (child instanceof THREE.Mesh) {
      if (!child.geometry.userData.shared) child.geometry.dispose();
      (child.material as THREE.Material).dispose();
    } else if (child instanceof THREE.Points) {
      child.geometry.dispose();
      (child.material as THREE.Material).dispose();
    } else if (child instanceof THREE.Sprite) {
      const mat = child.material as THREE.SpriteMaterial;
      if (child.userData.isSignpostHintIcon) {
        mat.map = null;
      }
      mat.dispose();
    } else if (child instanceof THREE.LineSegments) {
      child.geometry.dispose();
      if (!child.userData.prefabSaveOutline) {
        (child.material as THREE.Material).dispose();
      }
    }
  });
}

/**
 * If `newPath` equals `oldPath.slice(k)` for some k, returns k (tiles dropped from the start).
 * Otherwise null (new click or path jumped).
 */
const FLOATING_REWARD_TEXT_OUTLINE_PX = 10;
const FLOATING_REWARD_LOGO_OUTLINE_PX = 3;
const FLOATING_REWARD_DEFAULT_DURATION_MS = 2000;
/** Plain floaters (spring motion): extra time for damped settle before fade-out. */
const FLOATING_SPRING_DURATION_MS = 2600;
/** `floatingTexts` map key for {@link Game.showSelfPlayerActionMessage} (single slot; replace removes previous). */
const SELF_PLAYER_ACTION_FLOAT_KEY = "__self_player_action__";
/** Mining reward floater stays 1s longer than generic floaters (TODO). */
const FLOATING_REWARD_MINING_DURATION_MS = 3000;
/** Mining payout label + `nq-hexagon` tint. */
const MINING_REWARD_FLOAT_COLOR = "#ffe30a";
const FLOATING_REWARD_MINING_FONT =
  'bold 40px "Muli", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen-Sans, Ubuntu, Cantarell, "Helvetica Neue", sans-serif';
const FLOATING_REWARD_MINING_GAP = 8;
const FLOATING_REWARD_MINING_CANVAS_H = 88;
/** Screen-fixed floater heights (world scale via {@link Game.pixelToWorldY}). */
const FLOATING_REWARD_PLAIN_SCREEN_HEIGHT_PX = 28;
/** Slightly larger plain floaters (e.g. inactive mineable block feedback). */
const FLOATING_REWARD_PLAIN_EMPHASIS_SCREEN_HEIGHT_PX = 34;
const FLOATING_REWARD_PLAIN_FONT = "bold 32px 'Muli', sans-serif";
/** The Shaper pedestal's deal-price tag height on screen (px). */
const GALLERY_PRICE_TAG_SCREEN_HEIGHT_PX = 24;
type GalleryPriceTag = {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  tex: THREE.CanvasTexture;
  w: number;
  h: number;
};
const FLOATING_REWARD_PLAIN_EMPHASIS_FONT = "bold 38px 'Muli', sans-serif";
const FLOATING_REWARD_MINING_SCREEN_HEIGHT_PX = 40;
const FLOATING_REWARD_TEXT_SHADOW_BLUR = 10;
const FLOATING_REWARD_TEXT_SHADOW_OFFSET_X = 4;
const FLOATING_REWARD_TEXT_SHADOW_OFFSET_Y = 5;
/** Extra canvas padding so shadow + outline are not clipped. */
const FLOATING_REWARD_TEXT_SHADOW_PAD =
  FLOATING_REWARD_TEXT_SHADOW_BLUR +
  Math.max(
    Math.abs(FLOATING_REWARD_TEXT_SHADOW_OFFSET_X),
    Math.abs(FLOATING_REWARD_TEXT_SHADOW_OFFSET_Y)
  );

function fillTextWithWhiteOutline(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  fillColor: string,
  outlinePx: number = FLOATING_REWARD_TEXT_OUTLINE_PX
): void {
  ctx.save();
  ctx.shadowColor = "rgba(255, 255, 255, 0.48)";
  ctx.shadowBlur = FLOATING_REWARD_TEXT_SHADOW_BLUR;
  ctx.shadowOffsetX = FLOATING_REWARD_TEXT_SHADOW_OFFSET_X;
  ctx.shadowOffsetY = FLOATING_REWARD_TEXT_SHADOW_OFFSET_Y;
  ctx.fillStyle = fillColor;
  ctx.fillText(text, x, y);
  ctx.restore();

  ctx.save();
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
  ctx.lineJoin = "round";
  ctx.miterLimit = 2;
  ctx.lineWidth = outlinePx;
  ctx.strokeStyle = "#000";
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fillColor;
  ctx.fillText(text, x, y);
  ctx.restore();
}

/** Decimal amount from a mining floater string such as `+1.0000 NIM`. */
function parseMiningRewardAmount(text: string): string | null {
  const trimmed = text.trim().replace(/\s*NIM\s*$/i, "").trim();
  const m = trimmed.match(/^\+(\d+\.\d+)$/);
  return m ? m[1]! : null;
}

function rasterPlainFloatingCanvas(
  label: string,
  color: string,
  emphasis = false
): { canvas: HTMLCanvasElement; screenHeightPx: number } {
  const font = emphasis
    ? FLOATING_REWARD_PLAIN_EMPHASIS_FONT
    : FLOATING_REWARD_PLAIN_FONT;
  const screenHeightPx = emphasis
    ? FLOATING_REWARD_PLAIN_EMPHASIS_SCREEN_HEIGHT_PX
    : FLOATING_REWARD_PLAIN_SCREEN_HEIGHT_PX;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  ctx.font = font;
  const metrics = ctx.measureText(label);
  const padX =
    40 +
    FLOATING_REWARD_TEXT_OUTLINE_PX * 2 +
    FLOATING_REWARD_TEXT_SHADOW_PAD * 2;
  const w = Math.ceil(metrics.width + padX);
  const h = emphasis ? 84 : 72;
  canvas.width = w;
  canvas.height = h;
  ctx.font = font;
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  fillTextWithWhiteOutline(ctx, label, w / 2, h / 2, color);
  return { canvas, screenHeightPx };
}

function formatMiningRewardLabel(amount: string): string {
  const n = Number(amount);
  if (!Number.isFinite(n)) return `${amount}NIM`;
  return `${n.toFixed(2)}NIM`;
}

function miningRewardTextHeightPx(ctx: CanvasRenderingContext2D, label: string): number {
  const m = ctx.measureText(label);
  const fromMetrics = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  if (fromMetrics > 0) return fromMetrics;
  return 40;
}

function rasterMiningRewardFloatingCanvas(
  amount: string,
  color: string
): { canvas: HTMLCanvasElement; screenHeightPx: number } {
  const label = formatMiningRewardLabel(amount);
  const font = FLOATING_REWARD_MINING_FONT;
  const screenHeightPx = FLOATING_REWARD_MINING_SCREEN_HEIGHT_PX;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  ctx.font = font;
  const tw = ctx.measureText(label).width;
  const textH = miningRewardTextHeightPx(ctx, label);
  const gap = FLOATING_REWARD_MINING_GAP;
  const logoH = textH;
  const logoW = nqHexagonLogoWidthForHeight(logoH);
  const padX =
    36 +
    FLOATING_REWARD_TEXT_OUTLINE_PX * 2 +
    FLOATING_REWARD_TEXT_SHADOW_PAD * 2;
  const innerW = logoW + gap + tw;
  const w = Math.ceil(innerW + padX);
  const h = FLOATING_REWARD_MINING_CANVAS_H;
  canvas.width = w;
  canvas.height = h;

  ctx.font = font;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  const cx = (w - innerW) / 2;
  const midY = h / 2;
  const lx = cx;
  const ly = midY - logoH / 2;

  drawNqHexagonWithWhiteOutline(
    ctx,
    lx,
    ly,
    logoW,
    logoH,
    color,
    FLOATING_REWARD_LOGO_OUTLINE_PX
  );

  fillTextWithWhiteOutline(ctx, label, cx + logoW + gap, midY, color);

  return { canvas, screenHeightPx };
}

type FloatingTextEntry = {
  sprite: THREE.Sprite;
  material: THREE.SpriteMaterial;
  texture: THREE.CanvasTexture;
  startedAt: number;
  startY: number;
  durationMs: number;
  verticalMotion: "classic" | "spring";
  texWidth: number;
  texHeight: number;
  screenHeightPx: number;
  /** When set, sprite is parented to the avatar group and rises above the identicon. */
  avatarGroup?: THREE.Group;
  /** Zoom-adaptive mining reward; re-rasterized when color changes. */
  miningReward?: {
    amount: string;
    color: string;
  };
};

type DieRollStart = Parameters<typeof rollPose>[1] & {
  key: string;
  fromKey: string;
  ms: number;
};

function findPrefixTerrainRemoved(
  oldPath: { x: number; z: number; layer: 0 | 1 }[],
  newPath: { x: number; z: number; layer: 0 | 1 }[]
): number | null {
  if (oldPath.length === 0 || newPath.length === 0) return null;
  if (newPath.length > oldPath.length) return null;
  const k = oldPath.length - newPath.length;
  for (let i = 0; i < newPath.length; i++) {
    const o = oldPath[k + i]!;
    const n = newPath[i]!;
    if (o.x !== n.x || o.z !== n.z || o.layer !== n.layer) return null;
  }
  return k;
}

export type StreamPanTune = {
  /** World-units per second (horizontal plane). */
  speed: number;
  /** Extra inset from room north edge (screen top); world +Z is south. */
  marginNorth: number;
  marginSouth: number;
  marginWest: number;
  marginEast: number;
};

export type StreamPanDebugInfo = {
  lookX: number;
  lookZ: number;
  halfW: number;
  halfH: number;
  west: number;
  east: number;
  north: number;
  south: number;
  roomMinZ: number;
  roomMaxZ: number;
  limitMinX: number;
  limitMaxX: number;
  limitMinZ: number;
  limitMaxZ: number;
  tune: StreamPanTune;
};

export type GameOverlayView = {
  roomId: string;
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
  /** Where the camera looks. */
  lookAt: Readonly<THREE.Vector3>;
  /** Height of the drawing buffer in pixels. */
  bufferHeight: number;
  /** False while blocks are still being built or growing in. */
  settled: boolean;
  /** Room change in progress. What is drawn for the last room should leave with this ring. */
  warp: RoomWarpRing | null;
  /** During a room change: the new blocks are all built, shown or not. */
  built: boolean;
  /** Changes whenever placed blocks or the chunks on screen do. */
  blocksSig: string;
  /** Chunks that have meshes right now. */
  residentChunks: ReadonlySet<string>;
  blockKeysInChunk: (chunkKey: string) => ReadonlySet<string>;
  block: (key: string) => Readonly<BlockStyleProps> | undefined;
  /** Draw one more frame. */
  requestFrame: () => void;
  /** Something slow is moving. Ask again every frame; it is drawn about 30 times a second. */
  requestAmbientFrame: () => void;
};

/** A room's own rule for where building is allowed. */
export type BuildTileRule = {
  canBuild(x: number, z: number): boolean;
  /** The player tried anyway. */
  onRefused(x: number, z: number): void;
};

/** Teleporter picker in a big room: tiles shown each way: all of build reach. */
const LAYOUT_PREVIEW_FOCUS_TILES = 18;

/** Wheel events from here on (px) are notches of a mouse wheel; a trackpad sends many small ones. */
const WHEEL_NOTCH_MIN = 40;
/** Share of the way left per second: e^-18. One notch takes about a quarter of a second. */
const WHEEL_GLIDE_RATE = 18;

export function prefersReducedMotion(): boolean {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;
}

/** A place the finger was at while building, and the tile it showed. */
type BuildAim = {
  atMs: number;
  clientX: number;
  clientY: number;
  /** Null where nothing can go. */
  tile: { x: number; z: number } | null;
  /** The stack level the ghost had. */
  level: number | null;
};

/** Camera target and orbit, and how far the view reaches from it (world units). */
export type SceneView = {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** How steeply it looks down, in radians. The usual game angle when left out. */
  tilt?: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
};

export class Game {
  readonly scene: THREE.Scene;
  readonly camera: THREE.OrthographicCamera;
  readonly renderer: THREE.WebGLRenderer;
  private readonly canvasHost: HTMLElement;
  private renderDirty = true;
  private continuousRenderUntilMono = 0;
  private lastRenderMono = 0;
  /** Ambience has moved since the last picture. */
  private ambientFrameWanted = false;
  private readonly viewCull = new ViewCull();
  private lastSceneMutation: { reason: string; atMono: number } | null = null;
  private readonly raycaster = new THREE.Raycaster();
  /** Ray from camera → signpost hint; ignores hits on the hint’s own block group. */
  private readonly signpostHintOcclRay = new THREE.Raycaster();
  private readonly signpostHintOcclCamW = new THREE.Vector3();
  private readonly signpostHintOcclHintW = new THREE.Vector3();
  private readonly signpostHintOcclDirW = new THREE.Vector3();
  /** Floor-tile → block groups for signpost occlusion narrowphase (lazy; dirty on mesh sync). */
  private readonly signpostHintOcclByTile = new Map<string, THREE.Object3D[]>();
  private readonly signpostHintOcclCandBuf: THREE.Object3D[] = [];
  private readonly signpostHintOcclCandSet = new Set<THREE.Object3D>();
  private readonly signpostHintGroupsBuf: THREE.Group[] = [];
  /** When true, rebuild `signpostHintGroupsBuf` from `blockMeshes` (signpost sprites only). */
  private signpostHintGroupsDirty = true;
  /** When true, `signpostHintOcclByTile` must be rebuilt before the next walk-mode occl pass. */
  private signpostHintOcclIndexDirty = true;
  /** Quantized camera XZ for throttling expensive signpost occlusion raycasts. */
  private signpostOcclCamQuantX = Number.NaN;
  private signpostOcclCamQuantZ = Number.NaN;
  private signpostOcclForce = true;
  private static readonly SIGNPOST_OCCL_REQUANT_TILES = 0.45;
  /** Skip residency recompute until the look-at moves this far (tiles). */
  private lastResidencyCheckX = Number.NaN;
  private lastResidencyCheckZ = Number.NaN;
  /** Extents at the last recompute: zooming out must load more without moving. */
  private lastResidencyHalfW = 0;
  private lastResidencyHalfH = 0;
  private static readonly RESIDENCY_CHECK_MOVE_TILES = 2;
  /** Zoom at which map-wide batches take over, and below which they stop again. */
  private static readonly OVERVIEW_BATCH_ON_FRUSTUM = 60;
  private static readonly OVERVIEW_BATCH_OFF_FRUSTUM = 50;
  /** Chebyshev pad (tiles) around camera→hint XZ segment for occlusion candidates. */
  private static readonly SIGNPOST_HINT_OCCL_TILE_PAD = 1;
  /**
   * Chunks with live terrain/floor meshes (mesh-only residency). Data stays in
   * placedObjects / floor key sets. See `.scratch/mesh-residency/PRD.md`.
   */
  private meshResidentChunks = new Set<string>();
  /** Sorted chunk-set signature; residency side-effects only when this changes. */
  private lastMeshResidencyChunkSig = "";
  private readonly meshBuildQueue: string[] = [];
  private readonly meshBuildQueueSet = new Set<string>();
  /** Room-entry Phase-in: holds new block and floor meshes hidden, then grows them in. */
  private readonly blockPhaseIn = new BlockPhaseIn();
  /** Dice on their way, by the block key of the tile they end on. */
  private readonly dieRolls = new Map<string, DieRollStart & { group: THREE.Group; startedAt: number }>();
  /** Keeps the old room on screen through a teleport, until the new one replaces it. */
  private readonly roomWarp: RoomWarp;
  private roomChangePending = false;
  private readonly portalFx: PortalFx;
  private readonly portalViewDir = new THREE.Vector3();
  /** Old-room objects owned elsewhere (Wilds), waiting for the next {@link captureRoomWarp}. */
  private roomGrowsInHandler: () => void = () => {};
  private roomWarpLeftovers: { obj: THREE.Object3D; dispose: () => void }[] = [];
  /** New-room objects owned elsewhere that should grow in with the ring. */
  private roomGuests: (() => Iterable<THREE.Object3D>) | null = null;
  /** The room's sky colour; the scene shows a blend from the last sky during phase-in. */
  private readonly roomSkyColor = new THREE.Color(TERRAIN_WATER_COLOR);
  private readonly phaseInSkyColor = new THREE.Color(0x000000);
  /** The sky the last room had, which the new one fades in from. */
  private readonly phaseInFromSky = new THREE.Color(TERRAIN_WATER_COLOR);
  /** Build time per frame while blocks are held hidden (nobody sees the hitch). */
  private static readonly MESH_BUILD_HELD_BUDGET_MS = 12;
  /** Max obstacle keys to mesh per tick while filling newly resident chunks. */
  private static readonly MESH_BUILD_KEYS_PER_TICK = 48;
  /** Extra-floor tile keys grouped by chunk for incremental residency (avoids O(all) scans). */
  private readonly extraFloorKeysByChunk = new Map<string, string[]>();
  private readonly ndc = new THREE.Vector2();
  private readonly hit = new THREE.Vector3();
  private selfAddress = "";
  /** Unlock Pad instance ids the local player has unlocked (client prediction + pathfinding). */
  private unlockedPadInstanceIds = new Set<string>();
  private selfMesh: THREE.Group | null = null;
  /** Authoritative position from server; selfMesh lerps toward extrapolated goal each frame. */
  private selfTargetPos: THREE.Vector3 | null = null;
  /** Next `syncState` must teleport the local mesh (same-WS room welcome). */
  private pendingRoomWelcomeSnap = false;
  /** Monotonic clock (ms) when the last self snapshot arrived from the server. */
  private selfLastServerRecvMs = 0;
  /** Last server horizontal velocity (world units/s) for local dead reckoning. */
  private selfServerVx = 0;
  private selfServerVz = 0;
  /** Client-only wardrobe shop try-on overrides (not persisted until equip/buy). */
  private selfCosmeticPreview: {
    aura?: string | null;
    nameplate?: string | null;
    chatBubble?: string | null;
    trail?: string | null;
  } = {};
  /**
   * Preset Gallery try-on. Separate from `selfCosmeticPreview` (the wardrobe's ephemeral
   * preview channel) so that world interactions which clear the wardrobe preview - e.g.
   * tapping/right-clicking the ground to move opens a context menu that dismisses any open
   * profile and fires `onRevertAllPreview` - can't wipe a gallery try-on. This channel only
   * clears when the player leaves the gallery room.
   */
  private galleryTryOnSlots: {
    aura?: string | null;
    nameplate?: string | null;
    chatBubble?: string | null;
    trail?: string | null;
  } = {};
  private readonly cosmeticGalleryEntries: Array<{
    showcase: CosmeticGalleryShowcaseWire;
    group: THREE.Group | null;
    plaque: THREE.Sprite;
    plaqueMat: THREE.SpriteMaterial;
    plaqueTex: THREE.CanvasTexture;
    chatBubble?: {
      sprite: THREE.Sprite;
      mat: THREE.SpriteMaterial;
      tex: THREE.CanvasTexture;
      width: number;
      height: number;
    };
    player: PlayerState;
    deployableFx: PersistentDeployableFx | null;
    /** Pedestal deal price, its own tag above the head (kept off the name label). */
    priceTag?: GalleryPriceTag;
    /** +1 / −1 while pacing a trail lane along +Z. */
    galleryLaneDir?: 1 | -1;
  }> = [];
  /** Admin-visible Sale Display silhouettes / bound fixtures (viewer-filtered wire). */
  private readonly saleDisplayEntries = new Map<
    string,
    {
      wire: SaleDisplayWire;
      group: THREE.Group;
      /** Local mannequin body that paces; root stays on anchor. */
      walkBody: THREE.Group | null;
      walkTargetIndex?: number;
      walkDir?: 1 | -1;
    }
  >();
  private saleDisplayClickHandler: ((wire: SaleDisplayWire) => void) | null =
    null;
  /** Nearest gallery showcase for the local player (Preset Gallery try-on). */
  private galleryNearestShowcase: CosmeticGalleryShowcaseWire | null = null;
  private galleryTryOnUi: HTMLElement | null = null;
  private galleryTryOnDeployablePreset: string | null = null;
  private galleryTryOnDeployableFx: PersistentDeployableFx | null = null;
  /** The Shaper's Atelier: furniture, Hexley (vendor NPC) and interaction spots. */
  private atelierScene: AtelierScene | null = null;
  private atelierWire: AtelierWire | null = null;
  private atelierNpc: {
    group: THREE.Group;
    player: PlayerState;
    bubble: {
      sprite: THREE.Sprite;
      mat: THREE.SpriteMaterial;
      tex: THREE.CanvasTexture;
      width: number;
      height: number;
    } | null;
  } | null = null;
  private atelierNearestInteract: AtelierInteractWire | null = null;
  private atelierInteractHandler:
    | ((tab: AtelierTab, presetId?: string) => void)
    | null = null;
  private selfPlayerSnapshot: PlayerState | null = null;
  private readonly selfExtrapGoal = new THREE.Vector3();
  private readonly others = new Map<string, THREE.Group>();
  private readonly chatBubbleByAddress = new Map<string, ChatBubbleEntry>();
  private readonly typingIndicatorByAddress = new Map<string, TypingIndicatorEntry>();
  private readonly floatingTexts = new Map<string, FloatingTextEntry>();
  /** Makes `showFloatingText` keys unique when several land on one tile in the same ms. */
  private floatingTextSeq = 0;
  private readonly targetPos = new Map<string, THREE.Vector3>();
  /** Remote avatar path playback from server `moveOrder` (dual-send tracer). */
  private readonly remoteMoveOrders = new Map<
    string,
    MoveOrderWire & { startY: number; recvLocalMs: number }
  >();
  /** Last Path Playback pose; after drain, snapshots behind this are ignored. */
  private readonly lastRemotePlayback = new Map<string, PlaybackHold>();
  /** Local grid-path walk while tick stateDelta omits pose (move-order rollout). */
  private selfMoveOrder: (MoveOrderWire & { startY: number; recvLocalMs: number }) | null =
    null;
  private lastSelfPlayback: PlaybackHold | null = null;
  /** Our avatar walks on the click. `selfTargetPos` and `selfMoveOrder` stay what the server says. */
  private readonly walkAhead = new WalkAhead(() => ({
    bounds: this.pathMoveBoundsForPlayback(),
    placed: this.placedObjects,
  }));
  /** The server says whether a click started a walk (`welcome.moveAck`). */
  private serverAnswersClicks = false;
  private clickSeq = 0;
  /** The last click started no walk, so the next one waits for the answer. */
  private lastClickRefused = false;
  /** The last walk, kept through a new `welcome` in the same room (`resumeWalk`). */
  private walkToResume: { goal: PathWaypoint; from: THREE.Vector3; heard: boolean } | null = null;
  /** The last click, when there was no connection to send it on. */
  private unsentClick: PathWaypoint | null = null;
  /** Server time for Path Playback (refreshed on stamped messages). */
  private readonly playbackClock = new PlaybackClock();
  /** Admin Movement Watch overlay (Click Markers + Watch Paths). */
  private movementWatchView: MovementWatchView | null = null;
  // worldcup: seasonal soccer ball meshes + interpolation targets + goal frames
  private readonly worldcupBalls = new Map<string, THREE.Mesh>();
  private readonly worldcupBallTargets = new Map<
    string,
    { x: number; z: number; vx: number; vz: number; recvMs: number }
  >();
  private worldcupGoalsGroup: THREE.Group | null = null;
  // worldcup: server-controlled Goalie objects (identicon billboard + keeper ring) +
  // lateral interpolation targets.
  private readonly worldcupGoalies = new Map<string, THREE.Group>();
  private readonly worldcupGoalieTargets = new Map<
    string,
    { x: number; z: number; recvMs: number }
  >();
  // Mosquito Tag: Participant Markers, Holder mosquito, Boost Pads.
  private mosquitoTagSnap: MosquitoTagWire | null = null;
  private readonly mosquitoTagParticipantMarkers = new Map<string, THREE.Group>();
  private mosquitoTagHolderSprite: THREE.Sprite | null = null;
  private mosquitoTagHolderAddr: string | null = null;
  private readonly mosquitoTagBoostPads = new Map<string, THREE.Mesh>();
  private mosquitoTagHolderTex: THREE.CanvasTexture | null = null;
  private mosquitoTagStungSprite: THREE.Sprite | null = null;
  private mosquitoTagStungAddr: string | null = null;
  private mosquitoTagStungTex: THREE.CanvasTexture | null = null;
  private mosquitoTagSnapRecvAt = 0;
  /** Achievement Unlock Celebration: active trophy pops above avatars. */
  private readonly achievementCelebrationSprites: AchievementCelebrationSprite[] =
    [];
  private achievementCelebrationNextId = 0;
  private readonly achievementCelebrationPlayAt = new Map<string, number>();
  private readonly achievementCelebrationStaggerTimers = new Set<
    ReturnType<typeof setTimeout>
  >();
  private achievementCelebrationTexture: THREE.CanvasTexture | null = null;
  /** worldcup: live 1v1 spectate portals in the current room (matchId = pitch room id). */
  private readonly worldcupPortals = new Map<
    string,
    {
      group: THREE.Group;
      mat: THREE.SpriteMaterial;
      /** Footprint tile you stand on to raise the "Watch" intent pill (door-like). */
      tileX: number;
      tileZ: number;
      full: boolean;
    }
  >();
  /** worldcup: visual-only floating joystick the game drives; null off touch hosts. */
  private worldcupJoystickView: WorldcupJoystickView | null = null;
  /** worldcup: true only when the joystick may engage (touch host, on the pitch, not spectating). */
  private worldcupJoystickEnabled = false;
  /** worldcup: Tap (tap-to-walk) vs Joystick (drag stick only) on the pitch. */
  private worldcupPitchMovementMode: "tap" | "joystick" = "tap";
  /**
   * worldcup: while true (post-goal kickoff countdown) the local player is frozen - tap-to-move and
   * the joystick are suppressed. The server also rejects moves, this just keeps the UI honest.
   */
  private worldcupMoveLocked = false;
  /** worldcup: active floating-stick steering session (one finger owns it). */
  private worldcupStick: {
    pointerId: number;
    dx: number;
    dy: number;
    timer: number | null;
  } | null = null;
  /** Single-finger pitch drag past this (px) turns a deferred walk into the floating joystick. */
  private static readonly WORLDCUP_STICK_ENGAGE_PX = 14;
  /** Throttle of held-direction emits (ms). Matches the pitch moveTo rate limit (50ms). */
  private static readonly WORLDCUP_STICK_EMIT_MS = 50;
  private worldcupCrowd: WorldcupCrowd | null = null;
  /** Previous-day champion country (ISO alpha-2) the crowd waves; persists across rebuilds. */
  private worldcupCrowdFlag: string | null = null;
  /** 1v1 Match crowd split (side a / side b country codes); applied on a Match Pitch. */
  private worldcupCrowdSideFlags: { a: string | null; b: string | null } | null = null;
  /** Free Play crowd allegiance: distinct country codes of players currently on the field. */
  private worldcupCrowdRoster: string[] = [];
  /** worldcup: normalized addresses of the two Match participants; everyone else in a Match
   *  Pitch is a Spectator (seated on the stands, can't touch the ball). */
  private readonly worldcupMatchParticipants = new Set<string>();
  /** worldcup: true while the local player is a Spectator (camera frames + locks to the pitch). */
  private worldcupSpectatorView = false;
  /** worldcup: attacking-goal arrow above the local Match player's target net (null otherwise). */
  private worldcupGoalArrow: WorldcupGoalArrow | null = null;
  /** worldcup: which side the live attacking-goal arrow is for, so it isn't rebuilt every tick. */
  private worldcupGoalArrowSide: "a" | "b" | null = null;
  private ro: ResizeObserver;
  private hostSize = { w: 0, h: 0 };
  private tileHighlight: THREE.Mesh;
  private readonly tileHighlightMat: THREE.MeshBasicMaterial;
  private readonly defaultTileHoverOutline: THREE.Mesh;
  private readonly defaultTileHoverOutlineMat: THREE.MeshBasicMaterial;
  private tileClickHandler:
    | ((x: number, z: number, layer?: 0 | 1, seq?: number) => boolean | void)
    | null = null;
  /** Room features (e.g. Wilds) may consume a primary tap before it becomes a walk. */
  private worldContextInterceptor: ((clientX: number, clientY: number) => boolean) | null = null;
  private hideSelfNameTag = false;
  private playersWithoutNameTag: ReadonlySet<string> = new Set();
  private buildTileRule: BuildTileRule | null = null;
  private prefabReplaceRule: BuildTileRule | null = null;
  private worldTapInterceptor: ((clientX: number, clientY: number) => boolean) | null =
    null;
  /** Per-frame callbacks for room feature visuals; return true while animating. */
  private readonly frameHooks = new Set<(dtSec: number, nowMs: number) => boolean>();
  /** Like `frameHooks`, but run after this frame's camera move (for screen-space overlays). */
  private readonly lateFrameHooks = new Set<(dtSec: number, nowMs: number) => boolean>();
  /**
   * When Movement Watch is active in the room, report client-only clicks
   * (unwalkable / mine) for admin Click Markers.
   */
  private movementWatchIntentHandler:
    | ((args: {
        x: number;
        z: number;
        layer?: 0 | 1;
        reason: "no_path" | "mine" | "mine_empty";
      }) => void)
    | null = null;
  /** worldcup: send an un-rate-limited stop (touch-joystick release) so the player halts at once. */
  private worldcupStopMoveHandler: (() => void) | null = null;
  private placeBlockHandler: ((x: number, z: number) => void) | null = null;
  /** When set, next empty floor click in build mode sets teleporter destination X/Z. */
  private teleporterDestPickHandler: ((x: number, z: number) => void) | null =
    null;
  /**
   * When set, floor clicks in build mode call this instead of placing blocks (multi-click;
   * caller clears). Used for Sale Display walk path / move-by-tile.
   */
  private buildFloorPickHandler: ((x: number, z: number) => void) | null = null;
  /** Readonly room layout preview (catalog / teleporter picker) - centered symmetric frustum. */
  private roomLayoutPreviewActive = false;
  private previewView: SceneView | null = null;
  /** Layout preview, when the tile that matters is off the base floor or the room is big: the part to show. */
  private layoutPreviewFocus: RoomBounds | null = null;
  /** Rooms catalog modal only: frames the whole room, no pointer interaction. */
  private catalogPreviewActive = false;
  /** Tiles the catalog preview frames (server-capped for very large rooms). */
  private catalogPreviewWindow: CatalogPreviewWindow | null = null;
  /** Dev tune: view-space frustum pan (x/y) and zoom scale (z). */
  private layoutPreviewTune = { ...LAYOUT_PREVIEW_DEFAULT_TUNE };
  private claimBlockHandler: ((x: number, z: number, y: number) => void) | null =
    null;
  private mineCooldownAttemptHandler: (() => void) | null = null;
  /**
   * Optional analytics slug for the next `beginBlockClaim` (set by {@link performClaimBlockAtWorld},
   * consumed in the client claim tick when `sendBeginBlockClaim` runs).
   */
  private blockClaimBeginIntent: string | null = null;
  /**
   * Walk mode: when the player reaches a gate tile orthogonally (after walk or already there),
   * run open / denied feedback - used for double-click on a gate and **Open gate** from the
   * context menu (see {@link queueWalkToGateThenInteract}).
   */
  private gateDoubleOpenHandler:
    | ((x: number, z: number, y: number) => void)
    | null = null;
  /** After {@link queueWalkToGateThenInteract}, fire {@link gateDoubleOpenHandler} once adjacent. */
  private pendingGateAdjacentInteract: {
    bx: number;
    bz: number;
    by: number;
  } | null = null;
  /** True only while {@link commitResolvedWalkGoal} runs for a gate-queued walk (clears other pending). */
  private gateWalkQueuedFromGame = false;
  private lastGatePrimaryTap: { key: string; at: number } | null = null;
  private static readonly GATE_DOUBLE_TAP_MS = 420;
  private moveBlockHandler:
    | ((fromX: number, fromZ: number, toX: number, toZ: number) => void)
    | null = null;
  private obstacleSelectHandler: ((x: number, z: number, y: number) => void) | null =
    null;
  private placeExtraFloorHandler:
    | ((x: number, z: number, colorRgb: number, brushSize?: FloorBrushSize) => void)
    | null = null;
  private paintNoWalkFloorHandler:
    | ((x: number, z: number, brushSize?: FloorBrushSize) => void)
    | null = null;
  private clearNoWalkFloorHandler:
    | ((x: number, z: number, brushSize?: FloorBrushSize) => void)
    | null = null;
  /**
   * When set, the next successful walkable floor pointer-up in floor-expand mode
   * invokes this with tile coords then clears (room entry spawn pick).
   */
  private roomEntrySpawnPickHandler: ((x: number, z: number) => void) | null =
    null;
  private removeExtraFloorHandler: ((x: number, z: number) => void) | null = null;
  private buildMode = false;
  /** Place walkable tiles outside the core room (toggle with F). */
  private floorExpandMode = false;
  /** Floor dock: paint/clear No-Walk Floor instead of floor color (ADR 0011). */
  private noWalkFloorBrushActive = false;
  private roomDeployablesAllowed = true;
  private roomJoinSpawnTile: {
    x: number;
    z: number;
    customized: boolean;
  } | null = null;
  private readonly roomEntrySpawnRing: THREE.Mesh;
  private readonly roomEntrySpawnRingMat: THREE.MeshBasicMaterial;
  private readonly tutorialMineHighlightRing: THREE.Mesh;
  private readonly tutorialMineHighlightRingMat: THREE.MeshBasicMaterial;
  private tutorialMineHighlightTile: { x: number; z: number } | null = null;
  /** World-space claim progress bar floating over the gold block being mined. */
  private readonly blockClaimBar = new THREE.Group();
  private readonly blockClaimBarFill: THREE.Mesh;
  /** Block under the claim bar; `frac` < 0 = indeterminate (walking there / waiting on server). */
  private blockClaimBarState: { x: number; z: number; y: number; frac: number } | null = null;
  /**
   * Client-local Attention Marker for the current Tutorial Step Coach target
   * (not in the shared `attentionMarkers` layer — per-wallet mine slots).
   */
  private tutorialAttentionCueGroups = new Map<string, THREE.Group>();
  private static readonly TUTORIAL_ATTENTION_CUE_COLOR = 0xfbbf24;
  private static readonly TUTORIAL_ATTENTION_CUE_HOVER = 1;
  /** Cinema `?stream=1` - no avatar, no movement or floor edits. */
  private streamObserverMode = false;
  private readonly extraFloorKeys = new Set<string>();
  /** Top color per extra floor tile (`tileKey` → 0xRRGGBB). */
  private readonly extraFloorColorByKey = new Map<string, number>();
  /** Custom tint on core/base walkable floor tiles (`tileKey` → 0xRRGGBB). */
  private readonly baseFloorColorByKey = new Map<string, number>();
  /** Base tiles carved out in custom rooms (server-synced). */
  private readonly removedBaseFloorKeys = new Set<string>();
  /** Soft-blocked floor tiles — mesh stays, walk rejects (ADR 0011). */
  private readonly noWalkFloorKeys = new Set<string>();
  private runWalls: ReadonlySet<string> | null = null;
  /** Mining/claiming state for experimental claimable blocks */
  private miningState: {
    blockX: number;
    blockZ: number;
    startTime: number;
    duration: number; // milliseconds
  } | null = null;
  /** One record per live walkable tile (core grid + extra); void shows scene background only. */
  private readonly walkableFloorTiles = new Map<string, WalkableFloorTile>();
  private walkableFloorVisualMeshes: THREE.InstancedMesh[] = [];
  /** A room change waits for its floor data: floor built before that would be built again. */
  private floorDataPending = false;
  /** Side walls under the floor's rim, so the ground looks thick. */
  private readonly groundEdges: GroundEdges<WalkableFloorTile>;
  /** Tile key → instance index in the unified solid floor InstancedMesh (stream / large rooms). */
  private readonly walkableFloorSolidVisualIndex = new Map<string, number>();
  /** Instance index → tile key in the unified solid floor batch (for swap-remove). */
  private walkableFloorSolidVisualKeys: string[] = [];
  /**
   * Shared floor materials. Batches are rebuilt often; reusing one material
   * keeps the compiled shader program alive instead of disposing and
   * recompiling it on every rebuild.
   */
  private readonly walkableFloorSolidMaterial = createWalkableFloorVisualMaterial();
  private readonly walkableFloorPortalMaterial = createWalkableFloorTileMaterials(
    true,
    false
  );
  /** White marker blocks on door tiles (teleport squares). */
  private readonly doorMarkerMeshes = new Map<string, THREE.Mesh>();
  /** Same pillar effect on player-placed teleporters once a destination is set. */
  private readonly teleporterMarkerMeshes = new Map<string, THREE.Mesh>();
  /** Voxel texts of the current room. */
  readonly voxelTexts = new VoxelTextLayer();
  private canvasPointerTool: CanvasPointerTool | null = null;
  /** Top-only footprint for instanced visuals - avoids vertical box faces at tile seams. */
  private readonly walkableFloorTileTopGeom = new THREE.PlaneGeometry(1, 1);
  private floorTileQuadSize = DEFAULT_FLOOR_TILE_QUAD;
  /** Uniform scale on block/ramp/hex geometry only; bottoms stay on layer planes. */
  private blockVisualScale = DEFAULT_BLOCK_VISUAL_SCALE;
  /** All placed objects (solid and walk-through), keyed by blockKey(x,z,y). */
  private readonly placedObjects = new PlacedObjectMap<BlockStyleProps>();
  /** Styles applied when placing new blocks in build mode. */
  private placementHalf = false;
  private placementQuarter = false;
  private placementHex = false;
  private placementPyramid = false;
  private placementSphere = false;
  private placementRamp = false;
  private placementRampDir = 0;
  private placementCubeRotX = 0;
  private placementCubeRotY = 0;
  private placementCubeRotZ = 0;
  private placementColorRgb = DEFAULT_BLOCK_COLOR_RGB;
  /** Floor-expand hover / highlight tint (from build dock floor hue ring). */
  private floorPlacementColorRgb = TERRAIN_TILE_EXTRA_COLOR;
  /** N×N floor paintbrush size (1 = single tile). */
  private floorBrushSize: FloorBrushSize = 1;
  /** Alt-held or eyedropper button: sample floor color instead of painting. */
  private floorEyedropperActive = false;
  private floorEyedropperHoverHandler: ((rgb: number | null) => void) | null =
    null;
  private floorEyedropperSampleHandler: ((rgb: number) => void) | null = null;
  private placementPyramidBaseScale = 1;
  private placementHexRadiusScale = 1;
  private placementSphereRadiusScale = 1;
  private placementClaimable = false;
  /** Live props for the object-edit tile inspector 3D preview (null = panel closed). */
  private inspectorSelectionObstacle: ObstacleProps | null = null;
  /**
   * When set, the selection-slot canvas shows a teleporter pillar / billboard / Attention Marker
   * instead of block props (those editors have no `#tile-inspector-selection`).
   */
  private inspectorSelectionSpecialDockKind:
    | "teleporter"
    | "billboard"
    | "attention-marker"
    | null = null;
  private inspectorSelectionBillboardId: string | null = null;
  /** Selection / placement preview for Attention Marker (V glyph). */
  private inspectorAttentionMarkerPreview: {
    hoverHeight: number;
    sizePercent: number;
    colorRgb: number;
  } | null = null;
  /** `false` = configured / active (portal pillar); `true` = pending / dim pillar. */
  private inspectorSelectionTeleporterPending = false;
  private inspectorSelectionTeleporterTileRef: {
    x: number;
    z: number;
    y: number;
  } | null = null;
  /** Live pillar tint while the teleporter hue ring is dragged (before server echo). */
  private teleporterSelectionPreviewColorRgb: number | null = null;
  /** Tile coords for selection preview (gates need true tile for exit alignment). */
  private inspectorSelectionTileRef: { x: number; z: number; y: number } | null =
    null;
  /** Off-main-scene 1×1 tile + block mesh for build bar / object panel. */
  private inspectorPlacementPort: InspectorTilePreviewPort | null = null;
  private inspectorSelectionPort: InspectorTilePreviewPort | null = null;
  /** Preview slots whose canvas is still hidden: they get their WebGL context once it has a size. */
  private readonly inspectorPreviewWaiting = new Map<
    "placement" | "selection",
    ResizeObserver
  >();
  private wardrobeAvatarPreviewPort: WardrobeAvatarPreviewPort | null = null;
  private inspectorPlacementPreviewKind:
    | "block"
    | "teleporter"
    | "gate"
    | "unlock-pad"
    | "billboard"
    | "signpost"
    | "dice"
    | "attention-marker" = "block";
  /** Off-DOM inspector-style port used only to bake dock `<img>` thumbnails. */
  private dockStripBakePort: InspectorTilePreviewPort | null = null;
  private readonly dockStripThumbByTool = new Map<
    | "teleporter"
    | "gate"
    | "unlock-pad"
    | "billboard"
    | "signpost"
    | "attention-marker",
    { sig: string; dataUrl: string }
  >();
  private readonly dockStripThumbByTerrainShape = new Map<
    "cube" | "hex" | "pyramid" | "sphere" | "ramp",
    { sig: string; dataUrl: string }
  >();
  private readonly dockStripThumbByPrefabDesign = new Map<
    string,
    { sig: string; dataUrl: string }
  >();
  private readonly dockStripThumbRoomFloorTools = new Map<
    "floor" | "noWalk" | "spawn",
    { sig: string; dataUrl: string }
  >();
  /** Subset of tile keys that block pathfinding (not passable). */
  private readonly blockingTileKeys = new Set<string>();
  private readonly blockMeshes = new Map<string, THREE.Group>();
  /** Instanced solid blocks (see `syncInstancedBlockMeshes`). */
  private readonly instancedBlockMeshes: THREE.InstancedMesh[] = [];
  private readonly instancedBlockTileKeys = new Set<string>();
  private readonly blockPickRootsBuf: THREE.Object3D[] = [];
  private instancedBlockRenderSig = "";
  private readonly instancedBlockDummy = new THREE.Object3D();
  /** Map-wide stand-ins for the per-chunk batches while zoomed far out. */
  private overviewBatchesOn = false;
  private readonly overviewBlocks: OverviewBatches;
  private readonly overviewFloor: OverviewBatches;
  private readonly overviewSigns: OverviewBatches;
  /** After "Move", next click on an empty tile relocates the object. */
  private repositionFrom: FloorTile | null = null;
  /** Destination tile + layer; remaining route is recomputed each frame from current position. */
  private pathGoal: {
    ft: FloorTile;
    layer: 0 | 1;
    /** Unreachable path stays silent (gate walk goals). */
    suppressCantMoveMessage?: boolean;
    /** worldcup: exact float destination for free (any-direction) pitch movement. */
    world?: { x: number; z: number };
  } | null = null;
  /** Minimap walk sent, waiting for the server to say which tile it leads to. */
  private mapWalk: { prevWalkId: number | undefined; timer: ReturnType<typeof setTimeout> } | null =
    null;
  /**
   * Optional route shown while primary button is held before `pointerup` (deferred walk).
   * Does not send movement to the server; cleared when the real `pathGoal` is set.
   */
  private pathPreviewGoal: {
    ft: FloorTile;
    layer: 0 | 1;
    suppressCantMoveMessage?: boolean;
    /** worldcup: exact float destination for the straight pitch preview line. */
    world?: { x: number; z: number };
  } | null = null;
  private roomId = ROOM_ID;
  private roomBounds: RoomBounds = getRoomBaseBounds(ROOM_ID);
  /** Base plus extra floor. Shared by all walkers, rebuilt alongside the floor index. */
  private walkBounds: RoomBounds = { ...this.roomBounds };
  private doors: {
    x: number;
    z: number;
    targetRoomId: string;
    spawnX: number;
    spawnZ: number;
  }[] = getDoorsForRoom(ROOM_ID).map((d) => ({ ...d }));
  private readonly doorTileKeys = new Set<string>();
  private roomChangeHandler:
    | ((
        targetRoomId: string,
        spawnX: number,
        spawnZ: number
      ) => void)
    | null = null;
  private pathFadingOut = false;
  /**
   * Route behind the path line, reused frame to frame (trimmed as the player walks) so the
   * line does not re-run pathfinding every frame; big rooms made that a frame-rate sink.
   */
  private pathLineCache: {
    goalX: number;
    goalZ: number;
    goalLayer: 0 | 1;
    sceneVersion: number;
    computedAtMs: number;
    path: { x: number; z: number; layer: 0 | 1 }[];
    idx: number;
  } | null = null;
  /** Bumped by `markSceneMutation`; invalidates {@link pathLineCache}. */
  private sceneMutationVersion = 0;
  /** Recompute the cached route at least this often (gates / pads change over time). */
  private static readonly PATH_LINE_CACHE_MS = 750;
  private lastTerrainPath: { x: number; z: number; layer: 0 | 1 }[] | null =
    null;
  /** Selected obstacle key in build mode (`blockKey(x,z,y)`); white outline. */
  private selectedBlockKey: string | null = null;
  private readonly selectionOutline: THREE.LineSegments;
  private readonly selectionOutlineMat: THREE.LineBasicMaterial;
  /** Floor tile highlight for teleporter warp destination (same room only). */
  private readonly teleporterLinkHighlight: THREE.Mesh;
  private readonly teleporterLinkHighlightMat: THREE.MeshBasicMaterial;
  /** Unsaved “this room” exit tile while editing teleporter destination in the build dock. */
  private readonly teleporterDraftDestHighlight: THREE.Mesh;
  private readonly teleporterDraftDestHighlightMat: THREE.MeshBasicMaterial;
  private teleporterEditDestDraft: { x: number; z: number } | null = null;
  private readonly pathGeom = new THREE.BufferGeometry();
  private readonly pathLine: THREE.Line;
  /** Fades out segments that were just walked (prefix trimmed from main path). */
  private trailFadingOut = false;
  private readonly trailGeom = new THREE.BufferGeometry();
  private readonly trailLine: THREE.Line;

  /** World XZ point the camera orbits (isometric offset applied on top). */
  private readonly cameraLookAt = new THREE.Vector3(0, 0, 0);
  private readonly cameraOffsetBase = new THREE.Vector3(18, 18, 18);
  private readonly worldUp = new THREE.Vector3(0, 1, 0);
  private readonly cameraOrbitOffsetScratch = new THREE.Vector3();
  /** Scratch for projecting room ground samples into camera view space (ortho frustum fit). */
  private readonly frustumFitScratch = new THREE.Vector3();
  /** Yaw (rad): world +Y rotation of the isometric offset (desktop right-drag; fixed circle). */
  private cameraOrbitYawRad = 0;
  /** Desktop right-drag orbit; suppresses avatar context menu after a real drag. */
  private rightOrbitDrag: {
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
  } | null = null;
  private suppressAvatarContextMenuFromRightOrbit = false;
  /** After orbit drag release: ease yaw to nearest 90° corner. */
  private cameraOrbitEase: {
    fromYaw: number;
    deltaYaw: number;
    startedAtMs: number;
    durationMs: number;
  } | null = null;
  private static readonly CAMERA_ORBIT_RAD_PER_PX = 0.0035;
  /** Yaw snap step (rad): four isometric corners around the player (default / diagonal / opposite / diagonal). */
  private static readonly CAMERA_ORBIT_SNAP_STEP_RAD = Math.PI / 2;
  private static readonly CAMERA_ORBIT_EASE_MS = 240;
  private static readonly RIGHT_ORBIT_SUPPRESS_CONTEXTMENU_PX = 8;
  /** Base dead zone size (fraction of default frustum); scales with zoom for consistent screen-space behavior. */
  private readonly cameraFollowDeadZoneBase = 3.2;
  private readonly cameraFollowSmoothing = 12;
  private cameraFollowReady = false;
  /** Stream / cinema presentation: detached or follow-remote camera instead of self. */
  private streamCameraMode: "followSelf" | "detached" | "followAddress" =
    "followSelf";
  private streamFollowAddress: string | null = null;
  private streamPresentationActive = false;
  private streamBubblesHidden = false;
  private streamPanEnabled = false;
  private streamPanVelX = 0;
  private streamPanVelZ = 0;
  private streamPanTune: StreamPanTune = {
    speed: 11,
    marginNorth: 0,
    marginSouth: 0,
    marginWest: 1,
    marginEast: 0,
  };
  private viewInterestReporter: ((rect: ViewInterestRect) => void) | null = null;
  private lastViewInterestSig = "";
  private lastViewInterestSentAt = 0;
  /** Stream: never shrink reported interest below the max seen (keeps server chunks loaded). */
  private streamInterestHalfW = 0;
  private streamInterestHalfH = 0;
  private streamInterestCenterOverride: { x: number; z: number } | null = null;
  private continuousRenderForced = false;
  private fogEnabledBeforeStream: boolean | null = null;
  private zoomFrustumAnim: {
    from: number;
    to: number;
    startedAtMs: number;
    durationMs: number;
  } | null = null;
  private lookAtAnim: {
    fromX: number;
    fromY: number;
    fromZ: number;
    toX: number;
    toY: number;
    toZ: number;
    startedAtMs: number;
    durationMs: number;
  } | null = null;
  /** 0 = stream top-down; 1 = normal isometric (smooth blend for player spotlight). */
  private streamCameraPoseBlend = 0;
  private streamCameraPoseAnim: {
    from: number;
    to: number;
    startedAtMs: number;
    durationMs: number;
  } | null = null;
  private readonly streamTopDownUpScratch = new THREE.Vector3(0, 0, -1);
  /** Look-ahead offset based on movement direction (world units). */
  private readonly cameraLookAhead = new THREE.Vector3(0, 0, 0);
  private readonly cameraLookAheadSmoothing = 8;
  /** Previous position for velocity calculation. */
  private selfPrevPos = new THREE.Vector3(0, 0, 0);
  /** Opt-in `?camjit=1` hitch recorder (`[DEBUG-camjit]`). */
  private cameraJitterCapture: CameraJitterCapture | null = null;
  
  /** Orthographic vertical half-extent (world units); smaller = zoomed in. */
  private frustumSize: number;
  /** View height the overhead items were last sized for. */
  private pixelSizedForHeight = 0;
  private zoomMin: number;
  private zoomMax: number;
  /** Raised for large rooms so max zoom-out can frame the full base grid (see `zoomMaxForRoomBounds`). */
  private roomZoomMax = DEFAULT_ZOOM_MAX;
  /** Admins (and stream cinema) may zoom out / subscribe to wide map regions. */
  private mapOverviewUnlocked = false;
  private zoomLocked = false;
  private zoomLockedFrustum: number | null = null;
  private telescopeCapabilityUnlocked = false;
  private telescopeHoldRestoreFrustum: number | null = null;
  private telescopeHoldActive = false;
  /** HUD / Shift Telescope hold (achievement-gated). */
  private telescopeHoldFromHud = false;
  /** Tag Round Pay Zoom: Nimiq Pay Participants during countdown/playing. */
  private telescopeHoldFromPayTag = false;
  private telescopeHoldFromRoom = false;
  private telescopeReturnAnimPending = false;
  private readonly fogOfWar: FogOfWarPass;
  /** Extra highlight on solid block tops when hovering in walk mode. */
  private readonly blockTopHighlight: THREE.Mesh;
  /** Server max place distance (world units); 0 = unlimited (no ring overlay). */
  private placeRadiusBlocks = 9;
  private readonly placementHintGeom: THREE.PlaneGeometry;
  private readonly placementHintMat: THREE.MeshBasicMaterial;
  private readonly placementHintMeshes = new Map<string, THREE.Mesh>();
  /** Floor paint mode: white perimeter of the build zone (no fill overlay). */
  private readonly floorBuildOutlineMat: THREE.LineBasicMaterial;
  private floorBuildOutlineLines: THREE.LineSegments | null = null;
  private readonly floorHoverOutlineValidMat: THREE.LineBasicMaterial;
  private readonly floorHoverOutlineInvalidMat: THREE.LineBasicMaterial;
  private floorHoverOutlineValidLines: THREE.LineSegments | null = null;
  private floorHoverOutlineInvalidLines: THREE.LineSegments | null = null;
  private readonly floorHoverPreviewGeom: THREE.PlaneGeometry;
  private readonly floorHoverPreviewMat: THREE.MeshBasicMaterial;
  private readonly floorHoverPreviewMeshes: THREE.Mesh[] = [];
  private floorHoverPreviewTiles: Array<{ x: number; z: number }> = [];
  /** Gate tool: soft green/red on exit vs front neighbor tiles (matches server gate layout rules). */
  private gateFloorHintsActive = false;
  private repositionGateHint: {
    fromX: number;
    fromZ: number;
    fromYLevel: number;
    exitX: number;
    exitZ: number;
    colorRgb: number;
    rampDir: number;
    quarter: boolean;
    half: boolean;
    adminAddress: string;
    authorizedAddresses: string[];
  } | null = null;
  /**
   * While repositioning a gate, the placed mesh at the source tile keeps this exit (world coords)
   * so panel/server preview updates do not rotate the solid block - only the transparent ghost does.
   */
  private repositionGatePlacedVisualFreeze: { exitX: number; exitZ: number } | null =
    null;
  /** Last pointer position (px) for refreshing gate move / neighbor previews without pointer motion. */
  private readonly lastPointerClientPixels = { x: 0, y: 0 };
  private repositionGateGhostGroup: THREE.Group | null = null;
  private repositionGateGhostSig = "";
  /** Stack level of the obstacle being moved; used with `repositionFrom` for `blockKey` and ghost height. */
  private repositionSourceYLevel = 0;
  /** Non-gate obstacle move: translucent mesh at valid hover (same material path as placement ghost). */
  private repositionObstacleGhostGroup: THREE.Group | null = null;
  private repositionObstacleGhostSig = "";
  private gateNeighborExitHint: THREE.Mesh | null = null;
  private gateNeighborFrontHint: THREE.Mesh | null = null;
  private readonly gateNeighborOkMat: THREE.MeshBasicMaterial;
  private readonly gateNeighborBadMat: THREE.MeshBasicMaterial;
  /** Active touch pointers on the canvas (for two-finger pinch zoom). */
  private readonly touchPointers = new Map<
    number,
    { x: number; y: number }
  >();
  /** Previous inter-touch distance (px) while pinching; 0 = not established yet. */
  private pinchLastDistancePx = 0;
  /**
   * Two-finger session: pinch zoom vs rotate camera (twist), disambiguated from movement.
   * `null` until one gesture clearly dominates.
   */
  private touchTwoFingerMode: "pinch" | "rotate" | null = null;
  private touchTwistPrevAngleRad = 0;
  private touchTwistPrevAngleValid = false;
  /** Fingers as they landed. Judged by all they moved since: a slow finger moves too little per event. */
  private touchTwoFingerStart: { dist: number; angleRad: number } | null = null;
  private static readonly TOUCH_TWIST_MIN_SEP_PX = 24;
  /** Finger travel (px) that decides between pinch and twist. */
  private static readonly TOUCH_TWO_FINGER_COMMIT_PX = 6;
  private static readonly TOUCH_TWIST_VS_PINCH_RATIO = 2.2;
  /** Maps finger-line angle delta (rad) to camera yaw; 1 ≈ 1:1 with twist angle. */
  private static readonly TOUCH_TWIST_YAW_SCALE = 1;
  /**
   * Primary pointer: path / `tileClickHandler` runs on pointerup (finger lift or mouse
   * release) at release coordinates, not on first contact.
   */
  private pendingPrimaryWalk: {
    pointerId: number;
    startX: number;
    startY: number;
    /** What a finger does here on release instead of walking, see `actOnTap`. */
    act?: () => void;
  } | null = null;
  /** How far from the middle of a sign or mining block a finger still reaches it. */
  private static readonly FINGER_REACH_PX = 22;
  /** Cancel deferred walk if the pointer moves farther than this before release (px). */
  private static readonly PENDING_WALK_CANCEL_DRAG_PX = 32;
  /** A finger rolls as it lifts: what it showed this long before is what it meant. */
  private static readonly LIFT_ROLL_MS = 60;
  /**
   * Touch build: the placement ghost shows on pointerdown and follows the finger, and the block
   * goes where the ghost stood when the finger lifted (`buildAimAtLift`). The same for a block
   * that is being moved. A second finger, or lifting off the floor, takes it back.
   */
  private pendingBuildPlace: {
    pointerId: number;
    startTileX: number;
    startTileZ: number;
    /** Nothing can go here: say so on release (a second finger makes it a zoom instead). */
    refused?: boolean;
    /** Where the finger has been, oldest first. */
    aims: BuildAim[];
  } | null = null;
  /** Words over the own avatar, while they float (see {@link showSelfRefusal}). */
  private selfActionText = "";
  /** Last pointer (px) over billboard place/reposition hover; used to refresh preview after R. */
  private lastBillboardPointerClientX = 0;
  private lastBillboardPointerClientY = 0;
  /** Translucent mesh for the block that would be placed in build mode. */
  private placementPreviewGroup: THREE.Group | null = null;
  private placementPreviewStyleSig = "";
  private placementPreviewAnchor: { x: number; z: number; y: number } | null =
    null;

  /** Right-click self (desktop) or long-press on self (touch) opens quick emoji in HUD. */
  private selfQuickEmojiOpener: (() => void) | null = null;
  /** Touch: hold on own avatar; release before timer runs walks from release point. */
  private selfEmojiTouchSession: {
    pointerId: number;
    startX: number;
    startY: number;
    timer: ReturnType<typeof setTimeout>;
  } | null = null;
  private static readonly SELF_EMOJI_LONGPRESS_MS = 480;
  private static readonly SELF_EMOJI_LONGPRESS_MOVE_PX = 14;

  private gateContextOpener:
    | ((
        pick: {
          blockKey: string;
          clientX: number;
          clientY: number;
        }
      ) => void)
    | null = null;

  /** Right-click / long-press walkable floor or mineable block (walk mode) - HUD world context menu. */
  private worldTileContextOpener:
    | ((p: {
        clientX: number;
        clientY: number;
        mine: { x: number; z: number; y: number } | null;
        walkAt: { clientX: number; clientY: number } | null;
        signboard: {
          id: string;
          x: number;
          z: number;
          message: string;
          createdBy: string;
          createdAt: number;
        } | null;
      }) => void)
    | null = null;

  /** Right-click / long-press other human (non-NPC) avatar - HUD context menu. */
  private otherPlayerContextOpener:
    | ((p: {
        targets: Array<{
          address: string;
          displayName: string;
          challengeOpen?: boolean;
          tagCallOpen?: boolean;
        }>;
        clientX: number;
        clientY: number;
        /** True when your avatar is in front on this ray; HUD shows Emote first if supported. */
        emoteRowFirst?: boolean;
      }) => void)
    | null = null;
  private otherProfileTouchSession: {
    pointerId: number;
    startX: number;
    startY: number;
    timer: ReturnType<typeof setTimeout>;
    targets: Array<{
      address: string;
      displayName: string;
      challengeOpen?: boolean;
      tagCallOpen?: boolean;
    }>;
    emoteRowFirst: boolean;
  } | null = null;
  private static readonly OTHER_PROFILE_LONGPRESS_MS = 480;
  private static readonly OTHER_PROFILE_LONGPRESS_MOVE_PX = 14;
  /** On-screen height of the floating signpost hint icon (px at current zoom). */
  private static readonly SIGNPOST_HINT_SCREEN_PX = 28;
  /** World-space bounce amplitude for the signpost hint (subtle). */
  private static readonly SIGNPOST_HINT_BOUNCE_AMP = 0.042;

  /** Canvas room tile claims: map of "x,z" => address */
  private readonly canvasClaims = new Map<string, string>();
  /** Bumped on every floor / block change; read by the minimap. */
  private minimapRevision = 0;
  /** Tiles edited since the minimap last collected; null when it must collect the whole room. */
  private minimapEditedTiles: Set<string> | null = null;
  /** Canvas room identicon meshes */
  private readonly canvasIdenticonMeshes = new Map<string, THREE.Mesh>();
  /** Time elapsed for door tile pulse animation */
  private doorPulseTime = 0;
  /** Phase clock for active claimable (minable) block sparkle particles. */
  private mineableSparkleAnimTime = 0;
  /** Mined gold blocks growing back (see {@link poseRegrowingBlock}). */
  private readonly regrowingBlocks = new Set<THREE.Group>();
  private nextRegrowStepMs = 0;
  /** Signboards (admin-placed message signs) */
  private readonly signboards = new Map<
    string,
    {
      id: string;
      x: number;
      z: number;
      message: string;
      createdBy: string;
      createdAt: number;
    }
  >();
  /** Floor tile key → Attention Marker wire + mesh. */
  private readonly attentionMarkers = new Map<
    string,
    { data: AttentionMarkerWire; group: THREE.Group; baseY: number }
  >();
  /**
   * Soft floor planes under marked tiles while the Attention Marker tool is active
   * (Attention Marker Selectability Cue).
   */
  private readonly attentionMarkerPickCueMeshes = new Map<string, THREE.Mesh>();
  private attentionMarkerPickCueGeom: THREE.PlaneGeometry | null = null;
  private attentionMarkerPickCueMat: THREE.MeshBasicMaterial | null = null;
  private attentionMarkerPickCueSelectedMat: THREE.MeshBasicMaterial | null =
    null;
  /**
   * Red tint + X under No-Walk Floor tiles while floor expand mode is active
   * (No-Walk Floor Cue).
   */
  private readonly noWalkFloorCueMeshes = new Map<string, THREE.Group>();
  private noWalkFloorCueRes: NoWalkFloorCueResources | null = null;
  /** When true, build picks prefer Attention Markers over co-occupants. */
  private attentionMarkerToolActive = false;
  private selectedAttentionMarkerKey: string | null = null;
  /** When set, reposition commits move the Attention Marker instead of an obstacle. */
  private repositionAttentionMarker = false;
  private attentionMarkerSelectHandler: ((x: number, z: number) => void) | null =
    null;
  private signboardHoverHandler:
    | ((signboard: {
        id: string;
        x: number;
        z: number;
        message: string;
        createdBy: string;
        createdAt: number;
      } | null) => void)
    | null = null;
  /** Floor `tileKey` for the signboard under the cursor (HUD hover); drives hint opacity. */
  private signboardHoverFloorKey: string | null = null;
  /** Last signboard id sent to the hover handler - skips redundant HUD updates on pointermove. */
  private signboardHoverActiveId: string | null = null;

  private billboardSyncGen = 0;
  /** What the last welcome said, empty after a later change. */
  private billboardsWire = "";
  private readonly billboardRoots = new Map<string, THREE.Group>();
  private readonly billboardSpecs = new Map<string, BillboardState>();
  /**
   * Floor (y=0) tile keys `x,z` under a billboard footprint - server stores passable
   * half-height markers for walkability; we skip drawing them so only the plane shows.
   */
  private readonly billboardFootprintFloorKeys = new Set<string>();
  /** When set, selection outline follows the billboard plane (not floor block AABB). */
  private selectedBillboardId: string | null = null;
  /** Browser `setInterval` id (numeric). */
  private readonly billboardTimers = new Map<string, number>();
  /** Billboard tool: show footprint + ghost before modal. */
  private billboardPlacementPreview = false;
  /** `PATRONS_BOARD_KIND` while that tool is active, else empty. */
  private billboardPlacementKind = "";
  private patronsFace: PatronsBoardFace | null = null;
  private patronsBoardClickHandler: (() => void) | null = null;
  private readonly patronsBoardView = new THREE.Frustum();
  private readonly patronsBoardMatrix = new THREE.Matrix4();
  /** Teleporter tool: dim portal pillar instead of block mesh. */
  private teleporterPlacementPreviewActive = false;
  private teleporterPreviewPillarMesh: THREE.Mesh | null = null;
  private teleporterPreviewPillarSig = "";
  private billboardPlacementDraft: {
    orientation: "horizontal" | "vertical";
    yawSteps: number;
    advertIds: string[];
    intervalSec: number;
    /** Last chart range chosen in the modal (independent of which tab is active). */
    liveChartRange: NimBillboardChartRange;
    /** Catalog slide shown when OHLC cannot be loaded (Other tab). */
    liveChartFallbackAdvertId: string;
    /** Cycle 24h ↔ 7d on the live chart (Other tab). */
    liveChartRangeCycle: boolean;
    /** Seconds per range when `liveChartRangeCycle`. */
    liveChartCycleIntervalSec: number;
    /** Last Images vs Other vs Campaign tab (restored when reopening the modal). */
    billboardSourceTab: "images" | "other" | "campaign";
    rotationSetId: string;
  } = {
    orientation: "horizontal",
    yawSteps: 0,
    advertIds: [BILLBOARD_ADVERTS_CATALOG[0]?.id ?? "nimiq_bb"],
    intervalSec: 8,
    liveChartRange: "24h",
    liveChartFallbackAdvertId: DEFAULT_BILLBOARD_CHART_FALLBACK_ADVERT_ID,
    liveChartRangeCycle: false,
    liveChartCycleIntervalSec: 20,
    billboardSourceTab: "images",
    rotationSetId: "",
  };
  private repositionBillboardId: string | null = null;
  private repositionDraftYaw = 0;
  private readonly billboardFootprintPreviewGeom: THREE.PlaneGeometry;
  private readonly billboardFootprintPreviewValidMat: THREE.MeshBasicMaterial;
  private readonly billboardFootprintPreviewInvalidMat: THREE.MeshBasicMaterial;
  private readonly billboardFootprintPreviewMeshes: THREE.Mesh[] = [];
  private readonly floorBrushPreviewGeom: THREE.PlaneGeometry;
  private readonly floorBrushPreviewValidMat: THREE.MeshBasicMaterial;
  private readonly floorBrushPreviewInvalidMat: THREE.MeshBasicMaterial;
  private readonly floorBrushPreviewMeshes: THREE.Mesh[] = [];
  /** Sale Display walk-path authoring highlights (ordered waypoints). */
  private readonly saleDisplayWalkPathPreviewGeom: THREE.PlaneGeometry;
  private readonly saleDisplayWalkPathPreviewStartMat: THREE.MeshBasicMaterial;
  private readonly saleDisplayWalkPathPreviewMidMat: THREE.MeshBasicMaterial;
  private readonly saleDisplayWalkPathPreviewEndMat: THREE.MeshBasicMaterial;
  private readonly saleDisplayWalkPathPreviewMeshes: THREE.Mesh[] = [];
  /** Object prefab capture: drag rectangle on floor (wallet room, build mode). */
  private objectPrefabSaveActive = false;
  private prefabBboxDrag: {
    pointerId: number;
    startX: number;
    startZ: number;
    curX: number;
    curZ: number;
  } | null = null;
  private prefabBboxCompleteHandler: ((bbox: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
  }) => void) | null = null;
  private prefabBboxStatsHandler:
    | ((stats: {
        footprintW: number;
        footprintD: number;
        tileCount: number;
        previewDataUrl: string | null;
      } | null) => void)
    | null = null;
  private readonly prefabSaveFootprintValidMat: THREE.MeshBasicMaterial;
  private readonly prefabSaveFootprintInvalidMat: THREE.MeshBasicMaterial;
  private readonly prefabSaveOutlineMat: THREE.LineBasicMaterial;
  private readonly prefabSaveFootprintMeshes: THREE.Mesh[] = [];
  private prefabSaveMeshGroup: THREE.Group | null = null;
  private prefabSaveMeshBboxSig = "";
  private prefabSaveHoverTile: { x: number; z: number } | null = null;
  /** Object prefab stamp: footprint ghost + click to place. */
  private objectPrefabPlaceActive = false;
  private prefabPlaceDesign: {
    id: string;
    footprintW: number;
    footprintD: number;
  } | null = null;
  private prefabPlaceYawSteps = 0;
  private prefabPlaceHandler:
    | ((anchorX: number, anchorZ: number, yawSteps: number) => void)
    | null = null;
  private prefabPlaceGhostValid = false;
  private prefabPlaceHoverAnchor: { x: number; z: number } | null = null;
  private prefabPlaceSnapshot: DesignSnapshotV1 | null = null;
  /** Design id the current {@link prefabPlaceSnapshot} was loaded for. */
  private prefabPlaceSnapshotDesignId: string | null = null;
  private prefabPlaceMeshGroup: THREE.Group | null = null;
  private prefabPlaceMeshTemplateSig = "";
  /**
   * Touch / coarse pointer: first tap arms preview at anchor; second tap on the same
   * valid anchor commits. {@link cancelPrefabPlacePreview} clears without placing.
   */
  private prefabPlaceArmedAnchor: { x: number; z: number } | null = null;
  private prefabPlacePreviewChangeHandler: (() => void) | null = null;
  /**
   * Floor `x,z` keys under the active prefab-place footprint - hide existing placed
   * blocks there so the solid preview shows the stamped result.
   */
  private readonly prefabPlaceSuppressFloorKeys = new Set<string>();
  private prefabPlaceSuppressFootprintSig = "";
  /** The ghost's blocks, `dx,dz,level` from the anchor to their look. */
  private readonly prefabPlaceCells = new Map<string, string>();
  private prefabReplaceMarks: PrefabReplaceMarks | null = null;
  /** How many blocks the ghost at its current spot would take away, and where to say so. */
  private prefabReplace: { count: number; x: number; y: number; z: number } | null = null;
  private billboardInteractGhost: THREE.Group | null = null;
  private billboardInteractGhostSig = "";
  private readonly billboardPreviewPlaceholderTex: THREE.CanvasTexture;
  /** Transparent 2×2 map so `SpriteMaterial` stays valid before the SVG rasterizes. */
  private readonly signpostHintPlaceholderTexture: THREE.CanvasTexture;
  /** Shared `duotone-document` raster for all signpost hint sprites. */
  private signpostHintDocTexture: THREE.CanvasTexture | null = null;
  private signpostHintDocTextureLoadStarted = false;

  /** Identicon sphere Euler (degrees); applied to all player avatars. */
  private identiconRotDeg = { x: 0, y: 0, z: 0 };
  /** Uniform scale of the identicon sphere mesh (texture “zoom” via size). */
  private identiconScale = 1;
  private readonly identiconEulerScratch = new THREE.Euler();
  private readonly cosmeticLastPos = new Map<string, { x: number; z: number; t: number }>();

  constructor(canvasHost: HTMLElement) {
    this.canvasHost = canvasHost;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(TERRAIN_WATER_COLOR);

    this.zoomMin = Game.readZoomBound(LS_ZOOM_MIN, DEFAULT_ZOOM_MIN);
    this.zoomMax = Game.readZoomBound(LS_ZOOM_MAX, DEFAULT_ZOOM_MAX);
    if (this.zoomMin >= this.zoomMax) {
      this.zoomMin = DEFAULT_ZOOM_MIN;
      this.zoomMax = DEFAULT_ZOOM_MAX;
    }
    const savedFrustum = Game.readZoomBound(LS_ZOOM_FRUSTUM, VIEW_FRUSTUM_SIZE);
    this.frustumSize = Game.clampZoom(
      savedFrustum,
      this.zoomMin,
      this.zoomMax,
      VIEW_FRUSTUM_SIZE
    );

    this.identiconRotDeg = {
      x: Game.readIdenticonDeg(LS_IDENTICON_RX, 0),
      y: Game.readIdenticonDeg(LS_IDENTICON_RY, 0),
      z: Game.readIdenticonDeg(LS_IDENTICON_RZ, 0),
    };
    this.identiconScale = Game.readIdenticonScale(LS_IDENTICON_SCALE, 1);
    this.floorTileQuadSize = Game.readFloorTileQuad(
      LS_FLOOR_TILE_QUAD,
      DEFAULT_FLOOR_TILE_QUAD
    );
    this.blockVisualScale = Game.readBlockVisualScale(
      LS_BLOCK_VISUAL_SCALE,
      DEFAULT_BLOCK_VISUAL_SCALE
    );

    const aspect = 16 / 9;
    this.roomWarp = new RoomWarp(this.scene);
    this.portalFx = new PortalFx(this.scene);
    this.overviewBlocks = new OverviewBatches(this.scene);
    this.overviewFloor = new OverviewBatches(this.scene);
    this.groundEdges = new GroundEdges(this.scene, this.walkableFloorTiles, {
      colorOf: (t) =>
        t.isPortalGlow ? TERRAIN_TILE_DOOR_COLOR : walkableFloorTileVisualColor(t),
      topY: WALKABLE_FLOOR_TOP_Y,
      onMesh: (mesh) => this.blockPhaseIn.track(mesh),
    });
    const farSignMaterial = createSignpostMaterial();
    farSignMaterial.emissive.setHex(SIGNPOST_GLOW_COLOR);
    farSignMaterial.emissiveIntensity = 0.05;
    this.overviewSigns = new OverviewBatches(this.scene, farSignMaterial);

    this.camera = new THREE.OrthographicCamera(
      (this.frustumSize * aspect) / -2,
      (this.frustumSize * aspect) / 2,
      this.frustumSize / 2,
      this.frustumSize / -2,
      0.1,
      2000
    );
    this.applyCameraPose();

    this.renderer = new THREE.WebGLRenderer({
      alpha: false,
      antialias: true,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(1);
    // The portal is cut in half around the player (material clipping planes).
    this.renderer.localClippingEnabled = true;
    this.canvasHost.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.cursor = "pointer";

    const amb = new THREE.AmbientLight(0xffffff, 0.62);
    this.scene.add(amb);
    const dir = new THREE.DirectionalLight(0xfff8f0, 0.72);
    dir.position.set(8, 20, 10);
    this.scene.add(dir);

    this.tileHighlightMat = new THREE.MeshBasicMaterial({
      color: 0x2dd4bf,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    });
    this.tileHighlight = new THREE.Mesh(
      new THREE.PlaneGeometry(0.92, 0.92),
      this.tileHighlightMat
    );
    this.tileHighlight.rotation.x = -Math.PI / 2;
    this.tileHighlight.position.set(0, 0.02, 0);
    this.tileHighlight.visible = false;
    this.scene.add(this.tileHighlight);

    this.defaultTileHoverOutlineMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    // White square "frame" outline for the default hover. Border thickness is a single
    // tunable knob: oversized for now so it's clearly visible; scale down later.
    const hoverOutlineOuterHalf = 0.5;
    const hoverOutlineThickness = 0.045;
    const hoverOutlineInnerHalf = hoverOutlineOuterHalf - hoverOutlineThickness;
    const hoverOutlineShape = new THREE.Shape();
    hoverOutlineShape.moveTo(-hoverOutlineOuterHalf, -hoverOutlineOuterHalf);
    hoverOutlineShape.lineTo(hoverOutlineOuterHalf, -hoverOutlineOuterHalf);
    hoverOutlineShape.lineTo(hoverOutlineOuterHalf, hoverOutlineOuterHalf);
    hoverOutlineShape.lineTo(-hoverOutlineOuterHalf, hoverOutlineOuterHalf);
    hoverOutlineShape.lineTo(-hoverOutlineOuterHalf, -hoverOutlineOuterHalf);
    const hoverOutlineHole = new THREE.Path();
    hoverOutlineHole.moveTo(-hoverOutlineInnerHalf, -hoverOutlineInnerHalf);
    hoverOutlineHole.lineTo(-hoverOutlineInnerHalf, hoverOutlineInnerHalf);
    hoverOutlineHole.lineTo(hoverOutlineInnerHalf, hoverOutlineInnerHalf);
    hoverOutlineHole.lineTo(hoverOutlineInnerHalf, -hoverOutlineInnerHalf);
    hoverOutlineHole.lineTo(-hoverOutlineInnerHalf, -hoverOutlineInnerHalf);
    hoverOutlineShape.holes.push(hoverOutlineHole);
    this.defaultTileHoverOutline = new THREE.Mesh(
      new THREE.ShapeGeometry(hoverOutlineShape),
      this.defaultTileHoverOutlineMat
    );
    this.defaultTileHoverOutline.rotation.x = -Math.PI / 2;
    this.defaultTileHoverOutline.visible = false;
    this.defaultTileHoverOutline.frustumCulled = false;
    this.defaultTileHoverOutline.renderOrder = 2;
    this.scene.add(this.defaultTileHoverOutline);

    const topHiMat = new THREE.MeshBasicMaterial({
      color: 0x2dd4bf,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    });
    this.blockTopHighlight = new THREE.Mesh(
      new THREE.PlaneGeometry(
        BLOCK_SIZE * this.blockVisualScale,
        BLOCK_SIZE * this.blockVisualScale
      ),
      topHiMat
    );
    this.blockTopHighlight.rotation.x = -Math.PI / 2;
    this.blockTopHighlight.visible = false;
    this.scene.add(this.blockTopHighlight);

    this.placementHintGeom = new THREE.PlaneGeometry(0.92, 0.92);
    this.placementHintMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    });
    this.floorBuildOutlineMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      depthWrite: false,
    });
    this.floorHoverOutlineValidMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      depthWrite: false,
    });
    this.floorHoverOutlineInvalidMat = new THREE.LineBasicMaterial({
      color: 0xef4444,
      depthWrite: false,
    });
    this.floorHoverPreviewGeom = new THREE.PlaneGeometry(1, 1);
    this.floorHoverPreviewMat = new THREE.MeshBasicMaterial({
      color: TERRAIN_TILE_EXTRA_COLOR,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    this.gateNeighborOkMat = new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
    });
    this.gateNeighborBadMat = createBadTileMaterial(0xef4444, 0.3);
    this.attentionMarkerPickCueGeom = new THREE.PlaneGeometry(0.92, 0.92);
    this.attentionMarkerPickCueMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    this.attentionMarkerPickCueSelectedMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.noWalkFloorCueRes = createNoWalkFloorCueResources();

    this.billboardFootprintPreviewGeom = new THREE.PlaneGeometry(0.92, 0.92);
    this.billboardFootprintPreviewValidMat = new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    this.billboardFootprintPreviewInvalidMat = createBadTileMaterial(0xef4444, 0.32);
    this.floorBrushPreviewGeom = new THREE.PlaneGeometry(0.92, 0.92);
    this.floorBrushPreviewValidMat = new THREE.MeshBasicMaterial({
      color: TERRAIN_TILE_EXTRA_COLOR,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    });
    this.floorBrushPreviewInvalidMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    });
    this.saleDisplayWalkPathPreviewGeom = new THREE.PlaneGeometry(0.88, 0.88);
    this.saleDisplayWalkPathPreviewStartMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    this.saleDisplayWalkPathPreviewMidMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
    });
    this.saleDisplayWalkPathPreviewEndMat = new THREE.MeshBasicMaterial({
      color: 0xa78bfa,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    this.prefabSaveFootprintValidMat = new THREE.MeshBasicMaterial({
      color: 0x4ade80,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    this.prefabSaveFootprintInvalidMat = new THREE.MeshBasicMaterial({
      color: 0xf87171,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    });
    this.prefabSaveOutlineMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      depthTest: true,
      depthWrite: false,
    });
    this.billboardPreviewPlaceholderTex = makeFallbackBillboardTexture();

    {
      const c = document.createElement("canvas");
      c.width = 2;
      c.height = 2;
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.needsUpdate = true;
      this.signpostHintPlaceholderTexture = t;
    }
    void this.ensureSignpostHintDocTexture();

    this.pathGeom.setAttribute(
      "position",
      new THREE.BufferAttribute(new Float32Array(6), 3)
    );
    this.pathLine = new THREE.Line(
      this.pathGeom,
      new THREE.LineBasicMaterial({
        color: 0x2dd4bf,
        depthTest: true,
        transparent: true,
        opacity: PATH_LINE_OPACITY_FULL,
      })
    );
    this.pathLine.visible = false;
    this.pathLine.frustumCulled = false;
    this.scene.add(this.pathLine);

    this.trailGeom.setAttribute(
      "position",
      new THREE.BufferAttribute(new Float32Array(6), 3)
    );
    this.trailLine = new THREE.Line(
      this.trailGeom,
      new THREE.LineBasicMaterial({
        color: 0x2dd4bf,
        depthTest: true,
        transparent: true,
        opacity: PATH_LINE_OPACITY_FULL,
      })
    );
    this.trailLine.visible = false;
    this.trailLine.frustumCulled = false;
    this.scene.add(this.trailLine);

    this.movementWatchView = new MovementWatchView(this.scene, () =>
      this.placedObjects as ReadonlyMap<string, import("./grid.js").TerrainProps>
    );

    this.selectionOutlineMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      depthTest: true,
      linewidth: 3,
    });
    this.selectionOutline = new THREE.LineSegments(
      new THREE.BufferGeometry(),
      this.selectionOutlineMat
    );
    this.selectionOutline.visible = false;
    this.selectionOutline.frustumCulled = false;
    this.scene.add(this.selectionOutline);

    this.teleporterLinkHighlightMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.teleporterLinkHighlight = new THREE.Mesh(
      new THREE.PlaneGeometry(0.92, 0.92),
      this.teleporterLinkHighlightMat
    );
    this.teleporterLinkHighlight.rotation.x = -Math.PI / 2;
    this.teleporterLinkHighlight.position.set(0, 0.024, 0);
    this.teleporterLinkHighlight.visible = false;
    this.scene.add(this.teleporterLinkHighlight);

    this.teleporterDraftDestHighlightMat = new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    this.teleporterDraftDestHighlight = new THREE.Mesh(
      new THREE.PlaneGeometry(0.92, 0.92),
      this.teleporterDraftDestHighlightMat
    );
    this.teleporterDraftDestHighlight.rotation.x = -Math.PI / 2;
    this.teleporterDraftDestHighlight.position.set(0, 0.026, 0);
    this.teleporterDraftDestHighlight.visible = false;
    this.scene.add(this.teleporterDraftDestHighlight);

    this.roomEntrySpawnRingMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.roomEntrySpawnRing = new THREE.Mesh(
      new THREE.RingGeometry(0.22, 0.42, 48),
      this.roomEntrySpawnRingMat
    );
    this.roomEntrySpawnRing.rotation.x = -Math.PI / 2;
    this.roomEntrySpawnRing.visible = false;
    this.scene.add(this.roomEntrySpawnRing);

    this.tutorialMineHighlightRingMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.tutorialMineHighlightRing = new THREE.Mesh(
      new THREE.RingGeometry(0.28, 0.48, 48),
      this.tutorialMineHighlightRingMat
    );
    this.tutorialMineHighlightRing.rotation.x = -Math.PI / 2;
    this.tutorialMineHighlightRing.visible = false;
    this.scene.add(this.tutorialMineHighlightRing);

    const claimBarMesh = (w: number, h: number, color: number, opacity: number): THREE.Mesh => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false })
      );
      m.renderOrder = 110;
      return m;
    };
    this.blockClaimBarFill = claimBarMesh(0.76, 0.08, 0xfacc15, 1);
    this.blockClaimBarFill.position.z = 0.001;
    this.blockClaimBar.add(claimBarMesh(0.84, 0.14, 0x0f172a, 0.85), this.blockClaimBarFill);
    this.blockClaimBar.visible = false;
    this.scene.add(this.blockClaimBar);

    const fogInner = Game.readFogNumber(LS_FOG_INNER, FOG_INNER_RADIUS);
    const fogOuter = Game.readFogNumber(LS_FOG_OUTER, FOG_OUTER_RADIUS);
    const fogR = Game.normalizeFogRadii(fogInner, fogOuter);
    this.fogOfWar = new FogOfWarPass(fogR.inner, fogR.outer);
    this.fogOfWar.setEnabled(localStorage.getItem(LS_FOG_ENABLED) === "1");

    const onResize = (): void => this.resize();
    this.ro = new ResizeObserver(onResize);
    this.ro.observe(this.canvasHost);
    onResize();

    const canvas = this.renderer.domElement;
    canvas.addEventListener("pointermove", this.onPointerMove, {
      passive: false,
    });
    canvas.addEventListener("pointerdown", this.onPointerDown);
    canvas.addEventListener("pointerup", this.onPointerUp);
    canvas.addEventListener("pointercancel", this.onPointerUp);
    canvas.addEventListener("wheel", this.onWheel, {
      passive: false,
    });
    canvas.addEventListener("contextmenu", this.onCanvasContextMenu, {
      passive: false,
      capture: true,
    });

    // Touch pinch/twist: always release pointer ids at window level so lifts outside
    // the canvas (or missed canvas events) cannot leave stale entries in touchPointers.
    window.addEventListener("pointerup", this.onWindowTouchPointerEnd, true);
    window.addEventListener("pointercancel", this.onWindowTouchPointerEnd, true);
    window.addEventListener("pointerdown", this.onWindowTouchPointerDown, true);
    document.addEventListener("visibilitychange", this.onDocumentVisibilityChange);
    window.addEventListener("pagehide", this.onWindowPageHide);

    this.rebuildDoorKeys();
    this.syncWalkableFloorMeshes();
    this.scene.add(this.voxelTexts.mesh);
    void ensureAchievementCelebrationTexture().then((tex) => {
      this.achievementCelebrationTexture = tex;
    });
  }

  private rebuildDoorKeys(): void {
    this.doorTileKeys.clear();
    for (const d of this.doors) {
      this.doorTileKeys.add(tileKey(d.x, d.z));
    }
  }

  getRoomId(): string {
    return this.roomId;
  }

  /**
   * When standing on a billboard footprint tile with a visit URL, returns
   * metadata for the HUD “Visit …” pill (same placement as portal Enter).
   */
  getStandingBillboardVisitOffer(): {
    billboardId: string;
    campaignId?: string;
    visitName: string;
    visitUrl: string;
    miniappTargetUrl?: string;
  } | null {
    if (!this.selfMesh) return null;
    const t = this.selfTile();
    const hit = pickBillboardVisitOnFootprintTile(
      t.x,
      t.y,
      this.billboardSpecs.values(),
      Date.now()
    );
    if (!hit?.visitUrl && !hit?.miniappTargetUrl) return null;
    return {
      billboardId: hit.id,
      campaignId: hit.campaignId,
      visitName: hit.visitName,
      visitUrl: hit.visitUrl,
      miniappTargetUrl: hit.miniappTargetUrl,
    };
  }

  /** Iterable billboard specs for campaign proximity analytics. */
  iterBillboardSpecs(): Iterable<BillboardState> {
    return this.billboardSpecs.values();
  }

  /** Consume primary taps before walk navigation (null to clear). */
  /** Right-click / touch long-press hook; return true to consume (skips the built-in menus). */
  setWorldContextInterceptor(fn: ((clientX: number, clientY: number) => boolean) | null): void {
    this.worldContextInterceptor = fn;
  }

  /**
   * Read-only look at the room for optional visual layers that draw over it (with
   * `addFrameHook`). They add their own objects to `scene` and must not touch the rest.
   */
  overlayView(): GameOverlayView {
    return {
      roomId: this.roomId,
      scene: this.scene,
      camera: this.camera,
      lookAt: this.cameraLookAt,
      bufferHeight: this.renderer.domElement.height,
      settled: this.meshBuildQueue.length === 0 && this.blockPhaseIn.isIdle(),
      warp: this.roomWarp.ring(performance.now()),
      built: this.meshBuildQueue.length === 0 && this.placedObjects.size > 0,
      blocksSig: `${this.minimapRevision}|${this.lastMeshResidencyChunkSig}`,
      residentChunks: this.meshResidentChunks,
      blockKeysInChunk: (ck) => this.placedObjects.keysInChunk(ck),
      block: (key) => this.placedObjects.get(key),
      requestFrame: () => this.requestRender(),
      requestAmbientFrame: () => {
        this.ambientFrameWanted = true;
      },
    };
  }

  /** Hide the local player's name tag (it can cover ground markers under the avatar). */
  setHideSelfNameTag(on: boolean): void {
    this.hideSelfNameTag = on;
    this.refreshAllNameLabelScales();
    this.requestRender(80);
  }

  /** Tiles with something on them that the viewer's prefab can't replace. The server has the last word. */
  setPrefabReplaceRule(rule: BuildTileRule | null): void {
    this.prefabReplaceRule = rule;
  }

  /** Session Replay: other players whose name tag stays off, by address. */
  setPlayersWithoutNameTag(addresses: ReadonlySet<string>): void {
    this.playersWithoutNameTag = addresses;
    this.refreshAllNameLabelScales();
    this.requestRender();
  }

  /** Limits where this room can be built on (Land zones). Covers blocks, floor and stamps. */
  setBuildTileRule(rule: BuildTileRule | null): void {
    this.buildTileRule = rule;
    this.requestRender(80);
  }

  /**
   * land: a whole room as one light model to carry around the map, counted from its corner.
   * The caller disposes of it.
   */
  makeRoomModel(
    blocks: readonly (readonly [x: number, z: number, level: number, props: BlockStyleProps])[],
    floor: readonly (readonly [x: number, z: number, rgb: number])[]
  ): THREE.Object3D {
    const groups = blocks.map(([x, z, level, props]) => {
      const g = this.makeBlockMesh(props, { ghost: true, inspectorPreview: true, floorLayer: level, tileX: x, tileZ: z });
      g.position.set(x, level * BLOCK_SIZE + (this.obstacleHeight(props) * this.blockVisualScale) / 2, z);
      return g;
    });
    const model = bakeRoomModel(groups, floor);
    for (const g of groups) disposePlacedBlockGroupContents(g);
    return model;
  }

  /** land: leave out the blocks in this area while something else is shown there; null shows them again. */
  hideBlocksIn(area: DesignBbox | null): void {
    this.syncPrefabPlaceSuppressFootprint(
      area && footprintTiles(area.minX, area.minZ, area.maxX - area.minX + 1, area.maxZ - area.minZ + 1, 0)
    );
  }

  countBlocksIn(area: DesignBbox): number {
    let n = 0;
    for (let x = area.minX; x <= area.maxX; x++) {
      for (let z = area.minZ; z <= area.maxZ; z++) {
        for (const k of [`${x},${z}`, `${x},${z},0`, `${x},${z},1`, `${x},${z},2`]) if (this.placedObjects.has(k)) n++;
      }
    }
    return n;
  }

  setWorldTapInterceptor(
    fn: ((clientX: number, clientY: number) => boolean) | null
  ): void {
    this.worldTapInterceptor = fn;
  }

  /**
   * Register a per-frame visual update; returns an unsubscribe function. With `afterCamera` it
   * runs once this frame's camera orbit / follow is applied (camera matrices up to date), so
   * anything projected to the screen or turned toward the camera doesn't lag a frame behind.
   */
  addFrameHook(fn: (dtSec: number, nowMs: number) => boolean, opts?: { afterCamera?: boolean }): () => void {
    const set = opts?.afterCamera ? this.lateFrameHooks : this.frameHooks;
    set.add(fn);
    this.requestRender(250);
    return () => {
      set.delete(fn);
    };
  }

  /** Camera pick ray for a screen point (shared raycaster; use the result immediately). */
  pickRayAt(clientX: number, clientY: number): THREE.Raycaster | null {
    if (!this.updateNdc(clientX, clientY)) return null;
    this.camera.updateMatrixWorld();
    this.camera.updateProjectionMatrix();
    this.raycaster.setFromCamera(this.ndc, this.camera);
    return this.raycaster;
  }

  /** Floor tile under a screen point (`x` = world X, `z` = world Z). */
  pickFloorTileAt(clientX: number, clientY: number): { x: number; z: number } | null {
    const ft = this.pickFloor(clientX, clientY);
    return ft ? { x: ft.x, z: ft.y } : null;
  }

  /** Placed block key (`x,z,y` or legacy `x,z`) under a screen point, if any. */
  pickPlacedBlockKeyAt(clientX: number, clientY: number): string | null {
    return this.pickBlockKey(clientX, clientY);
  }

  /**
   * Identicon sprite of an avatar (self or remote), for short combat animations that nudge,
   * tilt, scale or tint it. Callers restore the rest pose: position (0, d/2, 0), scale (d, d),
   * material rotation 0 and white colour, where d is {@link avatarIdenticonDiameter}.
   */
  getAvatarIdenticonSprite(address: string): THREE.Sprite | null {
    const g = address && address === this.selfAddress ? this.selfMesh : this.others.get(address);
    return (g?.userData.identiconMesh as THREE.Sprite | undefined) ?? null;
  }

  /** World diameter of avatar identicons. */
  avatarIdenticonDiameter(): number {
    return this.avatarIdenticonWorldDiameter();
  }

  /** Middle of a placed block, or of an empty tile at that level. */
  placedBlockCenter(x: number, z: number, y: number): THREE.Vector3 {
    const meta = this.getPlacedAt(x, z, y);
    const h = (meta ? placedBlockHeight(meta) : BLOCK_SIZE) * this.blockVisualScale;
    return new THREE.Vector3(x, y * BLOCK_SIZE + h / 2, z);
  }

  /** Rendered avatar position for self or a remote player. */
  getAvatarWorldPosition(address: string): { x: number; y: number; z: number } | null {
    const g =
      address && address === this.selfAddress ? this.selfMesh : this.others.get(address);
    if (!g) return null;
    return { x: g.position.x, y: g.position.y, z: g.position.z };
  }

  private readonly posedBlocks = new Map<string, { mesh: THREE.Object3D; index: number; rest: THREE.Matrix4 }>();

  /**
   * Lift, squash or widen one placed block for a moment, standing on its own bottom; null puts it
   * back. Only drawn: walking and picking still use the block where it is.
   */
  poseBlock(key: string, pose: { lift?: number; tall?: number; wide?: number } | null): boolean {
    let at = this.posedBlocks.get(key);
    // Every change near a block builds its batch anew.
    if (at && at.mesh.parent !== this.scene) {
      this.posedBlocks.delete(key);
      at = undefined;
    }
    if (!at) {
      if (!pose) return true;
      const own = this.blockMeshes.get(key);
      if (own) {
        own.updateMatrix();
        at = { mesh: own, index: -1, rest: own.matrix.clone() };
      } else {
        for (const batch of this.instancedBlockMeshes) {
          const index = (batch.userData["instancedBlockTileKeys"] as string[] | undefined)?.indexOf(key) ?? -1;
          if (index < 0) continue;
          at = { mesh: batch, index, rest: new THREE.Matrix4() };
          batch.getMatrixAt(index, at.rest);
          break;
        }
      }
      if (!at) return false;
      this.posedBlocks.set(key, at);
    }
    const meta = this.placedObjects.get(key);
    const e = at.rest.elements;
    const half = ((meta ? placedBlockHeight(meta) : BLOCK_SIZE) * this.blockVisualScale) / 2;
    const { lift = 0, tall = 1, wide = 1 } = pose ?? {};
    const [x, y, z] = [e[12]!, e[13]!, e[14]!];
    // In world directions, so a turned or tipped block is squashed downwards too.
    const m = new THREE.Matrix4()
      .makeTranslation(x, y - half + lift, z)
      .multiply(new THREE.Matrix4().makeScale(wide, tall, wide))
      .multiply(new THREE.Matrix4().makeTranslation(-x, -(y - half), -z))
      .multiply(at.rest);
    if (at.index >= 0) {
      const batch = at.mesh as THREE.InstancedMesh;
      batch.setMatrixAt(at.index, pose ? m : at.rest);
      batch.instanceMatrix.needsUpdate = true;
    } else {
      (pose ? m : at.rest).decompose(at.mesh.position, at.mesh.quaternion, at.mesh.scale);
    }
    if (!pose) this.posedBlocks.delete(key);
    return true;
  }

  /** A loose copy of a placed block where it stands, for a goodbye; the caller removes it with `drop`. */
  copyOfBlock(key: string): { object: THREE.Group; drop: () => void } | null {
    const meta = this.placedObjects.get(key);
    if (!meta || meta.gate || meta.teleporter || meta.signboardId || meta.unlockPad || meta.saleDisplayId) return null;
    const [x, z, y = 0] = key.split(",").map(Number) as [number, number, number?];
    const object = this.makeBlockMesh(meta, { inspectorPreview: true, tileX: x, tileZ: z, floorLayer: y });
    object.position.set(x, y * BLOCK_SIZE + (this.obstacleHeight(meta) * this.blockVisualScale) / 2, z);
    object.traverse((o) => {
      o.userData["skipBlockPickAndBounds"] = true;
      o.raycast = () => {};
    });
    return {
      object,
      drop: () => {
        object.removeFromParent();
        disposePlacedBlockGroupContents(object);
      },
    };
  }

  /** The mesh of a block that has one of its own (gold blocks do). */
  ownBlockMesh(key: string): THREE.Group | null {
    return this.blockMeshes.get(key) ?? null;
  }

  /** There is a floor tile and nothing stands on it. */
  isBareFloor(x: number, z: number): boolean {
    return this.walkableFloorTiles.has(`${x},${z}`) && !this.placedObjects.has(blockKey(x, z, 0));
  }

  /** Keep rendering for `ms` (room feature animations, effects). */
  requestRenderFor(ms: number): void {
    this.requestRender(ms);
  }

  /**
   * Ground (floor plane) points under the four screen corners, in world tile
   * coordinates, clockwise from top-left. The isometric camera sees a rotated
   * quad on the floor; the Pixel minimap outlines it. Null before layout.
   */
  getGroundViewFootprint(): Array<{ x: number; z: number }> | null {
    const w = this.canvasHost.clientWidth;
    const h = this.canvasHost.clientHeight;
    if (w <= 0 || h <= 0) return null;
    this.camera.updateMatrixWorld();
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -WALKABLE_FLOOR_TOP_Y);
    const ray = new THREE.Raycaster();
    const hit = new THREE.Vector3();
    const out: Array<{ x: number; z: number }> = [];
    for (const [nx, ny] of [
      [-1, 1],
      [1, 1],
      [1, -1],
      [-1, -1],
    ] as const) {
      ray.setFromCamera(new THREE.Vector2(nx, ny), this.camera);
      if (!ray.ray.intersectPlane(plane, hit)) return null;
      out.push({ x: hit.x, z: hit.z });
    }
    return out;
  }

  /** Changes whenever floor or blocks change, so the minimap knows to redraw. */
  getMinimapRevision(): number {
    return this.minimapRevision;
  }

  /** The room, or a large part of it, was replaced: the next minimap redraw covers all of it. */
  private markMinimapRoomChanged(): void {
    this.minimapRevision++;
    this.minimapEditedTiles = null;
  }

  /** Blocks or floor changed on these tiles only. `remove` holds tile or block keys. */
  private markMinimapTilesEdited(
    add: readonly (string | { x: number; z: number })[],
    remove: readonly string[]
  ): void {
    this.minimapRevision++;
    const edited = this.minimapEditedTiles;
    if (!edited) return;
    for (const keys of [add, remove]) {
      for (const k of keys) {
        if (typeof k !== "string") {
          edited.add(tileKey(k.x, k.z));
          continue;
        }
        const level = k.indexOf(",", k.indexOf(",") + 1);
        edited.add(level < 0 ? k : k.slice(0, level));
      }
    }
  }

  /** One tile seen from above; `topRgb` is the color of its highest block. */
  private minimapTileAt(
    x: number,
    z: number,
    k: string,
    isBase: boolean,
    topRgb: number | undefined
  ): MinimapTile {
    const portal =
      this.doorTileKeys.has(k) ||
      this.placedObjects.teleporterKeysAtTile(x, z).size > 0;
    let rgb: number | null = null;
    if (portal) rgb = TERRAIN_TILE_DOOR_COLOR;
    else if (topRgb !== undefined) rgb = topRgb;
    else if (isBase) {
      if (!this.removedBaseFloorKeys.has(k)) {
        rgb = this.baseFloorColorByKey.get(k) ?? TERRAIN_TILE_CORE_COLOR;
      }
    } else if (this.extraFloorKeys.has(k)) {
      rgb = this.extraFloorColorByKey.get(k) ?? TERRAIN_TILE_EXTRA_COLOR;
    }
    return { x, z, rgb, raised: !portal && topRgb !== undefined };
  }

  /**
   * Top-down colors of the current room for the minimap, from data the client
   * already holds. Rooms that stream by chunk report only the loaded chunks
   * (`partial`), with `rgb: null` for loaded tiles that have no floor.
   */
  collectMinimapTiles(): MinimapTiles {
    const base = this.roomBounds;
    const partial = roomUsesSpatialInterest(base);
    // From here on edits are collected tile by tile. A streamed room changes by whole
    // chunks, so it is always collected in full (only the loaded part, which is small).
    this.minimapEditedTiles = partial ? null : new Set();
    const tops = new Map<string, { y: number; rgb: number }>();
    for (const [k, meta] of this.placedObjects) {
      const [x, z, yRaw] = k.split(",").map(Number);
      const y = yRaw ?? 0;
      const tk = tileKey(x!, z!);
      const prev = tops.get(tk);
      if (prev && prev.y > y) continue;
      tops.set(tk, { y, rgb: resolveBlockColorRgb(meta) });
    }
    const tiles: MinimapTile[] = [];
    const seen = new Set<string>();
    const push = (x: number, z: number, isBase: boolean): void => {
      const k = tileKey(x, z);
      if (seen.has(k)) return;
      seen.add(k);
      const tile = this.minimapTileAt(x, z, k, isBase, tops.get(k)?.rgb);
      if (tile.rgb !== null || partial) tiles.push(tile);
    };
    const inBase = (x: number, z: number): boolean =>
      x >= base.minX && x <= base.maxX && z >= base.minZ && z <= base.maxZ;
    if (partial) {
      const rect = this.getViewInterestRect();
      if (rect) {
        for (const ck of interestChunksFromRect(rect)) {
          for (const { x, z } of this.tilesInFloorChunk(ck, base)) push(x, z, true);
        }
      }
    } else {
      for (let z = base.minZ; z <= base.maxZ; z++) {
        for (let x = base.minX; x <= base.maxX; x++) push(x, z, true);
      }
      for (const source of [this.extraFloorKeys, tops.keys()]) {
        for (const k of source) {
          const [x, z] = k.split(",").map(Number);
          push(x!, z!, inBase(x!, z!));
        }
      }
    }
    return { tiles, partial, roomBounds: { ...base } };
  }

  /**
   * The tiles edited since the last collect (`rgb: null` where nothing is left), or null when
   * the whole room has to be collected. Reading a big room takes tens of milliseconds, too
   * long to repeat for every block another player places.
   */
  collectEditedMinimapTiles(): MinimapTile[] | null {
    const edited = this.minimapEditedTiles;
    if (!edited) return null;
    const base = this.roomBounds;
    const tiles: MinimapTile[] = [];
    for (const k of edited) {
      const comma = k.indexOf(",");
      const x = Number(k.slice(0, comma));
      const z = Number(k.slice(comma + 1));
      const top =
        this.placedObjects.get(blockKey(x, z, 2)) ??
        this.placedObjects.get(blockKey(x, z, 1)) ??
        this.placedObjects.get(blockKey(x, z, 0)) ??
        this.placedObjects.get(k);
      const isBase =
        x >= base.minX && x <= base.maxX && z >= base.minZ && z <= base.maxZ;
      tiles.push(
        this.minimapTileAt(x, z, k, isBase, top ? resolveBlockColorRgb(top) : undefined)
      );
    }
    edited.clear();
    return tiles;
  }

  /** Where the server has us (`selfPlace`). */
  getSelfPosition(): { x: number; y: number; z: number } | null {
    if (!this.selfMesh) return null;
    const { x, y, z } = this.selfPlace();
    return { x, y, z };
  }

  getSelfScreenPosition(
    yOffset = 1.05
  ): { x: number; y: number } | null {
    if (!this.selfMesh) return null;
    return this.getWorldScreenPosition(
      this.selfMesh.position.x,
      this.selfMesh.position.y + yOffset,
      this.selfMesh.position.z
    );
  }

  /** Canvas-local screen position for a world point (e.g. teleporter Set pill anchor). */
  getWorldScreenPosition(
    wx: number,
    wy: number,
    wz: number
  ): { x: number; y: number } | null {
    const world = new THREE.Vector3(wx, wy, wz);
    const projected = world.project(this.camera);
    const { w, h } = this.canvasSize();
    const sx = ((projected.x + 1) * 0.5) * w;
    const sy = ((1 - projected.y) * 0.5) * h;
    if (!Number.isFinite(sx) || !Number.isFinite(sy)) return null;
    return { x: sx, y: sy };
  }

  getTileScreenPosition(
    tileX: number,
    tileZ: number,
    yOffset = 1.15
  ): { x: number; y: number } | null {
    let wy = yOffset;
    for (let y = 0; y <= 2; y++) {
      const meta = this.getPlacedAt(tileX, tileZ, y);
      if (meta) {
        wy = y * BLOCK_SIZE + this.obstacleHeight(meta) * this.blockVisualScale + yOffset;
        break;
      }
    }
    return this.getWorldScreenPosition(tileX, wy, tileZ);
  }

  /** Viewport coordinates for HUD pills anchored to a floor tile (e.g. teleporter Set). */
  getTileViewportPosition(
    tileX: number,
    tileZ: number,
    yOffset = 1.15
  ): { x: number; y: number } | null {
    const local = this.getTileScreenPosition(tileX, tileZ, yOffset);
    if (!local) return null;
    const rect = this.renderer.domElement.getBoundingClientRect();
    return { x: rect.left + local.x, y: rect.top + local.y };
  }

  /** Canvas-local screen position of the primary World Cup ball (id `"field"` when present). */
  getPrimaryWorldcupBallScreenPosition(): {
    x: number;
    y: number;
    radius: number;
  } | null {
    const mesh =
      this.worldcupBalls.get("field") ??
      this.worldcupBalls.values().next().value;
    if (!mesh) return null;
    const { w, h } = this.canvasSize();
    const project = (wx: number, wy: number, wz: number) => {
      const world = new THREE.Vector3(wx, wy, wz);
      world.project(this.camera);
      const sx = ((world.x + 1) * 0.5) * w;
      const sy = ((1 - world.y) * 0.5) * h;
      if (!Number.isFinite(sx) || !Number.isFinite(sy)) return null;
      return { x: sx, y: sy };
    };
    const center = project(
      mesh.position.x,
      mesh.position.y,
      mesh.position.z
    );
    if (!center) return null;
    const edge = project(
      mesh.position.x + Game.WORLDCUP_BALL_RADIUS,
      mesh.position.y,
      mesh.position.z
    );
    const radius = edge
      ? Math.max(4, Math.hypot(edge.x - center.x, edge.y - center.y))
      : 12;
    return { x: center.x, y: center.y, radius };
  }

  /**
   * Canvas-local screen position of a player's avatar (self or other), plus a
   * projected body radius for Participant Edge Marker on-screen tests.
   */
  getPlayerScreenPosition(
    address: string
  ): { x: number; y: number; radius: number } | null {
    const g = this.avatarGroupForAddress(address);
    if (!g) return null;
    const { w, h } = this.canvasSize();
    const project = (wx: number, wy: number, wz: number) => {
      const world = new THREE.Vector3(wx, wy, wz);
      world.project(this.camera);
      const sx = ((world.x + 1) * 0.5) * w;
      const sy = ((1 - world.y) * 0.5) * h;
      if (!Number.isFinite(sx) || !Number.isFinite(sy)) return null;
      return { x: sx, y: sy };
    };
    const bodyR = 0.45;
    const center = project(g.position.x, g.position.y + 0.7, g.position.z);
    if (!center) return null;
    const edge = project(
      g.position.x + bodyR,
      g.position.y + 0.7,
      g.position.z
    );
    const radius = edge
      ? Math.max(8, Math.hypot(edge.x - center.x, edge.y - center.y))
      : 16;
    return { x: center.x, y: center.y, radius };
  }

  getPlaceRadiusBlocks(): number {
    return this.placeRadiusBlocks;
  }

  /** Opt-in camera hitch capture (`?camjit=1`). See `cameraJitterCapture.ts`. */
  enableCameraJitterCapture(on = true): void {
    if (on) {
      if (!this.cameraJitterCapture) {
        this.cameraJitterCapture = new CameraJitterCapture();
      }
      this.cameraJitterCapture.setEnabled(true);
      this.cameraJitterCapture.clear();
    } else if (this.cameraJitterCapture) {
      this.cameraJitterCapture.setEnabled(false);
    }
  }

  dumpCameraJitterCapture(): CamJitDump | null {
    return this.cameraJitterCapture?.dump() ?? null;
  }

  clearCameraJitterCapture(): void {
    this.cameraJitterCapture?.clear();
  }

  getCameraJitterHudLine(): string | null {
    if (!this.cameraJitterCapture?.isEnabled()) return null;
    return this.cameraJitterCapture.hudLine();
  }

  private sampleCameraJitterIfEnabled(dt: number): void {
    const cap = this.cameraJitterCapture;
    if (!cap?.isEnabled() || !this.selfMesh || !this.selfTargetPos) return;
    cap.sample({
      t: performance.now(),
      dt,
      meshX: this.selfMesh.position.x,
      meshZ: this.selfMesh.position.z,
      targetX: this.selfTargetPos.x,
      targetZ: this.selfTargetPos.z,
      lookX: this.cameraLookAt.x,
      lookZ: this.cameraLookAt.z,
      aheadX: this.cameraLookAhead.x,
      aheadZ: this.cameraLookAhead.z,
      svx: this.selfServerVx,
      svz: this.selfServerVz,
      playback: Boolean(this.selfMoveOrder),
    });
  }

  /** Snapshot for debug HUD (room layout, counts, local pose). */
  getDebugStats(): {
    roomId: string;
    bounds: RoomBounds;
    doorCount: number;
    obstacleCount: number;
    extraFloorCount: number;
    remotePlayerCount: number;
    /** Local + remote avatars in scene (matches server list when in sync). */
    avatarCount: number;
    selfPosition: { x: number; y: number; z: number } | null;
    zoomFrustum: number;
    fogEnabled: boolean;
    fogInner: number;
    fogOuter: number;
    buildMode: boolean;
    floorExpandMode: boolean;
    walkableFloorMeshCount: number;
    /** Chunks with live terrain/floor meshes (mesh residency). */
    meshResidentChunkCount: number;
    /** Live fancy + counted toward scene (excludes pure data). */
    liveBlockMeshCount: number;
    /** Obstacle keys waiting for budgeted mesh build. */
    meshBuildPendingCount: number;
    lastSceneMutation: { reason: string; msAgo: number } | null;
  } {
    const self = this.selfMesh;
    const r = this.getFogOfWarRadii();
    return {
      roomId: this.roomId,
      bounds: { ...this.roomBounds },
      doorCount: this.doors.length,
      obstacleCount: this.placedObjects.size,
      extraFloorCount: this.extraFloorKeys.size,
      remotePlayerCount: this.others.size,
      avatarCount: (self ? 1 : 0) + this.others.size,
      selfPosition: self
        ? {
            x: self.position.x,
            y: self.position.y,
            z: self.position.z,
          }
        : null,
      zoomFrustum: this.frustumSize,
      fogEnabled: this.getFogOfWarEnabled(),
      fogInner: r.inner,
      fogOuter: r.outer,
      buildMode: this.buildMode,
      floorExpandMode: this.floorExpandMode,
      walkableFloorMeshCount: this.walkableFloorTiles.size,
      meshResidentChunkCount: this.meshResidentChunks.size,
      liveBlockMeshCount:
        this.blockMeshes.size + this.instancedBlockTileKeys.size,
      meshBuildPendingCount: this.meshBuildQueue.length,
      lastSceneMutation: this.lastSceneMutation
        ? {
            reason: this.lastSceneMutation.reason,
            msAgo: Math.round(performance.now() - this.lastSceneMutation.atMono),
          }
        : null,
    };
  }

  private markSceneMutation(reason: string): void {
    this.lastSceneMutation = { reason, atMono: performance.now() };
    this.sceneMutationVersion++;
    this.requestRender();
  }

  private requestRender(continuousMs = 0): void {
    this.renderDirty = true;
    if (continuousMs > 0) {
      this.continuousRenderUntilMono = Math.max(
        this.continuousRenderUntilMono,
        performance.now() + continuousMs
      );
    }
  }

  /** Hall grew while this client was already inside (Public Directory slots). */
  applyLiveRoomBounds(bounds: RoomBounds): void {
    const prev = this.roomBounds;
    if (
      prev.minX === bounds.minX &&
      prev.maxX === bounds.maxX &&
      prev.minZ === bounds.minZ &&
      prev.maxZ === bounds.maxZ
    ) {
      return;
    }
    this.markMinimapRoomChanged();
    this.roomBounds = { ...bounds };
    this.walkBounds = walkBoundsForRoom(this.roomBounds, this.extraFloorKeys);
    registerClientRoomBounds(this.roomId, this.roomBounds);
    this.syncRoomZoomMaxFromBounds(this.roomBounds);
    if (!roomUsesSpatialInterest(this.roomBounds)) {
      this.syncWalkableFloorMeshes();
    }
    this.markSceneMutation("applyLiveRoomBounds");
  }

  applyRoomFromWelcome(msg: {
    roomId: string;
    roomBounds: RoomBounds;
    doors: {
      x: number;
      z: number;
      targetRoomId: string;
      spawnX: number;
      spawnZ: number;
    }[];
    placeRadiusBlocks?: number;
    /**
     * What stays on screen while the new room grows in: the whole old room, or only its sky.
     * Leave out for an instant cut (previews).
     */
    warp?: "room" | "sky";
    /** `applyWelcomeFloorPayload` follows before the next frame: leave the floor to it. */
    floorFollows?: boolean;
  }): void {
    this.captureRoomWarp(msg.warp);
    this.floorDataPending = msg.floorFollows === true;
    this.markMinimapRoomChanged();
    const prevRoomId = this.roomId;
    this.roomId = msg.roomId;
    this.roomBounds = msg.roomBounds;
    this.walkBounds = { ...this.roomBounds };
    registerClientRoomBounds(msg.roomId, msg.roomBounds);
    this.syncRoomZoomMaxFromBounds(msg.roomBounds);
    this.doors = msg.doors.map((d) => ({ ...d }));
    if (
      msg.placeRadiusBlocks !== undefined &&
      Number.isFinite(msg.placeRadiusBlocks)
    ) {
      this.placeRadiusBlocks = Math.max(
        0,
        Math.min(64, msg.placeRadiusBlocks)
      );
    }
    
    // Clear all obstacles and floor tiles from previous room
    this.placedObjects.clear();
    this.blockingTileKeys.clear();
    this.extraFloorKeys.clear();
    this.extraFloorColorByKey.clear();
    this.baseFloorColorByKey.clear();
    this.removedBaseFloorKeys.clear();
    this.noWalkFloorKeys.clear();
    this.clearNoWalkFloorCues();
    this.clearMosquitoTagVisuals();

    // Clear block meshes from scene
    for (const [, mesh] of this.blockMeshes) {
      this.scene.remove(mesh);
      disposePlacedBlockGroupContents(mesh);
    }
    this.blockMeshes.clear();
    this.invalidateSignpostHintOcclIndex();
    this.meshResidentChunks.clear();
    this.lastMeshResidencyChunkSig = "";
    this.lastResidencyCheckX = Number.NaN;
    this.lastResidencyCheckZ = Number.NaN;
    this.meshBuildQueue.length = 0;
    this.meshBuildQueueSet.clear();
    this.extraFloorKeysByChunk.clear();
    this.disposeInstancedBlockMeshes();
    // Floor/door visuals are residency-incremental; clearing chunk residency alone
    // does not mark prior-room tiles as "left", so dispose them explicitly.
    this.walkableFloorTiles.clear();
    this.groundEdges.reset();
    this.disposeWalkableFloorVisualMeshes();
    for (const [, marker] of this.doorMarkerMeshes) {
      this.scene.remove(marker);
      marker.geometry.dispose();
      (marker.material as THREE.Material).dispose();
    }
    this.doorMarkerMeshes.clear();
    this.clearTeleporterMarkers();

    // worldcup: balls + goalies are room-scoped; clear and rebuild goal frames per room
    this.clearWorldcupBalls();
    this.clearWorldcupGoalies();
    this.syncWorldcupGoals(normalizeRoomId(msg.roomId));

    this.rebuildDoorKeys();
    this.dropWalks(normalizeRoomId(prevRoomId) === normalizeRoomId(this.roomId));
    this.selectedBlockKey = null;
    // Neither a move nor a finger still down belongs to the next room: the same
    // tile there holds another block.
    this.cancelReposition();
    this.clearPendingBuildPlace();
    this.selectionOutline.visible = false;
    this.teleporterLinkHighlight.visible = false;
    this.teleporterDraftDestHighlight.visible = false;
    this.teleporterEditDestDraft = null;
    this.roomJoinSpawnTile = null;
    this.roomEntrySpawnRing.visible = false;
    this.tutorialMineHighlightTile = null;
    this.tutorialMineHighlightRing.visible = false;
    this.clearTutorialAttentionCue();
    this.roomEntrySpawnPickHandler = null;
    this.clearCosmeticGallery();
    this.clearSaleDisplays();
    if (!roomUsesSpatialInterest(msg.roomBounds) && !this.floorDataPending) {
      this.syncWalkableFloorMeshes();
    }
    this.voxelTexts.setAll([]);
    this.refreshPathLine();
    this.syncPlacementRangeHints();
    this.markSceneMutation("applyRoomFromWelcome");
    
    // Clear canvas identicons when leaving canvas room
    if (normalizeRoomId(prevRoomId) === CANVAS_ROOM_ID && normalizeRoomId(this.roomId) !== CANVAS_ROOM_ID) {
      this.clearAllCanvasClaims();
    }
  }

  /**
   * Back after a lost connection: can the room on screen stay up? Then the welcome only puts
   * right what changed. Rooms that are loaded in areas or run a game of their own start anew.
   */
  canStayInRoom(msg: { roomId: string; roomBounds: RoomBounds; doors: readonly object[] }): boolean {
    const id = normalizeRoomId(msg.roomId);
    return (
      id === normalizeRoomId(this.roomId) &&
      (id === HUB_ROOM_ID || id === CHAMBER_ROOM_ID || usesPlayerRoomZoomCap(id)) &&
      !isWildsRoomId(id) &&
      !isOverspaceRoomId(id) &&
      !roomUsesSpatialInterest(msg.roomBounds) &&
      JSON.stringify([msg.roomBounds, msg.doors]) === JSON.stringify([this.roomBounds, this.doors]) &&
      !this.roomChangePending &&
      !this.isRoomWarping() &&
      !this.isRoomHeld() &&
      !this.streamPresentationActive
    );
  }

  /** Instead of {@link applyRoomFromWelcome} when the room stays: only the walks start anew. */
  stayInRoom(): void {
    this.dropWalks(true);
    this.refreshPathLine();
  }

  /** Everybody's walks end here: the welcome says where they all are. */
  private dropWalks(sameRoom: boolean): void {
    this.clearMapWalk();
    const walk = this.walkAhead.route ?? this.selfMoveOrder ?? this.lastSelfPlayback;
    const goal = this.unsentClick ?? walk?.path.at(-1);
    const heard = !this.unsentClick && !this.walkAhead.waiting;
    this.unsentClick = null;
    this.walkToResume =
      goal && this.selfMesh && sameRoom
        ? { goal, from: this.selfMesh.position.clone(), heard }
        : null;
    this.walkAhead.reset();
    this.pathGoal = null;
    this.pathPreviewGoal = null;
    this.pendingGateAdjacentInteract = null;
    this.lastTerrainPath = null;
    this.hideTrailImmediate();
    this.beginPathFadeOut();
    // Drop prior-room path playback so hub sync can re-snap the camera look-at.
    this.selfMoveOrder = null;
    this.lastSelfPlayback = null;
    this.selfTargetPos = null;
    this.pendingRoomWelcomeSnap = true;
    this.selfServerVx = 0;
    this.selfServerVz = 0;
    this.selfLastServerRecvMs = performance.now();
    this.remoteMoveOrders.clear();
    this.lastRemotePlayback.clear();
    this.playbackClock.reset();
  }

  /**
   * A room change is on its way (until its blocks start to grow in): a portal turns around the
   * player, and taps are ignored, as they belong to the old room.
   */
  setRoomChangePending(pending: boolean): void {
    this.roomChangePending = pending;
    if (!pending) return;
    this.portalFx.start(performance.now());
    this.requestRender();
    this.pendingPrimaryWalk = null;
    this.pathGoal = null;
    this.pathPreviewGoal = null;
    this.refreshPathLine();
  }

  /** True while the old room is still on screen, on its way out. */
  isRoomWarping(): boolean {
    return this.roomWarp.current() !== null;
  }

  /** True while the new room is built but not shown yet. */
  isRoomHeld(): boolean {
    return this.blockPhaseIn.isHolding();
  }

  isRoomChangePending(): boolean {
    return this.roomChangePending;
  }

  /** Called when a new room, held back until it was built, starts to grow in. */
  setRoomGrowsInHandler(fn: () => void): void {
    this.roomGrowsInHandler = fn;
  }

  /** Keep an object of the room we are leaving on screen until the ring takes it. */
  leaveToRoomWarp(obj: THREE.Object3D, dispose: () => void): void {
    this.roomWarpLeftovers.push({ obj, dispose });
  }

  /** Objects of the current room that are not blocks but should grow in with them. */
  setRoomGuests(fn: (() => Iterable<THREE.Object3D>) | null): void {
    this.roomGuests = fn;
  }

  /**
   * How much of the room has grown in, for flat things on the ground that cut themselves off at
   * the ring. Their root also needs `userData.followsRoomWarp`.
   */
  revealedArea(): RevealedArea {
    return this.blockPhaseIn.revealedArea(performance.now());
  }

  /** Hand the old room's meshes to the warp, before the welcome tears the room down. */
  private captureRoomWarp(warp: "room" | "sky" | undefined): void {
    // A second teleport while the last one is still settling: end that one first.
    this.blockPhaseIn.finish();
    this.roomWarp.finish();
    const leftovers = this.roomWarpLeftovers.splice(0);
    const sky = this.scene.background;
    if (sky instanceof THREE.Color) this.phaseInFromSky.copy(sky);
    if (warp !== "room" || !this.selfMesh || this.streamPresentationActive) {
      for (const l of leftovers) l.dispose();
      return;
    }
    // Merged far-zoom batches hide the meshes they were made from.
    this.overviewBlocks.clear();
    this.overviewFloor.clear();
    this.overviewSigns.clear();
    const p = this.selfMesh.position;
    this.roomWarp.capture({
      self: { x: p.x, y: p.y, z: p.z },
      lookOffset: {
        x: this.cameraLookAt.x - p.x,
        y: this.cameraLookAt.y - p.y,
        z: this.cameraLookAt.z - p.z,
      },
      reach: this.roomReach(p),
      edges: {
        left: this.camera.left,
        right: this.camera.right,
        top: this.camera.top,
        bottom: this.camera.bottom,
      },
    });
    for (const l of leftovers) this.roomWarp.adopt(l.obj, l.dispose);
    for (const g of this.blockMeshes.values()) {
      this.roomWarp.adopt(g, () => disposePlacedBlockGroupContents(g));
    }
    this.blockMeshes.clear();
    for (const list of [this.instancedBlockMeshes, this.walkableFloorVisualMeshes]) {
      for (const mesh of list) this.roomWarp.adopt(mesh, () => mesh.dispose());
      list.length = 0;
    }
    this.groundEdges.reset((mesh) => this.roomWarp.adopt(mesh, () => mesh.dispose()));
    const portals = [
      ...this.doorMarkerMeshes.values(),
      ...this.teleporterMarkerMeshes.values(),
    ];
    this.doorMarkerMeshes.clear();
    this.teleporterMarkerMeshes.clear();
    for (const marker of portals) {
      this.roomWarp.adopt(marker, () => {
        this.disposeDirectoryNameSprite(marker);
        marker.geometry.dispose();
        (marker.material as THREE.Material).dispose();
      });
    }
    for (const root of this.billboardRoots.values()) {
      this.roomWarp.adopt(root, () => disposeBillboardRoot(root));
    }
    this.billboardRoots.clear();
  }

  /**
   * How far the ring travels: past the corners of the view, or to the edge of the rooms if that
   * is nearer. Everything beyond appears at once, so nothing beyond may be on screen.
   */
  private roomWarpMaxDist(origin: { x: number; z: number }): number {
    const old = this.roomWarp.current();
    const now = this.roomFrustumEdges();
    let halfW = 0;
    let halfH = 0;
    // The view glides from the old framing to the new one: cover both.
    for (const e of old ? [old.edges, now] : [now]) {
      halfW = Math.max(halfW, Math.abs(e.left), Math.abs(e.right));
      halfH = Math.max(halfH, Math.abs(e.top), Math.abs(e.bottom));
    }
    const offCentre = old ? Math.hypot(old.lookOffset.x, old.lookOffset.z) : 0;
    const inView = isoGroundReach(halfW, halfH) + offCentre;
    const rooms = Math.max(this.roomReach(origin), old?.reach ?? 0);
    return Math.max(8, Math.min(inView, rooms));
  }

  /** Distance from `p` to the farthest corner of the current room, floor added around it included. */
  private roomReach(p: { x: number; z: number }): number {
    const b = this.walkBounds;
    return Math.hypot(
      Math.max(p.x - b.minX, b.maxX - p.x),
      Math.max(p.z - b.minZ, b.maxZ - p.z)
    );
  }

  /** Aim the camera at the player after a room change; a warp keeps the old framing. */
  private snapCameraToSelf(x: number, y: number, z: number): void {
    const warpTarget = this.roomWarp.place({ x, y, z });
    if (warpTarget) {
      this.cameraLookAt.copy(warpTarget);
      // The jump between rooms is not a walk: no look-ahead kick.
      this.selfPrevPos.set(x, y, z);
    } else {
      this.cameraLookAt.set(x, y, z);
    }
    this.applyCameraPose();
  }

  setRoomJoinSpawnFromWelcome(
    tile: { x: number; z: number; customized: boolean } | null
  ): void {
    this.roomJoinSpawnTile = tile;
    this.syncRoomEntrySpawnMarker(performance.now() * 0.001);
  }

  setRoomDeployablesAllowed(allowed: boolean): void {
    this.roomDeployablesAllowed = allowed;
  }

  showCosmeticDeployed(
    presetId: string,
    x: number,
    z: number,
    expiresAt: number
  ): void {
    spawnDeployableVfx(this.scene, presetId, x, z, expiresAt);
    this.requestRender();
  }

  private syncRoomEntrySpawnMarker(phaseSec: number): void {
    const ring = this.roomEntrySpawnRing;
    if (!this.floorExpandMode || !this.roomJoinSpawnTile) {
      ring.visible = false;
      return;
    }
    const t = this.roomJoinSpawnTile;
    ring.position.set(
      t.x,
      0.042 + 0.012 * Math.sin(phaseSec * 3.6),
      t.z
    );
    const pulse = 1 + 0.06 * Math.sin(phaseSec * 2.8);
    ring.scale.set(pulse, pulse, 1);
    this.roomEntrySpawnRingMat.color.setHex(
      t.customized ? 0x2dd4bf : 0x6ee7b7
    );
    this.roomEntrySpawnRingMat.opacity =
      0.72 + 0.2 * Math.sin(phaseSec * 2.2);
    ring.visible = true;
  }

  private syncTutorialMineHighlight(phaseSec: number): void {
    const ring = this.tutorialMineHighlightRing;
    const tile = this.tutorialMineHighlightTile;
    if (!tile) {
      ring.visible = false;
      return;
    }
    ring.position.set(
      tile.x,
      0.05 + 0.014 * Math.sin(phaseSec * 3.4),
      tile.z
    );
    const pulse = 1 + 0.08 * Math.sin(phaseSec * 2.6);
    ring.scale.set(pulse, pulse, 1);
    this.tutorialMineHighlightRingMat.opacity =
      0.62 + 0.28 * Math.sin(phaseSec * 2.1);
    ring.visible = true;
  }

  setRoomChangeHandler(
    fn: ((targetRoomId: string, spawnX: number, spawnZ: number) => void) | null
  ): void {
    this.roomChangeHandler = fn;
  }

  private static readZoomBound(key: string, fallback: number): number {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : fallback;
  }

  private static clampFloorTileQuad(n: number): number {
    if (!Number.isFinite(n)) return DEFAULT_FLOOR_TILE_QUAD;
    return Math.min(1.12, Math.max(1.0, n));
  }

  private static readFloorTileQuad(key: string, fallback: number): number {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    const n = Number(raw);
    return Number.isFinite(n) ? Game.clampFloorTileQuad(n) : fallback;
  }

  private static clampBlockVisualScale(n: number): number {
    if (!Number.isFinite(n)) return DEFAULT_BLOCK_VISUAL_SCALE;
    return Math.min(1.06, Math.max(0.86, n));
  }

  private static readBlockVisualScale(key: string, fallback: number): number {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    const v = Number(raw);
    return Number.isFinite(v) ? Game.clampBlockVisualScale(v) : fallback;
  }

  private static readIdenticonDeg(key: string, fallback: number): number {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    const n = Number(raw);
    return Number.isFinite(n) ? Game.clampIdenticonDeg(n) : fallback;
  }

  private static clampIdenticonDeg(n: number): number {
    return Math.max(-360, Math.min(360, n));
  }

  private static readIdenticonScale(key: string, fallback: number): number {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    const n = Number(raw);
    return Number.isFinite(n) ? Game.clampIdenticonScale(n) : fallback;
  }

  private static clampIdenticonScale(n: number): number {
    return Math.max(0.25, Math.min(3, n));
  }

  private static clampZoom(
    v: number,
    min: number,
    max: number,
    fallback: number
  ): number {
    const lo = Math.min(min, max);
    const hi = Math.max(min, max);
    if (!Number.isFinite(v)) return fallback;
    return Math.max(lo, Math.min(hi, v));
  }

  /**
   * Ortho half-height for max zoom-out in a room.
   * Hub (25 tiles) ≈ DEFAULT_ZOOM_MAX; large rooms scale up with diagonal span so the
   * isometric diamond fits even when the camera follows a spawn near one edge.
   */
  private static zoomMaxForRoomBounds(bounds: RoomBounds, roomId?: string): number {
    const id = roomId ? normalizeRoomId(roomId) : "";
    if (id === CHAMBER_ROOM_ID) {
      return CHAMBER_MAX_ZOOM_FRUSTUM;
    }
    if (id === HUB_ROOM_ID || id === PUBLIC_DIRECTORY_ROOM_ID) {
      return HUB_MAX_ZOOM_FRUSTUM;
    }
    if (isLandRoomId(id)) {
      return LAND_MAX_ZOOM_FRUSTUM;
    }
    if (usesPlayerRoomZoomCap(id)) {
      return PLAYER_ROOM_MAX_ZOOM_FRUSTUM;
    }
    const w = bounds.maxX - bounds.minX + 1;
    const h = bounds.maxZ - bounds.minZ + 1;
    const tiles = Math.max(w, h);
    const perTile = DEFAULT_ZOOM_MAX / 25;
    const halfDiag = Math.hypot(w, h) * 0.5;
    const hubHalfDiag = 12.5 * Math.SQRT2;
    const diagZoom = (halfDiag / hubHalfDiag) * DEFAULT_ZOOM_MAX;
    const axisZoom = tiles * perTile;
    return Math.max(DEFAULT_ZOOM_MAX, diagZoom, axisZoom * 1.85);
  }

  private zoomLimitContext(telescopeHoldActive = this.telescopeHoldActive): ZoomLimitContext {
    return {
      zoomMax: this.zoomMax,
      roomZoomMax: this.roomZoomMax,
      roomId: this.roomId,
      roomBounds: this.roomBounds,
      mapOverviewUnlocked: this.mapOverviewUnlocked,
      streamPresentationActive: this.streamPresentationActive,
      telescopeHoldActive,
      mobilePortrait: isMobilePortraitDocument(),
    };
  }

  /** Max zoom-out without Telescope (room caps beat persisted zoomMax). */
  private normalZoomMax(): number {
    return computeNormalZoomMax(this.zoomLimitContext(false));
  }

  /** Frustum to animate toward while Telescope is held (null = no extra zoom in this room). */
  private telescopeHoldTargetFrustum(): number | null {
    return computeTelescopeHoldTargetFrustum(this.zoomLimitContext(false));
  }

  private effectiveZoomMax(): number {
    return computeEffectiveZoomMax(this.zoomLimitContext());
  }

  /** When false, large-room zoom-out and tile subscriptions stay near the player. */
  setMapOverviewUnlocked(unlocked: boolean): void {
    if (unlocked === this.mapOverviewUnlocked) return;
    this.mapOverviewUnlocked = unlocked;
    if (!this.telescopeHoldActive) {
      this.frustumSize = Game.clampZoom(
        this.frustumSize,
        this.zoomMin,
        this.effectiveZoomMax(),
        VIEW_FRUSTUM_SIZE
      );
    }
    this.applyOrthographicFrustum();
    this.lastViewInterestSig = "";
    this.maybeReportViewInterest();
    this.requestRender();
  }

  /** Achievement-gated Telescope hold-to-zoom (see `setTelescopeUnlocked`). */
  setTelescopeUnlocked(unlocked: boolean): void {
    this.telescopeCapabilityUnlocked = unlocked;
  }

  /** Hold-to-zoom-out (Telescope): temporarily widen map overview while held. */
  beginTelescopeHold(): void {
    if (!this.telescopeCapabilityUnlocked) return;
    this.telescopeHoldFromHud = true;
    this.syncTelescopeHoldView();
  }

  endTelescopeHold(): void {
    this.telescopeHoldFromHud = false;
    this.syncTelescopeHoldView();
  }

  /**
   * Tag Round Pay Zoom: force Telescope-range frustum for Nimiq Pay Participants
   * during Tag Countdown and Tag Round. Does not require the Telescope achievement.
   */
  setPayTagTelescopeZoom(active: boolean): void {
    this.telescopeHoldFromPayTag = active;
    this.syncTelescopeHoldView();
  }

  /** Same wide view while a room feature needs it (choosing land). No achievement needed. */
  setRoomOverviewZoom(active: boolean): void {
    this.telescopeHoldFromRoom = active;
    this.syncTelescopeHoldView();
  }

  private syncTelescopeHoldView(): void {
    const want =
      this.telescopeHoldFromHud || this.telescopeHoldFromPayTag || this.telescopeHoldFromRoom;
    if (want) this.applyTelescopeHoldStart();
    else this.applyTelescopeHoldEnd();
  }

  private applyTelescopeHoldStart(): void {
    if (
      this.zoomLocked ||
      this.streamPresentationActive ||
      this.telescopeHoldActive
    ) {
      return;
    }
    const target = this.telescopeHoldTargetFrustum();
    // Pressed again while still easing back: judge by the zoom it was easing back to.
    const from = this.telescopeHoldRestoreFrustum ?? this.frustumSize;
    if (target == null || !telescopeHoldWouldWiden(this.zoomLimitContext(false), from)) {
      return;
    }
    this.telescopeHoldActive = true;
    this.telescopeReturnAnimPending = false;
    this.telescopeHoldRestoreFrustum = from;
    this.animateZoomFrustumTo(target, TELESCOPE_HOLD_ZOOM_MS);
    this.refreshStreamViewInterest();
  }

  private applyTelescopeHoldEnd(): void {
    if (!this.telescopeHoldActive) return;
    this.telescopeHoldActive = false;
    const restore = this.telescopeHoldRestoreFrustum;
    if (restore == null || this.zoomLocked || this.streamPresentationActive) {
      this.telescopeHoldRestoreFrustum = null;
      this.telescopeReturnAnimPending = false;
      this.zoomFrustumAnim = null;
      return;
    }
    this.telescopeReturnAnimPending = true;
    this.animateZoomFrustumTo(restore, TELESCOPE_HOLD_ZOOM_MS);
  }

  private finishTelescopeReturnZoomAnim(): void {
    if (!this.telescopeReturnAnimPending || this.telescopeHoldActive) return;
    this.telescopeReturnAnimPending = false;
    this.telescopeHoldRestoreFrustum = null;
    if (!this.zoomLocked && !this.streamPresentationActive) {
      localStorage.setItem(LS_ZOOM_FRUSTUM, String(this.frustumSize));
    }
  }

  private syncRoomZoomMaxFromBounds(bounds: RoomBounds): void {
    this.roomZoomMax = Game.zoomMaxForRoomBounds(bounds, this.roomId);
    if (!this.telescopeHoldActive) {
      this.frustumSize = Game.clampZoom(
        this.frustumSize,
        this.zoomMin,
        this.effectiveZoomMax(),
        VIEW_FRUSTUM_SIZE
      );
    }
    if (this.streamPresentationActive) {
      this.resize();
    } else {
      this.applyOrthographicFrustum();
    }
  }

  private static readFogNumber(key: string, fallback: number): number {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    const n = Number(raw);
    return Number.isFinite(n) && n >= 0 ? n : fallback;
  }

  /** Clamp fog radii to sane ranges; keeps inner ≤ outer with a minimum band. */
  static normalizeFogRadii(
    inner: number,
    outer: number
  ): { inner: number; outer: number } {
    const MAX_R = 400;
    const MIN_BAND = 0.5;
    let lo = Number(inner);
    let hi = Number(outer);
    if (!Number.isFinite(lo)) lo = FOG_INNER_RADIUS;
    if (!Number.isFinite(hi)) hi = FOG_OUTER_RADIUS;
    lo = Math.max(0, Math.min(lo, MAX_R));
    hi = Math.max(0, Math.min(hi, MAX_R));
    if (hi <= lo) hi = lo + MIN_BAND;
    if (hi > MAX_R) {
      hi = MAX_R;
      lo = Math.min(lo, hi - MIN_BAND);
    }
    return { inner: lo, outer: hi };
  }

  getFogOfWarEnabled(): boolean {
    return this.fogOfWar.getEnabled();
  }

  setFogOfWarEnabled(enabled: boolean): void {
    this.fogOfWar.setEnabled(enabled);
    localStorage.setItem(LS_FOG_ENABLED, enabled ? "1" : "0");
    this.requestRender();
  }

  getFogOfWarRadii(): { inner: number; outer: number } {
    return this.fogOfWar.getRadii();
  }

  setFogOfWarRadii(inner: number, outer: number): void {
    const r = Game.normalizeFogRadii(inner, outer);
    this.fogOfWar.setRadii(r.inner, r.outer);
    localStorage.setItem(LS_FOG_INNER, String(r.inner));
    localStorage.setItem(LS_FOG_OUTER, String(r.outer));
    this.requestRender();
  }

  getZoomFrustumSize(): number {
    return this.frustumSize;
  }

  getZoomBounds(): { min: number; max: number } {
    return { min: this.zoomMin, max: this.effectiveZoomMax() };
  }

  setZoomLocked(locked: boolean, forcedFrustum?: number): void {
    this.zoomLocked = locked;
    if (!locked) {
      this.zoomLockedFrustum = null;
      return;
    }
    const target = Number.isFinite(forcedFrustum)
      ? Number(forcedFrustum)
      : this.zoomMin;
    this.zoomLockedFrustum = Game.clampZoom(
      target,
      this.zoomMin,
      this.effectiveZoomMax(),
      VIEW_FRUSTUM_SIZE
    );
    this.setZoomFrustumSize(this.zoomLockedFrustum, false);
  }

  setStreamPresentationActive(active: boolean): void {
    if (active === this.streamPresentationActive) return;
    this.streamPresentationActive = active;
    if (active) {
      this.fogEnabledBeforeStream = this.fogOfWar.getEnabled();
      this.fogOfWar.setEnabled(false);
      this.cameraLookAhead.set(0, 0, 0);
      this.streamCameraPoseBlend = 0;
      this.streamCameraPoseAnim = null;
      this.streamInterestHalfW = 0;
      this.streamInterestHalfH = 0;
      this.streamInterestCenterOverride = null;
      this.setStreamCameraMode("detached");
    } else {
      if (this.fogEnabledBeforeStream !== null) {
        this.fogOfWar.setEnabled(this.fogEnabledBeforeStream);
        this.fogEnabledBeforeStream = null;
      }
      this.setStreamCameraMode("followSelf");
      this.streamPanEnabled = false;
      this.streamCameraPoseBlend = 0;
      this.streamCameraPoseAnim = null;
      this.streamInterestHalfW = 0;
      this.streamInterestHalfH = 0;
      this.streamInterestCenterOverride = null;
      this.zoomFrustumAnim = null;
      this.lookAtAnim = null;
    }
    this.applyCameraPose();
    this.resize();
    this.tileHighlight.visible = false;
    this.blockTopHighlight.visible = false;
    this.clearFloorHoverVisuals();
    this.applyIdenticonTransformToAllAvatars();
    this.refreshAllNameLabelScales();
    this.requestRender();
  }

  setStreamBubblesHidden(hidden: boolean): void {
    this.streamBubblesHidden = hidden;
    if (hidden) {
      for (const addr of [...this.chatBubbleByAddress.keys()]) {
        this.removeChatBubbleEntry(addr);
      }
      for (const addr of [...this.typingIndicatorByAddress.keys()]) {
        this.removeTypingIndicator(addr);
      }
      this.clearAchievementCelebrations();
    }
    this.requestRender();
  }

  isStreamPresentationActive(): boolean {
    return this.streamPresentationActive;
  }

  /** 1 at isometric spotlight zoom; {@link STREAM_TOPDOWN_AVATAR_TILE_SPAN} at top-down overview. */
  private streamAvatarDisplaySizeMul(): number {
    if (!this.streamPresentationActive) return 1;
    const topDown = 1 - this.streamCameraPoseBlend;
    return 1 + (STREAM_TOPDOWN_AVATAR_TILE_SPAN - 1) * topDown;
  }

  private avatarIdenticonWorldDiameter(): number {
    return (
      AVATAR_SPHERE_RADIUS * 2 * this.identiconScale * this.streamAvatarDisplaySizeMul()
    );
  }

  /** World XZ center of the current room base bounds (for stream overview framing). */
  getRoomLookAtCenter(): { x: number; y: number; z: number } {
    const b = this.roomBounds;
    return {
      x: (b.minX + b.maxX) / 2,
      y: 0,
      z: (b.minZ + b.maxZ) / 2,
    };
  }

  /** Stream overview zoom - slightly inset on large rooms so pan can sweep edge-to-edge. */
  getStreamOverviewFrustumSize(): number {
    const max = this.effectiveZoomMax();
    if (!this.streamPresentationActive) return max;
    if (!roomUsesSpatialInterest(this.roomBounds)) return max;
    return max * 0.52;
  }

  getStreamPanTune(): StreamPanTune {
    return { ...this.streamPanTune };
  }

  setViewInterestReporter(
    reporter: ((rect: ViewInterestRect) => void) | null
  ): void {
    this.viewInterestReporter = reporter;
    this.lastViewInterestSig = "";
  }

  getViewInterestRect(): ViewInterestRect | null {
    if (!roomUsesSpatialInterest(this.roomBounds)) return null;
    return this.getViewRect();
  }

  /**
   * Size of the canvas host as of the last {@link resize}, which the
   * ResizeObserver calls. For per-frame code: measuring an element there makes the browser lay
   * the page out in the middle of the frame.
   */
  getCanvasHostSize(): { w: number; h: number } {
    if (this.hostSize.w > 0 && this.hostSize.h > 0) return this.hostSize;
    return { w: this.canvasHost.clientWidth, h: this.canvasHost.clientHeight };
  }

  /** Size the canvas is shown at: it fills its host, except in the stream view. */
  private canvasSize(): { w: number; h: number } {
    if (!this.streamPresentationActive) return this.getCanvasHostSize();
    const rect = this.renderer.domElement.getBoundingClientRect();
    return { w: rect.width, h: rect.height };
  }

  /**
   * Rect used for **mesh residency** in every room (including Commons). Not gated on
   * spatial room size.
   */
  getClientResidencyRect(): ViewInterestRect {
    const rect = this.getViewRect();
    if (
      this.streamPresentationActive ||
      this.catalogPreviewWindow ||
      !roomUsesSpatialInterest(this.roomBounds)
    ) {
      return rect;
    }
    // Wide screens see more ground than the rect the server is asked for. That rect comes
    // with a spare ring of chunks, so the paint for these tiles is already here.
    const w = this.canvasHost.clientWidth;
    const h = this.canvasHost.clientHeight;
    const viewHalfH = this.viewInterestFrustum() / 2;
    const ground = this.groundHalfExtent(viewHalfH * (w > 0 && h > 0 ? w / h : 1), viewHalfH);
    return {
      ...rect,
      halfW: Math.max(rect.halfW, ground),
      halfH: Math.max(rect.halfH, ground),
    };
  }

  /** Ground the camera covers, or will cover with the given half-extents if those are larger. */
  private groundHalfExtent(minHalfW = 0, minHalfH = 0): number {
    const cam = this.camera;
    return (
      isoGroundHalfExtent(
        Math.max(-cam.left, cam.right, minHalfW),
        Math.max(-cam.bottom, cam.top, minHalfH)
      ) + Game.RESIDENCY_CHECK_MOVE_TILES
    );
  }

  private spatialTelescopeHold(): boolean {
    return this.telescopeHoldActive && roomUsesSpatialInterest(this.roomBounds);
  }

  /** Telescope: load the tiles it will show at once, not as the view gets there. */
  private viewInterestFrustum(): number {
    return this.spatialTelescopeHold()
      ? Math.max(this.frustumSize, this.zoomFrustumAnim?.to ?? 0)
      : this.frustumSize;
  }

  /** Frustum + padding rect. Spatial rooms subscribe to it on the server. */
  private getViewRect(): ViewInterestRect {
    if (this.catalogPreviewWindow) {
      // The payload is already trimmed to what the preview can show: mesh all of it.
      const win = this.catalogPreviewWindow;
      const reach = Math.max(win.maxX - win.minX, win.maxZ - win.minZ) + 1;
      return {
        centerX: (win.minX + win.maxX) * 0.5,
        centerZ: (win.minZ + win.maxZ) * 0.5,
        halfW: reach * 1.5,
        halfH: reach * 1.5,
      };
    }
    const cx = this.streamInterestCenterOverride?.x ?? this.cameraLookAt.x;
    const cz = this.streamInterestCenterOverride?.z ?? this.cameraLookAt.z;
    const pad = VIEW_INTEREST_PADDING_TILES;
    let halfW: number;
    let halfH: number;
    if (this.streamPresentationActive) {
      const { w, h } = this.getCanvasHostSize();
      const fit = this.getStreamFrustumHalfExtentsFinal(w, h);
      halfW = fit.halfW + pad;
      halfH = fit.halfH + pad;
      this.streamInterestHalfW = Math.max(this.streamInterestHalfW, halfW);
      this.streamInterestHalfH = Math.max(this.streamInterestHalfH, halfH);
      halfW = this.streamInterestHalfW;
      halfH = this.streamInterestHalfH;
    } else {
      const { w, h } = this.getCanvasHostSize();
      const aspect = w > 0 && h > 0 ? w / h : 1;
      halfH = this.viewInterestFrustum() / 2 + pad;
      halfW = halfH * aspect + pad;
      // land: its views are wider than other rooms allow, so load everything they show.
      if (!this.mapOverviewUnlocked && !isLandRoomId(this.roomId)) {
        const cap = this.spatialTelescopeHold()
          ? TELESCOPE_MAX_INTEREST_HALF_TILES
          : NON_ADMIN_MAX_INTEREST_HALF_TILES;
        halfH = Math.min(halfH, cap);
        halfW = Math.min(halfW, cap);
      } else if (!roomUsesSpatialInterest(this.roomBounds)) {
        // The tilted view reaches further over the ground than its on-screen height.
        // (Spatial rooms keep the rect they subscribe to on the server.)
        const ground = this.groundHalfExtent();
        halfW = Math.max(halfW, ground);
        halfH = Math.max(halfH, ground);
      }
    }
    return { centerX: cx, centerZ: cz, halfW, halfH };
  }

  /** Before zoom-out, widen interest to cover the full room so cached tiles stay subscribed. */
  expandStreamViewInterestForOverview(): void {
    if (!this.streamPresentationActive || !roomUsesSpatialInterest(this.roomBounds)) {
      return;
    }
    const b = this.roomBounds;
    const pad = VIEW_INTEREST_PADDING_TILES;
    const roomHalfW = (b.maxX - b.minX + 1) * 0.5 + pad;
    const roomHalfH = (b.maxZ - b.minZ + 1) * 0.5 + pad;
    this.streamInterestCenterOverride = {
      x: (b.minX + b.maxX + 1) * 0.5,
      z: (b.minZ + b.maxZ + 1) * 0.5,
    };
    this.streamInterestHalfW = Math.max(this.streamInterestHalfW, roomHalfW);
    this.streamInterestHalfH = Math.max(this.streamInterestHalfH, roomHalfH);
    this.lastViewInterestSig = "";
    this.maybeReportViewInterest();
  }

  refreshStreamViewInterest(): void {
    this.lastViewInterestSig = "";
    this.maybeReportViewInterest();
  }

  private spatialStreamRetainLoaded(): boolean {
    return (
      this.streamPresentationActive &&
      roomUsesSpatialInterest(this.roomBounds)
    );
  }

  private maybeReportViewInterest(): void {
    const reporter = this.viewInterestReporter;
    if (!reporter) return;
    const rect = this.getViewInterestRect();
    if (!rect) return;
    const sig = `${rect.centerX.toFixed(1)},${rect.centerZ.toFixed(1)},${rect.halfW.toFixed(1)},${rect.halfH.toFixed(1)}`;
    const now = performance.now();
    if (sig === this.lastViewInterestSig && now - this.lastViewInterestSentAt < 400) {
      return;
    }
    this.lastViewInterestSig = sig;
    this.lastViewInterestSentAt = now;
    reporter(rect);
  }

  setStreamPanTune(partial: Partial<StreamPanTune>): void {
    const prev = this.streamPanTune;
    const next: StreamPanTune = {
      speed:
        partial.speed !== undefined && Number.isFinite(partial.speed)
          ? Math.max(0.5, Math.min(40, partial.speed))
          : prev.speed,
      marginNorth:
        partial.marginNorth !== undefined && Number.isFinite(partial.marginNorth)
          ? Math.max(0, Math.min(200, partial.marginNorth))
          : prev.marginNorth,
      marginSouth:
        partial.marginSouth !== undefined && Number.isFinite(partial.marginSouth)
          ? Math.max(0, Math.min(200, partial.marginSouth))
          : prev.marginSouth,
      marginWest:
        partial.marginWest !== undefined && Number.isFinite(partial.marginWest)
          ? Math.max(0, Math.min(200, partial.marginWest))
          : prev.marginWest,
      marginEast:
        partial.marginEast !== undefined && Number.isFinite(partial.marginEast)
          ? Math.max(0, Math.min(200, partial.marginEast))
          : prev.marginEast,
    };
    this.streamPanTune = next;
    if (partial.speed !== undefined) {
      const mag = Math.hypot(this.streamPanVelX, this.streamPanVelZ);
      if (mag > 1e-6) {
        const scale = next.speed / mag;
        this.streamPanVelX *= scale;
        this.streamPanVelZ *= scale;
      }
    }
    this.requestRender();
  }

  getStreamPanDebugInfo(): StreamPanDebugInfo | null {
    if (!this.streamPresentationActive) return null;
    const w = this.canvasHost.clientWidth;
    const h = this.canvasHost.clientHeight;
    const { halfW, halfH } = this.getStreamFrustumHalfExtentsFinal(w, h);
    if (halfW <= 0 || halfH <= 0) return null;
    const lookX = this.cameraLookAt.x;
    const lookZ = this.cameraLookAt.z;
    const corners = this.streamViewCorners(lookX, lookZ, halfW, halfH);
    const limits = this.streamPanLookAtLimits();
    const room = this.streamRoomOuterBounds();
    return {
      lookX,
      lookZ,
      halfW,
      halfH,
      west: corners.west,
      east: corners.east,
      north: corners.north,
      south: corners.south,
      roomMinZ: room.minZ,
      roomMaxZ: room.maxZ,
      limitMinX: limits?.minX ?? lookX,
      limitMaxX: limits?.maxX ?? lookX,
      limitMinZ: limits?.minZ ?? lookZ,
      limitMaxZ: limits?.maxZ ?? lookZ,
      tune: this.getStreamPanTune(),
    };
  }

  setStreamPanEnabled(
    enabled: boolean,
    opts?: { resetLookAt?: boolean }
  ): void {
    this.streamPanEnabled = enabled;
    if (enabled) {
      const resetLookAt = opts?.resetLookAt !== false;
      if (resetLookAt) {
        const c = this.getRoomLookAtCenter();
        this.cameraLookAt.x = c.x;
        this.cameraLookAt.z = c.z;
      }
      const speed = this.streamPanTune.speed;
      const velMag = Math.hypot(this.streamPanVelX, this.streamPanVelZ);
      if (resetLookAt || velMag < 0.01) {
        const angle = Math.PI * 0.27;
        this.streamPanVelX = Math.cos(angle) * speed;
        this.streamPanVelZ = Math.sin(angle) * speed;
      }
      this.applyCameraPose();
      this.applyOrthographicFrustum();
    } else {
      this.streamPanVelX = 0;
      this.streamPanVelZ = 0;
    }
    this.requestRender();
  }

  setContinuousRender(enabled: boolean): void {
    this.continuousRenderForced = enabled;
    if (enabled) this.requestRender();
  }

  setStreamCameraMode(
    mode: "followSelf" | "detached" | "followAddress",
    followAddress?: string | null
  ): void {
    this.streamCameraMode = mode;
    this.streamFollowAddress =
      mode === "followAddress" ? (followAddress?.trim() || null) : null;
  }

  setCameraLookAtTarget(
    x: number,
    y: number,
    z: number,
    opts?: { instant?: boolean; durationMs?: number }
  ): void {
    const durationMs = opts?.durationMs ?? 0;
    if (opts?.instant || durationMs <= 0) {
      this.lookAtAnim = null;
      this.cameraLookAt.set(x, y, z);
      this.applyCameraPose();
      this.requestRender();
      return;
    }
    this.lookAtAnim = {
      fromX: this.cameraLookAt.x,
      fromY: this.cameraLookAt.y,
      fromZ: this.cameraLookAt.z,
      toX: x,
      toY: y,
      toZ: z,
      startedAtMs: performance.now(),
      durationMs,
    };
    this.requestRender();
  }

  /** Blend stream camera between top-down (0) and isometric (1). */
  animateStreamCameraPoseTo(target: number, durationMs: number): void {
    const to = Math.max(0, Math.min(1, target));
    if (durationMs <= 0) {
      this.streamCameraPoseAnim = null;
      this.streamCameraPoseBlend = to;
      this.applyCameraPose();
      this.applyOrthographicFrustum();
      this.applyIdenticonTransformToAllAvatars();
      this.refreshChatBubbleVerticalPositions();
      this.refreshMosquitoTagOverheadLayouts();
      this.refreshAllTypingIndicatorLayouts();
      this.requestRender();
      return;
    }
    this.streamCameraPoseAnim = {
      from: this.streamCameraPoseBlend,
      to,
      startedAtMs: performance.now(),
      durationMs,
    };
    this.requestRender();
  }

  animateZoomFrustumTo(target: number, durationMs: number): void {
    this.wheelZoomTarget = null;
    const max = this.telescopeHoldActive
      ? Math.max(this.effectiveZoomMax(), target)
      : this.effectiveZoomMax();
    const to = Game.clampZoom(target, this.zoomMin, max, VIEW_FRUSTUM_SIZE);
    if (durationMs <= 0) {
      this.zoomFrustumAnim = null;
      this.frustumSize = to;
      this.applyOrthographicFrustum();
      this.refreshAllNameLabelScales();
      this.refreshChatBubbleVerticalPositions();
      this.refreshMosquitoTagOverheadLayouts();
      this.refreshAllTypingIndicatorLayouts();
      this.finishTelescopeReturnZoomAnim();
      this.requestRender();
      return;
    }
    this.zoomFrustumAnim = {
      from: this.frustumSize,
      to,
      startedAtMs: performance.now(),
      durationMs,
    };
    this.requestRender(durationMs);
  }

  listFollowablePlayers(): Array<{
    address: string;
    displayName: string;
    x: number;
    y: number;
    z: number;
  }> {
    const out: Array<{
      address: string;
      displayName: string;
      x: number;
      y: number;
      z: number;
    }> = [];
    for (const [addr, g] of this.others) {
      const t = this.targetPos.get(addr);
      const x = t?.x ?? g.position.x;
      const y = t?.y ?? g.position.y;
      const z = t?.z ?? g.position.z;
      const displayName = String(g.userData.displayName ?? "").trim();
      out.push({ address: addr, displayName, x, y, z });
    }
    return out;
  }

  /** Uniform XY scale on shared 1×1 floor quads (reduces seam flicker when > 1). Persists in localStorage. */
  getFloorTileQuadSize(): number {
    return this.floorTileQuadSize;
  }

  setFloorTileQuadSize(size: number): void {
    this.floorTileQuadSize = Game.clampFloorTileQuad(size);
    try {
      localStorage.setItem(LS_FLOOR_TILE_QUAD, String(this.floorTileQuadSize));
    } catch {
      /* ignore quota */
    }
    this.applyFloorTileQuadScale();
  }

  /** Uniform mesh scale for cubes/ramps/hex blocks; layer stacking unchanged. Persists locally. */
  getBlockVisualScale(): number {
    return this.blockVisualScale;
  }

  setBlockVisualScale(scale: number): void {
    this.blockVisualScale = Game.clampBlockVisualScale(scale);
    try {
      localStorage.setItem(LS_BLOCK_VISUAL_SCALE, String(this.blockVisualScale));
    } catch {
      /* ignore quota */
    }
    this.refreshBlockTopHighlightFootprint();
    this.syncBlockMeshes();
  }

  private refreshBlockTopHighlightFootprint(): void {
    const w = BLOCK_SIZE * this.blockVisualScale;
    const prev = this.blockTopHighlight.geometry;
    this.blockTopHighlight.geometry = new THREE.PlaneGeometry(w, w);
    prev.dispose();
  }

  private applyFloorTileQuadScale(): void {
    this.rebuildWalkableFloorVisualMeshes();
  }

  /**
   * Sets allowed zoom range (orthographic frustum vertical half-extent).
   * Persists to localStorage; clamps current frustum into the new range.
   */
  setZoomBounds(min: number, max: number): void {
    let lo = Number(min);
    let hi = Number(max);
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) return;
    if (lo >= hi) {
      lo = DEFAULT_ZOOM_MIN;
      hi = DEFAULT_ZOOM_MAX;
    }
    this.zoomMin = lo;
    this.zoomMax = hi;
    localStorage.setItem(LS_ZOOM_MIN, String(this.zoomMin));
    localStorage.setItem(LS_ZOOM_MAX, String(this.zoomMax));
    this.frustumSize = Game.clampZoom(
      this.frustumSize,
      this.zoomMin,
      this.effectiveZoomMax(),
      VIEW_FRUSTUM_SIZE
    );
    if (this.zoomLocked && this.zoomLockedFrustum !== null) {
      this.frustumSize = Game.clampZoom(
        this.zoomLockedFrustum,
        this.zoomMin,
        this.effectiveZoomMax(),
        VIEW_FRUSTUM_SIZE
      );
    }
    localStorage.setItem(LS_ZOOM_FRUSTUM, String(this.frustumSize));
    this.applyOrthographicFrustum();
    this.refreshAllNameLabelScales();
    this.refreshChatBubbleVerticalPositions();
    this.refreshAllTypingIndicatorLayouts();
    this.requestRender();
  }

  setZoomFrustumSize(size: number, persist = true): void {
    this.wheelZoomTarget = null;
    if (this.zoomLocked && persist) return;
    const target =
      this.zoomLocked && this.zoomLockedFrustum !== null
        ? this.zoomLockedFrustum
        : size;
    this.frustumSize = Game.clampZoom(
      target,
      this.zoomMin,
      this.effectiveZoomMax(),
      VIEW_FRUSTUM_SIZE
    );
    if (persist) {
      localStorage.setItem(LS_ZOOM_FRUSTUM, String(this.frustumSize));
    }
    this.applyOrthographicFrustum();
    this.refreshAllNameLabelScales();
    this.refreshChatBubbleVerticalPositions();
    this.refreshAllTypingIndicatorLayouts();
    this.requestRender();
  }

  /** Euler angles (degrees) for the identicon sphere mesh (XYZ order). */
  getIdenticonRotationDegrees(): { x: number; y: number; z: number } {
    return { ...this.identiconRotDeg };
  }

  /**
   * Rotates the textured sphere for every avatar; persisted for tuning orientation.
   */
  setIdenticonRotationDegrees(x: number, y: number, z: number): void {
    this.identiconRotDeg = {
      x: Game.clampIdenticonDeg(x),
      y: Game.clampIdenticonDeg(y),
      z: Game.clampIdenticonDeg(z),
    };
    localStorage.setItem(LS_IDENTICON_RX, String(this.identiconRotDeg.x));
    localStorage.setItem(LS_IDENTICON_RY, String(this.identiconRotDeg.y));
    localStorage.setItem(LS_IDENTICON_RZ, String(this.identiconRotDeg.z));
    this.applyIdenticonTransformToAllAvatars();
  }

  getIdenticonScale(): number {
    return this.identiconScale;
  }

  /** Uniform scale of the textured sphere (0.25–3). Persists to localStorage. */
  setIdenticonScale(scale: number): void {
    this.identiconScale = Game.clampIdenticonScale(scale);
    localStorage.setItem(LS_IDENTICON_SCALE, String(this.identiconScale));
    this.applyIdenticonTransformToAllAvatars();
    this.refreshChatBubbleVerticalPositions();
    this.refreshAllTypingIndicatorLayouts();
  }

  private getIdenticonEuler(): THREE.Euler {
    const d = THREE.MathUtils.degToRad;
    this.identiconEulerScratch.set(
      d(this.identiconRotDeg.x),
      d(this.identiconRotDeg.y),
      d(this.identiconRotDeg.z),
      "XYZ"
    );
    return this.identiconEulerScratch;
  }

  private applyIdenticonTransformToAllAvatars(): void {
    const e = this.getIdenticonEuler();
    const d = this.avatarIdenticonWorldDiameter();
    const apply = (g: THREE.Group | null): void => {
      if (!g) return;
      const identicon = g.userData.identiconMesh as THREE.Sprite | undefined;
      if (identicon) {
        identicon.rotation.copy(e);
        identicon.scale.set(d, d, 1);
        identicon.position.y = d / 2;
      }
      this.updateAvatarNameLabelHeight(g);
    };
    apply(this.selfMesh);
    for (const [, g] of this.others) apply(g);
  }

  /**
   * World height the camera shows. Not `frustumSize`: small rooms widen the view to fit
   * (`tryExpandFrustumForRoomGround`), and a room change glides between two framings.
   */
  private viewWorldHeight(): number {
    const h = (this.camera.top - this.camera.bottom) / this.camera.zoom;
    return h > 0 ? h : this.frustumSize;
  }

  /** Name tags and other overhead items keep their size in px: redo them when the view changes. */
  private syncPixelSizedItems(): void {
    const h = this.viewWorldHeight();
    if (Math.abs(h - this.pixelSizedForHeight) < h * 0.0005) return;
    this.pixelSizedForHeight = h;
    this.refreshAllNameLabelScales();
    this.refreshChatBubbleVerticalPositions();
    this.refreshMosquitoTagOverheadLayouts();
    this.refreshAllTypingIndicatorLayouts();
    this.refreshSignpostHintSpriteScales();
  }

  /** Vertical world distance matching `px` at current canvas height & camera view. */
  private pixelToWorldY(px: number): number {
    const { h } = this.getCanvasHostSize();
    if (h < 1) return px * 0.001;
    return (px / h) * this.viewWorldHeight();
  }

  /** Horizontal world distance matching `px` at current canvas width & camera view. */
  private pixelToWorldX(px: number): number {
    const { w, h } = this.getCanvasHostSize();
    if (w < 1) return px * 0.001;
    return (px / w) * this.viewWorldHeight() * (w / h);
  }

  /** Rasterize Nimiq `duotone-document` once for all signpost hint sprites. */
  private ensureSignpostHintDocTexture(): void {
    if (this.signpostHintDocTextureLoadStarted) return;
    this.signpostHintDocTextureLoadStarted = true;
    const ic = nimiqIconsData.icons["duotone-document"];
    if (!ic?.body) {
      console.warn("[Game] nimiq-icons: missing duotone-document");
      return;
    }
    const vw = ic.width ?? 24;
    const vh = ic.height ?? 24;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${String(vw)} ${String(
      vh
    )}" fill="none">${ic.body}</svg>`;
    const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const out = 72;
      const canvas = document.createElement("canvas");
      canvas.width = out;
      canvas.height = out;
      const ctx = canvas.getContext("2d")!;
      ctx.clearRect(0, 0, out, out);
      ctx.drawImage(img, 0, 0, out, out);
      URL.revokeObjectURL(url);
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = false;
      tex.needsUpdate = true;
      this.signpostHintDocTexture = tex;
      this.bindSignpostHintDocTextureToSprites();
      this.refreshSignpostHintSpriteScales();
      this.requestRender();
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      console.warn("[Game] Failed to rasterize duotone-document icon");
    };
    img.src = url;
  }

  private bindSignpostHintDocTextureToSprites(): void {
    const tex = this.signpostHintDocTexture;
    if (!tex) return;
    for (const g of this.blockMeshes.values()) {
      const sp = g.userData.signpostHintSprite as THREE.Sprite | undefined;
      if (!sp?.userData.needsSignpostDocMap) continue;
      const m = sp.material as THREE.SpriteMaterial;
      if (m.map === this.signpostHintPlaceholderTexture) {
        m.map = tex;
      }
      m.opacity = 1;
      m.needsUpdate = true;
      sp.userData.needsSignpostDocMap = false;
    }
  }

  private refreshSignpostHintSpriteScales(): void {
    const worldH = this.pixelToWorldY(Game.SIGNPOST_HINT_SCREEN_PX);
    const worldW = worldH;
    for (const g of this.blockMeshes.values()) {
      const sp = g.userData.signpostHintSprite as THREE.Sprite | undefined;
      if (!sp) continue;
      const meta = g.userData.blockMeta as BlockStyleProps | undefined;
      if (!meta?.signboardId) continue;
      sp.scale.set(worldW, worldH, 1);
      g.userData.signpostHintBaseY = this.computeSignpostHintBaseYLocal(meta, worldH);
    }
  }

  /** Local Y of the sprite center: world-unit offsets so every signpost uses the same on-screen icon size. */
  private computeSignpostHintBaseYLocal(
    meta: BlockStyleProps,
    worldIconH: number
  ): number {
    const clearance = this.pixelToWorldY(28);
    const extraLift = this.pixelToWorldY(16);
    /* The signpost model stands taller than the half block it replaces. */
    const vis = this.blockVisualScale;
    const modelLift = Math.max(
      0,
      BLOCK_SIZE * vis * 0.78 - this.obstacleHeight(meta) * vis
    );
    return clearance + extraLift + modelLift + worldIconH * 0.52;
  }

  private floorTileKeyFromBlockMeshKey(blockMeshKey: string): string | null {
    const parts = blockMeshKey.split(",").map(Number);
    if (
      parts.length < 3 ||
      !Number.isFinite(parts[0]) ||
      !Number.isFinite(parts[1]) ||
      !Number.isFinite(parts[2])
    ) {
      return null;
    }
    if (Math.floor(parts[2]!) !== 0) return null;
    return tileKey(parts[0]!, parts[1]!);
  }

  /** Another obstacle stacked on this floor tile hides the floating signpost hint. */
  private isSignpostHintOccludedByStack(meshKey: string): boolean {
    const parts = meshKey.split(",").map(Number);
    if (
      parts.length < 3 ||
      !Number.isFinite(parts[0]) ||
      !Number.isFinite(parts[1]) ||
      !Number.isFinite(parts[2])
    ) {
      return false;
    }
    const xi = Math.floor(parts[0]!);
    const zi = Math.floor(parts[1]!);
    const yL = Math.floor(parts[2]!);
    if (yL !== 0) return false;
    return (
      this.hasRenderedBlockAtKey(blockKey(xi, zi, 1)) ||
      this.hasRenderedBlockAtKey(blockKey(xi, zi, 2))
    );
  }

  private static blockMeshRootFromPickObject(
    obj: THREE.Object3D
  ): THREE.Group | null {
    let o: THREE.Object3D | null = obj;
    while (o) {
      const tk = o.userData?.tileKey as string | undefined;
      if (tk) return o as THREE.Group;
      o = o.parent;
    }
    return null;
  }

  /**
   * True when some other placed block lies between the camera and `hintWorld`
   * (same logic as `pickBlockKey` root walk, but skips hits on `ownGroup`).
   */
  /** Bucket non-instanced block groups by floor tile for occlusion narrowphase. */
  private invalidateSignpostHintOcclIndex(): void {
    this.signpostHintOcclIndexDirty = true;
    this.signpostOcclForce = true;
    this.signpostHintGroupsDirty = true;
  }

  private rebuildSignpostHintOcclTileIndex(): void {
    if (!this.signpostHintOcclIndexDirty) return;
    const byTile = this.signpostHintOcclByTile;
    byTile.clear();
    for (const rg of this.blockMeshes.values()) {
      const meshKey = rg.userData.tileKey as string | undefined;
      if (!meshKey) continue;
      const parts = meshKey.split(",");
      if (parts.length < 2) continue;
      const floorK = `${parts[0]},${parts[1]}`;
      let arr = byTile.get(floorK);
      if (!arr) {
        arr = [];
        byTile.set(floorK, arr);
      }
      arr.push(rg);
    }
    this.signpostHintOcclIndexDirty = false;
  }

  /**
   * Blocks that might sit on the camera→hint ray: instanced batches (few meshes)
   * plus groups on floor tiles along the XZ segment (padded).
   */
  private collectSignpostHintOcclCandidates(
    hintWorld: THREE.Vector3
  ): THREE.Object3D[] {
    const set = this.signpostHintOcclCandSet;
    set.clear();
    for (const im of this.instancedBlockMeshes) {
      set.add(im);
    }
    const cam = this.signpostHintOcclCamW;
    forEachPaddedTileOnSegment(
      cam.x,
      cam.z,
      hintWorld.x,
      hintWorld.z,
      Game.SIGNPOST_HINT_OCCL_TILE_PAD,
      (tx, tz) => {
        const arr = this.signpostHintOcclByTile.get(`${tx},${tz}`);
        if (!arr) return;
        for (const o of arr) set.add(o);
      }
    );
    const buf = this.signpostHintOcclCandBuf;
    buf.length = 0;
    for (const o of set) buf.push(o);
    return buf;
  }

  private isSignpostHintOccludedByForeground(
    ownGroup: THREE.Group,
    hintWorld: THREE.Vector3,
    roots: THREE.Object3D[]
  ): boolean {
    if (roots.length === 0) return false;
    this.camera.updateMatrixWorld();
    this.camera.getWorldPosition(this.signpostHintOcclCamW);
    this.signpostHintOcclDirW.copy(hintWorld).sub(this.signpostHintOcclCamW);
    const dist = this.signpostHintOcclDirW.length();
    const nearClip = 0.12;
    const margin = 0.085;
    if (dist < nearClip + margin * 2) return false;
    this.signpostHintOcclDirW.multiplyScalar(1 / dist);
    this.signpostHintOcclRay.set(
      this.signpostHintOcclCamW,
      this.signpostHintOcclDirW
    );
    this.signpostHintOcclRay.near = nearClip;
    this.signpostHintOcclRay.far = Math.max(nearClip + 1e-4, dist - margin);
    const hits = this.signpostHintOcclRay.intersectObjects(roots, true);
    for (const h of hits) {
      const owner = Game.blockMeshRootFromPickObject(h.object);
      if (owner === ownGroup) continue;
      return true;
    }
    return false;
  }

  private attachSignpostHintToBlockGroup(
    g: THREE.Group,
    meta: BlockStyleProps
  ): void {
    void this.ensureSignpostHintDocTexture();
    const worldH = this.pixelToWorldY(Game.SIGNPOST_HINT_SCREEN_PX);
    const worldW = worldH;
    const docReady = this.signpostHintDocTexture !== null;
    const mat = new THREE.SpriteMaterial({
      map: docReady
        ? this.signpostHintDocTexture
        : this.signpostHintPlaceholderTexture,
      transparent: true,
      depthTest: false,
      opacity: docReady ? 1 : 0,
      toneMapped: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.renderOrder = 14;
    sprite.userData[SKIP_BLOCK_PICK_AND_BOUNDS] = true;
    sprite.userData.isSignpostHintIcon = true;
    sprite.raycast = (_r: THREE.Raycaster, _i: THREE.Intersection[]) => {};
    if (!docReady) {
      sprite.userData.needsSignpostDocMap = true;
    }
    sprite.scale.set(worldW, worldH, 1);
    const baseY = this.computeSignpostHintBaseYLocal(meta, worldH);
    sprite.position.set(0, baseY, 0);
    g.userData.signpostHintSprite = sprite;
    g.userData.signpostHintBaseY = baseY;
    g.add(sprite);
    this.signpostHintGroupsDirty = true;
    this.signpostOcclForce = true;
  }

  /** Keeps name tags near constant on-screen size at any orthographic zoom. */
  private syncNameLabelScaleAndPosition(g: THREE.Group): void {
    const nameSprite = g.userData.nameSprite as THREE.Sprite | undefined;
    if (!nameSprite) return;
    const tw = nameSprite.userData.nameLabelTexW as number | undefined;
    const th = nameSprite.userData.nameLabelTexH as number | undefined;
    if (!tw || !th) return;
    if (
      this.streamPresentationActive ||
      (this.hideSelfNameTag && g === this.selfMesh) ||
      this.playersWithoutNameTag.has(String(g.userData.address ?? ""))
    ) {
      nameSprite.visible = false;
      return;
    }
    // worldcup: keep the soccer pitch uncluttered - NPCs wear no nametag here.
    if (this.isWorldcupFreeMoveRoom()) {
      const address = String(g.userData.address ?? "");
      const displayName = String(g.userData.displayName ?? "");
      if (remotePlayerIsNpc(address, displayName)) {
        nameSprite.visible = false;
        return;
      }
    }
    nameSprite.visible = true;
    const screenH = this.streamPresentationActive
      ? STREAM_NAME_LABEL_SCREEN_HEIGHT_PX
      : NAME_LABEL_SCREEN_HEIGHT_PX;
    const maxPx = this.streamPresentationActive
      ? STREAM_NAME_LABEL_MAX_PX
      : NAME_LABEL_MAX_PX;
    let worldH = this.pixelToWorldY(screenH);
    let worldW = worldH * (tw / th);
    const maxW = this.pixelToWorldX(maxPx);
    if (worldW > maxW) {
      const s = maxW / worldW;
      worldW *= s;
      worldH *= s;
    }
    nameSprite.scale.set(worldW, worldH, 1);
    this.updateAvatarNameLabelHeight(g);
  }

  private refreshAllNameLabelScales(): void {
    if (this.selfMesh) this.syncNameLabelScaleAndPosition(this.selfMesh);
    for (const [, g] of this.others) this.syncNameLabelScaleAndPosition(g);
    this.layoutDirectoryTeleporterLabels();
    this.refreshFloatingTextScales();
  }

  private syncFloatingTextScale(entry: FloatingTextEntry): void {
    const worldH = this.pixelToWorldY(entry.screenHeightPx);
    const worldW = worldH * (entry.texWidth / entry.texHeight);
    entry.sprite.scale.set(worldW, worldH, 1);
  }

  /** Avatar-local Y for mining reward floaters (above identicon, screen-fixed height). */
  private syncAvatarAttachedFloatingTextPosition(entry: FloatingTextEntry): void {
    const worldH = entry.sprite.scale.y;
    const avatarTop = this.avatarIdenticonWorldDiameter();
    const gapAbove = this.pixelToWorldY(8);
    entry.sprite.position.set(0, avatarTop + gapAbove + worldH * 0.5, 0);
  }

  private refreshFloatingTextScales(): void {
    for (const [, entry] of this.floatingTexts) {
      this.syncFloatingTextScale(entry);
      if (entry.avatarGroup) {
        this.syncAvatarAttachedFloatingTextPosition(entry);
      }
    }
  }

  private updateAvatarNameLabelHeight(g: THREE.Group): void {
    const nameSprite = g.userData.nameSprite as THREE.Sprite | undefined;
    if (!nameSprite) return;
    const worldH = nameSprite.scale.y;
    const gapWorld = this.pixelToWorldY(NAME_GAP_BELOW_IDENTICON_PX);
    nameSprite.position.y = -gapWorld - worldH / 2;
  }

  private refreshChatBubbleVerticalPositions(): void {
    for (const [addr, entry] of this.chatBubbleByAddress) {
      const g =
        addr === this.selfAddress
          ? this.selfMesh
          : this.others.get(addr) ?? null;
      if (!g) continue;
      
      // Update scale and position based on current zoom
      this.syncChatBubbleScaleAndPosition(entry);
    }
    this.refreshAchievementCelebrationLayouts();
    this.refreshMosquitoTagOverheadLayouts();
  }

  /** Keeps chat bubbles near constant on-screen size at any orthographic zoom (like name labels). */
  private syncChatBubbleScaleAndPosition(entry: ChatBubbleEntry): void {
    const tw = entry.texWidth;
    const th = entry.texHeight;
    
    // Render the bubble at its natural logical height so each text line keeps a constant,
    // readable on-screen size no matter how many lines wrap. (Using `th * 0.5` made multi-line
    // messages add only half a line of height each, shrinking the text until it was unreadable.)
    const basePlain = Math.max(CHAT_BUBBLE_MIN_HEIGHT_PX, th);
    const targetScreenHeight = entry.emojiOnly
      ? basePlain * CHAT_BUBBLE_EMOJI_SCREEN_SCALE
      : basePlain;
    
    // Calculate height first - this is our priority for readability
    let worldH = this.pixelToWorldY(targetScreenHeight);
    
    // Calculate width based on aspect ratio
    let worldW = worldH * (tw / th);
    
    // Use a much more generous maximum width constraint
    const maxW = this.pixelToWorldX(CHAT_MAX_WIDTH_SCREEN_PX);
    if (worldW > maxW) {
      // Only clamp width, preserve height for readability
      worldW = maxW;
    }
    
    entry.sprite.scale.set(worldW, worldH, 1);
    
    // Position chat bubble above the avatar
    const avatarTop = this.avatarIdenticonWorldDiameter();
    const ch = worldH;
    const gapAboveAvatar = 0.12;
    entry.sprite.position.y = avatarTop + gapAboveAvatar + ch / 2;
  }

  /**
   * Catalog / teleporter layout previews: fit the room diamond in view with its projected
   * bounds centered (gameplay uses asymmetric expansion via {@link tryExpandFrustumForRoomGround}).
   */
  private layoutPreviewRoomSamples(
    b: RoomBounds
  ): {
    cx: number;
    cz: number;
    samples: Array<[number, number]>;
  } {
    const hx = 0.5;
    const hz = 0.5;
    const cx = (b.minX + b.maxX) * 0.5;
    const cz = (b.minZ + b.maxZ) * 0.5;
    return {
      cx,
      cz,
      samples: [
        [b.minX - hx, b.minZ - hz],
        [b.maxX + hx, b.minZ - hz],
        [b.minX - hx, b.maxZ + hz],
        [b.maxX + hx, b.maxZ + hz],
        [cx, b.minZ - hz],
        [cx, b.maxZ + hz],
        [b.minX - hx, cz],
        [b.maxX + hx, cz],
      ],
    };
  }

  /**
   * Rooms catalog: view-space points that must be visible - the window's floor corners
   * plus the tops of the blocks inside it, so tall builds at the back are not cut off.
   */
  private catalogPreviewSamples(win: RoomBounds): Array<[number, number, number]> {
    const cx = (win.minX + win.maxX) * 0.5;
    const cz = (win.minZ + win.maxZ) * 0.5;
    const halfX = Math.max(win.maxX - win.minX + 1, CATALOG_PREVIEW_MIN_TILES) * 0.5;
    const halfZ = Math.max(win.maxZ - win.minZ + 1, CATALOG_PREVIEW_MIN_TILES) * 0.5;
    const out: Array<[number, number, number]> = [
      [cx - halfX, 0, cz - halfZ],
      [cx + halfX, 0, cz - halfZ],
      [cx - halfX, 0, cz + halfZ],
      [cx + halfX, 0, cz + halfZ],
    ];
    for (const k of this.placedObjects.keys()) {
      const [x, z, y] = k.split(",").map(Number) as [number, number, number?];
      if (x < win.minX || x > win.maxX || z < win.minZ || z > win.maxZ) continue;
      out.push([x, ((y ?? 0) + 1) * BLOCK_SIZE, z]);
    }
    if (this.worldcupCrowd) {
      // The stadium stands around the pitch are scenery outside the room's floor.
      const box = new THREE.Box3().setFromObject(this.worldcupCrowd.group);
      for (const x of [box.min.x, box.max.x]) {
        for (const z of [box.min.z, box.max.z]) out.push([x, 0, z]);
      }
      // Back corner, away from the camera: the top row is what sticks out there.
      out.push([box.min.x, box.max.y, box.min.z]);
    }
    return out;
  }

  /** Fit the catalog window to the pane, centered, with a thin even margin. */
  private applyCatalogPreviewFrustum(win: CatalogPreviewWindow, aspect: number): void {
    this.applyCameraPose();
    this.camera.updateMatrixWorld(true);
    const inv = this.camera.matrixWorldInverse;
    const p = this.frustumFitScratch;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [wx, wy, wz] of this.catalogPreviewSamples(win)) {
      p.set(wx, wy, wz).applyMatrix4(inv);
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    }
    const centerX = (minX + maxX) * 0.5;
    let centerY = (minY + maxY) * 0.5;
    let halfH = Math.max(
      (maxY - minY) * 0.5 + CATALOG_PREVIEW_MARGIN,
      ((maxX - minX) * 0.5 + CATALOG_PREVIEW_MARGIN) / aspect
    );
    if (win.reach) {
      const cx = (win.minX + win.maxX) * 0.5;
      const cz = (win.minZ + win.maxZ) * 0.5;
      const d = win.reach.along * Math.SQRT1_2;
      centerY = p.set(cx, 0, cz).applyMatrix4(inv).y;
      const alongH = Math.abs(p.set(cx + d, 0, cz + d).applyMatrix4(inv).y - centerY);
      halfH = Math.min(halfH, alongH - 1, (win.reach.across - 1) / aspect);
    }
    this.camera.left = centerX - halfH * aspect;
    this.camera.right = centerX + halfH * aspect;
    this.camera.top = centerY + halfH;
    this.camera.bottom = centerY - halfH;
    // Wide views reach floor "behind" the camera; orthographic depth may start there.
    this.camera.near = -1000;
    this.camera.updateProjectionMatrix();
    // Screen-sized labels read their world scale from this (never persisted here).
    this.frustumSize = halfH * 2;
  }

  /** Where the camera is and how much it sees. */
  sceneView(): SceneView {
    const { left, right, top, bottom } = this.camera;
    const at = this.cameraLookAt;
    const ahead = this.cameraLookAhead;
    return { x: at.x + ahead.x, y: at.y + ahead.y, z: at.z + ahead.z, yaw: this.cameraOrbitYawRad, left, right, top, bottom };
  }

  /** Layout previews only: aim the camera yourself (the Hub behind the login screen). */
  setSceneView(v: SceneView): void {
    this.previewView = v;
    this.applyOrthographicFrustum();
    this.requestRender();
  }

  private applyLayoutPreviewFrustum(): void {
    const view = this.previewView;
    if (view) {
      const { left, right, top, bottom } = view;
      Object.assign(this.camera, { left, right, top, bottom });
      this.frustumSize = top - bottom;
      this.cameraOrbitYawRad = view.yaw;
      this.cameraLookAhead.set(0, 0, 0);
      this.cameraLookAt.set(view.x, view.y, view.z);
      this.camera.updateProjectionMatrix();
      this.applyCameraPose();
      return;
    }
    const w = this.canvasHost.clientWidth;
    const h = this.canvasHost.clientHeight;
    if (w < 1 || h < 1) return;
    const aspect = w / h;
    if (this.catalogPreviewWindow) {
      this.applyCatalogPreviewFrustum(this.catalogPreviewWindow, aspect);
      return;
    }

    this.applyCameraPose();
    this.camera.updateMatrixWorld(true);
    const inv = this.camera.matrixWorldInverse;
    const p = this.frustumFitScratch;
    const b = this.layoutPreviewFocus ?? this.roomBounds;
    const margin = 3;
    const samples = this.layoutPreviewRoomSamples(b).samples;

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [wx, wz] of samples) {
      p.set(wx, 0, wz);
      p.applyMatrix4(inv);
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }

    minX -= margin;
    maxX += margin;
    minY -= margin;
    maxY += margin;

    const tune = this.layoutPreviewTune;
    const centerX = (minX + maxX) * 0.5 + tune.x;
    const centerY = (minY + maxY) * 0.5 + tune.y;
    let halfW = (maxX - minX) * 0.5;
    let halfH = (maxY - minY) * 0.5;
    if (halfW / halfH < aspect) {
      halfW = halfH * aspect;
    } else {
      halfH = halfW / aspect;
    }
    const zoom = Math.max(0.15, tune.z);
    halfW *= zoom;
    halfH *= zoom;

    this.camera.left = centerX - halfW;
    this.camera.right = centerX + halfW;
    this.camera.top = centerY + halfH;
    this.camera.bottom = centerY - halfH;
    this.camera.updateProjectionMatrix();
  }

  /** Large rooms need an asymmetric ortho frustum when zoomed out - symmetric half-extent clips the south diamond tip. */
  private roomNeedsFrustumFit(): boolean {
    // Public Rooms keeps a centered window, same as the Hub. Hall length does not resize the projection.
    if (normalizeRoomId(this.roomId) === PUBLIC_DIRECTORY_ROOM_ID) return false;
    // wilds: zones keep the normal view centered on the player. The 48-tile open zones
    // (Frostfell, Stormcrown) would otherwise fit the whole map at their usual zoom.
    if (isWildsRoomId(normalizeRoomId(this.roomId))) return false;
    // Player rooms (up to 100×100) keep their fixed zoom-out; fitting the room would show
    // ground past what is meshed around the player.
    if (!this.mapOverviewUnlocked && usesPlayerRoomZoomCap(this.roomId)) return false;
    const b = this.roomBounds;
    const w = b.maxX - b.minX + 1;
    const h = b.maxZ - b.minZ + 1;
    return Math.max(w, h) > 40;
  }

  /**
   * When zoomed out in a large room, expand left/right/top/bottom so every ground-boundary
   * sample fits in camera view space. Camera pose is unchanged; only the projection shifts.
   */
  private tryExpandFrustumForRoomGround(
    aspect: number,
    halfHeight: number
  ): { left: number; right: number; top: number; bottom: number } | null {
    if (!this.roomNeedsFrustumFit()) return null;
    // Non-admins in spatial rooms (e.g. Pixel): keep the capped zoom - do not widen projection to the full grid.
    if (
      !this.mapOverviewUnlocked &&
      roomUsesSpatialInterest(this.roomBounds)
    ) {
      return null;
    }
    if (halfHeight < this.effectiveZoomMax() * 0.65) return null;

    this.applyCameraPose();
    this.camera.updateMatrixWorld(true);
    const inv = this.camera.matrixWorldInverse;
    const p = this.frustumFitScratch;
    const b = this.roomBounds;
    const cx = (b.minX + b.maxX) * 0.5;
    const cz = (b.minZ + b.maxZ) * 0.5;
    const margin = 3;
    const hx = 0.5;
    const hz = 0.5;
    const samples: Array<[number, number]> = [
      [b.minX - hx, b.minZ - hz],
      [b.maxX + hx, b.minZ - hz],
      [b.minX - hx, b.maxZ + hz],
      [b.maxX + hx, b.maxZ + hz],
      [cx, b.minZ - hz],
      [cx, b.maxZ + hz],
      [b.minX - hx, cz],
      [b.maxX + hx, cz],
    ];

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [wx, wz] of samples) {
      p.set(wx, 0, wz);
      p.applyMatrix4(inv);
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }

    minX -= margin;
    maxX += margin;
    minY -= margin;
    maxY += margin;

    const halfW = halfHeight * aspect * 0.5;
    const symLeft = -halfW;
    const symRight = halfW;
    const symTop = halfHeight * 0.5;
    const symBottom = -halfHeight * 0.5;

    let left = Math.min(symLeft, minX);
    let right = Math.max(symRight, maxX);
    let bottom = Math.min(symBottom, minY);
    let top = Math.max(symTop, maxY);
    // Keep pixels square: growing only one axis stretches the view (the iso diamond turned
    // into a skewed rectangle near a room edge). Pad the other axis evenly to match the
    // viewport aspect; the room still fits, only the projection scale is uniform.
    const width = right - left;
    const height = top - bottom;
    if (width / height > aspect) {
      const pad = (width / aspect - height) / 2;
      top += pad;
      bottom -= pad;
    } else {
      const pad = (height * aspect - width) / 2;
      right += pad;
      left -= pad;
    }
    return { left, right, bottom, top };
  }

  /**
   * Stream top-down ortho half-extents in world units (before tile-edge ±0.5).
   * Matches viewport aspect so pixels stay square.
   */
  private getStreamFrustumHalfExtentsWorld(): { halfW: number; halfH: number } {
    const b = this.roomBounds;
    const roomHalfW = (b.maxX - b.minX + 1) * 0.5;
    const roomHalfH = (b.maxZ - b.minZ + 1) * 0.5;
    const zoom = this.frustumSize / this.effectiveZoomMax();
    let halfW = roomHalfW * zoom;
    let halfH = roomHalfH * zoom;
    const w = this.canvasHost.clientWidth;
    const h = this.canvasHost.clientHeight;
    const aspect = w > 0 && h > 0 ? w / h : 16 / 9;
    const roomAspect = (roomHalfW * 2) / (roomHalfH * 2);
    if (aspect > roomAspect) {
      halfH = halfW / aspect;
    } else if (aspect < roomAspect) {
      halfW = halfH * aspect;
    }
    return { halfW, halfH };
  }

  private streamRoomOuterBounds(): {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
  } {
    const b = this.roomBounds;
    return {
      minX: b.minX - 0.5,
      maxX: b.maxX + 0.5,
      minZ: b.minZ - 0.5,
      maxZ: b.maxZ + 0.5,
    };
  }

  private streamPanContentBounds(): {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
  } {
    const t = this.streamPanTune;
    const r = this.streamRoomOuterBounds();
    return {
      minX: r.minX + t.marginWest,
      maxX: r.maxX - t.marginEast,
      minZ: r.minZ + t.marginNorth,
      maxZ: r.maxZ - t.marginSouth,
    };
  }

  private streamViewCorners(
    lookX: number,
    lookZ: number,
    halfW: number,
    halfH: number
  ): { west: number; east: number; north: number; south: number } {
    return {
      west: lookX - halfW + 0.5,
      east: lookX + halfW - 0.5,
      north: lookZ - halfH + 0.5,
      south: lookZ + halfH - 0.5,
    };
  }

  /** Look-at limits so a symmetric stream frustum never crosses the room outer edge. */
  private streamPanLookAtLimits(): {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
  } | null {
    const { minX: x0, maxX: x1, minZ: z0, maxZ: z1 } =
      this.streamPanContentBounds();
    const w = this.canvasHost.clientWidth;
    const h = this.canvasHost.clientHeight;
    const { halfW, halfH } = this.getStreamFrustumHalfExtentsFinal(w, h);
    if (halfW <= 0 || halfH <= 0) return null;

    const minLookX = x0 + halfW - 0.5;
    const maxLookX = x1 - halfW + 0.5;
    const minLookZ = z0 + halfH - 0.5;
    const maxLookZ = z1 - halfH + 0.5;
    if (minLookX > maxLookX || minLookZ > maxLookZ) return null;

    return {
      minX: minLookX,
      maxX: maxLookX,
      minZ: minLookZ,
      maxZ: maxLookZ,
    };
  }

  /** Half-extents used for stream frustum + pan limits (includes crisp-tile shrink). */
  private getStreamFrustumHalfExtentsFinal(
    viewW: number,
    viewH: number
  ): { halfW: number; halfH: number } {
    let { halfW, halfH } = this.getStreamFrustumHalfExtentsWorld();
    if (viewW > 0 && viewH > 0) {
      const worldW = Math.max(1, 2 * halfW - 1);
      const worldH = Math.max(1, 2 * halfH - 1);
      const pxPerUnit = Math.max(
        1,
        Math.floor(Math.min(viewW / worldW, viewH / worldH))
      );
      const idealW = viewW / pxPerUnit;
      const idealH = viewH / pxPerUnit;
      if (idealW < worldW || idealH < worldH) {
        const scale = Math.min(idealW / worldW, idealH / worldH, 1);
        halfW *= scale;
        halfH *= scale;
      }
    }
    return { halfW, halfH };
  }

  private clampStreamLookAtToRoom(
    lookX: number,
    lookZ: number,
    halfW: number,
    halfH: number
  ): { x: number; z: number } {
    const { minX: x0, maxX: x1, minZ: z0, maxZ: z1 } =
      this.streamPanContentBounds();
    const minLookX = x0 + halfW - 0.5;
    const maxLookX = x1 - halfW + 0.5;
    const minLookZ = z0 + halfH - 0.5;
    const maxLookZ = z1 - halfH + 0.5;
    return {
      x: Math.max(minLookX, Math.min(maxLookX, lookX)),
      z: Math.max(minLookZ, Math.min(maxLookZ, lookZ)),
    };
  }

  /**
   * Build stream ortho in camera space (look-at is the frustum center).
   */
  private buildStreamOrthoFrustum(
    viewW: number,
    viewH: number
  ): { left: number; right: number; top: number; bottom: number } {
    const { halfW, halfH } = this.getStreamFrustumHalfExtentsFinal(viewW, viewH);
    return {
      left: -halfW + 0.5,
      right: halfW - 0.5,
      top: halfH - 0.5,
      bottom: -halfH + 0.5,
    };
  }

  /** Integer pixels per tile so stream capture stays sharp when the canvas is scaled to the window. */
  private applyStreamRenderSize(viewW: number, viewH: number): void {
    if (viewW < 1 || viewH < 1) return;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(viewW, viewH, false);
    const el = this.renderer.domElement;
    el.style.width = `${viewW}px`;
    el.style.height = `${viewH}px`;
    el.style.objectFit = "";
    el.style.objectPosition = "";
  }

  private applyStreamOrthographicFrustum(viewW: number, viewH: number): void {
    this.applyCameraPose();
    const aspect = viewW > 0 && viewH > 0 ? viewW / viewH : 16 / 9;
    const blend = this.streamCameraPoseBlend;
    const streamFit = this.buildStreamOrthoFrustum(viewW, viewH);
    const f = this.frustumSize;
    const isoLeft = (f * aspect) / -2;
    const isoRight = (f * aspect) / 2;
    const isoTop = f / 2;
    const isoBottom = f / -2;
    if (blend <= 0) {
      this.camera.left = streamFit.left;
      this.camera.right = streamFit.right;
      this.camera.top = streamFit.top;
      this.camera.bottom = streamFit.bottom;
    } else if (blend >= 1) {
      this.camera.left = isoLeft;
      this.camera.right = isoRight;
      this.camera.top = isoTop;
      this.camera.bottom = isoBottom;
    } else {
      this.camera.left = streamFit.left + (isoLeft - streamFit.left) * blend;
      this.camera.right = streamFit.right + (isoRight - streamFit.right) * blend;
      this.camera.top = streamFit.top + (isoTop - streamFit.top) * blend;
      this.camera.bottom =
        streamFit.bottom + (isoBottom - streamFit.bottom) * blend;
    }
    this.camera.updateProjectionMatrix();
  }

  private updateStreamPan(dt: number): void {
    if (!this.streamPanEnabled || !this.streamPresentationActive) return;
    if (this.streamCameraMode !== "detached") return;
    if (this.lookAtAnim || this.zoomFrustumAnim) return;

    const limits = this.streamPanLookAtLimits();
    if (!limits) return;

    let lookX = this.cameraLookAt.x + this.streamPanVelX * dt;
    let lookZ = this.cameraLookAt.z + this.streamPanVelZ * dt;

    lookX = Math.max(limits.minX, Math.min(limits.maxX, lookX));
    lookZ = Math.max(limits.minZ, Math.min(limits.maxZ, lookZ));

    if (lookX <= limits.minX + 1e-5 && this.streamPanVelX < 0) {
      this.streamPanVelX *= -1;
    }
    if (lookX >= limits.maxX - 1e-5 && this.streamPanVelX > 0) {
      this.streamPanVelX *= -1;
    }
    if (lookZ <= limits.minZ + 1e-5 && this.streamPanVelZ < 0) {
      this.streamPanVelZ *= -1;
    }
    if (lookZ >= limits.maxZ - 1e-5 && this.streamPanVelZ > 0) {
      this.streamPanVelZ *= -1;
    }

    if (
      Math.abs(lookX - this.cameraLookAt.x) < 0.0005 &&
      Math.abs(lookZ - this.cameraLookAt.z) < 0.0005
    ) {
      return;
    }

    this.cameraLookAt.x = lookX;
    this.cameraLookAt.z = lookZ;
    this.applyCameraPose();
    this.applyOrthographicFrustum();
    this.requestRender();
  }

  private resetStreamRenderSize(viewW: number, viewH: number, dpr: number): void {
    const el = this.renderer.domElement;
    el.style.width = "";
    el.style.height = "";
    el.style.objectFit = "";
    el.style.objectPosition = "";
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(viewW, viewH, false);
  }

  /** The view this room asks for, without the glide of a room change. */
  private roomFrustumEdges(): { left: number; right: number; top: number; bottom: number } {
    const w = this.canvasHost.clientWidth;
    const h = this.canvasHost.clientHeight;
    const aspect = w > 0 && h > 0 ? w / h : 16 / 9;
    const f = this.frustumSize;
    return (
      this.tryExpandFrustumForRoomGround(aspect, f) ?? {
        left: (f * aspect) / -2,
        right: (f * aspect) / 2,
        top: f / 2,
        bottom: f / -2,
      }
    );
  }

  private applyOrthographicFrustum(): void {
    if (this.roomLayoutPreviewActive) {
      this.applyLayoutPreviewFrustum();
      return;
    }
    const w = this.canvasHost.clientWidth;
    const h = this.canvasHost.clientHeight;
    if (this.streamPresentationActive) {
      this.applyStreamOrthographicFrustum(w, h);
      return;
    }
    Object.assign(this.camera, this.roomFrustumEdges());
    const warpFrom = this.roomWarp.current()?.edges;
    if (warpFrom) {
      // Rooms are framed differently: glide from the old framing instead of cutting.
      const mix = this.roomWarp.viewMix(performance.now());
      for (const side of ["left", "right", "top", "bottom"] as const) {
        this.camera[side] = warpFrom[side] + (this.camera[side] - warpFrom[side]) * mix;
      }
    }
    this.camera.updateProjectionMatrix();
    // The camera backs off as the view grows (see isoCameraDistance).
    this.applyCameraPose();
  }

  /**
   * Gate / walkable tile / mineable / avatar menus - opened on **right-button pointerup**
   * so the pick matches the release position (after right-drag orbit without movement,
   * `suppressAvatarContextMenuFromRightOrbit` skips opening here; `contextmenu` still clears it).
   */
  private openInGameContextMenuAt(clientX: number, clientY: number): void {
    // wilds: right-click / long-press on a Wilds object opens its own action menu.
    if (!this.buildMode && this.worldContextInterceptor?.(clientX, clientY)) return;
    if (!this.buildMode && this.gateContextOpener) {
      const bk = this.pickBlockKey(clientX, clientY);
      if (bk) {
        const m = this.placedObjects.get(bk);
        if (m?.gate) {
          this.gateContextOpener({
            blockKey: bk,
            clientX,
            clientY,
          });
          return;
        }
      }
    }
    const g = this.pickClosestAvatarGroupAt(clientX, clientY);
    if (!g) {
      if (
        !this.buildMode &&
        this.worldTileContextOpener &&
        this.selfMesh
      ) {
        const mine = this.pickActiveMineableClaimAtScreen(clientX, clientY);
        const walkGoal =
          mine !== null || !this.tileClickHandler
            ? null
            : this.resolveWalkNavigationGoalAt(clientX, clientY);
        const signboard = this.pickSignboardAtScreen(clientX, clientY);
        if (mine !== null || walkGoal !== null || signboard !== null) {
          this.worldTileContextOpener({
            clientX,
            clientY,
            mine,
            walkAt:
              walkGoal !== null ? { clientX, clientY } : null,
            signboard,
          });
        }
      }
      return;
    }
    const address = String(g.userData.address ?? "");
    const displayName = String(g.userData.displayName ?? "");
    if (g === this.selfMesh) {
      const others = this.pickAllOtherHumanAvatarsAt(clientX, clientY);
      if (others.length > 0 && this.otherPlayerContextOpener) {
        this.otherPlayerContextOpener({
          targets: others,
          clientX,
          clientY,
          emoteRowFirst:
            !!this.selfQuickEmojiOpener &&
            this.rayPickHitsSelfAvatar(clientX, clientY),
        });
        return;
      }
      if (!this.selfQuickEmojiOpener) return;
      this.selfQuickEmojiOpener();
      return;
    }
    if (remotePlayerIsNpc(address, displayName)) {
      return;
    }
    if (!this.otherPlayerContextOpener) return;
    const targets = this.pickAllOtherHumanAvatarsAt(clientX, clientY);
    if (targets.length === 0) return;
    this.otherPlayerContextOpener({
      targets,
      clientX,
      clientY,
      emoteRowFirst:
        !!this.selfQuickEmojiOpener &&
        this.rayPickHitsSelfAvatar(clientX, clientY),
    });
  }

  private readonly onCanvasContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
    e.stopPropagation();
    if (this.suppressAvatarContextMenuFromRightOrbit) {
      this.suppressAvatarContextMenuFromRightOrbit = false;
      return;
    }
    const pt = (e as PointerEvent & MouseEvent).pointerType;
    if (pt === "touch") {
      this.openInGameContextMenuAt(e.clientX, e.clientY);
    }
  };

  private readonly onWheel = (e: WheelEvent): void => {
    if (this.catalogPreviewActive) return;
    e.preventDefault();
    if (this.zoomLocked || this.streamPresentationActive) return;
    const small = Math.abs(e.deltaY) < WHEEL_NOTCH_MIN;
    if (e.ctrlKey && small) {
      // A trackpad pinch: `deltaY` is 100 for every factor e between the fingers. Follow them 1:1.
      this.setZoomFrustumSize(this.frustumSize * Math.exp(e.deltaY * 0.01));
    } else {
      const to = (this.wheelZoomTarget ?? this.frustumSize) * Math.exp(e.deltaY * 0.0015);
      if (prefersReducedMotion() || (small && this.wheelZoomTarget === null)) {
        this.setZoomFrustumSize(to);
      } else {
        // One notch of a mouse wheel is a big step: glide there.
        const { min, max } = this.getZoomBounds();
        this.wheelZoomTarget = Math.max(min, Math.min(max, to));
      }
    }
    this.requestRender(250);
  };

  /** Where the mouse wheel is gliding to; null when it is there. */
  private wheelZoomTarget: number | null = null;

  private stepWheelZoom(dt: number): void {
    const to = this.wheelZoomTarget;
    if (to === null) return;
    const from = this.frustumSize;
    const next = to + (from - to) * Math.exp(-WHEEL_GLIDE_RATE * dt);
    const there = Math.abs(next - to) < 0.02;
    this.setZoomFrustumSize(there ? to : next);
    // It stops early when the zoom cannot go on: locked, or the limits changed on the way.
    if (!there && this.frustumSize !== from) this.wheelZoomTarget = to;
  }

  private readonly onPointerUp = (e: PointerEvent): void => {
    this.requestRender(250);
    const isCancel = e.type === "pointercancel";
    // worldcup: releasing the floating-joystick finger stops the player (no tap-to-move).
    if (this.worldcupStick && this.worldcupStick.pointerId === e.pointerId) {
      this.endWorldcupStick();
      this.releaseTouchPointerId(e.pointerId);
      return;
    }
    if (e.button !== 2 && this.canvasPointerTool?.pointerUp(e, isCancel)) {
      this.releaseTouchPointerId(e.pointerId);
      return;
    }
    if (
      this.rightOrbitDrag &&
      this.rightOrbitDrag.pointerId === e.pointerId
    ) {
      const d = this.rightOrbitDrag;
      const dragDist = Math.hypot(e.clientX - d.startX, e.clientY - d.startY);
      if (dragDist > Game.RIGHT_ORBIT_SUPPRESS_CONTEXTMENU_PX) {
        this.suppressAvatarContextMenuFromRightOrbit = true;
      }
      try {
        if (this.renderer.domElement.hasPointerCapture?.(e.pointerId)) {
          this.renderer.domElement.releasePointerCapture(e.pointerId);
        }
      } catch {
        /* ignore */
      }
      this.rightOrbitDrag = null;
      this.renderer.domElement.style.cursor = "pointer";
      this.beginCameraOrbitEaseToNearestCorner();
    }
    if (!isCancel && e.button === 2) {
      if (this.suppressAvatarContextMenuFromRightOrbit) {
        this.suppressAvatarContextMenuFromRightOrbit = false;
      } else if (
        this.floorExpandMode &&
        Game.isDesktopFinePointer() &&
        this.tryFloorExpandRemoveAtScreen(e.clientX, e.clientY)
      ) {
        /* Floor edit: RMB removes tile (LMB places). */
      } else {
        this.openInGameContextMenuAt(e.clientX, e.clientY);
      }
    }
    if (
      this.selfEmojiTouchSession &&
      this.selfEmojiTouchSession.pointerId === e.pointerId
    ) {
      clearTimeout(this.selfEmojiTouchSession.timer);
      this.selfEmojiTouchSession = null;
      if (!isCancel) {
        if (this.buildMode && !this.resolveWalkNavigationGoalAt(e.clientX, e.clientY)) {
          this.showSelfRefusal(t("refused.ownTile"));
        }
        this.tryExecuteWalkNavigationAt(e.clientX, e.clientY);
      }
    }
    if (
      this.otherProfileTouchSession &&
      this.otherProfileTouchSession.pointerId === e.pointerId
    ) {
      clearTimeout(this.otherProfileTouchSession.timer);
      this.otherProfileTouchSession = null;
      if (!isCancel) {
        if (this.buildMode && !this.resolveWalkNavigationGoalAt(e.clientX, e.clientY)) {
          this.showSelfRefusal(t("refused.player"));
        }
        this.tryExecuteWalkNavigationAt(e.clientX, e.clientY);
      }
    }
    if (this.pendingPrimaryWalk && this.pendingPrimaryWalk.pointerId === e.pointerId) {
      if (isCancel) {
        this.clearPendingPrimaryWalk();
      } else if (e.button === 0) {
        const p = this.pendingPrimaryWalk;
        const slop =
          Math.hypot(e.clientX - p.startX, e.clientY - p.startY) <=
          Game.PENDING_WALK_CANCEL_DRAG_PX;
        this.clearPendingPrimaryWalk(slop);
        if (slop) {
          if (p.act) {
            p.act();
          } else if (!this.tryGateDoubleOpenAt(e.clientX, e.clientY)) {
            this.tryExecuteWalkNavigationAt(e.clientX, e.clientY);
          }
        } else {
          this.refreshPathLine();
        }
      }
    }

    if (
      this.prefabBboxDrag &&
      this.prefabBboxDrag.pointerId === e.pointerId
    ) {
      const drag = this.prefabBboxDrag;
      this.prefabBboxDrag = null;
      try {
        if (this.renderer.domElement.hasPointerCapture?.(e.pointerId)) {
          this.renderer.domElement.releasePointerCapture(e.pointerId);
        }
      } catch {
        /* ignore */
      }
      if (!isCancel && e.button === 0) {
        const bbox = this.clampPrefabSaveBbox(
          drag.startX,
          drag.startZ,
          drag.curX,
          drag.curZ
        );
        this.syncPrefabSaveCapturePreview(bbox);
        this.prefabBboxCompleteHandler?.(bbox);
      } else {
        this.clearPrefabSaveCapturePreview();
      }
      return;
    }

        if (this.pendingBuildPlace && this.pendingBuildPlace.pointerId === e.pointerId) {
      const pb = this.pendingBuildPlace;
      this.pendingBuildPlace = null;
      try {
        if (this.renderer.domElement.hasPointerCapture?.(e.pointerId)) {
          this.renderer.domElement.releasePointerCapture(e.pointerId);
        }
      } catch {
        /* ignore */
      }
      this.clearPlacementPreview();
      const aim = isCancel || e.button !== 0 ? null : this.buildAimAtLift(pb.aims, e);
      if (aim && this.repositionFrom) {
        this.commitRepositionAt(aim.clientX, aim.clientY);
      } else if (aim?.tile) {
        const { x, z } = aim.tile;
        // A billboard has no ghost on touch, so it only goes where the finger landed.
        const seen = !this.billboardPlacementPreview || (x === pb.startTileX && z === pb.startTileZ);
        // Someone may have built there, or we may have walked on, while the finger was still.
        if (seen && this.canBuildOn({ x, y: z }) && this.nextOpenLevelAt(x, z) === aim.level) {
          this.placeBlockHandler?.(x, z);
        }
      } else if (aim && pb.refused) {
        const dest = this.pickFloor(e.clientX, e.clientY);
        if (dest?.x === pb.startTileX && dest.y === pb.startTileZ) {
          this.sayCannotBuildAt(dest.x, dest.y);
        }
      }
    }

    if (e.pointerType !== "touch") return;
    this.releaseTouchPointerId(e.pointerId);
  };

  /**
   * Nimiq Pay / mobile HUD: lifts off the canvas often miss `pointerup` on the canvas while
   * the window still sees the release. Drop stale capture/walk state so the next touch is not
   * retargeted to the canvas under an open HUD overlay (e.g. Action Wheel).
   */
  private releaseStaleTouchGestureAfterOffCanvasPointerUp(
    pointerId: number
  ): void {
    if (this.pendingPrimaryWalk?.pointerId === pointerId) {
      this.clearPendingPrimaryWalk();
    }
    if (this.pendingBuildPlace?.pointerId === pointerId) {
      this.clearPendingBuildPlace();
    }
    if (this.selfEmojiTouchSession?.pointerId === pointerId) {
      this.clearSelfEmojiTouchSession();
    }
    if (this.otherProfileTouchSession?.pointerId === pointerId) {
      this.clearOtherProfileTouchSession();
    }
    if (this.rightOrbitDrag?.pointerId === pointerId) {
      try {
        if (this.renderer.domElement.hasPointerCapture?.(pointerId)) {
          this.renderer.domElement.releasePointerCapture(pointerId);
        }
      } catch {
        /* ignore */
      }
      this.rightOrbitDrag = null;
      this.renderer.domElement.style.cursor = "pointer";
    }
    if (this.prefabBboxDrag?.pointerId === pointerId) {
      this.prefabBboxDrag = null;
      try {
        if (this.renderer.domElement.hasPointerCapture?.(pointerId)) {
          this.renderer.domElement.releasePointerCapture(pointerId);
        }
      } catch {
        /* ignore */
      }
      this.clearPrefabSaveCapturePreview();
    }
  }

  /** Opening a HUD overlay (Action Wheel, etc.) - cancel in-flight canvas gestures. */
  interruptHudOverlayGestures(): void {
    this.endWorldcupStick();
    this.clearPendingPrimaryWalk();
    this.clearPendingBuildPlace();
    this.clearSelfEmojiTouchSession();
    this.clearOtherProfileTouchSession();
    if (this.rightOrbitDrag) {
      const id = this.rightOrbitDrag.pointerId;
      try {
        if (this.renderer.domElement.hasPointerCapture?.(id)) {
          this.renderer.domElement.releasePointerCapture(id);
        }
      } catch {
        /* ignore */
      }
      this.rightOrbitDrag = null;
      this.renderer.domElement.style.cursor = "pointer";
    }
    if (this.prefabBboxDrag) {
      const id = this.prefabBboxDrag.pointerId;
      this.prefabBboxDrag = null;
      try {
        if (this.renderer.domElement.hasPointerCapture?.(id)) {
          this.renderer.domElement.releasePointerCapture(id);
        }
      } catch {
        /* ignore */
      }
      this.clearPrefabSaveCapturePreview();
    }
  }

  /** Pay touch debug / recovery - drop pinch, twist, and stick tracking too. */
  forceReleaseAllTouchGestures(): void {
    this.interruptHudOverlayGestures();
    this.flushTouchPointerGestureState();
  }

  /** Snapshot for on-screen Pay touch debug (`?payDebug=1`). */
  getTouchDebugState(): {
    touchPointerCount: number;
    pendingWalk: boolean;
    pendingWalkPointerId: number | null;
    worldcupStick: boolean;
    canvasCapturePointerIds: number[];
  } {
    const canvas = this.renderer.domElement;
    const canvasCapturePointerIds: number[] = [];
    for (let id = 0; id < 32; id++) {
      try {
        if (canvas.hasPointerCapture?.(id)) canvasCapturePointerIds.push(id);
      } catch {
        /* ignore */
      }
    }
    return {
      touchPointerCount: this.touchPointers.size,
      pendingWalk: this.pendingPrimaryWalk !== null,
      pendingWalkPointerId: this.pendingPrimaryWalk?.pointerId ?? null,
      worldcupStick: this.worldcupStick !== null,
      canvasCapturePointerIds,
    };
  }

  /** A second finger takes a block back, also when it lands on a button and not on the world. */
  private readonly onWindowTouchPointerDown = (e: PointerEvent): void => {
    if (e.pointerType === "touch" && e.pointerId !== this.pendingBuildPlace?.pointerId) {
      this.clearPendingBuildPlace();
    }
  };

  private readonly onWindowTouchPointerEnd = (e: PointerEvent): void => {
    if (e.pointerType !== "touch") return;
    const canvas = this.renderer.domElement;
    if (!(e.target instanceof Node) || !canvas.contains(e.target)) {
      this.releaseStaleTouchGestureAfterOffCanvasPointerUp(e.pointerId);
    }
    // worldcup: Pay WebView / HUD lifts often miss canvas pointerup; stop the stick here too.
    if (this.worldcupStick?.pointerId === e.pointerId) {
      this.endWorldcupStick();
    }
    this.releaseTouchPointerId(e.pointerId);
  };

  private readonly onDocumentVisibilityChange = (): void => {
    if (document.visibilityState === "hidden") {
      this.flushTouchPointerGestureState();
    }
  };

  private readonly onWindowPageHide = (): void => {
    this.flushTouchPointerGestureState();
  };

  /**
   * Drop one tracked touch from pinch/twist state. Idempotent if `pointerId` is unknown.
   * When the last of a two-finger rotate session lifts, runs the same corner ease as desktop.
   */
  private releaseTouchPointerId(pointerId: number): void {
    if (!this.touchPointers.has(pointerId)) return;
    const hadTwoTouches = this.touchPointers.size >= 2;
    const endingRotateOrbit =
      hadTwoTouches && this.touchTwoFingerMode === "rotate";
    this.touchPointers.delete(pointerId);
    if (this.touchPointers.size < 2) {
      this.pinchLastDistancePx = 0;
      this.touchTwoFingerMode = null;
      this.touchTwistPrevAngleValid = false;
      if (endingRotateOrbit) {
        this.beginCameraOrbitEaseToNearestCorner();
      }
    }
  }

  /** Clear all tracked touches (tab background, bfcache, recovery from stuck state). */
  private flushTouchPointerGestureState(): void {
    this.endWorldcupStick();
    this.clearPendingBuildPlace();
    const endingRotateOrbit =
      this.touchPointers.size >= 2 && this.touchTwoFingerMode === "rotate";
    this.touchPointers.clear();
    this.pinchLastDistancePx = 0;
    this.touchTwoFingerMode = null;
    this.touchTwistPrevAngleValid = false;
    if (endingRotateOrbit) {
      this.beginCameraOrbitEaseToNearestCorner();
    }
  }

  /** Signed shortest angle delta from `prevRad` to `currRad` (radians). */
  private static touchAngleDeltaRad(prevRad: number, currRad: number): number {
    let d = currRad - prevRad;
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  private sortedTouchPair(): [
    { x: number; y: number },
    { x: number; y: number },
  ] | null {
    if (this.touchPointers.size < 2) return null;
    const arr = [...this.touchPointers.entries()].sort((u, v) => u[0] - v[0]);
    const a = arr[0]?.[1];
    const b = arr[1]?.[1];
    if (!a || !b) return null;
    return [a, b];
  }

  /** Inter-touch distance and line angle (stable pointer order) for pinch vs twist. */
  private twoTouchScreenGeometry(): {
    dist: number;
    angleRad: number;
  } | null {
    const pair = this.sortedTouchPair();
    if (!pair) return null;
    const [p0, p1] = pair;
    const dx = p1.x - p0.x;
    const dy = p1.y - p0.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1e-6) return null;
    return { dist, angleRad: Math.atan2(dy, dx) };
  }

  setTileClickHandler(
    handler: ((x: number, z: number, layer?: 0 | 1, seq?: number) => boolean | void) | null
  ): void {
    this.tileClickHandler = handler;
  }

  setMovementWatchIntentHandler(
    handler:
      | ((args: {
          x: number;
          z: number;
          layer?: 0 | 1;
          reason: "no_path" | "mine" | "mine_empty";
        }) => void)
      | null
  ): void {
    this.movementWatchIntentHandler = handler;
  }

  private reportMovementWatchIntent(args: {
    x: number;
    z: number;
    layer?: 0 | 1;
    reason: "no_path" | "mine" | "mine_empty";
  }): void {
    this.movementWatchIntentHandler?.(args);
  }

  /** worldcup: handler that sends an immediate, un-rate-limited stop (joystick release). */
  setWorldcupStopMoveHandler(handler: (() => void) | null): void {
    this.worldcupStopMoveHandler = handler;
  }

  setPlaceBlockHandler(handler: ((x: number, z: number) => void) | null): void {
    this.placeBlockHandler = handler;
  }

  setTeleporterDestPickHandler(
    handler: ((x: number, z: number) => void) | null
  ): void {
    this.teleporterDestPickHandler = handler;
    if (handler) {
      this.syncTeleporterDestPickHover(
        this.lastPointerClientPixels.x,
        this.lastPointerClientPixels.y
      );
    } else {
      this.syncHighlightColor();
      this.refreshTeleporterLinkHighlight();
    }
  }

  /**
   * Build-mode floor clicks (instead of placing). Does not auto-clear — caller manages lifecycle.
   */
  setBuildFloorPickHandler(
    handler: ((x: number, z: number) => void) | null
  ): void {
    this.buildFloorPickHandler = handler;
    if (handler) {
      this.clearPendingBuildPlace();
      this.clearPlacementPreview();
    }
  }

  isBuildFloorPickActive(): boolean {
    return this.buildFloorPickHandler !== null;
  }

  /**
   * Highlight ordered walk-path tiles while authoring (amber start, cyan mid, violet end).
   * Pass null/empty to clear.
   */
  setSaleDisplayWalkPathPreview(
    tiles: readonly { x: number; z: number }[] | null | undefined
  ): void {
    const list = tiles ?? [];
    while (this.saleDisplayWalkPathPreviewMeshes.length < list.length) {
      const m = new THREE.Mesh(
        this.saleDisplayWalkPathPreviewGeom,
        this.saleDisplayWalkPathPreviewMidMat
      );
      m.rotation.x = -Math.PI / 2;
      m.renderOrder = 4;
      m.userData[SKIP_BLOCK_PICK_AND_BOUNDS] = true;
      m.raycast = () => {};
      this.scene.add(m);
      this.saleDisplayWalkPathPreviewMeshes.push(m);
    }
    for (let i = 0; i < list.length; i++) {
      const m = this.saleDisplayWalkPathPreviewMeshes[i]!;
      const t = list[i]!;
      const isStart = i === 0;
      const isEnd = i === list.length - 1 && list.length > 1;
      m.material = isStart
        ? this.saleDisplayWalkPathPreviewStartMat
        : isEnd
          ? this.saleDisplayWalkPathPreviewEndMat
          : this.saleDisplayWalkPathPreviewMidMat;
      m.position.set(t.x, 0.04, t.z);
      m.visible = true;
    }
    for (let i = list.length; i < this.saleDisplayWalkPathPreviewMeshes.length; i++) {
      this.saleDisplayWalkPathPreviewMeshes[i]!.visible = false;
    }
    this.requestRender(80);
  }

  /**
   * Floor tint for an unsaved in-room teleporter exit tile (build dock). Pass `null` to clear.
   */
  setTeleporterDestinationDraftHighlight(
    dest: { x: number; z: number } | null
  ): void {
    this.teleporterEditDestDraft = dest
      ? {
          x: Math.floor(dest.x),
          z: Math.floor(dest.z),
        }
      : null;
    if (dest) {
      this.tileHighlight.visible = false;
    }
    this.refreshTeleporterLinkHighlight();
    this.requestRender(120);
  }

  /** Offscreen room preview: pick a walkable floor tile from screen coordinates. */
  pickWalkableFloorAtScreen(
    clientX: number,
    clientY: number
  ): { x: number; z: number } | null {
    const dest = this.pickFloor(clientX, clientY);
    if (!dest || !this.tileWalkable(dest)) return null;
    return { x: dest.x, z: dest.y };
  }

  /** Offscreen room preview: show selected Landing Hint without build mode. */
  setPreviewLandingHintHighlight(
    dest: { x: number; z: number } | null
  ): void {
    if (!dest) {
      this.teleporterDraftDestHighlight.visible = false;
    } else {
      this.teleporterDraftDestHighlight.position.set(
        Math.floor(dest.x),
        0.026,
        Math.floor(dest.z)
      );
      this.teleporterDraftDestHighlight.visible = true;
    }
    this.requestRender(120);
  }

  /** Offscreen room preview: mark the room Join Spawn fallback tile. */
  setPreviewJoinSpawnMarker(
    tile: { x: number; z: number; customized?: boolean } | null
  ): void {
    const ring = this.roomEntrySpawnRing;
    if (!tile) {
      ring.visible = false;
      this.requestRender(120);
      return;
    }
    ring.position.set(tile.x, 0.042, tile.z);
    ring.scale.set(1, 1, 1);
    this.roomEntrySpawnRingMat.color.setHex(
      tile.customized ? 0x2dd4bf : 0x6ee7b7
    );
    this.roomEntrySpawnRingMat.opacity = 0.85;
    ring.visible = true;
    this.requestRender(120);
  }

  /** Lesson-mode highlight on the wallet's assigned Tutorial Mine Slot. */
  /**
   * Progress bar over a gold block while it is being mined (same look as the Wilds gather bar).
   * `frac` < 0 shows an indeterminate sliding chunk; `null` hides it.
   */
  setBlockClaimProgressBar(
    state: { x: number; z: number; y: number; frac: number } | null
  ): void {
    this.blockClaimBarState = state;
    this.blockClaimBar.visible = !!state;
    this.requestRender();
  }

  private syncBlockClaimProgressBar(phaseSec: number): boolean {
    const st = this.blockClaimBarState;
    if (!st) return false;
    const meta = this.getPlacedAt(st.x, st.z, st.y);
    const vis = this.blockVisualScale;
    const top =
      st.y * BLOCK_SIZE + (meta ? placedBlockHeight(meta) : BLOCK_SIZE) * vis;
    const bar = this.blockClaimBar;
    bar.position.set(st.x, top + 0.25 + this.pixelToWorldY(10), st.z);
    bar.quaternion.copy(this.camera.quaternion);
    bar.scale.setScalar(this.pixelToWorldY(64) / 0.84);
    const f = st.frac < 0 ? 0.3 : Math.max(0.001, Math.min(1, st.frac));
    this.blockClaimBarFill.scale.x = f;
    this.blockClaimBarFill.position.x =
      st.frac < 0
        ? -0.266 + 0.532 * (0.5 + 0.5 * Math.sin(phaseSec * 4))
        : -0.38 * (1 - f);
    return true;
  }

  setTutorialMineHighlight(tile: { x: number; z: number } | null): void {
    this.tutorialMineHighlightTile = tile
      ? { x: Math.floor(tile.x), z: Math.floor(tile.z) }
      : null;
    if (!tile) {
      this.tutorialMineHighlightRing.visible = false;
    }
    this.syncTutorialMineHighlight(performance.now() * 0.001);
    this.requestRender(120);
  }

  /** First Unlock Pad tile in the current room (Tutorial Path pay target). */
  findFirstUnlockPadTile(): { x: number; z: number } | null {
    return this.listUnlockPadTiles()[0] ?? null;
  }

  /** Every Unlock Pad tile in the current room (floor of each instance). */
  listUnlockPadTiles(): { x: number; z: number }[] {
    const out: { x: number; z: number }[] = [];
    const seen = new Set<string>();
    for (const [k, meta] of this.placedObjects) {
      if (!meta.unlockPad?.instanceId) continue;
      const parts = k.split(",").map(Number);
      if (
        parts.length < 2 ||
        !Number.isFinite(parts[0]) ||
        !Number.isFinite(parts[1])
      ) {
        continue;
      }
      const x = Math.floor(parts[0]!);
      const z = Math.floor(parts[1]!);
      const key = `${x},${z}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ x, z });
    }
    out.sort((a, b) => a.z - b.z || a.x - b.x);
    return out;
  }

  /** Every gold (claimable) block tile in the current room. */
  listClaimableGoldTiles(): { x: number; z: number }[] {
    const out: { x: number; z: number }[] = [];
    const seen = new Set<string>();
    for (const [k, meta] of this.placedObjects) {
      if (!meta.claimable) continue;
      const parts = k.split(",").map(Number);
      if (
        parts.length < 2 ||
        !Number.isFinite(parts[0]) ||
        !Number.isFinite(parts[1])
      ) {
        continue;
      }
      const x = Math.floor(parts[0]!);
      const z = Math.floor(parts[1]!);
      const key = `${x},${z}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ x, z });
    }
    out.sort((a, b) => a.z - b.z || a.x - b.x);
    return out;
  }

  /**
   * Tutorial Path Exit Teleporter tile (authored Hub warps), else legacy Hub door /
   * gate exit fallbacks.
   */
  findTutorialHubExitTile(): { x: number; z: number } | null {
    for (const [k, meta] of this.placedObjects) {
      const tp = meta.teleporter;
      if (!tp || "pending" in tp) continue;
      if (normalizeRoomId(tp.targetRoomId) !== CHAMBER_ROOM_ID) continue;
      const parts = k.split(",").map(Number);
      if (
        parts.length < 2 ||
        !Number.isFinite(parts[0]) ||
        !Number.isFinite(parts[1])
      ) {
        continue;
      }
      return { x: Math.floor(parts[0]!), z: Math.floor(parts[1]!) };
    }
    for (const d of this.doors) {
      if (normalizeRoomId(d.targetRoomId) === CHAMBER_ROOM_ID) {
        return { x: Math.floor(d.x), z: Math.floor(d.z) };
      }
    }
    for (const meta of this.placedObjects.values()) {
      if (!meta.gate) continue;
      return {
        x: Math.floor(meta.gate.exitX),
        z: Math.floor(meta.gate.exitZ),
      };
    }
    return null;
  }

  /**
   * Local Attention Markers over the current tutorial coach targets.
   * Cleared on room change; not synced via the shared Attention Marker store.
   */
  setTutorialAttentionCues(tiles: readonly { x: number; z: number }[]): void {
    const nextKeys = new Set<string>();
    for (const t of tiles) {
      const x = Math.floor(t.x);
      const z = Math.floor(t.z);
      if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
      nextKeys.add(`${x},${z}`);
    }
    for (const [k, group] of this.tutorialAttentionCueGroups) {
      if (nextKeys.has(k)) continue;
      this.scene.remove(group);
      group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const mat = obj.material;
          if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
          else mat.dispose();
        }
      });
      this.tutorialAttentionCueGroups.delete(k);
    }
    for (const key of nextKeys) {
      if (this.tutorialAttentionCueGroups.has(key)) continue;
      const group = makeAttentionMarkerGroup(
        Game.TUTORIAL_ATTENTION_CUE_COLOR
      );
      group.name = "tutorialAttentionCue";
      group.userData.tutorialAttentionCue = true;
      group.userData.tutorialAttentionCueKey = key;
      group.scale.setScalar(1);
      this.tutorialAttentionCueGroups.set(key, group);
      this.scene.add(group);
    }
    this.syncTutorialAttentionCuePose();
    this.requestRender(120);
  }

  /** @deprecated Prefer {@link setTutorialAttentionCues}. */
  setTutorialAttentionCue(tile: { x: number; z: number } | null): void {
    this.setTutorialAttentionCues(tile ? [tile] : []);
  }

  private clearTutorialAttentionCue(): void {
    this.setTutorialAttentionCues([]);
  }

  private syncTutorialAttentionCuePose(): void {
    const lift = attentionMarkerHoverLift(Game.TUTORIAL_ATTENTION_CUE_HOVER);
    const bounce = attentionMarkerBounceOffset(this.doorPulseTime);
    for (const [key, group] of this.tutorialAttentionCueGroups) {
      const [xs, zs] = key.split(",");
      const x = Number(xs);
      const z = Number(zs);
      if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
      const baseY = this.attentionMarkerBaselineY(x, z);
      group.position.set(x, baseY + lift + bounce, z);
    }
  }

  upsertDoor(d: {
    x: number;
    z: number;
    targetRoomId: string;
    spawnX: number;
    spawnZ: number;
  }): void {
    const xi = Math.floor(d.x);
    const zi = Math.floor(d.z);
    const idx = this.doors.findIndex((row) => row.x === xi && row.z === zi);
    const next = {
      x: xi,
      z: zi,
      targetRoomId: d.targetRoomId,
      spawnX: d.spawnX,
      spawnZ: d.spawnZ,
    };
    if (idx >= 0) this.doors[idx] = next;
    else this.doors.push(next);
    this.rebuildDoorKeys();
    this.requestRender(120);
  }

  applyRoomLayoutSnapshot(
    snapshot: {
    roomId: string;
    roomBounds: {
      minX: number;
      maxX: number;
      minZ: number;
      maxZ: number;
    };
    doors?: Array<{
      x: number;
      z: number;
      targetRoomId: string;
      spawnX: number;
      spawnZ: number;
    }>;
    placeRadiusBlocks?: number;
    roomBackgroundHueDeg?: number | null;
    roomBackgroundNeutral?: boolean | null;
    extraFloorTiles?: Array<{ x: number; z: number; colorRgb: number }>;
    baseFloorColorTiles?: Array<{ x: number; z: number; colorRgb: number }>;
    removedBaseFloorTiles?: Array<{ x: number; z: number; colorRgb: number }>;
    obstacles?: Parameters<Game["setObstacles"]>[0];
    signboards?: Parameters<Game["setSignboards"]>[0];
    attentionMarkers?: AttentionMarkerWire[];
    billboards?: Parameters<Game["setBillboards"]>[0];
    voxelTexts?: Parameters<Game["setVoxelTextsForRoom"]>[1];
    joinSpawn?: { x: number; z: number; customized: boolean };
    previewWindow?: CatalogPreviewWindow;
  },
    opts?: { catalogPreview?: boolean; focus?: { x: number; z: number } }
  ): void {
    this.roomLayoutPreviewActive = true;
    const { focus } = opts ?? {};
    const base = snapshot.roomBounds;
    const wide = base.maxX - base.minX > LAYOUT_PREVIEW_FOCUS_TILES * 2;
    const inBase = focus && focus.x >= base.minX && focus.x <= base.maxX && focus.z >= base.minZ && focus.z <= base.maxZ;
    this.layoutPreviewFocus =
      focus && (wide || !inBase)
        ? {
            minX: focus.x - LAYOUT_PREVIEW_FOCUS_TILES,
            maxX: focus.x + LAYOUT_PREVIEW_FOCUS_TILES,
            minZ: focus.z - LAYOUT_PREVIEW_FOCUS_TILES,
            maxZ: focus.z + LAYOUT_PREVIEW_FOCUS_TILES,
          }
        : null;
    // Aim before building, so the right part gets meshed.
    if (focus && this.layoutPreviewFocus) this.setCameraLookAtTarget(focus.x, 0, focus.z, { instant: true });
    this.catalogPreviewActive = opts?.catalogPreview === true;
    if (this.catalogPreviewActive) {
      this.renderer.domElement.style.cursor = "default";
      this.renderer.domElement.style.pointerEvents = "none";
      this.canvasHost.style.pointerEvents = "none";
      // Aim before building, so only one set of chunks is ever meshed.
      const win: CatalogPreviewWindow = snapshot.previewWindow ?? snapshot.roomBounds;
      this.catalogPreviewWindow = win;
      this.setCameraLookAtTarget(
        (win.minX + win.maxX) * 0.5,
        0,
        (win.minZ + win.maxZ) * 0.5,
        { instant: true }
      );
    }
    this.setMapOverviewUnlocked(true);
    this.applyRoomFromWelcome({
      roomId: snapshot.roomId,
      roomBounds: snapshot.roomBounds,
      doors: snapshot.doors ?? [],
      placeRadiusBlocks: Number.isFinite(snapshot.placeRadiusBlocks)
        ? Number(snapshot.placeRadiusBlocks)
        : 5,
      floorFollows: true,
    });
    this.setRoomSceneBackground({
      hueDeg: snapshot.roomBackgroundHueDeg ?? null,
      neutral: snapshot.roomBackgroundNeutral ?? null,
    });
    this.applyWelcomeFloorPayload({
      extraFloorTiles: snapshot.extraFloorTiles ?? [],
      baseFloorColorTiles: snapshot.baseFloorColorTiles ?? [],
      removedBaseFloorTiles: snapshot.removedBaseFloorTiles ?? [],
    });
    this.setObstacles(snapshot.obstacles ?? []);
    this.setSignboards(snapshot.signboards ?? []);
    this.setAttentionMarkers(snapshot.attentionMarkers ?? []);
    this.setBillboards(snapshot.billboards ?? []);
    this.setVoxelTextsForRoom(snapshot.roomId, snapshot.voxelTexts ?? []);
    if (snapshot.joinSpawn) {
      this.setPreviewJoinSpawnMarker(snapshot.joinSpawn);
    }
    if (this.catalogPreviewActive) {
      // Nothing else is competing for the frame: build every block now, not over many.
      while (this.meshBuildQueue.length > 0) {
        this.processMeshBuildBatch(this.meshBuildQueue.length);
      }
    } else {
      this.fitPreviewCameraToRoom();
    }
    this.resize();
  }

  /** Compile the common room materials off-thread, before the first real preview. */
  async warmCatalogPreview(): Promise<void> {
    this.applyRoomLayoutSnapshot(
      {
        roomId: "preview-warmup",
        roomBounds: { minX: 0, maxX: 3, minZ: 0, maxZ: 3 },
        obstacles: [
          { x: 0, z: 0, passable: false },
          { x: 1, z: 0, passable: true },
          { x: 2, z: 0, passable: false, hex: true },
          { x: 3, z: 0, passable: true, hex: true },
        ],
      },
      { catalogPreview: true }
    );
    await this.renderer.compileAsync(this.scene, this.camera);
  }

  /** Copy of the current view, for reuse as a still image. Null before layout. */
  captureStill(): HTMLCanvasElement | null {
    const src = this.renderer.domElement;
    if (src.width < 2 || src.height < 2) return null;
    // The drawing buffer is only readable in the task that rendered it.
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.scene, this.camera);
    const out = document.createElement("canvas");
    out.width = src.width;
    out.height = src.height;
    const ctx = out.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(src, 0, 0);
    return out;
  }

  /** Frame the full room in offscreen layout preview (teleporter destination picker). */
  fitPreviewCameraToRoom(): void {
    const b = this.layoutPreviewFocus ?? this.roomBounds;
    const cx = (b.minX + b.maxX + 1) * 0.5;
    const cz = (b.minZ + b.maxZ + 1) * 0.5;
    this.setCameraLookAtTarget(cx, 0, cz, { instant: true });
    this.applyLayoutPreviewFrustum();
    this.requestRender(120);
  }

  isTeleporterDestPickActive(): boolean {
    return this.teleporterDestPickHandler !== null;
  }

  setClaimBlockHandler(
    handler: ((x: number, z: number, y: number) => void) | null
  ): void {
    this.claimBlockHandler = handler;
  }

  setMineCooldownAttemptHandler(handler: (() => void) | null): void {
    this.mineCooldownAttemptHandler = handler;
  }

  setGateDoubleOpenHandler(
    handler: ((x: number, z: number, y: number) => void) | null
  ): void {
    this.gateDoubleOpenHandler = handler;
    if (!handler) this.pendingGateAdjacentInteract = null;
  }

  /**
   * Walk to a cardinal neighbor of the gate (if needed), then run
   * {@link setGateDoubleOpenHandler} once the local player is in range - same checks as
   * double-click open (ACL, admin, `sendOpenGate`).
   * @returns false if nothing was started (caller may fall back to normal walk).
   */
  queueWalkToGateThenInteract(bx: number, bz: number, by: number): boolean {
    if (this.buildMode || !this.selfMesh || !this.tileClickHandler) return false;
    const meta = this.getPlacedAt(bx, bz, by);
    if (!meta?.gate || !this.gateDoubleOpenHandler) return false;
    if (this.selfWithinGateInteractRange(bx, bz)) {
      this.gateDoubleOpenHandler(bx, bz, by);
      return true;
    }
    const stand = this.findBestAdjacentStandForBlockClaim(bx, bz);
    if (!stand) return false;
    this.pendingGateAdjacentInteract = { bx, bz, by };
    this.gateWalkQueuedFromGame = true;
    const outcome = this.commitResolvedWalkGoal({
      ft: stand,
      layer: 0,
      suppressCantMoveMessage: true,
    });
    this.gateWalkQueuedFromGame = false;
    if (outcome === "failed") {
      this.pendingGateAdjacentInteract = null;
      return false;
    }
    return true;
  }

  setMoveBlockHandler(
    handler:
      | ((fromX: number, fromZ: number, toX: number, toZ: number) => void)
      | null
  ): void {
    this.moveBlockHandler = handler;
  }

  setObstacleSelectHandler(
    handler: ((x: number, z: number, y: number) => void) | null
  ): void {
    this.obstacleSelectHandler = handler;
  }

  setSaleDisplayClickHandler(
    handler: ((wire: SaleDisplayWire) => void) | null
  ): void {
    this.saleDisplayClickHandler = handler;
  }

  getSaleDisplayWire(id: string): SaleDisplayWire | null {
    return this.saleDisplayEntries.get(id)?.wire ?? null;
  }

  /** True when self stands on the Sale Display's buy pad (+Z of the fixture). */
  isSelfOnSaleDisplayBuyPad(wire: SaleDisplayWire): boolean {
    if (!this.selfMesh) return false;
    const stand = this.selfTile();
    return isStandingOnSaleDisplayBuyPad(stand.x, stand.y, wire.x, wire.z);
  }

  /**
   * Bound Sale Display whose buy pad the local player is standing on (teleporter-style Buy
   * intent). Skips unbound / inactive binds.
   */
  getStandingSaleDisplayBuyOffer(): SaleDisplayWire | null {
    if (!this.selfMesh) return null;
    const stand = this.selfTile();
    for (const { wire } of this.saleDisplayEntries.values()) {
      if (!wire.cosmeticSku || wire.bindInactive || !wire.presetId) continue;
      if (isStandingOnSaleDisplayBuyPad(stand.x, stand.y, wire.x, wire.z)) {
        return wire;
      }
    }
    return null;
  }

  /** `null` clears any in-progress long-press; non-null replaces the opener. */
  setSelfQuickEmojiOpener(handler: (() => void) | null): void {
    this.selfQuickEmojiOpener = handler;
    if (!handler) this.clearSelfEmojiTouchSession();
  }

  /** `null` clears any in-progress long-press on another player’s avatar. */
  setOtherPlayerContextOpener(
    handler:
      | ((p: {
          targets: Array<{
            address: string;
            displayName: string;
            challengeOpen?: boolean;
            tagCallOpen?: boolean;
          }>;
          clientX: number;
          clientY: number;
          emoteRowFirst?: boolean;
        }) => void)
      | null
  ): void {
    this.otherPlayerContextOpener = handler;
    if (!handler) this.clearOtherProfileTouchSession();
  }

  /**
   * Open soccer Challenges and Tag Calls in view, for the cards the HUD draws above them.
   * Each anchor clears the avatar and any chat bubble or typing dots over it.
   */
  getGameCalls(): GameCall[] {
    const out: GameCall[] = [];
    if (this.streamBubblesHidden || this.catalogPreviewActive) return out;
    const add = (g: THREE.Group, address: string, isSelf: boolean): void => {
      const soccer = WORLDCUP_ENABLED_CLIENT && g.userData["challengeOpen"] === true;
      const tag = g.userData["tagCallOpen"] === true;
      if (!soccer && !tag) return;
      const p = this.playerCardAnchor(address);
      if (!p) return;
      const snap = this.mosquitoTagSnap;
      out.push({
        kind: tag ? "tag" : "soccer",
        address,
        isSelf,
        party: tag && snap?.caller ? [snap.caller, ...snap.joiners] : [],
        joined: tag && !!snap && listHasTagAddress(snap.joiners, this.selfAddress),
        x: p.x,
        y: p.y,
      });
    };
    for (const [addr, g] of this.others) add(g, addr, false);
    // Last, so your own card paints on top of a neighbour's.
    if (this.selfMesh) add(this.selfMesh, this.selfAddress, true);
    return out;
  }

  /** Canvas-local point over an avatar and any chat bubble or typing dots it has. */
  private overheadScreenPoint(g: THREE.Group, address: string): { x: number; y: number } | null {
    let top = this.avatarIdenticonWorldDiameter();
    for (const entry of [this.chatBubbleByAddress.get(address), this.typingIndicatorByAddress.get(address)]) {
      if (entry) top = Math.max(top, entry.sprite.position.y + entry.sprite.scale.y / 2);
    }
    g.updateWorldMatrix(true, false);
    const wp = g.localToWorld(new THREE.Vector3(0, top, 0));
    return this.getWorldScreenPosition(wp.x, wp.y, wp.z);
  }

  /** The same for a wallet in this room, however it is spaced; null when it is not here. */
  getOverheadScreenPoint(wallet: string): { x: number; y: number } | null {
    if (this.catalogPreviewActive) return null;
    const compact = (a: string): string => a.replace(/\s+/g, "").toUpperCase();
    const want = compact(wallet);
    if (this.selfMesh && compact(this.selfAddress) === want) return this.overheadScreenPoint(this.selfMesh, this.selfAddress);
    for (const [address, g] of this.others) {
      if (g.visible && compact(address) === want) return this.overheadScreenPoint(g, address);
    }
    return null;
  }

  /**
   * Where a card over a player points at, clear of any chat bubble or typing dots, or below their
   * feet. Null when the player is not in view.
   */
  playerCardAnchor(address: string, below = false): { x: number; y: number } | null {
    const g = address === this.selfAddress ? this.selfMesh : this.others.get(address);
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (!g || this.streamBubblesHidden || this.catalogPreviewActive || rect.width < 1 || rect.height < 1) return null;
    let top = below ? 0 : this.avatarIdenticonWorldDiameter();
    if (!below) {
      for (const entry of [this.chatBubbleByAddress.get(address), this.typingIndicatorByAddress.get(address)]) {
        if (entry) top = Math.max(top, entry.sprite.position.y + entry.sprite.scale.y / 2);
      }
    }
    this.camera.updateMatrixWorld();
    this.camera.updateProjectionMatrix();
    g.updateWorldMatrix(true, false);
    const wp = g.localToWorld(new THREE.Vector3(0, top, 0));
    const p = this.getWorldScreenPosition(wp.x, wp.y, wp.z);
    return !p || p.x < 0 || p.x > rect.width || p.y < 0 || p.y > rect.height ? null : p;
  }

  /** Apply the room Mosquito Tag snapshot (Tag Call / Tag Round cues). */
  setMosquitoTag(snap: MosquitoTagWire | null): void {
    this.mosquitoTagSnap = snap;
    this.mosquitoTagSnapRecvAt = performance.now();
    this.syncMosquitoTagVisuals();
    const stungMs = snap?.stungRemainingMs ?? 0;
    this.requestRender(
      snap && (snap.phase !== "idle" || stungMs > 0) ? 400 : 0
    );
  }

  setGateContextOpener(
    handler:
      | ((pick: {
          blockKey: string;
          clientX: number;
          clientY: number;
        }) => void)
      | null
  ): void {
    this.gateContextOpener = handler;
  }

  setWorldTileContextOpener(
    handler:
      | ((p: {
          clientX: number;
          clientY: number;
          mine: { x: number; z: number; y: number } | null;
          walkAt: { clientX: number; clientY: number } | null;
          signboard: {
            id: string;
            x: number;
            z: number;
            message: string;
            createdBy: string;
            createdAt: number;
          } | null;
        }) => void)
      | null
  ): void {
    this.worldTileContextOpener = handler;
  }

  /** Signboard under a screen point (passable block or floor tile), if any. */
  private pickSignboardAtScreen(
    clientX: number,
    clientY: number
  ): {
    id: string;
    x: number;
    z: number;
    message: string;
    createdBy: string;
    createdAt: number;
  } | null {
    return this.signboardUnder(this.pickBlockKey(clientX, clientY, true), clientX, clientY);
  }

  /** Signboard of what was picked, or of the floor tile when nothing stands in front of it. */
  private signboardUnder(blockHit: string | null, clientX: number, clientY: number) {
    if (blockHit) return this.signboardOfBlock(blockHit);
    const floor = this.pickFloor(clientX, clientY);
    return (floor && this.signboards.get(tileKey(floor.x, floor.y))) ?? null;
  }

  /** Signboard a block is drawn as. Signs are kept by floor tile, picks name the block on it. */
  private signboardOfBlock(key: string) {
    const meta = this.placedObjects.get(key);
    if (!meta?.signboardId || meta.claimable || meta.gate) return null;
    const [x, z] = key.split(",").map(Number);
    return this.signboards.get(tileKey(x!, z!)) ?? null;
  }

  /** Same as choosing "Mine" on the world tile context menu (NIM claim UI + server flow). */
  performClaimBlockAtWorld(
    x: number,
    z: number,
    y: number,
    opts?: { claimIntent?: string | null }
  ): void {
    if (!this.claimBlockHandler) return;
    this.reportMovementWatchIntent({
      x,
      z,
      layer: 0,
      reason: "mine",
    });
    this.blockClaimBeginIntent = Game.normalizeBlockClaimIntentSlug(
      opts?.claimIntent ?? null
    );

    const pos = this.getSelfPosition();
    const adjacent = !!(
      pos && isOrthogonallyAdjacentToFloorTile(pos.x, pos.z, x, z)
    );

    if (!adjacent) {
      if (!this.selfMesh || !this.tileClickHandler) {
        this.clearBlockClaimBeginIntent();
        return;
      }
      const stand = this.findBestAdjacentStandForBlockClaim(x, z);
      if (!stand) {
        this.showSelfPlayerActionMessage("I can't move here");
        this.reportMovementWatchIntent({ x, z, layer: 0, reason: "no_path" });
        this.clearBlockClaimBeginIntent();
        return;
      }
      const walk = this.commitResolvedWalkGoal({ ft: stand, layer: 0 });
      if (walk === "failed") {
        this.clearBlockClaimBeginIntent();
        return;
      }
    }

    this.claimBlockHandler(x, z, y);
  }

  /**
   * Slug for `beginBlockClaim.claimIntent` (lowercase `a-z`, digits, underscore; max 48).
   * Invalid input becomes `null` (server omits the field).
   */
  private static normalizeBlockClaimIntentSlug(
    raw: string | null | undefined
  ): string | null {
    if (raw == null) return null;
    const t = String(raw)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, "")
      .slice(0, 48);
    return t || null;
  }

  /** Clears a pending claim intent without sending (e.g. claim UI cancelled). */
  clearBlockClaimBeginIntent(): void {
    this.blockClaimBeginIntent = null;
  }

  /**
   * Returns and clears the slug to send on the next `beginBlockClaim`, if any.
   * Call once when issuing `sendBeginBlockClaim`.
   */
  takeBlockClaimBeginIntent(): string | undefined {
    const v = this.blockClaimBeginIntent;
    this.blockClaimBeginIntent = null;
    return v === null ? undefined : v;
  }

  /** Same as choosing "Walk here" on the world tile context menu. */
  performWalkNavigationAtScreen(clientX: number, clientY: number): void {
    this.tryExecuteWalkNavigationAt(clientX, clientY);
  }

  /** Placement ramp direction 0–3 (also used as gate exit cardinal). */
  getPlacementRampDir(): number {
    return this.placementRampDir;
  }

  private clearSelfEmojiTouchSession(): void {
    if (!this.selfEmojiTouchSession) return;
    clearTimeout(this.selfEmojiTouchSession.timer);
    this.selfEmojiTouchSession = null;
  }

  private clearOtherProfileTouchSession(): void {
    if (!this.otherProfileTouchSession) return;
    clearTimeout(this.otherProfileTouchSession.timer);
    this.otherProfileTouchSession = null;
  }

  setPlaceExtraFloorHandler(
    handler:
      | ((x: number, z: number, colorRgb: number, brushSize?: FloorBrushSize) => void)
      | null
  ): void {
    this.placeExtraFloorHandler = handler;
  }

  /** Arm next floor-expand click to set room entry spawn (cleared after fire or mode exit). */
  setRoomEntrySpawnPickHandler(
    handler: ((x: number, z: number) => void) | null
  ): void {
    this.roomEntrySpawnPickHandler = handler;
  }

  setRemoveExtraFloorHandler(
    handler: ((x: number, z: number) => void) | null
  ): void {
    this.removeExtraFloorHandler = handler;
  }

  setPaintNoWalkFloorHandler(
    handler: ((x: number, z: number, brushSize?: FloorBrushSize) => void) | null
  ): void {
    this.paintNoWalkFloorHandler = handler;
  }

  setClearNoWalkFloorHandler(
    handler: ((x: number, z: number, brushSize?: FloorBrushSize) => void) | null
  ): void {
    this.clearNoWalkFloorHandler = handler;
  }

  getPlacedAt(x: number, z: number, y = 0): BlockStyleProps | null {
    return (
      this.placedObjects.get(blockKey(x, z, y)) ??
      (y === 0 ? this.placedObjects.get(tileKey(x, z)) : undefined) ??
      null
    );
  }

  /** Feet tile has a configured one-way teleporter; use Enter to warp. */
  getStandingTeleporter(): {
    targetRoomId: string;
    targetX: number;
    targetZ: number;
    targetRoomDisplayName?: string;
  } | null {
    if (!this.selfMesh) return null;
    const here = this.selfTile();
    const m = this.topBlockAtTile(here.x, here.y)?.meta ?? null;
    const tp = m?.teleporter;
    if (!tp || ("pending" in tp && tp.pending) || !("targetRoomId" in tp)) {
      return null;
    }
    const tpd = tp as {
      targetRoomId: string;
      targetX: number;
      targetZ: number;
      targetRoomDisplayName?: string;
    };
    const snap = tpd.targetRoomDisplayName?.trim();
    return {
      targetRoomId: tpd.targetRoomId,
      targetX: tpd.targetX,
      targetZ: tpd.targetZ,
      ...(snap ? { targetRoomDisplayName: snap } : {}),
    };
  }

  /**
   * Gate the local player is standing in front of (approach tile opposite exit).
   * Used for the tutorial Unlock Gate intent pill.
   */
  getStandingTutorialGateApproach(): {
    x: number;
    z: number;
    y: number;
  } | null {
    if (!this.selfMesh) return null;
    const here = this.selfTile();
    for (const [k, meta] of this.placedObjects) {
      const g = meta.gate;
      if (!g) continue;
      const parts = k.split(",").map(Number);
      if (parts.length < 2 || !Number.isFinite(parts[0]) || !Number.isFinite(parts[1])) {
        continue;
      }
      const gx = Math.floor(parts[0]!);
      const gz = Math.floor(parts[1]!);
      const gy = Number.isFinite(parts[2]) ? Math.floor(parts[2]!) : 0;
      const approach = gateApproachTile(gx, gz, g.exitX, g.exitZ);
      if (approach.x === here.x && approach.z === here.y) {
        return { x: gx, z: gz, y: gy };
      }
    }
    return null;
  }

  /**
   * Gate the local player is orthogonally adjacent to (any side).
   * Used so tutorial Pay still offers Unlock when standing beside a leftover Gate.
   */
  getAdjacentGate(): {
    x: number;
    z: number;
    y: number;
  } | null {
    if (!this.selfMesh) return null;
    const here = this.selfTile();
    const neighbors: [number, number][] = [
      [here.x + 1, here.y],
      [here.x - 1, here.y],
      [here.x, here.y + 1],
      [here.x, here.y - 1],
    ];
    for (const [x, z] of neighbors) {
      for (const y of [0, 1, 2]) {
        const meta = this.placedObjects.get(blockKey(x, z, y));
        if (!meta?.gate) continue;
        return { x, z, y };
      }
    }
    return null;
  }

  getPlacementBlockStyle(): {
    half: boolean;
    quarter: boolean;
    hex: boolean;
    pyramid: boolean;
    pyramidBaseScale: number;
    hexRadiusScale: number;
    sphere: boolean;
    sphereRadiusScale: number;
    ramp: boolean;
    rampDir: number;
    cubeRotX: number;
    cubeRotY: number;
    cubeRotZ: number;
    colorRgb: number;
    claimable: boolean;
  } {
    const prism = {
      hex: this.placementHex,
      pyramid: this.placementPyramid,
      sphere: this.placementSphere,
      ramp: this.placementRamp,
    };
    return {
      half: this.placementHalf,
      quarter: this.placementQuarter,
      hex: prism.hex,
      pyramid: prism.pyramid,
      pyramidBaseScale: this.placementPyramid
        ? this.placementPyramidBaseScale
        : 1,
      hexRadiusScale: this.placementHex
        ? this.placementHexRadiusScale
        : 1,
      sphere: prism.sphere,
      sphereRadiusScale: this.placementSphere
        ? this.placementSphereRadiusScale
        : 1,
      ramp: prism.ramp,
      rampDir: this.placementRampDir,
      ...cubeRotationForPlainCube(prism, {
        cubeRotX: this.placementCubeRotX,
        cubeRotY: this.placementCubeRotY,
        cubeRotZ: this.placementCubeRotZ,
      }),
      colorRgb: this.placementColorRgb,
      claimable: this.placementClaimable,
    };
  }

  setPlacementBlockStyle(p: {
    half?: boolean;
    quarter?: boolean;
    hex?: boolean;
    pyramid?: boolean;
    pyramidBaseScale?: number;
    hexRadiusScale?: number;
    sphereRadiusScale?: number;
    sphere?: boolean;
    ramp?: boolean;
    rampDir?: number;
    cubeRotX?: number;
    cubeRotY?: number;
    cubeRotZ?: number;
    /** @deprecated */
    cubePitch?: number;
    colorRgb?: number;
    claimable?: boolean;
  }): void {
    if (p.quarter === true) {
      this.placementQuarter = true;
      this.placementHalf = false;
    } else if (p.quarter === false) {
      this.placementQuarter = false;
    }
    if (p.half === true) {
      this.placementHalf = true;
      this.placementQuarter = false;
    } else if (p.half === false && p.quarter !== true) {
      this.placementHalf = false;
    }
    if (p.hex !== undefined) this.placementHex = p.hex;
    if (p.pyramid !== undefined) this.placementPyramid = p.pyramid;
    if (p.sphere !== undefined) this.placementSphere = p.sphere;
    if (p.ramp === true) {
      this.placementRamp = true;
    } else if (p.ramp === false) {
      this.placementRamp = false;
    }
    if (p.rampDir !== undefined) {
      this.placementRampDir = Math.max(0, Math.min(3, Math.floor(p.rampDir)));
    }
    if (p.colorRgb !== undefined) {
      this.placementColorRgb = clampColorRgb(p.colorRgb);
    }
    if (p.claimable !== undefined) {
      this.placementClaimable = p.claimable;
    }
    if (p.pyramidBaseScale !== undefined) {
      this.placementPyramidBaseScale = clampPyramidBaseScale(p.pyramidBaseScale);
    }
    if (p.hexRadiusScale !== undefined) {
      this.placementHexRadiusScale = clampHexRadiusScale(p.hexRadiusScale);
    }
    if (p.sphereRadiusScale !== undefined) {
      this.placementSphereRadiusScale = clampSphereRadiusScale(
        p.sphereRadiusScale
      );
    }
    if (
      p.cubeRotX !== undefined ||
      p.cubeRotY !== undefined ||
      p.cubeRotZ !== undefined ||
      p.cubePitch !== undefined
    ) {
      const rot = normalizeCubeRotation({
        cubeRotX: p.cubeRotX ?? this.placementCubeRotX,
        cubeRotY: p.cubeRotY ?? this.placementCubeRotY,
        cubeRotZ: p.cubeRotZ ?? this.placementCubeRotZ,
        cubePitch: p.cubePitch,
      });
      this.placementCubeRotX = rot.cubeRotX;
      this.placementCubeRotY = rot.cubeRotY;
      this.placementCubeRotZ = rot.cubeRotZ;
      this.placementPreviewStyleSig = "";
      if (this.inspectorPlacementPort) {
        this.inspectorPlacementPort.lastSig = "";
      }
      if (
        this.inspectorPlacementPreviewKind === "attention-marker" ||
        this.inspectorSelectionSpecialDockKind === "attention-marker"
      ) {
        const prev = this.inspectorAttentionMarkerPreview;
        this.inspectorAttentionMarkerPreview = {
          hoverHeight: prev?.hoverHeight ?? 1,
          sizePercent: prev?.sizePercent ?? 100,
          colorRgb: this.placementColorRgb,
        };
        if (this.inspectorSelectionPort) {
          this.inspectorSelectionPort.lastSig = "";
        }
      }
    }
    const prism = normalizeBlockPrismParts({
      hex: this.placementHex,
      pyramid: this.placementPyramid,
      sphere: this.placementSphere,
      ramp: this.placementRamp,
    });
    this.placementHex = prism.hex;
    this.placementPyramid = prism.pyramid;
    this.placementSphere = prism.sphere;
    this.placementRamp = prism.ramp;
    if (!this.placementPyramid) {
      this.placementPyramidBaseScale = 1;
    } else {
      this.placementPyramidBaseScale = clampPyramidBaseScale(
        this.placementPyramidBaseScale
      );
    }
    if (!this.placementHex) {
      this.placementHexRadiusScale = 1;
    } else {
      this.placementHexRadiusScale = clampHexRadiusScale(
        this.placementHexRadiusScale
      );
    }
    if (!this.placementSphere) {
      this.placementSphereRadiusScale = 1;
    } else {
      this.placementSphereRadiusScale = clampSphereRadiusScale(
        this.placementSphereRadiusScale
      );
    }
    if (!isPlainCubeTerrain(prism)) {
      this.placementCubeRotX = 0;
      this.placementCubeRotY = 0;
      this.placementCubeRotZ = 0;
    } else {
      const rot = normalizeCubeRotation({
        cubeRotX: this.placementCubeRotX,
        cubeRotY: this.placementCubeRotY,
        cubeRotZ: this.placementCubeRotZ,
      });
      this.placementCubeRotX = rot.cubeRotX;
      this.placementCubeRotY = rot.cubeRotY;
      this.placementCubeRotZ = rot.cubeRotZ;
    }
    const anchor = this.placementPreviewAnchor;
    if (anchor) {
      this.syncPlacementPreviewAt(anchor.x, anchor.z, anchor.y);
    }
    this.renderInspectorTilePreview("placement");
    if (this.inspectorSelectionSpecialDockKind === "attention-marker") {
      this.renderInspectorTilePreview("selection");
    }
  }

  setSelectedBlockKey(key: string | null): void {
    this.selectedBillboardId = null;
    this.clearSelectedAttentionMarker();
    if (this.selectedBlockKey === key) return;
    this.selectedBlockKey = key;
    this.refreshSelectionOutline();
  }

  clearSelectedBlock(): void {
    this.selectedBlockKey = null;
    this.selectedBillboardId = null;
    this.clearSelectedAttentionMarker();
    this.teleporterEditDestDraft = null;
    this.refreshSelectionOutline();
  }

  getSelectedBillboardId(): string | null {
    return this.selectedBillboardId;
  }

  getBillboardState(id: string): BillboardState | null {
    return this.billboardSpecs.get(id) ?? null;
  }

  getBillboardAt(x: number, z: number): BillboardState | null {
    return this.getBillboardState(this.billboardIdForFloorTile(x, z, 0) ?? "");
  }

  getSelectedBlockTile(): { x: number; z: number; y: number } | null {
    if (this.selectedBillboardId) {
      const spec = this.billboardSpecs.get(this.selectedBillboardId);
      if (spec) {
        return { x: spec.anchorX, z: spec.anchorZ, y: 0 };
      }
    }
    if (!this.selectedBlockKey) return null;
    const [x, z, yRaw] = this.selectedBlockKey.split(",").map(Number);
    const y = Number.isFinite(yRaw) ? Math.max(0, Math.min(2, Math.floor(yRaw ?? 0))) : 0;
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    return { x: x!, z: z!, y };
  }

  private selectBillboard(id: string): void {
    this.selectedBlockKey = null;
    this.clearSelectedAttentionMarker();
    this.selectedBillboardId = id;
    this.refreshSelectionOutline();
  }

  private billboardIdForFloorTile(x: number, z: number, y: number): string | null {
    if (y !== 0) return null;
    for (const b of this.billboardSpecs.values()) {
      const tiles = billboardFootprintTilesXZ(
        b.anchorX,
        b.anchorZ,
        b.orientation,
        b.yawSteps
      );
      if (tiles.some((t) => t.x === x && t.z === z)) return b.id;
    }
    return null;
  }


  setObjectPrefabSaveActive(active: boolean): void {
    this.objectPrefabSaveActive = active;
    if (!active) {
      this.prefabBboxDrag = null;
      this.prefabSaveHoverTile = null;
      this.clearPrefabSaveCapturePreview();
      this.prefabBboxStatsHandler?.(null);
    }
  }

  isObjectPrefabSaveActive(): boolean {
    return this.objectPrefabSaveActive;
  }

  setObjectPrefabPlaceActive(active: boolean): void {
    this.objectPrefabPlaceActive = active;
    if (!active) {
      this.cancelPrefabPlacePreview();
    }
  }

  setPrefabPlacePreviewChangeHandler(handler: (() => void) | null): void {
    this.prefabPlacePreviewChangeHandler = handler;
  }

  isPrefabPlacePreviewArmed(): boolean {
    return this.prefabPlaceArmedAnchor !== null;
  }

  canConfirmArmedPrefabPlace(): boolean {
    if (!this.prefabPlaceArmedAnchor) return false;
    const a = this.prefabPlaceArmedAnchor;
    return this.isPrefabPlaceValidAt(a.x, a.z);
  }

  cancelPrefabPlacePreview(): void {
    const had = this.prefabPlaceArmedAnchor !== null;
    this.prefabPlaceArmedAnchor = null;
    this.prefabPlaceHoverAnchor = null;
    this.prefabPlaceGhostValid = false;
    this.clearBillboardFootprintPreviewTiles();
    this.clearPrefabPlaceMeshGhost();
    this.clearPrefabPlaceSuppressFootprint();
    if (had) this.prefabPlacePreviewChangeHandler?.();
  }

  confirmArmedPrefabPlace(): boolean {
    if (!this.canConfirmArmedPrefabPlace() || !this.prefabPlaceArmedAnchor) {
      return false;
    }
    const a = this.prefabPlaceArmedAnchor;
    this.prefabPlaceHandler?.(a.x, a.z, this.prefabPlaceYawSteps);
    this.cancelPrefabPlacePreview();
    return true;
  }

  /** Drop save/place previews when leaving build (or floor-expand overrides build). */
  private clearObjectPrefabToolVisuals(): void {
    this.setObjectPrefabSaveActive(false);
    this.setObjectPrefabPlaceActive(false);
    this.prefabPlaceDesign = null;
    this.prefabPlaceSnapshot = null;
    this.prefabPlaceSnapshotDesignId = null;
  }

  isObjectPrefabPlaceActive(): boolean {
    return this.objectPrefabPlaceActive;
  }

  setObjectPrefabPlaceDesign(
    design: { id: string; footprintW: number; footprintD: number } | null
  ): void {
    const prevId = this.prefabPlaceDesign?.id ?? null;
    this.prefabPlaceDesign = design;
    this.prefabPlaceYawSteps = 0;
    if (!design) {
      this.prefabPlaceSnapshot = null;
      this.prefabPlaceSnapshotDesignId = null;
      this.clearBillboardFootprintPreviewTiles();
      this.clearPrefabPlaceMeshGhost();
      this.clearPrefabPlaceSuppressFootprint();
      return;
    }
    if (
      prevId !== design.id ||
      !prefabPlaceSnapshotMatchesDesign(
        design.id,
        this.prefabPlaceSnapshotDesignId
      )
    ) {
      this.prefabPlaceSnapshot = null;
      this.prefabPlaceSnapshotDesignId = null;
    }
    this.rebuildPrefabPlaceMeshTemplate();
    this.refreshPrefabPlaceGhostPreview();
  }

  setObjectPrefabPlaceSnapshot(
    snapshot: DesignSnapshotV1 | null,
    forDesignId: string | null = null
  ): void {
    if (
      !shouldApplyPrefabPlaceSnapshot(
        this.prefabPlaceDesign?.id ?? null,
        forDesignId
      )
    ) {
      return;
    }
    this.prefabPlaceSnapshot = snapshot;
    this.prefabPlaceSnapshotDesignId = snapshot ? forDesignId : null;
    this.rebuildPrefabPlaceMeshTemplate();
    this.refreshPrefabPlaceGhostPreview();
  }

  setObjectPrefabPlaceYaw(yawSteps: number): void {
    this.prefabPlaceYawSteps = ((Math.floor(yawSteps) % 4) + 4) % 4;
    this.rebuildPrefabPlaceMeshTemplate();
    this.refreshPrefabPlaceGhostPreview();
  }

  /** `delta` 1 is clockwise as seen from above, like the other rotate buttons; yaw steps count the other way. */
  cycleObjectPrefabPlaceYaw(delta: -1 | 1): void {
    this.setObjectPrefabPlaceYaw(this.prefabPlaceYawSteps - delta);
  }

  getObjectPrefabPlaceYaw(): number {
    return this.prefabPlaceYawSteps;
  }

  setObjectPrefabPlaceHandler(
    handler:
      | ((anchorX: number, anchorZ: number, yawSteps: number) => void)
      | null
  ): void {
    this.prefabPlaceHandler = handler;
  }

  /** The tiles the chosen prefab covers when it is placed here. */
  prefabTilesAt(anchorX: number, anchorZ: number): { x: number; z: number }[] {
    const design = this.prefabPlaceDesign;
    if (!design) return [];
    return footprintTiles(anchorX, anchorZ, design.footprintW, design.footprintD, this.prefabPlaceYawSteps);
  }

  isPrefabPlaceValidAt(anchorX: number, anchorZ: number): boolean {
    if (
      !this.prefabPlaceDesign ||
      !this.prefabPlaceSnapshot ||
      !prefabPlaceSnapshotMatchesDesign(
        this.prefabPlaceDesign.id,
        this.prefabPlaceSnapshotDesignId
      )
    ) {
      return false;
    }
    const tiles = this.prefabTilesAt(anchorX, anchorZ);
    const b = this.walkBounds;
    const self = this.getSelfPosition();
    const radius = this.getPlaceRadiusBlocks();
    for (const { x, z } of tiles) {
      if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) {
        return false;
      }
      if (!this.tileWalkable({ x, y: z })) return false;
      if (this.buildTileRule && !this.buildTileRule.canBuild(x, z)) return false;
      if (this.prefabReplaceRule && !this.prefabReplaceRule.canBuild(x, z)) return false;
      if (self) {
        const dx = self.x - x;
        const dz = self.z - z;
        if (Math.hypot(dx, dz) > radius + 1e-6) return false;
      }
    }
    return tiles.length > 0;
  }

  /** Says why, when something in the area can't be replaced. */
  private tellPrefabRefused(at: { x: number; z: number } | null): void {
    const rule = this.prefabReplaceRule;
    const design = this.prefabPlaceDesign;
    if (!rule || !design || !at) return;
    const { footprintW, footprintD } = design;
    const tile = footprintTiles(at.x, at.z, footprintW, footprintD, this.prefabPlaceYawSteps).find(
      (t) => !rule.canBuild(t.x, t.z)
    );
    if (tile) rule.onRefused(tile.x, tile.z);
  }

  private static usesPrefabPlaceTapConfirm(): boolean {
    return !Game.canShowPointerHoverTiles();
  }

  /**
   * Floor anchor for prefab stamp preview. Uses the y=0 plane only - not block mesh
   * raycasts - so hiding blocks inside the preview footprint cannot shift the anchor
   * (which would flicker as picks alternate with suppression).
   */
  private resolvePrefabPlaceAnchorFromPick(
    clientX: number,
    clientY: number
  ): { x: number; z: number } | null {
    const dest = this.pickFloor(clientX, clientY);
    if (!dest || !this.tileWalkable(dest)) return null;
    return { x: dest.x, z: dest.y };
  }

  private armPrefabPlacePreview(anchorX: number, anchorZ: number): void {
    const ax = Math.floor(anchorX);
    const az = Math.floor(anchorZ);
    const prev = this.prefabPlaceArmedAnchor;
    const same = prev?.x === ax && prev?.z === az;
    this.prefabPlaceArmedAnchor = { x: ax, z: az };
    this.syncPrefabPlaceGhostAtAnchor(ax, az);
    if (!same) this.prefabPlacePreviewChangeHandler?.();
  }

  private refreshPrefabPlaceGhostPreview(): void {
    if (!this.objectPrefabPlaceActive || !this.prefabPlaceDesign) return;
    if (this.prefabPlaceArmedAnchor) {
      this.syncPrefabPlaceGhostAtAnchor(
        this.prefabPlaceArmedAnchor.x,
        this.prefabPlaceArmedAnchor.z
      );
      return;
    }
    if (Game.canShowPointerHoverTiles()) {
      this.syncPrefabPlaceGhostAt(
        this.lastPointerClientPixels.x,
        this.lastPointerClientPixels.y
      );
    }
  }

  /** Prefer last hover anchor so click matches the ghost (re-picking can snap to a neighbor tile). */
  private resolvePrefabPlaceAnchorAtClick(
    clientX: number,
    clientY: number
  ): { x: number; z: number } | null {
    const hover = this.prefabPlaceHoverAnchor;
    if (
      hover &&
      this.prefabPlaceGhostValid &&
      this.isPrefabPlaceValidAt(hover.x, hover.z)
    ) {
      return hover;
    }
    const picked = this.resolvePrefabPlaceAnchorFromPick(clientX, clientY);
    if (!picked || !this.isPrefabPlaceValidAt(picked.x, picked.z)) return null;
    return picked;
  }

  private handlePrefabPlacePointerDown(clientX: number, clientY: number): void {
    const picked = this.resolvePrefabPlaceAnchorFromPick(clientX, clientY);
    if (!picked) {
      this.cancelPrefabPlacePreview();
      return;
    }
    const armed = this.prefabPlaceArmedAnchor;
    if (
      armed &&
      armed.x === picked.x &&
      armed.z === picked.z &&
      this.canConfirmArmedPrefabPlace()
    ) {
      this.confirmArmedPrefabPlace();
      return;
    }
    this.armPrefabPlacePreview(picked.x, picked.z);
    this.tellPrefabRefused(picked);
  }

  private clearPrefabPlaceMeshGhost(): void {
    if (this.prefabPlaceMeshGroup) {
      this.scene.remove(this.prefabPlaceMeshGroup);
      this.prefabPlaceMeshGroup.traverse((child: THREE.Object3D) => {
        disposePlacedBlockGroupContents(child);
      });
      this.prefabPlaceMeshGroup = null;
    }
    this.prefabPlaceMeshTemplateSig = "";
  }

  private clearPrefabPlaceSuppressFootprint(): void {
    this.syncPrefabPlaceSuppressFootprint(null);
    this.syncPrefabReplaceMarks(null);
  }

  /** The prefab puts the same plain block back, so nothing is lost: also the case right after placing it. */
  private prefabPutsBack(key: string, ax: number, az: number): boolean {
    const meta = this.placedObjects.get(key)!;
    if (
      meta.locked || meta.claimable || meta.teleporter || meta.gate ||
      meta.signboardId || meta.unlockPad || meta.saleDisplayId || meta.die
    ) {
      return false;
    }
    const [x, z, y] = key.split(",").map(Number) as [number, number, number];
    const now = `${meta.passable}|${this.placementPreviewStyleSignature(meta)}`;
    return this.prefabPlaceCells.get(`${x - ax},${z - az},${y}`) === now;
  }

  /** Marks each block that the ghost at this spot would take away, and counts them. */
  private syncPrefabReplaceMarks(
    tiles: readonly { x: number; z: number }[] | null
  ): void {
    const corner = tiles?.[0];
    const keys =
      tiles && corner
        ? blocksOnTiles(this.placedObjects, tiles).filter((key) => !this.prefabPutsBack(key, corner.x, corner.z))
        : [];
    this.prefabReplace = null;
    if (!tiles || keys.length === 0) {
      this.prefabReplaceMarks?.show([]);
      return;
    }
    const vis = this.blockVisualScale;
    let top = 0;
    const marks = keys.map((key) => {
      const [x, z, y] = key.split(",").map(Number) as [number, number, number];
      const h = Math.max(0.1, this.obstacleHeight(this.placedObjects.get(key)!) * vis);
      top = Math.max(top, y * BLOCK_SIZE + h);
      return { x, z, y: y * BLOCK_SIZE + h / 2, w: BLOCK_SIZE * vis, h };
    });
    for (const obs of this.prefabPlaceSnapshot?.obstacles ?? []) {
      top = Math.max(top, (Math.floor(obs.y) + 1) * BLOCK_SIZE);
    }
    this.prefabReplaceMarks ??= new PrefabReplaceMarks(this.scene);
    this.prefabReplaceMarks.show(marks);
    const mid = (axis: "x" | "z") => tiles.reduce((sum, t) => sum + t[axis], 0) / tiles.length;
    this.prefabReplace = { count: keys.length, x: mid("x"), y: top + 0.3, z: mid("z") };
  }

  /** For the HUD: the number of blocks a prefab would replace, with the viewport point above its ghost. */
  getPrefabReplaceNote(): { count: number; x: number; y: number } | null {
    const r = this.prefabReplace;
    const at = r && this.getWorldScreenPosition(r.x, r.y, r.z);
    if (!r || !at) return null;
    const rect = this.renderer.domElement.getBoundingClientRect();
    return { count: r.count, x: rect.left + at.x, y: rect.top + at.y };
  }

  /** Hide placed blocks in the stamp footprint while the place preview is visible. */
  private syncPrefabPlaceSuppressFootprint(
    tiles: readonly { x: number; z: number }[] | null
  ): void {
    const sig = tiles
      ? tiles
          .map((t) => `${t.x},${t.z}`)
          .sort()
          .join(";")
      : "";
    if (sig === this.prefabPlaceSuppressFootprintSig) return;
    this.prefabPlaceSuppressFootprintSig = sig;
    this.prefabPlaceSuppressFloorKeys.clear();
    if (tiles) {
      for (const t of tiles) {
        this.prefabPlaceSuppressFloorKeys.add(`${t.x},${t.z}`);
      }
    }
    this.syncBlockMeshes();
  }

  private rebuildPrefabPlaceMeshTemplate(): void {
    const design = this.prefabPlaceDesign;
    const snap = prefabPlaceSnapshotMatchesDesign(
      design?.id,
      this.prefabPlaceSnapshotDesignId
    )
      ? this.prefabPlaceSnapshot
      : null;
    const sig =
      design && snap
        ? prefabPlaceMeshTemplateSignature(
            design.id,
            design.footprintW,
            design.footprintD,
            this.prefabPlaceYawSteps,
            snap.obstacles
          )
        : "";
    if (sig === this.prefabPlaceMeshTemplateSig && this.prefabPlaceMeshGroup) {
      return;
    }
    this.clearPrefabPlaceMeshGhost();
    this.prefabPlaceMeshTemplateSig = sig;
    this.prefabPlaceCells.clear();
    if (!design || !snap || snap.obstacles.length === 0) return;

    const group = new THREE.Group();
    const vis = this.blockVisualScale;
    for (const obs of snap.obstacles) {
      const { dx, dz } = rotateDesignOffset(
        obs.dx,
        obs.dz,
        design.footprintW,
        design.footprintD,
        this.prefabPlaceYawSteps
      );
      const yLevel = Math.max(0, Math.min(2, Math.floor(obs.y)));
      const meta = rotateObstacleProps(obs.props as BlockStyleProps, this.prefabPlaceYawSteps);
      this.prefabPlaceCells.set(
        `${dx},${dz},${yLevel}`,
        `${meta.passable}|${this.placementPreviewStyleSignature(meta)}`
      );
      const h = this.obstacleHeight(meta);
      const mesh = this.makeBlockMesh(meta, {
        ghost: true,
        floorLayer: yLevel,
      });
      mesh.userData.prefabRelDx = dx;
      mesh.userData.prefabRelDz = dz;
      mesh.userData.prefabYWorld =
        yLevel * BLOCK_SIZE + (h * vis) / 2;
      mesh.position.set(0, mesh.userData.prefabYWorld as number, 0);
      group.add(mesh);
    }
    group.renderOrder = 6;
    group.visible = false;
    this.prefabPlaceMeshGroup = group;
    this.scene.add(group);
  }

  private syncPrefabPlaceMeshAt(anchorX: number, anchorZ: number): void {
    if (!this.prefabPlaceMeshGroup) return;
    const ax = Math.floor(anchorX);
    const az = Math.floor(anchorZ);
    this.prefabPlaceMeshGroup.position.set(0, 0, 0);
    for (const child of this.prefabPlaceMeshGroup.children) {
      const rdx = child.userData.prefabRelDx as number | undefined;
      const rdz = child.userData.prefabRelDz as number | undefined;
      const yWorld = child.userData.prefabYWorld as number | undefined;
      if (
        rdx === undefined ||
        rdz === undefined ||
        yWorld === undefined ||
        !Number.isFinite(rdx) ||
        !Number.isFinite(rdz)
      ) {
        continue;
      }
      child.position.set(ax + rdx, yWorld, az + rdz);
    }
    this.prefabPlaceMeshGroup.visible = true;
  }

  private syncPrefabPlaceGhostAtAnchor(anchorX: number, anchorZ: number): void {
    if (!this.objectPrefabPlaceActive || !this.prefabPlaceDesign) {
      this.clearBillboardFootprintPreviewTiles();
      this.clearPrefabPlaceMeshGhost();
      this.clearPrefabPlaceSuppressFootprint();
      return;
    }
    const ax = Math.floor(anchorX);
    const az = Math.floor(anchorZ);
    this.prefabPlaceHoverAnchor = { x: ax, z: az };
    const valid = this.isPrefabPlaceValidAt(ax, az);
    this.prefabPlaceGhostValid = valid;
    const tiles = footprintTiles(
      ax,
      az,
      this.prefabPlaceDesign.footprintW,
      this.prefabPlaceDesign.footprintD,
      this.prefabPlaceYawSteps
    );
    this.syncBillboardFootprintHighlightTiles(tiles, valid);
    this.syncPrefabPlaceSuppressFootprint(tiles);
    this.rebuildPrefabPlaceMeshTemplate();
    this.syncPrefabReplaceMarks(valid ? tiles : null);
    this.syncPrefabPlaceMeshAt(ax, az);
  }

  private syncPrefabPlaceGhostAt(clientX: number, clientY: number): void {
    if (!this.objectPrefabPlaceActive || !this.prefabPlaceDesign) {
      this.clearBillboardFootprintPreviewTiles();
      this.clearPrefabPlaceMeshGhost();
      this.clearPrefabPlaceSuppressFootprint();
      return;
    }
    const picked = this.resolvePrefabPlaceAnchorFromPick(clientX, clientY);
    if (!picked) {
      this.prefabPlaceHoverAnchor = null;
      this.prefabPlaceGhostValid = false;
      this.clearBillboardFootprintPreviewTiles();
      this.clearPrefabPlaceSuppressFootprint();
      if (this.prefabPlaceMeshGroup) this.prefabPlaceMeshGroup.visible = false;
      return;
    }
    this.syncPrefabPlaceGhostAtAnchor(picked.x, picked.z);
  }

  setObjectPrefabBboxCompleteHandler(
    handler: ((bbox: {
      minX: number;
      maxX: number;
      minZ: number;
      maxZ: number;
    }) => void) | null
  ): void {
    this.prefabBboxCompleteHandler = handler;
  }

  setObjectPrefabBboxStatsHandler(
    handler:
      | ((stats: {
          footprintW: number;
          footprintD: number;
          tileCount: number;
          previewDataUrl: string | null;
        } | null) => void)
      | null
  ): void {
    this.prefabBboxStatsHandler = handler;
  }

  /** Mobile preset: fixed square from anchor corner (tap once). */
  tryObjectPrefabPresetAt(clientX: number, clientY: number, size: number): boolean {
    if (!this.objectPrefabSaveActive || !this.buildMode) return false;
    const dest = this.pickFloor(clientX, clientY);
    if (!dest || !this.tileWalkable(dest)) return false;
    const ax = dest.x;
    const az = dest.y;
    const bbox = {
      minX: ax,
      maxX: ax + size - 1,
      minZ: az,
      maxZ: az + size - 1,
    };
    this.syncPrefabBboxOverlay(bbox);
    this.emitPrefabBboxStats(bbox);
    this.prefabBboxCompleteHandler?.(bbox);
    return true;
  }

  clearPrefabSaveCapturePreview(): void {
    for (const m of this.prefabSaveFootprintMeshes) {
      m.visible = false;
    }
    this.clearPrefabSaveMeshGhost();
    this.prefabSaveHoverTile = null;
    if (this.objectPrefabSaveActive) {
      this.tileHighlight.visible = false;
    }
  }

  capturePrefabSnapshotFromBbox(bbox: DesignBbox): DesignSnapshotV1 {
    return captureDesignSnapshot(this.placedObjects, bbox).snapshot;
  }

  getPrefabCaptureThumbnailDataUrl(bbox: DesignBbox): string | null {
    const { w, d } = footprintFromBbox(bbox);
    const { snapshot, obstacleCount } = captureDesignSnapshot(
      this.placedObjects,
      bbox
    );
    if (obstacleCount === 0) return null;
    return this.getPrefabDesignThumbnailDataUrls([
      {
        id: `capture|${bbox.minX}|${bbox.minZ}|${w}|${d}|${obstacleCount}`,
        snapshot,
        footprintW: w,
        footprintD: d,
      },
    ]).get(
      `capture|${bbox.minX}|${bbox.minZ}|${w}|${d}|${obstacleCount}`
    ) ?? null;
  }

  private emitPrefabBboxStats(bbox: DesignBbox): void {
    const { w, d } = footprintFromBbox(bbox);
    this.prefabBboxStatsHandler?.({
      footprintW: w,
      footprintD: d,
      tileCount: w * d,
      previewDataUrl: this.getPrefabCaptureThumbnailDataUrl(bbox),
    });
  }

  /** Matches server `DESIGN_OBJECT_MAX_FOOTPRINT` default. */
  private static readonly PREFAB_SAVE_MAX_FOOTPRINT = 6;

  private clampPrefabSaveBbox(
    startX: number,
    startZ: number,
    curX: number,
    curZ: number
  ): DesignBbox {
    const maxFoot = Game.PREFAB_SAVE_MAX_FOOTPRINT;
    let minX = Math.min(startX, curX);
    let maxX = Math.max(startX, curX);
    let minZ = Math.min(startZ, curZ);
    let maxZ = Math.max(startZ, curZ);
    const w = maxX - minX + 1;
    const d = maxZ - minZ + 1;
    if (w > maxFoot) {
      if (curX >= startX) {
        minX = startX;
        maxX = startX + maxFoot - 1;
      } else {
        maxX = startX;
        minX = startX - maxFoot + 1;
      }
    }
    if (d > maxFoot) {
      if (curZ >= startZ) {
        minZ = startZ;
        maxZ = startZ + maxFoot - 1;
      } else {
        maxZ = startZ;
        minZ = startZ - maxFoot + 1;
      }
    }
    return { minX, maxX, minZ, maxZ };
  }

  private clampPrefabSaveDragCorner(
    startX: number,
    startZ: number,
    curX: number,
    curZ: number
  ): { x: number; z: number } {
    const maxFoot = Game.PREFAB_SAVE_MAX_FOOTPRINT;
    let cx = curX;
    let cz = curZ;
    const dx = cx - startX;
    const dz = cz - startZ;
    if (Math.abs(dx) >= maxFoot) {
      cx = startX + Math.sign(dx) * (maxFoot - 1);
    }
    if (Math.abs(dz) >= maxFoot) {
      cz = startZ + Math.sign(dz) * (maxFoot - 1);
    }
    return { x: cx, z: cz };
  }

  private prefabSaveBboxValid(bbox: DesignBbox): boolean {
    const { w, d } = footprintFromBbox(bbox);
    const maxFoot = Game.PREFAB_SAVE_MAX_FOOTPRINT;
    return w >= 1 && d >= 1 && w <= maxFoot && d <= maxFoot;
  }

  private syncPrefabSaveFootprintTiles(
    tiles: readonly { x: number; z: number }[],
    valid: boolean
  ): void {
    const mat = valid
      ? this.prefabSaveFootprintValidMat
      : this.prefabSaveFootprintInvalidMat;
    while (this.prefabSaveFootprintMeshes.length < tiles.length) {
      const m = new THREE.Mesh(this.billboardFootprintPreviewGeom, mat);
      m.rotation.x = -Math.PI / 2;
      m.renderOrder = 6;
      this.scene.add(m);
      this.prefabSaveFootprintMeshes.push(m);
    }
    for (let i = 0; i < tiles.length; i++) {
      const m = this.prefabSaveFootprintMeshes[i]!;
      const t = tiles[i]!;
      m.material = mat;
      m.position.set(t.x, 0.048, t.z);
      m.visible = true;
    }
    for (let i = tiles.length; i < this.prefabSaveFootprintMeshes.length; i++) {
      this.prefabSaveFootprintMeshes[i]!.visible = false;
    }
  }

  private clearPrefabSaveMeshGhost(): void {
    if (this.prefabSaveMeshGroup) {
      this.scene.remove(this.prefabSaveMeshGroup);
      this.prefabSaveMeshGroup.traverse((child: THREE.Object3D) => {
        disposePlacedBlockGroupContents(child);
      });
      this.prefabSaveMeshGroup = null;
    }
    this.prefabSaveMeshBboxSig = "";
  }

  /** White emissive wash + edge outlines on blocks in the prefab capture selection. */
  private applyPrefabSaveSelectionHighlight(root: THREE.Object3D): void {
    const white = new THREE.Color(0xffffff);
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || !mesh.geometry) return;
      const mats = Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material];
      for (const raw of mats) {
        if (!(raw instanceof THREE.MeshStandardMaterial)) continue;
        raw.emissive.copy(white);
        raw.emissiveIntensity = 0.48;
        raw.color.lerp(white, 0.42);
        raw.transparent = true;
        raw.opacity = 0.9;
        raw.depthWrite = false;
      }
      mesh.renderOrder = 7;
      const edges = new THREE.EdgesGeometry(mesh.geometry, 12);
      const outline = new THREE.LineSegments(edges, this.prefabSaveOutlineMat);
      outline.userData.prefabSaveOutline = true;
      outline.position.copy(mesh.position);
      outline.rotation.copy(mesh.rotation);
      outline.scale.copy(mesh.scale);
      outline.renderOrder = 8;
      mesh.parent?.add(outline);
    });
  }

  private rebuildPrefabSaveMeshFromBbox(bbox: DesignBbox): void {
    const { snapshot, obstacleCount } = captureDesignSnapshot(
      this.placedObjects,
      bbox
    );
    const sig = `${bbox.minX}|${bbox.minZ}|${bbox.maxX}|${bbox.maxZ}|${obstacleCount}`;
    if (sig === this.prefabSaveMeshBboxSig && this.prefabSaveMeshGroup) {
      return;
    }
    this.clearPrefabSaveMeshGhost();
    this.prefabSaveMeshBboxSig = sig;
    if (obstacleCount === 0) return;

    const group = new THREE.Group();
    const vis = this.blockVisualScale;
    const ax = bbox.minX;
    const az = bbox.minZ;
    for (const obs of snapshot.obstacles) {
      const yLevel = Math.max(0, Math.min(2, Math.floor(obs.y)));
      const meta = { ...obs.props } as BlockStyleProps;
      const h = this.obstacleHeight(meta);
      const mesh = this.makeBlockMesh(meta, {
        ghost: true,
        floorLayer: yLevel,
      });
      mesh.position.set(
        ax + obs.dx,
        yLevel * BLOCK_SIZE + (h * vis) / 2,
        az + obs.dz
      );
      group.add(mesh);
    }
    this.applyPrefabSaveSelectionHighlight(group);
    group.renderOrder = 6;
    this.prefabSaveMeshGroup = group;
    this.scene.add(group);
  }

  private syncPrefabSaveCapturePreview(bbox: DesignBbox): void {
    const tiles: { x: number; z: number }[] = [];
    for (let x = bbox.minX; x <= bbox.maxX; x++) {
      for (let z = bbox.minZ; z <= bbox.maxZ; z++) {
        tiles.push({ x, z });
      }
    }
    const valid = tiles.length > 0 && this.prefabSaveBboxValid(bbox);
    this.syncPrefabSaveFootprintTiles(tiles, valid);
    this.rebuildPrefabSaveMeshFromBbox(bbox);
    this.tileHighlight.visible = false;
  }

  private syncPrefabSaveHoverAt(clientX: number, clientY: number): void {
    if (!this.objectPrefabSaveActive || this.prefabBboxDrag) return;
    const dest = this.pickFloor(clientX, clientY);
    if (!dest || !this.tileWalkable(dest)) {
      this.prefabSaveHoverTile = null;
      this.tileHighlight.visible = false;
      if (!this.prefabBboxDrag) {
        for (const m of this.prefabSaveFootprintMeshes) {
          m.visible = false;
        }
      }
      return;
    }
    this.prefabSaveHoverTile = { x: dest.x, z: dest.y };
    this.tileHighlightMat.color.setHex(0x4ade80);
    this.tileHighlight.position.set(dest.x, 0.048, dest.y);
    this.tileHighlight.visible = true;
    const hoverBbox: DesignBbox = {
      minX: dest.x,
      maxX: dest.x,
      minZ: dest.y,
      maxZ: dest.y,
    };
    this.syncPrefabSaveFootprintTiles([{ x: dest.x, z: dest.y }], true);
    this.rebuildPrefabSaveMeshFromBbox(hoverBbox);
  }

  private syncPrefabBboxOverlay(bbox: DesignBbox): void {
    this.syncPrefabSaveCapturePreview(bbox);
  }

  private prefabBboxFromDrag(): DesignBbox | null {
    if (!this.prefabBboxDrag) return null;
    const { startX, startZ, curX, curZ } = this.prefabBboxDrag;
    return this.clampPrefabSaveBbox(startX, startZ, curX, curZ);
  }

  private clearBillboardFootprintPreviewTiles(): void {
    for (const m of this.billboardFootprintPreviewMeshes) {
      m.visible = false;
    }
  }

  private clearFloorBrushPreviewTiles(): void {
    for (const m of this.floorBrushPreviewMeshes) {
      m.visible = false;
    }
  }

  private syncFloorBrushPreviewTiles(
    tiles: readonly { x: number; z: number }[]
  ): void {
    while (this.floorBrushPreviewMeshes.length < tiles.length) {
      const m = new THREE.Mesh(
        this.floorBrushPreviewGeom,
        this.floorBrushPreviewValidMat
      );
      m.rotation.x = -Math.PI / 2;
      m.renderOrder = 3;
      this.scene.add(m);
      this.floorBrushPreviewMeshes.push(m);
    }
    for (let i = 0; i < tiles.length; i++) {
      const m = this.floorBrushPreviewMeshes[i]!;
      const t = tiles[i]!;
      const valid = this.canFloorBrushTargetAt(t.x, t.z);
      m.material = valid
        ? this.floorBrushPreviewValidMat
        : this.floorBrushPreviewInvalidMat;
      m.position.set(t.x, 0.03, t.z);
      m.visible = true;
    }
    for (let i = tiles.length; i < this.floorBrushPreviewMeshes.length; i++) {
      this.floorBrushPreviewMeshes[i]!.visible = false;
    }
  }

  private syncBillboardFootprintHighlightTiles(
    tiles: readonly { x: number; z: number }[],
    valid: boolean
  ): void {
    const mat = valid
      ? this.billboardFootprintPreviewValidMat
      : this.billboardFootprintPreviewInvalidMat;
    while (this.billboardFootprintPreviewMeshes.length < tiles.length) {
      const m = new THREE.Mesh(this.billboardFootprintPreviewGeom, mat);
      m.rotation.x = -Math.PI / 2;
      m.renderOrder = 3;
      this.scene.add(m);
      this.billboardFootprintPreviewMeshes.push(m);
    }
    for (let i = 0; i < tiles.length; i++) {
      const m = this.billboardFootprintPreviewMeshes[i]!;
      const t = tiles[i]!;
      m.material = mat;
      m.position.set(t.x, 0.024, t.z);
      m.visible = true;
    }
    for (let i = tiles.length; i < this.billboardFootprintPreviewMeshes.length; i++) {
      this.billboardFootprintPreviewMeshes[i]!.visible = false;
    }
  }

  private removeBillboardInteractGhost(): void {
    if (!this.billboardInteractGhost) return;
    const root = this.billboardInteractGhost;
    this.scene.remove(root);
    const mesh = root.userData["billboardMesh"] as THREE.Mesh | undefined;
    if (mesh) {
      mesh.geometry.dispose();
      const mat = mesh.material as THREE.MeshBasicMaterial;
      mat.map = null;
      mat.dispose();
    }
    this.billboardInteractGhost = null;
    this.billboardInteractGhostSig = "";
  }

  private clearRepositionBillboardVisualState(): void {
    if (this.repositionBillboardId) {
      this.applyBillboardRepositionVisualDim(false, this.repositionBillboardId);
    }
    this.repositionBillboardId = null;
    this.clearBillboardFootprintPreviewTiles();
    this.removeBillboardInteractGhost();
  }

  private applyBillboardRepositionVisualDim(on: boolean, id: string): void {
    const root = this.billboardRoots.get(id);
    if (!root) return;
    const mesh = root.userData["billboardMesh"] as THREE.Mesh | undefined;
    const mat = mesh?.material as THREE.MeshBasicMaterial | undefined;
    if (!mat) return;
    mat.transparent = true;
    mat.opacity = on ? 0.34 : 1;
    mat.depthWrite = false;
  }

  private isBillboardFootprintFreeForPlace(
    anchorX: number,
    anchorZ: number,
    orientation: "horizontal" | "vertical",
    yawSteps: number
  ): boolean {
    const tiles = billboardFootprintTilesXZ(
      anchorX,
      anchorZ,
      orientation,
      yawSteps
    );
    if (!this.selfMesh) return false;
    const { x: px, z: pz } = this.selfPlace();
    const R = this.placeRadiusBlocks;
    const here = snapFloorTile(px, pz);
    for (const { x, z } of tiles) {
      if (Math.hypot(px - x, pz - z) > R + 1e-6) return false;
      if (
        !isWalkableTile(
          x,
          z,
          this.extraFloorKeys,
          this.roomId,
          this.removedBaseFloorKeys.size > 0
            ? this.removedBaseFloorKeys
            : undefined,
          this.noWalkFloorArg()
        )
      ) {
        return false;
      }
      if (
        !floorWalkableTerrain(
          x,
          z,
          this.placedObjects,
          this.extraFloorKeys,
          this.roomId,
          this.removedBaseFloorKeys.size > 0
            ? this.removedBaseFloorKeys
            : undefined,
          this.noWalkFloorArg()
        )
      ) {
        return false;
      }
      if (this.noBuildTile(x, z)) return false;
      if (here.x === x && here.y === z) return false;
      if (this.nextOpenLevelAt(x, z) !== 0) return false;
      if (this.hasAnyBlockAtTile(x, z)) return false;
      if (this.signboards.has(tileKey(x, z))) return false;
      if (this.billboardIdForFloorTile(x, z, 0)) return false;
    }
    return true;
  }

  private isBillboardFootprintValidForMove(
    anchorX: number,
    anchorZ: number,
    orientation: "horizontal" | "vertical",
    yawSteps: number,
    movingId: string
  ): boolean {
    const spec = this.billboardSpecs.get(movingId);
    if (!spec) return false;
    const oldKeys = new Set(
      billboardFootprintTilesXZ(
        spec.anchorX,
        spec.anchorZ,
        spec.orientation,
        spec.yawSteps
      ).map((t) => `${t.x},${t.z}`)
    );
    const newTiles = billboardFootprintTilesXZ(
      anchorX,
      anchorZ,
      orientation,
      yawSteps
    );
    if (!this.selfMesh) return false;
    const { x: px, z: pz } = this.selfPlace();
    const R = this.placeRadiusBlocks;
    const here = snapFloorTile(px, pz);
    for (const { x, z } of newTiles) {
      if (Math.hypot(px - x, pz - z) > R + 1e-6) return false;
      const ft: FloorTile = { x, y: z };
      if (!this.tileWalkable(ft)) return false;
      if (this.noBuildTile(x, z)) return false;
      if (here.x === x && here.y === z) return false;
      const inOld = oldKeys.has(`${x},${z}`);
      if (!inOld) {
        if (this.nextOpenLevelAt(x, z) !== 0) return false;
        if (this.hasAnyBlockAtTile(x, z)) return false;
      }
      if (this.signboards.has(tileKey(x, z))) return false;
      const other = this.billboardIdForFloorTile(x, z, 0);
      if (other && other !== movingId) return false;
    }
    return true;
  }

  /** The next quarter turn that fits here, so a wall on one side does not block the others. */
  nextFreeBillboardYaw(id: string, delta: 1 | -1): number | null {
    const spec = this.billboardSpecs.get(id);
    if (!spec) return null;
    for (let turns = 1; turns < 4; turns++) {
      const yaw = (spec.yawSteps + delta * turns + 8) % 4;
      if (this.isBillboardFootprintValidForMove(spec.anchorX, spec.anchorZ, spec.orientation, yaw, id)) return yaw;
    }
    return null;
  }

  private resolveBillboardInteractTexture(): THREE.Texture {
    if (this.repositionBillboardId) {
      const root = this.billboardRoots.get(this.repositionBillboardId);
      const mesh = root?.userData["billboardMesh"] as THREE.Mesh | undefined;
      const map = (mesh?.material as THREE.MeshBasicMaterial | undefined)?.map;
      if (map) return map;
    }
    if (this.billboardPlacementKind === PATRONS_BOARD_KIND) return this.patronsBoardFace().texture;
    return this.billboardPreviewPlaceholderTex;
  }

  private syncBillboardInteractGhost(
    anchorX: number,
    anchorZ: number,
    orientation: "horizontal" | "vertical",
    yawSteps: number,
    billboardKind?: string
  ): void {
    const tex = this.resolveBillboardInteractTexture();
    const sig = `${anchorX}|${anchorZ}|${orientation}|${yawSteps}|${tex.uuid}`;
    const spec = {
      anchorX,
      anchorZ,
      orientation,
      yawSteps,
      billboardKind,
    };
    if (
      this.billboardInteractGhost &&
      this.billboardInteractGhostSig === sig
    ) {
      updateBillboardRootPose(this.billboardInteractGhost, spec, BLOCK_SIZE);
      return;
    }
    this.removeBillboardInteractGhost();
    const root = createBillboardRoot(spec, BLOCK_SIZE, tex);
    const mat = root.userData["billboardMat"] as THREE.MeshBasicMaterial;
    mat.opacity = 0.4;
    mat.depthWrite = false;
    mat.needsUpdate = true;
    this.scene.add(root);
    this.billboardInteractGhost = root;
    this.billboardInteractGhostSig = sig;
  }

  private syncBillboardRepositionPreviews(
    clientX: number,
    clientY: number
  ): void {
    const bid = this.repositionBillboardId;
    const spec = bid ? this.billboardSpecs.get(bid) : undefined;
    const from = this.repositionFrom;
    if (!bid || !spec || !from) {
      this.clearBillboardFootprintPreviewTiles();
      this.removeBillboardInteractGhost();
      return;
    }
    const dest = this.pickFloor(clientX, clientY);
    if (!dest) {
      this.clearBillboardFootprintPreviewTiles();
      this.removeBillboardInteractGhost();
      return;
    }
    const nAx = spec.anchorX + (dest.x - from.x);
    const nAz = spec.anchorZ + (dest.y - from.y);
    const previewTiles = billboardFootprintTilesXZ(
      nAx,
      nAz,
      spec.orientation,
      this.repositionDraftYaw
    );
    const ok = this.isBillboardFootprintValidForMove(
      nAx,
      nAz,
      spec.orientation,
      this.repositionDraftYaw,
      bid
    );
    this.syncBillboardFootprintHighlightTiles(previewTiles, ok);
    this.syncBillboardInteractGhost(
      nAx,
      nAz,
      spec.orientation,
      this.repositionDraftYaw,
      spec.billboardKind
    );
    this.tileHighlight.position.set(dest.x, 0.02, dest.y);
    this.tileHighlight.visible = true;
    this.clearPlacementPreview();
  }

  private syncBillboardPlacementPreviews(
    clientX: number,
    clientY: number
  ): void {
    if (!this.selfMesh || !this.placeBlockHandler) {
      this.clearBillboardFootprintPreviewTiles();
      this.removeBillboardInteractGhost();
      return;
    }
    if (this.teleporterDestPickHandler || this.buildFloorPickHandler || this.repositionFrom) {
      this.clearBillboardFootprintPreviewTiles();
      this.removeBillboardInteractGhost();
      return;
    }
    if (this.pickBlockKey(clientX, clientY)) {
      this.clearBillboardFootprintPreviewTiles();
      this.removeBillboardInteractGhost();
      return;
    }
    const dest = this.pickFloor(clientX, clientY);
    if (!dest) {
      this.clearBillboardFootprintPreviewTiles();
      this.removeBillboardInteractGhost();
      return;
    }
    const orient = this.billboardPlacementKind ? "horizontal" : this.billboardPlacementDraft.orientation;
    const yaw = 0;
    const anchorX = dest.x;
    const anchorZ = dest.y;
    const placeTiles = billboardFootprintTilesXZ(anchorX, anchorZ, orient, yaw);
    const ok = this.isBillboardFootprintFreeForPlace(
      anchorX,
      anchorZ,
      orient,
      yaw
    );
    this.syncBillboardFootprintHighlightTiles(placeTiles, ok);
    this.syncBillboardInteractGhost(anchorX, anchorZ, orient, yaw, this.billboardPlacementKind);
    this.tileHighlight.position.set(anchorX, 0.02, anchorZ);
    this.tileHighlight.visible = true;
    this.clearPlacementPreview();
  }

  private patronsBoardFace(): PatronsBoardFace {
    return (this.patronsFace ??= new PatronsBoardFace());
  }

  /** Rolls the names on, only while a Patrons board is in view. */
  private updatePatronsBoards(now: number): void {
    let inView = this.billboardPlacementKind === PATRONS_BOARD_KIND;
    if (!inView) {
      for (const [id, root] of this.billboardRoots) {
        if (this.billboardSpecs.get(id)?.billboardKind !== PATRONS_BOARD_KIND) continue;
        this.patronsBoardView.setFromProjectionMatrix(
          this.patronsBoardMatrix.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse)
        );
        if (this.patronsBoardView.intersectsObject(root.userData["billboardMesh"] as THREE.Mesh)) {
          inView = true;
          break;
        }
      }
    }
    if (inView && this.patronsBoardFace().draw(now)) this.requestRender();
  }

  /** A tap on a Patrons board outside build mode opens the list instead of walking. */
  private patronsBoardAt(clientX: number, clientY: number): boolean {
    if (!this.patronsBoardClickHandler || this.buildMode) return false;
    const id = this.pickBillboardId(clientX, clientY);
    return id !== null && this.billboardSpecs.get(id)?.billboardKind === PATRONS_BOARD_KIND;
  }

  setPatronsBoardClickHandler(fn: (() => void) | null): void {
    this.patronsBoardClickHandler = fn;
  }

  isStandingAtPatronsBoard(): boolean {
    if (!this.selfMesh) return false;
    const at = this.selfTile();
    const id = this.billboardIdForFloorTile(at.x, at.y, 0);
    return id !== null && this.billboardSpecs.get(id)?.billboardKind === PATRONS_BOARD_KIND;
  }

  private pickBillboardId(clientX: number, clientY: number): string | null {
    if (!this.updateNdc(clientX, clientY)) return null;
    this.camera.updateMatrixWorld();
    this.camera.updateProjectionMatrix();
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const roots = [...this.billboardRoots.values()];
    if (roots.length === 0) return null;
    const hits = this.raycaster.intersectObjects(roots, true);
    for (const h of hits) {
      let o: THREE.Object3D | null = h.object;
      while (o) {
        const id = o.userData["billboardId"] as string | undefined;
        if (id) return id;
        o = o.parent;
      }
    }
    return null;
  }

  private pickSaleDisplayId(clientX: number, clientY: number): string | null {
    if (this.saleDisplayEntries.size === 0) return null;
    if (!this.updateNdc(clientX, clientY)) return null;
    this.camera.updateMatrixWorld();
    this.camera.updateProjectionMatrix();
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const roots = [...this.saleDisplayEntries.values()].map((e) => e.group);
    const hits = this.raycaster.intersectObjects(roots, true);
    for (const h of hits) {
      let o: THREE.Object3D | null = h.object;
      while (o) {
        const id = o.userData["saleDisplayId"] as string | undefined;
        if (id) return id;
        o = o.parent;
      }
    }
    return null;
  }

  private billboardSelectionOutlineGeometry(mesh: THREE.Mesh): THREE.BufferGeometry | null {
    mesh.updateMatrixWorld(true);
    const posAttr = mesh.geometry.getAttribute("position") as
      | THREE.BufferAttribute
      | undefined;
    if (!posAttr || posAttr.count < 3) return null;
    const scratch = new THREE.Vector3();
    const corners: THREE.Vector3[] = [];
    const seen = new Set<string>();
    for (let i = 0; i < posAttr.count; i++) {
      scratch.fromBufferAttribute(posAttr, i);
      scratch.applyMatrix4(mesh.matrixWorld);
      const key = `${scratch.x.toFixed(4)},${scratch.y.toFixed(4)},${scratch.z.toFixed(4)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      corners.push(scratch.clone());
      if (corners.length >= 4) break;
    }
    if (corners.length < 3) return null;
    while (corners.length > 4) corners.pop();
    const n = corners.length;
    const positions = new Float32Array(n * 2 * 3);
    let o = 0;
    for (let i = 0; i < n; i++) {
      const a = corners[i]!;
      const b = corners[(i + 1) % n]!;
      positions[o++] = a.x;
      positions[o++] = a.y;
      positions[o++] = a.z;
      positions[o++] = b.x;
      positions[o++] = b.y;
      positions[o++] = b.z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    return geo;
  }

  private refreshSelectionOutline(): void {
    if (!this.buildMode) {
      this.selectionOutline.visible = false;
      this.refreshTeleporterLinkHighlight();
      return;
    }
    if (this.selectedAttentionMarkerKey) {
      const entry = this.attentionMarkers.get(this.selectedAttentionMarkerKey);
      if (!entry) {
        this.selectionOutline.visible = false;
        this.refreshTeleporterLinkHighlight();
        return;
      }
      const padding = 0.08;
      const scale = attentionMarkerScaleFromPercent(entry.data.sizePercent);
      const lift = attentionMarkerHoverLift(entry.data.hoverHeight);
      const foot = BLOCK_SIZE * this.blockVisualScale * Math.max(0.35, scale);
      const height = lift + 1.05 * scale;
      const center = new THREE.Vector3(
        entry.data.x,
        entry.baseY + height / 2,
        entry.data.z
      );
      const size = new THREE.Vector3(
        foot + padding,
        height + padding,
        foot + padding
      );
      const boxGeo = new THREE.BoxGeometry(size.x, size.y, size.z);
      const edges = new THREE.EdgesGeometry(boxGeo);
      boxGeo.dispose();
      const prev = this.selectionOutline.geometry;
      this.selectionOutline.geometry = edges;
      prev.dispose();
      this.selectionOutline.position.copy(center);
      this.selectionOutline.rotation.set(0, 0, 0);
      this.selectionOutline.visible = true;
      this.refreshTeleporterLinkHighlight();
      return;
    }
    if (this.selectedBillboardId) {
      const root = this.billboardRoots.get(this.selectedBillboardId);
      const mesh = root?.userData["billboardMesh"] as THREE.Mesh | undefined;
      if (!mesh) {
        this.selectionOutline.visible = false;
        this.refreshTeleporterLinkHighlight();
        return;
      }
      const geo = this.billboardSelectionOutlineGeometry(mesh);
      if (!geo) {
        this.selectionOutline.visible = false;
        this.refreshTeleporterLinkHighlight();
        return;
      }
      const prev = this.selectionOutline.geometry;
      this.selectionOutline.geometry = geo;
      prev.dispose();
      this.selectionOutline.position.set(0, 0, 0);
      this.selectionOutline.rotation.set(0, 0, 0);
      this.selectionOutline.visible = true;
      this.refreshTeleporterLinkHighlight();
      return;
    }
    if (!this.selectedBlockKey) {
      this.selectionOutline.visible = false;
      this.refreshTeleporterLinkHighlight();
      return;
    }
    const g = this.blockMeshes.get(this.selectedBlockKey);
    const meta = this.placedObjects.get(this.selectedBlockKey);
    const vis = this.blockVisualScale;
    const padding = 0.04;
    let size: THREE.Vector3;
    const center = new THREE.Vector3();
    if (!g) {
      if (!meta) {
        this.selectionOutline.visible = false;
        this.refreshTeleporterLinkHighlight();
        return;
      }
      const parts = this.selectedBlockKey.split(",").map(Number);
      const wx = parts[0]!;
      const wz = parts[1]!;
      const wyLevel = Number.isFinite(parts[2]) ? Math.floor(parts[2]!) : 0;
      if (this.instancedBlockTileKeys.has(this.selectedBlockKey)) {
        if (meta.pyramid) {
          /** Pyramid base can scale past the tile; keep the selection box one tile so it stays predictable. */
          const h = placedBlockHeight(meta);
          center.set(wx, wyLevel * BLOCK_SIZE + (h * vis) / 2, wz);
          const foot = BLOCK_SIZE * vis;
          size = new THREE.Vector3(foot, h * vis, foot);
        } else {
          const box = instancedBlockWorldBounds(
            this.instancedBlockDummy,
            wx,
            wz,
            wyLevel,
            meta,
            vis
          );
          size = box.getSize(new THREE.Vector3());
          box.getCenter(center);
        }
        size.addScalar(padding);
      } else if (meta.teleporter) {
        const pillarH = TERRAIN_TILE_DOOR_MARKER_HEIGHT + 0.01;
        center.set(wx, wyLevel * BLOCK_SIZE + pillarH / 2, wz);
        const foot = BLOCK_SIZE * vis;
        size = new THREE.Vector3(foot + padding, pillarH + padding, foot + padding);
      } else {
        this.selectionOutline.visible = false;
        this.refreshTeleporterLinkHighlight();
        return;
      }
    } else if (meta?.pyramid) {
      const h = this.obstacleHeight(meta);
      center.copy(g.position);
      const foot = BLOCK_SIZE * vis;
      const sy = h * vis + padding;
      size = new THREE.Vector3(foot + padding, sy, foot + padding);
    } else if (g) {
      center.copy(g.position);
      /** Pyramid base can scale past the tile; keep the selection box one tile so it stays predictable. */
      const box = blockGroupWorldBoundsForSelectionOutline(g);
      if (!box) {
        this.selectionOutline.visible = false;
        this.refreshTeleporterLinkHighlight();
        return;
      }
      size = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);
      if (size.x < 1e-6 || size.y < 1e-6 || size.z < 1e-6) {
        this.selectionOutline.visible = false;
        this.refreshTeleporterLinkHighlight();
        return;
      }
      size.x += padding;
      size.y += padding;
      size.z += padding;
    } else {
      this.selectionOutline.visible = false;
      this.refreshTeleporterLinkHighlight();
      return;
    }
    if (size.x < 1e-6 || size.y < 1e-6 || size.z < 1e-6) {
      this.selectionOutline.visible = false;
      this.refreshTeleporterLinkHighlight();
      return;
    }
    const prev = this.selectionOutline.geometry;
    const geo = new THREE.BoxGeometry(size.x, size.y, size.z);
    const edges = new THREE.EdgesGeometry(geo, 50);
    geo.dispose();
    this.selectionOutline.geometry = edges;
    prev.dispose();
    this.selectionOutline.position.copy(center);
    if (
      meta &&
      isPlainCubeTerrain(normalizeBlockPrismParts(meta)) &&
      !meta.pyramid
    ) {
      applyPlainCubeMeshRotation(
        this.selectionOutline.rotation,
        cubeRotationForPlainCube(normalizeBlockPrismParts(meta), meta)
      );
    } else {
      this.selectionOutline.rotation.set(0, 0, 0);
    }
    this.selectionOutline.visible = true;
    this.refreshTeleporterLinkHighlight();
  }

  /** When a teleporter is selected in build mode, tint its in-room exit (saved + unsaved draft). */
  private refreshTeleporterLinkHighlight(): void {
    const hideAll = (): void => {
      this.teleporterLinkHighlight.visible = false;
      this.teleporterDraftDestHighlight.visible = false;
    };
    if (!this.buildMode || !this.selectedBlockKey) {
      hideAll();
      return;
    }
    const draft = this.teleporterEditDestDraft;
    if (draft) {
      this.teleporterDraftDestHighlight.position.set(draft.x, 0.026, draft.z);
      this.teleporterDraftDestHighlight.visible = true;
      this.teleporterLinkHighlight.visible = false;
      return;
    }
    this.teleporterDraftDestHighlight.visible = false;
    const meta = this.placedObjects.get(this.selectedBlockKey);
    const tp = meta?.teleporter;
    if (!tp || ("pending" in tp && tp.pending) || !("targetRoomId" in tp)) {
      this.teleporterLinkHighlight.visible = false;
      return;
    }
    if (normalizeRoomId(tp.targetRoomId) !== normalizeRoomId(this.roomId)) {
      this.teleporterLinkHighlight.visible = false;
      return;
    }
    this.teleporterLinkHighlight.position.set(
      tp.targetX,
      0.024,
      tp.targetZ
    );
    this.teleporterLinkHighlight.visible = true;
  }

  /** False (and says so) for a block the player can't reach: the server would refuse the move. */
  beginReposition(x: number, z: number, yLevel = 0): boolean {
    if (!this.withinBuildReach(x, z)) {
      this.showSelfPlayerActionMessage(t("buildDock.moveTooFar"));
      return false;
    }
    this.clearPlacementPreview();
    this.clearRepositionBillboardVisualState();
    this.repositionAttentionMarker = false;
    this.repositionFrom = { x, y: z };
    const yb = Math.max(0, Math.min(2, Math.floor(yLevel)));
    this.repositionSourceYLevel = yb;
    const gateMeta = this.placedObjects.get(blockKey(x, z, yb));
    if (gateMeta?.gate) {
      const g = gateMeta.gate;
      this.repositionGateHint = {
        fromX: x,
        fromZ: z,
        fromYLevel: yb,
        exitX: g.exitX,
        exitZ: g.exitZ,
        colorRgb: resolveBlockColorRgb(gateMeta),
        rampDir: gateMeta.rampDir & 3,
        quarter: gateMeta.quarter,
        half: gateMeta.half,
        adminAddress: g.adminAddress,
        authorizedAddresses: [...(g.authorizedAddresses ?? [])],
      };
      this.repositionGatePlacedVisualFreeze = {
        exitX: g.exitX,
        exitZ: g.exitZ,
      };
    } else {
      this.repositionGateHint = null;
      this.repositionGatePlacedVisualFreeze = null;
    }
    const bb = this.billboardIdForFloorTile(x, z, 0);
    this.repositionBillboardId = bb;
    if (bb) {
      const spec = this.billboardSpecs.get(bb);
      this.repositionDraftYaw = spec?.yawSteps ?? 0;
      queueMicrotask(() => this.applyBillboardRepositionVisualDim(true, bb));
    }
    this.syncHighlightColor();
    return true;
  }

  cancelReposition(): void {
    this.clearRepositionBillboardVisualState();
    this.repositionFrom = null;
    this.repositionAttentionMarker = false;
    this.repositionGateHint = null;
    this.repositionGatePlacedVisualFreeze = null;
    this.clearPlacementPreview();
    this.syncHighlightColor();
  }

  isRepositioning(): boolean {
    return this.repositionFrom !== null;
  }

  /** Stack level of the block being moved. */
  getRepositionSourceLevel(): number {
    return this.repositionSourceYLevel;
  }

  /**
   * Re-run gate-move neighbor tint and transparent ghost using the last canvas pointer position
   * (e.g. after changing opening direction from the object panel without moving the mouse).
   */
  refreshGateRepositionPreviewsFromStoredPointer(): void {
    this.refreshGateNeighborTileHints(
      this.lastPointerClientPixels.x,
      this.lastPointerClientPixels.y,
      null
    );
  }

  setBillboardPlacementPreviewActive(active: boolean, kind = ""): void {
    this.billboardPlacementPreview = active;
    this.billboardPlacementKind = active ? kind : "";
    if (!active) {
      this.clearBillboardFootprintPreviewTiles();
      this.removeBillboardInteractGhost();
    }
  }

  setTeleporterPlacementPreviewActive(active: boolean): void {
    this.teleporterPlacementPreviewActive = active;
    if (!active) {
      this.clearTeleporterPlacementPreview();
    }
  }

  getBillboardPlacementDraft(): {
    orientation: "horizontal" | "vertical";
    yawSteps: number;
    advertIds: string[];
    intervalSec: number;
    advertId: string;
    liveChartRange: NimBillboardChartRange;
    liveChartFallbackAdvertId: string;
    liveChartRangeCycle: boolean;
    liveChartCycleIntervalSec: number;
    billboardSourceTab: "images" | "other" | "campaign";
    rotationSetId: string;
  } {
    const advertIds = [...this.billboardPlacementDraft.advertIds];
    return {
      orientation: this.billboardPlacementDraft.orientation,
      yawSteps: this.billboardPlacementDraft.yawSteps,
      advertIds,
      intervalSec: this.billboardPlacementDraft.intervalSec,
      advertId:
        advertIds[0] ?? BILLBOARD_ADVERTS_CATALOG[0]?.id ?? "nimiq_bb",
      liveChartRange: this.billboardPlacementDraft.liveChartRange,
      liveChartFallbackAdvertId:
        this.billboardPlacementDraft.liveChartFallbackAdvertId,
      liveChartRangeCycle: this.billboardPlacementDraft.liveChartRangeCycle,
      liveChartCycleIntervalSec:
        this.billboardPlacementDraft.liveChartCycleIntervalSec,
      billboardSourceTab: this.billboardPlacementDraft.billboardSourceTab,
      rotationSetId: this.billboardPlacementDraft.rotationSetId,
    };
  }

  setBillboardPlacementDraft(patch: {
    orientation?: "horizontal" | "vertical";
    yawSteps?: number;
    advertIds?: string[];
    intervalSec?: number;
    advertId?: string;
    liveChartRange?: NimBillboardChartRange;
    liveChartFallbackAdvertId?: string;
    liveChartRangeCycle?: boolean;
    liveChartCycleIntervalSec?: number;
    billboardSourceTab?: "images" | "other" | "campaign";
    rotationSetId?: string;
  }): void {
    let previewPoseChanged = false;
    if (patch.orientation !== undefined) {
      let o = patch.orientation;
      if (BILLBOARD_VERTICAL_PLACEMENT_TEMP_DISABLED && o === "vertical") {
        o = "horizontal";
      }
      this.billboardPlacementDraft.orientation = o;
      previewPoseChanged = true;
    }
    if (patch.yawSteps !== undefined) {
      this.billboardPlacementDraft.yawSteps = Math.max(
        0,
        Math.min(3, Math.floor(patch.yawSteps))
      );
      previewPoseChanged = true;
    }
    if (previewPoseChanged && this.inspectorPlacementPort) {
      this.inspectorPlacementPort.lastSig = "";
      this.renderInspectorTilePreview("placement");
    }
    if (patch.advertIds !== undefined) {
      const cleaned = patch.advertIds
        .map((x) => String(x ?? "").trim())
        .filter((id) => BILLBOARD_ADVERTS_CATALOG.some((a) => a.id === id))
        .slice(0, 8);
      if (cleaned.length > 0) {
        this.billboardPlacementDraft.advertIds = cleaned;
      }
    }
    if (patch.advertId !== undefined && patch.advertIds === undefined) {
      const k = String(patch.advertId ?? "").trim();
      const ok = BILLBOARD_ADVERTS_CATALOG.some((a) => a.id === k);
      this.billboardPlacementDraft.advertIds = [
        ok ? k : (BILLBOARD_ADVERTS_CATALOG[0]?.id ?? "nimiq_bb"),
      ];
    }
    if (patch.intervalSec !== undefined) {
      const s = Math.floor(Number(patch.intervalSec));
      if (Number.isFinite(s)) {
        this.billboardPlacementDraft.intervalSec = Math.max(
          1,
          Math.min(300, s)
        );
      }
    }
    if (patch.liveChartRange !== undefined) {
      const r = patch.liveChartRange;
      this.billboardPlacementDraft.liveChartRange =
        r === "7d" || r === "24h" ? r : "24h";
    }
    if (patch.billboardSourceTab !== undefined) {
      this.billboardPlacementDraft.billboardSourceTab = patch.billboardSourceTab;
    }
    if (patch.rotationSetId !== undefined) {
      this.billboardPlacementDraft.rotationSetId = String(
        patch.rotationSetId ?? ""
      ).trim();
    }
    if (patch.liveChartFallbackAdvertId !== undefined) {
      const k = String(patch.liveChartFallbackAdvertId ?? "").trim();
      this.billboardPlacementDraft.liveChartFallbackAdvertId =
        getBillboardAdvertById(k)?.id ?? DEFAULT_BILLBOARD_CHART_FALLBACK_ADVERT_ID;
    }
    if (patch.liveChartRangeCycle !== undefined) {
      this.billboardPlacementDraft.liveChartRangeCycle = Boolean(
        patch.liveChartRangeCycle
      );
    }
    if (patch.liveChartCycleIntervalSec !== undefined) {
      const s = Math.floor(Number(patch.liveChartCycleIntervalSec));
      if (Number.isFinite(s)) {
        this.billboardPlacementDraft.liveChartCycleIntervalSec = Math.max(
          5,
          Math.min(300, s)
        );
      }
    }
  }

  /** R key (+1 per press) while repositioning a billboard (placement yaw is fixed). */
  cycleBillboardInteractionYaw(delta: 1 | -1): boolean {
    if (!this.buildMode) return false;
    if (this.repositionBillboardId) {
      this.repositionDraftYaw = (this.repositionDraftYaw + delta + 4) % 4;
      this.syncBillboardRepositionPreviews(
        this.lastBillboardPointerClientX,
        this.lastBillboardPointerClientY
      );
      return true;
    }
    return false;
  }

  getRepositioningBillboardId(): string | null {
    return this.repositionBillboardId;
  }

  getBillboardRepositionYaw(): number {
    return this.repositionDraftYaw;
  }

  /**
   * Build mode: M toggles reposition from current selection; second M cancels
   * without sending a move (same as cancel).
   */
  tryToggleRepositionWithKeyboard(): boolean {
    if (!this.buildMode) return false;
    if (this.teleporterDestPickHandler) return false;
    if (this.isRepositioning()) {
      this.cancelReposition();
      return true;
    }
    if (!this.moveBlockHandler) return false;
    const t = this.getSelectedBlockTile();
    if (!t) return false;
    return this.beginReposition(t.x, t.z, t.y);
  }

  setBuildMode(on: boolean): void {
    this.buildMode = on;
    if (on) {
      this.floorExpandMode = false;
      this.noWalkFloorBrushActive = false;
      this.pendingGateAdjacentInteract = null;
    }
    if (!on) {
      this.clearPendingBuildPlace();
      this.clearPlacementPreview();
      this.clearRepositionBillboardVisualState();
      this.repositionFrom = null;
      this.repositionGateHint = null;
      this.repositionGatePlacedVisualFreeze = null;
      this.setBillboardPlacementPreviewActive(false);
      this.clearSelectedBlock();
      this.clearObjectPrefabToolVisuals();
      this.signpostOcclForce = true;
    }
    this.syncAttentionMarkerPickCues();
    this.syncNoWalkFloorCues();
    this.syncSaleDisplayFootVisibility();
    this.syncHighlightColor();
    this.refreshSelectionOutline();
    this.syncPlacementRangeHints();
    this.syncRoomEntrySpawnMarker(performance.now() * 0.001);
    this.requestRender();
  }

  getBuildMode(): boolean {
    return this.buildMode;
  }

  setStreamObserverMode(on: boolean): void {
    if (on === this.streamObserverMode) return;
    this.streamObserverMode = on;
    if (on) {
      this.setBuildMode(false);
      this.setFloorExpandMode(false);
      this.tileHighlight.visible = false;
      this.blockTopHighlight.visible = false;
      this.clearFloorHoverVisuals();
      if (this.selfMesh) {
        this.disposeAvatarGroup(this.selfMesh);
        this.scene.remove(this.selfMesh);
        this.selfMesh = null;
      }
      this.selfTargetPos = null;
    }
    this.syncPlacementRangeHints();
    this.requestRender();
  }

  isStreamObserverMode(): boolean {
    return this.streamObserverMode;
  }

  private tileWithinPlaceRadius(tx: number, tz: number): boolean {
    if (!this.selfMesh || this.placeRadiusBlocks <= 0) return false;
    const { x: px, z: pz } = this.selfPlace();
    const stand = snapFloorTile(px, pz);
    return (
      Math.abs(tx - stand.x) <= this.placeRadiusBlocks &&
      Math.abs(tz - stand.y) <= this.placeRadiusBlocks
    );
  }

  setFloorExpandMode(on: boolean): void {
    this.floorExpandMode = on;
    if (on) {
      this.buildMode = false;
      this.pendingGateAdjacentInteract = null;
      this.clearPendingBuildPlace();
      this.clearPlacementPreview();
      this.clearRepositionBillboardVisualState();
      this.repositionFrom = null;
      this.repositionGateHint = null;
      this.repositionGatePlacedVisualFreeze = null;
      this.setBillboardPlacementPreviewActive(false);
      this.clearObjectPrefabToolVisuals();
    } else {
      this.roomEntrySpawnPickHandler = null;
      this.clearFloorBrushPreviewTiles();
      this.clearFloorHoverVisuals();
      this.setFloorEyedropperActive(false);
      this.setNoWalkFloorBrushActive(false);
    }
    this.syncHighlightColor();
    this.syncPlacementRangeHints();
    this.syncRoomEntrySpawnMarker(performance.now() * 0.001);
    this.syncNoWalkFloorCues();
    this.requestRender();
  }

  getFloorExpandMode(): boolean {
    return this.floorExpandMode;
  }

  setNoWalkFloorBrushActive(active: boolean): void {
    if (this.noWalkFloorBrushActive === active) return;
    this.noWalkFloorBrushActive = active;
    if (active) {
      this.setFloorEyedropperActive(false);
      this.floorBrushPreviewValidMat.color.setHex(0xef4444);
      this.floorHoverPreviewMat.color.setHex(0xef4444);
    } else {
      this.floorBrushPreviewValidMat.color.setHex(this.floorPlacementColorRgb);
      this.floorHoverPreviewMat.color.setHex(this.floorPlacementColorRgb);
    }
    if (this.floorHoverPreviewTiles.length > 0) {
      this.syncFloorHoverColorPreview(this.floorHoverPreviewTiles);
    }
    this.requestRender(80);
  }

  getNoWalkFloorBrushActive(): boolean {
    return this.noWalkFloorBrushActive;
  }

  setFloorPlacementColorRgb(rgb: number): void {
    this.floorPlacementColorRgb = clampColorRgb(rgb);
    if (!this.noWalkFloorBrushActive) {
      this.floorBrushPreviewValidMat.color.setHex(this.floorPlacementColorRgb);
      this.floorHoverPreviewMat.color.setHex(this.floorPlacementColorRgb);
    }
    if (this.floorHoverPreviewTiles.length > 0) {
      this.syncFloorHoverColorPreview(this.floorHoverPreviewTiles);
    }
    this.syncHighlightColor();
    this.requestRender(80);
  }

  setFloorBrushSize(size: FloorBrushSize): void {
    this.floorBrushSize = size;
    this.requestRender(80);
  }

  getFloorBrushSize(): FloorBrushSize {
    return this.floorBrushSize;
  }

  setFloorEyedropperActive(active: boolean): void {
    if (this.floorEyedropperActive === active) return;
    this.floorEyedropperActive = active;
    if (!active) {
      this.floorEyedropperHoverHandler?.(null);
      this.clearFloorBrushPreviewTiles();
      this.clearFloorHoverVisuals();
    }
    this.syncFloorEyedropperCanvasCursor(null);
    this.requestRender(80);
  }

  getFloorEyedropperActive(): boolean {
    return this.floorEyedropperActive;
  }

  setFloorEyedropperHoverHandler(
    fn: ((rgb: number | null) => void) | null
  ): void {
    this.floorEyedropperHoverHandler = fn;
  }

  setFloorEyedropperSampleHandler(fn: ((rgb: number) => void) | null): void {
    this.floorEyedropperSampleHandler = fn;
  }

  /** Stored paint color for a floor tile (ignores door/portal glow). */
  getLogicalFloorPaintColorAt(x: number, z: number): number | null {
    if (!this.isFloorEyedropperSampleTarget(x, z)) return null;
    const k = tileKey(x, z);
    const isExtra = !isBaseTile(x, z, this.roomId);
    if (isExtra) {
      return this.extraFloorColorByKey.get(k) ?? TERRAIN_TILE_EXTRA_COLOR;
    }
    return (
      this.baseFloorColorByKey.get(k) ??
      this.implicitBaseFloorColorRgb(x, z) ??
      TERRAIN_TILE_CORE_COLOR
    );
  }

  /** Colour of any floor tile, also of one nobody can walk on. Null where there is no floor. */
  getFloorColorAt(x: number, z: number): number | null {
    const k = tileKey(x, z);
    if (this.extraFloorKeys.has(k)) return this.extraFloorColorByKey.get(k) ?? TERRAIN_TILE_EXTRA_COLOR;
    if (!isBaseTile(x, z, this.roomId)) return null;
    return this.baseFloorColorByKey.get(k) ?? this.implicitBaseFloorColorRgb(x, z) ?? TERRAIN_TILE_CORE_COLOR;
  }

  private isFloorEyedropperSampleTarget(x: number, z: number): boolean {
    if (this.isFloorRecolorTarget(x, z)) return true;
    const k = tileKey(x, z);
    if (this.extraFloorKeys.has(k)) return true;
    return this.tileWalkable({ x, y: z });
  }

  private syncFloorEyedropperCanvasCursor(
    sampleable: boolean | null
  ): void {
    if (!this.floorExpandMode || !this.floorEyedropperActive) {
      this.renderer.domElement.style.cursor = "pointer";
      return;
    }
    if (sampleable === null) {
      this.renderer.domElement.style.cursor = "crosshair";
      return;
    }
    this.renderer.domElement.style.cursor = sampleable
      ? "crosshair"
      : "not-allowed";
  }

  private syncFloorEyedropperHover(clientX: number, clientY: number): void {
    this.tileHighlight.visible = false;
    this.clearFloorBrushPreviewTiles();
    this.clearFloorHoverVisuals();
    const t = this.pickFloor(clientX, clientY);
    if (!t) {
      this.syncFloorEyedropperCanvasCursor(false);
      this.floorEyedropperHoverHandler?.(null);
      return;
    }
    const rgb = this.getLogicalFloorPaintColorAt(t.x, t.y);
    this.syncFloorEyedropperCanvasCursor(rgb !== null);
    this.floorEyedropperHoverHandler?.(rgb);
  }

  private tryFloorEyedropperSampleOn(dest: FloorTile): boolean {
    if (!this.floorEyedropperActive || this.roomEntrySpawnPickHandler) {
      return false;
    }
    const rgb = this.getLogicalFloorPaintColorAt(dest.x, dest.y);
    if (rgb === null) return true;
    this.setFloorPlacementColorRgb(rgb);
    this.floorEyedropperSampleHandler?.(rgb);
    return true;
  }

  /**
   * Dynamic-room sky: a fixed color, a hue tint, or default water when neither applies.
   */
  setRoomSceneBackground(opts: {
    hueDeg?: number | null;
    neutral?: RoomBackgroundNeutral | null;
  }): void {
    const fixed = roomBackgroundFixedRgb(opts.neutral);
    const hueDeg = opts.hueDeg;
    if (fixed !== null) {
      this.roomSkyColor.setHex(fixed);
    } else if (hueDeg == null || !Number.isFinite(Number(hueDeg))) {
      this.roomSkyColor.setHex(TERRAIN_WATER_COLOR);
    } else {
      const h = (((Number(hueDeg) % 360) + 360) % 360) / 360;
      this.roomSkyColor.setHSL(h, 0.42, 0.11);
    }
    this.syncPhaseInSky(performance.now());
  }

  /** Scene sky: the room colour, or its fade in from the last room's sky. */
  private syncPhaseInSky(nowMs: number): void {
    const mix = this.blockPhaseIn.skyMix(nowMs);
    if (mix === null || mix >= 1) {
      this.scene.background = this.roomSkyColor.clone();
      return;
    }
    this.phaseInSkyColor.lerpColors(
      this.phaseInFromSky,
      this.roomSkyColor,
      mix
    );
    this.scene.background = this.phaseInSkyColor;
  }

  /** The room color as it looks now, whichever way it is stored. */
  getRoomSceneBackgroundRgb(): number {
    return this.roomSkyColor.getHex();
  }

  /** Welcome batch - one floor mesh pass for everything in view. */
  applyWelcomeFloorPayload(opts: {
    extraFloorTiles?: readonly { x: number; z: number; colorRgb?: number }[];
    baseFloorColorTiles?: readonly { x: number; z: number; colorRgb?: number }[];
    removedBaseFloorTiles?: readonly { x: number; z: number }[];
    noWalkFloorTiles?: readonly { x: number; z: number }[];
  }): void {
    this.markMinimapRoomChanged();
    this.extraFloorKeys.clear();
    this.extraFloorColorByKey.clear();
    for (const t of opts.extraFloorTiles ?? []) {
      const k = tileKey(t.x, t.z);
      this.extraFloorKeys.add(k);
      this.extraFloorColorByKey.set(
        k,
        t.colorRgb !== undefined
          ? clampColorRgb(t.colorRgb)
          : TERRAIN_TILE_EXTRA_COLOR
      );
    }
    this.rebuildExtraFloorChunkIndex();
    this.baseFloorColorByKey.clear();
    for (const t of opts.baseFloorColorTiles ?? []) {
      if (t.colorRgb === undefined) continue;
      this.baseFloorColorByKey.set(
        tileKey(t.x, t.z),
        clampColorRgb(t.colorRgb)
      );
    }
    this.removedBaseFloorKeys.clear();
    for (const t of opts.removedBaseFloorTiles ?? []) {
      this.removedBaseFloorKeys.add(tileKey(t.x, t.z));
    }
    this.noWalkFloorKeys.clear();
    for (const t of opts.noWalkFloorTiles ?? []) {
      this.noWalkFloorKeys.add(tileKey(t.x, t.z));
    }
    // Tiles that went while the connection was lost.
    for (const k of [...this.walkableFloorTiles.keys()]) {
      if (!this.shouldShowWalkableFloorAtKey(k)) this.removeWalkableFloorMeshAtKey(k);
    }
    this.syncWalkableFloorMeshes();
    this.floorDataPending = false;
    this.refreshPathLine();
    this.syncPlacementRangeHints();
    this.syncNoWalkFloorCues();
  }

  setExtraFloorTiles(
    tiles: readonly { x: number; z: number; colorRgb?: number }[]
  ): void {
    this.markMinimapRoomChanged();
    this.extraFloorKeys.clear();
    this.extraFloorColorByKey.clear();
    for (const t of tiles) {
      const k = tileKey(t.x, t.z);
      this.extraFloorKeys.add(k);
      this.extraFloorColorByKey.set(
        k,
        t.colorRgb !== undefined
          ? clampColorRgb(t.colorRgb)
          : TERRAIN_TILE_EXTRA_COLOR
      );
    }
    this.rebuildExtraFloorChunkIndex();
    if (roomUsesSpatialInterest(this.roomBounds)) {
      const chunkKeys = interestChunksForTileKeys([
        ...this.extraFloorKeys,
        ...this.baseFloorColorByKey.keys(),
        ...this.removedBaseFloorKeys,
      ]);
      if (chunkKeys.size > 0) {
        this.syncWalkableFloorChunkKeys(chunkKeys);
      }
    } else {
      this.syncWalkableFloorMeshes();
    }
    this.refreshPathLine();
    this.syncPlacementRangeHints();
  }

  /** Incremental extra-floor update (server-synced). */
  applyExtraFloorDelta(
    add: readonly { x: number; z: number; colorRgb?: number }[],
    remove: readonly string[]
  ): void {
    this.markMinimapTilesEdited(add, remove);
    if (!this.spatialStreamRetainLoaded()) {
      for (const k of remove) {
        this.extraFloorKeys.delete(k);
        this.extraFloorColorByKey.delete(k);
      }
    }
    for (const t of add) {
      const k = tileKey(t.x, t.z);
      this.extraFloorKeys.add(k);
      this.extraFloorColorByKey.set(
        k,
        t.colorRgb !== undefined
          ? clampColorRgb(t.colorRgb)
          : TERRAIN_TILE_EXTRA_COLOR
      );
    }
    this.rebuildExtraFloorChunkIndex();
    this.syncWalkableFloorTiles([
      ...remove,
      ...add.map((t) => tileKey(t.x, t.z)),
    ]);
    this.refreshPathLine();
    this.syncPlacementRangeHints();
    this.syncNoWalkFloorCues();
  }

  /** Custom tint on core/base walkable floor (server-synced). */
  setBaseFloorColorTiles(
    tiles: readonly { x: number; z: number; colorRgb?: number }[]
  ): void {
    this.markMinimapRoomChanged();
    this.baseFloorColorByKey.clear();
    for (const t of tiles) {
      const k = tileKey(t.x, t.z);
      if (t.colorRgb === undefined) continue;
      this.baseFloorColorByKey.set(k, clampColorRgb(t.colorRgb));
    }
    if (roomUsesSpatialInterest(this.roomBounds)) {
      const chunkKeys = interestChunksForTileKeys([
        ...this.baseFloorColorByKey.keys(),
      ]);
      if (chunkKeys.size > 0) {
        this.syncWalkableFloorChunkKeys(chunkKeys);
      }
    } else {
      this.syncWalkableFloorMeshes();
    }
  }

  applyBaseFloorColorDelta(
    add: readonly { x: number; z: number; colorRgb?: number }[],
    remove: readonly string[],
    loadChunks?: readonly string[]
  ): void {
    this.markMinimapTilesEdited(add, remove);
    const effectiveRemove = this.spatialStreamRetainLoaded() ? [] : remove;
    for (const k of effectiveRemove) {
      this.baseFloorColorByKey.delete(k);
    }
    for (const t of add) {
      if (t.colorRgb === undefined) continue;
      this.baseFloorColorByKey.set(tileKey(t.x, t.z), clampColorRgb(t.colorRgb));
    }
    if (
      loadChunks &&
      loadChunks.length > 0 &&
      roomUsesSpatialInterest(this.roomBounds)
    ) {
      this.syncWalkableFloorChunkKeys(new Set(loadChunks));
      return;
    }
    this.syncWalkableFloorTiles([
      ...effectiveRemove,
      ...add.map((t) => tileKey(t.x, t.z)),
    ]);
  }

  setRemovedBaseFloorTiles(tiles: readonly { x: number; z: number }[]): void {
    this.markMinimapRoomChanged();
    this.removedBaseFloorKeys.clear();
    for (const t of tiles) {
      this.removedBaseFloorKeys.add(tileKey(t.x, t.z));
    }
    if (roomUsesSpatialInterest(this.roomBounds)) {
      const chunkKeys = interestChunksForTileKeys([
        ...this.removedBaseFloorKeys,
      ]);
      if (chunkKeys.size > 0) {
        this.syncWalkableFloorChunkKeys(chunkKeys);
      }
    } else {
      this.syncWalkableFloorMeshes();
    }
    this.refreshPathLine();
    this.syncPlacementRangeHints();
  }

  applyRemovedBaseFloorDelta(add: readonly string[], remove: readonly string[]): void {
    this.markMinimapTilesEdited(add, remove);
    const effectiveRemove = this.spatialStreamRetainLoaded() ? [] : remove;
    for (const k of effectiveRemove) {
      this.removedBaseFloorKeys.delete(k);
    }
    for (const k of add) {
      this.removedBaseFloorKeys.add(k);
      this.baseFloorColorByKey.delete(k);
      this.noWalkFloorKeys.delete(k);
    }
    this.syncWalkableFloorTiles([...effectiveRemove, ...add]);
    this.refreshPathLine();
    this.syncPlacementRangeHints();
    this.syncNoWalkFloorCues();
  }

  setNoWalkFloorTiles(tiles: readonly { x: number; z: number }[]): void {
    this.noWalkFloorKeys.clear();
    for (const t of tiles) {
      this.noWalkFloorKeys.add(tileKey(t.x, t.z));
    }
    this.refreshPathLine();
    this.syncNoWalkFloorCues();
  }

  /** Incremental No-Walk Floor update (server-synced). Floor mesh/color unchanged. */
  applyNoWalkFloorDelta(add: readonly string[], remove: readonly string[]): void {
    const effectiveRemove = this.spatialStreamRetainLoaded() ? [] : remove;
    for (const k of effectiveRemove) {
      this.noWalkFloorKeys.delete(k);
    }
    for (const k of add) {
      this.noWalkFloorKeys.add(k);
    }
    this.refreshPathLine();
    this.syncNoWalkFloorCues();
  }

  /** Initialize canvas claims from welcome message */
  async setCanvasClaims(claims: readonly { x: number; z: number; address: string }[]): Promise<void> {
    this.canvasClaims.clear();
    const bounds = this.roomBounds;
    
    let filtered = 0;
    for (const claim of claims) {
      // Only render claims within current room bounds
      if (claim.x < bounds.minX || claim.x > bounds.maxX || 
          claim.z < bounds.minZ || claim.z > bounds.maxZ) {
        filtered++;
        continue;
      }
      
      const k = tileKey(claim.x, claim.z);
      this.canvasClaims.set(k, claim.address);
    }
    
    if (filtered > 0) {
    }
    
    // Wait for all identicons to load
    await this.syncCanvasIdenticonMeshesAsync();
  }

  /** Handle a single canvas claim update */
  applyCanvasClaim(x: number, z: number, address: string): void {
    const k = tileKey(x, z);
    
    // Empty address means unclaim the tile
    if (address === "") {
      this.canvasClaims.delete(k);
      // Remove the identicon mesh and properly dispose of all resources
      const oldMesh = this.canvasIdenticonMeshes.get(k);
      if (oldMesh) {
        this.scene.remove(oldMesh);
        oldMesh.geometry.dispose();
        if (oldMesh.material instanceof THREE.Material) {
          // Dispose texture if it exists
          if (oldMesh.material.map) {
            oldMesh.material.map.dispose();
          }
          oldMesh.material.dispose();
        }
        this.canvasIdenticonMeshes.delete(k);
      }
      return;
    }
    
    this.canvasClaims.set(k, address);
    this.syncCanvasIdenticonForTile(x, z, address);
  }

  /** Clear all canvas claims (reset the canvas floor) */
  clearAllCanvasClaims(): void {
    this.canvasClaims.clear();
    this.clearCanvasIdenticons();
  }

  /** Set signboards for the current room */
  setSignboards(
    signboards: readonly {
      id: string;
      x: number;
      z: number;
      message: string;
      createdBy: string;
      createdAt: number;
    }[]
  ): void {
    const prevHoverKey = this.signboardHoverFloorKey;
    this.signboards.clear();
    for (const s of signboards) {
      const k = tileKey(s.x, s.z);
      this.signboards.set(k, { ...s });
    }
    if (!prevHoverKey || !this.signboardHoverHandler) return;
    const hovered = this.signboards.get(prevHoverKey);
    if (hovered) {
      this.signboardHoverActiveId = null;
      this.signboardHoverHandler(hovered);
    } else {
      this.signboardHoverActiveId = null;
      this.signboardHoverFloorKey = null;
      this.signboardHoverHandler(null);
    }
  }

  setAttentionMarkerToolActive(active: boolean): void {
    this.attentionMarkerToolActive = active;
    if (!active) this.clearSelectedAttentionMarker();
    this.syncAttentionMarkerPickCues();
  }

  isAttentionMarkerToolActive(): boolean {
    return this.attentionMarkerToolActive;
  }

  setAttentionMarkerSelectHandler(
    handler: ((x: number, z: number) => void) | null
  ): void {
    this.attentionMarkerSelectHandler = handler;
  }

  getSelectedAttentionMarker(): AttentionMarkerWire | null {
    if (!this.selectedAttentionMarkerKey) return null;
    return this.attentionMarkers.get(this.selectedAttentionMarkerKey)?.data ?? null;
  }

  clearSelectedAttentionMarker(): void {
    if (!this.selectedAttentionMarkerKey) return;
    const prev = this.attentionMarkers.get(this.selectedAttentionMarkerKey);
    if (prev) this.setAttentionMarkerGroupSelected(prev.group, false);
    this.selectedAttentionMarkerKey = null;
    this.refreshSelectionOutline();
    this.syncAttentionMarkerPickCues();
  }

  selectAttentionMarker(x: number, z: number): boolean {
    const k = tileKey(Math.floor(x), Math.floor(z));
    const entry = this.attentionMarkers.get(k);
    if (!entry) return false;
    this.selectedBlockKey = null;
    this.selectedBillboardId = null;
    this.teleporterEditDestDraft = null;
    if (this.selectedAttentionMarkerKey && this.selectedAttentionMarkerKey !== k) {
      const prev = this.attentionMarkers.get(this.selectedAttentionMarkerKey);
      if (prev) this.setAttentionMarkerGroupSelected(prev.group, false);
    }
    this.selectedAttentionMarkerKey = k;
    this.setAttentionMarkerGroupSelected(entry.group, true);
    this.refreshSelectionOutline();
    this.syncAttentionMarkerPickCues();
    return true;
  }

  private setAttentionMarkerGroupSelected(
    group: THREE.Group,
    selected: boolean
  ): void {
    group.traverse((obj: THREE.Object3D) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const m = obj.material;
      if (Array.isArray(m)) return;
      if (m instanceof THREE.MeshStandardMaterial) {
        m.emissiveIntensity = selected ? 1.35 : 0.85;
      } else if (m instanceof THREE.MeshBasicMaterial) {
        m.opacity = selected ? 0.45 : 0.28;
      }
    });
  }

  getAttentionMarkerAt(x: number, z: number): AttentionMarkerWire | null {
    return this.attentionMarkers.get(tileKey(x, z))?.data ?? null;
  }

  listAttentionMarkers(): AttentionMarkerWire[] {
    return [...this.attentionMarkers.values()].map((e) => ({ ...e.data }));
  }

  setAttentionMarkers(markers: readonly AttentionMarkerWire[]): void {
    const selectedKey = this.selectedAttentionMarkerKey;
    const nextKeys = new Set(
      markers.map((m) => tileKey(Math.floor(m.x), Math.floor(m.z)))
    );
    for (const [k, entry] of this.attentionMarkers) {
      if (nextKeys.has(k)) continue;
      this.scene.remove(entry.group);
      entry.group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const mat = obj.material;
          if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
          else mat.dispose();
        }
      });
      this.attentionMarkers.delete(k);
    }
    for (const raw of markers) {
      const x = Math.floor(raw.x);
      const z = Math.floor(raw.z);
      const k = tileKey(x, z);
      const data: AttentionMarkerWire = {
        x,
        z,
        hoverHeight: Math.max(0, Math.min(3, Math.floor(raw.hoverHeight ?? 1))),
        sizePercent: clampAttentionMarkerSizePercent(
          raw.sizePercent ?? 100
        ),
        colorRgb: (raw.colorRgb >>> 0) & 0xffffff,
      };
      const existing = this.attentionMarkers.get(k);
      if (existing) {
        existing.data = data;
        tintAttentionMarkerGroup(existing.group, data.colorRgb);
        const scale = attentionMarkerScaleFromPercent(data.sizePercent);
        existing.group.scale.setScalar(scale);
        existing.baseY = this.attentionMarkerBaselineY(x, z);
        this.setAttentionMarkerGroupSelected(
          existing.group,
          selectedKey === k
        );
        continue;
      }
      const group = makeAttentionMarkerGroup(data.colorRgb);
      group.scale.setScalar(attentionMarkerScaleFromPercent(data.sizePercent));
      const baseY = this.attentionMarkerBaselineY(x, z);
      group.position.set(x, baseY + attentionMarkerHoverLift(data.hoverHeight), z);
      this.scene.add(group);
      this.attentionMarkers.set(k, { data, group, baseY });
      if (selectedKey === k) {
        this.setAttentionMarkerGroupSelected(group, true);
      }
    }
    if (selectedKey && !this.attentionMarkers.has(selectedKey)) {
      this.selectedAttentionMarkerKey = null;
    }
    this.syncAttentionMarkerPickCues();
  }

  /** Soft floor tints under marked tiles while the Attention Marker tool is active. */
  private syncAttentionMarkerPickCues(): void {
    if (
      !this.buildMode ||
      !this.attentionMarkerToolActive ||
      !this.attentionMarkerPickCueGeom ||
      !this.attentionMarkerPickCueMat ||
      !this.attentionMarkerPickCueSelectedMat
    ) {
      this.clearAttentionMarkerPickCues();
      return;
    }
    const nextKeys = new Set(this.attentionMarkers.keys());
    for (const [k, mesh] of this.attentionMarkerPickCueMeshes) {
      if (nextKeys.has(k)) continue;
      this.scene.remove(mesh);
      this.attentionMarkerPickCueMeshes.delete(k);
    }
    for (const [k, entry] of this.attentionMarkers) {
      let mesh = this.attentionMarkerPickCueMeshes.get(k);
      if (!mesh) {
        mesh = new THREE.Mesh(
          this.attentionMarkerPickCueGeom,
          this.attentionMarkerPickCueMat
        );
        mesh.rotation.x = -Math.PI / 2;
        mesh.renderOrder = 5;
        mesh.userData.skipBlockPickAndBounds = true;
        this.scene.add(mesh);
        this.attentionMarkerPickCueMeshes.set(k, mesh);
      }
      const selected = k === this.selectedAttentionMarkerKey;
      mesh.material = selected
        ? this.attentionMarkerPickCueSelectedMat
        : this.attentionMarkerPickCueMat;
      mesh.position.set(entry.data.x, 0.046, entry.data.z);
      mesh.visible = true;
    }
    this.requestRender();
  }

  private clearAttentionMarkerPickCues(): void {
    for (const [, mesh] of this.attentionMarkerPickCueMeshes) {
      this.scene.remove(mesh);
    }
    this.attentionMarkerPickCueMeshes.clear();
  }

  /** Red X cues on No-Walk tiles while floor expand mode is open. */
  private syncNoWalkFloorCues(): void {
    if (!this.floorExpandMode || !this.noWalkFloorCueRes) {
      this.clearNoWalkFloorCues();
      return;
    }
    const nextKeys = new Set<string>();
    for (const k of this.noWalkFloorKeys) {
      if (this.shouldShowWalkableFloorAtKey(k)) nextKeys.add(k);
    }
    for (const [k, group] of this.noWalkFloorCueMeshes) {
      if (nextKeys.has(k)) continue;
      this.scene.remove(group);
      this.noWalkFloorCueMeshes.delete(k);
    }
    for (const k of nextKeys) {
      const [x, z] = k.split(",").map(Number);
      if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
      let group = this.noWalkFloorCueMeshes.get(k);
      if (!group) {
        group = makeNoWalkFloorCueGroup(this.noWalkFloorCueRes);
        this.scene.add(group);
        this.noWalkFloorCueMeshes.set(k, group);
      }
      group.position.set(x, NO_WALK_FLOOR_CUE_Y, z);
      group.visible = true;
    }
    this.requestRender();
  }

  private clearNoWalkFloorCues(): void {
    for (const [, group] of this.noWalkFloorCueMeshes) {
      this.scene.remove(group);
    }
    this.noWalkFloorCueMeshes.clear();
  }

  /**
   * Tile under the pointer that already has an Attention Marker.
   * Prefer floor pick so tall markers stay selectable without hitting the mesh.
   */
  private pickAttentionMarkerTile(
    clientX: number,
    clientY: number
  ): { x: number; z: number } | null {
    const placeT = this.tryBuildPlacementFloorTile(clientX, clientY);
    if (placeT) {
      const k = tileKey(placeT.x, placeT.z);
      if (this.attentionMarkers.has(k)) {
        return { x: placeT.x, z: placeT.z };
      }
    }
    const blockHit = this.pickBlockKey(clientX, clientY);
    if (blockHit) {
      const [bx, bz] = blockHit.split(",").map(Number);
      if (Number.isFinite(bx) && Number.isFinite(bz)) {
        const k = tileKey(bx!, bz!);
        if (this.attentionMarkers.has(k)) {
          return { x: bx!, z: bz! };
        }
      }
    }
    const floor = this.pickFloor(clientX, clientY);
    if (floor) {
      const k = tileKey(floor.x, floor.y);
      if (this.attentionMarkers.has(k)) {
        return { x: floor.x, z: floor.y };
      }
    }
    return null;
  }

  isRepositioningAttentionMarker(): boolean {
    return this.repositionAttentionMarker && this.repositionFrom !== null;
  }

  beginAttentionMarkerReposition(x: number, z: number): void {
    this.clearPlacementPreview();
    this.clearRepositionBillboardVisualState();
    this.repositionFrom = { x, y: z };
    this.repositionSourceYLevel = 0;
    this.repositionGateHint = null;
    this.repositionGatePlacedVisualFreeze = null;
    this.repositionBillboardId = null;
    this.repositionAttentionMarker = true;
    this.selectAttentionMarker(x, z);
    this.syncHighlightColor();
  }

  private attentionMarkerBaselineY(x: number, z: number): number {
    let top = 0;
    for (let y = 0; y <= 2; y++) {
      const meta = this.getPlacedAt(x, z, y);
      if (!meta) continue;
      top = Math.max(
        top,
        y * BLOCK_SIZE + this.obstacleHeight(meta) * this.blockVisualScale
      );
    }
    return top;
  }

  private updateAttentionMarkerMotion(): void {
    const t = this.doorPulseTime;
    for (const entry of this.attentionMarkers.values()) {
      const baseY = this.attentionMarkerBaselineY(entry.data.x, entry.data.z);
      entry.baseY = baseY;
      const lift = attentionMarkerHoverLift(entry.data.hoverHeight);
      const bounce = attentionMarkerBounceOffset(t);
      entry.group.position.set(
        entry.data.x,
        baseY + lift + bounce,
        entry.data.z
      );
    }
    this.syncTutorialAttentionCuePose();
  }

  setSignboardHoverHandler(
    handler:
      | ((signboard: {
          id: string;
          x: number;
          z: number;
          message: string;
          createdBy: string;
          createdAt: number;
        } | null) => void)
      | null
  ): void {
    if (!handler) {
      this.signboardHoverHandler = null;
      this.signboardHoverFloorKey = null;
      this.signboardHoverActiveId = null;
      return;
    }
    this.signboardHoverHandler = (signboard) => {
      const nextId = signboard?.id ?? null;
      if (nextId === this.signboardHoverActiveId) return;
      this.signboardHoverActiveId = nextId;
      this.signboardHoverFloorKey = signboard
        ? tileKey(signboard.x, signboard.z)
        : null;
      handler(signboard);
    };
  }

  private rebuildBillboardFootprintFloorKeys(): void {
    this.billboardFootprintFloorKeys.clear();
    for (const b of this.billboardSpecs.values()) {
      for (const t of billboardFootprintTilesXZ(
        b.anchorX,
        b.anchorZ,
        b.orientation,
        b.yawSteps
      )) {
        this.billboardFootprintFloorKeys.add(`${t.x},${t.z}`);
      }
    }
  }

  /**
   * Server keeps passable purple half-slabs under billboards for occupancy only.
   * They must never be meshed (including in build mode). Welcome applies obstacles
   * before billboards, so already-built slab meshes need an explicit remesh pass
   * when the footprint set changes.
   */
  private syncBillboardFootprintSlabMeshes(
    previousFloorKeys: ReadonlySet<string>
  ): void {
    const floorKeys = new Set<string>(previousFloorKeys);
    for (const k of this.billboardFootprintFloorKeys) floorKeys.add(k);
    if (floorKeys.size === 0) return;
    const remeshKeys = new Set<string>();
    for (const floor of floorKeys) {
      const comma = floor.indexOf(",");
      if (comma < 0) continue;
      const x = Number(floor.slice(0, comma));
      const z = Number(floor.slice(comma + 1));
      if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
      remeshKeys.add(blockKey(x, z, 0));
    }
    if (remeshKeys.size > 0) this.syncBlockMeshesForKeys(remeshKeys);
  }

  setBillboards(
    billboards: readonly BillboardState[],
    opts?: { refreshRotationContent?: boolean; keepIfSame?: boolean }
  ): void {
    const refreshRotation = opts?.refreshRotationContent !== false;
    // Building one again blanks it until its picture is there.
    const wire = refreshRotation ? JSON.stringify(billboards) : "";
    if (opts?.keepIfSame && wire === this.billboardsWire) return;
    this.billboardsWire = wire;
    this.billboardSyncGen++;
    const gen = this.billboardSyncGen;
    const prevSelectedBb = this.selectedBillboardId;
    const prevFootprintFloorKeys = new Set(this.billboardFootprintFloorKeys);
    const prevSpecs = refreshRotation
      ? null
      : new Map(this.billboardSpecs);
    for (const t of this.billboardTimers.values()) {
      clearInterval(t);
    }
    this.billboardTimers.clear();
    for (const root of this.billboardRoots.values()) {
      this.scene.remove(root);
      disposeBillboardRoot(root);
    }
    this.billboardRoots.clear();
    this.billboardSpecs.clear();
    for (const raw of billboards) {
      let merged = raw;
      if (!refreshRotation && String(raw.rotationSetId ?? "").trim()) {
        const prev = prevSpecs?.get(raw.id);
        if (prev?.rotationSetId) {
          merged = {
            ...raw,
            slides: prev.slides,
            intervalMs: prev.intervalMs,
            slideDurationsMs: prev.slideDurationsMs,
            slideVisitNames: prev.slideVisitNames,
            slideVisitUrls: prev.slideVisitUrls,
            slideMiniappTargetUrls: prev.slideMiniappTargetUrls,
            slideCampaignIds: prev.slideCampaignIds,
            advertIds: prev.advertIds,
            advertId: prev.advertId,
            visitName: prev.visitName,
            visitUrl: prev.visitUrl,
            miniappTargetUrl: prev.miniappTargetUrl,
            slideshowEpochMs: prev.slideshowEpochMs,
            rotationRevision: prev.rotationRevision,
          };
        }
      }
      const rawIds = merged.advertIds;
      let advertIds: string[] | undefined;
      if (Array.isArray(rawIds) && rawIds.length > 0) {
        advertIds = rawIds
          .map((x) => String(x ?? "").trim())
          .filter(Boolean)
          .slice(0, 8);
      }
      if (!advertIds?.length && merged.advertId) {
        advertIds = [String(merged.advertId).trim()].filter(Boolean);
      }
      const se = Number(merged.slideshowEpochMs);
      const lcRaw = merged.liveChart as
        | {
            range?: string;
            fallbackAdvertId?: string;
            rangeCycle?: boolean;
            cycleIntervalSec?: number;
          }
        | undefined;
      let liveChart: BillboardState["liveChart"];
      if (
        lcRaw &&
        typeof lcRaw === "object" &&
        (lcRaw.range === "24h" ||
          lcRaw.range === "7d" ||
          lcRaw.range === "60m" ||
          lcRaw.range === "1h")
      ) {
        const fb = String(lcRaw.fallbackAdvertId ?? "").trim();
        const rng = lcRaw.range;
        const rangeCycle = lcRaw.rangeCycle === true;
        const cycleIntervalSec = rangeCycle
          ? Math.max(
              5,
              Math.min(
                300,
                Math.floor(Number(lcRaw.cycleIntervalSec)) || 20
              )
            )
          : undefined;
        liveChart = {
          range: rng === "7d" ? "7d" : "24h",
          fallbackAdvertId: getBillboardAdvertById(fb)
            ? fb
            : DEFAULT_BILLBOARD_CHART_FALLBACK_ADVERT_ID,
          ...(rangeCycle ? { rangeCycle: true, cycleIntervalSec } : {}),
        };
      }
      const b: BillboardState = {
        ...merged,
        advertId: String(merged.advertId ?? "").trim(),
        advertIds: advertIds?.length ? advertIds : undefined,
        slideshowEpochMs: Number.isFinite(se) ? se : undefined,
        visitName: String(merged.visitName ?? "").trim(),
        visitUrl: String(merged.visitUrl ?? "").trim(),
        miniappTargetUrl: String(merged.miniappTargetUrl ?? "").trim() || undefined,
        campaignId: String(merged.campaignId ?? "").trim() || undefined,
        rotationSetId: String(merged.rotationSetId ?? "").trim() || undefined,
        rotationRevision: Number(merged.rotationRevision) || undefined,
        slideDurationsMs: Array.isArray(merged.slideDurationsMs)
          ? merged.slideDurationsMs
          : undefined,
        slideVisitNames: Array.isArray(merged.slideVisitNames)
          ? merged.slideVisitNames
          : undefined,
        slideVisitUrls: Array.isArray(merged.slideVisitUrls)
          ? merged.slideVisitUrls
          : undefined,
        slideMiniappTargetUrls: Array.isArray(merged.slideMiniappTargetUrls)
          ? merged.slideMiniappTargetUrls
          : undefined,
        slideCampaignIds: Array.isArray(merged.slideCampaignIds)
          ? merged.slideCampaignIds
          : undefined,
        liveChart,
      };
      this.billboardSpecs.set(b.id, b);
      void this.mountOneBillboard(b, gen);
    }
    this.rebuildBillboardFootprintFloorKeys();
    this.syncBillboardFootprintSlabMeshes(prevFootprintFloorKeys);
    this.syncBlockMeshes();
    if (
      prevSelectedBb &&
      !billboards.some((b) => b.id === prevSelectedBb)
    ) {
      this.selectedBillboardId = null;
    }
    this.refreshSelectionOutline();
    if (this.repositionBillboardId) {
      const id = this.repositionBillboardId;
      requestAnimationFrame(() => this.applyBillboardRepositionVisualDim(true, id));
    }
  }

  private resolveBillboardTextureUrl(url: string): string {
    if (url.startsWith("/") && !url.startsWith("//")) {
      return `${window.location.origin}${url}`;
    }
    return url;
  }

  private loadBillboardTexture(url: string): Promise<THREE.Texture> {
    return new Promise((resolve, reject) => {
      const loader = new THREE.TextureLoader();
      loader.load(
        this.resolveBillboardTextureUrl(billboardPictureUrl(url)),
        (tex: THREE.Texture) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.needsUpdate = true;
          resolve(tex);
        },
        undefined,
        () => reject(new Error("billboard_tex_load"))
      );
    });
  }

  private mountBillboardLiveChart(
    root: THREE.Group,
    b: BillboardState,
    gen: number
  ): void {
    const POLL_MS = 60_000;
    const CHART_CYCLE_ORDER: readonly NimBillboardChartRange[] = [
      "24h",
      "7d",
    ];
    let cyclePhase = 0;
    const lc = b.liveChart!;
    const rangeCycleOn = lc.rangeCycle === true;
    const cycleIntervalMs = rangeCycleOn
      ? Math.max(
          5_000,
          Math.min(300_000, Math.floor((lc.cycleIntervalSec ?? 20) * 1000))
        )
      : 0;
    const currentRange = (): NimBillboardChartRange =>
      rangeCycleOn
        ? CHART_CYCLE_ORDER[cyclePhase % CHART_CYCLE_ORDER.length]!
        : (lc.range as NimBillboardChartRange);
    const chartTitle = (): string => nimChartTitleForRange(currentRange());
    const fallbackAdvertId = lc.fallbackAdvertId;
    const canvas = document.createElement("canvas");
    canvas.width = NIM_BILLBOARD_CHART_W;
    canvas.height = NIM_BILLBOARD_CHART_H;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;

    const mat = root.userData["billboardMat"] as
      | THREE.MeshBasicMaterial
      | undefined;
    if (!mat || gen !== this.billboardSyncGen) {
      tex.dispose();
      return;
    }
    const oldMap = mat.map;
    mat.map = tex;
    mat.needsUpdate = true;
    if (oldMap && oldMap !== tex) oldMap.dispose();

    let lastCandles: NimOhlcCandle[] | null = null;
    let showUnavailableOnCanvas = false;
    let nextPollAt = Date.now() + POLL_MS;

    /** Timers must not run heavy chart work in the same turn as gameplay RAF - defer to idle. */
    const scheduleRedrawChartCanvas = (): void => {
      const run = (): void => {
        redrawChartCanvas();
      };
      if (typeof requestIdleCallback === "function") {
        requestIdleCallback(run, { timeout: 120 });
      } else {
        setTimeout(run, 0);
      }
    };

    const schedulePaint = (): void => {
      const run = (): void => {
        void paint();
      };
      if (typeof requestIdleCallback === "function") {
        requestIdleCallback(run, { timeout: 200 });
      } else {
        setTimeout(run, 0);
      }
    };

    const redrawChartCanvas = (): void => {
      if (gen !== this.billboardSyncGen) return;
      if (this.billboardRoots.get(b.id) !== root) return;
      const matNow = root.userData["billboardMat"] as
        | THREE.MeshBasicMaterial
        | undefined;
      if (!matNow || matNow.map !== tex) return;
      const remainingSec = Math.max(
        0,
        Math.ceil((nextPollAt - Date.now()) / 1000)
      );
      void ensureNimChartFontsLoaded().then(() => {
        if (gen !== this.billboardSyncGen) return;
        if (this.billboardRoots.get(b.id) !== root) return;
        const m2 = root.userData["billboardMat"] as
          | THREE.MeshBasicMaterial
          | undefined;
        if (!m2 || m2.map !== tex) return;
        if (lastCandles) {
          drawNimBillboardCandles(
            ctx,
            lastCandles,
            canvas.width,
            canvas.height,
            chartTitle()
          );
        } else if (showUnavailableOnCanvas) {
          ctx.fillStyle = "#0b0f14";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.fillStyle = "#787878";
          ctx.font = `500 20px ${NIM_BILLBOARD_CHART_FONT}`;
          ctx.textAlign = "center";
          ctx.fillText(
            "Chart unavailable",
            canvas.width / 2,
            canvas.height / 2
          );
        } else {
          ctx.fillStyle = "#0b0f14";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.fillStyle = "#64748b";
          ctx.font = `500 22px ${NIM_BILLBOARD_CHART_FONT}`;
          ctx.textAlign = "center";
          ctx.fillText(
            "Loading chart…",
            canvas.width / 2,
            canvas.height / 2
          );
        }
        drawNimChartRefreshCountdown(
          ctx,
          canvas.width,
          canvas.height,
          remainingSec
        );
        tex.needsUpdate = true;
        m2.needsUpdate = true;
      });
    };

    const paint = async (): Promise<void> => {
      if (gen !== this.billboardSyncGen) return;
      if (this.billboardRoots.get(b.id) !== root) return;
      const matNow = root.userData["billboardMat"] as
        | THREE.MeshBasicMaterial
        | undefined;
      if (!matNow) return;

      try {
        const data = await fetchNimBillboardOhlc(currentRange());
        if (gen !== this.billboardSyncGen) return;
        if (this.billboardRoots.get(b.id) !== root) return;
        await ensureNimChartFontsLoaded();
        if (gen !== this.billboardSyncGen) return;
        lastCandles = data.candles;
        showUnavailableOnCanvas = false;
        drawNimBillboardCandles(
          ctx,
          data.candles,
          canvas.width,
          canvas.height,
          chartTitle()
        );
        const remainingSec = Math.max(
          0,
          Math.ceil((nextPollAt - Date.now()) / 1000)
        );
        drawNimChartRefreshCountdown(
          ctx,
          canvas.width,
          canvas.height,
          remainingSec
        );
        tex.needsUpdate = true;
        if (matNow.map !== tex) {
          const prev = matNow.map;
          matNow.map = tex;
          matNow.needsUpdate = true;
          if (prev && prev !== tex) prev.dispose();
        } else {
          matNow.needsUpdate = true;
        }
      } catch {
        if (gen !== this.billboardSyncGen) return;
        if (this.billboardRoots.get(b.id) !== root) return;
        lastCandles = null;
        const url = getFirstSlideUrlForAdvertId(fallbackAdvertId);
        if (!url) {
          showUnavailableOnCanvas = true;
          redrawChartCanvas();
          tex.needsUpdate = true;
          if (matNow.map !== tex) {
            const prev = matNow.map;
            matNow.map = tex;
            matNow.needsUpdate = true;
            if (prev && prev !== tex) prev.dispose();
          }
          return;
        }
        try {
          const imgTex = await this.loadBillboardTexture(url);
          if (gen !== this.billboardSyncGen) {
            imgTex.dispose();
            return;
          }
          if (this.billboardRoots.get(b.id) !== root) {
            imgTex.dispose();
            return;
          }
          showUnavailableOnCanvas = false;
          const prev = matNow.map;
          matNow.map = imgTex;
          matNow.needsUpdate = true;
          if (prev && prev !== imgTex) prev.dispose();
        } catch {
          showUnavailableOnCanvas = true;
          ctx.fillStyle = "#0b0f14";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.fillStyle = "#787878";
          ctx.font = `500 20px ${NIM_BILLBOARD_CHART_FONT}`;
          ctx.textAlign = "center";
          ctx.fillText(
            "Chart unavailable",
            canvas.width / 2,
            canvas.height / 2
          );
          const remainingSec = Math.max(
            0,
            Math.ceil((nextPollAt - Date.now()) / 1000)
          );
          drawNimChartRefreshCountdown(
            ctx,
            canvas.width,
            canvas.height,
            remainingSec
          );
          tex.needsUpdate = true;
          const prev = matNow.map;
          matNow.map = tex;
          matNow.needsUpdate = true;
          if (prev && prev !== tex) prev.dispose();
        }
      }
    };

    void paint();
    redrawChartCanvas();
    const pollKey = `chartPoll:${b.id}`;
    const tickKey = `chartTick:${b.id}`;
    const pollTimer = window.setInterval(() => {
      nextPollAt = Date.now() + POLL_MS;
      schedulePaint();
    }, POLL_MS);
    this.billboardTimers.set(pollKey, pollTimer);
    const tickTimer = window.setInterval(() => scheduleRedrawChartCanvas(), 1000);
    this.billboardTimers.set(tickKey, tickTimer);
    if (rangeCycleOn) {
      const cycleKey = `chartCycle:${b.id}`;
      const cycleTimer = window.setInterval(() => {
        cyclePhase = (cyclePhase + 1) % CHART_CYCLE_ORDER.length;
        lastCandles = null;
        schedulePaint();
      }, cycleIntervalMs);
      this.billboardTimers.set(cycleKey, cycleTimer);
    }
  }

  private async mountOneBillboard(
    b: BillboardState,
    gen: number
  ): Promise<void> {
    const slides = b.slides?.length ? [...b.slides] : [];
    if (!slides.length) return;

    const placeholderTex = makeFallbackBillboardTexture();
    if (gen !== this.billboardSyncGen) {
      placeholderTex.dispose();
      return;
    }

    const root = createBillboardRoot(
      {
        anchorX: b.anchorX,
        anchorZ: b.anchorZ,
        orientation: b.orientation,
        yawSteps: b.yawSteps,
        billboardKind: b.billboardKind,
      },
      BLOCK_SIZE,
      placeholderTex
    );
    root.userData["billboardId"] = b.id;
    const planeMesh = root.userData["billboardMesh"] as THREE.Mesh | undefined;
    if (planeMesh) {
      planeMesh.userData["billboardId"] = b.id;
    }
    this.scene.add(root);
    root.updateMatrixWorld(true);
    this.billboardRoots.set(b.id, root);

    if (b.billboardKind === PATRONS_BOARD_KIND) {
      const mat = root.userData["billboardMat"] as THREE.MeshBasicMaterial;
      mat.map = this.patronsBoardFace().texture;
      placeholderTex.dispose();
      this.requestRender();
      return;
    }

    if (
      b.liveChart?.range === "24h" || b.liveChart?.range === "7d"
    ) {
      this.mountBillboardLiveChart(root, b, gen);
      return;
    }

    try {
      const ph0 = billboardSlideshowPhaseIndex(b, Date.now());
      const tex = await this.loadBillboardTexture(slides[ph0]!);
      if (gen !== this.billboardSyncGen) {
        tex.dispose();
        return;
      }
      const mat = root.userData["billboardMat"] as
        | THREE.MeshBasicMaterial
        | undefined;
      if (
        !mat ||
        root.userData["billboardId"] !== b.id ||
        this.billboardRoots.get(b.id) !== root
      ) {
        tex.dispose();
        return;
      }
      const old = mat.map;
      mat.map = tex;
      mat.needsUpdate = true;
      if (old && old !== tex) old.dispose();
      this.refreshInspectorBillboardSelectionPreviewIfNeeded(b.id);
    } catch {
      /* keep black placeholder */
    }

    if (gen !== this.billboardSyncGen || this.billboardRoots.get(b.id) !== root) {
      return;
    }

    if (slides.length >= 2 && b.intervalMs >= 1000) {
      let lastPhase = billboardSlideshowPhaseIndex(b, Date.now());
      const pollMs = Math.min(250, Math.max(80, Math.floor(b.intervalMs / 8)));
      const timer = window.setInterval(() => {
        void (async () => {
          if (gen !== this.billboardSyncGen) return;
          const ph = billboardSlideshowPhaseIndex(b, Date.now());
          if (ph === lastPhase) return;
          lastPhase = ph;
          const nextUrl = slides[ph]!;
          try {
            const nextTex = await this.loadBillboardTexture(nextUrl);
            if (gen !== this.billboardSyncGen) {
              nextTex.dispose();
              return;
            }
            const mat = root.userData["billboardMat"] as
              | THREE.MeshBasicMaterial
              | undefined;
            if (!mat || root.userData["billboardId"] !== b.id) {
              nextTex.dispose();
              return;
            }
            if (billboardSlideshowPhaseIndex(b, Date.now()) !== ph) {
              nextTex.dispose();
              return;
            }
            const old = mat.map;
            mat.map = nextTex;
            mat.needsUpdate = true;
            old?.dispose();
          } catch {
            /* keep current slide */
          }
        })();
      }, pollMs);
      this.billboardTimers.set(b.id, timer);
    }
  }

  private async syncCanvasIdenticonForTile(x: number, z: number, address: string): Promise<void> {
    const k = tileKey(x, z);
    
    
    // Remove old mesh if it exists and dispose all resources
    const oldMesh = this.canvasIdenticonMeshes.get(k);
    if (oldMesh) {
      this.scene.remove(oldMesh);
      oldMesh.geometry.dispose();
      if (oldMesh.material instanceof THREE.Material) {
        // Dispose texture if it exists
        if (oldMesh.material.map) {
          oldMesh.material.map.dispose();
        }
        oldMesh.material.dispose();
      }
      this.canvasIdenticonMeshes.delete(k);
    }

    // Load and create new identicon mesh
    const mat = new THREE.MeshBasicMaterial({
      transparent: true,
      side: THREE.DoubleSide,
    });
    try {
      mat.map = await loadIdenticonTexture(address, mat);
      // Unclaimed, taken over, drawn by a later call, or the room was left while loading.
      if (this.canvasClaims.get(k) !== address || this.canvasIdenticonMeshes.has(k)) {
        mat.dispose();
        return;
      }

      const size = 0.9;
      const geo = new THREE.PlaneGeometry(size, size);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, 0.02, z);
      this.scene.add(mesh);
      this.canvasIdenticonMeshes.set(k, mesh);
    } catch (err) {
      mat.dispose();
      console.error(`[canvas] Failed to load identicon for ${address}:`, err);
    }
  }

  private syncCanvasIdenticonMeshes(): void {
    // Clear existing meshes
    this.clearCanvasIdenticons();

    // Create meshes for all claims
    for (const [k, address] of this.canvasClaims) {
      const [x, z] = k.split(",").map(Number);
      if (x !== undefined && z !== undefined) {
        void this.syncCanvasIdenticonForTile(x, z, address);
      }
    }
  }

  /** Async version that waits for all identicons to load */
  private async syncCanvasIdenticonMeshesAsync(): Promise<void> {
    // Clear existing meshes
    this.clearCanvasIdenticons();

    // Create meshes for all claims and wait for them
    const promises: Promise<void>[] = [];
    for (const [k, address] of this.canvasClaims) {
      const [x, z] = k.split(",").map(Number);
      if (x !== undefined && z !== undefined) {
        promises.push(this.syncCanvasIdenticonForTile(x, z, address));
      }
    }
    
    await Promise.all(promises);
  }

  private clearCanvasIdenticons(): void {
    for (const [, mesh] of this.canvasIdenticonMeshes) {
      this.scene.remove(mesh);
      mesh.geometry.dispose();
      if (mesh.material instanceof THREE.Material) {
        // Dispose texture if it exists
        if (mesh.material.map) {
          mesh.material.map.dispose();
        }
        mesh.material.dispose();
      }
    }
    this.canvasIdenticonMeshes.clear();
  }

  /** Wire format matches server obstacle tiles. */
  setObstacles(
    tiles: readonly {
      x: number;
      z: number;
      y?: number;
      passable: boolean;
      half?: boolean;
      quarter?: boolean;
      hex?: boolean;
      pyramid?: boolean;
      pyramidBaseScale?: number;
      hexRadiusScale?: number;
      sphere?: boolean;
      ramp?: boolean;
      rampDir?: number;
      colorRgb?: number;
      locked?: boolean;
      claimable?: boolean;
      active?: boolean;
      cooldownMs?: number;
      lastClaimedAt?: number;
      claimedBy?: string;
      teleporter?:
        | { pending: true }
        | {
            targetRoomId: string;
            targetX: number;
            targetZ: number;
            targetRoomDisplayName?: string;
            pairedPeerKey?: string;
          };
      gate?: {
        adminAddress: string;
        authorizedAddresses: string[];
        exitX: number;
        exitZ: number;
      };
      gateOpen?: { openedBy: string; untilMs: number };
      unlockPad?: {
        amountLuna: string;
        recipient: string;
        buttonLabel: string;
        proofMode: "optimistic" | "payment_intent";
        instanceId: string;
      };
      signboardId?: string;
      saleDisplayId?: string;
      die?: DieWire;
    }[]
  ): void {
    this.markMinimapRoomChanged();
    // Empty on the way into a room.
    const before = [...this.placedObjects];
    this.placedObjects.clear();
    this.blockingTileKeys.clear();
    for (const t of tiles) {
      const y = Math.max(0, Math.min(2, Math.floor(t.y ?? 0)));
      const k = blockKey(t.x, t.z, y);
      const quarter = Boolean(t.quarter);
      const half = quarter ? false : Boolean(t.half);
      const ramp = Boolean(t.ramp);
      const rampDir = Math.max(0, Math.min(3, Math.floor(t.rampDir ?? 0)));
      const prism = normalizeBlockPrismParts({
        hex: Boolean(t.hex),
        pyramid: Boolean(t.pyramid),
        sphere: Boolean(t.sphere),
        ramp,
      });
      const pyramidBaseScale = prism.pyramid
        ? clampPyramidBaseScale(Number(t.pyramidBaseScale ?? 1))
        : 1;
      const hexRadiusScale = prism.hex
        ? clampHexRadiusScale(
            Number(
              t.hexRadiusScale ??
                (t as { hexHeightScale?: number }).hexHeightScale ??
                1
            )
          )
        : 1;
      const sphereRadiusScale = prism.sphere
        ? clampSphereRadiusScale(Number(t.sphereRadiusScale ?? 1))
        : 1;
      const cubeRot = cubeRotationForPlainCube(prism, t);
      const colorRgb = resolveBlockColorRgb(t);
      const locked = Boolean(t.locked);
      const signboardId =
        typeof t.signboardId === "string" && t.signboardId.trim().length > 0
          ? t.signboardId.trim()
          : undefined;
      this.placedObjects.set(k, {
        passable: t.passable,
        half,
        quarter,
        hex: prism.hex,
        pyramid: prism.pyramid,
        pyramidBaseScale,
        hexRadiusScale,
        sphere: prism.sphere,
        sphereRadiusScale,
        ramp: prism.ramp,
        rampDir: prism.ramp ? rampDir : 0,
        ...cubeRot,
        colorRgb,
        locked,
        signboardId,
        claimable: t.claimable,
        active: t.active,
        cooldownMs: t.cooldownMs,
        lastClaimedAt: t.lastClaimedAt,
        claimedBy: t.claimedBy,
        teleporter: t.teleporter,
        gate: t.gate,
        gateOpen: t.gateOpen,
        unlockPad: t.unlockPad,
        saleDisplayId:
          typeof t.saleDisplayId === "string" && t.saleDisplayId.trim()
            ? t.saleDisplayId.trim()
            : undefined,
        die: t.die ? { face: t.die.face } : undefined,
      });
      if (y === 0 && !t.passable && !prism.ramp) {
        this.blockingTileKeys.add(tileKey(t.x, t.z));
      }
    }
    const changed = before.filter(
      ([k, was]) => JSON.stringify(was) !== JSON.stringify(this.placedObjects.get(k))
    );
    if (changed.length > 0) this.syncBlockMeshesForKeys(new Set(changed.map(([k]) => k)));
    this.syncBlockMeshes();
    this.refreshPathLine();
    this.refreshSelectionOutline();
    this.syncPlacementRangeHints();
    this.refreshPrefabPlaceGhostPreview();
    this.markSceneMutation(`setObstacles:${tiles.length}`);
  }

  /**
   * Incremental obstacles update (server-synced).
   * Removes by key first, then applies `add` as replacements.
   */
  applyObstaclesDelta(
    add: readonly {
      x: number;
      z: number;
      y?: number;
      passable: boolean;
      half?: boolean;
      quarter?: boolean;
      hex?: boolean;
      pyramid?: boolean;
      pyramidBaseScale?: number;
      hexRadiusScale?: number;
      sphereRadiusScale?: number;
      sphere?: boolean;
      ramp?: boolean;
      rampDir?: number;
      cubeRotX?: number;
      cubeRotY?: number;
      cubeRotZ?: number;
      cubePitch?: number;
      colorRgb?: number;
      locked?: boolean;
      claimable?: boolean;
      active?: boolean;
      cooldownMs?: number;
      lastClaimedAt?: number;
      claimedBy?: string;
      teleporter?:
        | { pending: true }
        | {
            targetRoomId: string;
            targetX: number;
            targetZ: number;
            targetRoomDisplayName?: string;
            pairedPeerKey?: string;
          };
      gate?: BlockStyleProps["gate"];
      gateOpen?: { openedBy: string; untilMs: number };
      unlockPad?: {
        amountLuna: string;
        recipient: string;
        buttonLabel: string;
        proofMode: "optimistic" | "payment_intent";
        instanceId: string;
      };
      signboardId?: string;
      saleDisplayId?: string;
      die?: DieWire;
    }[],
    remove: readonly string[]
  ): void {
    this.markMinimapTilesEdited(add, remove);
    const rolls = this.takeDieRolls(add);
    // Remove tiles first so that replacements don't leave stale blocking keys.
    if (!this.spatialStreamRetainLoaded()) {
      for (const k of remove) {
        const existing = this.placedObjects.get(k);
        if (!existing) continue;
        if (!existing.passable && !existing.ramp) {
          const [rx, rz, ryRaw] = k.split(",").map(Number);
          const ry = Number.isFinite(ryRaw) ? Math.floor(ryRaw ?? 0) : 0;
          if (ry === 0) this.blockingTileKeys.delete(tileKey(rx!, rz!));
        }
        this.placedObjects.delete(k);
      }
    }

    for (const t of add) {
      const y = Math.max(0, Math.min(2, Math.floor(t.y ?? 0)));
      const k = blockKey(t.x, t.z, y);

      // Clear prior blocking key (if any) before writing the new meta.
      const prev = this.placedObjects.get(k);
      if (prev && !prev.passable && !prev.ramp) {
        const [px, pz, pyRaw] = k.split(",").map(Number);
        const py = Number.isFinite(pyRaw) ? Math.floor(pyRaw ?? 0) : 0;
        if (py === 0) this.blockingTileKeys.delete(tileKey(px!, pz!));
      }

      const quarter = Boolean(t.quarter);
      const half = quarter ? false : Boolean(t.half);
      const ramp = Boolean(t.ramp);
      const rampDir = Math.max(0, Math.min(3, Math.floor(t.rampDir ?? 0)));
      const prism = normalizeBlockPrismParts({
        hex: Boolean(t.hex),
        pyramid: Boolean(t.pyramid),
        sphere: Boolean(t.sphere),
        ramp,
      });
      const pyramidBaseScale = prism.pyramid
        ? clampPyramidBaseScale(Number(t.pyramidBaseScale ?? 1))
        : 1;
      const hexRadiusScale = prism.hex
        ? clampHexRadiusScale(
            Number(
              t.hexRadiusScale ??
                (t as { hexHeightScale?: number }).hexHeightScale ??
                1
            )
          )
        : 1;
      const sphereRadiusScale = prism.sphere
        ? clampSphereRadiusScale(Number(t.sphereRadiusScale ?? 1))
        : 1;
      const cubeRot = cubeRotationForPlainCube(prism, t);
      const colorRgb = resolveBlockColorRgb(t);
      const locked = Boolean(t.locked);
      const signboardId =
        typeof t.signboardId === "string" && t.signboardId.trim().length > 0
          ? t.signboardId.trim()
          : undefined;

      this.placedObjects.set(k, {
        passable: t.passable,
        half,
        quarter,
        hex: prism.hex,
        pyramid: prism.pyramid,
        pyramidBaseScale,
        hexRadiusScale,
        sphere: prism.sphere,
        sphereRadiusScale,
        ramp: prism.ramp,
        rampDir: prism.ramp ? rampDir : 0,
        ...cubeRot,
        colorRgb,
        locked,
        signboardId,
        claimable: t.claimable,
        active: t.active,
        cooldownMs: t.cooldownMs,
        lastClaimedAt: t.lastClaimedAt,
        claimedBy: t.claimedBy,
        teleporter: t.teleporter,
        gate: t.gate,
        gateOpen: t.gateOpen,
        unlockPad: t.unlockPad,
        saleDisplayId:
          typeof t.saleDisplayId === "string" && t.saleDisplayId.trim()
            ? t.saleDisplayId.trim()
            : undefined,
        die: t.die ? { face: t.die.face } : undefined,
      });

      if (y === 0 && !t.passable && !prism.ramp) {
        this.blockingTileKeys.add(tileKey(t.x, t.z));
      }
    }

    const changedKeys = new Set<string>(remove);
    for (const t of add) {
      const y = Math.max(0, Math.min(2, Math.floor(t.y ?? 0)));
      changedKeys.add(blockKey(t.x, t.z, y));
    }
    for (const r of rolls) changedKeys.add(r.fromKey);
    this.syncBlockMeshesForKeys(changedKeys);
    for (const r of rolls) this.startDieRoll(r);
    if (!this.streamPresentationActive) {
      this.refreshPathLine();
      this.syncPlacementRangeHints();
    }
    this.refreshPrefabPlaceGhostPreview();
    this.markSceneMutation(`applyObstaclesDelta:add${add.length}:remove${remove.length}`);
  }

  /** Dice this change rolls: off their old tile, even where a stream keeps what it has loaded. */
  private takeDieRolls(add: readonly { x: number; z: number; die?: DieWire }[]): DieRollStart[] {
    const rolls: DieRollStart[] = [];
    for (const { x, z, die } of add) {
      if (!die?.roll?.from) continue;
      const { x: fromX, z: fromZ, ms } = die.roll.from;
      const fromKey = blockKey(fromX, fromZ, 0);
      const was = this.placedObjects.get(fromKey)?.die?.face ?? die.face;
      this.placedObjects.delete(fromKey);
      rolls.push({
        key: blockKey(x, z, 0),
        fromKey,
        dx: x - fromX,
        dz: z - fromZ,
        from: dieAtRest(was, fromX, fromZ),
        to: dieAtRest(die.face, x, z),
        ms,
      });
    }
    return rolls;
  }

  private startDieRoll(r: DieRollStart): void {
    const group = this.blockMeshes.get(r.key);
    if (!group || !this.blockPhaseIn.isIdle()) return;
    const ms = prefersReducedMotion() ? 0 : r.ms;
    this.dieRolls.set(r.key, { ...r, ms, group, startedAt: performance.now() });
    this.stepDieRolls(performance.now());
    this.requestRender(250);
  }

  /** True while a die is rolling. */
  private stepDieRolls(now: number): boolean {
    for (const [key, r] of this.dieRolls) {
      const mesh = r.group.userData.dieMesh as THREE.Mesh | undefined;
      if (!mesh || this.blockMeshes.get(key) !== r.group) {
        this.dieRolls.delete(key);
        continue;
      }
      const landedMs = r.ms > 0 ? now - r.startedAt - r.ms : DIE_POP_MS;
      const pose = rollPose(landedMs < 0 ? 1 + landedMs / r.ms : 1, r);
      const size = landedScale(landedMs);
      mesh.position.set(pose.x, this.dieRestY(pose.lift * size), pose.z);
      mesh.quaternion.copy(pose.turn);
      mesh.scale.setScalar(size * DIE_EDGE * BLOCK_SIZE * this.blockVisualScale);
      if (landedMs >= DIE_POP_MS) this.dieRolls.delete(key);
    }
    return this.dieRolls.size > 0;
  }

  /** The face of the die on this tile, or null when there is none. */
  dieFaceAt(x: number, z: number): number | null {
    return this.placedObjects.get(blockKey(x, z, 0))?.die?.face ?? null;
  }

  /** Canvas-local point just above a die, along with it while it rolls; null when nothing is to be drawn there. */
  dieCardAnchor(x: number, z: number): { x: number; y: number } | null {
    if (this.streamBubblesHidden || this.catalogPreviewActive || !this.blockPhaseIn.isIdle()) return null;
    const mesh = this.blockMeshes.get(blockKey(x, z, 0))?.userData.dieMesh as THREE.Mesh | undefined;
    if (!mesh) return null;
    const up = DIE_EDGE * 1.25 * BLOCK_SIZE * this.blockVisualScale;
    return this.getWorldScreenPosition(x + mesh.position.x, up, z + mesh.position.z);
  }

  /** Height of a die's middle within its block group; `lift` counts edges above the floor. */
  private dieRestY(lift: number): number {
    const block = BLOCK_SIZE * this.blockVisualScale;
    return lift * DIE_EDGE * block - block / 2;
  }

  /** Floor tiles where a new block can be placed (within server place radius, empty, walkable). */
  private clearFloorHoverPreview(): void {
    for (const m of this.floorHoverPreviewMeshes) {
      m.visible = false;
    }
    this.floorHoverPreviewTiles = [];
  }

  private clearFloorHoverVisuals(): void {
    this.clearFloorHoverOutline();
    this.clearFloorHoverPreview();
  }

  private syncFloorHoverColorPreview(
    tiles: readonly { x: number; z: number }[]
  ): void {
    this.floorHoverPreviewMat.color.setHex(
      this.noWalkFloorBrushActive
        ? 0xef4444
        : this.floorPlacementColorRgb
    );
    const validTiles = tiles.filter((t) => this.canFloorBrushTargetAt(t.x, t.z));
    this.floorHoverPreviewTiles = validTiles.map((t) => ({ x: t.x, z: t.z }));
    while (this.floorHoverPreviewMeshes.length < validTiles.length) {
      const m = new THREE.Mesh(
        this.floorHoverPreviewGeom,
        this.floorHoverPreviewMat
      );
      m.rotation.x = -Math.PI / 2;
      m.renderOrder = 2;
      this.scene.add(m);
      this.floorHoverPreviewMeshes.push(m);
    }
    for (let i = 0; i < validTiles.length; i++) {
      const m = this.floorHoverPreviewMeshes[i]!;
      const t = validTiles[i]!;
      m.position.set(t.x, 0.026, t.z);
      m.visible = true;
    }
    for (let i = validTiles.length; i < this.floorHoverPreviewMeshes.length; i++) {
      this.floorHoverPreviewMeshes[i]!.visible = false;
    }
  }

  private syncFloorHoverVisuals(
    tiles: readonly { x: number; z: number }[]
  ): void {
    this.syncFloorHoverOutline(tiles);
    this.syncFloorHoverColorPreview(tiles);
  }

  private clearFloorHoverOutline(): void {
    if (this.floorHoverOutlineValidLines) {
      this.scene.remove(this.floorHoverOutlineValidLines);
      this.floorHoverOutlineValidLines.geometry.dispose();
      this.floorHoverOutlineValidLines = null;
    }
    if (this.floorHoverOutlineInvalidLines) {
      this.scene.remove(this.floorHoverOutlineInvalidLines);
      this.floorHoverOutlineInvalidLines.geometry.dispose();
      this.floorHoverOutlineInvalidLines = null;
    }
  }

  private pushTileSquareOutlineSegments(
    segments: number[],
    tx: number,
    tz: number,
    y: number
  ): void {
    segments.push(
      tx - 0.5,
      y,
      tz - 0.5,
      tx + 0.5,
      y,
      tz - 0.5,
      tx + 0.5,
      y,
      tz - 0.5,
      tx + 0.5,
      y,
      tz + 0.5,
      tx + 0.5,
      y,
      tz + 0.5,
      tx - 0.5,
      y,
      tz + 0.5,
      tx - 0.5,
      y,
      tz + 0.5,
      tx - 0.5,
      y,
      tz - 0.5
    );
  }

  private syncFloorHoverOutline(
    tiles: readonly { x: number; z: number }[]
  ): void {
    this.clearFloorHoverOutline();
    if (tiles.length === 0) return;
    const y = 0.028;
    const validSegs: number[] = [];
    const invalidSegs: number[] = [];
    for (const t of tiles) {
      const target = this.canFloorBrushTargetAt(t.x, t.z)
        ? validSegs
        : invalidSegs;
      this.pushTileSquareOutlineSegments(target, t.x, t.z, y);
    }
    if (validSegs.length > 0) {
      const geom = new THREE.BufferGeometry();
      geom.setAttribute(
        "position",
        new THREE.Float32BufferAttribute(validSegs, 3)
      );
      const lines = new THREE.LineSegments(geom, this.floorHoverOutlineValidMat);
      lines.renderOrder = 3;
      this.scene.add(lines);
      this.floorHoverOutlineValidLines = lines;
    }
    if (invalidSegs.length > 0) {
      const geom = new THREE.BufferGeometry();
      geom.setAttribute(
        "position",
        new THREE.Float32BufferAttribute(invalidSegs, 3)
      );
      const lines = new THREE.LineSegments(geom, this.floorHoverOutlineInvalidMat);
      lines.renderOrder = 3;
      this.scene.add(lines);
      this.floorHoverOutlineInvalidLines = lines;
    }
  }

  private clearFloorBuildRangeOutlines(): void {
    if (this.floorBuildOutlineLines) {
      this.scene.remove(this.floorBuildOutlineLines);
      this.floorBuildOutlineLines.geometry.dispose();
      this.floorBuildOutlineLines = null;
    }
  }

  private floorBuildTileInRange(
    tx: number,
    tz: number,
    px: number,
    pz: number,
    radius: number
  ): boolean {
    const stand = snapFloorTile(px, pz);
    if (
      Math.abs(tx - stand.x) > radius ||
      Math.abs(tz - stand.y) > radius
    ) {
      return false;
    }
    return this.floorTilePaintable(tx, tz);
  }

  /** White square-tile edges on the outside of the paintable build region only. */
  private syncFloorBuildPerimeterOutline(
    px: number,
    pz: number,
    radius: number
  ): void {
    const stand = snapFloorTile(px, pz);
    const minX = stand.x - radius;
    const maxX = stand.x + radius;
    const minZ = stand.y - radius;
    const maxZ = stand.y + radius;
    const inRange = new Set<string>();
    for (let tx = minX; tx <= maxX; tx++) {
      for (let tz = minZ; tz <= maxZ; tz++) {
        if (!this.floorBuildTileInRange(tx, tz, px, pz, radius)) continue;
        inRange.add(tileKey(tx, tz));
      }
    }
    if (inRange.size === 0) return;

    const y = 0.022;
    const segments: number[] = [];
    const has = (tx: number, tz: number) => inRange.has(tileKey(tx, tz));

    for (const k of inRange) {
      const parts = k.split(",").map(Number);
      const tx = parts[0];
      const tz = parts[1];
      if (!Number.isFinite(tx) || !Number.isFinite(tz)) continue;
      if (!has(tx - 1, tz)) {
        segments.push(tx - 0.5, y, tz - 0.5, tx - 0.5, y, tz + 0.5);
      }
      if (!has(tx + 1, tz)) {
        segments.push(tx + 0.5, y, tz - 0.5, tx + 0.5, y, tz + 0.5);
      }
      if (!has(tx, tz - 1)) {
        segments.push(tx - 0.5, y, tz - 0.5, tx + 0.5, y, tz - 0.5);
      }
      if (!has(tx, tz + 1)) {
        segments.push(tx - 0.5, y, tz + 0.5, tx + 0.5, y, tz + 0.5);
      }
    }

    if (segments.length === 0) return;
    const geom = new THREE.BufferGeometry();
    geom.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(segments, 3)
    );
    const lines = new THREE.LineSegments(geom, this.floorBuildOutlineMat);
    lines.renderOrder = 2;
    this.scene.add(lines);
    this.floorBuildOutlineLines = lines;
  }

  private syncPlacementRangeHints(): void {
    for (const [, m] of this.placementHintMeshes) {
      this.scene.remove(m);
    }
    this.placementHintMeshes.clear();
    this.clearFloorBuildRangeOutlines();
    if (
      this.streamPresentationActive ||
      this.streamObserverMode ||
      !this.selfMesh ||
      this.placeRadiusBlocks <= 0
    ) {
      return;
    }
    const R = this.placeRadiusBlocks;
    const { x: px, z: pz } = this.selfPlace();
    const here = snapFloorTile(px, pz);
    const minX = Math.floor(px - R) - 1;
    const maxX = Math.ceil(px + R) + 1;
    const minZ = Math.floor(pz - R) - 1;
    const maxZ = Math.ceil(pz + R) + 1;
    if (this.buildMode) {
      for (let tx = minX; tx <= maxX; tx++) {
        for (let tz = minZ; tz <= maxZ; tz++) {
          if (Math.hypot(px - tx, pz - tz) > R + 1e-6) continue;
          const k = tileKey(tx, tz);
          if (this.doorTileKeys.has(k)) continue;
          if (
            !floorWalkableTerrain(
              tx,
              tz,
              this.placedObjects,
              this.extraFloorKeys,
              this.roomId,
              this.removedBaseFloorKeys.size > 0
                ? this.removedBaseFloorKeys
                : undefined,
              this.noWalkFloorArg()
            )
          ) {
            continue;
          }
          if (this.nextOpenLevelAt(tx, tz) === null) continue;
          if (this.noBuildTile(tx, tz)) continue;
          if (tx === here.x && tz === here.y) continue;
          const mesh = new THREE.Mesh(this.placementHintGeom, this.placementHintMat);
          mesh.rotation.x = -Math.PI / 2;
          mesh.position.set(tx, 0.018, tz);
          mesh.renderOrder = 1;
          this.scene.add(mesh);
          this.placementHintMeshes.set(k, mesh);
        }
      }
      return;
    }
    if (!this.floorExpandMode) return;
    this.syncFloorBuildPerimeterOutline(px, pz, R);
  }

  private syncHighlightColor(): void {
    this.defaultTileHoverOutline.visible = false;
    if (this.repositionFrom) {
      this.tileHighlightMat.color.setHex(0xc084fc);
      return;
    }
    if (this.floorExpandMode) {
      this.tileHighlightMat.color.setHex(this.floorPlacementColorRgb);
      return;
    }
    if (this.buildMode) {
      this.tileHighlightMat.color.setHex(0xf59e0b);
      return;
    }
    this.tileHighlightMat.color.setHex(0x2dd4bf);
  }

  private teleporterDestPickTileValid(x: number, z: number): boolean {
    return (
      this.tileWalkable({ x, y: z }) &&
      !this.hasAnyBlockAtTile(x, z) &&
      !this.noBuildTile(x, z)
    );
  }

  private showDefaultTileHoverOutline(x: number, z: number, y = 0.026): void {
    this.tileHighlight.visible = false;
    this.defaultTileHoverOutline.position.set(x, y, z);
    this.defaultTileHoverOutline.visible = true;
  }

  private hideDefaultTileHoverOutline(): void {
    this.defaultTileHoverOutline.visible = false;
  }

  /** Cursor tile while choosing a teleporter exit on the map (build dock coords pick). */
  private syncTeleporterDestPickHover(
    clientX: number,
    clientY: number
  ): void {
    this.blockTopHighlight.visible = false;
    this.clearPlacementPreview();
    this.clearGateNeighborFloorHints();
    const dest = this.pickFloor(clientX, clientY);
    if (!dest) {
      this.tileHighlight.visible = false;
      this.requestRender(80);
      return;
    }
    const valid = this.teleporterDestPickTileValid(dest.x, dest.y);
    this.tileHighlightMat.color.setHex(valid ? 0xf59e0b : 0xef4444);
    this.tileHighlight.position.set(dest.x, 0.027, dest.y);
    this.tileHighlight.visible = true;
    this.requestRender(80);
  }

  private tileWalkable(ft: FloorTile): boolean {
    return isWalkableTile(
      ft.x,
      ft.y,
      this.extraFloorKeys,
      this.roomId,
      this.removedBaseFloorKeys.size > 0 ? this.removedBaseFloorKeys : undefined,
      this.noWalkFloorArg()
    );
  }

  /** Trailing optional set for walk helpers; avoid allocating when empty. */
  private noWalkFloorArg(): ReadonlySet<string> | undefined {
    if (this.runWalls) return new Set([...this.noWalkFloorKeys, ...this.runWalls]);
    return this.noWalkFloorKeys.size > 0 ? this.noWalkFloorKeys : undefined;
  }

  /** Walls of the experience this player is in, which nobody else walks into. Only for showing the way: the server decides. */
  setRunWalls(keys: ReadonlySet<string> | null): void {
    if (keys === this.runWalls) return;
    this.runWalls = keys;
    this.pathLineCache = null;
  }

  /** Tiles closed to building: the Hub safe zone, or wherever the room's own rule says no. */
  private noBuildTile(x: number, z: number): boolean {
    if (this.buildTileRule && !this.buildTileRule.canBuild(x, z)) return true;
    return (
      normalizeRoomId(this.roomId) === HUB_ROOM_ID && isHubSpawnSafeZone(x, z)
    );
  }

  /** A build tap landed on a tile the room's rule closes: say why. True when it did. */
  private buildTapRefused(x: number, z: number): boolean {
    if (!this.buildTileRule || this.buildTileRule.canBuild(x, z)) return false;
    this.clearPlacementPreview();
    this.buildTileRule.onRefused(x, z);
    return true;
  }

  /** A build tap on a tile where nothing can go. */
  private sayCannotBuildAt(x: number, z: number): void {
    if (!this.selfMesh || !this.placeBlockHandler) return;
    const here = this.selfTile();
    const onOwnTile = here.x === x && here.y === z && !this.noBuildTile(x, z);
    this.showSelfRefusal(t(onOwnTile ? "refused.ownTile" : "refused.here"));
  }

  /**
   * Blocks stack at levels 0..{@link MAX_BLOCK_STACK_LEVEL} only (every write
   * clamps `y`), so per-tile questions are a few direct lookups instead of a
   * scan of every placed block in the room.
   */
  private hasAnyBlockAtTile(x: number, z: number): boolean {
    for (let y = 0; y <= MAX_BLOCK_STACK_LEVEL; y++) {
      if (this.placedObjects.has(`${x},${z},${y}`)) return true;
    }
    return false;
  }

  /** Lowest stacked teleporter on a floor tile (pending portals have no block pick mesh). */
  private getTeleporterBlockKeyAtTile(x: number, z: number): string | null {
    for (let y = 0; y <= 2; y++) {
      const k = `${x},${z},${y}`;
      if (this.placedObjects.get(k)?.teleporter) return k;
    }
    return null;
  }

  private canPlaceTeleporterAtTile(x: number, z: number, yLevel: number): boolean {
    if (yLevel > 1) return false;
    if (this.getTeleporterBlockKeyAtTile(x, z)) return false;
    if (this.noBuildTile(x, z)) return false;
    if (!this.tileWalkable({ x, y: z })) return false;
    if (yLevel === 0) {
      return !this.hasAnyBlockAtTile(x, z);
    }
    const below = this.placedObjects.get(`${x},${z},0`);
    if (!below || below.teleporter) return false;
    return true;
  }

  private nextOpenLevelAt(x: number, z: number): number | null {
    if (this.placedObjects.get(`${x},${z},0`)?.die) return null;
    for (let y = 0; y <= MAX_BLOCK_STACK_LEVEL; y++) {
      if (!this.placedObjects.has(`${x},${z},${y}`)) return y;
    }
    return null;
  }

  /**
   * Build mode, mouse: the open stack level above a block whose **top face** is under the
   * pointer, when a new block could go there. Hovering it shows the placement ghost on top
   * and a click builds there (side faces and Shift+click still select). Returns null for the
   * same tool states that disable floor placement, ramps, billboards, out-of-reach tiles, and
   * full stacks; the server re-validates every placement.
   */
  private pickBlockTopStackTarget(
    clientX: number,
    clientY: number
  ): { x: number; z: number; y: number } | null {
    if (!this.stackingToolReady()) return null;
    if (!this.updateNdc(clientX, clientY)) return null;
    this.camera.updateMatrixWorld();
    this.camera.updateProjectionMatrix();
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hits = this.raycaster.intersectObjects(
      this.collectPlacedBlockPickRoots(),
      true
    );
    let key: string | null = null;
    let hit: THREE.Intersection | null = null;
    for (const h of hits) {
      let k = tileKeyFromInstancedPick(h.object, h.instanceId);
      let o: THREE.Object3D | null = h.object;
      while (!k && o) {
        k = (o.userData["tileKey"] as string | undefined) ?? null;
        o = o.parent;
      }
      if (k) {
        key = k;
        hit = h;
        break;
      }
    }
    if (!key || !hit?.face) return null;
    const meta = this.placedObjects.get(key);
    if (!meta) return null;
    const [bx, bz, byRaw] = key.split(",").map(Number);
    if (!Number.isFinite(bx) || !Number.isFinite(bz)) return null;
    const by = Number.isFinite(byRaw) ? Math.floor(byRaw ?? 0) : 0;
    if (this.topBlockAtTile(bx!, bz!)?.y !== by) return null;
    // Top face: world-space normal points up, or the hit sits at the block's top surface
    // (covers pyramid / sphere apexes whose faces slope).
    const m = new THREE.Matrix4();
    if (hit.object instanceof THREE.InstancedMesh && hit.instanceId !== undefined) {
      hit.object.getMatrixAt(hit.instanceId, m);
      m.premultiply(hit.object.matrixWorld);
    } else {
      m.copy(hit.object.matrixWorld);
    }
    const n = hit.face.normal.clone().transformDirection(m);
    const topY =
      by * BLOCK_SIZE + this.obstacleHeight(meta) * this.blockVisualScale;
    const onTop = n.y > 0.6 || hit.point.y >= topY - 0.04 * BLOCK_SIZE;
    if (!onTop) return null;
    const yOpen = this.openLevelOnTopOf(bx!, bz!);
    return yOpen === null ? null : { x: bx!, z: bz!, y: yOpen };
  }

  /** False in the tool states that disable building on top of a block. */
  private stackingToolReady(): boolean {
    return (
      this.buildMode &&
      this.placeBlockHandler !== null &&
      !this.teleporterDestPickHandler &&
      !this.buildFloorPickHandler &&
      !this.repositionFrom &&
      !this.billboardPlacementPreview &&
      !this.attentionMarkerToolActive &&
      !this.objectPrefabPlaceActive &&
      !this.objectPrefabSaveActive &&
      !this.selectedBillboardId
    );
  }

  /** The level a new block would take on top of the blocks on this tile, or null when none can go there. */
  openLevelOnTopOf(x: number, z: number): number | null {
    if (!this.stackingToolReady()) return null;
    const top = this.topBlockAtTile(x, z);
    if (!top || top.meta.ramp || !this.selfMesh) return null;
    if (this.billboardIdForFloorTile(x, z, top.y)) return null;
    if (this.getTeleporterBlockKeyAtTile(x, z)) return null;
    const yOpen = this.nextOpenLevelAt(x, z);
    if (yOpen === null) return null;
    if (this.noBuildTile(x, z)) return null;
    if (
      this.teleporterPlacementPreviewActive &&
      !this.canPlaceTeleporterAtTile(x, z, yOpen)
    ) {
      return null;
    }
    const here = this.selfTile();
    if (Math.hypot(here.x - x, here.y - z) > this.placeRadiusBlocks + 1e-6) {
      return null;
    }
    return yOpen;
  }

  /**
   * Touch: a tap on a block selects it, so building on top has a button in the selection
   * toolbar. Same rules as a mouse click on the top face. Returns the level asked for.
   */
  buildOnTopOf(x: number, z: number): number | null {
    const y = this.openLevelOnTopOf(x, z);
    if (y !== null) this.placeBlockHandler?.(x, z);
    return y;
  }

  /** Walkable floor tile (exists and not painted no-walk). Placed blocks are not considered. */
  isFloorTileWalkable(x: number, z: number): boolean {
    return this.tileWalkable({ x, y: z });
  }

  getNextOpenStackLevelAt(x: number, z: number): number | null {
    return this.nextOpenLevelAt(x, z);
  }

  private placementPreviewMetaForNewBlock(): BlockStyleProps {
    return {
      passable: false,
      half: this.placementHalf,
      quarter: this.placementQuarter,
      hex: this.placementHex,
      pyramid: this.placementPyramid,
      pyramidBaseScale: this.placementPyramid
        ? this.placementPyramidBaseScale
        : 1,
      hexRadiusScale: this.placementHex
        ? this.placementHexRadiusScale
        : 1,
      sphere: this.placementSphere,
      sphereRadiusScale: this.placementSphere
        ? this.placementSphereRadiusScale
        : 1,
      ramp: this.placementRamp,
      rampDir: this.placementRampDir,
      ...cubeRotationForPlainCube(
        {
          hex: this.placementHex,
          pyramid: this.placementPyramid,
          sphere: this.placementSphere,
          ramp: this.placementRamp,
        },
        {
          cubeRotX: this.placementCubeRotX,
          cubeRotY: this.placementCubeRotY,
          cubeRotZ: this.placementCubeRotZ,
        }
      ),
      colorRgb: this.placementColorRgb,
      claimable: this.placementClaimable || undefined,
      active: this.placementClaimable ? true : undefined,
    };
  }

  private placementPreviewStyleSignature(meta: BlockStyleProps): string {
    const rot = cubeRotationForPlainCube(
      {
        hex: meta.hex,
        pyramid: meta.pyramid,
        sphere: meta.sphere,
        ramp: meta.ramp,
      },
      meta
    );
    return `${meta.half}|${meta.quarter}|${meta.hex}|${meta.pyramid}|${meta.pyramidBaseScale ?? 1}|${meta.hexRadiusScale ?? 1}|${meta.sphere}|${meta.sphereRadiusScale ?? 1}|${meta.ramp}|${meta.rampDir}|${rot.cubeRotX}|${rot.cubeRotY}|${rot.cubeRotZ}|${meta.colorRgb}|${Boolean(meta.claimable)}|${meta.signboardId ? "sign" : ""}|${meta.die?.face ?? ""}|${this.blockVisualScale}`;
  }

  /** Same shape the server stores for a signpost (passable half block), drawn as the signpost model. */
  private signpostPlacementPreviewMeta(): BlockStyleProps {
    return {
      passable: true,
      half: true,
      quarter: false,
      hex: false,
      pyramid: false,
      pyramidBaseScale: 1,
      hexRadiusScale: 1,
      sphere: false,
      sphereRadiusScale: 1,
      ramp: false,
      rampDir: 0,
      colorRgb: 0xff9800,
      signboardId: "__preview__",
    };
  }

  private diePlacementPreviewMeta(): BlockStyleProps {
    return { ...this.signpostPlacementPreviewMeta(), half: false, signboardId: undefined, die: { face: 1 } };
  }

  /**
   * Empty floor tile where `placeBlockHandler` would accept a new block (same checks as
   * pointerdown), excluding clicks on existing block meshes.
   */
  private tryFloorBlockPlacementTile(
    clientX: number,
    clientY: number
  ): { x: number; z: number } | null {
    if (!this.selfMesh || !this.placeBlockHandler) return null;
    if (this.teleporterDestPickHandler) return null;
    if (this.buildFloorPickHandler) return null;
    if (this.repositionFrom) return null;
    if (this.billboardPlacementPreview) return null;
    if (this.pickBlockKey(clientX, clientY)) return null;
    const dest = this.pickFloor(clientX, clientY);
    return dest && this.canBuildOn(dest) ? { x: dest.x, z: dest.y } : null;
  }

  /** Whether the tile takes a new block, or the billboard of the active tool. */
  private canBuildOn(dest: FloorTile): boolean {
    if (!this.tileWalkable(dest)) return false;
    if (!this.withinBuildReach(dest.x, dest.y)) return false;
    if (this.noBuildTile(dest.x, dest.y)) return false;
    const here = this.selfTile();
    if (here.x === dest.x && here.y === dest.y) return false;
    if (this.billboardPlacementPreview) {
      const orient = this.billboardPlacementKind ? "horizontal" : this.billboardPlacementDraft.orientation;
      return this.isBillboardFootprintFreeForPlace(dest.x, dest.y, orient, 0);
    }
    const yOpen = this.nextOpenLevelAt(dest.x, dest.y);
    if (yOpen === null) return false;
    return (
      !this.teleporterPlacementPreviewActive ||
      this.canPlaceTeleporterAtTile(dest.x, dest.y, yOpen)
    );
  }

  /**
   * Anchor tile for billboard placement (same radius / walk / hub checks as block place,
   * plus full footprint validity). Used when billboard tool preview is active.
   */
  private tryBillboardAnchorPlacementTile(
    clientX: number,
    clientY: number
  ): { x: number; z: number } | null {
    if (!this.selfMesh || !this.placeBlockHandler) return null;
    if (!this.billboardPlacementPreview) return null;
    if (
      this.teleporterDestPickHandler ||
      this.buildFloorPickHandler ||
      this.repositionFrom
    )
      return null;
    if (this.pickBlockKey(clientX, clientY)) return null;
    const dest = this.pickFloor(clientX, clientY);
    return dest && this.canBuildOn(dest) ? { x: dest.x, z: dest.y } : null;
  }

  private tryBuildPlacementFloorTile(
    clientX: number,
    clientY: number
  ): { x: number; z: number } | null {
    if (this.billboardPlacementPreview) {
      return this.tryBillboardAnchorPlacementTile(clientX, clientY);
    }
    return this.tryFloorBlockPlacementTile(clientX, clientY);
  }

  private buildAim(e: PointerEvent, tile: BuildAim["tile"]): BuildAim {
    const level = tile && this.nextOpenLevelAt(tile.x, tile.z);
    return { atMs: e.timeStamp, clientX: e.clientX, clientY: e.clientY, tile, level };
  }

  /** What the finger showed just before it lifted. Null when it slid off the floor or onto a button. */
  private buildAimAtLift(aims: BuildAim[], e: PointerEvent): BuildAim | null {
    const aim = aims.filter((a) => a.atMs <= e.timeStamp - Game.LIFT_ROLL_MS).at(-1) ?? aims[0]!;
    const rolled = Math.hypot(e.clientX - aim.clientX, e.clientY - aim.clientY) <= Game.FINGER_REACH_PX;
    return this.overOpenFloor(aim) && (rolled || this.overOpenFloor(e)) ? aim : null;
  }

  /** Whether a point on the screen is on the floor of the room, with no button or panel over it. */
  private overOpenFloor({ clientX, clientY }: { clientX: number; clientY: number }): boolean {
    const over = document.elementFromPoint?.(clientX, clientY);
    if (over && over !== this.renderer.domElement) return false;
    const floor = this.pickFloor(clientX, clientY);
    return !!floor && this.tileWalkable(floor);
  }

  private clearPendingBuildPlace(): void {
    if (!this.pendingBuildPlace) return;
    const id = this.pendingBuildPlace.pointerId;
    this.pendingBuildPlace = null;
    try {
      const el = this.renderer.domElement;
      if (el.hasPointerCapture?.(id)) {
        el.releasePointerCapture(id);
      }
    } catch {
      /* ignore */
    }
    this.clearPlacementPreview();
  }

  private clearPlacementPreview(): void {
    this.placementPreviewAnchor = null;
    this.placementPreviewStyleSig = "";
    this.clearTeleporterPlacementPreview();
    if (this.placementPreviewGroup) {
      this.scene.remove(this.placementPreviewGroup);
      this.placementPreviewGroup.traverse((child: THREE.Object3D) => {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose();
          (child.material as THREE.Material).dispose();
        }
      });
      this.placementPreviewGroup = null;
    }
    this.clearGateNeighborFloorHints();
    this.clearRepositionGateGhost();
    this.clearRepositionObstacleGhost();
  }

  /** Build bar gate tool: show exit/front neighbor tint while hovering a valid anchor tile. */
  setGateFloorHintsActive(on: boolean): void {
    this.gateFloorHintsActive = on;
    if (!on) {
      this.clearGateNeighborFloorHints();
    }
  }

  private clearGateNeighborFloorHints(): void {
    if (this.gateNeighborExitHint) {
      this.gateNeighborExitHint.visible = false;
    }
    if (this.gateNeighborFrontHint) {
      this.gateNeighborFrontHint.visible = false;
    }
  }

  private clearRepositionGateGhost(): void {
    if (!this.repositionGateGhostGroup) {
      this.repositionGateGhostSig = "";
      return;
    }
    this.scene.remove(this.repositionGateGhostGroup);
    this.repositionGateGhostGroup.traverse((child: THREE.Object3D) => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
      }
    });
    this.repositionGateGhostGroup = null;
    this.repositionGateGhostSig = "";
  }

  private clearRepositionObstacleGhost(): void {
    if (!this.repositionObstacleGhostGroup) {
      this.repositionObstacleGhostSig = "";
      return;
    }
    this.scene.remove(this.repositionObstacleGhostGroup);
    this.repositionObstacleGhostGroup.traverse((child: THREE.Object3D) => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
      }
    });
    this.repositionObstacleGhostGroup = null;
    this.repositionObstacleGhostSig = "";
  }

  /**
   * Gate move preview: exit/front at hover follow live panel edits (opening rotation) and anchor delta.
   */
  private resolveGateRepositionPreviewAtHover(hover: {
    x: number;
    z: number;
  }): { gx: number; gz: number; ex: number; ez: number } | null {
    const h = this.repositionGateHint;
    if (!h) return null;
    const g = this.inspectorSelectionObstacle?.gate;
    const baseEx = g?.exitX ?? h.exitX;
    const baseEz = g?.exitZ ?? h.exitZ;
    return {
      gx: hover.x,
      gz: hover.z,
      ex: baseEx + (hover.x - h.fromX),
      ez: baseEz + (hover.z - h.fromZ),
    };
  }

  private syncRepositionGateGhost(
    hoverGx: number,
    hoverGz: number,
    p: { gx: number; gz: number; ex: number; ez: number }
  ): void {
    const hint = this.repositionGateHint;
    if (!hint) {
      this.clearRepositionGateGhost();
      return;
    }
    const ins = this.inspectorSelectionObstacle;
    const colorRgb = resolveBlockColorRgb(
      ins ?? { colorRgb: hint.colorRgb, colorId: hint.colorId }
    );
    const quarter = ins?.quarter ?? hint.quarter;
    const half = ins?.half ?? hint.half;
    const rampDir = ins?.rampDir ?? hint.rampDir;
    const admin = ins?.gate?.adminAddress ?? hint.adminAddress;
    const auth = ins?.gate?.authorizedAddresses ?? hint.authorizedAddresses;
    const meta: BlockStyleProps = {
      passable: false,
      quarter,
      half,
      hex: false,
      pyramid: false,
      pyramidBaseScale: 1,
      hexRadiusScale: 1,
      sphere: false,
      ramp: false,
      rampDir: rampDir & 3,
      colorRgb,
      gate: {
        adminAddress: admin,
        authorizedAddresses: [...auth],
        exitX: p.ex,
        exitZ: p.ez,
      },
    };
    const sig = `${hoverGx}|${hoverGz}|${p.ex}|${p.ez}|${colorRgb}|${quarter}|${half}|${rampDir & 3}|${admin}|${auth.join(",")}`;
    const hVis = this.obstacleHeight(meta);
    const vis = this.blockVisualScale;
    const yWorld = hint.fromYLevel * BLOCK_SIZE + (hVis * vis) / 2;
    if (this.repositionGateGhostSig === sig && this.repositionGateGhostGroup) {
      this.repositionGateGhostGroup.position.set(hoverGx, yWorld, hoverGz);
      return;
    }
    this.clearRepositionGateGhost();
    this.repositionGateGhostSig = sig;
    this.repositionGateGhostGroup = this.makeBlockMesh(meta, {
      ghost: true,
      tileX: hoverGx,
      tileZ: hoverGz,
    });
    this.repositionGateGhostGroup.position.set(hoverGx, yWorld, hoverGz);
    this.scene.add(this.repositionGateGhostGroup);
  }

  private syncRepositionObstacleGhost(
    hoverGx: number,
    hoverGz: number,
    meta: BlockStyleProps
  ): void {
    const yLevel = this.nextOpenLevelAt(hoverGx, hoverGz);
    if (yLevel === null) {
      this.clearRepositionObstacleGhost();
      return;
    }
    const hVis = this.obstacleHeight(meta);
    const vis = this.blockVisualScale;
    const yWorld = yLevel * BLOCK_SIZE + (hVis * vis) / 2;
    const styleSig = this.placementPreviewStyleSignature(meta);
    const sig = `${hoverGx}|${hoverGz}|${yLevel}|${styleSig}`;
    if (
      this.repositionObstacleGhostSig === sig &&
      this.repositionObstacleGhostGroup
    ) {
      this.repositionObstacleGhostGroup.position.set(hoverGx, yWorld, hoverGz);
      return;
    }
    this.clearRepositionObstacleGhost();
    this.repositionObstacleGhostSig = sig;
    this.repositionObstacleGhostGroup = this.makeBlockMesh(meta, {
      ghost: true,
      tileX: hoverGx,
      tileZ: hoverGz,
    });
    this.repositionObstacleGhostGroup.position.set(hoverGx, yWorld, hoverGz);
    this.scene.add(this.repositionObstacleGhostGroup);
  }

  private ensureGateNeighborHintMeshes(): void {
    if (this.gateNeighborExitHint && this.gateNeighborFrontHint) {
      return;
    }
    const mk = (): THREE.Mesh => {
      const m = new THREE.Mesh(this.placementHintGeom, this.gateNeighborBadMat);
      m.rotation.x = -Math.PI / 2;
      m.renderOrder = 2;
      m.visible = false;
      this.scene.add(m);
      return m;
    };
    this.gateNeighborExitHint = mk();
    this.gateNeighborFrontHint = mk();
  }

  playerOccupiesFloorTile(tx: number, tz: number): boolean {
    if (this.selfMesh) {
      const t = this.selfTile();
      if (t.x === tx && t.y === tz) return true;
    }
    for (const g of this.others.values()) {
      const t = snapFloorTile(g.position.x, g.position.z);
      if (t.x === tx && t.y === tz) return true;
    }
    return false;
  }

  /**
   * Exit/front gate hint: local player may stand on that tile while aiming; only **other**
   * avatars count as blocking (matches server gate neighbor rules).
   */
  private gateNeighborExitFrontTileBlockedByOthers(tx: number, tz: number): boolean {
    for (const g of this.others.values()) {
      const t = snapFloorTile(g.position.x, g.position.z);
      if (t.x === tx && t.y === tz) return true;
    }
    return false;
  }

  private syncGateNeighborFloorHints(p: {
    gx: number;
    gz: number;
    ex: number;
    ez: number;
  }): void {
    this.ensureGateNeighborHintMeshes();
    const frontX = p.gx * 2 - p.ex;
    const frontZ = p.gz * 2 - p.ez;
    const { exitOk, frontOk } = gatePassageNeighborHintsOk({
      roomId: this.roomId,
      gx: p.gx,
      gz: p.gz,
      ex: p.ex,
      ez: p.ez,
      placed: this.placedObjects,
      extraWalkable: this.extraFloorKeys,
      baseRemoved:
        this.removedBaseFloorKeys.size > 0 ? this.removedBaseFloorKeys : undefined,
      noWalkFloor: this.noWalkFloorArg(),
      signboardOnGateTile: this.signboards.has(tileKey(p.gx, p.gz)),
      playerOnTile: (x, z) => {
        if (x === p.ex && z === p.ez) {
          return this.gateNeighborExitFrontTileBlockedByOthers(x, z);
        }
        if (x === frontX && z === frontZ) {
          return this.gateNeighborExitFrontTileBlockedByOthers(x, z);
        }
        return this.playerOccupiesFloorTile(x, z);
      },
    });
    const exitM = this.gateNeighborExitHint!;
    const frontM = this.gateNeighborFrontHint!;
    exitM.position.set(p.ex, 0.024, p.ez);
    frontM.position.set(frontX, 0.024, frontZ);
    exitM.material = exitOk ? this.gateNeighborOkMat : this.gateNeighborBadMat;
    frontM.material = frontOk ? this.gateNeighborOkMat : this.gateNeighborBadMat;
    exitM.visible = true;
    frontM.visible = true;
  }

  private withinBuildReach(x: number, z: number): boolean {
    if (!this.selfMesh) return false;
    const here = this.selfTile();
    return Math.hypot(here.x - x, here.y - z) <= this.placeRadiusBlocks + 1e-6;
  }

  /** The tile a moved block may go to: the ghost and the click ask the same question. */
  private tryObstacleMoveTile(
    clientX: number,
    clientY: number
  ): { x: number; z: number } | null {
    if (!this.selfMesh || !this.repositionFrom || this.repositionBillboardId) {
      return null;
    }
    const dest = this.pickFloor(clientX, clientY);
    if (!dest || !this.tileWalkable(dest)) return null;
    if (this.noBuildTile(dest.x, dest.y)) return null;
    if (!this.withinBuildReach(dest.x, dest.y)) return null;
    if (this.playerOccupiesFloorTile(dest.x, dest.y)) return null;
    if (this.hasAnyBlockAtTile(dest.x, dest.y)) return null;
    return { x: dest.x, z: dest.y };
  }

  private previewRepositionAt(clientX: number, clientY: number): void {
    if (this.repositionBillboardId) {
      this.syncBillboardRepositionPreviews(clientX, clientY);
    } else {
      this.refreshGateNeighborTileHints(clientX, clientY, null);
    }
  }

  /** Sends the move when the tile can take it. Otherwise the move stays open for another try. */
  private commitRepositionAt(clientX: number, clientY: number): void {
    const from = this.repositionFrom;
    if (!from || !this.selfMesh) return;
    const dest = this.pickFloor(clientX, clientY);
    if (!dest) return;
    if (!this.tileWalkable(dest)) return;
    if (this.buildTapRefused(dest.x, dest.y)) return;
    if (this.noBuildTile(dest.x, dest.y)) return;
    const here = this.selfTile();
    if (here.x === dest.x && here.y === dest.y) return;
    const bbId = this.repositionBillboardId;
    if (bbId) {
      const spec = this.billboardSpecs.get(bbId);
      if (!spec) return;
      const nAx = spec.anchorX + (dest.x - from.x);
      const nAz = spec.anchorZ + (dest.y - from.y);
      if (
        !this.isBillboardFootprintValidForMove(
          nAx,
          nAz,
          spec.orientation,
          this.repositionDraftYaw,
          bbId
        )
      ) {
        return;
      }
      const sameCell = dest.x === from.x && dest.y === from.y;
      if (!sameCell) {
        const destTiles = billboardFootprintTilesXZ(
          nAx,
          nAz,
          spec.orientation,
          this.repositionDraftYaw
        );
        for (const t of destTiles) {
          if (here.x === t.x && here.y === t.z) return;
        }
      }
    } else if (
      !this.repositionAttentionMarker &&
      !this.tryObstacleMoveTile(clientX, clientY)
    ) {
      return;
    }
    this.moveBlockHandler?.(from.x, from.y, dest.x, dest.y);
    this.cancelReposition();
  }

  private refreshGateNeighborTileHints(
    clientX: number,
    clientY: number,
    placeTile: { x: number; z: number } | null
  ): void {
    const dirs: readonly [number, number][] = [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ];
    if (
      this.gateFloorHintsActive &&
      placeTile &&
      !this.repositionFrom &&
      !this.billboardPlacementPreview
    ) {
      const [dx, dz] = dirs[this.placementRampDir & 3]!;
      this.syncGateNeighborFloorHints({
        gx: placeTile.x,
        gz: placeTile.z,
        ex: placeTile.x + dx,
        ez: placeTile.z + dz,
      });
      return;
    }
    if (this.repositionGateHint && this.repositionFrom && !this.repositionBillboardId) {
      this.clearRepositionObstacleGhost();
      const hover = this.tryObstacleMoveTile(clientX, clientY);
      if (hover) {
        const preview = this.resolveGateRepositionPreviewAtHover(hover);
        if (preview) {
          this.syncGateNeighborFloorHints(preview);
          this.syncRepositionGateGhost(hover.x, hover.z, preview);
        }
      } else {
        this.clearGateNeighborFloorHints();
        this.clearRepositionGateGhost();
      }
      return;
    }
    if (
      this.repositionFrom &&
      !this.repositionBillboardId &&
      !this.repositionGateHint &&
      this.selfMesh
    ) {
      this.clearRepositionGateGhost();
      const hover = this.tryObstacleMoveTile(clientX, clientY);
      const from = this.repositionFrom;
      const meta = this.placedObjects.get(
        blockKey(from.x, from.y, this.repositionSourceYLevel)
      );
      if (hover && meta) {
        this.syncRepositionObstacleGhost(hover.x, hover.z, meta);
      } else {
        this.clearRepositionObstacleGhost();
      }
      return;
    }
    this.clearGateNeighborFloorHints();
    this.clearRepositionGateGhost();
    this.clearRepositionObstacleGhost();
  }

  private clearTeleporterPlacementPreview(): void {
    this.teleporterPreviewPillarSig = "";
    if (this.teleporterPreviewPillarMesh) {
      this.scene.remove(this.teleporterPreviewPillarMesh);
      this.teleporterPreviewPillarMesh.geometry.dispose();
      (this.teleporterPreviewPillarMesh.material as THREE.Material).dispose();
      this.teleporterPreviewPillarMesh = null;
    }
  }

  private syncTeleporterPlacementPreviewAt(
    wx: number,
    wz: number,
    wyLevel: number
  ): void {
    if (this.placementPreviewGroup) {
      this.scene.remove(this.placementPreviewGroup);
      this.placementPreviewGroup.traverse((child: THREE.Object3D) => {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose();
          (child.material as THREE.Material).dispose();
        }
      });
      this.placementPreviewGroup = null;
      this.placementPreviewStyleSig = "";
    }
    const valid = this.canPlaceTeleporterAtTile(wx, wz, wyLevel);
    if (!valid) {
      if (this.teleporterPreviewPillarMesh) {
        this.teleporterPreviewPillarMesh.visible = false;
      }
      this.placementPreviewAnchor = null;
      return;
    }
    const colorRgb = this.placementColorRgb;
    const sig = `tp|${colorRgb}|${this.blockVisualScale}`;
    if (!this.teleporterPreviewPillarMesh || this.teleporterPreviewPillarSig !== sig) {
      this.clearTeleporterPlacementPreview();
      this.teleporterPreviewPillarSig = sig;
      this.teleporterPreviewPillarMesh = this.createPortalPillarMesh(wx, wz, {
        dim: true,
        pillarColorRgb: colorRgb,
      });
      this.scene.add(this.teleporterPreviewPillarMesh);
    } else {
      this.teleporterPreviewPillarMesh.position.set(
        wx,
        0.01 + TERRAIN_TILE_DOOR_MARKER_HEIGHT / 2,
        wz
      );
      this.teleporterPreviewPillarMesh.visible = true;
    }
    this.placementPreviewAnchor = { x: wx, z: wz, y: wyLevel };
  }

  private syncPlacementPreviewAt(wx: number, wz: number, wyLevel: number): void {
    if (this.teleporterPlacementPreviewActive) {
      this.syncTeleporterPlacementPreviewAt(wx, wz, wyLevel);
      return;
    }
    if (this.attentionMarkerToolActive) {
      this.syncAttentionMarkerPlacementPreviewAt(wx, wz);
      return;
    }
    this.clearTeleporterPlacementPreview();
    const meta =
      this.inspectorPlacementPreviewKind === "signpost"
        ? this.signpostPlacementPreviewMeta()
        : this.inspectorPlacementPreviewKind === "dice"
          ? this.diePlacementPreviewMeta()
          : this.placementPreviewMetaForNewBlock();
    const sig = this.placementPreviewStyleSignature(meta);
    const h = this.obstacleHeight(meta);
    const vis = this.blockVisualScale;
    const yWorld = wyLevel * BLOCK_SIZE + (h * vis) / 2;
    if (!this.placementPreviewGroup || this.placementPreviewStyleSig !== sig) {
      if (this.placementPreviewGroup) {
        this.scene.remove(this.placementPreviewGroup);
        this.placementPreviewGroup.traverse((child: THREE.Object3D) => {
          if (child instanceof THREE.Mesh) {
            child.geometry.dispose();
            (child.material as THREE.Material).dispose();
          }
        });
        this.placementPreviewGroup = null;
      }
      this.placementPreviewStyleSig = sig;
      this.placementPreviewGroup = this.makeBlockMesh(meta, {
        ghost: true,
        tileX: wx,
        tileZ: wz,
      });
      this.scene.add(this.placementPreviewGroup);
    }
    this.placementPreviewAnchor = { x: wx, z: wz, y: wyLevel };
    this.placementPreviewGroup!.position.set(wx, yWorld, wz);
    this.placementPreviewGroup!.visible = true;
  }

  private syncAttentionMarkerPlacementPreviewAt(wx: number, wz: number): void {
    this.clearTeleporterPlacementPreview();
    const hoverHeight =
      this.inspectorAttentionMarkerPreview?.hoverHeight ?? 1;
    const sizePercent =
      this.inspectorAttentionMarkerPreview?.sizePercent ?? 100;
    const colorRgb =
      this.inspectorAttentionMarkerPreview?.colorRgb ?? this.placementColorRgb;
    const sig = `am|${colorRgb}|${hoverHeight}|${sizePercent}`;
    const baseY = this.attentionMarkerBaselineY(wx, wz);
    const yWorld = baseY + attentionMarkerHoverLift(hoverHeight);
    if (!this.placementPreviewGroup || this.placementPreviewStyleSig !== sig) {
      if (this.placementPreviewGroup) {
        this.scene.remove(this.placementPreviewGroup);
        this.placementPreviewGroup.traverse((child: THREE.Object3D) => {
          if (child instanceof THREE.Mesh) {
            child.geometry.dispose();
            const mat = child.material;
            if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
            else mat.dispose();
          }
        });
        this.placementPreviewGroup = null;
      }
      this.placementPreviewStyleSig = sig;
      this.placementPreviewGroup = makeAttentionMarkerGroup(colorRgb, {
        ghost: true,
      });
      this.placementPreviewGroup.scale.setScalar(
        attentionMarkerScaleFromPercent(sizePercent)
      );
      this.scene.add(this.placementPreviewGroup);
    }
    this.placementPreviewAnchor = { x: wx, z: wz, y: 0 };
    this.placementPreviewGroup!.position.set(wx, yWorld, wz);
    this.placementPreviewGroup!.visible = true;
  }

  private topBlockAtTile(x: number, z: number): { y: number; meta: BlockStyleProps } | null {
    for (let y = MAX_BLOCK_STACK_LEVEL; y >= 0; y--) {
      const meta = this.placedObjects.get(`${x},${z},${y}`);
      if (meta) return { y, meta };
    }
    return null;
  }

  private pickWalkableTile(
    clientX: number,
    clientY: number
  ): FloorTile | null {
    const t = this.pickFloor(clientX, clientY);
    if (!t) return null;
    return this.tileWalkable(t) ? t : null;
  }

  private pickActiveMineableClaimAtScreen(
    clientX: number,
    clientY: number
  ): { x: number; z: number; y: number } | null {
    if (!this.claimBlockHandler) return null;
    const bk = this.pickBlockKey(clientX, clientY);
    if (!bk) return null;
    const bm = this.placedObjects.get(bk);
    if (!bm?.claimable || !bm.active || bm.passable) return null;
    const parts = bk.split(",").map(Number);
    const bx = parts[0];
    const bz = parts[1];
    if (bx === undefined || bz === undefined) return null;
    const byRaw = parts[2];
    const by =
      parts.length >= 3 && Number.isFinite(byRaw)
        ? Math.max(0, Math.min(2, Math.floor(byRaw!)))
        : 0;
    return { x: bx, z: bz, y: by };
  }

  /**
   * @param skipRefresh Pass true when the caller will immediately call `tryExecuteWalkNavigationAt`
   * (avoids one frame with no path line between preview clear and committed goal).
   */
  private clearPendingPrimaryWalk(skipRefresh = false): void {
    const p = this.pendingPrimaryWalk;
    if (!p) return;
    this.pendingPrimaryWalk = null;
    this.pathPreviewGoal = null;
    try {
      const el = this.renderer.domElement;
      if (el.hasPointerCapture?.(p.pointerId)) {
        el.releasePointerCapture(p.pointerId);
      }
    } catch {
      /* ignore */
    }
    if (!skipRefresh) {
      this.refreshPathLine();
    }
  }

  /**
   * Resolve a deferred-walk destination from a screen point (same rules as executing a walk).
   * Active claimable (minable) blocks return null - mining starts via primary click on the
   * block or the world context menu, not via this walk goal.
   */
  private resolveWalkNavigationGoalAt(
    clientX: number,
    clientY: number
  ): {
    ft: FloorTile;
    layer: 0 | 1;
    suppressCantMoveMessage?: boolean;
  } | null {
    if (!this.selfMesh) return null;
    if (this.floorExpandMode) return null;

    if (this.buildMode) {
      const dest = this.pickFloor(clientX, clientY);
      if (!dest || !this.tileWalkable(dest)) return null;
      const here = this.selfTile();
      const dx = here.x - dest.x;
      const dz = here.y - dest.y;
      const distance = Math.hypot(dx, dz);
      if (distance <= this.placeRadiusBlocks + 1e-6) return null;
      const k = tileKey(dest.x, dest.y);
      if (
        this.blockingTileKeys.has(k) &&
        !this.selfPassableBlockingFloorTile(dest.x, dest.y)
      ) {
        return null;
      }
      return { ft: dest, layer: 0 };
    }

    const blockForWalk = this.pickBlockKey(clientX, clientY, true);
    if (blockForWalk) {
      const onto = this.walkOntoTileOf(blockForWalk);
      if (onto) return { ft: onto, layer: 0 };
      const bm = this.placedObjects.get(blockForWalk);
      if (bm) {
        if (bm.claimable && bm.active && !bm.passable) {
          return null;
        }
        if (!bm.passable && !bm.ramp) {
          const [bx, bz] = blockForWalk.split(",").map(Number);
          if (bx === undefined || bz === undefined) return null;
          /** Gates / Unlock Pads: not rooftop platforms. Unlocked pad is a floor crossing. */
          if (bm.gate) {
            return null;
          }
          if (bm.unlockPad?.instanceId) {
            if (this.unlockedPadInstanceIds.has(bm.unlockPad.instanceId)) {
              return { ft: { x: bx, y: bz }, layer: 0 };
            }
            return null;
          }
          return this.walkGoalAtBlock({ x: bx, y: bz });
        }
      }
    }
    const floor = this.pickFloor(clientX, clientY);
    if (floor && this.floorTileNavigableForWalk(floor)) return { ft: floor, layer: 0 };
    // The floor around a closed gate or a locked Unlock Pad answers like the thing itself.
    const standing = floor && this.placedObjects.get(blockKey(floor.x, floor.y, 0));
    if (standing?.gate || standing?.unlockPad) return null;
    // Click-toward-tap: an off-tile / non-walkable click still walks to the nearest walkable
    // tile under the cursor, so the player heads in the tapped direction.
    const raw = this.pickFloorRaw(clientX, clientY);
    const dest = raw && this.nearestWalkableTileToWorld(raw.x, raw.z);
    return dest && { ft: dest, layer: 0 };
  }

  /**
   * The tile a picked thing stands on, when it is something to walk onto or into: the light of a
   * door or teleporter, a ramp, a block without collision. Not the floor seen behind it.
   */
  private walkOntoTileOf(key: string): FloorTile | null {
    const meta = this.placedObjects.get(key);
    if (meta ? !meta.passable && !meta.ramp : !this.doorMarkerMeshes.has(key)) return null;
    const [x, z] = key.split(",").map(Number);
    const tile: FloorTile = { x: x!, y: z! };
    return this.floorTileNavigableForWalk(tile) ? tile : null;
  }

  /** Nearest walkable (non-blocked) tile to a world ground point, searched in expanding rings. */
  private nearestWalkableTileToWorld(wx: number, wz: number): FloorTile | null {
    const c = snapFloorTile(wx, wz);
    const maxR = 16;
    for (let r = 0; r <= maxR; r++) {
      let best: FloorTile | null = null;
      let bestD = Infinity;
      for (let dx = -r; dx <= r; dx++) {
        for (let dz = -r; dz <= r; dz++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue; // ring perimeter only
          const tx = c.x + dx;
          const tz = c.y + dz;
          const t: FloorTile = { x: tx, y: tz };
          if (!this.tileWalkable(t)) continue;
          const k = tileKey(tx, tz);
          if (
            this.blockingTileKeys.has(k) &&
            !this.selfPassableBlockingFloorTile(tx, tz)
          ) {
            continue;
          }
          const d = Math.hypot(tx - wx, tz - wz);
          if (d < bestD) {
            bestD = d;
            best = t;
          }
        }
      }
      if (best) return best;
    }
    return null;
  }

  /**
   * True when a normally solid floor obstacle is open for the local player
   * (open gate or granted Unlock Pad).
   */
  private selfPassableBlockingFloorTile(tx: number, tz: number): boolean {
    const meta =
      this.placedObjects.get(blockKey(tx, tz, 0)) ??
      this.placedObjects.get(tileKey(tx, tz));
    if (!meta || !this.selfAddress) return false;
    if (
      isGatePassableForMover(
        meta,
        this.selfAddress.replace(/\s+/g, "").toUpperCase(),
        Date.now(),
        this.roomId
      )
    ) {
      return true;
    }
    return isUnlockPadPassableForMover(meta, this.unlockedPadInstanceIds);
  }

  /** @deprecated Prefer {@link selfPassableBlockingFloorTile}. */
  private selfGatePassFloorTile(tx: number, tz: number): boolean {
    return this.selfPassableBlockingFloorTile(tx, tz);
  }

  /** Floor tile the local player can path onto (walkable base/extra + open gate / Unlock Pad). */
  private floorTileNavigableForWalk(ft: FloorTile): boolean {
    if (!this.tileWalkable(ft)) return false;
    const k = tileKey(ft.x, ft.y);
    if (
      this.blockingTileKeys.has(k) &&
      !this.selfPassableBlockingFloorTile(ft.x, ft.y)
    ) {
      return false;
    }
    return true;
  }

  /**
   * Where a tap on a solid block walks to: onto it when a ramp leads there, else beside it. When
   * there is no way at all, or nowhere closer to go, its top, so that the walk is refused.
   */
  private walkGoalAtBlock(block: FloorTile): { ft: FloorTile; layer: 0 | 1 } {
    const top = { ft: block, layer: 1 as const };
    const { x, y, z } = this.selfMesh!.position;
    const here = snapFloorTile(x, z);
    const moverCtx = this.pathfindMover();
    const layer = inferStartLayerClient(x, z, y, this.placedObjects, moverCtx, this.roomId);
    if (this.remainingTerrainPathForLine(here, layer, top, moverCtx)) return top;
    if (Math.abs(here.x - block.x) + Math.abs(here.y - block.y) === 1) {
      // Beside it already. On the way past it, the tap means "stop here".
      return this.walkAhead.route || this.selfMoveOrder ? { ft: here, layer } : top;
    }
    const side = this.remainingTerrainPathForLine(here, layer, top, moverCtx, true)?.at(-1);
    return side ? { ft: { x: side.x, y: side.z }, layer: side.layer } : top;
  }

  /**
   * Cardinal floor neighbor of a block with a valid path from the current pose; prefers shorter routes.
   */
  private findBestAdjacentStandForBlockClaim(
    blockX: number,
    blockZ: number
  ): FloorTile | null {
    if (!this.selfMesh) return null;
    const cands: FloorTile[] = [
      { x: blockX + 1, y: blockZ },
      { x: blockX - 1, y: blockZ },
      { x: blockX, y: blockZ + 1 },
      { x: blockX, y: blockZ - 1 },
    ];
    const here = snapFloorTile(this.selfMesh.position.x, this.selfMesh.position.z);
    const moverCtx = this.pathfindMover();
    const startLayer = inferStartLayerClient(
      this.selfMesh.position.x,
      this.selfMesh.position.z,
      this.selfMesh.position.y,
      this.placedObjects,
      moverCtx,
      this.roomId
    );
    let best: { ft: FloorTile; len: number } | null = null;
    for (const ft of cands) {
      if (!this.floorTileNavigableForWalk(ft)) continue;
      const remaining = pathfindTerrain(
        here.x,
        here.y,
        startLayer,
        ft.x,
        ft.y,
        0,
        this.placedObjects,
        this.extraFloorKeys,
        this.roomId,
        this.removedBaseFloorKeys.size > 0 ? this.removedBaseFloorKeys : undefined,
        moverCtx ?? undefined,
        this.noWalkFloorArg()
      );
      if (!remaining || remaining.length < 2) continue;
      const len = remaining.length;
      if (!best || len < best.len) best = { ft, len };
    }
    return best?.ft ?? null;
  }

  /** Show the route the player would take if they release at the current pick (pointerdown). */
  private previewWalkNavigationAt(clientX: number, clientY: number): void {
    if (!this.selfMesh) return;
    // worldcup: pitch preview points straight at the raw float pick.
    if (this.isWorldcupFreeMoveRoom() && !this.buildMode && !this.floorExpandMode) {
      if (this.worldcupPitchMovementMode === "joystick") {
        this.pathPreviewGoal = null;
        this.refreshPathLine();
        return;
      }
      const hit = this.pickFloorRaw(clientX, clientY);
      if (hit) {
        // Preview clamps to the outfield wall (bounds + margin), matching tryFieldFreeWalkAt so the
        // dashed line lands where the avatar will actually stop when you tap toward the stands.
        const b = this.worldcupFieldMoveBounds();
        const fx = Math.max(b.minX, Math.min(b.maxX, hit.x));
        const fz = Math.max(b.minZ, Math.min(b.maxZ, hit.z));
        this.pathPreviewGoal = {
          ft: snapFloorTile(fx, fz),
          layer: 0,
          world: { x: fx, z: fz },
        };
        this.refreshPathLine();
        return;
      }
    }
    this.pathPreviewGoal = this.resolveWalkNavigationGoalAt(clientX, clientY);
    this.refreshPathLine();
  }

  /**
   * Prepare a walk picked on the minimap. The spot can be in a part of the room that is
   * not loaded here, so the server picks the tile and the path line follows its answer.
   * @returns whether to send the walk.
   */
  beginMapWalk(x: number, z: number): boolean {
    if (!this.selfMesh || this.streamObserverMode) return false;
    const here = snapFloorTile(this.selfMesh.position.x, this.selfMesh.position.z);
    if (here.x === x && here.y === z) return false;
    this.clearMapWalk();
    this.pendingGateAdjacentInteract = null;
    this.pathPreviewGoal = null;
    this.pathGoal = null;
    this.refreshPathLine();
    this.mapWalk = {
      prevWalkId: this.selfMoveOrder?.walkId ?? this.lastSelfPlayback?.walkId,
      timer: setTimeout(() => {
        this.mapWalk = null;
        this.showSelfPlayerActionMessage("I can't move here");
      }, 1500),
    };
    return true;
  }

  private clearMapWalk(): void {
    if (!this.mapWalk) return;
    clearTimeout(this.mapWalk.timer);
    this.mapWalk = null;
  }

  /** Tile the player is walking to, if any. */
  getWalkGoal(): { x: number; z: number } | null {
    return this.pathGoal ? { x: this.pathGoal.ft.x, z: this.pathGoal.ft.y } : null;
  }

  /**
   * Commit a resolved walk goal: refresh path, optionally send `moveTo` via `tileClickHandler`.
   * @returns whether the player still needs to move (`sent`), is already there (`at_goal`), or cannot (`failed`).
   */
  private commitResolvedWalkGoal(goal: {
    ft: FloorTile;
    layer: 0 | 1;
    suppressCantMoveMessage?: boolean;
  }): "sent" | "at_goal" | "failed" {
    if (!this.selfMesh || !this.tileClickHandler) return "failed";
    if (this.pendingGateAdjacentInteract && !this.gateWalkQueuedFromGame) {
      this.pendingGateAdjacentInteract = null;
    }
    this.clearMapWalk();
    this.unsentClick = null;
    this.pathGoal = goal;
    const outcome = this.refreshPathLine();
    if (outcome === "no_path") {
      if (!goal.suppressCantMoveMessage) {
        this.showSelfPlayerActionMessage("I can't move here");
      }
      this.reportMovementWatchIntent({
        x: goal.ft.x,
        z: goal.ft.y,
        layer: goal.layer,
        reason: "no_path",
      });
      this.pathGoal = null;
      this.refreshPathLine();
      return "failed";
    }
    if (outcome === "no_goal") {
      this.pathGoal = null;
      this.refreshPathLine();
      return "failed";
    }
    if (outcome === "at_goal") {
      this.pathGoal = null;
      this.refreshPathLine();
      // Walking on from here, a click on the tile being crossed means "stop here".
      const end = (this.walkAhead.route ?? this.selfMoveOrder)?.path.at(-1);
      if (!end || (end.x === goal.ft.x && end.z === goal.ft.y)) return "at_goal";
    }
    // Two routes can be equally short: take the one from this tile, as the server will.
    if (this.pathLineCache?.idx) {
      this.pathLineCache = null;
      this.refreshPathLine();
    }
    const seq = this.serverAnswersClicks ? ++this.clickSeq : undefined;
    const sent = this.tileClickHandler(goal.ft.x, goal.ft.y, goal.layer, seq);
    if (sent === false) this.unsentClick = { x: goal.ft.x, z: goal.ft.y, layer: goal.layer };
    if (sent && seq !== undefined && this.canWalkAhead()) {
      const end = { x: goal.ft.x, z: goal.ft.y, layer: goal.layer };
      const path = this.lastTerrainPath?.slice(1) ?? [end];
      const walk = { address: this.selfAddress, path, speed: SERVER_PLAYER_MOVE_SPEED };
      this.walkAhead.start(walk, this.selfMesh.position, seq, performance.now());
      this.requestRender(400);
    }
    return "sent";
  }

  /** Whether the server will answer a click with the walk we expect. */
  private canWalkAhead(): boolean {
    const tag = this.mosquitoTagSnap?.phase ?? "idle";
    return (
      this.serverAnswersClicks &&
      !this.lastClickRefused &&
      !this.isWorldcupFreeMoveRoom() &&
      normalizeRoomId(this.roomId) !== CANVAS_ROOM_ID &&
      !isWildsRoomId(normalizeRoomId(this.roomId)) &&
      !roomUsesSpatialInterest(this.roomBounds) &&
      !this.roomChangePending &&
      !this.selfPlayerSnapshot?.frozen &&
      (tag === "idle" || tag === "calling") &&
      // The avatar trails a walk that it did not start itself, so the server is further along.
      (this.walkAhead.route !== null || !this.selfMoveOrder)
    );
  }

  setServerAnswersClicks(on: boolean): void {
    this.serverAnswersClicks = on;
  }

  applyMoveAck(msg: MoveAckWire): void {
    this.lastClickRefused = msg.walkId === undefined;
    if (!this.selfTargetPos) return;
    if (!this.walkAhead.answer(msg, this.serverSelf(this.selfTargetPos), performance.now())) {
      this.pathGoal = null;
    }
    this.requestRender(400);
  }

  private serverSelf(pose: THREE.Vector3): ServerSelf {
    return {
      pose,
      walking: this.selfMoveOrder !== null,
      walk: this.selfMoveOrder ?? this.lastSelfPlayback,
    };
  }

  /**
   * Where the server has us. The avatar can be ahead of it (`WalkAhead`), so everything the server
   * checks by our place goes by this one.
   */
  private selfPlace(): THREE.Vector3 {
    return this.walkAhead.active && this.selfTargetPos
      ? this.selfTargetPos
      : this.selfMesh!.position;
  }

  /** Put the avatar where the server has us. One that walks ahead slides there by itself. */
  private placeSelfMesh(x: number, y: number, z: number): void {
    if (!this.walkAhead.active) this.selfMesh?.position.set(x, y, z);
  }

  private selfTile(): FloorTile {
    const { x, z } = this.selfPlace();
    return snapFloorTile(x, z);
  }

  /**
   * After a reconnect: the server ended our walk when the connection was lost, or never heard of
   * it. Ask for the rest of it and go on from where the avatar is, instead of jumping back. From
   * too far away it does jump, and then only a click that the server never heard of still counts.
   */
  resumeWalk(): void {
    const r = this.walkToResume;
    this.walkToResume = null;
    if (!r || !this.selfMesh || !this.selfTargetPos || !this.canWalkAhead()) return;
    const { x, z } = this.selfTargetPos;
    const reach = (SKIP_MAX_MS / 1000) * SERVER_PLAYER_MOVE_SPEED;
    if (Math.hypot(r.goal.x - x, r.goal.z - z) < 0.5) return;
    const far = Math.hypot(r.from.x - x, r.from.z - z) > reach;
    if (far && r.heard) return;
    const ft = { x: r.goal.x, y: r.goal.z };
    const goal = { ft, layer: r.goal.layer, suppressCantMoveMessage: true };
    if (this.commitResolvedWalkGoal(goal) !== "sent" || !this.walkAhead.active || far) return;
    this.walkAhead.goOnFrom(r.from, performance.now());
    this.selfMesh.position.copy(r.from);
    this.snapCameraToSelf(r.from.x, r.from.y, r.from.z);
  }

  private tryRemoveFloorTileAt(x: number, z: number): boolean {
    if (!this.floorExpandMode) return false;
    if (this.noWalkFloorBrushActive) {
      return this.tryClearNoWalkFloorAt(x, z);
    }
    if (!this.removeExtraFloorHandler) return false;
    // Rooms with a build rule manage their own floor area: it is painted, never removed.
    if (this.buildTileRule) return false;
    if (!this.tileWithinPlaceRadius(x, z)) return false;
    const k = tileKey(x, z);
    if (this.extraFloorKeys.has(k) && !isBaseTile(x, z, this.roomId)) {
      if (this.hasAnyBlockAtTile(x, z)) return false;
      this.removeExtraFloorHandler(x, z);
      return true;
    }
    if (!isBuiltinRoomId(this.roomId) && isBaseTile(x, z, this.roomId)) {
      if (this.hasAnyBlockAtTile(x, z)) return false;
      this.removeExtraFloorHandler(x, z);
      return true;
    }
    return false;
  }

  private isFloorRecolorTarget(x: number, z: number): boolean {
    const k = tileKey(x, z);
    if (this.extraFloorKeys.has(k) && !isBaseTile(x, z, this.roomId)) {
      return true;
    }
    return isBaseTile(x, z, this.roomId) && !this.removedBaseFloorKeys.has(k);
  }

  private canPaintFloorTileAt(x: number, z: number): boolean {
    if (!this.floorExpandMode || this.roomEntrySpawnPickHandler) return false;
    if (this.buildTileRule && !this.buildTileRule.canBuild(x, z)) return false;
    if (!this.floorTilePaintable(x, z)) return false;
    return this.tileWithinPlaceRadius(x, z);
  }

  /** Hover / brush preview validity for the active floor tool (color vs No-Walk). */
  private canFloorBrushTargetAt(x: number, z: number): boolean {
    if (this.noWalkFloorBrushActive) {
      return this.canPaintNoWalkFloorAt(x, z);
    }
    return this.canPaintFloorTileAt(x, z);
  }

  private floorTilePaintable(x: number, z: number): boolean {
    const k = tileKey(x, z);

    if (this.isFloorRecolorTarget(x, z)) {
      return true;
    }

    if (this.hasAnyBlockAtTile(x, z)) return false;

    if (!isBuiltinRoomId(this.roomId)) {
      if (this.removedBaseFloorKeys.has(k)) return true;
      if (isBaseTile(x, z, this.roomId)) return false;
    }
    if (this.extraFloorKeys.has(k)) return false;
    return !this.floorTilePastRoomLimit(x, z);
  }

  /** Player rooms can be built outward only until a side reaches the size limit (server enforces). */
  private floorTilePastRoomLimit(x: number, z: number): boolean {
    return (
      usesPlayerRoomZoomCap(this.roomId) &&
      !playerRoomCanGrowTo(this.walkBounds, x, z)
    );
  }

  private canPaintNoWalkFloorAt(x: number, z: number): boolean {
    if (!this.floorExpandMode || !this.noWalkFloorBrushActive) return false;
    if (this.roomEntrySpawnPickHandler) return false;
    if (this.buildTileRule && !this.buildTileRule.canBuild(x, z)) return false;
    if (!this.tileWithinPlaceRadius(x, z)) return false;
    return this.shouldShowWalkableFloorAtKey(tileKey(x, z));
  }

  private tryPaintNoWalkFloorAt(x: number, z: number): boolean {
    if (!this.paintNoWalkFloorHandler) return false;
    const tiles = floorBrushTiles(x, z, this.floorBrushSize);
    const hasValid = tiles.some((t) => this.canPaintNoWalkFloorAt(t.x, t.z));
    if (!hasValid) return false;
    this.paintNoWalkFloorHandler(x, z, this.floorBrushSize);
    return true;
  }

  private tryClearNoWalkFloorAt(x: number, z: number): boolean {
    if (!this.clearNoWalkFloorHandler) return false;
    if (!this.tileWithinPlaceRadius(x, z)) return false;
    const tiles = floorBrushTiles(x, z, this.floorBrushSize);
    const hasMarked = tiles.some((t) =>
      this.noWalkFloorKeys.has(tileKey(t.x, t.z))
    );
    if (!hasMarked) return false;
    this.clearNoWalkFloorHandler(x, z, this.floorBrushSize);
    return true;
  }

  private tryPlaceFloorTileAt(x: number, z: number): boolean {
    if (!this.floorExpandMode) return false;
    if (this.noWalkFloorBrushActive) {
      return this.tryPaintNoWalkFloorAt(x, z);
    }
    if (!this.placeExtraFloorHandler) return false;
    if (this.streamObserverMode) return false;
    const tiles = floorBrushTiles(x, z, this.floorBrushSize);
    const hasValid = tiles.some((t) => this.canPaintFloorTileAt(t.x, t.z));
    if (!hasValid) {
      if (this.tileWithinPlaceRadius(x, z) && this.floorTilePastRoomLimit(x, z)) {
        this.showFloatingText(
          x,
          z,
          `Rooms can be up to ${ROOM_SIDE_MAX_TILES}×${ROOM_SIDE_MAX_TILES}`
        );
      }
      return false;
    }
    this.placeExtraFloorHandler(
      x,
      z,
      this.floorPlacementColorRgb,
      this.floorBrushSize
    );
    return true;
  }

  private syncFloorExpandTileHover(clientX: number, clientY: number): void {
    if (
      this.floorEyedropperActive &&
      !this.roomEntrySpawnPickHandler
    ) {
      this.syncFloorEyedropperHover(clientX, clientY);
      return;
    }
    const t = this.pickFloor(clientX, clientY);
    if (!t) {
      this.tileHighlight.visible = false;
      this.clearFloorBrushPreviewTiles();
      this.clearFloorHoverVisuals();
      return;
    }
    if (this.roomEntrySpawnPickHandler) {
      this.clearFloorHoverVisuals();
      this.clearFloorBrushPreviewTiles();
      this.tileHighlightMat.color.setHex(
        this.tileWalkable(t) ? 0x34d399 : 0xef4444
      );
      this.tileHighlight.position.set(t.x, 0.03, t.y);
      this.tileHighlight.visible = true;
      return;
    }
    this.tileHighlight.visible = false;
    this.clearFloorBrushPreviewTiles();
    const tiles =
      this.floorBrushSize === 1
        ? [{ x: t.x, z: t.y }]
        : floorBrushTiles(t.x, t.y, this.floorBrushSize);
    this.syncFloorHoverVisuals(tiles);
  }

  private useFloorToolOn(dest: FloorTile): void {
    if (!this.floorExpandMode) return;
    if (this.roomEntrySpawnPickHandler) {
      if (!this.tileWalkable(dest)) return;
      const fn = this.roomEntrySpawnPickHandler;
      this.roomEntrySpawnPickHandler = null;
      fn(dest.x, dest.y);
      return;
    }
    if (this.tryFloorEyedropperSampleOn(dest)) return;
    if (Game.isDesktopFinePointer()) {
      this.tryPlaceFloorTileAt(dest.x, dest.y);
    } else {
      this.tryFloorExpandToggleAt(dest.x, dest.y);
    }
  }

  /** Touch / coarse pointer: same tile toggles place vs remove. */
  private tryFloorExpandToggleAt(x: number, z: number): void {
    if (this.noWalkFloorBrushActive) {
      if (this.tryClearNoWalkFloorAt(x, z)) return;
      this.tryPaintNoWalkFloorAt(x, z);
      return;
    }
    if (this.tryRemoveFloorTileAt(x, z)) return;
    this.tryPlaceFloorTileAt(x, z);
  }

  private tryFloorExpandRemoveAtScreen(
    clientX: number,
    clientY: number
  ): boolean {
    if (!this.floorExpandMode || this.roomEntrySpawnPickHandler) return false;
    const dest = this.pickFloor(clientX, clientY);
    if (!dest) return false;
    return this.tryRemoveFloorTileAt(dest.x, dest.y);
  }

  /**
   * Run walk / path request from a screen point (typically pointerup client coords).
   * Active claimable-block mining is started by `mineTappedBlock` (primary click on the block) or
   * the context menu Mine, not from this deferred walk path.
   */
  private tryExecuteWalkNavigationAt(clientX: number, clientY: number): void {
    if (this.streamObserverMode) return;
    if (!this.selfMesh || !this.tileClickHandler) return;
    this.pathPreviewGoal = null;
    if (this.patronsBoardAt(clientX, clientY)) {
      this.refreshPathLine();
      this.patronsBoardClickHandler?.();
      return;
    }
    if (!this.buildMode && this.worldTapInterceptor?.(clientX, clientY)) {
      this.refreshPathLine();
      this.requestRender(250);
      return;
    }
    // worldcup: free (any-direction) movement on the pitch - straight line to a float point.
    if (this.tryFieldFreeWalkAt(clientX, clientY)) return;
    const goal = this.resolveWalkNavigationGoalAt(clientX, clientY);
    if (!goal) {
      this.refreshPathLine();
      return;
    }
    void this.commitResolvedWalkGoal(goal);
  }

  /** worldcup: true when the current room is the pitch (field or Match Pitch) with free movement. */
  private isWorldcupFreeMoveRoom(): boolean {
    return WORLDCUP_ENABLED_CLIENT && worldcupIsFieldLikeRoomId(this.roomId);
  }

  /** Exact float XZ for a walk goal (pitch targets use `world`; grid rooms use tile centers). */
  private pathGoalWorldXZ(goal: {
    ft: FloorTile;
    world?: { x: number; z: number };
  }): { x: number; z: number } {
    return goal.world ?? { x: goal.ft.x, z: goal.ft.y };
  }

  /**
   * How far the local avatar has travelled past `from` (the last server snapshot) at `nowMs`:
   * velocity times age, never past the walk goal and never further than the offset cap.
   */
  private selfExtrapOffset(
    from: { x: number; z: number },
    nowMs: number
  ): { ex: number; ez: number } {
    const ageSec = Math.min(
      SELF_EXTRAP_MAX_AGE_SEC,
      (nowMs - this.selfLastServerRecvMs) * 0.001
    );
    let ex = this.selfServerVx * ageSec;
    let ez = this.selfServerVz * ageSec;

    const pg = this.pathGoal;
    if (pg) {
      const speedH = Math.hypot(this.selfServerVx, this.selfServerVz);
      if (speedH > 1e-6) {
        const gw = this.pathGoalWorldXZ(pg);
        const gtx = gw.x - from.x;
        const gtz = gw.z - from.z;
        const along =
          (gtx * this.selfServerVx + gtz * this.selfServerVz) / speedH;
        const forward = speedH * ageSec;
        const buf = SELF_EXTRAP_GOAL_ALONG_BUFFER;
        if (along <= buf) {
          ex = ez = 0;
        } else if (forward > along - buf) {
          const denom = speedH * ageSec;
          const frac = denom > 1e-8 ? Math.max(0, along - buf) / denom : 0;
          ex *= frac;
          ez *= frac;
        }
      }
    }

    const hex = Math.hypot(ex, ez);
    const cap = this.isWorldcupFreeMoveRoom()
      ? SELF_EXTRAP_MAX_OFFSET_XZ_FIELD
      : SELF_EXTRAP_MAX_OFFSET_XZ;
    if (hex > cap && hex > 1e-8) {
      ex *= cap / hex;
      ez *= cap / hex;
    }
    return { ex, ez };
  }

  /**
   * worldcup: predict local velocity immediately so movement feels continuous before the next
   * server snapshot (straight-line pitch moves are not grid-snapped). Call before replacing
   * `pathGoal`: the distance already covered is limited by the walk that is ending.
   */
  private predictSelfFieldMoveVelocity(wx: number, wz: number): void {
    const len = Math.hypot(wx, wz);
    if (len < 1e-6) return;
    const now = performance.now();
    // Restarting the extrapolation clock must also move its origin to where extrapolation has
    // already carried us; otherwise every tap / stick emit rewinds the avatar to the last snapshot.
    if (this.selfTargetPos) {
      const { ex, ez } = this.selfExtrapOffset(this.selfTargetPos, now);
      this.selfTargetPos.x += ex;
      this.selfTargetPos.z += ez;
    }
    this.selfServerVx = (wx / len) * SERVER_PLAYER_MOVE_SPEED;
    this.selfServerVz = (wz / len) * SERVER_PLAYER_MOVE_SPEED;
    this.selfLastServerRecvMs = now;
  }

  /** worldcup: register the floating-joystick visual (touch hosts only); null disables it. */
  setWorldcupJoystickView(view: WorldcupJoystickView | null): void {
    this.worldcupJoystickView = view;
    if (!view) this.endWorldcupStick();
  }

  /** worldcup: allow the stick to engage (pitch + touch host + not spectating). */
  setWorldcupJoystickEnabled(enabled: boolean): void {
    this.worldcupJoystickEnabled = enabled;
    if (!enabled) this.endWorldcupStick();
  }

  /** worldcup: Tap vs Joystick pitch movement; interrupts any in-progress walk or stick. */
  setWorldcupPitchMovementMode(mode: "tap" | "joystick"): void {
    if (this.worldcupPitchMovementMode === mode) return;
    this.worldcupPitchMovementMode = mode;
    this.interruptWorldcupPitchMovement();
  }

  getWorldcupPitchMovementMode(): "tap" | "joystick" {
    return this.worldcupPitchMovementMode;
  }

  /** worldcup: halt pitch movement (walk, stick, or extrapolation) and notify the server. */
  private interruptWorldcupPitchMovement(): void {
    this.endWorldcupStick();
    this.pendingPrimaryWalk = null;
    this.pathPreviewGoal = null;
    if (!this.isWorldcupFreeMoveRoom()) {
      this.pathGoal = null;
      this.refreshPathLine();
      return;
    }
    if (
      this.pathGoal !== null ||
      Math.hypot(this.selfServerVx, this.selfServerVz) > 1e-6
    ) {
      this.worldcupJoystickStop();
    } else {
      this.pathGoal = null;
      this.refreshPathLine();
    }
  }

  /**
   * worldcup: freeze / unfreeze local movement during the post-goal kickoff countdown. Engaging the
   * lock also stops any in-progress walk + joystick so the player snaps to the server-set spawn.
   */
  setWorldcupMoveLocked(locked: boolean): void {
    this.worldcupMoveLocked = locked;
    if (locked) {
      this.endWorldcupStick();
      this.pendingPrimaryWalk = null;
      this.pathGoal = null;
      this.pathPreviewGoal = null;
      this.refreshPathLine();
    }
  }

  /** worldcup: true during the post-goal kickoff countdown freeze. */
  isWorldcupMoveLocked(): boolean {
    return this.worldcupMoveLocked;
  }

  /** worldcup: true when a single-finger pitch drag may be promoted to the floating stick. */
  private worldcupStickCanEngage(): boolean {
    return (
      this.worldcupJoystickEnabled &&
      this.worldcupPitchMovementMode !== "tap" &&
      !this.worldcupMoveLocked &&
      this.worldcupJoystickView !== null &&
      this.worldcupStick === null &&
      this.isWorldcupFreeMoveRoom() &&
      !this.buildMode &&
      !this.floorExpandMode
    );
  }

  /**
   * worldcup: promote the in-progress deferred walk into a floating joystick. The base anchors at
   * the thumb-down point (`startX/startY`); steering continues until the finger lifts.
   */
  private beginWorldcupStick(
    pointerId: number,
    startX: number,
    startY: number,
    curX: number,
    curY: number
  ): void {
    // Keep the canvas pointer capture set by the deferred walk so moves keep flowing here.
    this.pendingPrimaryWalk = null;
    this.pathPreviewGoal = null;
    const view = this.worldcupJoystickView;
    if (!view) return;
    view.showAt(startX, startY);
    const v = view.moveThumbTo(curX, curY);
    this.worldcupStick = { pointerId, dx: v.dx, dy: v.dy, timer: null };
    this.worldcupJoystickMove(v.dx, v.dy);
    this.worldcupStick.timer = window.setInterval(() => {
      if (this.worldcupStick) {
        this.worldcupJoystickMove(this.worldcupStick.dx, this.worldcupStick.dy);
      }
    }, Game.WORLDCUP_STICK_EMIT_MS);
  }

  /** worldcup: update the floating-stick thumb + heading from the steering finger's position. */
  private updateWorldcupStick(clientX: number, clientY: number): void {
    if (!this.worldcupStick || !this.worldcupJoystickView) return;
    const v = this.worldcupJoystickView.moveThumbTo(clientX, clientY);
    this.worldcupStick.dx = v.dx;
    this.worldcupStick.dy = v.dy;
  }

  /** worldcup: tear down the floating-stick session and stop the player. */
  private endWorldcupStick(): void {
    const s = this.worldcupStick;
    if (!s) return;
    if (s.timer !== null) window.clearInterval(s.timer);
    this.worldcupStick = null;
    try {
      const el = this.renderer.domElement;
      if (el.hasPointerCapture?.(s.pointerId)) {
        el.releasePointerCapture(s.pointerId);
      }
    } catch {
      /* pointer may already be gone */
    }
    this.worldcupJoystickView?.hide();
    this.worldcupJoystickStop();
  }

  /**
   * worldcup: drive movement from the on-screen touch joystick. `screenDx`/`screenDy` are the
   * thumb offset in -1..1 (y is down). Converts the screen direction into a world-ground heading
   * via the camera basis and walks toward a far clamped point so the player glides continuously.
   */
  worldcupJoystickMove(screenDx: number, screenDy: number): void {
    if (!this.isWorldcupFreeMoveRoom()) return;
    if (this.worldcupMoveLocked) return;
    if (this.buildMode || this.floorExpandMode) return;
    if (!this.selfMesh || !this.tileClickHandler) return;
    if (Math.hypot(screenDx, screenDy) < 0.05) {
      this.worldcupJoystickStop();
      return;
    }
    this.camera.updateMatrixWorld();
    const e = this.camera.matrixWorld.elements;
    // Camera right (+x) and up (+y) local axes, projected onto the ground plane (XZ).
    let rx = e[0];
    let rz = e[2];
    let ux = e[4];
    let uz = e[6];
    const rl = Math.hypot(rx, rz) || 1;
    rx /= rl;
    rz /= rl;
    const ul = Math.hypot(ux, uz) || 1;
    ux /= ul;
    uz /= ul;
    // Pushing up the screen (dy < 0) heads into the scene.
    let wx = rx * screenDx + ux * -screenDy;
    let wz = rz * screenDx + uz * -screenDy;
    const wl = Math.hypot(wx, wz) || 1;
    wx /= wl;
    wz /= wl;
    const far = 48;
    const b = this.worldcupFieldMoveBounds();
    const tx = Math.max(b.minX, Math.min(b.maxX, this.selfMesh.position.x + wx * far));
    const tz = Math.max(b.minZ, Math.min(b.maxZ, this.selfMesh.position.z + wz * far));
    this.predictSelfFieldMoveVelocity(wx, wz);
    this.pathGoal = { ft: snapFloorTile(tx, tz), layer: 0, world: { x: tx, z: tz } };
    this.refreshPathLine();
    this.tileClickHandler(tx, tz, 0);
  }

  /**
   * worldcup: stop joystick movement. Sends a dedicated stop intent (not a `moveTo` to the current
   * spot) so it is never swallowed by the server's move rate limit - the player halts the instant
   * the finger lifts instead of gliding on toward the last far joystick target.
   */
  worldcupJoystickStop(): void {
    this.pathGoal = null;
    this.refreshPathLine();
    // Halt local extrapolation immediately; server stop may arrive a tick later.
    this.selfServerVx = 0;
    this.selfServerVz = 0;
    this.selfLastServerRecvMs = performance.now();
    if (this.worldcupStopMoveHandler) {
      this.worldcupStopMoveHandler();
    } else if (this.selfMesh && this.tileClickHandler) {
      this.tileClickHandler(this.selfMesh.position.x, this.selfMesh.position.z, 0);
    }
  }

  /** worldcup: walkable extent on the pitch - base field bounds widened by the outfield margin. */
  private worldcupFieldMoveBounds(): {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
  } {
    const m = WORLDCUP_FIELD_OUTFIELD_MARGIN;
    const b = WORLDCUP_FIELD_BOUNDS;
    return {
      minX: b.minX - m,
      maxX: b.maxX + m,
      minZ: b.minZ - m,
      maxZ: b.maxZ + m,
    };
  }

  /**
   * worldcup: on the pitch, send a straight-line move to the exact clicked float point so the
   * ball can be kicked at any angle. Returns true when it handled the click.
   */
  private tryFieldFreeWalkAt(clientX: number, clientY: number): boolean {
    if (!this.isWorldcupFreeMoveRoom()) return false;
    if (this.buildMode || this.floorExpandMode) return false;
    if (!this.selfMesh || !this.tileClickHandler) return false;
    // worldcup: during the post-goal kickoff freeze, swallow the tap so the player stays put.
    if (this.worldcupMoveLocked) return true;
    // Joystick-only mode: taps do not walk (drag still promotes to the floating stick).
    if (this.worldcupPitchMovementMode === "joystick") return true;
    const hit = this.pickFloorRaw(clientX, clientY);
    if (!hit) return false;
    // Clicks outside the pitch clamp to the outfield wall (true bounds + outfield margin), not the
    // touchline - so a tap toward / onto the stands walks you all the way to the wall in line with
    // where you tapped, letting you get fully behind a ball pinned against a wall by mouse/tap (the
    // joystick already reached this margin). The ball's own collision walls stay at the true bounds.
    const b = this.worldcupFieldMoveBounds();
    const fx = Math.max(b.minX, Math.min(b.maxX, hit.x));
    const fz = Math.max(b.minZ, Math.min(b.maxZ, hit.z));
    this.predictSelfFieldMoveVelocity(
      fx - this.selfMesh.position.x,
      fz - this.selfMesh.position.z
    );
    this.pathGoal = {
      ft: snapFloorTile(fx, fz),
      layer: 0,
      world: { x: fx, z: fz },
    };
    this.refreshPathLine();
    this.tileClickHandler(fx, fz, 0);
    return true;
  }

  /**
   * When the player double-clicks the same gate mesh (primary, low movement), walks to the
   * gate if needed and invokes {@link gateDoubleOpenHandler} once in range - returns true so
   * the default deferred walk is skipped.
   */
  private tryGateDoubleOpenAt(clientX: number, clientY: number): boolean {
    if (this.buildMode || !this.selfMesh || !this.gateDoubleOpenHandler) {
      return false;
    }
    const blockKey = this.pickBlockKey(clientX, clientY);
    if (!blockKey) return false;
    const meta = this.placedObjects.get(blockKey);
    if (!meta?.gate) return false;
    const now = performance.now();
    const prev = this.lastGatePrimaryTap;
    const isDouble =
      prev !== null &&
      prev.key === blockKey &&
      now - prev.at <= Game.GATE_DOUBLE_TAP_MS;
    if (!isDouble) {
      this.lastGatePrimaryTap = { key: blockKey, at: now };
      return false;
    }
    this.lastGatePrimaryTap = null;
    const parts = blockKey.split(",").map(Number);
    const bx = parts[0];
    const bz = parts[1];
    if (bx === undefined || bz === undefined) return false;
    const by =
      parts.length >= 3 && Number.isFinite(parts[2])
        ? Math.max(0, Math.min(2, Math.floor(parts[2]!)))
        : 0;
    return this.queueWalkToGateThenInteract(bx, bz, by);
  }

  /** Orthogonal to the gate column and within build / interact radius (matches prior double-open). */
  private selfWithinGateInteractRange(bx: number, bz: number): boolean {
    if (!this.selfMesh) return false;
    const { x: px, z: pz } = this.selfPlace();
    if (!isOrthogonallyAdjacentToFloorTile(px, pz, bx, bz)) return false;
    const dx = px - bx;
    const dz = pz - bz;
    return Math.hypot(dx, dz) <= this.placeRadiusBlocks + 1e-6;
  }

  private maybeFirePendingGateAdjacentInteract(): void {
    const p = this.pendingGateAdjacentInteract;
    if (!p || !this.selfMesh || !this.gateDoubleOpenHandler) return;
    const meta = this.getPlacedAt(p.bx, p.bz, p.by);
    if (!meta?.gate) {
      this.pendingGateAdjacentInteract = null;
      return;
    }
    if (this.selfWithinGateInteractRange(p.bx, p.bz)) {
      this.pendingGateAdjacentInteract = null;
      this.gateDoubleOpenHandler(p.bx, p.bz, p.by);
    }
  }

  private updateNdc(clientX: number, clientY: number): boolean {
    if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return false;
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width < 1e-6 || rect.height < 1e-6) return false;
    this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    return true;
  }

  /** Tile hover uses pointer move; touch-first devices get bogus post-touch “mouse” moves - skip hover. */
  private static canShowPointerHoverTiles(): boolean {
    if (typeof window === "undefined") return true;
    return (
      window.matchMedia("(hover: hover)").matches &&
      window.matchMedia("(pointer: fine)").matches
    );
  }

  private shouldShowPointerTileHover(): boolean {
    if (this.streamPresentationActive || this.streamObserverMode) return false;
    return Game.canShowPointerHoverTiles();
  }

  /** Mouse-style desktop: right-drag camera orbit (not touch / pen-primary tablets). */
  private static canUseRightDragCameraOrbit(e: PointerEvent): boolean {
    if (e.pointerType === "touch") return false;
    return Game.isDesktopFinePointer();
  }

  /** Fine pointer + hover (desktop mouse); used for floor LMB place / RMB remove. */
  private static isDesktopFinePointer(): boolean {
    if (typeof window === "undefined") return false;
    return (
      window.matchMedia("(hover: hover)").matches &&
      window.matchMedia("(pointer: fine)").matches
    );
  }

  /**
   * Infinite line vs y=0 plane. `Ray.intersectPlane` rejects t&lt;0, which breaks orthographic
   * picking when the intersection lies behind the ray origin - use full line intersection.
   */
  /** Tile under cursor: `x` = column (world X), `y` = row (world Z). */
  private pickFloor(clientX: number, clientY: number): FloorTile | null {
    if (!this.updateNdc(clientX, clientY)) return null;
    this.camera.updateMatrixWorld();
    this.camera.updateProjectionMatrix();
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const ray = this.raycaster.ray;
    const n = floorPlane.normal;
    const denom = n.dot(ray.direction);
    if (Math.abs(denom) < 1e-8) return null;
    const t = -(n.dot(ray.origin) + floorPlane.constant) / denom;
    this.hit.copy(ray.direction).multiplyScalar(t).add(ray.origin);
    if (!Number.isFinite(this.hit.x) || !Number.isFinite(this.hit.z)) return null;
    return snapFloorTile(this.hit.x, this.hit.z);
  }

  /**
   * worldcup: raw (unsnapped) floor intersection in world units, for free pitch movement.
   * Returns null when the ray misses the y=0 plane.
   */
  private pickFloorRaw(
    clientX: number,
    clientY: number
  ): { x: number; z: number } | null {
    if (!this.updateNdc(clientX, clientY)) return null;
    this.camera.updateMatrixWorld();
    this.camera.updateProjectionMatrix();
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const ray = this.raycaster.ray;
    const n = floorPlane.normal;
    const denom = n.dot(ray.direction);
    if (Math.abs(denom) < 1e-8) return null;
    const t = -(n.dot(ray.origin) + floorPlane.constant) / denom;
    this.hit.copy(ray.direction).multiplyScalar(t).add(ray.origin);
    if (!Number.isFinite(this.hit.x) || !Number.isFinite(this.hit.z)) return null;
    return { x: this.hit.x, z: this.hit.z };
  }

  /** Returns `tileKey` if the ray hits a placed block mesh, else null. */
  private resolveAvatarGroupFromHit(obj: THREE.Object3D): THREE.Group | null {
    let o: THREE.Object3D | null = obj;
    while (o) {
      if (o instanceof THREE.Group) {
        const addr = o.userData["address"] as string | undefined;
        if (typeof addr === "string" && addr.length > 0) {
          return o;
        }
      }
      o = o.parent;
    }
    return null;
  }

  /**
   * Closest avatar along the pick ray (self or remote), or null.
   * NPC avatars are skipped so a human (or self) behind an NPC on the same ray still wins
   * for context menu / long-press.
   */
  private pickClosestAvatarGroupAt(
    clientX: number,
    clientY: number
  ): THREE.Group | null {
    if (!this.updateNdc(clientX, clientY)) return null;
    this.camera.updateMatrixWorld();
    this.camera.updateProjectionMatrix();
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const roots: THREE.Object3D[] = [];
    if (this.selfMesh) roots.push(this.selfMesh);
    for (const g of this.others.values()) roots.push(g);
    if (roots.length === 0) return null;
    const hits = this.raycaster.intersectObjects(roots, true);
    for (const h of hits) {
      const g = this.resolveAvatarGroupFromHit(h.object);
      if (!g) continue;
      if (g === this.selfMesh) return g;
      const address = String(g.userData.address ?? "");
      const displayName = String(g.userData.displayName ?? "");
      if (remotePlayerIsNpc(address, displayName)) continue;
      return g;
    }
    return null;
  }

  /** True if the pick ray intersects the local avatar at any depth (e.g. self behind another player). */
  private rayPickHitsSelfAvatar(clientX: number, clientY: number): boolean {
    if (!this.selfMesh) return false;
    if (!this.updateNdc(clientX, clientY)) return false;
    this.camera.updateMatrixWorld();
    this.camera.updateProjectionMatrix();
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hits = this.raycaster.intersectObjects([this.selfMesh], true);
    for (const h of hits) {
      const grp = this.resolveAvatarGroupFromHit(h.object);
      if (grp === this.selfMesh) return true;
    }
    return false;
  }

  /**
   * All distinct other human avatars hit by the pick ray (closest first), for stacked players.
   */
  private pickAllOtherHumanAvatarsAt(
    clientX: number,
    clientY: number
  ): Array<{
    address: string;
    displayName: string;
    challengeOpen?: boolean;
    tagCallOpen?: boolean;
  }> {
    if (!this.updateNdc(clientX, clientY)) return [];
    this.camera.updateMatrixWorld();
    this.camera.updateProjectionMatrix();
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const roots: THREE.Object3D[] = [];
    for (const g of this.others.values()) roots.push(g);
    if (roots.length === 0) return [];
    const hits = this.raycaster.intersectObjects(roots, true);
    const seen = new Set<string>();
    const out: Array<{
      address: string;
      displayName: string;
      challengeOpen?: boolean;
      tagCallOpen?: boolean;
    }> = [];
    const norm = (a: string) => a.replace(/\s+/g, "").toUpperCase();
    for (const h of hits) {
      const group = this.resolveAvatarGroupFromHit(h.object);
      if (!group || group === this.selfMesh) continue;
      const address = String(group.userData.address ?? "");
      const displayName = String(group.userData.displayName ?? "");
      if (remotePlayerIsNpc(address, displayName)) continue;
      const key = norm(address);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push({
        address,
        displayName,
        challengeOpen: group.userData.challengeOpen === true,
        tagCallOpen: group.userData.tagCallOpen === true,
      });
    }
    return out;
  }

  /**
   * @param asSeen For taps in the world, not for building: the light of a door counts too (it
   * answers with the door's `tileKey`), and the faint top of any light does not.
   */
  private pickBlockKey(clientX: number, clientY: number, asSeen = false): string | null {
    if (!this.updateNdc(clientX, clientY)) return null;
    this.camera.updateMatrixWorld();
    this.camera.updateProjectionMatrix();
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const roots = this.collectPlacedBlockPickRoots();
    if (asSeen) roots.push(...this.doorMarkerMeshes.values());
    const hits = this.raycaster.intersectObjects(roots, true);
    for (const h of hits) {
      const instanced = tileKeyFromInstancedPick(h.object, h.instanceId);
      if (instanced) return instanced;
      if (asSeen && h.object.userData["portalLight"] && h.point.y > TERRAIN_TILE_DOOR_MARKER_TAP_HEIGHT) continue;
      let o: THREE.Object3D | null = h.object;
      while (o) {
        const k = o.userData["tileKey"] as string | undefined;
        if (k) return k;
        o = o.parent;
      }
    }
    return null;
  }

  /**
   * Signs and active mining blocks are small under a finger. A touch also reaches one within
   * 22 px of its middle (a 44 px target) when that is nearer than the middle of the floor tile or
   * plain block the finger is on. Never one whose middle is hidden, and never away from something
   * that has its own answer to a tap.
   */
  private pickBlockKeyForFinger(clientX: number, clientY: number): string | null {
    const hit = this.pickBlockKey(clientX, clientY, true);
    const on = hit ? this.placedObjects.get(hit) : null;
    if (hit && (!on || on.signboardId || on.claimable || on.teleporter || on.gate || on.unlockPad)) return hit;
    const floor = this.pickFloor(clientX, clientY);
    if (!floor) return hit;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const screenAt = (x: number, y: number, z: number): { x: number; y: number; dist: number } => {
      const p = this.getWorldScreenPosition(x, y, z)!;
      const at = { x: p.x + rect.left, y: p.y + rect.top };
      return { ...at, dist: Math.hypot(at.x - clientX, at.y - clientY) };
    };
    const middleOf = (key: string, meta: BlockStyleProps): ReturnType<typeof screenAt> => {
      const [x, z, level] = key.split(",").map(Number);
      const h = meta.signboardId ? SIGNPOST_MIDDLE_Y : this.obstacleHeight(meta) / 2;
      return screenAt(x!, level! * BLOCK_SIZE + h, z!);
    };
    let best = hit;
    let bestDist = Game.FINGER_REACH_PX;
    if (hit && on) bestDist = Math.min(bestDist, middleOf(hit, on).dist);
    else if (this.floorTileNavigableForWalk(floor)) bestDist = Math.min(bestDist, screenAt(floor.x, 0, floor.y).dist);
    // The top of a stack is drawn up to two tiles away from the floor it stands on.
    for (let x = floor.x - 3; x <= floor.x + 3; x++) {
      for (let z = floor.y - 3; z <= floor.y + 3; z++) {
        for (let level = 0; level <= MAX_BLOCK_STACK_LEVEL; level++) {
          const key = blockKey(x, z, level);
          const meta = this.placedObjects.get(key);
          if (!meta || !(meta.signboardId || (meta.claimable && meta.active && !meta.passable))) continue;
          const mid = middleOf(key, meta);
          if (mid.dist >= bestDist) continue;
          const seen = this.pickBlockKey(mid.x, mid.y, true);
          if (seen && seen !== key) continue;
          bestDist = mid.dist;
          best = key;
        }
      }
    }
    return best;
  }

  private onPointerMove = (e: PointerEvent): void => {
    if (this.catalogPreviewActive) return;
    this.requestRender(120);
    if (
      this.rightOrbitDrag &&
      e.pointerId === this.rightOrbitDrag.pointerId &&
      (e.buttons & 2) !== 0
    ) {
      const d = this.rightOrbitDrag;
      const dx = e.clientX - d.lastX;
      d.lastX = e.clientX;
      d.lastY = e.clientY;
      this.cameraOrbitYawRad += dx * Game.CAMERA_ORBIT_RAD_PER_PX;
      this.applyCameraPose();
      e.preventDefault();
      return;
    }
    this.lastPointerClientPixels.x = e.clientX;
    this.lastPointerClientPixels.y = e.clientY;
    // worldcup: floating joystick owns its finger - steer with it, ignore any other.
    if (this.worldcupStick) {
      if (e.pointerId === this.worldcupStick.pointerId) {
        this.updateWorldcupStick(e.clientX, e.clientY);
        e.preventDefault();
      } else if (e.pointerType === "touch") {
        e.preventDefault();
      }
      return;
    }
    if (
      this.prefabBboxDrag &&
      e.pointerId === this.prefabBboxDrag.pointerId
    ) {
      const dest = this.pickFloor(e.clientX, e.clientY);
      if (dest && this.tileWalkable(dest)) {
        const corner = this.clampPrefabSaveDragCorner(
          this.prefabBboxDrag.startX,
          this.prefabBboxDrag.startZ,
          dest.x,
          dest.y
        );
        this.prefabBboxDrag.curX = corner.x;
        this.prefabBboxDrag.curZ = corner.z;
        const bbox = this.prefabBboxFromDrag();
        if (bbox) {
          this.syncPrefabBboxOverlay(bbox);
          this.emitPrefabBboxStats(bbox);
        }
      }
      return;
    }
    if (e.pointerType === "touch") {
      this.touchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    if (this.pendingPrimaryWalk && e.pointerId === this.pendingPrimaryWalk.pointerId) {
      const p = this.pendingPrimaryWalk;
      const dist = Math.hypot(e.clientX - p.startX, e.clientY - p.startY);
      // worldcup: on the pitch, a single-finger drag past the engage threshold becomes the
      // floating joystick (anchored where the thumb went down) instead of cancelling the walk.
      if (
        e.pointerType === "touch" &&
        dist > Game.WORLDCUP_STICK_ENGAGE_PX &&
        this.worldcupStickCanEngage()
      ) {
        this.beginWorldcupStick(
          p.pointerId,
          p.startX,
          p.startY,
          e.clientX,
          e.clientY
        );
      } else if (dist > Game.PENDING_WALK_CANCEL_DRAG_PX) {
        this.clearPendingPrimaryWalk();
      }
    }
    if (
      this.selfEmojiTouchSession &&
      e.pointerId === this.selfEmojiTouchSession.pointerId
    ) {
      const s = this.selfEmojiTouchSession;
      if (
        Math.hypot(e.clientX - s.startX, e.clientY - s.startY) >
        Game.SELF_EMOJI_LONGPRESS_MOVE_PX
      ) {
        clearTimeout(s.timer);
        this.selfEmojiTouchSession = null;
      }
    }
    if (
      this.otherProfileTouchSession &&
      e.pointerId === this.otherProfileTouchSession.pointerId
    ) {
      const s = this.otherProfileTouchSession;
      if (
        Math.hypot(e.clientX - s.startX, e.clientY - s.startY) >
        Game.OTHER_PROFILE_LONGPRESS_MOVE_PX
      ) {
        clearTimeout(s.timer);
        this.otherProfileTouchSession = null;
      }
    }
    if (
      this.pendingBuildPlace &&
      this.repositionFrom &&
      e.pointerId === this.pendingBuildPlace.pointerId
    ) {
      this.previewRepositionAt(e.clientX, e.clientY);
      this.pendingBuildPlace.aims.push(this.buildAim(e, null));
    } else if (
      this.pendingBuildPlace &&
      e.pointerId === this.pendingBuildPlace.pointerId
    ) {
      const t = this.tryBuildPlacementFloorTile(e.clientX, e.clientY);
      this.pendingBuildPlace.aims.push(this.buildAim(e, t));
      let placeForHints: { x: number; z: number } | null = null;
      if (t && !this.billboardPlacementPreview) {
        if (this.attentionMarkerToolActive) {
          this.syncPlacementPreviewAt(t.x, t.z, 0);
          placeForHints = t;
        } else {
          const yLevel = this.nextOpenLevelAt(t.x, t.z);
          if (yLevel !== null) {
            this.syncPlacementPreviewAt(t.x, t.z, yLevel);
            placeForHints = t;
          } else {
            this.clearPlacementPreview();
          }
        }
      } else if (!t) {
        this.clearPlacementPreview();
      }
      this.refreshGateNeighborTileHints(e.clientX, e.clientY, placeForHints);
    }
    if (this.touchPointers.size >= 2) {
      if (this.zoomLocked) {
        this.pinchLastDistancePx = 0;
        this.touchTwoFingerMode = null;
        this.touchTwistPrevAngleValid = false;
        e.preventDefault();
        return;
      }
      const geom = this.twoTouchScreenGeometry();
      if (!geom || geom.dist < Game.TOUCH_TWIST_MIN_SEP_PX) {
        this.pinchLastDistancePx = 0;
        this.touchTwoFingerMode = null;
        this.touchTwistPrevAngleValid = false;
        e.preventDefault();
        return;
      }
      const d = geom.dist;
      const angle = geom.angleRad;
      const dPrev = this.pinchLastDistancePx;
      const anglePrev = this.touchTwistPrevAngleRad;
      const angleValid = this.touchTwistPrevAngleValid;
      if (!angleValid) this.touchTwoFingerStart = geom;
      const start = this.touchTwoFingerStart ?? geom;

      if (dPrev > 1e-3 && angleValid) {
        const angleDelta = Game.touchAngleDeltaRad(anglePrev, angle);

        if (this.touchTwoFingerMode === null) {
          const apart = Math.abs(d - start.dist);
          const around = Math.abs(Game.touchAngleDeltaRad(start.angleRad, angle)) * d;
          if (Math.max(apart, around) > Game.TOUCH_TWO_FINGER_COMMIT_PX) {
            this.touchTwoFingerMode =
              around > apart * Game.TOUCH_TWIST_VS_PINCH_RATIO ? "rotate" : "pinch";
            this.cameraOrbitEase = null;
          }
        }

        if (this.touchTwoFingerMode === "rotate") {
          this.cameraOrbitYawRad +=
            angleDelta * Game.TOUCH_TWIST_YAW_SCALE;
          this.applyCameraPose();
        } else if (this.touchTwoFingerMode === "pinch") {
          const next = this.frustumSize * (dPrev / d);
          this.setZoomFrustumSize(next);
        }
      }

      this.pinchLastDistancePx = d;
      this.touchTwistPrevAngleRad = angle;
      this.touchTwistPrevAngleValid = true;

      e.preventDefault();
      return;
    }

    if (this.canvasPointerTool?.pointerMove(e)) {
      this.hidePointerHoverVisuals();
      return;
    }

    if (!this.shouldShowPointerTileHover()) {
      if (this.teleporterDestPickHandler) {
        this.hideDefaultTileHoverOutline();
        this.syncTeleporterDestPickHover(e.clientX, e.clientY);
        this.signboardHoverHandler?.(null);
        return;
      }
      this.tileHighlight.visible = false;
      this.hideDefaultTileHoverOutline();
      this.blockTopHighlight.visible = false;
      this.clearFloorHoverVisuals();
      // Touch devices do not use hover targeting; keep any tapped signboard tooltip
      // stable instead of clearing it on every post-tap pointermove jitter.
      if (e.pointerType !== "touch") {
        this.signboardHoverHandler?.(null);
      }
      return;
    }
    if (this.floorExpandMode) {
      this.hideDefaultTileHoverOutline();
      this.syncFloorExpandTileHover(e.clientX, e.clientY);
      this.signboardHoverHandler?.(null);
      return;
    }
    if (this.buildMode) {
      this.hideDefaultTileHoverOutline();
      if (this.teleporterDestPickHandler) {
        this.syncTeleporterDestPickHover(e.clientX, e.clientY);
        this.signboardHoverHandler?.(null);
        return;
      }
      this.blockTopHighlight.visible = false;
      if (this.repositionFrom && this.repositionBillboardId) {
        this.clearGateNeighborFloorHints();
        this.lastBillboardPointerClientX = e.clientX;
        this.lastBillboardPointerClientY = e.clientY;
        this.syncBillboardRepositionPreviews(e.clientX, e.clientY);
        this.signboardHoverHandler?.(null);
        return;
      }
      if (this.billboardPlacementPreview) {
        this.clearGateNeighborFloorHints();
        this.lastBillboardPointerClientX = e.clientX;
        this.lastBillboardPointerClientY = e.clientY;
        this.syncBillboardPlacementPreviews(e.clientX, e.clientY);
        this.signboardHoverHandler?.(null);
        return;
      }
      if (this.objectPrefabPlaceActive && this.prefabPlaceDesign) {
        this.clearGateNeighborFloorHints();
        this.tileHighlight.visible = false;
        this.syncPrefabPlaceGhostAt(e.clientX, e.clientY);
        this.signboardHoverHandler?.(null);
        return;
      }
      if (this.objectPrefabSaveActive && !this.prefabBboxDrag) {
        this.clearGateNeighborFloorHints();
        this.syncPrefabSaveHoverAt(e.clientX, e.clientY);
        this.signboardHoverHandler?.(null);
        return;
      }
      if (this.attentionMarkerToolActive) {
        this.clearGateNeighborFloorHints();
        this.blockTopHighlight.visible = false;
        let tile: { x: number; z: number } | null =
          this.tryBuildPlacementFloorTile(e.clientX, e.clientY);
        if (!tile) {
          const blockHit = this.pickBlockKey(e.clientX, e.clientY);
          if (blockHit) {
            const [bx, bz] = blockHit.split(",").map(Number);
            if (Number.isFinite(bx) && Number.isFinite(bz)) {
              tile = { x: bx!, z: bz! };
            }
          }
        }
        if (!tile) {
          const floor = this.pickFloor(e.clientX, e.clientY);
          if (floor) tile = { x: floor.x, z: floor.y };
        }
        if (tile && !this.noBuildTile(tile.x, tile.z)) {
          this.syncPlacementPreviewAt(tile.x, tile.z, 0);
          this.tileHighlight.position.set(tile.x, 0.02, tile.z);
          this.tileHighlight.visible = true;
        } else {
          this.clearPlacementPreview();
          this.tileHighlight.visible = false;
        }
        this.signboardHoverHandler?.(null);
        return;
      }
      const stackTop =
        e.pointerType !== "touch"
          ? this.pickBlockTopStackTarget(e.clientX, e.clientY)
          : null;
      if (stackTop && !e.shiftKey) {
        this.clearGateNeighborFloorHints();
        this.syncPlacementPreviewAt(stackTop.x, stackTop.z, stackTop.y);
        this.tileHighlight.position.set(stackTop.x, 0.02, stackTop.z);
        this.tileHighlight.visible = true;
        this.signboardHoverHandler?.(null);
        return;
      }
      const blockHit = this.pickBlockKey(e.clientX, e.clientY);
      if (blockHit) {
        this.clearPlacementPreview();
        const meta = this.placedObjects.get(blockHit);
        if (meta && !meta.passable && !meta.ramp) {
          this.clearGateNeighborFloorHints();
          const [bx, bz, byRaw] = blockHit.split(",").map(Number);
          const by = Number.isFinite(byRaw) ? Math.floor(byRaw ?? 0) : 0;
          const h = this.obstacleHeight(meta);
          this.tileHighlight.position.set(bx!, 0.02, bz!);
          this.tileHighlight.visible = true;
          this.blockTopHighlight.position.set(
            bx!,
            by * BLOCK_SIZE + h * this.blockVisualScale + 0.03,
            bz!
          );
          this.blockTopHighlight.visible = true;

          const signboard = this.signboards.get(blockHit);
          if (signboard) {
            this.signboardHoverHandler?.(signboard);
          } else {
            this.signboardHoverHandler?.(null);
          }
          return;
        }
      }
      const placeTile = this.tryFloorBlockPlacementTile(e.clientX, e.clientY);
      if (placeTile) {
        const yLevel = this.nextOpenLevelAt(placeTile.x, placeTile.z);
        if (yLevel !== null) {
          this.syncPlacementPreviewAt(placeTile.x, placeTile.z, yLevel);
          this.tileHighlight.position.set(placeTile.x, 0.02, placeTile.z);
          this.tileHighlight.visible = true;
        } else {
          this.clearPlacementPreview();
          this.tileHighlight.visible = false;
        }
      } else {
        this.clearPlacementPreview();
        this.tileHighlight.visible = false;
      }
      this.refreshGateNeighborTileHints(e.clientX, e.clientY, placeTile);
      this.signboardHoverHandler?.(null);
      return;
    }

    const blockHit = this.pickBlockKey(e.clientX, e.clientY, true);
    const signboard = this.signboardUnder(blockHit, e.clientX, e.clientY);
    this.signboardHoverHandler?.(signboard);
    if (blockHit) {
      const meta = this.placedObjects.get(blockHit);
      if (meta && !meta.passable && !meta.ramp) {
        const [bx, bz, byRaw] = blockHit.split(",").map(Number);
        const by = Number.isFinite(byRaw) ? Math.floor(byRaw ?? 0) : 0;
        const h = this.obstacleHeight(meta);
        this.showDefaultTileHoverOutline(bx!, bz!);
        this.blockTopHighlight.position.set(
          bx!,
          by * BLOCK_SIZE + h * this.blockVisualScale + 0.03,
          bz!
        );
        this.blockTopHighlight.visible = true;
        return;
      }
    }
    this.blockTopHighlight.visible = false;
    const p =
      (blockHit && this.walkOntoTileOf(blockHit)) || this.pickWalkableTile(e.clientX, e.clientY);
    if (!p) {
      this.tileHighlight.visible = false;
      this.hideDefaultTileHoverOutline();
      return;
    }
    this.showDefaultTileHoverOutline(p.x, p.y);
  };

  /**
   * Runs `act` now for a mouse. For a finger it waits for the lift like a walk does, so what
   * cancels a walk (a drag, a second finger, a menu that opens) cancels this too.
   */
  private actOnTap(e: PointerEvent, act: () => void): void {
    if (e.pointerType !== "touch") return act();
    this.pendingPrimaryWalk = { pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, act };
    try {
      this.renderer.domElement.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  }

  /** Starts mining the block, after walking there if needed, or says that it is empty. */
  private mineTappedBlock(key: string): void {
    const bm = this.placedObjects.get(key);
    if (!bm?.claimable) return;
    const [bx, bz, byRaw] = key.split(",").map(Number);
    if (!bm.active) {
      this.showSelfPlayerActionMessage("There's no NIM left here :(");
      this.mineCooldownAttemptHandler?.();
      if (Number.isFinite(bx) && Number.isFinite(bz)) {
        this.reportMovementWatchIntent({
          x: bx!,
          z: bz!,
          layer: 0,
          reason: "mine_empty",
        });
      }
      return;
    }
    if (!this.claimBlockHandler) return;
    const by = Number.isFinite(byRaw)
      ? Math.max(0, Math.min(2, Math.floor(byRaw!)))
      : 0;
    const pos = this.getSelfPosition();
    const adjacent = !!(
      pos && isOrthogonallyAdjacentToFloorTile(pos.x, pos.z, bx!, bz!)
    );
    const claimIntent = adjacent
      ? "direct_adjacent_click"
      : "world_ctx_auto_walk";
    this.performClaimBlockAtWorld(bx!, bz!, by, { claimIntent });
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (this.catalogPreviewActive || this.roomChangePending) return;
    this.requestRender(250);
    if (e.button === 2 && Game.canUseRightDragCameraOrbit(e)) {
      this.suppressAvatarContextMenuFromRightOrbit = false;
      this.cameraOrbitEase = null;
      this.rightOrbitDrag = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
      };
      try {
        this.renderer.domElement.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      this.renderer.domElement.style.cursor = "grabbing";
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (e.button !== 0) return;
    if (e.pointerType === "touch") {
      // worldcup: while the floating joystick owns a finger, ignore any other finger so a
      // second touch can't start a two-finger camera/zoom mid-run.
      if (this.worldcupStick && e.pointerId !== this.worldcupStick.pointerId) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      this.touchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.touchPointers.size >= 2) {
        this.canvasPointerTool?.cancel();
        this.clearPendingPrimaryWalk();
        this.clearPendingBuildPlace();
        this.cancelPrefabPlacePreview();
        this.clearSelfEmojiTouchSession();
        this.clearOtherProfileTouchSession();
        this.pinchLastDistancePx = 0;
        this.touchTwoFingerMode = null;
        this.touchTwistPrevAngleValid = false;
        this.cameraOrbitEase = null;
        e.preventDefault();
        e.stopPropagation();
        return;
      }
    }
    if (!this.selfMesh) return;

    if (this.canvasPointerTool?.pointerDown(e)) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }

    if (
      e.pointerType === "touch" &&
      !this.teleporterDestPickHandler &&
      !this.repositionFrom
    ) {
      const avatar = this.pickClosestAvatarGroupAt(e.clientX, e.clientY);
      if (avatar === this.selfMesh) {
        this.clearOtherProfileTouchSession();
        const others = this.pickAllOtherHumanAvatarsAt(e.clientX, e.clientY);
        if (others.length > 0 && this.otherPlayerContextOpener) {
          const pointerId = e.pointerId;
          const startX = e.clientX;
          const startY = e.clientY;
          const emoteRowFirst =
            !!this.selfQuickEmojiOpener &&
            this.rayPickHitsSelfAvatar(startX, startY);
          const timer = setTimeout(() => {
            if (
              !this.otherProfileTouchSession ||
              this.otherProfileTouchSession.pointerId !== pointerId
            ) {
              return;
            }
            clearTimeout(this.otherProfileTouchSession.timer);
            this.otherProfileTouchSession = null;
            this.otherPlayerContextOpener?.({
              targets: others,
              clientX: startX,
              clientY: startY,
              emoteRowFirst,
            });
          }, Game.OTHER_PROFILE_LONGPRESS_MS);
          this.otherProfileTouchSession = {
            pointerId,
            startX,
            startY,
            timer,
            targets: others,
            emoteRowFirst,
          };
          e.preventDefault();
          e.stopPropagation();
          this.tileHighlight.visible = false;
          this.blockTopHighlight.visible = false;
          return;
        }
        if (this.selfQuickEmojiOpener) {
          const pointerId = e.pointerId;
          const startX = e.clientX;
          const startY = e.clientY;
          const timer = setTimeout(() => {
            if (
              !this.selfEmojiTouchSession ||
              this.selfEmojiTouchSession.pointerId !== pointerId
            ) {
              return;
            }
            clearTimeout(this.selfEmojiTouchSession.timer);
            this.selfEmojiTouchSession = null;
            this.selfQuickEmojiOpener?.();
          }, Game.SELF_EMOJI_LONGPRESS_MS);
          this.selfEmojiTouchSession = { pointerId, startX, startY, timer };
          e.preventDefault();
          e.stopPropagation();
          this.tileHighlight.visible = false;
          this.blockTopHighlight.visible = false;
          return;
        }
      }
      if (
        avatar &&
        avatar !== this.selfMesh &&
        this.otherPlayerContextOpener
      ) {
        const address = String(avatar.userData.address ?? "");
        const displayName = String(avatar.userData.displayName ?? "");
        if (!remotePlayerIsNpc(address, displayName)) {
          const targets = this.pickAllOtherHumanAvatarsAt(
            e.clientX,
            e.clientY
          );
          if (targets.length > 0) {
            this.clearSelfEmojiTouchSession();
            const pointerId = e.pointerId;
            const startX = e.clientX;
            const startY = e.clientY;
            const emoteRowFirst =
              !!this.selfQuickEmojiOpener &&
              this.rayPickHitsSelfAvatar(startX, startY);
            const timer = setTimeout(() => {
              if (
                !this.otherProfileTouchSession ||
                this.otherProfileTouchSession.pointerId !== pointerId
              ) {
                return;
              }
              clearTimeout(this.otherProfileTouchSession.timer);
              this.otherProfileTouchSession = null;
              this.otherPlayerContextOpener?.({
                targets,
                clientX: startX,
                clientY: startY,
                emoteRowFirst,
              });
            }, Game.OTHER_PROFILE_LONGPRESS_MS);
            this.otherProfileTouchSession = {
              pointerId,
              startX,
              startY,
              timer,
              targets,
              emoteRowFirst,
            };
            e.preventDefault();
            e.stopPropagation();
            this.tileHighlight.visible = false;
            this.blockTopHighlight.visible = false;
            return;
          }
        }
      }
    }

    e.preventDefault();
    e.stopPropagation();
    if (e.pointerType === "touch") {
      this.tileHighlight.visible = false;
      this.blockTopHighlight.visible = false;
    }

    // Check for signboard interaction first (especially important for mobile)
    let tappedKey: string | null = null;
    if (!this.buildMode && !this.floorExpandMode) {
      tappedKey =
        e.pointerType === "touch"
          ? this.pickBlockKeyForFinger(e.clientX, e.clientY)
          : this.pickBlockKey(e.clientX, e.clientY, true);
      const signboard = this.signboardUnder(tappedKey, e.clientX, e.clientY);
      // If a signboard was clicked, don't proceed with movement
      if (signboard) {
        this.signboardHoverHandler?.(signboard);
        return;
      }

      // If tapping elsewhere and not on a signboard, dismiss any open tooltip
      if (e.pointerType === "touch") {
        this.signboardHoverHandler?.(null);
      }
    }

    if (this.floorExpandMode) {
      const dest = this.pickFloor(e.clientX, e.clientY);
      if (dest) this.actOnTap(e, () => this.useFloorToolOn(dest));
      return;
    }

    if (this.buildMode) {
      if (this.objectPrefabPlaceActive && this.prefabPlaceDesign) {
        if (Game.usesPrefabPlaceTapConfirm()) {
          this.handlePrefabPlacePointerDown(e.clientX, e.clientY);
        } else {
          const anchor = this.resolvePrefabPlaceAnchorAtClick(
            e.clientX,
            e.clientY
          );
          if (anchor) {
            this.prefabPlaceHandler?.(
              anchor.x,
              anchor.z,
              this.prefabPlaceYawSteps
            );
          } else {
            this.tellPrefabRefused(this.prefabPlaceHoverAnchor);
          }
        }
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (this.objectPrefabSaveActive) {
        const dest = this.pickFloor(e.clientX, e.clientY);
        if (dest && this.tileWalkable(dest)) {
          this.prefabBboxDrag = {
            pointerId: e.pointerId,
            startX: dest.x,
            startZ: dest.y,
            curX: dest.x,
            curZ: dest.y,
          };
          try {
            this.renderer.domElement.setPointerCapture(e.pointerId);
          } catch {
            /* ignore */
          }
          const bbox = this.prefabBboxFromDrag();
          if (bbox) {
            this.syncPrefabBboxOverlay(bbox);
            this.emitPrefabBboxStats(bbox);
          }
        }
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (this.teleporterDestPickHandler) {
        const dest = this.pickFloor(e.clientX, e.clientY);
        if (!dest) return;
        if (!this.tileWalkable(dest)) return;
        if (this.hasAnyBlockAtTile(dest.x, dest.y)) return;
        if (this.noBuildTile(dest.x, dest.y)) return;
        const fn = this.teleporterDestPickHandler;
        this.teleporterDestPickHandler = null;
        fn(dest.x, dest.y);
        return;
      }
      if (this.buildFloorPickHandler) {
        const dest = this.pickFloor(e.clientX, e.clientY);
        if (!dest) return;
        this.buildFloorPickHandler(dest.x, dest.y);
        return;
      }
      if (this.repositionFrom) {
        if (!this.moveBlockHandler) {
          this.cancelReposition();
        } else {
          const billboardHit = this.pickBillboardId(e.clientX, e.clientY);
          if (billboardHit) {
            const spec = this.billboardSpecs.get(billboardHit);
            if (spec) {
              this.cancelReposition();
              this.selectBillboard(billboardHit);
              this.obstacleSelectHandler?.(spec.anchorX, spec.anchorZ, 0);
              return;
            }
          }
          const blockHit = this.pickBlockKey(e.clientX, e.clientY);
          if (blockHit) {
            const [bx, bz, byRaw] = blockHit.split(",").map(Number);
            const by = Number.isFinite(byRaw) ? Math.floor(byRaw ?? 0) : 0;
            const bbFloor = this.billboardIdForFloorTile(bx!, bz!, by);
            this.cancelReposition();
            if (bbFloor) {
              this.selectBillboard(bbFloor);
              this.obstacleSelectHandler?.(bx!, bz!, by);
            } else {
              this.setSelectedBlockKey(blockHit);
              this.obstacleSelectHandler?.(bx!, bz!, by);
            }
            return;
          }
          if (e.pointerType === "touch") {
            // As with placing: a ghost while the finger is down, and a second finger (zoom) takes it back.
            this.clearPendingBuildPlace();
            this.pendingBuildPlace = {
              pointerId: e.pointerId,
              startTileX: 0,
              startTileZ: 0,
              aims: [this.buildAim(e, null)],
            };
            try {
              this.renderer.domElement.setPointerCapture(e.pointerId);
            } catch {
              /* ignore */
            }
            this.previewRepositionAt(e.clientX, e.clientY);
            return;
          }
          this.commitRepositionAt(e.clientX, e.clientY);
          return;
        }
      }

      const saleDisplayHit = this.pickSaleDisplayId(e.clientX, e.clientY);
      if (saleDisplayHit) {
        const entry = this.saleDisplayEntries.get(saleDisplayHit);
        if (entry && this.saleDisplayClickHandler) {
          this.saleDisplayClickHandler(entry.wire);
          return;
        }
      }

      const billboardHit = this.pickBillboardId(e.clientX, e.clientY);
      if (billboardHit) {
        const spec = this.billboardSpecs.get(billboardHit);
        if (spec) {
          this.selectBillboard(billboardHit);
          this.obstacleSelectHandler?.(spec.anchorX, spec.anchorZ, 0);
          return;
        }
      }

      if (this.attentionMarkerToolActive) {
        const markerTile = this.pickAttentionMarkerTile(e.clientX, e.clientY);
        if (markerTile) {
          this.clearPlacementPreview();
          this.selectAttentionMarker(markerTile.x, markerTile.z);
          this.attentionMarkerSelectHandler?.(markerTile.x, markerTile.z);
          return;
        }
        // Tool active: do not select co-occupant blocks; place (or walk) instead.
        const here = this.selfTile();
        const dest = this.pickFloor(e.clientX, e.clientY);
        if (dest) {
          const dx = here.x - dest.x;
          const dz = here.y - dest.y;
          const distance = Math.hypot(dx, dz);
          if (distance > this.placeRadiusBlocks + 1e-6) {
            const k = tileKey(dest.x, dest.y);
            if (
              this.blockingTileKeys.has(k) &&
              !this.selfPassableBlockingFloorTile(dest.x, dest.y)
            ) {
              return;
            }
            if (!this.tileClickHandler) return;
            this.pendingPrimaryWalk = {
              pointerId: e.pointerId,
              startX: e.clientX,
              startY: e.clientY,
            };
            try {
              this.renderer.domElement.setPointerCapture(e.pointerId);
            } catch {
              /* ignore */
            }
            this.previewWalkNavigationAt(e.clientX, e.clientY);
            return;
          }
        }
        const placeT = this.tryBuildPlacementFloorTile(e.clientX, e.clientY);
        if (!placeT) return;
        if (this.noBuildTile(placeT.x, placeT.z)) return;
        this.clearPlacementPreview();
        const placeFn = this.placeBlockHandler;
        if (placeFn) placeFn(placeT.x, placeT.z);
        return;
      }

      const blockHit = this.pickBlockKey(e.clientX, e.clientY);
      if (blockHit) {
        const [bx, bz, byRaw] = blockHit.split(",").map(Number);
        const by = Number.isFinite(byRaw) ? Math.floor(byRaw ?? 0) : 0;
        const bbFloor = this.billboardIdForFloorTile(bx!, bz!, by);
        if (bbFloor) {
          this.selectBillboard(bbFloor);
          this.obstacleSelectHandler?.(bx!, bz!, by);
          return;
        }
        if (this.buildTapRefused(bx!, bz!)) return;
        if (e.pointerType !== "touch" && !e.shiftKey) {
          const stackTop = this.pickBlockTopStackTarget(e.clientX, e.clientY);
          if (stackTop) {
            this.clearPlacementPreview();
            this.placeBlockHandler?.(stackTop.x, stackTop.z);
            return;
          }
        }
        const selected = this.getSelectedBlockTile();
        const canStackHere = this.nextOpenLevelAt(bx!, bz!) !== null;
        if (
          !this.selectedBillboardId &&
          this.placeBlockHandler &&
          selected &&
          selected.x === bx &&
          selected.z === bz &&
          selected.y === by &&
          e.ctrlKey &&
          canStackHere
        ) {
          this.clearPlacementPreview();
          this.placeBlockHandler(bx!, bz!);
          return;
        }
        this.setSelectedBlockKey(blockHit);
        this.obstacleSelectHandler?.(bx!, bz!, by);
        return;
      }

      const dest = this.pickFloor(e.clientX, e.clientY);
      if (!dest) return;
      if (!this.tileWalkable(dest)) return;
      
      // Check if click is within build radius - if not, trigger movement instead
      const here = this.selfTile();
      const dx = here.x - dest.x;
      const dz = here.y - dest.y;
      const distance = Math.hypot(dx, dz);
      if (distance > this.placeRadiusBlocks + 1e-6) {
        // Outside build radius - trigger walking instead of placing (on pointerup)
        const k = tileKey(dest.x, dest.y);
        if (
          this.blockingTileKeys.has(k) &&
          !this.selfPassableBlockingFloorTile(dest.x, dest.y)
        ) {
          return;
        }
        if (!this.tileClickHandler) return;
        this.pendingPrimaryWalk = {
          pointerId: e.pointerId,
          startX: e.clientX,
          startY: e.clientY,
        };
        try {
          this.renderer.domElement.setPointerCapture(e.pointerId);
        } catch {
          /* ignore */
        }
        this.previewWalkNavigationAt(e.clientX, e.clientY);
        return;
      }
      if (this.buildTapRefused(dest.x, dest.y)) return;
      
      const placeT = this.tryBuildPlacementFloorTile(e.clientX, e.clientY);
      if (!placeT) {
        if (e.pointerType !== "touch") {
          this.sayCannotBuildAt(dest.x, dest.y);
          return;
        }
        this.clearPendingBuildPlace();
        this.pendingBuildPlace = {
          pointerId: e.pointerId,
          startTileX: dest.x,
          startTileZ: dest.y,
          refused: true,
          aims: [this.buildAim(e, null)],
        };
        return;
      }
      const teleporterKey = this.getTeleporterBlockKeyAtTile(
        placeT.x,
        placeT.z
      );
      if (teleporterKey) {
        const [tx, tz, tyRaw] = teleporterKey.split(",").map(Number);
        const ty = Number.isFinite(tyRaw) ? Math.floor(tyRaw ?? 0) : 0;
        this.setSelectedBlockKey(teleporterKey);
        this.obstacleSelectHandler?.(tx!, tz!, ty);
        return;
      }
      const yOpen = this.nextOpenLevelAt(placeT.x, placeT.z);
      if (yOpen === null) return;
      if (e.pointerType === "touch") {
        this.clearPendingBuildPlace();
        this.pendingBuildPlace = {
          pointerId: e.pointerId,
          startTileX: placeT.x,
          startTileZ: placeT.z,
          aims: [this.buildAim(e, placeT)],
        };
        try {
          this.renderer.domElement.setPointerCapture(e.pointerId);
        } catch {
          /* ignore */
        }
        if (!this.billboardPlacementPreview) {
          this.syncPlacementPreviewAt(placeT.x, placeT.z, yOpen);
        }
        return;
      }
      this.clearPlacementPreview();
      const placeFn = this.placeBlockHandler;
      if (placeFn) placeFn(placeT.x, placeT.z);
      return;
    }

    // worldcup: on the pitch, defer to pointerup like elsewhere but accept ANY ground hit (not just
    // walkable grid tiles), so tap/click-to-move and the floating joystick all work from wherever the
    // pointer goes down - including over the stands / outfield margin behind the goals. This must run
    // for mouse as well as touch: the generic walk path below uses `pickWalkableTile`, which returns
    // nothing for an off-pitch click (the stands), so a mouse click there would otherwise be dropped.
    if (
      this.isWorldcupFreeMoveRoom() &&
      !this.worldcupMoveLocked &&
      !this.buildMode &&
      !this.floorExpandMode &&
      this.tileClickHandler &&
      this.pickFloorRaw(e.clientX, e.clientY)
    ) {
      this.pendingPrimaryWalk = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
      };
      try {
        this.renderer.domElement.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      this.previewWalkNavigationAt(e.clientX, e.clientY);
      return;
    }

    // wilds: world objects (trees, rocks, fishing spots, barriers, waystones) stand on blocked
    // tiles, so the walkable-tile gate below would drop a tap on their base before the
    // interceptor sees it. Defer every tap to pointerup; the interceptor decides, and a miss
    // falls back to the normal walk resolution.
    if ((this.worldTapInterceptor || this.patronsBoardAt(e.clientX, e.clientY)) && this.tileClickHandler) {
      this.pendingPrimaryWalk = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
      };
      try {
        this.renderer.domElement.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      return;
    }

    if (tappedKey) {
      const bm = this.placedObjects.get(tappedKey);
      if (bm) {
        if (bm.claimable && !bm.passable) {
          const key = tappedKey;
          this.actOnTap(e, () => this.mineTappedBlock(key));
          return;
        }
        // Normal block walking logic (on pointerup)
        if (!bm.passable && !bm.ramp) {
          if (!this.tileClickHandler) return;
          this.pendingPrimaryWalk = {
            pointerId: e.pointerId,
            startX: e.clientX,
            startY: e.clientY,
          };
          try {
            this.renderer.domElement.setPointerCapture(e.pointerId);
          } catch {
            /* ignore */
          }
          this.previewWalkNavigationAt(e.clientX, e.clientY);
          return;
        }
      }
    }
    if (!this.tileClickHandler) return;
    this.pendingPrimaryWalk = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
    };
    try {
      this.renderer.domElement.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    this.previewWalkNavigationAt(e.clientX, e.clientY);
  };

  setSelf(address: string, displayName?: string): void {
    this.clearSelfEmojiTouchSession();
    this.clearOtherProfileTouchSession();
    this.selfAddress = address;
    if (!address.trim()) this.unlockedPadInstanceIds.clear();
    this.cameraFollowReady = false;
    this.cameraLookAhead.set(0, 0, 0);
    this.selfTargetPos = null;
    this.selfMoveOrder = null;
    this.lastSelfPlayback = null;
    this.walkAhead.reset();
    this.selfServerVx = 0;
    this.selfServerVz = 0;
    this.selfLastServerRecvMs = performance.now();
    this.lookAtAnim = null;
    if (this.selfMesh) {
      this.disposeAvatarGroup(this.selfMesh);
      this.scene.remove(this.selfMesh);
      this.selfMesh = null;
    }
    if (this.streamObserverMode) {
      return;
    }
    const label = displayName || walletDisplayName(address);
    const g = this.makeAvatar(address, label);
    this.selfMesh = g;
    // Mid-warp the player's place in the new room is not known yet: stay put until it is.
    const stay = this.roomWarp.current()?.self;
    if (stay) g.position.set(stay.x, stay.y, stay.z);
    this.scene.add(g);
  }

  markUnlockPadUnlocked(instanceId: string): void {
    const id = instanceId.trim();
    if (!id) return;
    const wasNew = !this.unlockedPadInstanceIds.has(id);
    this.unlockedPadInstanceIds.add(id);
    if (wasNew) this.syncUnlockPadMeshesForInstance(id);
  }

  setUnlockedPadInstanceIds(ids: readonly string[]): void {
    const before = new Set(this.unlockedPadInstanceIds);
    this.unlockedPadInstanceIds.clear();
    for (const raw of ids) {
      const id = String(raw ?? "").trim();
      if (id) this.unlockedPadInstanceIds.add(id);
    }
    for (const id of new Set([...before, ...this.unlockedPadInstanceIds])) {
      if (before.has(id) !== this.unlockedPadInstanceIds.has(id)) this.syncUnlockPadMeshesForInstance(id);
    }
    this.syncBlockMeshes();
  }

  private syncUnlockPadMeshesForInstance(instanceId: string): void {
    const keys = new Set<string>();
    for (const [k, meta] of this.placedObjects) {
      if (meta.unlockPad?.instanceId === instanceId) keys.add(k);
    }
    if (keys.size) this.syncBlockMeshesForKeys(keys);
  }

  hasUnlockPadUnlocked(instanceId: string): boolean {
    return this.unlockedPadInstanceIds.has(instanceId.trim());
  }

  getUnlockedPadInstanceIds(): ReadonlySet<string> {
    return this.unlockedPadInstanceIds;
  }

  /**
   * Unlock Pad the local player is orthogonally adjacent to and has not unlocked.
   */
  getAdjacentLockedUnlockPad(): {
    x: number;
    z: number;
    y: number;
    buttonLabel: string;
    instanceId: string;
    proofMode: "optimistic" | "payment_intent";
  } | null {
    if (!this.selfMesh) return null;
    const here = this.selfTile();
    const neighbors: [number, number][] = [
      [here.x + 1, here.y],
      [here.x - 1, here.y],
      [here.x, here.y + 1],
      [here.x, here.y - 1],
    ];
    for (const [x, z] of neighbors) {
      for (const y of [0, 1, 2]) {
        const meta = this.placedObjects.get(blockKey(x, z, y));
        const pad = meta?.unlockPad;
        if (!pad?.instanceId) continue;
        if (this.unlockedPadInstanceIds.has(pad.instanceId)) continue;
        return {
          x,
          z,
          y,
          buttonLabel: pad.buttonLabel || "Unlock",
          instanceId: pad.instanceId,
          proofMode:
            pad.proofMode === "optimistic" ? "optimistic" : "payment_intent",
        };
      }
    }
    return null;
  }

  dispose(): void {
    this.endWorldcupStick();
    this.overviewBlocks.clear();
    this.overviewFloor.clear();
    this.overviewSigns.clear();
    this.clearPendingBuildPlace();
    this.clearPlacementPreview();
    this.clearAttentionMarkerPickCues();
    this.attentionMarkerPickCueGeom?.dispose();
    this.attentionMarkerPickCueMat?.dispose();
    this.attentionMarkerPickCueSelectedMat?.dispose();
    this.attentionMarkerPickCueGeom = null;
    this.attentionMarkerPickCueMat = null;
    this.attentionMarkerPickCueSelectedMat = null;
    this.clearNoWalkFloorCues();
    disposeNoWalkFloorCueResources(this.noWalkFloorCueRes);
    this.noWalkFloorCueRes = null;
    this.clearPendingPrimaryWalk();
    this.pendingGateAdjacentInteract = null;
    if (this.rightOrbitDrag) {
      const id = this.rightOrbitDrag.pointerId;
      try {
        if (this.renderer.domElement.hasPointerCapture?.(id)) {
          this.renderer.domElement.releasePointerCapture(id);
        }
      } catch {
        /* ignore */
      }
      this.rightOrbitDrag = null;
      this.renderer.domElement.style.cursor = "pointer";
    }
    this.cameraOrbitEase = null;
    this.touchTwoFingerMode = null;
    this.touchTwistPrevAngleValid = false;
    this.suppressAvatarContextMenuFromRightOrbit = false;
    this.ro.disconnect();
    const canvas = this.renderer.domElement;
    canvas.removeEventListener("pointermove", this.onPointerMove);
    canvas.removeEventListener("pointerdown", this.onPointerDown);
    canvas.removeEventListener("pointerup", this.onPointerUp);
    canvas.removeEventListener("pointercancel", this.onPointerUp);
    canvas.removeEventListener("wheel", this.onWheel);
    canvas.removeEventListener("contextmenu", this.onCanvasContextMenu, true);
    window.removeEventListener("pointerup", this.onWindowTouchPointerEnd, true);
    window.removeEventListener(
      "pointercancel",
      this.onWindowTouchPointerEnd,
      true
    );
    window.removeEventListener("pointerdown", this.onWindowTouchPointerDown, true);
    document.removeEventListener(
      "visibilitychange",
      this.onDocumentVisibilityChange
    );
    window.removeEventListener("pagehide", this.onWindowPageHide);
    this.touchPointers.clear();
    this.pinchLastDistancePx = 0;
    this.touchTwoFingerMode = null;
    this.touchTwistPrevAngleValid = false;
    this.clearSelfEmojiTouchSession();
    this.clearOtherProfileTouchSession();
    this.selfQuickEmojiOpener = null;
    this.otherPlayerContextOpener = null;
    this.clearMosquitoTagVisuals();
    this.worldTileContextOpener = null;
    this.gateDoubleOpenHandler = null;
    if (this.selfMesh) {
      this.disposeAvatarGroup(this.selfMesh);
      this.scene.remove(this.selfMesh);
      this.selfMesh = null;
    }
    this.selfTargetPos = null;
    for (const [, g] of this.others) {
      this.disposeAvatarGroup(g);
      this.scene.remove(g);
    }
    this.others.clear();
    this.targetPos.clear();
    this.remoteMoveOrders.clear();
    this.lastRemotePlayback.clear();
    this.selfMoveOrder = null;
    this.lastSelfPlayback = null;
    this.roomWarp.finish();
    for (const [, mesh] of this.canvasIdenticonMeshes) {
      this.scene.remove(mesh);
      mesh.geometry.dispose();
      if (mesh.material instanceof THREE.Material) {
        mesh.material.dispose();
      }
    }
    this.canvasIdenticonMeshes.clear();
    for (const [, mesh] of this.blockMeshes) {
      this.scene.remove(mesh);
      disposePlacedBlockGroupContents(mesh);
    }
    this.blockMeshes.clear();
    this.invalidateSignpostHintOcclIndex();
    this.meshResidentChunks.clear();
    this.lastMeshResidencyChunkSig = "";
    this.lastResidencyCheckX = Number.NaN;
    this.lastResidencyCheckZ = Number.NaN;
    this.meshBuildQueue.length = 0;
    this.meshBuildQueueSet.clear();
    this.extraFloorKeysByChunk.clear();
    this.disposeInstancedBlockMeshes();
    this.walkableFloorTiles.clear();
    this.groundEdges.reset();
    this.disposeWalkableFloorVisualMeshes();
    for (const [, marker] of this.doorMarkerMeshes) {
      this.scene.remove(marker);
      marker.geometry.dispose();
      (marker.material as THREE.Material).dispose();
    }
    this.doorMarkerMeshes.clear();
    this.clearTeleporterMarkers();
    this.voxelTexts.dispose();
    this.groundEdges.dispose();
    this.walkableFloorTileTopGeom.dispose();
    this.walkableFloorSolidMaterial.dispose();
    this.walkableFloorPortalMaterial.dispose();
    this.pathGeom.dispose();
    (this.pathLine.material as THREE.Material).dispose();
    this.trailGeom.dispose();
    (this.trailLine.material as THREE.Material).dispose();
    this.movementWatchView?.dispose();
    this.movementWatchView = null;
    this.selectionOutline.geometry.dispose();
    this.selectionOutlineMat.dispose();
    this.teleporterLinkHighlight.geometry.dispose();
    this.teleporterLinkHighlightMat.dispose();
    this.teleporterDraftDestHighlight.geometry.dispose();
    this.teleporterDraftDestHighlightMat.dispose();
    this.roomEntrySpawnRing.geometry.dispose();
    this.roomEntrySpawnRingMat.dispose();
    this.tutorialMineHighlightRing.geometry.dispose();
    this.tutorialMineHighlightRingMat.dispose();
    this.clearTutorialAttentionCue();
    this.defaultTileHoverOutline.geometry.dispose();
    this.defaultTileHoverOutlineMat.dispose();
    this.tileHighlightMat.dispose();
    this.blockTopHighlight.geometry.dispose();
    (this.blockTopHighlight.material as THREE.Material).dispose();
    for (const [, m] of this.placementHintMeshes) {
      this.scene.remove(m);
    }
    this.placementHintMeshes.clear();
    this.placementHintGeom.dispose();
    this.placementHintMat.dispose();
    this.clearFloorBuildRangeOutlines();
    this.floorBuildOutlineMat.dispose();
    this.clearFloorHoverVisuals();
    this.floorHoverOutlineValidMat.dispose();
    this.floorHoverOutlineInvalidMat.dispose();
    for (const m of this.floorHoverPreviewMeshes) {
      this.scene.remove(m);
    }
    this.floorHoverPreviewMeshes.length = 0;
    this.floorHoverPreviewGeom.dispose();
    this.floorHoverPreviewMat.dispose();
    for (const m of this.billboardFootprintPreviewMeshes) {
      this.scene.remove(m);
    }
    this.billboardFootprintPreviewMeshes.length = 0;
    this.billboardFootprintPreviewGeom.dispose();
    this.billboardFootprintPreviewValidMat.dispose();
    this.billboardFootprintPreviewInvalidMat.dispose();
    for (const m of this.floorBrushPreviewMeshes) {
      this.scene.remove(m);
    }
    this.floorBrushPreviewMeshes.length = 0;
    this.floorBrushPreviewGeom.dispose();
    this.floorBrushPreviewValidMat.dispose();
    this.floorBrushPreviewInvalidMat.dispose();
    for (const m of this.saleDisplayWalkPathPreviewMeshes) {
      this.scene.remove(m);
    }
    this.saleDisplayWalkPathPreviewMeshes.length = 0;
    this.saleDisplayWalkPathPreviewGeom.dispose();
    this.saleDisplayWalkPathPreviewStartMat.dispose();
    this.saleDisplayWalkPathPreviewMidMat.dispose();
    this.saleDisplayWalkPathPreviewEndMat.dispose();
    for (const m of this.prefabSaveFootprintMeshes) {
      this.scene.remove(m);
    }
    this.prefabSaveFootprintMeshes.length = 0;
    this.prefabSaveFootprintValidMat.dispose();
    this.prefabSaveFootprintInvalidMat.dispose();
    this.prefabSaveOutlineMat.dispose();
    this.prefabReplaceMarks?.dispose();
    this.clearPrefabSaveMeshGhost();
    this.removeBillboardInteractGhost();
    this.billboardPreviewPlaceholderTex.dispose();
    this.patronsFace?.texture.dispose();
    this.signpostHintPlaceholderTexture.dispose();
    this.signpostHintDocTexture?.dispose();
    this.fogOfWar.dispose();
    for (const addr of [...this.typingIndicatorByAddress.keys()]) {
      this.removeTypingIndicator(addr);
    }
    for (const k of [...this.floatingTexts.keys()]) {
      this.removeFloatingTextEntry(k);
    }
    // Release the underlying WebGL context, not just the renderer's GPU
    // resources. renderer.dispose() alone leaves the context alive until GC,
    // so short-lived Game instances (e.g. one per room-catalog preview) pile
    // up contexts and the browser evicts the oldest live one - which is the
    // real game canvas, turning it permanently black. forceContextLoss()
    // frees the context immediately. Also detach the canvas so it can be GC'd.
    this.renderer.dispose();
    if (typeof this.renderer.forceContextLoss === "function") {
      this.renderer.forceContextLoss();
    }
    this.renderer.domElement.remove();
  }

  private pathLineMat(): THREE.LineBasicMaterial {
    return this.pathLine.material as THREE.LineBasicMaterial;
  }

  private trailLineMat(): THREE.LineBasicMaterial {
    return this.trailLine.material as THREE.LineBasicMaterial;
  }

  private hideTrailImmediate(): void {
    this.trailFadingOut = false;
    this.trailLine.visible = false;
    this.trailLineMat().opacity = PATH_LINE_OPACITY_FULL;
  }

  private spawnTrailFadeTerrain(
    removed: { x: number; z: number; layer: 0 | 1 }[]
  ): void {
    if (removed.length < 2) return;
    const placed = this.placedObjects;
    const arr = new Float32Array(removed.length * 3);
    for (let i = 0; i < removed.length; i++) {
      const t = removed[i]!;
      arr[i * 3] = t.x;
      arr[i * 3 + 1] = waypointWorldY(t.layer, t.x, t.z, placed) + PATH_Y;
      arr[i * 3 + 2] = t.z;
    }
    this.trailGeom.setAttribute(
      "position",
      new THREE.BufferAttribute(arr, 3)
    );
    this.trailGeom.computeBoundingSphere();
    const mat = this.trailLineMat();
    mat.opacity = PATH_LINE_OPACITY_FULL;
    this.trailLine.visible = true;
    this.trailFadingOut = true;
  }

  private resetPathLineOpacity(): void {
    this.pathFadingOut = false;
    this.pathLineMat().opacity = PATH_LINE_OPACITY_FULL;
  }

  /** Starts a quick opacity fade; line stays visible until fully transparent. */
  private beginPathFadeOut(): void {
    if (!this.pathLine.visible) return;
    if (this.pathLineMat().opacity <= 0.01) return;
    this.pathFadingOut = true;
  }

  private updatePathFade(dt: number): void {
    const rate = PATH_LINE_OPACITY_FULL / PATH_FADE_DURATION_SEC;

    if (this.pathFadingOut) {
      const mat = this.pathLineMat();
      mat.opacity -= rate * dt;
      if (mat.opacity <= 0.01) {
        mat.opacity = 0;
        this.pathLine.visible = false;
        this.pathFadingOut = false;
      }
    }

    if (this.trailFadingOut) {
      const mat = this.trailLineMat();
      mat.opacity -= rate * dt;
      if (mat.opacity <= 0.01) {
        mat.opacity = 0;
        this.trailLine.visible = false;
        this.trailFadingOut = false;
      }
    }
  }

  /** Polyline through tile centers with terrain layer heights (matches server `pathfindTerrain`). */
  private setPathPolylineTerrain(
    path: { x: number; z: number; layer: 0 | 1 }[]
  ): void {
    if (path.length < 2) {
      this.lastTerrainPath = null;
      this.beginPathFadeOut();
      return;
    }

    if (this.lastTerrainPath) {
      const k = findPrefixTerrainRemoved(this.lastTerrainPath, path);
      if (k !== null && k > 0) {
        this.spawnTrailFadeTerrain(this.lastTerrainPath.slice(0, k + 1));
      } else if (k === null) {
        this.hideTrailImmediate();
      }
    }

    this.resetPathLineOpacity();
    const placed = this.placedObjects;
    const arr = new Float32Array(path.length * 3);
    for (let i = 0; i < path.length; i++) {
      const t = path[i]!;
      const y = waypointWorldY(t.layer, t.x, t.z, placed) + PATH_Y;
      if (
        !Number.isFinite(t.x) ||
        !Number.isFinite(t.z) ||
        !Number.isFinite(y)
      ) {
        this.lastTerrainPath = null;
        this.beginPathFadeOut();
        return;
      }
      arr[i * 3] = t.x;
      arr[i * 3 + 1] = y;
      arr[i * 3 + 2] = t.z;
    }
    this.pathGeom.setAttribute(
      "position",
      new THREE.BufferAttribute(arr, 3)
    );
    this.pathGeom.computeBoundingSphere();
    this.pathLine.visible = true;

    this.lastTerrainPath = path.map((p) => ({
      x: p.x,
      z: p.z,
      layer: p.layer,
    }));
  }

  /** Updates the line to only the remaining route (BFS around obstacles, same as server). */
  private refreshPathLine():
    | "no_goal"
    | "at_goal"
    | "no_path"
    | "ok" {
    const goal = this.pathPreviewGoal ?? this.pathGoal;
    if (!goal || !this.selfMesh) {
      this.lastTerrainPath = null;
      this.hideTrailImmediate();
      this.beginPathFadeOut();
      return "no_goal";
    }
    // worldcup: on the pitch, draw a straight line to the float target (no grid pathfinding).
    if (this.isWorldcupFreeMoveRoom()) {
      return this.refreshFieldStraightPathLine(goal);
    }
    const here = snapFloorTile(this.selfMesh.position.x, this.selfMesh.position.z);
    const moverCtx = this.pathfindMover();
    if (here.x === goal.ft.x && here.y === goal.ft.y) {
      const curLayer = inferStartLayerClient(
        this.selfMesh.position.x,
        this.selfMesh.position.z,
        this.selfMesh.position.y,
        this.placedObjects,
        moverCtx,
        this.roomId
      );
      if (curLayer === goal.layer) {
        if (this.pathPreviewGoal) {
          this.pathPreviewGoal = null;
        } else {
          this.pathGoal = null;
        }
        this.lastTerrainPath = null;
        this.hideTrailImmediate();
        this.beginPathFadeOut();
        return "at_goal";
      }
    }
    const startLayer = inferStartLayerClient(
      this.selfMesh.position.x,
      this.selfMesh.position.z,
      this.selfMesh.position.y,
      this.placedObjects,
      moverCtx,
      this.roomId
    );
    const remaining = this.remainingTerrainPathForLine(
      here,
      startLayer,
      goal,
      moverCtx
    );
    if (!remaining || remaining.length < 2) {
      if (this.pathPreviewGoal) {
        this.pathPreviewGoal = null;
      } else {
        this.pathGoal = null;
      }
      this.lastTerrainPath = null;
      this.hideTrailImmediate();
      this.beginPathFadeOut();
      return "no_path";
    }
    this.setPathPolylineTerrain(remaining);
    return "ok";
  }

  /**
   * Remaining route for the path line: trims the cached route, re-pathfinds only when stale.
   * With `beside` it leads to the nearest tile next to the goal, and is not kept: of two equally
   * short routes to that tile the server may take the other one.
   */
  private remainingTerrainPathForLine(
    here: FloorTile,
    startLayer: 0 | 1,
    goal: { ft: FloorTile; layer: 0 | 1 },
    moverCtx: PathfindMoverContext | null,
    beside = false
  ): { x: number; z: number; layer: 0 | 1 }[] | null {
    const now = performance.now();
    const c = this.pathLineCache;
    if (
      c &&
      c.goalX === goal.ft.x &&
      c.goalZ === goal.ft.y &&
      c.goalLayer === goal.layer &&
      c.sceneVersion === this.sceneMutationVersion &&
      now - c.computedAtMs < Game.PATH_LINE_CACHE_MS
    ) {
      const end = Math.min(c.path.length, c.idx + 4);
      for (let i = c.idx; i < end; i++) {
        const p = c.path[i]!;
        if (p.x === here.x && p.z === here.y && p.layer === startLayer) {
          c.idx = i;
          return i === 0 ? c.path : c.path.slice(i);
        }
      }
    }
    const path = pathfindTerrain(
      here.x,
      here.y,
      startLayer,
      goal.ft.x,
      goal.ft.y,
      goal.layer,
      this.placedObjects,
      this.extraFloorKeys,
      this.roomId,
      this.removedBaseFloorKeys.size > 0 ? this.removedBaseFloorKeys : undefined,
      moverCtx ?? undefined,
      this.noWalkFloorArg(),
      beside
    );
    this.pathLineCache =
      path && path.length >= 2 && !beside
        ? {
            goalX: goal.ft.x,
            goalZ: goal.ft.y,
            goalLayer: goal.layer,
            sceneVersion: this.sceneMutationVersion,
            computedAtMs: now,
            path,
            idx: 0,
          }
        : null;
    return path;
  }

  /** The local player as `pathfindTerrain` wants it: whose gates and Unlock Pads are open. */
  private pathfindMover(): PathfindMoverContext | null {
    if (!this.selfAddress) return null;
    return {
      address: this.selfAddress.replace(/\s+/g, "").toUpperCase(),
      nowMs: Date.now(),
      unlockedPadInstanceIds: this.unlockedPadInstanceIds,
    };
  }

  /**
   * worldcup: straight 2-point preview from the player to the float pitch target. Clears the
   * goal on arrival so the door "Enter" affordance can appear once the player has stopped.
   */
  private refreshFieldStraightPathLine(goal: {
    ft: FloorTile;
    layer: 0 | 1;
    world?: { x: number; z: number };
  }): "at_goal" | "ok" {
    const self = this.selfMesh!;
    const target = goal.world ?? { x: goal.ft.x, z: goal.ft.y };
    const dist = Math.hypot(
      target.x - self.position.x,
      target.z - self.position.z
    );
    if (dist < 0.25) {
      if (this.pathPreviewGoal) {
        this.pathPreviewGoal = null;
      } else {
        this.pathGoal = null;
      }
      this.lastTerrainPath = null;
      this.hideTrailImmediate();
      this.beginPathFadeOut();
      return "at_goal";
    }
    this.setPathPolylineTerrain([
      { x: self.position.x, z: self.position.z, layer: 0 },
      { x: target.x, z: target.z, layer: 0 },
    ]);
    return "ok";
  }

  /** Door tile currently under the local player, if any. */
  getStandingDoor(): {
    x: number;
    z: number;
    targetRoomId: string;
    spawnX: number;
    spawnZ: number;
  } | null {
    if (!this.selfMesh) return null;
    const here = this.selfTile();
    for (const d of this.doors) {
      if (d.x === here.x && d.z === here.y) return d;
    }
    return null;
  }

  triggerStandingDoorTransition(): boolean {
    if (!this.roomChangeHandler) return false;
    const d = this.getStandingDoor();
    if (!d) return false;
    // Mid-step onto the door: drop the pending walk so Space / Enter can
    // reconnect instead of no-oping while beginRoomTransition blacks the screen.
    this.pathGoal = null;
    this.pathPreviewGoal = null;
    this.refreshPathLine();
    this.roomChangeHandler(d.targetRoomId, d.spawnX, d.spawnZ);
    return true;
  }

  /** Shared vertical pillar (white gradient) used for door portals and teleporter tiles. */
  private createPortalPillarMesh(
    wx: number,
    wz: number,
    opts?: { dim?: boolean; pillarColorRgb?: number }
  ): THREE.Mesh {
    const dim = opts?.dim ?? false;
    const pillarRgb =
      opts?.pillarColorRgb !== undefined
        ? resolveBlockColorRgb({ colorRgb: opts.pillarColorRgb })
        : TERRAIN_TILE_DOOR_MARKER_COLOR;
    const markerGeom = new THREE.BoxGeometry(
      TERRAIN_TILE_DOOR_MARKER_SIZE,
      TERRAIN_TILE_DOOR_MARKER_HEIGHT,
      TERRAIN_TILE_DOOR_MARKER_SIZE
    );
    const markerMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uColor: {
          value: new THREE.Color(pillarRgb),
        },
        uHeight: { value: TERRAIN_TILE_DOOR_MARKER_HEIGHT },
        uAlphaBottom: {
          value: dim
            ? TERRAIN_TILE_DOOR_MARKER_ALPHA_BOTTOM * 0.35
            : TERRAIN_TILE_DOOR_MARKER_ALPHA_BOTTOM,
        },
        uAlphaTop: {
          value: dim
            ? TERRAIN_TILE_DOOR_MARKER_ALPHA_TOP * 0.45
            : TERRAIN_TILE_DOOR_MARKER_ALPHA_TOP,
        },
      },
      vertexShader: `
        varying float vGradient;
        uniform float uHeight;
        void main() {
          vGradient = (position.y / uHeight) + 0.5;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uAlphaBottom;
        uniform float uAlphaTop;
        varying float vGradient;
        void main() {
          float t = clamp(vGradient, 0.0, 1.0);
          float alpha = mix(uAlphaBottom, uAlphaTop, t);
          if (alpha <= 0.01) discard;
          vec3 color = mix(uColor, vec3(1.0), (1.0 - t) * 0.2);
          gl_FragColor = vec4(color, alpha);
        }
      `,
    });
    const doorMarker = new THREE.Mesh(markerGeom, markerMat);
    doorMarker.userData["portalLight"] = true;
    doorMarker.position.set(
      wx,
      0.01 + TERRAIN_TILE_DOOR_MARKER_HEIGHT / 2,
      wz
    );
    return doorMarker;
  }

  private clearTeleporterMarkers(): void {
    for (const [, marker] of this.teleporterMarkerMeshes) {
      this.disposeDirectoryNameSprite(marker);
      this.scene.remove(marker);
      marker.geometry.dispose();
      (marker.material as THREE.Material).dispose();
    }
    this.teleporterMarkerMeshes.clear();
  }

  private disposeDirectoryNameSprite(marker: THREE.Object3D): void {
    const sprite = marker.userData.directoryNameSprite as THREE.Sprite | undefined;
    if (sprite) {
      marker.remove(sprite);
      const mat = sprite.material;
      if (mat instanceof THREE.SpriteMaterial) {
        mat.map?.dispose();
        mat.dispose();
      }
    }
    delete marker.userData.directoryNameSprite;
    delete marker.userData.directoryNameText;
    delete marker.userData.directoryNameOwner;
    const occupancy = marker.userData.directoryOccupancySprite as
      | THREE.Sprite
      | undefined;
    if (occupancy) {
      marker.remove(occupancy);
      const occMat = occupancy.material;
      if (occMat instanceof THREE.SpriteMaterial) {
        occMat.map?.dispose();
        occMat.dispose();
      }
    }
    delete marker.userData.directoryOccupancySprite;
    delete marker.userData.directoryOccupancyCount;
    const face = marker.userData.directoryIdenticonSprite as THREE.Sprite | undefined;
    if (face) {
      marker.remove(face);
      const faceMat = face.material;
      if (faceMat instanceof THREE.SpriteMaterial) {
        faceMat.map = null;
        faceMat.dispose();
      }
    }
    delete marker.userData.directoryIdenticonSprite;
  }

  /** Room name above each Public Directory teleporter. The owner face is a separate sprite. */
  private syncDirectoryTeleporterLabels(): void {
    const show = normalizeRoomId(this.roomId) === PUBLIC_DIRECTORY_ROOM_ID;
    for (const [k, marker] of this.teleporterMarkerMeshes) {
      const tp = this.placedObjects.get(k)?.teleporter;
      const linked = show && tp && "targetRoomId" in tp ? tp : null;
      const name = linked
        ? linked.targetRoomDisplayName?.trim() || linked.targetRoomId
        : "";
      const owner =
        linked && "targetRoomOwnerAddress" in linked
          ? linked.targetRoomOwnerAddress?.trim() || ""
          : "";
      const reportedCount =
        linked && typeof linked.targetRoomPlayerCount === "number"
          ? Math.max(0, Math.floor(linked.targetRoomPlayerCount))
          : 0;
      const playerCount =
        reportedCount > 0
          ? reportedCount
          : import.meta.env.DEV && linked
            ? directoryPreviewPlayerCount(linked.targetRoomId)
            : 0;
      const existingName = marker.userData.directoryNameText as string | undefined;
      const existingOwner = marker.userData.directoryNameOwner as string | undefined;
      const existingCount = marker.userData.directoryOccupancyCount as
        | number
        | undefined;
      if (!name) {
        this.disposeDirectoryNameSprite(marker);
        continue;
      }
      const faceReady = owner
        ? Boolean(marker.userData.directoryIdenticonSprite)
        : !marker.userData.directoryIdenticonSprite;
      if (
        existingName === name &&
        existingOwner === owner &&
        existingCount === playerCount &&
        marker.userData.directoryNameSprite &&
        faceReady
      ) {
        continue;
      }
      this.disposeDirectoryNameSprite(marker);
      const { sprite } = createNameLabelSprite(name);
      sprite.visible = false;
      marker.add(sprite);
      marker.userData.directoryNameSprite = sprite;
      marker.userData.directoryNameText = name;
      marker.userData.directoryNameOwner = owner;
      marker.userData.directoryOccupancyCount = playerCount;
      if (playerCount > 0) {
        const { sprite: occupancy } = createOccupancyLabelSprite(playerCount);
        occupancy.visible = false;
        marker.add(occupancy);
        marker.userData.directoryOccupancySprite = occupancy;
      }
      this.syncDirectoryIdenticonSprite(marker, owner);
    }
    this.layoutDirectoryTeleporterLabels();
  }

  /** Owner face in the portal. The cached texture is shared, so only the material is released. */
  private syncDirectoryIdenticonSprite(marker: THREE.Object3D, owner: string): void {
    if (!owner) return;
    const sprite = createDirectoryIdenticonSprite();
    marker.add(sprite);
    marker.userData.directoryIdenticonSprite = sprite;
    const ownerAtPaint = owner;
    void loadIdenticonTexture(owner, sprite.material).then(
      (tex) => {
        if (marker.userData.directoryNameOwner !== ownerAtPaint) return;
        const current = marker.userData.directoryIdenticonSprite as THREE.Sprite | undefined;
        if (!current) return;
        const mat = current.material;
        if (!(mat instanceof THREE.SpriteMaterial)) return;
        mat.map = tex;
        mat.needsUpdate = true;
      },
      () => {
        /* leave the sprite blank if the face cannot be drawn */
      }
    );
  }

  /**
   * Hide directory names until the viewer is close, and bob the identicon
   * inside the top of the pillar. Returns true while a face is hovering so
   * the frame keeps painting.
   */
  private updateDirectoryPortalChrome(nowMs: number): boolean {
    if (normalizeRoomId(this.roomId) !== PUBLIC_DIRECTORY_ROOM_ID) return false;
    const playerX = this.selfMesh ? this.selfMesh.position.x : this.cameraLookAt.x;
    const playerZ = this.selfMesh ? this.selfMesh.position.z : this.cameraLookAt.z;
    const timeSec = nowMs * 0.001;
    let hovering = false;
    for (const marker of this.teleporterMarkerMeshes.values()) {
      // From a whole-room distance the names only pile up on each other.
      const close =
        !this.catalogPreviewActive &&
        directoryRoomNameVisible(
          playerX,
          playerZ,
          marker.position.x,
          marker.position.z,
        );
      const name = marker.userData.directoryNameSprite as THREE.Sprite | undefined;
      if (name) name.visible = close;
      const occupancy = marker.userData.directoryOccupancySprite as THREE.Sprite | undefined;
      if (occupancy) occupancy.visible = close;
      const face = marker.userData.directoryIdenticonSprite as THREE.Sprite | undefined;
      if (!face) continue;
      hovering = true;
      face.visible = true;
      const diameter = face.scale.x;
      const dip = directoryIdenticonDip(
        timeSec,
        marker.position.x + marker.position.z,
        diameter,
      );
      face.position.set(
        0,
        directoryIdenticonLocalY(TERRAIN_TILE_DOOR_MARKER_HEIGHT, diameter, dip),
        0,
      );
    }
    return hovering;
  }

  private layoutDirectoryTeleporterLabels(): void {
    if (normalizeRoomId(this.roomId) !== PUBLIC_DIRECTORY_ROOM_ID) return;
    for (const marker of this.teleporterMarkerMeshes.values()) {
      const sprite = marker.userData.directoryNameSprite as THREE.Sprite | undefined;
      if (!sprite) continue;
      const tw = sprite.userData.nameLabelTexW as number | undefined;
      const th = sprite.userData.nameLabelTexH as number | undefined;
      if (!tw || !th) continue;
      let worldH = this.pixelToWorldY(NAME_LABEL_SCREEN_HEIGHT_PX);
      let worldW = worldH * (tw / th);
      const maxW = this.pixelToWorldX(NAME_LABEL_MAX_PX);
      if (worldW > maxW) {
        const s = maxW / worldW;
        worldW *= s;
        worldH *= s;
      }
      sprite.scale.set(worldW, worldH, 1);
      const gap = this.pixelToWorldY(8);
      sprite.position.set(
        0,
        TERRAIN_TILE_DOOR_MARKER_HEIGHT / 2 + gap + worldH / 2,
        0
      );
      const occupancy = marker.userData.directoryOccupancySprite as
        | THREE.Sprite
        | undefined;
      if (occupancy) {
        const ow = occupancy.userData.nameLabelTexW as number | undefined;
        const oh = occupancy.userData.nameLabelTexH as number | undefined;
        if (ow && oh) {
          let occH = this.pixelToWorldY(DIRECTORY_OCCUPANCY_SCREEN_HEIGHT_PX);
          let occW = occH * (ow / oh);
          const occMax = this.pixelToWorldX(120);
          if (occW > occMax) {
            const s = occMax / occW;
            occW *= s;
            occH *= s;
          }
          occupancy.scale.set(occW, occH, 1);
          occupancy.position.set(
            0,
            sprite.position.y + worldH / 2 + this.pixelToWorldY(4) + occH / 2,
            0
          );
        }
      }
      const face = marker.userData.directoryIdenticonSprite as THREE.Sprite | undefined;
      if (face) {
        const diameter = directoryIdenticonWorldSize(
          this.pixelToWorldY(1),
          TERRAIN_TILE_DOOR_MARKER_SIZE,
        );
        face.scale.set(diameter, diameter, 1);
      }
    }
    this.updateDirectoryPortalChrome(performance.now());
  }

  /** Configured one-way teleporter (not pending). */
  private isActiveTeleporterPortal(
    tp: BlockStyleProps["teleporter"] | undefined
  ): boolean {
    return Boolean(tp && "targetRoomId" in tp);
  }

  private isPendingTeleporterPortal(
    tp: BlockStyleProps["teleporter"] | undefined
  ): boolean {
    return Boolean(tp && "pending" in tp && tp.pending);
  }

  private syncTeleporterMarkers(): void {
    const want = new Map<string, { dim: boolean; colorRgb: number }>();
    for (const k of this.placedObjects.teleporterKeys()) {
      const meta = this.placedObjects.get(k);
      if (!meta) continue;
      const tp = meta.teleporter;
      const occupied =
        normalizeRoomId(this.roomId) === PUBLIC_DIRECTORY_ROOM_ID &&
        Boolean(tp && "targetRoomOccupied" in tp && tp.targetRoomOccupied);
      const colorRgb = occupied
        ? DIRECTORY_OCCUPIED_PILLAR_COLOR_RGB
        : resolveTeleporterPillarColorRgb(meta);
      if (this.isActiveTeleporterPortal(tp)) {
        want.set(k, { dim: false, colorRgb });
      } else if (this.isPendingTeleporterPortal(tp)) {
        want.set(k, { dim: true, colorRgb });
      }
    }
    const changedTiles: string[] = [];
    for (const [k, spec] of want) {
      const parts = k.split(",").map(Number);
      const wx = parts[0]!;
      const wz = parts[1]!;
      const existing = this.teleporterMarkerMeshes.get(k);
      const existingDim = existing?.userData["tpDim"] === true;
      const existingColor = existing?.userData["tpColorRgb"] as number | undefined;
      if (
        existing &&
        existingDim === spec.dim &&
        existingColor === spec.colorRgb
      ) {
        continue;
      }
      if (existing) {
        this.disposeDirectoryNameSprite(existing);
        this.scene.remove(existing);
        existing.geometry.dispose();
        (existing.material as THREE.Material).dispose();
        this.teleporterMarkerMeshes.delete(k);
      }
      const m = this.createPortalPillarMesh(wx, wz, {
        dim: spec.dim,
        pillarColorRgb: spec.colorRgb,
      });
      m.userData.tpDim = spec.dim;
      m.userData.tpColorRgb = spec.colorRgb;
      m.userData["tileKey"] = k;
      this.scene.add(m);
      this.teleporterMarkerMeshes.set(k, m);
      changedTiles.push(tileKey(wx, wz));
    }
    for (const [k, marker] of [...this.teleporterMarkerMeshes]) {
      if (!want.has(k)) {
        this.disposeDirectoryNameSprite(marker);
        this.scene.remove(marker);
        marker.geometry.dispose();
        (marker.material as THREE.Material).dispose();
        this.teleporterMarkerMeshes.delete(k);
        const [wx, wz] = k.split(",").map(Number);
        changedTiles.push(tileKey(wx!, wz!));
      }
    }
    this.syncDirectoryTeleporterLabels();
    this.syncWalkableFloorTiles(changedTiles);
  }

  /** Visual floor only where avatars can walk (core + extra); gaps show scene background only. */
  private shouldShowWalkableFloorAtKey(k: string): boolean {
    const [x, z] = k.split(",").map(Number);
    if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
    if (this.removedBaseFloorKeys.has(k)) return false;
    if (isBaseTile(x, z, this.roomId)) return true;
    // Extra floor may sit outside the core room bounds (e.g. hub walkways).
    return this.extraFloorKeys.has(k);
  }

  private removeWalkableFloorMeshAtKey(k: string): void {
    if (this.walkableFloorTiles.delete(k)) this.groundEdges.touch(k);
    const marker = this.doorMarkerMeshes.get(k);
    if (marker) {
      this.scene.remove(marker);
      marker.geometry.dispose();
      (marker.material as THREE.Material).dispose();
      this.doorMarkerMeshes.delete(k);
    }
  }

  private upsertWalkableFloorMeshAtKey(k: string): void {
    if (!this.shouldShowWalkableFloorAtKey(k)) {
      this.removeWalkableFloorMeshAtKey(k);
      return;
    }
    const [x, z] = k.split(",").map(Number);
    const wx = x!;
    const wz = z!;
    const isExtra = !isBaseTile(wx, wz, this.roomId);
    const isDoor = this.doorTileKeys.has(k);
    let isPortalGlow = isDoor;
    if (!isPortalGlow) {
      for (const key of this.placedObjects.teleporterKeysAtTile(wx, wz)) {
        if (this.isActiveTeleporterPortal(this.placedObjects.get(key)?.teleporter)) {
          isPortalGlow = true;
          break;
        }
      }
    }
    const wantExtraColor = isExtra
      ? (this.extraFloorColorByKey.get(k) ?? TERRAIN_TILE_EXTRA_COLOR)
      : undefined;
    const wantCoreColor = !isExtra
      ? (this.baseFloorColorByKey.get(k) ??
        this.implicitBaseFloorColorRgb(wx, wz))
      : undefined;
    const prev = this.walkableFloorTiles.get(k);
    if (
      !prev ||
      prev.isExtra !== isExtra ||
      prev.isDoor !== isDoor ||
      prev.isPortalGlow !== isPortalGlow ||
      prev.extraColorRgb !== wantExtraColor ||
      prev.coreColorRgb !== wantCoreColor
    ) {
      this.walkableFloorTiles.set(k, {
        wx,
        wz,
        chunkKey: prev?.chunkKey ?? tileChunkKey(wx, wz),
        isExtra,
        isDoor,
        isPortalGlow,
        extraColorRgb: wantExtraColor,
        coreColorRgb: wantCoreColor,
      });
      this.groundEdges.touch(k);
    }

    const marker = this.doorMarkerMeshes.get(k);
    if (isDoor) {
      if (!marker) {
        const door = this.doors.find((d) => d.x === Math.floor(wx) && d.z === Math.floor(wz));
        const toShaper = door ? isCosmeticShopRoomId(door.targetRoomId) : false;
        const doorMarker = this.createPortalPillarMesh(
          wx,
          wz,
          toShaper ? { pillarColorRgb: 0xf6ae2d } : undefined
        );
        if (toShaper) {
          // The Hub's door into The Shaper gets a sign so it reads as a shop entrance.
          const sign = atelierSignSprite("✦ The Shaper", 0xf6ae2d, 0.7);
          sign.position.set(0, 1.9, 0);
          doorMarker.add(sign);
        }
        doorMarker.userData["tileKey"] = k;
        this.scene.add(doorMarker);
        this.doorMarkerMeshes.set(k, doorMarker);
      }
    } else if (marker) {
      this.scene.remove(marker);
      marker.geometry.dispose();
      (marker.material as THREE.Material).dispose();
      for (const child of marker.children) {
        if (child instanceof THREE.Sprite) {
          child.material.map?.dispose();
          child.material.dispose();
        }
      }
      this.doorMarkerMeshes.delete(k);
    }
  }

  private implicitBaseFloorColorRgb(x: number, z: number): number | undefined {
    if (normalizeRoomId(this.roomId) !== PIXEL_ROOM_ID) return undefined;
    if (!isBaseTile(x, z, this.roomId)) return undefined;
    return pixelImplicitFloorColorRgb(x, z);
  }

  private tilesInFloorChunk(
    chunkKey: string,
    bounds: RoomBounds
  ): Array<{ x: number; z: number }> {
    const [cx, cz] = chunkKey.split(",").map(Number);
    if (!Number.isFinite(cx) || !Number.isFinite(cz)) return [];
    const c = INTEREST_CHUNK_TILES;
    const minX = cx! * c;
    const maxX = minX + c - 1;
    const minZ = cz! * c;
    const maxZ = minZ + c - 1;
    const out: Array<{ x: number; z: number }> = [];
    for (let x = Math.max(bounds.minX, minX); x <= Math.min(bounds.maxX, maxX); x++) {
      for (let z = Math.max(bounds.minZ, minZ); z <= Math.min(bounds.maxZ, maxZ); z++) {
        out.push({ x, z });
      }
    }
    return out;
  }

  /**
   * Spatial rooms: refresh floor for the given 32×32 chunks. Only chunks that
   * are mesh-resident get floor tiles; the rest stay as data and are meshed
   * when they enter residency (server chunk loads include an off-screen
   * padding ring that would otherwise be built and torn down again).
   */
  private syncWalkableFloorChunkKeys(chunkKeys: Set<string>): void {
    this.refreshMeshResidency();
    const resident = this.meshResidentChunks;
    const keys: string[] = [];
    for (const ck of chunkKeys) {
      if (!resident.has(ck)) continue;
      for (const { x, z } of this.tilesInFloorChunk(ck, this.roomBounds)) {
        keys.push(tileKey(x, z));
      }
      const extras = this.extraFloorKeysByChunk.get(ck);
      if (extras) keys.push(...extras);
    }
    if (keys.length > 0) this.syncWalkableFloorTiles(keys);
    this.markSceneMutation("syncWalkableFloorChunkKeys");
    this.requestRender();
  }

  private syncWalkableFloorTiles(keys: Iterable<string>): void {
    const resident = this.meshResidentChunks;
    const live: string[] = [];
    const gone: string[] = [];
    const seen = new Set<string>();
    for (const k of keys) {
      if (seen.has(k)) continue;
      seen.add(k);
      if (resident.size > 0) {
        const xz = k.split(",");
        const ck = tileChunkKey(Number(xz[0]), Number(xz[1]));
        // Off-screen tiles stay as data; they are meshed when their chunk enters.
        if (!resident.has(ck)) continue;
      }
      const wasPortal = this.walkableFloorTiles.get(k)?.isPortalGlow === true;
      this.upsertWalkableFloorMeshAtKey(k);
      const t = this.walkableFloorTiles.get(k);
      if (t) live.push(k);
      else if (wasPortal) live.push(k); // force the full rebuild path below
      else gone.push(k);
    }
    if (live.length === 0 && gone.length === 0) return;
    if (this.floorVisualUseSingleBatch()) {
      if (!this.patchWalkableFloorSolidBatch(gone, live)) {
        this.rebuildWalkableFloorVisualMeshes();
        this.bringPlacedBlockGroupsToSceneTail();
      }
      this.requestRender();
      return;
    }
    const chunkKeys = interestChunksForTileKeys([...live, ...gone]);
    if (chunkKeys.size > 0) {
      this.rebuildWalkableFloorVisualChunks(chunkKeys);
      this.bringPlacedBlockGroupsToSceneTail();
    }
    this.requestRender();
  }

  private rebuildWalkableFloorVisualChunks(chunkKeys: Set<string>): void {
    this.rebuildWalkableFloorVisualMeshes(chunkKeys);
  }

  /** One InstancedMesh avoids z-fighting seams between 32×32 chunk batches (stream / large rooms). */
  private floorVisualUseSingleBatch(): boolean {
    return (
      this.streamPresentationActive ||
      roomUsesSpatialInterest(this.roomBounds)
    );
  }

  private syncWalkableFloorMeshes(): void {
    this.refreshMeshResidency();
    this.syncResidentWalkableFloors();
  }

  /** Re-add block groups after floor sync so they render after new/updated floor meshes (same renderOrder, equal-depth ties). */
  private bringPlacedBlockGroupsToSceneTail(): void {
    for (const g of this.blockMeshes.values()) {
      this.scene.remove(g);
      this.scene.add(g);
    }
    for (const batch of this.instancedBlockMeshes) {
      this.scene.remove(batch);
      this.scene.add(batch);
    }
  }

  private hasRenderedBlockAtKey(k: string): boolean {
    return this.blockMeshes.has(k) || this.instancedBlockTileKeys.has(k);
  }

  private collectPlacedBlockPickRoots(): THREE.Object3D[] {
    this.blockPickRootsBuf.length = 0;
    for (const g of this.blockMeshes.values()) {
      this.blockPickRootsBuf.push(g);
    }
    for (const m of this.instancedBlockMeshes) {
      this.blockPickRootsBuf.push(m);
    }
    for (const m of this.teleporterMarkerMeshes.values()) {
      this.blockPickRootsBuf.push(m);
    }
    return this.blockPickRootsBuf;
  }

  private disposeInstancedBlockMeshes(clearSig = true): void {
    for (const mesh of this.instancedBlockMeshes) {
      this.scene.remove(mesh);
      mesh.dispose();
    }
    this.instancedBlockMeshes.length = 0;
    this.instancedBlockTileKeys.clear();
    if (clearSig) this.instancedBlockRenderSig = "";
  }

  /**
   * Instancing entries for resident chunks. With `onlyChunks`, only
   * blocks in those chunks are read (via the chunk index), never the whole room.
   */
  private collectInstancedBlockEntries(
    vis: number,
    onlyChunks?: ReadonlySet<string>
  ): {
    tileKey: string;
    wx: number;
    wz: number;
    wyLevel: number;
    meta: BlockStyleProps;
  }[] {
    type InstancedBlockEntry = {
      tileKey: string;
      wx: number;
      wz: number;
      wyLevel: number;
      meta: BlockStyleProps;
    };
    const entries: InstancedBlockEntry[] = [];
    const source: Iterable<[string, BlockStyleProps]> = onlyChunks
      ? this.placedEntriesInChunks(onlyChunks)
      : this.placedObjects;
    for (const [k, metaRaw] of source) {
      const parts = k.split(",").map(Number);
      const wx = parts[0]!;
      const wz = parts[1]!;
      const wyLevel = Number.isFinite(parts[2]) ? Math.floor(parts[2]!) : 0;
      const meta = this.gateRepositionPlacedRenderMeta(wx, wz, wyLevel, metaRaw);
      if (!canInstancePlacedBlock(meta)) continue;
      if (
        this.meshResidentChunks.size > 0 &&
        !this.meshResidentChunks.has(tileChunkKey(wx, wz))
      ) {
        continue;
      }
      if (
        wyLevel === 0 &&
        this.billboardFootprintFloorKeys.has(`${wx},${wz}`)
      ) {
        continue;
      }
      if (this.prefabPlaceSuppressFloorKeys.has(`${wx},${wz}`)) {
        continue;
      }
      entries.push({ tileKey: k, wx, wz, wyLevel, meta });
    }
    return entries;
  }

  private *placedEntriesInChunks(
    chunks: ReadonlySet<string>
  ): IterableIterator<[string, BlockStyleProps]> {
    for (const ck of chunks) {
      for (const k of this.placedObjects.keysInChunk(ck)) {
        const meta = this.placedObjects.get(k);
        if (meta) yield [k, meta];
      }
    }
  }


  private appendInstancedBlockBatches(
    entries: {
      tileKey: string;
      wx: number;
      wz: number;
      wyLevel: number;
      meta: BlockStyleProps;
    }[],
    vis: number
  ): void {
    const byBatch = new Map<
      string,
      {
        tileKey: string;
        wx: number;
        wz: number;
        wyLevel: number;
        meta: BlockStyleProps;
      }[]
    >();
    for (const entry of entries) {
      const batchKey = instancedBlockBatchKey(
        entry.wx,
        entry.wz,
        entry.wyLevel,
        vis,
        entry.meta
      );
      let list = byBatch.get(batchKey);
      if (!list) {
        list = [];
        byBatch.set(batchKey, list);
      }
      list.push(entry);
    }

    const dummy = this.instancedBlockDummy;
    const color = new THREE.Color();
    for (const [batchKey, batchEntries] of byBatch) {
      if (batchEntries.length === 0) continue;
      const sample = batchEntries[0]!;
      const batch = new THREE.InstancedMesh(
        instancedBlockGeometry(sample.meta, vis),
        instancedBlockMaterial(sample.wyLevel),
        batchEntries.length
      );
      batch.castShadow = false;
      batch.receiveShadow = false;
      batch.renderOrder = placedBlockStackRenderOrder(sample.wyLevel);
      const tileKeys: string[] = new Array(batchEntries.length);
      for (let i = 0; i < batchEntries.length; i++) {
        const e = batchEntries[i]!;
        setInstancedBlockMatrix(dummy, e.wx, e.wz, e.wyLevel, e.meta, vis);
        batch.setMatrixAt(i, dummy.matrix);
        batch.setColorAt(i, color.setHex(resolveBlockColorRgb(e.meta)));
        tileKeys[i] = e.tileKey;
        this.instancedBlockTileKeys.add(e.tileKey);
      }
      batch.instanceMatrix.needsUpdate = true;
      batch.userData["instancedBlockTileKeys"] = tileKeys;
      batch.userData["instancedBlockBatchKey"] = batchKey;
      batch.computeBoundingSphere();
      this.scene.add(batch);
      this.instancedBlockMeshes.push(batch);
      this.blockPhaseIn.track(batch);
    }
  }

  /** Rebuild instanced block batches only in the given floor chunks. */
  private rebuildInstancedBlocksForChunks(
    chunks: ReadonlySet<string>,
    vis: number
  ): boolean {
    const kept: THREE.InstancedMesh[] = [];
    for (const mesh of this.instancedBlockMeshes) {
      const batchKey = mesh.userData["instancedBlockBatchKey"] as string | undefined;
      const chunk = batchKey?.split("|")[0];
      if (chunk && chunks.has(chunk)) {
        this.scene.remove(mesh);
        mesh.dispose();
        const tileKeys = mesh.userData["instancedBlockTileKeys"] as
          | string[]
          | undefined;
        if (tileKeys) {
          for (const tk of tileKeys) this.instancedBlockTileKeys.delete(tk);
        }
      } else {
        kept.push(mesh);
      }
    }
    this.instancedBlockMeshes.length = 0;
    this.instancedBlockMeshes.push(...kept);

    const entries = this.collectInstancedBlockEntries(vis, chunks);
    this.appendInstancedBlockBatches(entries, vis);
    return true;
  }

  private syncInstancedBlockMeshes(changedKeys?: ReadonlySet<string>): void {
    const vis = this.blockVisualScale;
    if (changedKeys && changedKeys.size > 0) {
      // Rebuild only the chunks that changed, however many keys arrived (a
      // chunk load can carry thousands). The whole-room signature is only
      // needed by the full path below, so mark it stale instead of
      // recomputing it from every block in the room.
      const chunks = new Set<string>();
      for (const k of changedKeys) {
        const parts = k.split(",").map(Number);
        if (Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
          chunks.add(tileChunkKey(parts[0]!, parts[1]!));
        }
      }
      if (
        chunks.size > 0 &&
        this.rebuildInstancedBlocksForChunks(chunks, vis)
      ) {
        this.instancedBlockRenderSig = "";
        return;
      }
    }

    const sigParts: string[] = [];
    const entries = this.collectInstancedBlockEntries(vis);
    for (const entry of entries) {
      sigParts.push(
        `${entry.tileKey}|${instancedBlockEntrySig(entry.meta, vis)}`
      );
    }
    sigParts.sort();
    const sig = sigParts.join(";");
    if (sig === this.instancedBlockRenderSig) return;
    this.instancedBlockRenderSig = sig;

    this.disposeInstancedBlockMeshes(false);
    this.appendInstancedBlockBatches(entries, vis);
  }

  private disposeWalkableFloorVisualMeshes(): void {
    for (const mesh of this.walkableFloorVisualMeshes) {
      this.scene.remove(mesh);
      mesh.dispose();
    }
    this.walkableFloorVisualMeshes.length = 0;
    this.walkableFloorSolidVisualIndex.clear();
    this.walkableFloorSolidVisualKeys = [];
  }

  /**
   * Patch the unified solid floor batch in place (O(changed), not O(all)):
   * `removed` tiles are swap-removed, `upserted` tiles are rewritten or
   * appended. Returns false when the batch is missing or full, or a portal
   * tile is involved; the caller then rebuilds the whole batch.
   */
  private patchWalkableFloorSolidBatch(
    removed: readonly string[],
    upserted: readonly string[]
  ): boolean {
    if (!this.floorVisualUseSingleBatch()) return false;
    // Patching rewrites instance slots in place; snap a running phase-in to its end
    // first so its restore cannot overwrite the patch.
    this.blockPhaseIn.finishIfAnimating();
    const batch = this.walkableFloorVisualMeshes.find(
      (m) =>
        m.userData["floorVisualKind"] === "solid" &&
        m.userData["walkableFloorChunkKey"] === "__all__"
    );
    if (!batch?.instanceColor) return false;
    const index = this.walkableFloorSolidVisualIndex;
    const keys = this.walkableFloorSolidVisualKeys;
    let appends = 0;
    for (const k of upserted) {
      const t = this.walkableFloorTiles.get(k);
      if (!t) continue;
      if (t.isPortalGlow) return false;
      if (!index.has(k)) appends++;
    }
    for (const k of removed) {
      if (this.walkableFloorTiles.get(k)?.isPortalGlow) return false;
    }
    const capacity = batch.instanceMatrix.count;
    if (batch.count - removed.length + appends > capacity) return false;

    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    let n = batch.count;
    for (const k of removed) {
      const i = index.get(k);
      if (i === undefined) continue;
      const last = n - 1;
      if (i !== last) {
        batch.getMatrixAt(last, m);
        batch.setMatrixAt(i, m);
        batch.getColorAt(last, c);
        batch.setColorAt(i, c);
        const movedKey = keys[last]!;
        keys[i] = movedKey;
        index.set(movedKey, i);
      }
      keys.length = last;
      index.delete(k);
      n = last;
    }
    if (n + appends > capacity) return false;
    const dummy = new THREE.Object3D();
    for (const k of upserted) {
      const t = this.walkableFloorTiles.get(k);
      if (!t) continue;
      let i = index.get(k);
      if (i === undefined) {
        i = n++;
        index.set(k, i);
        keys[i] = k;
      }
      setWalkableFloorVisualInstanceTransform(
        dummy,
        t.wx,
        t.wz,
        this.floorTileQuadSize
      );
      batch.setMatrixAt(i, dummy.matrix);
      c.setHex(walkableFloorTileVisualColor(t));
      batch.setColorAt(i, c);
    }
    batch.count = n;
    batch.instanceMatrix.needsUpdate = true;
    batch.instanceColor.needsUpdate = true;
    return true;
  }

  private rebuildWalkableFloorVisualMeshes(onlyChunks?: Set<string>): void {
    const singleBatch = this.floorVisualUseSingleBatch();
    if (singleBatch) {
      onlyChunks = undefined;
    }
    if (!onlyChunks) {
      this.disposeWalkableFloorVisualMeshes();
    } else {
      this.walkableFloorVisualMeshes = this.walkableFloorVisualMeshes.filter(
        (mesh) => {
          const ck = mesh.userData["walkableFloorChunkKey"] as
            | string
            | undefined;
          if (!ck || !onlyChunks.has(ck)) return true;
          this.scene.remove(mesh);
          mesh.dispose();
          return false;
        }
      );
    }
    const floorByChunk = new Map<
      string,
      { wx: number; wz: number; color: number }[]
    >();
    const portalByChunk = new Map<string, { wx: number; wz: number }[]>();
    const solidBatchKey = singleBatch ? "__all__" : null;
    for (const [, t] of this.walkableFloorTiles) {
      const wx = t.wx;
      const wz = t.wz;
      const chunkKey = solidBatchKey ?? t.chunkKey;
      if (onlyChunks && !onlyChunks.has(chunkKey)) continue;
      if (t.isPortalGlow) {
        let list = portalByChunk.get(chunkKey);
        if (!list) {
          list = [];
          portalByChunk.set(chunkKey, list);
        }
        list.push({ wx, wz });
        continue;
      }
      const color = walkableFloorTileVisualColor(t);
      let list = floorByChunk.get(chunkKey);
      if (!list) {
        list = [];
        floorByChunk.set(chunkKey, list);
      }
      list.push({ wx, wz, color });
    }
    const dummy = new THREE.Object3D();
    const tileColor = new THREE.Color();
    for (const [chunkKey, floorTiles] of floorByChunk) {
      if (floorTiles.length === 0) continue;
      // The unified batch keeps spare slots so chunk loads and paints can be
      // patched in place (see patchWalkableFloorSolidBatch).
      const capacity =
        chunkKey === "__all__"
          ? Math.max(16384, floorTiles.length + (floorTiles.length >> 1))
          : floorTiles.length;
      const batch = new THREE.InstancedMesh(
        this.walkableFloorTileTopGeom,
        this.walkableFloorSolidMaterial,
        capacity
      );
      batch.count = floorTiles.length;
      batch.renderOrder = 0;
      for (let i = 0; i < floorTiles.length; i++) {
        const t = floorTiles[i]!;
        setWalkableFloorVisualInstanceTransform(
          dummy,
          t.wx,
          t.wz,
          this.floorTileQuadSize
        );
        batch.setMatrixAt(i, dummy.matrix);
        tileColor.setHex(t.color);
        batch.setColorAt(i, tileColor);
      }
      batch.instanceMatrix.needsUpdate = true;
      if (batch.instanceColor) batch.instanceColor.needsUpdate = true;
      batch.computeBoundingSphere();
      batch.frustumCulled = false;
      batch.userData["floorVisualKind"] = "solid";
      batch.userData["walkableFloorChunkKey"] = chunkKey;
      this.blockPhaseIn.track(batch);
      if (chunkKey === "__all__") {
        this.walkableFloorSolidVisualIndex.clear();
        this.walkableFloorSolidVisualKeys = [];
        for (let i = 0; i < floorTiles.length; i++) {
          const t = floorTiles[i]!;
          const k = tileKey(t.wx, t.wz);
          this.walkableFloorSolidVisualIndex.set(k, i);
          this.walkableFloorSolidVisualKeys.push(k);
        }
      }
      this.scene.add(batch);
      this.walkableFloorVisualMeshes.push(batch);
    }
    for (const [chunkKey, portalTiles] of portalByChunk) {
      if (portalTiles.length === 0) continue;
      const batch = new THREE.InstancedMesh(
        this.walkableFloorTileTopGeom,
        this.walkableFloorPortalMaterial,
        portalTiles.length
      );
      batch.renderOrder = 0;
      for (let i = 0; i < portalTiles.length; i++) {
        const t = portalTiles[i]!;
        setWalkableFloorVisualInstanceTransform(
          dummy,
          t.wx,
          t.wz,
          this.floorTileQuadSize
        );
        batch.setMatrixAt(i, dummy.matrix);
      }
      batch.instanceMatrix.needsUpdate = true;
      batch.computeBoundingSphere();
      batch.frustumCulled = false;
      batch.userData["floorVisualKind"] = "portal";
      batch.userData["walkableFloorChunkKey"] = chunkKey;
      this.blockPhaseIn.track(batch);
      this.scene.add(batch);
      this.walkableFloorVisualMeshes.push(batch);
    }
  }

  setVoxelTextsForRoom(roomId: string, specs: readonly VoxelTextSpec[]): void {
    const rid = normalizeRoomId(roomId);
    if (rid !== normalizeRoomId(this.roomId)) return;
    this.voxelTexts.setAll(specs.filter((s) => normalizeRoomId(s.roomId) === rid));
    this.requestRender(80);
  }

  setCanvasPointerTool(tool: CanvasPointerTool | null): void {
    if (this.canvasPointerTool === tool) return;
    this.canvasPointerTool?.cancel();
    this.canvasPointerTool = tool;
    if (tool) this.hidePointerHoverVisuals();
  }

  private hidePointerHoverVisuals(): void {
    this.tileHighlight.visible = false;
    this.blockTopHighlight.visible = false;
    this.hideDefaultTileHoverOutline();
    this.clearPlacementPreview();
    this.clearGateNeighborFloorHints();
    this.signboardHoverHandler?.(null);
  }

  /** Exact point under a screen position, on the nearest block face or else the floor plane. */
  pickSurfaceAt(clientX: number, clientY: number): SurfaceHit | null {
    const rc = this.pickRayAt(clientX, clientY);
    if (!rc) return null;
    const m = new THREE.Matrix4();
    const normalMatrix = new THREE.Matrix3();
    for (const hit of rc.intersectObjects(this.collectPlacedBlockPickRoots(), true)) {
      if (!hit.face || !this.isPickHitDrawn(hit) || !this.isPlacedBlockHit(hit)) continue;
      m.copy(hit.object.matrixWorld);
      if (hit.object instanceof THREE.InstancedMesh && hit.instanceId !== undefined) {
        hit.object.getMatrixAt(hit.instanceId, m);
        m.premultiply(hit.object.matrixWorld);
      }
      const n = hit.face.normal.clone().applyMatrix3(normalMatrix.getNormalMatrix(m)).normalize();
      const { x, y, z } = hit.point;
      const flat = Math.hypot(n.x, n.z);
      return n.y > 0.5 || flat < 1e-3
        ? { kind: "top", x, y, z, nx: 0, nz: 0, distance: hit.distance }
        : { kind: "side", x, y, z, nx: n.x / flat, nz: n.z / flat, distance: hit.distance };
    }
    const p = this.pickHorizontalPlaneAt(clientX, clientY, 0);
    return p
      ? { kind: "floor", x: p.x, y: 0, z: p.z, nx: 0, nz: 0, distance: Infinity }
      : null;
  }

  /** Height of the block top (or the floor, 0) straight below a point. */
  surfaceYBelow(x: number, y: number, z: number): number {
    const down = new THREE.Raycaster(new THREE.Vector3(x, y, z), new THREE.Vector3(0, -1, 0));
    for (const hit of down.intersectObjects(this.collectPlacedBlockPickRoots(), true)) {
      if (this.isPickHitDrawn(hit) && this.isPlacedBlockHit(hit)) return Math.max(0, hit.point.y);
    }
    return 0;
  }

  /** Far zoomed out, merged batches hide the block and signpost meshes they draw. */
  private isPickHitDrawn(hit: THREE.Intersection): boolean {
    return (
      hit.object.visible ||
      this.overviewBlocks.replaces(hit.object) ||
      this.overviewSigns.replaces(hit.object)
    );
  }

  /** Pick roots also hold labels, glows and the like; those are not something to stand on. */
  private isPlacedBlockHit(hit: THREE.Intersection): boolean {
    if (!hit.face) return false;
    if (tileKeyFromInstancedPick(hit.object, hit.instanceId) !== null) return true;
    for (let o: THREE.Object3D | null = hit.object; o; o = o.parent) {
      if (typeof o.userData["tileKey"] === "string") return true;
    }
    return false;
  }

  /** Point where the view line through a screen position crosses height `y`. */
  pickHorizontalPlaneAt(
    clientX: number,
    clientY: number,
    y: number
  ): { x: number; z: number } | null {
    const ray = this.pickRayAt(clientX, clientY)?.ray;
    if (!ray || Math.abs(ray.direction.y) < 1e-6) return null;
    // Whole line, not just ahead of the origin: the orthographic camera may sit below `y`.
    const t = (y - ray.origin.y) / ray.direction.y;
    return { x: ray.origin.x + ray.direction.x * t, z: ray.origin.z + ray.direction.z * t };
  }

  /** A build step is waiting for its own click (move, teleporter target, prefab, panel pick). */
  isAwaitingBuildPick(): boolean {
    return (
      this.repositionFrom !== null ||
      this.teleporterDestPickHandler !== null ||
      this.buildFloorPickHandler !== null ||
      this.objectPrefabPlaceActive ||
      this.objectPrefabSaveActive
    );
  }

  /** Tiles a player's voxel text may stand over (mirrors the server's check). */
  voxelTextSpotAllowed(x: number, z: number): boolean {
    if (this.noBuildTile(x, z)) return false;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        if (
          isWalkableTile(
            x + dx,
            z + dz,
            this.extraFloorKeys,
            this.roomId,
            this.removedBaseFloorKeys.size > 0 ? this.removedBaseFloorKeys : undefined
          )
        ) {
          return true;
        }
      }
    }
    return false;
  }

  /** Gate move: draw the source block with frozen opening while `repositionGatePlacedVisualFreeze` is set. */
  private gateRepositionPlacedRenderMeta(
    wx: number,
    wz: number,
    wyLevel: number,
    meta: BlockStyleProps
  ): BlockStyleProps {
    const rh = this.repositionGateHint;
    const rf = this.repositionGatePlacedVisualFreeze;
    if (
      !rh ||
      !rf ||
      !meta.gate ||
      wx !== rh.fromX ||
      wz !== rh.fromZ ||
      wyLevel !== rh.fromYLevel
    ) {
      return meta;
    }
    return {
      ...meta,
      gate: {
        ...meta.gate,
        exitX: rf.exitX,
        exitZ: rf.exitZ,
      },
    };
  }

  private syncBlockMeshesForKeys(keys: ReadonlySet<string>): void {
    let occlIndexTouched = false;
    for (const k of keys) {
      const metaRaw = this.placedObjects.get(k);
      if (!metaRaw) {
        const mesh = this.blockMeshes.get(k);
        if (mesh) {
          this.scene.remove(mesh);
          disposePlacedBlockGroupContents(mesh);
          this.blockMeshes.delete(k);
          occlIndexTouched = true;
        }
        continue;
      }
      if (!this.blockKeyInResidentChunks(k)) {
        const mesh = this.blockMeshes.get(k);
        if (mesh) {
          this.scene.remove(mesh);
          disposePlacedBlockGroupContents(mesh);
          this.blockMeshes.delete(k);
          occlIndexTouched = true;
        }
        continue;
      }
      const parts = k.split(",").map(Number);
      const wx = parts[0]!;
      const wz = parts[1]!;
      const wyLevel = Number.isFinite(parts[2]) ? Math.floor(parts[2]!) : 0;
      const meta = this.gateRepositionPlacedRenderMeta(wx, wz, wyLevel, metaRaw);
      let g = this.blockMeshes.get(k);
      if (
        wyLevel === 0 &&
        this.billboardFootprintFloorKeys.has(`${wx},${wz}`)
      ) {
        if (g) {
          this.scene.remove(g);
          disposePlacedBlockGroupContents(g);
          this.blockMeshes.delete(k);
          occlIndexTouched = true;
        }
        continue;
      }
      if (this.prefabPlaceSuppressFloorKeys.has(`${wx},${wz}`)) {
        if (g) {
          this.scene.remove(g);
          disposePlacedBlockGroupContents(g);
          this.blockMeshes.delete(k);
          occlIndexTouched = true;
        }
        continue;
      }
      if (metaRaw.teleporter) {
        if (g) {
          this.scene.remove(g);
          disposePlacedBlockGroupContents(g);
          this.blockMeshes.delete(k);
          occlIndexTouched = true;
        }
        continue;
      }
      if (canInstancePlacedBlock(meta)) {
        if (g) {
          this.scene.remove(g);
          disposePlacedBlockGroupContents(g);
          this.blockMeshes.delete(k);
          occlIndexTouched = true;
        }
        continue;
      }
      const h = this.obstacleHeight(meta);
      const vis = this.blockVisualScale;
      const prev = g?.userData["blockMeta"] as BlockStyleProps | undefined;
      const prevVis = g?.userData["blockRenderScale"] as number | undefined;
      const unchanged =
        g &&
        prev &&
        prevVis === vis &&
        prev.passable === meta.passable &&
        prev.half === meta.half &&
        prev.quarter === meta.quarter &&
        prev.hex === meta.hex &&
        prev.pyramid === meta.pyramid &&
        (prev.pyramidBaseScale ?? 1) === (meta.pyramidBaseScale ?? 1) &&
        (prev.hexRadiusScale ?? 1) === (meta.hexRadiusScale ?? 1) &&
        prev.sphere === meta.sphere &&
        (prev.sphereRadiusScale ?? 1) === (meta.sphereRadiusScale ?? 1) &&
        prev.ramp === meta.ramp &&
        prev.rampDir === meta.rampDir &&
        JSON.stringify(
          cubeRotationForPlainCube(
            {
              hex: prev.hex,
              pyramid: prev.pyramid,
              sphere: prev.sphere,
              ramp: prev.ramp,
            },
            prev
          )
        ) ===
          JSON.stringify(
            cubeRotationForPlainCube(
              {
                hex: meta.hex,
                pyramid: meta.pyramid,
                sphere: meta.sphere,
                ramp: meta.ramp,
              },
              meta
            )
          ) &&
        prev.colorRgb === meta.colorRgb &&
        prev.claimable === meta.claimable &&
        prev.active === meta.active &&
        JSON.stringify(prev.teleporter) === JSON.stringify(meta.teleporter) &&
        JSON.stringify(prev.gate) === JSON.stringify(meta.gate) &&
        JSON.stringify(prev.gateOpen) === JSON.stringify(meta.gateOpen) &&
        JSON.stringify(prev.unlockPad) === JSON.stringify(meta.unlockPad) &&
        (prev.unlockPad?.instanceId
          ? this.unlockedPadInstanceIds.has(prev.unlockPad.instanceId) ===
            Boolean(g?.userData["unlockPadUnlocked"])
          : true) &&
        (prev.signboardId ?? "") === (meta.signboardId ?? "") &&
        (prev.saleDisplayId ?? "") === (meta.saleDisplayId ?? "") &&
        prev.die?.face === meta.die?.face;
      if (unchanged) {
        continue;
      }
      if (g) {
        this.scene.remove(g);
        disposePlacedBlockGroupContents(g);
        this.blockMeshes.delete(k);
      }
      g = this.makeBlockMesh(meta, {
        tileX: wx,
        tileZ: wz,
        floorLayer: wyLevel,
      });
      g.userData.tileKey = k;
      g.userData.blockMeta = { ...meta };
      g.userData.blockRenderScale = vis;
      g.userData.unlockPadUnlocked = Boolean(
        meta.unlockPad?.instanceId &&
          this.unlockedPadInstanceIds.has(meta.unlockPad.instanceId)
      );
      g.position.set(wx, wyLevel * BLOCK_SIZE + (h * vis) / 2, wz);
      this.scene.add(g);
      this.blockMeshes.set(k, g);
      this.blockPhaseIn.track(g);
      occlIndexTouched = true;
    }
    if (occlIndexTouched) {
      this.invalidateSignpostHintOcclIndex();
    }
    this.syncInstancedBlockMeshes(keys);
    this.syncSaleDisplayFootVisibility();
    if (!this.streamPresentationActive) {
      this.refreshSelectionOutline();
    }
    this.syncTeleporterMarkers();
  }

  /**
   * Sale Display feet are passable plates for Build select/move. Hide them outside Build
   * so the pedestal / mannequin is not wrapped in a translucent cube for players.
   */
  private syncSaleDisplayFootVisibility(): void {
    const show = this.buildMode;
    for (const k of this.placedObjects.saleDisplayKeys()) {
      const g = this.blockMeshes.get(k);
      if (!g) continue;
      const meta = g.userData["blockMeta"] as BlockStyleProps | undefined;
      if (!meta?.saleDisplayId) continue;
      if (this.blockPhaseIn.isHeld(g)) continue;
      if (g.visible !== show) g.visible = show;
    }
  }

  private syncBlockMeshes(): void {
    this.refreshMeshResidency();
    // Obstacles may arrive into chunks that are already resident (welcome / full
    // replace) — always enqueue gaps; do not rely on chunk-set changes alone.
    this.enqueueMissingResidentBlockMeshes();
    this.processMeshBuildBudget();
  }

  private blockKeyInResidentChunks(blockKeyStr: string): boolean {
    const parts = blockKeyStr.split(",").map(Number);
    const x = parts[0];
    const z = parts[1];
    if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
    return this.meshResidentChunks.has(tileChunkKey(x!, z!));
  }

  private chunkSetSignature(chunks: ReadonlySet<string>): string {
    return [...chunks].sort().join(";");
  }

  private rebuildExtraFloorChunkIndex(): void {
    const bounds = { ...this.roomBounds };
    this.extraFloorKeysByChunk.clear();
    for (const k of this.extraFloorKeys) {
      const parts = k.split(",").map(Number);
      if (!Number.isFinite(parts[0]) || !Number.isFinite(parts[1])) continue;
      const x = parts[0]!;
      const z = parts[1]!;
      bounds.minX = Math.min(bounds.minX, x);
      bounds.maxX = Math.max(bounds.maxX, x);
      bounds.minZ = Math.min(bounds.minZ, z);
      bounds.maxZ = Math.max(bounds.maxZ, z);
      const ck = tileChunkKey(x, z);
      let arr = this.extraFloorKeysByChunk.get(ck);
      if (!arr) {
        arr = [];
        this.extraFloorKeysByChunk.set(ck, arr);
      }
      arr.push(k);
    }
    this.walkBounds = bounds;
  }

  /**
   * Recompute which chunks keep live meshes from the client residency rect.
   * Side-effects (dispose / enqueue / floor sync) run only when the chunk set
   * changes — not on every camera pan within the same chunks.
   */
  private refreshMeshResidency(): void {
    const rect = this.getClientResidencyRect();
    const moveThresh = Game.RESIDENCY_CHECK_MOVE_TILES;
    if (
      Number.isFinite(this.lastResidencyCheckX) &&
      Number.isFinite(this.lastResidencyCheckZ)
    ) {
      const mdx = rect.centerX - this.lastResidencyCheckX;
      const mdz = rect.centerZ - this.lastResidencyCheckZ;
      // Zooming in keeps what is loaded until the next move, so zooming back out is free.
      const grew =
        rect.halfW - this.lastResidencyHalfW >= moveThresh ||
        rect.halfH - this.lastResidencyHalfH >= moveThresh;
      if (!grew && mdx * mdx + mdz * mdz < moveThresh * moveThresh) {
        return;
      }
    }
    this.lastResidencyCheckX = rect.centerX;
    this.lastResidencyCheckZ = rect.centerZ;
    this.lastResidencyHalfW = rect.halfW;
    this.lastResidencyHalfH = rect.halfH;

    const next = nextResidentChunks(this.meshResidentChunks, rect);
    const nextSig = this.chunkSetSignature(next);
    if (nextSig === this.lastMeshResidencyChunkSig) {
      return;
    }
    const prev = this.meshResidentChunks;
    const entered = new Set<string>();
    const left = new Set<string>();
    for (const c of next) {
      if (!prev.has(c)) entered.add(c);
    }
    for (const c of prev) {
      if (!next.has(c)) left.add(c);
    }
    this.meshResidentChunks = next;
    this.lastMeshResidencyChunkSig = nextSig;

    if (left.size > 0) {
      this.disposeMeshesOutsideResidentChunks();
    }
    if (entered.size > 0) {
      this.enqueueMissingResidentBlockMeshesForChunks(entered);
    }
    if (entered.size > 0 || left.size > 0) {
      if (!this.floorDataPending) {
        this.syncResidentWalkableFloorsIncremental(entered, left);
      }
      this.signpostOcclForce = true;
    }
  }

  private disposeMeshesOutsideResidentChunks(): void {
    let touched = false;
    for (const [k, g] of [...this.blockMeshes]) {
      if (this.blockKeyInResidentChunks(k)) continue;
      this.scene.remove(g);
      disposePlacedBlockGroupContents(g);
      this.blockMeshes.delete(k);
      touched = true;
    }
    if (touched) this.invalidateSignpostHintOcclIndex();

    const kept: THREE.InstancedMesh[] = [];
    for (const mesh of this.instancedBlockMeshes) {
      const batchKey = mesh.userData["instancedBlockBatchKey"] as string | undefined;
      const chunk = batchKey?.split("|")[0];
      if (chunk && !this.meshResidentChunks.has(chunk)) {
        this.scene.remove(mesh);
        mesh.dispose();
        const tileKeys = mesh.userData["instancedBlockTileKeys"] as
          | string[]
          | undefined;
        if (tileKeys) {
          for (const tk of tileKeys) this.instancedBlockTileKeys.delete(tk);
        }
      } else {
        kept.push(mesh);
      }
    }
    if (kept.length !== this.instancedBlockMeshes.length) {
      this.instancedBlockMeshes.length = 0;
      this.instancedBlockMeshes.push(...kept);
      this.instancedBlockRenderSig = "";
    }

    for (const k of [...this.meshBuildQueueSet]) {
      if (this.blockKeyInResidentChunks(k)) continue;
      this.meshBuildQueueSet.delete(k);
    }
    if (this.meshBuildQueueSet.size !== this.meshBuildQueue.length) {
      const filtered = this.meshBuildQueue.filter((k) =>
        this.meshBuildQueueSet.has(k)
      );
      this.meshBuildQueue.length = 0;
      this.meshBuildQueue.push(...filtered);
    }
  }

  private enqueueMissingResidentBlockMeshesForChunks(
    chunks: ReadonlySet<string>
  ): void {
    for (const ck of chunks) {
      for (const k of this.placedObjects.keysInChunk(ck)) {
        if (this.hasRenderedBlockAtKey(k)) continue;
        if (this.meshBuildQueueSet.has(k)) continue;
        this.meshBuildQueueSet.add(k);
        this.meshBuildQueue.push(k);
      }
    }
  }

  /** Enqueue every resident block that has no mesh yet (index is always current). */
  private enqueueMissingResidentBlockMeshes(): void {
    this.enqueueMissingResidentBlockMeshesForChunks(this.meshResidentChunks);
  }

  /** @returns true if more work remains. */
  private processMeshBuildBudget(): boolean {
    if (this.meshBuildQueue.length === 0) return false;
    if (this.blockPhaseIn.isHolding()) {
      // Blocks are hidden until the whole room is built: spend a bigger slice
      // of the frame so the room is ready by the time the loading veil lifts.
      const deadline = performance.now() + Game.MESH_BUILD_HELD_BUDGET_MS;
      while (
        this.meshBuildQueue.length > 0 &&
        performance.now() < deadline
      ) {
        this.processMeshBuildBatch(Game.MESH_BUILD_KEYS_PER_TICK * 8);
      }
      return this.meshBuildQueue.length > 0;
    }
    this.processMeshBuildBatch(Game.MESH_BUILD_KEYS_PER_TICK);
    return this.meshBuildQueue.length > 0;
  }

  private processMeshBuildBatch(maxKeys: number): void {
    const batch = new Set<string>();
    const n = Math.min(maxKeys, this.meshBuildQueue.length);
    for (let i = 0; i < n; i++) {
      const k = this.meshBuildQueue.shift();
      if (k === undefined) break;
      this.meshBuildQueueSet.delete(k);
      if (!this.placedObjects.has(k)) continue;
      if (!this.blockKeyInResidentChunks(k)) continue;
      if (this.hasRenderedBlockAtKey(k)) continue;
      batch.add(k);
    }
    if (batch.size > 0) {
      this.syncBlockMeshesForKeys(batch);
      this.requestRender(120);
    }
  }

  /**
   * Call on a room welcome, before the floor payload and `setObstacles`: blocks and
   * floor tiles built from now on stay hidden until `releaseRoomBlockPhaseIn` and the
   * block build queue has drained, then grow in together.
   */
  beginRoomBlockPhaseIn(): void {
    const now = performance.now();
    this.blockPhaseIn.begin(now);
    this.syncPhaseInSky(now);
    this.syncSaleDisplayFootVisibility();
  }

  /** The loading veil is gone: grow the room's blocks in once they are all built. */
  releaseRoomBlockPhaseIn(): void {
    this.blockPhaseIn.release(performance.now());
    this.requestRender(250);
  }

  /** Every block of the room has its mesh. */
  isRoomBuilt(): boolean {
    return this.meshBuildQueue.length === 0;
  }

  /** Show the room whole instead of growing it in: the player is already looking at it. */
  skipRoomBlockPhaseIn(): void {
    this.blockPhaseIn.finish();
    this.syncPhaseInSky(performance.now());
    this.syncSaleDisplayFootVisibility();
    this.invalidateSignpostHintOcclIndex();
    this.requestRender(250);
  }

  /** @returns true while the phase-in needs frames. */
  private stepBlockPhaseIn(): boolean {
    const self = this.selfMesh?.position;
    const nowMs = performance.now();
    const origin = self
      ? { x: self.x, z: self.z }
      : { x: this.cameraLookAt.x, z: this.cameraLookAt.z };
    const timing = this.roomWarp.current()
      ? { maxDist: this.roomWarpMaxDist(origin), spreadMs: WARP_SPREAD_MS, leadMs: WARP_IN_LEAD_MS }
      : undefined;
    const wasHolding = this.blockPhaseIn.isHolding();
    const step = this.blockPhaseIn.step({
      nowMs,
      buildQueueEmpty: this.meshBuildQueue.length === 0,
      origin,
      timing,
      reducedMotion: prefersReducedMotion(),
      keepHidden: (obj) =>
        !this.buildMode &&
        Boolean(
          (obj.userData["blockMeta"] as BlockStyleProps | undefined)
            ?.saleDisplayId
        ),
    });
    if (timing) {
      if (wasHolding && step === "animating") this.roomWarp.start(nowMs, timing);
      // "idle" too: a floor edit can end the phase-in early.
      if (step === "animating") this.roomWarp.step(nowMs);
      else if (step !== "holding") this.roomWarp.finish();
      this.applyOrthographicFrustum();
    }
    if (step !== "idle") this.syncPhaseInSky(nowMs);
    if (wasHolding && step !== "holding") this.roomGrowsInHandler();
    if (step === "finished") {
      this.syncSaleDisplayFootVisibility();
      this.invalidateSignpostHintOcclIndex();
      this.requestRender(120);
      return false;
    }
    return step === "animating";
  }

  private syncResidentWalkableFloors(): void {
    if (this.meshResidentChunks.size === 0) {
      this.walkableFloorTiles.clear();
      this.groundEdges.reset();
      this.disposeWalkableFloorVisualMeshes();
      for (const [, marker] of this.doorMarkerMeshes) {
        this.scene.remove(marker);
        marker.geometry.dispose();
        (marker.material as THREE.Material).dispose();
      }
      this.doorMarkerMeshes.clear();
      return;
    }
    if (this.extraFloorKeysByChunk.size === 0 && this.extraFloorKeys.size > 0) {
      this.rebuildExtraFloorChunkIndex();
    }
    this.syncResidentWalkableFloorsIncremental(
      this.meshResidentChunks,
      new Set()
    );
  }

  /**
   * Add floor tiles for `entered` chunks and drop tiles/visuals for `left`.
   * Also drops any live floor tile whose chunk is no longer resident (covers
   * room changes where `left` is empty because residency was reset).
   */
  private syncResidentWalkableFloorsIncremental(
    entered: ReadonlySet<string>,
    left: ReadonlySet<string>
  ): void {
    const b = this.roomBounds;
    const resident = this.meshResidentChunks;

    const removedTileKeys: string[] = [];
    let removedPortal = false;
    for (const [k, t] of this.walkableFloorTiles) {
      const ck = t.chunkKey;
      if (!left.has(ck) && resident.has(ck)) continue;
      removedTileKeys.push(k);
      if (t.isPortalGlow) removedPortal = true;
    }
    // Patch the unified batch before the records go (it reads them).
    const singleBatch = this.floorVisualUseSingleBatch();
    const patchedRemovals =
      singleBatch &&
      !removedPortal &&
      this.patchWalkableFloorSolidBatch(removedTileKeys, []);
    for (const k of removedTileKeys) {
      this.walkableFloorTiles.delete(k);
      this.groundEdges.touch(k);
    }
    for (const [k, marker] of [...this.doorMarkerMeshes]) {
      const parts = k.split(",").map(Number);
      if (!Number.isFinite(parts[0]) || !Number.isFinite(parts[1])) continue;
      const ck = tileChunkKey(parts[0]!, parts[1]!);
      if (!left.has(ck) && resident.has(ck)) continue;
      this.scene.remove(marker);
      marker.geometry.dispose();
      (marker.material as THREE.Material).dispose();
      this.doorMarkerMeshes.delete(k);
    }

    const enteredTileKeys: string[] = [];
    for (const ck of entered) {
      for (const { x, z } of this.tilesInFloorChunk(ck, b)) {
        const k = tileKey(x, z);
        if (this.removedBaseFloorKeys.has(k)) continue;
        this.upsertWalkableFloorMeshAtKey(k);
        enteredTileKeys.push(k);
      }
      const extras = this.extraFloorKeysByChunk.get(ck);
      if (extras) {
        for (const k of extras) {
          this.upsertWalkableFloorMeshAtKey(k);
          enteredTileKeys.push(k);
        }
      }
    }

    if (singleBatch) {
      if (
        !patchedRemovals ||
        !this.patchWalkableFloorSolidBatch([], enteredTileKeys)
      ) {
        this.rebuildWalkableFloorVisualMeshes();
      }
    } else {
      // Drop visuals for chunks that left, and for any chunk that is no longer
      // resident (a room change resets residency with `left` empty).
      this.walkableFloorVisualMeshes = this.walkableFloorVisualMeshes.filter(
        (mesh) => {
          const ck = mesh.userData["walkableFloorChunkKey"] as
            | string
            | undefined;
          if (!ck || (!left.has(ck) && resident.has(ck))) return true;
          this.scene.remove(mesh);
          mesh.dispose();
          return false;
        }
      );
      if (entered.size > 0) {
        this.rebuildWalkableFloorVisualMeshes(new Set(entered));
      }
    }
    this.bringPlacedBlockGroupsToSceneTail();
  }

  private obstacleHeight(meta: BlockStyleProps): number {
    if (
      meta.unlockPad?.instanceId &&
      this.unlockedPadInstanceIds.has(meta.unlockPad.instanceId)
    ) {
      return BLOCK_SIZE * 0.12;
    }
    if (meta.quarter) return BLOCK_SIZE * 0.25;
    if (meta.half) return BLOCK_SIZE * 0.5;
    return BLOCK_SIZE;
  }

  /**
   * One thin panel for {@link BlockStyleProps.gate}: hinge on the front (non-exit) edge,
   * ~90° about Y when `gateOpen` is active. Swing handedness follows exit side only.
   */
  private makeGateBlockGroup(
    meta: BlockStyleProps,
    ghost: boolean,
    tileX: number,
    tileZ: number
  ): THREE.Group {
    const gate = meta.gate;
    const h = this.obstacleHeight(meta);
    const vis = this.blockVisualScale;
    const hVis = h * vis;
    const B = BLOCK_SIZE * vis;
    const base = resolveBlockColorRgb(meta);
    const mat = new THREE.MeshStandardMaterial({
      color: base,
      roughness: 0.55,
      metalness: 0.18,
      transparent: ghost,
      opacity: ghost ? 0.42 : 1,
      depthWrite: !ghost,
    });
    const root = new THREE.Group();
    if (!gate) {
      return root;
    }
    const dirs: readonly [number, number][] = [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ];
    const edx = gate.exitX - tileX;
    const edz = gate.exitZ - tileZ;
    let exitIdx = 0;
    for (let i = 0; i < 4; i++) {
      const d = dirs[i]!;
      if (d[0] === edx && d[1] === edz) {
        exitIdx = i;
        break;
      }
    }
    const open =
      Boolean(meta.gateOpen) && Date.now() < (meta.gateOpen?.untilMs ?? 0);
    /** Consistent hinge direction from exit side only (not persisted `rampDir`). */
    const swingSign = exitIdx === 0 || exitIdx === 3 ? 1 : -1;
    const openYaw = open ? swingSign * (Math.PI / 2) : 0;

    const align = new THREE.Group();
    align.rotation.y = (-exitIdx * Math.PI) / 2;

    const pivot = new THREE.Group();
    pivot.position.set(-B * 0.46, 0, 0);
    pivot.rotation.y = openYaw;

    const thick = B * 0.08;
    const span = B * 0.94;
    const doorGeom = new THREE.BoxGeometry(thick, hVis, span);
    const door = new THREE.Mesh(doorGeom, mat);
    door.position.set(B * 0.47, 0, 0);
    door.castShadow = false;
    door.receiveShadow = false;

    pivot.add(door);
    align.add(pivot);
    root.add(align);
    return root;
  }

  /**
   * Signposts render as a rough wooden sign (variant picked from the signboard id,
   * see signpostModel.ts) instead of the passable half block the server stores.
   * Group origin = block center, so the model's feet sit at -hVis/2 like every
   * other placed object. Previews and thumbnails use the "pair" variant.
   */
  private makeSignpostModelGroup(
    meta: BlockStyleProps,
    ghost: boolean,
    interactive = false
  ): THREE.Group {
    const vis = this.blockVisualScale;
    const hVis = this.obstacleHeight(meta) * vis;
    const u = BLOCK_SIZE * vis;
    const g = new THREE.Group();
    const id = meta.signboardId ?? "";
    const variant =
      interactive && id ? signpostVariantForId(id) : ("pair" as const);
    const { mesh: sign, material: signMat } = buildSignpostModel(u, variant, { ghost });
    const foot = -hVis / 2;
    sign.position.y = foot;
    /* Face the default isometric camera (+X/+Z). */
    sign.rotation.y = Math.PI / 4;
    g.add(sign);
    if (interactive) {
      /* Readable-sign cue: planks breathe a warm glow (stronger on hover). */
      signMat.emissive.setHex(SIGNPOST_GLOW_COLOR);
      signMat.emissiveIntensity = 0.12;
      g.userData.signpostGlowMat = signMat;
      g.userData.signpostMesh = sign;
      /* Soft pulsing ring at the post's foot: "you can hover / tap this". */
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xffb347,
        transparent: true,
        opacity: 0.35,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(u * 0.2, u * 0.27, 40),
        ringMat
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = foot + u * 0.012;
      ring.renderOrder = 3;
      ring.userData[SKIP_BLOCK_PICK_AND_BOUNDS] = true;
      ring.raycast = () => {};
      g.add(ring);
      g.userData.signpostGlowRing = ring;
    }
    return g;
  }

  private makeBlockMesh(
    meta: BlockStyleProps,
    opts?: {
      ghost?: boolean;
      tileX?: number;
      tileZ?: number;
      floorLayer?: number;
      /** Isolated dock / inspector GL canvas - no mineable sparkle shell. */
      inspectorPreview?: boolean;
    }
  ): THREE.Group {
    const ghost = Boolean(opts?.ghost);
    if (meta.signboardId && !meta.claimable && !meta.gate) {
      const interactive =
        !ghost &&
        !opts?.inspectorPreview &&
        meta.signboardId !== "__preview__" &&
        meta.signboardId !== "__hud_thumb__";
      const sg = this.makeSignpostModelGroup(meta, ghost, interactive);
      const floorLayerSp = Math.max(0, Math.min(2, Math.floor(opts?.floorLayer ?? 0)));
      sg.renderOrder = placedBlockStackRenderOrder(floorLayerSp);
      if (interactive) this.signpostHintGroupsDirty = true;
      return sg;
    }
    if (meta.die) {
      const dg = new THREE.Group();
      const mesh = makeDieMesh(ghost);
      mesh.scale.setScalar(DIE_EDGE * BLOCK_SIZE * this.blockVisualScale);
      mesh.position.y = this.dieRestY(0.5);
      mesh.quaternion.copy(dieAtRest(meta.die.face, opts?.tileX ?? 0, opts?.tileZ ?? 0));
      dg.add(mesh);
      dg.userData.dieMesh = mesh;
      dg.renderOrder = placedBlockStackRenderOrder(0);
      return dg;
    }
    if (meta.gate) {
      const tx = opts?.tileX;
      const tz = opts?.tileZ;
      if (Number.isFinite(tx) && Number.isFinite(tz)) {
        return this.makeGateBlockGroup(meta, ghost, tx!, tz!);
      }
      return this.makeGateBlockGroup(meta, ghost, 0, 0);
    }
    const unlockedPad =
      Boolean(meta.unlockPad?.instanceId) &&
      this.unlockedPadInstanceIds.has(meta.unlockPad!.instanceId);
    const h = this.obstacleHeight(meta);
    const vis = this.blockVisualScale;
    const hVis = h * vis;
    const floorLayer = Math.max(
      0,
      Math.min(2, Math.floor(opts?.floorLayer ?? 0))
    );
    const g = new THREE.Group();
    
    // Special handling for claimable blocks: override color based on active state
    let base: number;
    if (meta.claimable) {
      if (meta.active) {
        // Active claimable block: gold color
        base = 0xffc107; // Nimiq gold
      } else {
        // Inactive claimable block: dark color
        base = 0x1a1a1a; // Very dark gray
      }
    } else if (unlockedPad) {
      // Distinct passable plate for unlockers (others still see the solid pad).
      base = 0xc4a574;
    } else {
      base = resolveBlockColorRgb(meta);
    }
    
    const mat = new THREE.MeshStandardMaterial({
      color: base,
      roughness: unlockedPad ? 0.72 : PLACED_COLOR_SURFACE_ROUGHNESS,
      metalness: unlockedPad ? 0.08 : PLACED_COLOR_SURFACE_METALNESS,
      // Unlocked pad must stay opaque: transparent plates sort after avatars and draw over feet.
      transparent: ghost || (meta.passable && !unlockedPad),
      opacity: ghost ? 0.42 : meta.passable && !unlockedPad ? 0.45 : 1,
      depthWrite: ghost ? false : unlockedPad ? true : !meta.passable,
      emissive: meta.claimable && meta.active ? 0xffc107 : unlockedPad ? 0x3d2e1a : 0x000000,
      emissiveIntensity: meta.claimable && meta.active ? 0.28 : unlockedPad ? 0.12 : 0,
    });
    if (!ghost && floorLayer > 0 && !meta.passable && !unlockedPad) {
      applyUpperStackLayerDepthBias(mat, floorLayer);
    }
    if (meta.ramp && !unlockedPad) {
      const geom = makeRampGeometry(h, meta.rampDir, vis);
      const mesh = new THREE.Mesh(geom, mat);
      mesh.position.y = -hVis / 2;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      g.add(mesh);
    } else if (meta.sphere && !unlockedPad) {
      const radiusScale = clampSphereRadiusScale(meta.sphereRadiusScale ?? 1);
      const r = BLOCK_SIZE * 0.5 * 0.94 * vis * radiusScale;
      const geom = new THREE.SphereGeometry(r, 20, 16);
      const mesh = new THREE.Mesh(geom, mat);
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      g.add(mesh);
    } else if (meta.pyramid && !unlockedPad) {
      const scale = meta.pyramidBaseScale ?? 1;
      const rBase = BLOCK_SIZE * 0.5 * 0.94 * vis * scale;
      const geom = new THREE.ConeGeometry(rBase, hVis, 4, 1);
      const mesh = new THREE.Mesh(geom, mat);
      mesh.rotation.y = Math.PI / 4;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      g.add(mesh);
    } else if (meta.hex && !unlockedPad) {
      const radiusScale = clampHexRadiusScale(meta.hexRadiusScale ?? 1);
      const r = BLOCK_SIZE * 0.5 * 0.94 * vis * radiusScale;
      const geom = new THREE.CylinderGeometry(r, r, hVis, 6);
      const mesh = new THREE.Mesh(geom, mat);
      mesh.rotation.y = Math.PI / 6;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      g.add(mesh);
    } else {
      const footprint = unlockedPad ? BLOCK_SIZE * vis * 0.96 : BLOCK_SIZE * vis;
      const geom = new THREE.BoxGeometry(footprint, hVis, footprint);
      const mesh = new THREE.Mesh(geom, mat);
      if (!unlockedPad) {
        applyPlainCubeMeshRotation(
          mesh.rotation,
          cubeRotationForPlainCube(
            {
              hex: meta.hex,
              pyramid: meta.pyramid,
              sphere: meta.sphere,
              ramp: meta.ramp,
            },
            meta
          )
        );
      }
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      g.add(mesh);
      if (unlockedPad && !ghost) {
        const rimMat = new THREE.MeshStandardMaterial({
          color: 0x8a6a3e,
          roughness: 0.55,
          metalness: 0.2,
          transparent: false,
          depthWrite: true,
        });
        const rim = new THREE.Mesh(
          new THREE.BoxGeometry(BLOCK_SIZE * vis * 1.02, hVis * 0.35, BLOCK_SIZE * vis * 1.02),
          rimMat
        );
        rim.position.y = -hVis * 0.2;
        rim.castShadow = false;
        rim.receiveShadow = false;
        g.add(rim);
      }
    }
    if (meta.claimable && meta.active && !ghost && !opts?.inspectorPreview) {
      const sparkles = makeMineableSparklePoints(hVis, vis);
      g.userData.mineableSparklePoints = sparkles;
      g.add(sparkles);
    } else {
      g.userData.mineableSparklePoints = undefined;
    }
    if (meta.claimable && !meta.active && !ghost && !opts?.inspectorPreview) {
      const body = new THREE.Group();
      body.add(...g.children);
      g.add(body);
      g.userData.regrow = {
        body,
        mat,
        hVis,
        // A block standing on this one would be left hanging in the air.
        shrinks: !this.getPlacedAt(opts?.tileX ?? NaN, opts?.tileZ ?? NaN, floorLayer + 1),
        fromMs: meta.lastClaimedAt ?? 0,
        durationMs: meta.cooldownMs ?? MINED_BLOCK_COOLDOWN_MS,
      } satisfies RegrowingBlock;
      poseRegrowingBlock(g.userData.regrow as RegrowingBlock, Date.now());
      this.regrowingBlocks.add(g);
    }
    g.renderOrder = placedBlockStackRenderOrder(floorLayer);
    if (
      !ghost &&
      meta.signboardId &&
      floorLayer === 0 &&
      !meta.claimable
    ) {
      this.attachSignpostHintToBlockGroup(g, meta);
    }
    return g;
  }

  /** `dots`: picture dots for each CSS pixel, where the screen should not decide (a Clip). */
  resize(dots?: number): void {
    const w = this.canvasHost.clientWidth;
    const h = this.canvasHost.clientHeight;
    this.hostSize = { w, h };
    const renderScale = readWebglRenderScale();
    const dpr = dots ?? Math.min(window.devicePixelRatio, 2) * renderScale;
    if (this.streamPresentationActive) {
      this.applyStreamRenderSize(w, h);
      this.fogOfWar.setSize(w, h, 1);
    } else {
      this.resetStreamRenderSize(w, h, dpr);
      this.fogOfWar.setSize(w, h, dpr);
    }
    this.applyOrthographicFrustum();
    this.refreshAllNameLabelScales();
    this.refreshSignpostHintSpriteScales();
    this.refreshChatBubbleVerticalPositions();
    this.refreshAllTypingIndicatorLayouts();
    this.requestRender();
  }

  private playerMovedRecently(address: string, x: number, z: number): boolean {
    const now = performance.now();
    const prev = this.cosmeticLastPos.get(address);
    this.cosmeticLastPos.set(address, { x, z, t: now });
    if (!prev) return false;
    const dist = Math.hypot(x - prev.x, z - prev.z);
    return dist > 0.05 && now - prev.t < 500;
  }

  /** Server-authoritative path intent for a remote avatar (`moveOrder` dual-send tracer). */
  applyMoveOrder(msg: MoveOrderWire): void {
    const recvLocalMs = Date.now();
    this.notePlaybackServerNow(msg.serverNowMs, recvLocalMs);
    const nowMs = this.playbackClockNow(recvLocalMs);
    const bounds = this.pathMoveBoundsForPlayback();
    if (msg.address === this.selfAddress) {
      // Pitch free-move still receives movement stateDelta; grid walks rely on moveOrder.
      if (this.isWorldcupFreeMoveRoom()) return;
      const startY =
        this.selfTargetPos?.y ?? this.selfMesh?.position.y ?? 0;
      const { pose } = remotePoseFromMoveOrder({
        order: msg,
        startY,
        nowMs,
        bounds,
        placed: this.placedObjects,
      });
      if (
        !shouldAdoptReplacementMoveOrder({
          last: this.lastSelfPlayback,
          candidatePose: { x: pose.x, z: pose.z },
          order: msg,
        })
      ) {
        return;
      }
      if (!playbackSameWalk(this.lastSelfPlayback, msg)) {
        this.lastSelfPlayback = null;
      }
      this.selfMoveOrder = {
        ...msg,
        startY,
        recvLocalMs,
        path: msg.path.map((w) => ({ ...w })),
      };
      this.refreshSelfMoveOrderTarget();
      const end = msg.path[msg.path.length - 1];
      if (this.mapWalk && end && msg.walkId !== this.mapWalk.prevWalkId) {
        this.clearMapWalk();
        this.pathGoal = { ft: { x: end.x, y: end.z }, layer: end.layer };
        this.refreshPathLine();
      }
      this.requestRender(400);
      return;
    }
    const t = this.targetPos.get(msg.address);
    const g = this.others.get(msg.address);
    const startY = t?.y ?? g?.position.y ?? 0;
    const { pose } = remotePoseFromMoveOrder({
      order: msg,
      startY,
      nowMs,
      bounds,
      placed: this.placedObjects,
    });
    if (
      !shouldAdoptReplacementMoveOrder({
        last: this.lastRemotePlayback.get(msg.address),
        candidatePose: { x: pose.x, z: pose.z },
        order: msg,
      })
    ) {
      return;
    }
    const remoteLast = this.lastRemotePlayback.get(msg.address);
    if (!playbackSameWalk(remoteLast, msg)) {
      this.lastRemotePlayback.delete(msg.address);
    }
    this.remoteMoveOrders.set(msg.address, {
      ...msg,
      startY,
      recvLocalMs,
      path: msg.path.map((w) => ({ ...w })),
    });
    this.refreshRemoteMoveOrderTarget(msg.address);
    this.requestRender(400);
  }

  /** Drop remote path playback and snap to authoritative pose (`moveAbort`). */
  applyMoveAbort(msg: RemoteMoveAbortWire): void {
    if (msg.address === this.selfAddress) {
      if (!this.isWorldcupFreeMoveRoom()) {
        this.selfMoveOrder = null;
        this.lastSelfPlayback = null;
        const py = Number.isFinite(msg.y) ? msg.y : 0;
        if (this.selfTargetPos) {
          this.selfTargetPos.set(msg.x, py, msg.z);
        }
        this.placeSelfMesh(msg.x, py, msg.z);
        this.selfServerVx = msg.vx;
        this.selfServerVz = msg.vz;
        this.selfLastServerRecvMs = performance.now();
      }
      this.requestRender(400);
      return;
    }
    applyRemoteMoveAbort({
      msg,
      selfAddress: this.selfAddress,
      remoteMoveOrders: this.remoteMoveOrders,
      targetPos: this.targetPos.get(msg.address),
      avatarGroup: this.others.get(msg.address),
    });
    this.lastRemotePlayback.delete(msg.address);
    this.requestRender(400);
  }

  /** ~1 Hz analytic pose; never-rewind after drain; mid-walk stop still snaps. */
  applyPoseHeartbeat(players: PoseHeartbeatPlayerWire[]): void {
    const recvLocalMs = Date.now();
    for (const p of players) {
      this.notePlaybackServerNow(p.serverNowMs, recvLocalMs);
      const py = Number.isFinite(p.y) ? p.y : 0;
      if (p.address === this.selfAddress) {
        if (this.isWorldcupFreeMoveRoom()) continue;
        const last = this.lastSelfPlayback;
        const behind = last
          ? poseIsBehindAlongPath(
              last.pose,
              { x: p.x, z: p.z },
              last.path,
              PATH_ARRIVE_EPS,
              { x: last.startX, z: last.startZ }
            )
          : false;
        const walkIdChanged = walkIdIncreased(last?.walkId, p.walkId);
        const stopWalking = p.walking === false;
        if (
          !shouldAdoptSnapshotPose({
            playbackActive: this.selfPathPlaybackActive(),
            behind,
            intentionalSnap: walkIdChanged,
            walkIdChanged,
            walkingFlag: p.walking,
          })
        ) {
          continue;
        }
        if (stopWalking || walkIdChanged) {
          this.selfMoveOrder = null;
          if (walkIdChanged) {
            this.lastSelfPlayback = null;
          }
        }
        if (this.selfTargetPos) this.selfTargetPos.set(p.x, py, p.z);
        else this.selfTargetPos = new THREE.Vector3(p.x, py, p.z);
        this.placeSelfMesh(p.x, py, p.z);
        this.selfServerVx = p.vx;
        this.selfServerVz = p.vz;
        this.selfLastServerRecvMs = performance.now();
        // Keep path identity after walking=false so a late duplicate moveOrder
        // for the same walk cannot restart from the origin (camera hitch).
        if (!walkIdChanged) {
          this.lastSelfPlayback = {
            pose: { x: p.x, z: p.z },
            path: last?.path ?? [],
            startX: last?.startX ?? p.x,
            startZ: last?.startZ ?? p.z,
            walkId: p.walkId,
          };
        }
        continue;
      }
      const last = this.lastRemotePlayback.get(p.address);
      const t = this.targetPos.get(p.address);
      const behind = last
        ? poseIsBehindAlongPath(
              last.pose,
              { x: p.x, z: p.z },
              last.path,
              PATH_ARRIVE_EPS,
              { x: last.startX, z: last.startZ }
            )
        : false;
      const walkIdChanged = walkIdIncreased(last?.walkId, p.walkId);
      const stopWalking = p.walking === false;
      if (
        !shouldAdoptSnapshotPose({
          playbackActive: this.remoteMoveOrders.has(p.address),
          behind,
          intentionalSnap: walkIdChanged,
          walkIdChanged,
          walkingFlag: p.walking,
        })
      ) {
        continue;
      }
      if (stopWalking || walkIdChanged) {
        this.remoteMoveOrders.delete(p.address);
        if (walkIdChanged) {
          this.lastRemotePlayback.delete(p.address);
        }
      }
      t?.set(p.x, py, p.z);
      this.others.get(p.address)?.position.set(p.x, py, p.z);
      if (!walkIdChanged) {
        this.lastRemotePlayback.set(p.address, {
          pose: { x: p.x, z: p.z },
          path: last?.path ?? [],
          startX: last?.startX ?? p.x,
          startZ: last?.startZ ?? p.z,
          walkId: p.walkId,
        });
      }
    }
    this.requestRender(400);
  }

  setMovementWatchEnabled(on: boolean): void {
    this.movementWatchView?.setEnabled(on);
    this.requestRender(200);
  }

  applyMovementWatchSnapshot(walks: MovementWatchWalkEvent[]): void {
    this.movementWatchView?.applySnapshot(walks);
    this.requestRender(400);
  }

  applyMovementWatchClick(ev: MovementWatchClickEvent): void {
    this.movementWatchView?.applyClick(ev);
    this.requestRender(400);
  }

  applyMovementWatchClear(address: string): void {
    this.movementWatchView?.clearAddress(address);
    this.requestRender(200);
  }

  /** Walk clamp bounds for remote moveOrder playback (matches server path stepping). */
  private pathMoveBoundsForPlayback(): {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
  } {
    if (this.isWorldcupFreeMoveRoom()) {
      const m = WORLDCUP_FIELD_OUTFIELD_MARGIN;
      const b = this.roomBounds;
      return {
        minX: b.minX - m,
        maxX: b.maxX + m,
        minZ: b.minZ - m,
        maxZ: b.maxZ + m,
      };
    }
    return this.walkBounds;
  }

  private notePlaybackServerNow(serverNowMs: number | undefined, recvLocalMs = Date.now()): void {
    if (serverNowMs == null || !Number.isFinite(serverNowMs)) return;
    this.playbackClock.note(serverNowMs, recvLocalMs);
  }

  private playbackClockNow(localNowMs = Date.now()): number {
    return this.playbackClock.now(localNowMs);
  }

  /** Grid Path Playback owns self pose until the walk reaches its final waypoint. */
  private selfPathPlaybackActive(): boolean {
    if (this.selfMoveOrder) return true;
    const hold = this.lastSelfPlayback;
    if (!hold || !this.pathGoal) return false;
    return moveOrderPlaybackActive({
      pathRemaining: 0,
      pose: hold.pose,
      path: hold.path,
    }) ||
      (this.pathGoal
        ? Math.hypot(
            hold.pose.x - this.pathGoal.ft.x,
            hold.pose.z - this.pathGoal.ft.y
          ) > PATH_ARRIVE_EPS
        : false);
  }

  private refreshRemoteMoveOrderTarget(
    address: string,
    localNowMs = Date.now()
  ): void {
    const order = this.remoteMoveOrders.get(address);
    if (!order) return;
    const nowMs = this.playbackClockNow(localNowMs);
    const bounds = this.pathMoveBoundsForPlayback();
    const { pose, pathRemaining } = remotePoseFromMoveOrder({
      order,
      startY: order.startY,
      nowMs,
      bounds,
      placed: this.placedObjects,
    });
    const candidate = { x: pose.x, z: pose.z };
    const last = this.lastRemotePlayback.get(address);
    if (
      !shouldAdvancePlaybackSample({
        last,
        candidatePose: candidate,
        order,
      })
    ) {
      return;
    }
    if (
      moveOrderPlaybackFinished({
        pathRemaining,
        pose: candidate,
        path: order.path,
      })
    ) {
      this.remoteMoveOrders.delete(address);
    }
    const t = this.targetPos.get(address);
    if (t) {
      t.set(pose.x, pose.y, pose.z);
    }
    this.lastRemotePlayback.set(address, {
      pose: candidate,
      path: order.path,
      startX: order.startX,
      startZ: order.startZ,
      walkId: order.walkId,
    });
  }

  private refreshSelfMoveOrderTarget(localNowMs = Date.now()): void {
    const order = this.selfMoveOrder;
    if (!order) return;
    const nowMs = this.playbackClockNow(localNowMs);
    const bounds = this.pathMoveBoundsForPlayback();
    const { pose, pathRemaining } = remotePoseFromMoveOrder({
      order,
      startY: order.startY,
      nowMs,
      bounds,
      placed: this.placedObjects,
    });
    const candidate = { x: pose.x, z: pose.z };
    if (
      !shouldAdvancePlaybackSample({
        last: this.lastSelfPlayback,
        candidatePose: candidate,
        order,
      })
    ) {
      return;
    }
    if (
      moveOrderPlaybackFinished({
        pathRemaining,
        pose: candidate,
        path: order.path,
        clickGoal: this.pathGoal
          ? { x: this.pathGoal.ft.x, z: this.pathGoal.ft.y }
          : null,
      })
    ) {
      this.selfMoveOrder = null;
    }
    if (!this.selfTargetPos) {
      this.selfTargetPos = new THREE.Vector3(pose.x, pose.y, pose.z);
    } else {
      this.selfTargetPos.set(pose.x, pose.y, pose.z);
    }
    this.selfServerVx = pose.vx;
    this.selfServerVz = pose.vz;
    this.selfLastServerRecvMs = performance.now();
    this.lastSelfPlayback = {
      pose: candidate,
      path: order.path,
      startX: order.startX,
      startZ: order.startZ,
      walkId: order.walkId,
    };
  }

  syncState(players: PlayerState[]): void {
    let visualChanged = false;
    /** The first state after a welcome. */
    const justIn = this.pendingRoomWelcomeSnap;
    const seen = new Set<string>();
    for (const p of players) {
      seen.add(p.address);
      const py = Number.isFinite(p.y) ? p.y : 0;
      if (p.address === this.selfAddress) {
        this.selfPlayerSnapshot = p;
        if (this.selfMesh) {
          const establishingSelfTarget = !this.selfTargetPos;
          let jumped = false;
          const posePresent = Number.isFinite(p.x) && Number.isFinite(p.z);
          const { x: ox, y: oy, z: oz } = this.selfPlace();
          const rawJump =
            posePresent &&
            (Math.hypot(p.x - ox, p.z - oz) > 6 || Math.abs(py - oy) > 1.5);
          const last = this.lastSelfPlayback;
          const behind =
            posePresent && last
              ? poseIsBehindAlongPath(
              last.pose,
              { x: p.x, z: p.z },
              last.path,
              PATH_ARRIVE_EPS,
              { x: last.startX, z: last.startZ }
            )
              : false;
          const hardSnap =
            posePresent &&
            shouldHardSnapSelfMeshOnSync({
              establishingSelfTarget,
              jumped: rawJump,
              pendingRoomWelcomeSnap: this.pendingRoomWelcomeSnap,
              hasSelfMoveOrder: Boolean(this.selfMoveOrder),
              behindAlongPath: behind,
            });
          if (hardSnap) {
            this.selfTargetPos = new THREE.Vector3(p.x, py, p.z);
            this.placeSelfMesh(p.x, py, p.z);
            this.lastSelfPlayback = null;
            this.pendingRoomWelcomeSnap = false;
            jumped = true;
            visualChanged = true;
          } else if (posePresent) {
            if (
              shouldAdoptSnapshotPose({
                playbackActive: this.selfPathPlaybackActive(),
                behind,
                intentionalSnap: rawJump && !behind,
              })
            ) {
              visualChanged =
                visualChanged ||
                Math.hypot(this.selfTargetPos!.x - p.x, this.selfTargetPos!.z - p.z) >
                  0.001 ||
                Math.abs(this.selfTargetPos!.y - py) > 0.001 ||
                Math.abs(this.selfServerVx - p.vx) > 0.001 ||
                Math.abs(this.selfServerVz - p.vz) > 0.001;
              this.selfTargetPos!.set(p.x, py, p.z);
              jumped = rawJump;
              if (jumped) {
                this.placeSelfMesh(p.x, py, p.z);
                this.lastSelfPlayback = null;
                visualChanged = true;
              }
            }
          }
          if (
            posePresent &&
            shouldAdoptServerVelocityOnSelfSync({
              hasSelfMoveOrder: this.selfPathPlaybackActive(),
            })
          ) {
            this.selfLastServerRecvMs = performance.now();
            this.selfServerVx = p.vx;
            this.selfServerVz = p.vz;
          }
          if (
            posePresent &&
            shouldSnapCameraOnSelfSync({
              establishingSelfTarget,
              hasSelfMoveOrder: Boolean(this.selfMoveOrder),
              cameraFollowReady: this.cameraFollowReady,
              jumped,
            })
          ) {
            // Authoritative welcome snap wins over stale prior-room path playback.
            if (this.selfMoveOrder && establishingSelfTarget) {
              this.selfMoveOrder = null;
              this.lastSelfPlayback = null;
              this.selfTargetPos?.set(p.x, py, p.z);
              this.selfMesh.position.set(p.x, py, p.z);
            }
            this.snapCameraToSelf(p.x, py, p.z);
            this.cameraFollowReady = true;
            visualChanged = true;
          } else if (
            posePresent &&
            !this.cameraFollowReady &&
            this.selfMoveOrder &&
            this.selfTargetPos
          ) {
            // Path Playback already owns pose; lock camera without dropping the walk.
            this.snapCameraToSelf(
              this.selfTargetPos.x,
              this.selfTargetPos.y,
              this.selfTargetPos.z
            );
            this.cameraFollowReady = true;
            visualChanged = true;
          }
          this.syncAvatarNameLabelFromState(this.selfMesh, this.withSelfCosmeticPreview(p));
          this.syncTypingIndicatorForGroup(this.selfMesh, p);
          this.selfMesh.userData["challengeOpen"] = !!p.challengeOpen;
          this.stampMosquitoTagOnAvatar(this.selfMesh, p.address);
          syncCosmeticLoadoutVfx(
            this.selfMesh,
            this.withSelfCosmeticPreview(p),
            this.playerMovedRecently(
              p.address,
              this.selfMoveOrder || this.lastSelfPlayback
                ? this.selfTargetPos!.x
                : p.x,
              this.selfMoveOrder || this.lastSelfPlayback
                ? this.selfTargetPos!.z
                : p.z
            )
          );
        }
        continue;
      }
      let g = this.others.get(p.address);
      if (!g) {
        // Its name label is drawn below, from the full state.
        g = this.makeAvatar(p.address, p.displayName, false);
        this.others.set(p.address, g);
        this.scene.add(g);
        this.markSceneMutation("syncState:addRemoteAvatar");
        this.targetPos.set(p.address, new THREE.Vector3(p.x, py, p.z));
        g.position.set(p.x, py, p.z);
        visualChanged = true;
      }
      const t = this.targetPos.get(p.address);
      if (t && Number.isFinite(p.x) && Number.isFinite(p.z)) {
        const last = this.lastRemotePlayback.get(p.address);
        const behind = last
          ? poseIsBehindAlongPath(
              last.pose,
              { x: p.x, z: p.z },
              last.path,
              PATH_ARRIVE_EPS,
              { x: last.startX, z: last.startZ }
            )
          : false;
        const rawJump =
          Math.hypot(p.x - t.x, p.z - t.z) > 6 || Math.abs(py - t.y) > 1.5;
        if (
          shouldAdoptSnapshotPose({
            playbackActive: this.remoteMoveOrders.has(p.address),
            behind,
            intentionalSnap: rawJump && !behind,
          })
        ) {
          visualChanged =
            visualChanged ||
            Math.hypot(t.x - p.x, t.z - p.z) > 0.001 ||
            Math.abs(t.y - py) > 0.001;
          t.set(p.x, py, p.z);
          if (rawJump) {
            this.lastRemotePlayback.delete(p.address);
            // Gone far while nothing arrived: stand there, instead of sliding through the walls.
            if (justIn) g.position.copy(t);
          }
        }
      }
      this.syncAvatarNameLabelFromState(g, p);
      this.syncTypingIndicatorForGroup(g, p);
      g.userData["challengeOpen"] = !!p.challengeOpen;
      this.stampMosquitoTagOnAvatar(g, p.address);
      const moveX = Number.isFinite(p.x) ? p.x : t?.x ?? 0;
      const moveZ = Number.isFinite(p.z) ? p.z : t?.z ?? 0;
      syncCosmeticLoadoutVfx(g, p, this.playerMovedRecently(p.address, moveX, moveZ));
    }
    for (const addr of this.others.keys()) {
      if (!seen.has(addr)) {
        const g = this.others.get(addr);
        if (g && !this.roomWarp.adopt(g, () => this.disposeAvatarGroup(g))) {
          this.disposeAvatarGroup(g);
          this.scene.remove(g);
        }
        this.others.delete(addr);
        this.targetPos.delete(addr);
        this.remoteMoveOrders.delete(addr);
        this.lastRemotePlayback.delete(addr);
        visualChanged = true;
      }
    }
    this.syncPlacementRangeHints();
    if (visualChanged) {
      this.requestRender(400);
    }
  }

  // ---- worldcup: seasonal soccer ball + goals (feature-flagged, deletable) ----

  private static readonly WORLDCUP_BALL_RADIUS = 0.45;

  private makeWorldcupBallMesh(): THREE.Mesh {
    const r = Game.WORLDCUP_BALL_RADIUS;
    const geo = new THREE.SphereGeometry(r, 24, 18);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: worldcupMakeSoccerBallTexture(),
      roughness: 0.5,
      metalness: 0.0,
      emissive: 0x222222,
      emissiveIntensity: 0.12,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = false;
    mesh.userData["skipBlockPickAndBounds"] = true;
    return mesh;
  }

  /** Apply a server ball snapshot: upsert meshes/targets, remove stale balls. */
  applyWorldcupBalls(balls: BallWire[]): void {
    const seen = new Set<string>();
    const now = performance.now();
    for (const b of balls) {
      seen.add(b.id);
      let mesh = this.worldcupBalls.get(b.id);
      if (!mesh) {
        mesh = this.makeWorldcupBallMesh();
        mesh.position.set(b.x, Game.WORLDCUP_BALL_RADIUS, b.z);
        this.worldcupBalls.set(b.id, mesh);
        this.scene.add(mesh);
        this.markSceneMutation("worldcup:addBall");
      }
      this.worldcupBallTargets.set(b.id, {
        x: b.x,
        z: b.z,
        vx: b.vx,
        vz: b.vz,
        recvMs: now,
      });
    }
    for (const id of [...this.worldcupBalls.keys()]) {
      if (seen.has(id)) continue;
      const mesh = this.worldcupBalls.get(id);
      if (mesh) {
        this.scene.remove(mesh);
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
      }
      this.worldcupBalls.delete(id);
      this.worldcupBallTargets.delete(id);
    }
    this.requestRender(400);
  }

  ballPosition(id: string): { x: number; z: number } | null {
    return this.worldcupBalls.get(id)?.position ?? null;
  }

  /** Flattens a ball along one direction, `flat` of its size, however it has rolled. Null: round. */
  poseBall(id: string, pose: { dirX: number; dirZ: number; flat: number } | null): void {
    const mesh = this.worldcupBalls.get(id);
    if (!mesh) return;
    mesh.matrixAutoUpdate = !pose;
    if (!pose) return;
    const turn = new THREE.Matrix4().makeRotationY(-Math.atan2(pose.dirZ, pose.dirX));
    mesh.updateMatrix();
    mesh.matrix
      .setPosition(0, 0, 0)
      .premultiply(turn.clone().invert())
      .premultiply(new THREE.Matrix4().makeScale(1 - pose.flat, 1 + pose.flat / 2, 1 + pose.flat / 2))
      .premultiply(turn)
      .setPosition(mesh.position);
    mesh.matrixWorldNeedsUpdate = true;
  }

  clearWorldcupBalls(): void {
    for (const mesh of this.worldcupBalls.values()) {
      this.scene.remove(mesh);
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
    this.worldcupBalls.clear();
    this.worldcupBallTargets.clear();
  }

  // ---- worldcup: Goalies (server-controlled keepers, one per goal) ----

  private static readonly WORLDCUP_GOALIE_HEIGHT = 1.6;
  /**
   * Fixed seed for the single "house keeper" identicon every Goalie wears. Stable constant
   * (mirrors the server's GOALIE_SENTINEL_ADDRESS intent) so both keepers share one face and
   * can never be mistaken for a real player.
   */
  private static readonly WORLDCUP_GOALIE_SEED = "NQGOALIEHOUSEKEEPER0000000000000000";

  /**
   * A Goalie object: a billboarded "house keeper" identicon (one fixed face for every keeper)
   * with a persistent bright keeper ring at its feet, so it reads as a defender - never a player.
   */
  private makeWorldcupGoalieObject(): THREE.Group {
    const group = new THREE.Group();

    const spriteMat = new THREE.SpriteMaterial({
      color: 0xbfc7d4,
      transparent: true,
      depthWrite: false,
    });
    void loadIdenticonTexture(Game.WORLDCUP_GOALIE_SEED, spriteMat)
      .then((tex) => {
        spriteMat.map = tex;
        spriteMat.color.setHex(0xffffff);
        spriteMat.needsUpdate = true;
        this.requestRender(400);
      })
      .catch(() => {
        /* keep the neutral placeholder color on failure */
      });
    const sprite = new THREE.Sprite(spriteMat);
    sprite.scale.set(1.15, 1.15, 1);
    sprite.position.set(0, Game.WORLDCUP_GOALIE_HEIGHT * 0.62, 0);
    sprite.raycast = () => {};
    sprite.userData["skipBlockPickAndBounds"] = true;
    group.add(sprite);

    // Keeper "tell": a bright glowing ring at the feet so the keeper is unmistakable.
    const ringGeo = new THREE.TorusGeometry(0.5, 0.08, 8, 28);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0x18e0ff,
      emissive: 0x0b6f88,
      emissiveIntensity: 0.7,
      roughness: 0.5,
      metalness: 0,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, 0.06, 0);
    ring.raycast = () => {};
    ring.userData["skipBlockPickAndBounds"] = true;
    group.add(ring);

    group.userData["keeperSprite"] = sprite;
    group.userData["skipBlockPickAndBounds"] = true;
    return group;
  }

  private static disposeWorldcupGoalieObject(group: THREE.Group): void {
    group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const mat = (o as THREE.Mesh | THREE.Sprite).material as
        | THREE.Material
        | THREE.Material[]
        | undefined;
      // Shared identicon texture is reused across keepers + rebuilds; only free materials.
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else if (mat) mat.dispose();
    });
  }

  /** Apply a server Goalie snapshot: upsert keeper objects/targets, remove stale ones. */
  applyWorldcupGoalies(goalies: Array<{ id: string; x: number; z: number }>): void {
    const seen = new Set<string>();
    const now = performance.now();
    for (const g of goalies) {
      seen.add(g.id);
      let group = this.worldcupGoalies.get(g.id);
      if (!group) {
        group = this.makeWorldcupGoalieObject();
        group.position.set(g.x, 0, g.z);
        this.worldcupGoalies.set(g.id, group);
        this.scene.add(group);
        this.markSceneMutation("worldcup:addGoalie");
      }
      this.worldcupGoalieTargets.set(g.id, { x: g.x, z: g.z, recvMs: now });
    }
    for (const id of [...this.worldcupGoalies.keys()]) {
      if (seen.has(id)) continue;
      const group = this.worldcupGoalies.get(id);
      if (group) {
        this.scene.remove(group);
        Game.disposeWorldcupGoalieObject(group);
      }
      this.worldcupGoalies.delete(id);
      this.worldcupGoalieTargets.delete(id);
    }
    this.requestRender(400);
  }

  clearWorldcupGoalies(): void {
    for (const group of this.worldcupGoalies.values()) {
      this.scene.remove(group);
      Game.disposeWorldcupGoalieObject(group);
    }
    this.worldcupGoalies.clear();
    this.worldcupGoalieTargets.clear();
  }

  /** Per-frame Goalie interpolation (smooth lateral glide). Returns active. */
  private updateWorldcupGoalies(dt: number): boolean {
    if (this.worldcupGoalies.size === 0) return false;
    let active = false;
    const k = 1 - Math.exp(-16 * dt);
    for (const [id, mesh] of this.worldcupGoalies) {
      const t = this.worldcupGoalieTargets.get(id);
      if (!t) continue;
      const beforeX = mesh.position.x;
      const beforeZ = mesh.position.z;
      mesh.position.x += (t.x - mesh.position.x) * k;
      mesh.position.z += (t.z - mesh.position.z) * k;
      if (
        Math.hypot(mesh.position.x - beforeX, mesh.position.z - beforeZ) > 0.00025
      ) {
        active = true;
      }
    }
    return active;
  }

  /** Build/clear the goal frames for the soccer field room. */
  syncWorldcupGoals(roomId: string): void {
    if (this.worldcupGoalsGroup) {
      this.scene.remove(this.worldcupGoalsGroup);
      this.worldcupGoalsGroup.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
      this.worldcupGoalsGroup = null;
    }
    if (this.worldcupCrowd) {
      this.scene.remove(this.worldcupCrowd.group);
      this.worldcupCrowd.dispose();
      this.worldcupCrowd = null;
    }
    // worldcup: the attacking-goal arrow is room-scoped; drop it when the decoration rebuilds.
    this.setWorldcupAttackGoal(null);
    if (!WORLDCUP_ENABLED_CLIENT || !worldcupIsFieldLikeRoomId(roomId)) return;

    const group = new THREE.Group();
    // Ground apron filling the gap between pitch and stands + the surrounding area.
    group.add(worldcupBuildStadiumGround(WORLDCUP_FIELD_BOUNDS));
    // Grass + line-markings pitch surface laid over the gray floor tiles.
    group.add(worldcupMakePitchSurface(WORLDCUP_FIELD_BOUNDS));
    // Stadium stands ringing the pitch (cosmetic; outside the walkable bounds).
    group.add(worldcupBuildStadium(WORLDCUP_FIELD_BOUNDS));
    const postMat = new THREE.MeshStandardMaterial({
      color: 0xf5f5f5,
      roughness: 0.6,
      emissive: 0x222222,
      emissiveIntensity: 0.2,
    });
    const postThickness = 0.18;
    const postHeight = 2.0;
    for (const g of WORLDCUP_FIELD_GOALS) {
      // End line (world): outer edge of the goal band facing the pitch interior.
      const isWest = g.id === "west";
      const lineX = isWest ? g.minX - 0.5 : g.maxX + 0.5;
      const zNear = g.minZ - 0.5;
      const zFar = g.maxZ + 0.5;
      const width = zFar - zNear;
      const mkPost = (zc: number) => {
        const m = new THREE.Mesh(
          new THREE.BoxGeometry(postThickness, postHeight, postThickness),
          postMat
        );
        m.position.set(lineX, postHeight / 2, zc);
        m.userData["skipBlockPickAndBounds"] = true;
        return m;
      };
      group.add(mkPost(zNear));
      group.add(mkPost(zFar));
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(postThickness, postThickness, width),
        postMat
      );
      bar.position.set(lineX, postHeight - postThickness / 2, (zNear + zFar) / 2);
      bar.userData["skipBlockPickAndBounds"] = true;
      group.add(bar);
      // Netting behind the mouth.
      group.add(
        worldcupBuildGoalNet({ lineX, zNear, zFar, postHeight, isWest })
      );
    }
    this.scene.add(group);
    this.worldcupGoalsGroup = group;
    // Cheering spectator crowd sitting on the stands.
    const crowd = new WorldcupCrowd(WORLDCUP_FIELD_BOUNDS);
    this.scene.add(crowd.group);
    this.worldcupCrowd = crowd;
    this.applyWorldcupCrowdFlags();
    this.markSceneMutation("worldcup:goals");
    this.requestRender(400);
  }

  /** Trigger a synchronized crowd celebration (called when a goal is scored). */
  worldcupCrowdCheer(intensity = 1): void {
    this.worldcupCrowd?.cheer(intensity);
    if (this.worldcupCrowd) this.requestRender(1500);
  }

  /** Set the champion flag the stadium crowd waves (previous UTC day's winner). */
  setWorldcupCrowdFlag(country: string | null): void {
    this.worldcupCrowdFlag = country;
    this.applyWorldcupCrowdFlags();
    if (this.worldcupCrowd) this.requestRender(800);
  }

  /** 1v1 Match: split the crowd's flags by pitch side (a = west half, b = east half). */
  setWorldcupCrowdSideFlags(aCountry: string | null, bCountry: string | null): void {
    this.worldcupCrowdSideFlags = { a: aCountry, b: bCountry };
    this.applyWorldcupCrowdFlags();
    if (this.worldcupCrowd) this.requestRender(800);
  }

  /** Free Play: the distinct country codes of players currently on the field. */
  setWorldcupCrowdRoster(codes: string[]): void {
    this.worldcupCrowdRoster = codes;
    this.applyWorldcupCrowdFlags();
    if (this.worldcupCrowd) this.requestRender(800);
  }

  /** Pick the right crowd allegiance for the current room: side-split on a Match Pitch,
   *  live field roster (champion fallback) on the Free Play Field. */
  private applyWorldcupCrowdFlags(): void {
    const crowd = this.worldcupCrowd;
    if (!crowd) return;
    if (worldcupIsMatchPitchRoomId(this.roomId)) {
      crowd.setSideFlags(
        this.worldcupCrowdSideFlags?.a ?? null,
        this.worldcupCrowdSideFlags?.b ?? null
      );
    } else {
      crowd.setRosterFlags(this.worldcupCrowdRoster, this.worldcupCrowdFlag);
    }
  }

  // --- worldcup: Match Pitch view (spectator framing, goal arrow, orientation) ---

  private static normAddr(a: string): string {
    return a.replace(/\s+/g, "").toUpperCase();
  }

  /** worldcup: record the two Match participants so any other avatar in the pitch reads as a
   *  Spectator (and gets seated on the stands). Cheap; safe to call every `matchState`. */
  setWorldcupMatchParticipants(a: string | null, b: string | null): void {
    this.worldcupMatchParticipants.clear();
    if (a) this.worldcupMatchParticipants.add(Game.normAddr(a));
    if (b) this.worldcupMatchParticipants.add(Game.normAddr(b));
  }

  /** worldcup: true for an avatar that is in a Match Pitch but is not one of the two players. */
  private worldcupIsSpectatorAddr(addr: string): boolean {
    if (!WORLDCUP_ENABLED_CLIENT) return false;
    if (!worldcupIsMatchPitchRoomId(this.roomId)) return false;
    return !this.worldcupMatchParticipants.has(Game.normAddr(addr));
  }

  /** worldcup: seat a Spectator avatar on the front row of the nearest stand (visual only - the
   *  server keeps them at the touchline and excluded from the ball). */
  private worldcupSeatSpectator(g: THREE.Group, addr: string): void {
    if (!this.worldcupIsSpectatorAddr(addr)) return;
    const seat = worldcupFrontRowStandSeat(WORLDCUP_FIELD_BOUNDS, g.position.z);
    g.position.y = seat.y;
    g.position.z = seat.z;
  }

  /** worldcup: while spectating, frame the whole pitch at a locked zoom (set false to restore). */
  setWorldcupSpectatorView(active: boolean): void {
    if (active === this.worldcupSpectatorView) return;
    this.worldcupSpectatorView = active;
    if (active) {
      this.cameraLookAhead.set(0, 0, 0);
      // effectiveZoomMax frames the pitch's isometric diamond; lock there so watching is steady.
      this.setZoomLocked(true, this.effectiveZoomMax());
    } else {
      this.setZoomLocked(false);
    }
    this.applyCameraPose();
    this.requestRender();
  }

  /** worldcup: show a bobbing arrow above the goal the local Match player attacks (a = east net,
   *  b = west net); pass null to remove it (Spectators / off-match). */
  setWorldcupAttackGoal(side: "a" | "b" | null): void {
    if (side === this.worldcupGoalArrowSide) return;
    this.worldcupGoalArrowSide = side;
    if (this.worldcupGoalArrow) {
      this.scene.remove(this.worldcupGoalArrow.group);
      this.worldcupGoalArrow.dispose();
      this.worldcupGoalArrow = null;
    }
    if (!side || !WORLDCUP_ENABLED_CLIENT) return;
    const b = WORLDCUP_FIELD_BOUNDS;
    const x = side === "a" ? b.maxX + 0.5 : b.minX - 0.5;
    // Cyan matches the HUD "your score" highlight so the arrow reads as "yours".
    const arrow = new WorldcupGoalArrow(x, 0, 3.2, 0x18e0ff);
    this.scene.add(arrow.group);
    this.worldcupGoalArrow = arrow;
    this.requestRender(400);
  }

  /** worldcup: default the camera orientation on Match entry. Side a spawns on the west (the
   *  upper-left/NW corner of the default iso view) and attacks east; rotating their view 180°
   *  makes both players shoot toward the same screen direction. Still re-orbitable by the user. */
  setWorldcupMatchOrientation(side: "a" | "b" | null): void {
    const yaw = side === "a" ? Math.PI : 0;
    if (this.cameraOrbitYawRad === yaw) return;
    this.cameraOrbitYawRad = yaw;
    this.cameraOrbitEase = null;
    this.applyCameraPose();
    this.requestRender();
  }

  // --- worldcup: 1v1 spectate portals -------------------------------------

  /**
   * worldcup: when the local player stands on a spectate portal's footprint tile, return its
   * match id (and capacity flag) so the host can raise the "Watch" intent pill - mirroring
   * how `getStandingDoor` drives the door Enter pill. No teleport-on-click anymore.
   */
  getStandingSpectatePortal(): { matchId: string; full: boolean } | null {
    if (!WORLDCUP_ENABLED_CLIENT || !this.selfMesh) return null;
    if (this.worldcupPortals.size === 0) return null;
    const here = this.selfTile();
    for (const [matchId, e] of this.worldcupPortals) {
      if (e.tileX === here.x && e.tileZ === here.y) return { matchId, full: e.full };
    }
    return null;
  }

  /** Replace all spectate portals (called from each room's welcome payload). */
  setWorldcupPortals(list: WorldcupPortalWire[]): void {
    this.clearWorldcupPortals();
    for (const p of list) this.addWorldcupPortal(p);
  }

  /** Spawn or refresh a single spectate portal. */
  addWorldcupPortal(p: WorldcupPortalWire): void {
    if (!WORLDCUP_ENABLED_CLIENT) return;
    const tile = snapFloorTile(p.x, p.z);
    const existing = this.worldcupPortals.get(p.matchId);
    if (existing) {
      existing.group.position.set(p.x, 0, p.z);
      existing.tileX = tile.x;
      existing.tileZ = tile.y;
      existing.full = !!p.full;
      this.refreshPortalLabel(existing.mat, p);
      return;
    }
    const group = new THREE.Group();
    group.position.set(p.x, 0, p.z);
    group.userData["worldcupPortalMatchId"] = p.matchId;
    group.add(this.createPortalPillarMesh(0, 0));
    const mat = new THREE.SpriteMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.renderOrder = 7;
    sprite.scale.set(2.4, 1.2, 1);
    sprite.position.set(0, 2.4, 0);
    group.add(sprite);
    this.scene.add(group);
    this.worldcupPortals.set(p.matchId, {
      group,
      mat,
      tileX: tile.x,
      tileZ: tile.y,
      full: !!p.full,
    });
    this.refreshPortalLabel(mat, p);
    this.markSceneMutation("worldcup:portal");
    this.requestRender(400);
  }

  /** Remove a single spectate portal (match ended or no longer present). */
  removeWorldcupPortal(matchId: string): void {
    const e = this.worldcupPortals.get(matchId);
    if (!e) return;
    this.scene.remove(e.group);
    this.disposeWorldcupPortal(e);
    this.worldcupPortals.delete(matchId);
    this.requestRender(200);
  }

  private clearWorldcupPortals(): void {
    if (this.worldcupPortals.size === 0) return;
    for (const e of this.worldcupPortals.values()) {
      this.scene.remove(e.group);
      this.disposeWorldcupPortal(e);
    }
    this.worldcupPortals.clear();
    this.requestRender(200);
  }

  private disposeWorldcupPortal(e: {
    group: THREE.Group;
    mat: THREE.SpriteMaterial;
  }): void {
    e.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      mesh.geometry?.dispose?.();
      const m = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(m)) m.forEach((mm) => mm.dispose());
      else m?.dispose?.();
    });
    e.mat.map?.dispose();
    e.mat.dispose();
  }

  private refreshPortalLabel(mat: THREE.SpriteMaterial, p: WorldcupPortalWire): void {
    void this.buildPortalLabelTexture(p).then((tex) => {
      if (mat.map) mat.map.dispose();
      mat.map = tex;
      mat.needsUpdate = true;
      this.requestRender(200);
    });
  }

  /** "{flag}{identicon} vs {identicon}{flag}" label (with a FULL badge when at capacity). */
  private async buildPortalLabelTexture(
    p: WorldcupPortalWire
  ): Promise<THREE.CanvasTexture> {
    const w = 320;
    const h = 160;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d")!;
    const r = 26;
    ctx.fillStyle = "rgba(18,20,28,0.93)";
    ctx.strokeStyle = "#18e0ff";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(r, 4);
    ctx.arcTo(w - 4, 4, w - 4, h - 4, r);
    ctx.arcTo(w - 4, h - 4, 4, h - 4, r);
    ctx.arcTo(4, h - 4, 4, 4, r);
    ctx.arcTo(4, 4, w - 4, 4, r);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#eaf6ff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "600 22px system-ui, sans-serif";
    ctx.fillText("Watch 1v1", w / 2, 26);

    const loadImg = (url: string): Promise<HTMLImageElement> =>
      new Promise((res, rej) => {
        const im = new Image();
        im.onload = () => res(im);
        im.onerror = rej;
        im.src = url;
      });
    const idSize = 64;
    const cy = 86;
    const draw = async (address: string, cx: number): Promise<void> => {
      try {
        const url = await identiconDataUrl(address);
        const img = await loadImg(url);
        ctx.drawImage(img, cx - idSize / 2, cy - idSize / 2, idSize, idSize);
      } catch {
        ctx.fillStyle = "#33384a";
        ctx.fillRect(cx - idSize / 2, cy - idSize / 2, idSize, idSize);
      }
    };
    await Promise.all([draw(p.aAddress, 86), draw(p.bAddress, w - 86)]);

    ctx.fillStyle = "#cfe9ff";
    ctx.font = "700 26px system-ui, sans-serif";
    ctx.fillText("vs", w / 2, cy);

    // Flags under each identicon (Twemoji images - Windows has no flag glyphs).
    const drawBillboardFlag = async (
      code: string | null,
      x: number
    ): Promise<void> => {
      const img = code ? await loadFlagImage(code) : null;
      if (img) {
        ctx.drawImage(img, x - 18, cy + 56 - 18, 36, 36);
      } else {
        ctx.font = "30px system-ui, 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("\u{1F3F3}", x, cy + 56);
      }
    };
    await Promise.all([
      drawBillboardFlag(p.aCountry, 86),
      drawBillboardFlag(p.bCountry, w - 86),
    ]);

    if (p.full) {
      ctx.fillStyle = "#ff8a8a";
      ctx.font = "700 20px system-ui, sans-serif";
      ctx.fillText("FULL", w / 2, h - 18);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  /** Per-frame ball interpolation (extrapolate by velocity, lerp, roll). Returns active. */
  private updateWorldcupBalls(dt: number): boolean {
    if (this.worldcupBalls.size === 0) return false;
    let active = false;
    const now = performance.now();
    const r = Game.WORLDCUP_BALL_RADIUS;
    for (const [id, mesh] of this.worldcupBalls) {
      const t = this.worldcupBallTargets.get(id);
      if (!t) continue;
      const ageSec = Math.min(0.25, (now - t.recvMs) * 0.001);
      const gx = t.x + t.vx * ageSec;
      const gz = t.z + t.vz * ageSec;
      const beforeX = mesh.position.x;
      const beforeZ = mesh.position.z;
      const k = 1 - Math.exp(-18 * dt);
      mesh.position.x += (gx - mesh.position.x) * k;
      mesh.position.z += (gz - mesh.position.z) * k;
      mesh.position.y = r;
      const moved = Math.hypot(
        mesh.position.x - beforeX,
        mesh.position.z - beforeZ
      );
      if (moved > 0.00025) {
        // Roll: rotate around the axis perpendicular to travel.
        const axisLen = Math.hypot(t.vx, t.vz);
        if (axisLen > 1e-4) {
          mesh.rotateOnWorldAxis(
            new THREE.Vector3(t.vz / axisLen, 0, -t.vx / axisLen),
            moved / r
          );
        }
        active = true;
      }
    }
    return active;
  }

  /** Moves the sparkles in view. Says if any block sparkles, and if one of them is in view. */
  private updateMineableBlockSparkles(): { any: boolean; seen: boolean } {
    // The room-entry animation moves the blocks and the view after this.
    const settled = this.blockPhaseIn.isIdle();
    const t = this.mineableSparkleAnimTime;
    const emissivePulse = 0.5 + 0.5 * Math.sin(t * 2.35);
    let any = false;
    let seen = false;
    for (const g of this.blockMeshes.values()) {
      const pts = g.userData["mineableSparklePoints"] as THREE.Points | undefined;
      if (!pts) continue;
      any = true;
      if (settled && !this.viewCull.sees(g)) continue;
      seen = true;
      for (const c of g.children) {
        if (c instanceof THREE.Mesh) {
          const mm = c.material;
          if (
            mm instanceof THREE.MeshStandardMaterial &&
            mm.emissive.r > 0.02
          ) {
            mm.emissiveIntensity = 0.16 + 0.44 * emissivePulse;
          }
        }
      }
      const basePos = pts.userData["sparkleBasePositions"] as
        | Float32Array
        | undefined;
      const phases = pts.userData["sparklePhases"] as Float32Array | undefined;
      if (!basePos || !phases) continue;
      const posAttr = pts.geometry.getAttribute(
        "position"
      ) as THREE.BufferAttribute | undefined;
      if (!posAttr) continue;
      const arr = posAttr.array as Float32Array;
      const n = phases.length;
      for (let i = 0; i < n; i++) {
        const breathe = 1 + MINEABLE_SPARKLE_BREATHE * Math.sin(t * 2.4 + phases[i]!);
        arr[i * 3] = basePos[i * 3]! * breathe;
        arr[i * 3 + 1] = basePos[i * 3 + 1]! * breathe;
        arr[i * 3 + 2] = basePos[i * 3 + 2]! * breathe;
      }
      posAttr.needsUpdate = true;
      pts.rotation.y = t * 0.38;
      const mat = pts.material as THREE.PointsMaterial;
      mat.opacity = 0.78 + 0.22 * Math.sin(t * 1.85);
    }
    return { any, seen };
  }

  private updateRegrowingBlocks(nowMs: number): void {
    if (this.regrowingBlocks.size === 0 || nowMs < this.nextRegrowStepMs) return;
    this.nextRegrowStepMs = nowMs + REGROW_STEP_MS;
    const wallMs = Date.now();
    for (const g of this.regrowingBlocks) {
      // Rebuilt, removed or scrolled away: the new mesh registers itself.
      if (g.parent) poseRegrowingBlock(g.userData.regrow as RegrowingBlock, wallMs);
      else this.regrowingBlocks.delete(g);
    }
    if (this.regrowingBlocks.size > 0) this.requestRender();
  }

  /** Returns true when there are signs, in view or not. */
  private updateSignpostHintSprites(): boolean {
    const t = this.mineableSparkleAnimTime;
    const px = this.selfMesh?.position.x ?? this.cameraLookAt.x;
    const pz = this.selfMesh?.position.z ?? this.cameraLookAt.z;
    const build = this.buildMode;
    const docLoaded = this.signpostHintDocTexture !== null;
    const hoverFloor = this.signboardHoverFloorKey;

    if (this.signpostHintGroupsDirty) {
      const hintGroups = this.signpostHintGroupsBuf;
      hintGroups.length = 0;
      for (const g of this.blockMeshes.values()) {
        if (g.userData.signpostHintSprite || g.userData.signpostGlowMat) {
          hintGroups.push(g);
        }
      }
      this.signpostHintGroupsDirty = false;
    }
    const hintGroups = this.signpostHintGroupsBuf;
    if (hintGroups.length === 0) return false;

    /* Signpost models: board glow + foot ring instead of the floating note icon. */
    const ringsVisible = !this.overviewBatchesOn;
    const still = prefersReducedMotion();
    for (const g of hintGroups) {
      const glowMat = g.userData.signpostGlowMat as
        | THREE.MeshStandardMaterial
        | undefined;
      if (!glowMat) continue;
      const ring = g.userData.signpostGlowRing as THREE.Mesh | undefined;
      const meshKey = g.userData.tileKey as string | undefined;
      const floorK = meshKey ? this.floorTileKeyFromBlockMeshKey(meshKey) : null;
      const hovered =
        hoverFloor !== null && floorK !== null && floorK === hoverFloor;
      const dist = Math.hypot(g.position.x - px, g.position.z - pz);
      const near = Math.max(0, Math.min(1, (12 - dist) / 8));
      const wave = still ? 0.5 : 0.5 + 0.5 * Math.sin(t * 2.2 + g.position.x * 0.7);
      if (build) {
        glowMat.emissiveIntensity = hovered ? 0.3 : 0;
        if (ring) ring.visible = false;
        continue;
      }
      glowMat.emissiveIntensity = hovered
        ? 0.55
        : (0.06 + 0.14 * wave) * (0.4 + 0.6 * near);
      if (ring) {
        ring.visible = floorK !== null && ringsVisible;
        const rm = ring.material as THREE.MeshBasicMaterial;
        rm.opacity = hovered ? 0.75 : (0.12 + 0.28 * wave) * (0.35 + 0.65 * near);
        const sc = hovered ? 1.08 : 0.94 + 0.1 * wave;
        ring.scale.set(sc, sc, sc);
      }
    }

    const needOccl = docLoaded && !build;
    let recomputeOccl = false;
    if (needOccl) {
      this.rebuildSignpostHintOcclTileIndex();
      this.camera.updateMatrixWorld();
      this.camera.getWorldPosition(this.signpostHintOcclCamW);
      const q = Game.SIGNPOST_OCCL_REQUANT_TILES;
      const qx = Math.round(this.signpostHintOcclCamW.x / q);
      const qz = Math.round(this.signpostHintOcclCamW.z / q);
      recomputeOccl =
        this.signpostOcclForce ||
        qx !== this.signpostOcclCamQuantX ||
        qz !== this.signpostOcclCamQuantZ;
      if (recomputeOccl) {
        this.signpostOcclCamQuantX = qx;
        this.signpostOcclCamQuantZ = qz;
        this.signpostOcclForce = false;
      }
    }

    for (const g of hintGroups) {
      const sp = g.userData.signpostHintSprite as THREE.Sprite | undefined;
      if (!sp) continue;
      const mat = sp.material as THREE.SpriteMaterial;
      const baseY = g.userData.signpostHintBaseY as number;
      sp.position.y =
        baseY + Math.sin(t * 3.0) * Game.SIGNPOST_HINT_BOUNCE_AMP;
      if (!docLoaded) {
        mat.opacity = 0;
        continue;
      }
      const dx = g.position.x - px;
      const dz = g.position.z - pz;
      const dist = Math.hypot(dx, dz);
      const distFade = Math.max(0, Math.min(1, (10.5 - dist) / 8.5));
      const distMul = this.selfMesh ? distFade : 0.45 + 0.45 * distFade;
      if (build) {
        mat.opacity = 0;
      } else {
        const meshKey = g.userData.tileKey as string | undefined;
        let geoHidden = false;
        if (meshKey && this.isSignpostHintOccludedByStack(meshKey)) {
          geoHidden = true;
          g.userData.signpostOcclHidden = true;
        } else if (needOccl) {
          if (recomputeOccl || g.userData.signpostOcclHidden === undefined) {
            g.updateMatrixWorld(true);
            sp.getWorldPosition(this.signpostHintOcclHintW);
            const candidates = this.collectSignpostHintOcclCandidates(
              this.signpostHintOcclHintW
            );
            geoHidden = this.isSignpostHintOccludedByForeground(
              g,
              this.signpostHintOcclHintW,
              candidates
            );
            g.userData.signpostOcclHidden = geoHidden;
          } else {
            geoHidden = Boolean(g.userData.signpostOcclHidden);
          }
        }
        if (geoHidden) {
          mat.opacity = 0;
        } else {
          const pulse = 0.94 + 0.06 * Math.sin(t * 2.0);
          const floorK = meshKey
            ? this.floorTileKeyFromBlockMeshKey(meshKey)
            : null;
          const hovered =
            hoverFloor !== null && floorK !== null && floorK === hoverFloor;
          const idleOpacity = pulse * Math.max(0.22, distMul * 0.38);
          const hoverOpacity = pulse * Math.max(0.78, distMul);
          mat.opacity = hovered ? hoverOpacity : idleOpacity;
        }
      }
    }
    return true;
  }

  /** True while the camera, a marker, the spawn ring or a fading chat bubble moves in view. */
  private seesUnrequestedMotion(): boolean {
    if (this.viewCull.movedSinceDraw() || this.viewCull.sees(this.roomEntrySpawnRing)) return true;
    for (const e of this.attentionMarkers.values()) {
      if (this.viewCull.sees(e.group)) return true;
    }
    for (const e of this.chatBubbleByAddress.values()) {
      if (e.material.opacity < 1 && this.viewCull.sees(e.sprite)) return true;
    }
    return false;
  }

  /** One frame for each new chat bubble, step of the typing dots or image loaded into a bubble. */
  private requestRepaintedBubbles(): void {
    for (const byAddress of [this.chatBubbleByAddress, this.typingIndicatorByAddress]) {
      for (const e of byAddress.values()) {
        if (e.shownVersion === e.texture.version || !this.viewCull.sees(e.sprite)) continue;
        e.shownVersion = e.texture.version;
        this.requestRender();
      }
    }
  }

  tick(dt: number): void {
    const renderNow = performance.now();
    let visualActive = false;

    this.doorPulseTime += dt;
    // Reduced motion: the sparkles on blocks with NIM stay where they are.
    if (!prefersReducedMotion()) this.mineableSparkleAnimTime += dt;
    this.updateAttentionMarkerMotion();
    this.pulseMosquitoBoostPads();
    this.pulseMosquitoStungHalo();
    if (
      this.mosquitoTagParticipantMarkers.size > 0 ||
      this.mosquitoTagHolderSprite != null
    ) {
      this.refreshMosquitoTagOverheadLayouts();
    }

    if (this.selfMesh && this.selfTargetPos) {
      if (this.selfMoveOrder) {
        this.refreshSelfMoveOrderTarget();
      }
      const t = this.selfTargetPos;
      const mx = this.selfMesh.position.x;
      const my = this.selfMesh.position.y;
      const mz = this.selfMesh.position.z;
      const jumped =
        Math.hypot(t.x - mx, t.z - mz) > 6 || Math.abs(t.y - my) > 1.5;
      if (this.walkAhead.active) {
        const at = this.walkAhead.step(this.serverSelf(t), performance.now());
        this.selfMesh.position.set(at.x, at.y, at.z);
        visualActive = true;
      } else if (jumped) {
        this.selfMesh.position.copy(t);
        visualActive = true;
      } else {
        const h =
          this.selfServerVx * this.selfServerVx +
          this.selfServerVz * this.selfServerVz;
        // Full stop: lock to snapshot (avoids rubber-band after extrap overshoot). The mesh trails a
        // played walk a little, so at the end of one it walks the last bit first.
        const left = Math.hypot(t.x - mx, t.z - mz);
        if (h < 1e-10 && (left < 0.01 || !this.lastSelfPlayback)) {
          this.selfMesh.position.set(t.x, t.y, t.z);
        } else {
          const { ex, ez } = this.selfExtrapOffset(t, performance.now());

          // Never extrapolate Y from horizontal velocity "speed top-up"; server y is
          // authoritative. Old vyExt path lifted the mesh over gaps while xz ran ahead.
          this.selfExtrapGoal.set(t.x + ex, t.y, t.z + ez);
          const beforeX = this.selfMesh.position.x;
          const beforeY = this.selfMesh.position.y;
          const beforeZ = this.selfMesh.position.z;
          glideTo(this.selfMesh.position, this.selfExtrapGoal, LERP_SELF, dt);
          visualActive =
            visualActive ||
            Math.hypot(
              this.selfMesh.position.x - beforeX,
              this.selfMesh.position.z - beforeZ
            ) > 0.0005 ||
            Math.abs(this.selfMesh.position.y - beforeY) > 0.0005;
        }
      }
    }

    this.maybeFirePendingGateAdjacentInteract();

    for (const addr of this.remoteMoveOrders.keys()) {
      this.refreshRemoteMoveOrderTarget(addr);
    }

    for (const [addr, g] of this.others) {
      const t = this.targetPos.get(addr);
      if (!t) continue;
      const beforeX = g.position.x;
      const beforeY = g.position.y;
      const beforeZ = g.position.z;
      glideTo(g.position, t, LERP, dt);
      // worldcup: lift Spectators out of the seating geometry onto the stand's front row.
      this.worldcupSeatSpectator(g, addr);
      visualActive =
        visualActive ||
        Math.hypot(g.position.x - beforeX, g.position.z - beforeZ) > 0.0005 ||
        Math.abs(g.position.y - beforeY) > 0.0005;
    }
    // worldcup: the local player, when spectating, is also seated on the stands.
    if (this.selfMesh && this.worldcupSpectatorView) {
      this.worldcupSeatSpectator(this.selfMesh, this.selfAddress);
    }

    // worldcup: interpolate soccer balls
    if (this.updateWorldcupBalls(dt)) visualActive = true;
    if (this.updateWorldcupGoalies(dt)) visualActive = true;
    if (this.stepDieRolls(renderNow)) visualActive = true;

    // worldcup: animate the cheering stadium crowd
    if (this.worldcupCrowd && this.worldcupCrowd.update(dt)) visualActive = true;
    // worldcup: bob/spin the attacking-goal arrow for the local Match player.
    if (this.worldcupGoalArrow && this.worldcupGoalArrow.update(dt)) {
      visualActive = true;
    }
    if (this.updateCosmeticGallery(dt)) visualActive = true;
    if (this.updateSaleDisplays(dt)) visualActive = true;
    this.updatePatronsBoards(renderNow);
    if (tickDeployableEffects()) visualActive = true;
    for (const hook of this.frameHooks) {
      if (hook(dt, renderNow)) visualActive = true;
    }
    if (this.updateAvatarCosmeticTrails(renderNow)) visualActive = true;

    const orbitWasActive = this.cameraOrbitEase !== null;
    this.updateCameraOrbitEase();
    this.stepWheelZoom(dt);
    visualActive = visualActive || orbitWasActive || this.cameraOrbitEase !== null;
    this.updateStreamCameraAnims();
    this.updateStreamCameraFollow(dt);
    this.sampleCameraJitterIfEnabled(dt);
    this.updateStreamPan(dt);
    this.maybeReportViewInterest();
    this.refreshPathLine();
    visualActive =
      visualActive ||
      this.pathGoal !== null ||
      this.pathPreviewGoal !== null ||
      this.pathFadingOut ||
      this.trailFadingOut ||
      this.floatingTexts.size > 0 ||
      this.achievementCelebrationSprites.length > 0;
    this.updatePathFade(dt);
    this.movementWatchView?.update(performance.now());

    const px = this.selfMesh
      ? this.selfMesh.position.x
      : this.cameraLookAt.x;
    const pz = this.selfMesh
      ? this.selfMesh.position.z
      : this.cameraLookAt.z;
    this.fogOfWar.setPlayerPosition(px, pz);

    if (!this.streamBubblesHidden) {
      this.updateChatBubbles();
      this.updateAchievementCelebrations(renderNow);
    }
    this.updateTypingIndicatorAnimation();
    this.updateFloatingTexts();
    const holdTexts =
      this.blockPhaseIn.isHolding() || this.roomWarp.isEarly(performance.now());
    if (this.voxelTexts.update(dt, this.camera, holdTexts)) {
      visualActive = true;
    }
    if (this.lateFrameHooks.size > 0) {
      this.camera.updateMatrixWorld();
      for (const hook of this.lateFrameHooks) {
        if (hook(dt, renderNow)) visualActive = true;
      }
    }
    this.syncRoomEntrySpawnMarker(renderNow * 0.001);
    this.syncTutorialMineHighlight(renderNow * 0.001);
    const hasBlockClaimBar = this.syncBlockClaimProgressBar(renderNow * 0.001);

    this.viewCull.setCamera(this.camera);
    const sparkles = this.updateMineableBlockSparkles();
    this.updateRegrowingBlocks(renderNow);
    const hasSigns = this.updateSignpostHintSprites();
    const hasDirectoryPortalHover = this.updateDirectoryPortalChrome(renderNow);
    const hasTutorialMineHighlight = this.tutorialMineHighlightTile !== null;
    const hasTutorialAttentionCue = this.tutorialAttentionCueGroups.size > 0;
    const hasMosquitoTagCues =
      this.mosquitoTagBoostPads.size > 0 ||
      this.mosquitoTagParticipantMarkers.size > 0 ||
      this.mosquitoTagHolderSprite != null ||
      this.mosquitoTagStungSprite != null;
    const meshBuildPending = this.processMeshBuildBudget();
    // The room-entry animation moves the walls itself; changes wait until it is over.
    if (
      (this.blockPhaseIn.isIdle() || this.blockPhaseIn.isHolding()) &&
      this.groundEdges.update(this.floorTileQuadSize)
    ) {
      this.requestRender();
    }
    const blockPhaseInActive = this.stepBlockPhaseIn();
    if (this.portalFx.isActive()) {
      const now = performance.now();
      if (!this.roomChangePending && !this.blockPhaseIn.isHolding()) this.portalFx.end(now);
      const at = this.selfMesh?.position ?? this.cameraLookAt;
      const viewDir = this.camera.getWorldDirection(this.portalViewDir);
      if (this.portalFx.update(now, at, prefersReducedMotion(), viewDir)) visualActive = true;
    }
    // Too small to see at whole-room scale, and each would redraw the room every frame.
    const hasSparklesOrSigns = !this.catalogPreviewActive && (sparkles.any || hasSigns);
    if (
      !this.catalogPreviewActive &&
      (sparkles.seen ||
        (hasSigns && this.signpostHintGroupsBuf.some((g) => this.viewCull.sees(g))))
    ) {
      this.ambientFrameWanted = true;
    }
    const hasOtherMotion =
      !this.catalogPreviewActive &&
      (hasDirectoryPortalHover || this.seesUnrequestedMotion());
    this.requestRepaintedBubbles();
    if (
      blockPhaseInActive ||
      visualActive ||
      hasOtherMotion ||
      hasTutorialMineHighlight ||
      hasBlockClaimBar ||
      hasTutorialAttentionCue ||
      hasMosquitoTagCues ||
      meshBuildPending
    ) {
      this.requestRender(250);
    } else if (
      (this.ambientFrameWanted && renderNow - this.lastRenderMono >= AMBIENT_FRAME_MS) ||
      (hasSparklesOrSigns && renderNow - this.lastRenderMono >= HIDDEN_AMBIENT_REDRAW_MS)
    ) {
      this.requestRender();
    }
    if (hasTutorialAttentionCue) {
      this.syncTutorialAttentionCuePose();
    }
    if (visualActive) {
      this.animateDoorTiles();
    }

    if (this.renderDirty || renderNow < this.continuousRenderUntilMono || this.continuousRenderForced) {
      this.syncOverviewBatches();
      this.syncPixelSizedItems();
      this.roomWarp.mask(
        performance.now(),
        { x: px, z: pz },
        // The welcome makes a new avatar for the player, who never leaves the screen.
        (obj) =>
          obj === this.selfMesh ||
          obj === this.portalFx.root ||
          obj.userData["followsRoomWarp"] === true ||
          this.blockPhaseIn.manages(obj)
      );
      if (this.roomGuests) this.blockPhaseIn.poseGuests(performance.now(), this.roomGuests());
      if (this.fogOfWar.getEnabled()) {
        this.fogOfWar.render(this.renderer, this.scene, this.camera);
      } else {
        this.renderer.setRenderTarget(null);
        this.renderer.render(this.scene, this.camera);
      }
      this.blockPhaseIn.restoreGuests();
      this.roomWarp.unmask();
      this.renderDirty = false;
      this.ambientFrameWanted = false;
      this.lastRenderMono = renderNow;
      this.viewCull.noteDrawn();
    }
  }

  /** Swap per-chunk batches for map-wide ones when most chunks are on screen anyway. */
  private syncOverviewBatches(): void {
    const threshold = this.overviewBatchesOn
      ? Game.OVERVIEW_BATCH_OFF_FRUSTUM
      : Game.OVERVIEW_BATCH_ON_FRUSTUM;
    // The room-entry animation moves the per-chunk batches themselves.
    const on = this.frustumSize >= threshold && this.blockPhaseIn.isIdle();
    this.overviewBatchesOn = on;
    this.overviewBlocks.update(on ? this.instancedBlockMeshes : null);
    // Rooms with one floor batch already patch it in place.
    this.overviewFloor.update(
      on && !this.floorVisualUseSingleBatch() ? this.walkableFloorVisualMeshes : null
    );
    let signs: THREE.Mesh[] | null = null;
    if (on) {
      signs = [];
      for (const g of this.signpostHintGroupsBuf) {
        const sign = g.userData.signpostMesh as THREE.Mesh | undefined;
        if (sign && g.parent) signs.push(sign);
      }
    }
    this.overviewSigns.update(signs);
  }

  /** Canonical corner yaw in [0, 2π) nearest to `yawRad` (any real angle). */
  private static nearestCornerYawCanonical(yawRad: number): number {
    const twoPi = Math.PI * 2;
    const step = Game.CAMERA_ORBIT_SNAP_STEP_RAD;
    const yn = ((yawRad % twoPi) + twoPi) % twoPi;
    let k = Math.round(yn / step);
    k = ((k % 4) + 4) % 4;
    return k * step;
  }

  /** Same corner as canonical, unfolded by full turns so it is closest to `fromYaw`. */
  private static resolvedNearestCornerYaw(fromYaw: number): number {
    const twoPi = Math.PI * 2;
    const c = Game.nearestCornerYawCanonical(fromYaw);
    return c + Math.round((fromYaw - c) / twoPi) * twoPi;
  }

  /**
   * After right-drag orbit release: ease yaw along the shortest arc to the nearest 90°
   * corner (ease-out cubic).
   */
  private beginCameraOrbitEaseToNearestCorner(): void {
    const fromYaw = this.cameraOrbitYawRad;
    const toYaw = Game.resolvedNearestCornerYaw(fromYaw);
    const deltaYaw = toYaw - fromYaw;
    if (Math.abs(deltaYaw) < 1e-5) {
      this.cameraOrbitYawRad = toYaw;
      this.cameraOrbitEase = null;
      this.applyCameraPose();
      return;
    }
    this.cameraOrbitEase = {
      fromYaw,
      deltaYaw,
      startedAtMs: performance.now(),
      durationMs: Game.CAMERA_ORBIT_EASE_MS,
    };
  }

  private updateCameraOrbitEase(): void {
    const e = this.cameraOrbitEase;
    if (!e) return;
    const t = Math.min(
      1,
      (performance.now() - e.startedAtMs) / e.durationMs
    );
    const u = 1 - Math.pow(1 - t, 3);
    this.cameraOrbitYawRad = e.fromYaw + e.deltaYaw * u;
    if (t >= 1) {
      this.cameraOrbitYawRad = e.fromYaw + e.deltaYaw;
      this.cameraOrbitEase = null;
    }
  }

  private applyCameraPose(): void {
    try {
      const targetX = this.cameraLookAt.x + this.cameraLookAhead.x;
      const targetY = this.cameraLookAt.y + this.cameraLookAhead.y;
      const targetZ = this.cameraLookAt.z + this.cameraLookAhead.z;

      if (this.streamPresentationActive) {
        const blend = this.streamCameraPoseBlend;

        if (blend <= 0) {
          this.camera.position.set(
            targetX,
            targetY + STREAM_CAMERA_HEIGHT,
            targetZ
          );
          this.camera.up.set(0, 0, -1);
          this.camera.lookAt(targetX, targetY, targetZ);
          return;
        }

        const topX = targetX;
        const topY = targetY + STREAM_CAMERA_HEIGHT;
        const topZ = targetZ;

        const v = this.cameraOrbitOffsetScratch
          .copy(this.cameraOffsetBase)
          .applyAxisAngle(this.worldUp, this.cameraOrbitYawRad);
        const isoX = this.cameraLookAt.x + v.x + this.cameraLookAhead.x;
        const isoY = this.cameraLookAt.y + v.y + this.cameraLookAhead.y;
        const isoZ = this.cameraLookAt.z + v.z + this.cameraLookAhead.z;

        if (blend >= 1) {
          this.camera.up.copy(this.worldUp);
          this.camera.position.set(isoX, isoY, isoZ);
          this.camera.lookAt(targetX, targetY, targetZ);
          return;
        }

        this.camera.position.set(
          topX + (isoX - topX) * blend,
          topY + (isoY - topY) * blend,
          topZ + (isoZ - topZ) * blend
        );
        this.streamTopDownUpScratch.set(0, 0, -1);
        this.camera.up
          .copy(this.streamTopDownUpScratch)
          .lerp(this.worldUp, blend)
          .normalize();
        this.camera.lookAt(targetX, targetY, targetZ);
        return;
      }

      this.camera.up.copy(this.worldUp);
      const v = this.cameraOrbitOffsetScratch
        .copy(this.cameraOffsetBase)
        .setLength(
          isoCameraDistance(this.cameraOffsetBase.length(), -this.camera.bottom)
        )
        .applyAxisAngle(this.worldUp, this.cameraOrbitYawRad);
      const tilt = this.previewView?.tilt;
      if (tilt !== undefined) {
        // Far enough out that low angles do not cut off the floor in front.
        const far = Math.max(v.length(), (-this.camera.bottom + 14) / Math.tan(tilt));
        const flat = Math.hypot(v.x, v.z);
        const across = (far * Math.cos(tilt)) / flat;
        v.set(v.x * across, far * Math.sin(tilt), v.z * across);
      }
      this.camera.position.set(
        this.cameraLookAt.x + v.x + this.cameraLookAhead.x,
        this.cameraLookAt.y + v.y + this.cameraLookAhead.y,
        this.cameraLookAt.z + v.z + this.cameraLookAhead.z
      );
      this.camera.lookAt(
        this.cameraLookAt.x + this.cameraLookAhead.x,
        this.cameraLookAt.y + this.cameraLookAhead.y,
        this.cameraLookAt.z + this.cameraLookAhead.z
      );
    } finally {
      this.refreshMeshResidency();
    }
  }

  private updateStreamCameraAnims(): void {
    const now = performance.now();
    if (this.zoomFrustumAnim) {
      const a = this.zoomFrustumAnim;
      const t = Math.min(1, (now - a.startedAtMs) / a.durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      this.frustumSize = a.from + (a.to - a.from) * eased;
      this.applyOrthographicFrustum();
      this.refreshAllNameLabelScales();
      this.refreshChatBubbleVerticalPositions();
      this.refreshMosquitoTagOverheadLayouts();
      this.refreshAllTypingIndicatorLayouts();
      if (t >= 1) {
        this.zoomFrustumAnim = null;
        this.finishTelescopeReturnZoomAnim();
      }
      this.requestRender();
    }
    if (this.lookAtAnim) {
      const a = this.lookAtAnim;
      const t = Math.min(1, (now - a.startedAtMs) / a.durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      this.cameraLookAt.set(
        a.fromX + (a.toX - a.fromX) * eased,
        a.fromY + (a.toY - a.fromY) * eased,
        a.fromZ + (a.toZ - a.fromZ) * eased
      );
      this.applyCameraPose();
      if (this.streamPresentationActive || this.roomNeedsFrustumFit()) {
        this.applyOrthographicFrustum();
      }
      if (t >= 1) this.lookAtAnim = null;
      this.requestRender();
    }
    if (this.streamCameraPoseAnim) {
      const a = this.streamCameraPoseAnim;
      const t = Math.min(1, (now - a.startedAtMs) / a.durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      this.streamCameraPoseBlend = a.from + (a.to - a.from) * eased;
      this.applyCameraPose();
      this.applyOrthographicFrustum();
      this.applyIdenticonTransformToAllAvatars();
      this.refreshChatBubbleVerticalPositions();
      this.refreshMosquitoTagOverheadLayouts();
      this.refreshAllTypingIndicatorLayouts();
      if (t >= 1) this.streamCameraPoseAnim = null;
      this.requestRender();
    }
  }

  private updateStreamCameraFollow(dt: number): void {
    if (this.streamCameraMode === "followSelf") {
      this.updateCameraFollow(dt);
      return;
    }
    if (this.streamCameraMode === "detached") {
      return;
    }
    const addr = this.streamFollowAddress;
    if (!addr) return;
    const g = this.others.get(addr);
    const t = this.targetPos.get(addr);
    if (!g && !t) return;
    const px = t?.x ?? g!.position.x;
    const py = t?.y ?? g!.position.y;
    const pz = t?.z ?? g!.position.z;
    const alpha = 1 - Math.exp(-this.cameraFollowSmoothing * dt);
    this.cameraLookAt.x += (px - this.cameraLookAt.x) * alpha;
    this.cameraLookAt.y += (py - this.cameraLookAt.y) * alpha;
    this.cameraLookAt.z += (pz - this.cameraLookAt.z) * alpha;
    this.applyCameraPose();
    if (this.streamPresentationActive || this.roomNeedsFrustumFit()) {
      this.applyOrthographicFrustum();
    }
  }

  /** Pans only when the local player nears the edge of the dead zone (soft follow). */
  private updateCameraFollow(dt: number): void {
    if (!this.selfMesh || !this.cameraFollowReady) return;
    // worldcup: a Spectator's camera centers on the pitch (not their stand seat) so the locked
    // frame shows the whole field.
    if (this.worldcupSpectatorView) {
      const b = WORLDCUP_FIELD_BOUNDS;
      const cx = (b.minX + b.maxX) / 2;
      const cz = (b.minZ + b.maxZ) / 2;
      this.cameraLookAhead.set(0, 0, 0);
      const a = 1 - Math.exp(-this.cameraFollowSmoothing * dt);
      this.cameraLookAt.x += (cx - this.cameraLookAt.x) * a;
      this.cameraLookAt.y += (0 - this.cameraLookAt.y) * a;
      this.cameraLookAt.z += (cz - this.cameraLookAt.z) * a;
      this.applyCameraPose();
      return;
    }
    const px = this.selfMesh.position.x;
    const py = this.selfMesh.position.y;
    const pz = this.selfMesh.position.z;
    
    // Calculate velocity for look-ahead
    const vx = px - this.selfPrevPos.x;
    const vz = pz - this.selfPrevPos.z;
    this.selfPrevPos.set(px, py, pz);
    
    // Calculate look-ahead offset based on velocity and zoom
    // More offset when zoomed in (smaller frustum), scaled by velocity
    const speed = Math.sqrt(vx * vx + vz * vz);
    const lookAheadStrength = Math.min(1.0, speed * 20); // Cap at full strength
    const zoomFactor = Math.max(0, 1 - this.frustumSize / VIEW_FRUSTUM_SIZE); // 0 when zoomed out, 1 when fully zoomed in
    const maxLookAhead = 2.5 * zoomFactor; // Max 2.5 world units when fully zoomed in
    
    const targetLookX = vx * lookAheadStrength * maxLookAhead * 50;
    const targetLookZ = vz * lookAheadStrength * maxLookAhead * 50;
    
    // Smooth look-ahead transitions
    const lookAlpha = 1 - Math.exp(-this.cameraLookAheadSmoothing * dt);
    this.cameraLookAhead.x += (targetLookX - this.cameraLookAhead.x) * lookAlpha;
    this.cameraLookAhead.z += (targetLookZ - this.cameraLookAhead.z) * lookAlpha;
    
    // Always center camera on player (no dead zone)
    const alpha = 1 - Math.exp(-this.cameraFollowSmoothing * dt);
    this.cameraLookAt.x += (px - this.cameraLookAt.x) * alpha;
    this.cameraLookAt.y += (py - this.cameraLookAt.y) * alpha;
    this.cameraLookAt.z += (pz - this.cameraLookAt.z) * alpha;
    this.applyCameraPose();
    if (this.streamPresentationActive || this.roomNeedsFrustumFit()) {
      this.applyOrthographicFrustum();
    }
  }

  /** Shows a short-lived speech bubble above the player (used for chat). */
  setSelfCosmeticPreviewSlot(
    slot: "aura" | "nameplate" | "chatBubble" | "trail",
    presetId: string | null
  ): void {
    if (slot === "aura") this.selfCosmeticPreview.aura = presetId;
    else if (slot === "nameplate") this.selfCosmeticPreview.nameplate = presetId;
    else if (slot === "chatBubble") this.selfCosmeticPreview.chatBubble = presetId;
    else this.selfCosmeticPreview.trail = presetId;
  }

  revertSelfCosmeticPreviewSlot(
    slot: "aura" | "nameplate" | "chatBubble" | "trail"
  ): void {
    if (slot === "aura") delete this.selfCosmeticPreview.aura;
    else if (slot === "nameplate") delete this.selfCosmeticPreview.nameplate;
    else if (slot === "chatBubble") delete this.selfCosmeticPreview.chatBubble;
    else delete this.selfCosmeticPreview.trail;
  }

  clearSelfCosmeticPreview(): void {
    this.selfCosmeticPreview = {};
  }

  refreshSelfCosmeticsFromState(p: PlayerState): void {
    if (!this.selfMesh) return;
    const effective = this.withSelfCosmeticPreview(p);
    this.syncAvatarNameLabelFromState(this.selfMesh, effective);
    syncCosmeticLoadoutVfx(
      this.selfMesh,
      effective,
      this.playerMovedRecently(p.address, p.x, p.z)
    );
    this.markSceneMutation("cosmeticPreview");
  }

  private withSelfCosmeticPreview(p: PlayerState): PlayerState {
    const out = { ...p };
    // Wardrobe preview first, then the persistent gallery try-on wins (it survives world
    // interactions that clear the wardrobe preview).
    if (this.selfCosmeticPreview.aura !== undefined) {
      out.cosmeticAura = this.selfCosmeticPreview.aura;
    }
    if (this.selfCosmeticPreview.nameplate !== undefined) {
      out.cosmeticNameplate = this.selfCosmeticPreview.nameplate;
    }
    if (this.selfCosmeticPreview.chatBubble !== undefined) {
      out.cosmeticChatBubble = this.selfCosmeticPreview.chatBubble;
    }
    if (this.selfCosmeticPreview.trail !== undefined) {
      out.cosmeticTrail = this.selfCosmeticPreview.trail;
    }
    if (this.galleryTryOnSlots.aura !== undefined) {
      out.cosmeticAura = this.galleryTryOnSlots.aura;
    }
    if (this.galleryTryOnSlots.nameplate !== undefined) {
      out.cosmeticNameplate = this.galleryTryOnSlots.nameplate;
    }
    if (this.galleryTryOnSlots.chatBubble !== undefined) {
      out.cosmeticChatBubble = this.galleryTryOnSlots.chatBubble;
    }
    if (this.galleryTryOnSlots.trail !== undefined) {
      out.cosmeticTrail = this.galleryTryOnSlots.trail;
    }
    return out;
  }

  /** Room-scoped Achievement Unlock Celebration (trophy pop above an avatar). */
  showAchievementCelebration(address: string): void {
    if (this.streamBubblesHidden) return;
    const key = this.compactWalletKey(address);
    if (!key) return;
    const now = performance.now();
    const delay = nextCelebrationDelayMs(this.achievementCelebrationPlayAt, key, now);
    const timer = setTimeout(() => {
      this.achievementCelebrationStaggerTimers.delete(timer);
      this.spawnAchievementCelebration(key);
    }, delay);
    this.achievementCelebrationStaggerTimers.add(timer);
  }

  showChatBubble(
    fromAddress: string,
    text: string,
    displayNameFallback?: string,
    sending = false
  ): string | null {
    if (this.streamBubblesHidden) return null;
    let g: THREE.Group | null = null;
    if (fromAddress && this.selfAddress === fromAddress) {
      g = this.selfMesh;
    } else if (fromAddress) {
      g = this.others.get(fromAddress) ?? null;
    }
    if (!g && displayNameFallback) {
      for (const [, grp] of this.others) {
        if (grp.userData.displayName === displayNameFallback) {
          g = grp;
          break;
        }
      }
      if (
        !g &&
        this.selfMesh?.userData.displayName === displayNameFallback
      ) {
        g = this.selfMesh;
      }
    }
    if (!g) return null;
    const addr = (g.userData.address as string) || fromAddress;
    this.removeChatBubbleEntry(addr);
    // A sole country flag (the Flag Emote) gets the larger emoji-bubble treatment and renders
    // as a Twemoji image. A sole mosquito does the same only when this client has no glyph.
    const flagCode = soleFlagCode(text);
    const mosquito = mosquitoNeedsTwemoji() && isSoleMosquitoEmoji(text);
    const emojiOnly = flagCode || mosquito ? true : isEmojiOnlyBubbleText(text);
    const bubblePreset =
      (g.userData.cosmeticChatBubble as string | null | undefined) ?? null;
    const { sprite, texture, width, height } = createChatBubbleSprite(text, {
      emojiOnly,
      flagCode,
      mosquito,
      bubblePreset,
    });
    const mat = sprite.material as THREE.SpriteMaterial;
    
    const entry: ChatBubbleEntry = {
      sprite,
      material: mat,
      texture,
      startedAt: performance.now(),
      texWidth: width,
      texHeight: height,
      emojiOnly,
      sending,
    };
    
    // Set initial scale and position
    this.syncChatBubbleScaleAndPosition(entry);
    
    g.add(sprite);
    this.chatBubbleByAddress.set(addr, entry);
    return emojiOnly ? addr : null;
  }

  /**
   * Shared sprite spawn for {@link showFloatingText} plain text and self-player action messages.
   */
  private addFloatingTextFromCanvas(
    mapKey: string,
    x: number,
    z: number,
    canvas: HTMLCanvasElement,
    durationMs: number,
    motion: "classic" | "spring",
    screenHeightPx: number,
    miningReward?: FloatingTextEntry["miningReward"],
    avatarGroup?: THREE.Group | null
  ): void {
    // A reused key replaces its slot: drop the old sprite, or it would stay in the scene with
    // nothing left to fade or remove it (stuck numbers that survive room changes).
    if (this.floatingTexts.has(mapKey)) this.removeFloatingTextEntry(mapKey);
    const w = canvas.width;
    const h = canvas.height;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;

    const material = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthTest: true,
      depthWrite: false,
    });

    const sprite = new THREE.Sprite(material);
    sprite.renderOrder = 100;

    const blockHeight = 1.0;
    const startY = blockHeight + 0.5;
    if (avatarGroup && miningReward) {
      // Your own payout: never hidden behind a wall or tinted by glass, which is its own later draw group.
      material.depthTest = false;
      const front = new THREE.Group();
      front.renderOrder = 20;
      front.add(sprite);
      avatarGroup.add(front);
    } else if (avatarGroup) {
      avatarGroup.add(sprite);
    } else {
      sprite.position.set(x, startY, z);
    }

    const entry: FloatingTextEntry = {
      sprite,
      material,
      texture,
      startedAt: performance.now(),
      startY,
      durationMs,
      verticalMotion: motion,
      texWidth: w,
      texHeight: h,
      screenHeightPx,
      avatarGroup: avatarGroup ?? undefined,
      miningReward,
    };
    this.syncFloatingTextScale(entry);
    if (avatarGroup) {
      this.syncAvatarAttachedFloatingTextPosition(entry);
      entry.startY = entry.sprite.position.y;
    }

    if (!avatarGroup) {
      this.scene.add(sprite);
    }

    this.floatingTexts.set(mapKey, entry);
  }

  /** Plain floating label (no NIM logo); `mapKey` must be unique unless intentionally replacing a slot. */
  private spawnPlainFloatingTextAt(
    mapKey: string,
    x: number,
    z: number,
    label: string,
    color: string,
    verticalMotion: "classic" | "spring",
    emphasis = false
  ): void {
    const { canvas, screenHeightPx } = rasterPlainFloatingCanvas(
      label,
      color,
      emphasis
    );
    const dur =
      verticalMotion === "spring"
        ? FLOATING_SPRING_DURATION_MS
        : FLOATING_REWARD_DEFAULT_DURATION_MS;
    this.addFloatingTextFromCanvas(
      mapKey,
      x,
      z,
      canvas,
      dur,
      verticalMotion,
      screenHeightPx
    );
  }

  private removeFloatingTextEntry(key: string): void {
    const entry = this.floatingTexts.get(key);
    if (!entry) return;
    const holder = entry.sprite.parent;
    entry.sprite.removeFromParent();
    if (entry.miningReward && holder !== entry.avatarGroup) holder?.removeFromParent();
    entry.texture.dispose();
    entry.material.dispose();
    this.floatingTexts.delete(key);
  }

  /**
   * Local-player action feedback using the same world **floating text** as mining rewards and
   * gate denial (`showFloatingText`). Only one such message at a time: a new call removes the
   * current one immediately and shows the new text (no overlap; rapid calls always show the latest).
   */
  showSelfPlayerActionMessage(text: string): void {
    if (!this.selfMesh) return;
    const trimmed = text.trim().slice(0, 200);
    if (!trimmed) return;
    if (this.floatingTexts.has(SELF_PLAYER_ACTION_FLOAT_KEY)) {
      this.removeFloatingTextEntry(SELF_PLAYER_ACTION_FLOAT_KEY);
    }
    this.selfActionText = trimmed;
    const { x, z } = this.selfMesh.position;
    this.spawnPlainFloatingTextAt(
      SELF_PLAYER_ACTION_FLOAT_KEY,
      x,
      z,
      trimmed,
      "#ffc107",
      "spring"
    );
    this.requestRender(250);
  }

  /**
   * Session Replay: everybody exactly there, without the smoothing live play needs. Who is in
   * the room and how they look comes from {@link syncState}.
   */
  poseOthers(poses: readonly { address: string; x: number; y: number; z: number }[]): void {
    for (const p of poses) {
      const g = this.others.get(p.address);
      if (!g || (g.position.x === p.x && g.position.y === p.y && g.position.z === p.z)) continue;
      this.targetPos.get(p.address)?.set(p.x, p.y, p.z);
      g.position.set(p.x, p.y, p.z);
      this.requestRender();
    }
  }

  /** Session Replay: what is being said, by how long ago it was said. Replaces what was there. */
  setChatBubbles(said: readonly { address: string; text: string; ageMs: number }[]): void {
    const now = performance.now();
    const kept = new Set<string>();
    for (const { address, text, ageMs } of said) {
      const g = this.others.get(address);
      if (!g) continue;
      kept.add(address);
      if (this.chatBubbleByAddress.get(address)?.sprite.userData["said"] !== text) {
        this.showChatBubble(address, text);
        const sprite = this.chatBubbleByAddress.get(address)?.sprite;
        if (sprite) sprite.userData["said"] = text;
      }
      const entry = this.chatBubbleByAddress.get(address);
      if (entry) entry.startedAt = now - ageMs;
    }
    for (const address of [...this.chatBubbleByAddress.keys()]) if (!kept.has(address)) this.removeChatBubbleEntry(address);
  }

  /** Why something did not work. The same words are not started again while they still float. */
  showSelfRefusal(text: string): void {
    if (
      text === this.selfActionText &&
      this.floatingTexts.has(SELF_PLAYER_ACTION_FLOAT_KEY)
    ) {
      return;
    }
    this.showSelfPlayerActionMessage(text);
  }

  /** The words over our head were not said after all. */
  removeOwnChatBubble(): void {
    this.removeChatBubbleEntry(this.selfAddress);
  }

  private removeChatBubbleEntry(addr: string): void {
    const entry = this.chatBubbleByAddress.get(addr);
    if (!entry) return;
    entry.sprite.removeFromParent();
    entry.texture.dispose();
    entry.material.dispose();
    this.chatBubbleByAddress.delete(addr);
    this.requestRender();
  }

  private updateChatBubbles(): void {
    const now = performance.now();
    for (const [addr, entry] of this.chatBubbleByAddress) {
      const elapsed = now - entry.startedAt;
      if (elapsed >= CHAT_VISIBLE_MS + CHAT_FADE_MS) {
        this.removeChatBubbleEntry(addr);
        continue;
      }
      if (elapsed > CHAT_VISIBLE_MS) {
        const t = (elapsed - CHAT_VISIBLE_MS) / CHAT_FADE_MS;
        entry.material.opacity = Math.max(0, 1 - t);
      } else {
        entry.material.opacity = entry.sending && elapsed > CHAT_SENDING_DIM_MS ? 0.55 : 1;
      }
    }
  }

  /**
   * Shows a floating text popup at a world position (e.g., NIM logo + `1.23NIM` on mine).
   * Mining rewards (`nimLogo`) use Fira Mono, screen-fixed scale, and zoom-adaptive layout.
   */
  showFloatingText(
    x: number,
    z: number,
    text: string,
    color = MINING_REWARD_FLOAT_COLOR,
    opts?: {
      nimLogo?: boolean;
      /** Default: spring for plain text, classic when `nimLogo` is true. */
      verticalMotion?: "classic" | "spring";
      /** Slightly larger plain label (screen-fixed). */
      plainEmphasis?: boolean;
    }
  ): void {
    const key = `${x},${z},${Date.now()},${++this.floatingTextSeq}`;
    const nimLogo = Boolean(opts?.nimLogo);
    const plainEmphasis = Boolean(opts?.plainEmphasis);
    const verticalMotion =
      opts?.verticalMotion ?? (nimLogo ? "classic" : "spring");

    const drawPlain = (): void => {
      const label = nimLogo
        ? text.replace(/\s*NIM\s*$/i, "").trim()
        : text;
      const { canvas, screenHeightPx } = rasterPlainFloatingCanvas(
        label,
        color,
        plainEmphasis
      );
      const dur =
        verticalMotion === "spring"
          ? FLOATING_SPRING_DURATION_MS
          : FLOATING_REWARD_DEFAULT_DURATION_MS;
      this.addFloatingTextFromCanvas(
        key,
        x,
        z,
        canvas,
        dur,
        verticalMotion,
        screenHeightPx
      );
    };

    if (!nimLogo) {
      drawPlain();
      return;
    }

    const amount = parseMiningRewardAmount(text);
    if (!amount) {
      drawPlain();
      return;
    }

    const spawnMining = (): void => {
      const { canvas, screenHeightPx } = rasterMiningRewardFloatingCanvas(
        amount,
        color
      );
      this.addFloatingTextFromCanvas(
        key,
        x,
        z,
        canvas,
        FLOATING_REWARD_MINING_DURATION_MS,
        verticalMotion,
        screenHeightPx,
        { amount, color }
      );
      this.requestRender(250);
    };

    spawnMining();
  }

  /**
   * Mining payout floater above the local player's avatar (NIM logo + two-decimal amount).
   */
  showSelfPlayerMiningReward(
    amount: string,
    color = MINING_REWARD_FLOAT_COLOR,
  ): void {
    if (!this.selfMesh) return;
    const trimmed = amount.trim();
    if (!/^\d+\.\d+$/.test(trimmed)) return;
    const key = `__self_mining_reward__${Date.now()},${++this.floatingTextSeq}`;
    const { canvas, screenHeightPx } = rasterMiningRewardFloatingCanvas(trimmed, color);
    this.addFloatingTextFromCanvas(
      key,
      0,
      0,
      canvas,
      FLOATING_REWARD_MINING_DURATION_MS,
      "classic",
      screenHeightPx,
      { amount: trimmed, color },
      this.selfMesh
    );
    this.requestRender(250);
  }

  private updateFloatingTexts(): void {
    const now = performance.now();
    const riseDistanceClassic = 2.0;

    for (const [key, entry] of this.floatingTexts) {
      const duration = entry.durationMs;
      const elapsed = now - entry.startedAt;

      if (elapsed >= duration) {
        this.removeFloatingTextEntry(key);
        continue;
      }

      const progress = elapsed / duration;

      if (entry.verticalMotion === "spring") {
        // Short rise, then small damped wobble toward rest (low excursion, no tall bounce).
        const peak = 0.28;
        const riseFrac = 0.2;
        let yOff: number;
        if (progress < riseFrac) {
          const u = progress / riseFrac;
          const eased = 1 - (1 - u) ** 3;
          yOff = peak * eased;
        } else {
          const u = (progress - riseFrac) / (1 - riseFrac);
          const damp = Math.exp(-7.5 * u);
          const wobble = 0.62 + 0.38 * Math.cos(Math.PI * 2 * 1.55 * u);
          yOff = peak * damp * wobble;
        }
        entry.sprite.position.y = entry.startY + yOff;
        const fadeStart = 0.76;
        if (progress > fadeStart) {
          const fadeProgress = (progress - fadeStart) / (1 - fadeStart);
          entry.material.opacity = 1 - fadeProgress;
        } else {
          entry.material.opacity = 1;
        }
        continue;
      }

      const easeOut = 1 - (1 - progress) ** 3;
      entry.sprite.position.y =
        entry.startY + riseDistanceClassic * easeOut;
      if (progress > 0.7) {
        const fadeProgress = (progress - 0.7) / 0.3;
        entry.material.opacity = 1 - fadeProgress;
      } else {
        entry.material.opacity = 1;
      }
    }
  }

  private removeTypingIndicator(addr: string): void {
    const e = this.typingIndicatorByAddress.get(addr);
    if (!e) return;
    e.sprite.removeFromParent();
    e.texture.dispose();
    e.material.dispose();
    this.typingIndicatorByAddress.delete(addr);
    this.requestRender();
  }

  private layoutTypingSprite(g: THREE.Group, entry: TypingIndicatorEntry): void {
    const addr = String(g.userData.address ?? "");
    const tw = entry.texWidth;
    const th = entry.texHeight;
    const worldH = this.pixelToWorldY(TYPING_DOTS_SCREEN_HEIGHT_PX);
    const worldW = worldH * (tw / th);
    entry.sprite.scale.set(worldW, worldH, 1);

    /**
     * Name tags sit *below* the group origin (under the identicon). Typing must use the
     * same vertical band as chat bubbles: above the avatar billboard (see `syncChatBubbleScaleAndPosition`).
     */
    const chatEntry = addr ? this.chatBubbleByAddress.get(addr) : undefined;
    if (chatEntry) {
      this.syncChatBubbleScaleAndPosition(chatEntry);
      const c = chatEntry.sprite;
      const topY = c.position.y + c.scale.y * 0.5;
      const gap = this.pixelToWorldY(2);
      entry.sprite.position.y = topY + gap + worldH * 0.5;
    } else {
      const avatarTop = this.avatarIdenticonWorldDiameter();
      const gapAbove = this.pixelToWorldY(4);
      entry.sprite.position.y = avatarTop + gapAbove + worldH * 0.5;
    }
    entry.sprite.position.x = 0;
  }

  private syncTypingIndicatorForGroup(g: THREE.Group, p: PlayerState): void {
    const addr = p.address;
    if (this.streamBubblesHidden) {
      this.removeTypingIndicator(addr);
      return;
    }
    if (!p.chatTyping) {
      this.removeTypingIndicator(addr);
      return;
    }
    let entry = this.typingIndicatorByAddress.get(addr);
    if (!entry) {
      entry = makeTypingIndicatorEntry();
      drawTypingDotsToCanvas(entry, 0);
      g.add(entry.sprite);
      this.typingIndicatorByAddress.set(addr, entry);
    }
    this.layoutTypingSprite(g, entry);
  }

  private clearAchievementCelebrations(): void {
    for (const timer of this.achievementCelebrationStaggerTimers) {
      clearTimeout(timer);
    }
    this.achievementCelebrationStaggerTimers.clear();
    this.achievementCelebrationPlayAt.clear();
    for (const entry of this.achievementCelebrationSprites) {
      disposeAchievementCelebrationSprite(entry, this.achievementCelebrationTexture);
    }
    this.achievementCelebrationSprites.length = 0;
  }

  private compactWalletKey(address: string): string {
    return address.replace(/\s+/g, "").trim().toUpperCase();
  }

  private avatarGroupForAddress(address: string): THREE.Group | null {
    const key = this.compactWalletKey(address);
    if (!key) return null;
    if (this.selfMesh && this.compactWalletKey(this.selfAddress) === key) {
      return this.selfMesh;
    }
    for (const [addr, g] of this.others) {
      if (this.compactWalletKey(addr) === key) return g;
    }
    return null;
  }

  private achievementCelebrationLayout(): AchievementCelebrationLayout {
    const worldSize = this.pixelToWorldY(
      ACHIEVEMENT_CELEBRATION_ICON_SCREEN_HEIGHT_PX
    );
    const avatarTop = this.avatarIdenticonWorldDiameter();
    const gapAbove = this.pixelToWorldY(4);
    const baseY = avatarTop + gapAbove + worldSize * 0.5;
    return { worldSize, baseY };
  }

  private refreshAchievementCelebrationLayouts(now = performance.now()): void {
    if (this.achievementCelebrationSprites.length === 0) return;
    const layout = this.achievementCelebrationLayout();
    for (const entry of this.achievementCelebrationSprites) {
      updateAchievementCelebrationSprite(entry, now, layout);
    }
  }

  private spawnAchievementCelebration(addressKey: string): void {
    if (this.streamBubblesHidden) return;
    const g = this.avatarGroupForAddress(addressKey);
    if (!g) return;
    const tex =
      this.achievementCelebrationTexture ?? getAchievementCelebrationTexture();
    if (!tex) {
      void ensureAchievementCelebrationTexture().then((loaded) => {
        this.achievementCelebrationTexture = loaded;
        this.spawnAchievementCelebration(addressKey);
      });
      return;
    }
    this.achievementCelebrationTexture = tex;
    const layout = this.achievementCelebrationLayout();
    const now = performance.now();
    const durationMs = g === this.selfMesh ? ACHIEVEMENT_CELEBRATION_OWN_MS : ACHIEVEMENT_CELEBRATION_OTHERS_MS;
    const entry = spawnAchievementCelebrationSprite(
      tex,
      layout,
      addressKey,
      ++this.achievementCelebrationNextId,
      now,
      durationMs
    );
    g.add(entry.sprite);
    this.achievementCelebrationSprites.push(entry);
    updateAchievementCelebrationSprite(entry, now, layout);
    this.requestRender(durationMs + 100);
  }

  private updateAchievementCelebrations(now: number): void {
    if (this.achievementCelebrationSprites.length === 0) return;
    let active = false;
    for (let i = this.achievementCelebrationSprites.length - 1; i >= 0; i--) {
      const entry = this.achievementCelebrationSprites[i]!;
      const g = this.avatarGroupForAddress(entry.address);
      if (!g || entry.sprite.parent !== g) {
        disposeAchievementCelebrationSprite(
          entry,
          this.achievementCelebrationTexture
        );
        this.achievementCelebrationSprites.splice(i, 1);
        continue;
      }
      if (updateAchievementCelebrationSprite(
        entry,
        now,
        this.achievementCelebrationLayout()
      )) {
        active = true;
      } else {
        disposeAchievementCelebrationSprite(
          entry,
          this.achievementCelebrationTexture
        );
        this.achievementCelebrationSprites.splice(i, 1);
      }
    }
    if (active) this.requestRender(50);
  }

  private mosquitoTagCanvasTexture(
    w: number,
    h: number,
    draw: (ctx: CanvasRenderingContext2D) => void
  ): THREE.CanvasTexture {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d")!;
    draw(ctx);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  private mosquitoTagHolderTexture(): THREE.CanvasTexture {
    if (this.mosquitoTagHolderTex) return this.mosquitoTagHolderTex;
    const size = 192;
    const paint = (ctx: CanvasRenderingContext2D, img: HTMLImageElement | null) => {
      ctx.clearRect(0, 0, size, size);
      const glow = ctx.createRadialGradient(
        size / 2,
        size / 2,
        16,
        size / 2,
        size / 2,
        size / 2
      );
      glow.addColorStop(0, "rgba(255, 56, 56, 0.82)");
      glow.addColorStop(0.45, "rgba(220, 38, 38, 0.34)");
      glow.addColorStop(1, "rgba(185, 28, 28, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, size, size);
      if (img) {
        ctx.drawImage(img, 28, 22, 136, 136);
      } else {
        ctx.font = "128px system-ui, 'Segoe UI Emoji', sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("\uD83E\uDD9F", size / 2, size / 2 + 10);
      }
    };
    this.mosquitoTagHolderTex = this.mosquitoTagCanvasTexture(size, size, (ctx) => {
      paint(ctx, getMosquitoImageIfReady());
    });
    if (mosquitoNeedsTwemoji() && !getMosquitoImageIfReady()) {
      void loadMosquitoImage().then((img) => {
        const tex = this.mosquitoTagHolderTex;
        if (!img || !tex) return;
        const canvas = tex.image as HTMLCanvasElement | undefined;
        const ctx = canvas?.getContext("2d");
        if (!ctx) return;
        paint(ctx, img);
        tex.needsUpdate = true;
        this.requestRender(80);
      });
    }
    return this.mosquitoTagHolderTex;
  }

  private attachMosquitoTagSprite(
    g: THREE.Group,
    map: THREE.CanvasTexture,
    renderOrder: number
  ): THREE.Sprite {
    const mat = new THREE.SpriteMaterial({
      map,
      transparent: true,
      depthWrite: false,
      depthTest: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.renderOrder = renderOrder;
    sprite.raycast = () => {};
    sprite.userData["skipBlockPickAndBounds"] = true;
    g.add(sprite);
    return sprite;
  }

  private layoutParticipantMarker(group: THREE.Group): void {
    const bounce = attentionMarkerBounceOffset(this.doorPulseTime);
    group.scale.setScalar(TAG_PARTICIPANT_MARKER_SCALE);
    const avatarTop = this.avatarIdenticonWorldDiameter();
    group.position.set(0, avatarTop + 0.22 + bounce, 0);
  }

  private layoutHolderMosquito(sprite: THREE.Sprite): void {
    const worldH = this.pixelToWorldY(TAG_HOLDER_MOSQUITO_SCREEN_PX);
    sprite.scale.set(worldH, worldH, 1);
    const avatarTop = this.avatarIdenticonWorldDiameter();
    const t = this.doorPulseTime;
    const hoverX = this.pixelToWorldY(14) * Math.sin(t * 1.85);
    const hoverY = this.pixelToWorldY(10) * Math.sin(t * 2.55 + 0.6);
    sprite.position.set(
      hoverX,
      avatarTop + this.pixelToWorldY(56) + worldH * 0.5 + hoverY,
      0
    );
  }

  private refreshMosquitoTagOverheadLayouts(): void {
    for (const [, marker] of this.mosquitoTagParticipantMarkers) {
      this.layoutParticipantMarker(marker);
    }
    if (this.mosquitoTagHolderSprite) {
      this.layoutHolderMosquito(this.mosquitoTagHolderSprite);
    }
    if (this.mosquitoTagStungSprite) {
      this.layoutStungHalo(this.mosquitoTagStungSprite);
    }
  }

  private removeParticipantMarker(addr: string): void {
    const group = this.mosquitoTagParticipantMarkers.get(addr);
    if (!group) return;
    group.removeFromParent();
    group.traverse((obj: THREE.Object3D) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        const mat = obj.material;
        if (Array.isArray(mat)) mat.forEach((m: THREE.Material) => m.dispose());
        else mat.dispose();
      }
    });
    this.mosquitoTagParticipantMarkers.delete(addr);
  }

  private clearHolderMosquito(): void {
    const sprite = this.mosquitoTagHolderSprite;
    if (!sprite) return;
    sprite.removeFromParent();
    const sm = sprite.material as THREE.SpriteMaterial;
    sm.map = null;
    sm.dispose();
    this.mosquitoTagHolderSprite = null;
    this.mosquitoTagHolderAddr = null;
  }

  private clearBoostPads(): void {
    for (const [, mesh] of this.mosquitoTagBoostPads) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      if (mesh.material instanceof THREE.Material) mesh.material.dispose();
    }
    this.mosquitoTagBoostPads.clear();
  }

  private removeMosquitoTagAvatarCues(addr: string): void {
    this.removeParticipantMarker(addr);
    if (
      this.mosquitoTagHolderAddr &&
      sameTagAddress(this.mosquitoTagHolderAddr, addr)
    ) {
      this.clearHolderMosquito();
    }
    if (
      this.mosquitoTagStungAddr &&
      sameTagAddress(this.mosquitoTagStungAddr, addr)
    ) {
      this.clearStungHalo();
    }
  }

  private clearMosquitoTagVisuals(): void {
    for (const addr of [...this.mosquitoTagParticipantMarkers.keys()]) {
      this.removeParticipantMarker(addr);
    }
    this.clearHolderMosquito();
    this.clearStungHalo();
    this.clearBoostPads();
    this.mosquitoTagHolderTex?.dispose();
    this.mosquitoTagHolderTex = null;
    this.mosquitoTagStungTex?.dispose();
    this.mosquitoTagStungTex = null;
    this.mosquitoTagSnap = null;
  }

  private stampMosquitoTagOnAvatar(g: THREE.Group, address: string): void {
    const snap = this.mosquitoTagSnap;
    const calling =
      MOSQUITO_TAG_ENABLED_CLIENT &&
      snap?.phase === "calling" &&
      snap.caller != null &&
      sameTagAddress(snap.caller, address);
    g.userData["tagCallOpen"] = calling;
    this.syncMosquitoTagOverheadFor(g, address);
    this.syncStungHaloFor(g, address);
  }

  private syncMosquitoTagOverheadFor(g: THREE.Group, address: string): void {
    const snap = this.mosquitoTagSnap;
    const hideBubbles = this.streamBubblesHidden || !MOSQUITO_TAG_ENABLED_CLIENT;
    const inRound =
      snap?.phase === "countdown" || snap?.phase === "playing";
    const isParticipant =
      !!snap && listHasTagAddress(snap.participants, address);
    if (hideBubbles || !inRound || !isParticipant) {
      this.removeParticipantMarker(address);
    } else {
      let marker = this.mosquitoTagParticipantMarkers.get(address);
      if (!marker) {
        marker = makeAttentionMarkerGroup(TAG_PARTICIPANT_MARKER_COLOR);
        marker.name = "tagParticipantMarker";
        marker.userData["skipBlockPickAndBounds"] = true;
        marker.userData["tagParticipantMarker"] = true;
        marker.traverse((obj: THREE.Object3D) => {
          obj.userData["skipBlockPickAndBounds"] = true;
          if (obj instanceof THREE.Mesh) obj.raycast = () => {};
        });
        g.add(marker);
        this.mosquitoTagParticipantMarkers.set(address, marker);
      } else if (marker.parent !== g) {
        marker.removeFromParent();
        g.add(marker);
      }
      this.layoutParticipantMarker(marker);
    }

    const isHolder =
      snap?.phase === "playing" &&
      snap.holder != null &&
      sameTagAddress(snap.holder, address);
    if (hideBubbles || !isHolder) {
      if (
        this.mosquitoTagHolderAddr &&
        sameTagAddress(this.mosquitoTagHolderAddr, address)
      ) {
        this.clearHolderMosquito();
      }
    } else {
      if (
        this.mosquitoTagHolderSprite &&
        this.mosquitoTagHolderAddr &&
        !sameTagAddress(this.mosquitoTagHolderAddr, address)
      ) {
        this.clearHolderMosquito();
      }
      if (!this.mosquitoTagHolderSprite) {
        this.mosquitoTagHolderSprite = this.attachMosquitoTagSprite(
          g,
          this.mosquitoTagHolderTexture(),
          7
        );
        this.mosquitoTagHolderAddr = address;
      } else if (this.mosquitoTagHolderSprite.parent !== g) {
        this.mosquitoTagHolderSprite.removeFromParent();
        g.add(this.mosquitoTagHolderSprite);
        this.mosquitoTagHolderAddr = address;
      }
      this.layoutHolderMosquito(this.mosquitoTagHolderSprite);
    }
  }

  private syncMosquitoTagBoostPads(): void {
    const snap = this.mosquitoTagSnap;
    const show =
      MOSQUITO_TAG_ENABLED_CLIENT &&
      !this.streamBubblesHidden &&
      snap?.phase === "playing";
    if (!show) {
      this.clearBoostPads();
      return;
    }
    const wanted = new Set<string>();
    for (const pad of snap.boostPads) {
      const key = `${pad.x},${pad.z}`;
      wanted.add(key);
      let mesh = this.mosquitoTagBoostPads.get(key);
      if (!mesh) {
        mesh = this.createPortalPillarMesh(pad.x, pad.z, {
          dim: pad.cooling,
          pillarColorRgb: TAG_BOOST_PAD_COLOR,
        });
        mesh.userData["skipBlockPickAndBounds"] = true;
        mesh.raycast = () => {};
        this.scene.add(mesh);
        this.mosquitoTagBoostPads.set(key, mesh);
      }
      mesh.userData["tagPadCooling"] = pad.cooling;
      const mat = mesh.material as THREE.ShaderMaterial;
      if (mat.uniforms?.uColor?.value instanceof THREE.Color) {
        mat.uniforms.uColor.value.setHex(TAG_BOOST_PAD_COLOR);
      }
      const dimMul = pad.cooling ? 0.35 : 1;
      if (mat.uniforms?.uAlphaBottom) {
        mat.uniforms.uAlphaBottom.value =
          TERRAIN_TILE_DOOR_MARKER_ALPHA_BOTTOM * dimMul;
      }
      if (mat.uniforms?.uAlphaTop) {
        mat.uniforms.uAlphaTop.value =
          TERRAIN_TILE_DOOR_MARKER_ALPHA_TOP * (pad.cooling ? 0.45 : 1);
      }
    }
    for (const [key, mesh] of [...this.mosquitoTagBoostPads]) {
      if (wanted.has(key)) continue;
      mesh.removeFromParent();
      mesh.geometry.dispose();
      if (mesh.material instanceof THREE.Material) mesh.material.dispose();
      this.mosquitoTagBoostPads.delete(key);
    }
  }

  private pulseMosquitoBoostPads(): void {
    if (this.mosquitoTagBoostPads.size === 0) return;
    const pulse = Math.sin(this.doorPulseTime * 3.2) * 0.5 + 0.5;
    for (const [, mesh] of this.mosquitoTagBoostPads) {
      const mat = mesh.material as THREE.ShaderMaterial;
      const cooling = mesh.userData["tagPadCooling"] === true;
      const base = cooling ? 0.28 : 0.9;
      const amp = cooling ? 0.08 : 0.22;
      if (mat.uniforms?.uAlphaBottom) {
        mat.uniforms.uAlphaBottom.value = base + pulse * amp;
      }
    }
  }

  private isStungPulseActive(address: string): boolean {
    return stungPulseActive(
      this.mosquitoTagSnap,
      address,
      performance.now() - this.mosquitoTagSnapRecvAt
    );
  }

  private mosquitoTagStungHaloTexture(): THREE.CanvasTexture {
    if (this.mosquitoTagStungTex) return this.mosquitoTagStungTex;
    const size = 128;
    this.mosquitoTagStungTex = this.mosquitoTagCanvasTexture(size, size, (ctx) => {
      const g = ctx.createRadialGradient(
        size / 2,
        size / 2,
        10,
        size / 2,
        size / 2,
        size / 2
      );
      g.addColorStop(0, "rgba(255, 48, 48, 0.95)");
      g.addColorStop(0.38, "rgba(255, 42, 42, 0.55)");
      g.addColorStop(0.72, "rgba(180, 0, 0, 0.18)");
      g.addColorStop(1, "rgba(180, 0, 0, 0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    });
    return this.mosquitoTagStungTex;
  }

  private layoutStungHalo(sprite: THREE.Sprite, pulse = 0.5): void {
    const d = this.avatarIdenticonWorldDiameter();
    const mul = 1.28 + pulse * 0.28;
    sprite.scale.set(d * mul, d * mul, 1);
    sprite.position.set(0, d / 2, 0);
  }

  private clearIdenticonStungTint(g: THREE.Group): void {
    const identicon = g.userData.identiconMesh as THREE.Sprite | undefined;
    if (!identicon) return;
    const mat = identicon.material as THREE.SpriteMaterial;
    mat.color.setHex(mat.map ? 0xffffff : 0x8899aa);
  }

  private clearStungHalo(): void {
    const sprite = this.mosquitoTagStungSprite;
    const addr = this.mosquitoTagStungAddr;
    if (sprite) {
      const parent = sprite.parent;
      if (parent instanceof THREE.Group) this.clearIdenticonStungTint(parent);
      sprite.removeFromParent();
      const sm = sprite.material as THREE.SpriteMaterial;
      sm.map = null;
      sm.dispose();
    }
    this.mosquitoTagStungSprite = null;
    this.mosquitoTagStungAddr = null;
    if (addr) {
      const g = this.avatarGroupForAddress(addr);
      if (g) this.clearIdenticonStungTint(g);
    }
  }

  private syncStungHaloFor(g: THREE.Group, address: string): void {
    if (!MOSQUITO_TAG_ENABLED_CLIENT || !this.isStungPulseActive(address)) {
      if (
        this.mosquitoTagStungAddr &&
        sameTagAddress(this.mosquitoTagStungAddr, address)
      ) {
        this.clearStungHalo();
      }
      return;
    }
    if (
      this.mosquitoTagStungSprite &&
      this.mosquitoTagStungAddr &&
      !sameTagAddress(this.mosquitoTagStungAddr, address)
    ) {
      this.clearStungHalo();
    }
    if (!this.mosquitoTagStungSprite) {
      this.mosquitoTagStungSprite = this.attachMosquitoTagSprite(
        g,
        this.mosquitoTagStungHaloTexture(),
        1
      );
      this.mosquitoTagStungSprite.userData["tagStungHalo"] = true;
      const haloMat = this.mosquitoTagStungSprite.material as THREE.SpriteMaterial;
      haloMat.blending = THREE.AdditiveBlending;
      this.mosquitoTagStungAddr = address;
    } else if (this.mosquitoTagStungSprite.parent !== g) {
      this.mosquitoTagStungSprite.removeFromParent();
      g.add(this.mosquitoTagStungSprite);
      this.mosquitoTagStungAddr = address;
    }
    this.pulseMosquitoStungHalo();
  }

  private pulseMosquitoStungHalo(): void {
    const sprite = this.mosquitoTagStungSprite;
    const addr = this.mosquitoTagStungAddr;
    if (!sprite || !addr) return;
    if (!this.isStungPulseActive(addr)) {
      this.clearStungHalo();
      return;
    }
    const pulse = Math.sin(this.doorPulseTime * 4.4) * 0.5 + 0.5;
    this.layoutStungHalo(sprite, pulse);
    const sm = sprite.material as THREE.SpriteMaterial;
    sm.color.setHex(TAG_STUNG_HALO_COLOR);
    sm.opacity = 0.38 + pulse * 0.52;
    sm.transparent = true;
    const g =
      sprite.parent instanceof THREE.Group
        ? sprite.parent
        : this.avatarGroupForAddress(addr);
    const identicon = g?.userData.identiconMesh as THREE.Sprite | undefined;
    if (identicon) {
      const mat = identicon.material as THREE.SpriteMaterial;
      const cool = 0.22 + (1 - pulse) * 0.45;
      mat.color.setRGB(1, cool, cool);
    }
  }

  private syncMosquitoTagVisuals(): void {
    if (this.selfMesh) {
      const addr = String(this.selfMesh.userData.address ?? this.selfAddress);
      this.stampMosquitoTagOnAvatar(this.selfMesh, addr);
    }
    for (const [addr, g] of this.others) {
      this.stampMosquitoTagOnAvatar(g, addr);
    }
    const live = new Set<string>();
    if (this.selfMesh) live.add(this.compactWalletKey(this.selfAddress));
    for (const addr of this.others.keys()) live.add(this.compactWalletKey(addr));
    for (const addr of [...this.mosquitoTagParticipantMarkers.keys()]) {
      if (!live.has(this.compactWalletKey(addr))) this.removeParticipantMarker(addr);
    }
    if (
      this.mosquitoTagStungAddr &&
      !live.has(this.compactWalletKey(this.mosquitoTagStungAddr))
    ) {
      this.clearStungHalo();
    }
    this.syncMosquitoTagBoostPads();
  }

  private refreshAllTypingIndicatorLayouts(): void {
    for (const [addr, entry] of this.typingIndicatorByAddress) {
      const g =
        addr === this.selfAddress
          ? this.selfMesh
          : this.others.get(addr) ?? null;
      if (!g) continue;
      this.layoutTypingSprite(g, entry);
    }
  }

  private updateTypingIndicatorAnimation(): void {
    const step = Math.floor(performance.now() / 380) % 3;
    for (const [addr, entry] of this.typingIndicatorByAddress) {
      const g =
        addr === this.selfAddress
          ? this.selfMesh
          : this.others.get(addr) ?? null;
      if (!g) {
        this.removeTypingIndicator(addr);
        continue;
      }
      if (entry.lastAnimStep !== step) {
        entry.lastAnimStep = step;
        drawTypingDotsToCanvas(entry, step);
      }
      this.layoutTypingSprite(g, entry);
    }
  }

  private replaceAvatarNameLabel(
    g: THREE.Group,
    displayName: string,
    away: boolean,
    nameplatePreset?: string | null,
    playerLevel?: number | null,
    membership?: PlayerState["membership"]
  ): void {
    const oldSprite = g.userData.nameSprite as THREE.Sprite | undefined;
    const oldTex = g.userData.nameTexture as THREE.CanvasTexture | undefined;
    if (oldSprite) {
      g.remove(oldSprite);
      const sm = oldSprite.material as THREE.SpriteMaterial;
      sm.map = null;
      sm.dispose();
    }
    if (oldTex) {
      oldTex.dispose();
    }
    const { sprite: nameSprite, texture: nameTex } = createNameLabelSprite(
      displayName,
      {
        away,
        borderColor: nameplateColorForPreset(nameplatePreset) ?? undefined,
        nameplatePreset,
        playerLevel,
        membership,
      }
    );
    g.userData.nameSprite = nameSprite;
    g.userData.nameTexture = nameTex;
    g.add(nameSprite);
  }

  private syncAvatarNameLabelFromState(g: THREE.Group, p: PlayerState): void {
    const away = Boolean(p.nimSendAway);
    const name =
      (p.displayName && String(p.displayName).trim()) ||
      walletDisplayName(p.address);
    const invisible = Boolean(p.adminInvisible);
    const frozen = Boolean(p.frozen);
    const labelName = formatAvatarNameLabel({
      displayName: name,
      adminInvisible: invisible,
      frozen,
    });
    const state = `${away ? 1 : 0}\0${labelName}\0${p.cosmeticNameplate ?? ""}\0${invisible ? 1 : 0}\0${frozen ? 1 : 0}\0${p.playerLevel ?? ""}\0${p.membership ?? ""}`;
    if (g.userData.nameLabelSyncState === state) {
      this.syncAdminInvisibleAvatarOpacity(g, invisible);
      return;
    }
    g.userData.nameLabelSyncState = state;
    g.userData.displayName = name;
    this.replaceAvatarNameLabel(
      g,
      labelName,
      away,
      p.cosmeticNameplate,
      p.playerLevel,
      p.membership
    );
    this.syncNameLabelScaleAndPosition(g);
    this.syncAdminInvisibleAvatarOpacity(g, invisible);
  }

  /** Admin-only cue: translucent avatar while peer (or self) is under Admin Invisibility. */
  private syncAdminInvisibleAvatarOpacity(
    g: THREE.Group,
    invisible: boolean
  ): void {
    const opacity = invisible ? 0.42 : 1;
    if (g.userData.adminInvisibleOpacity === opacity) return;
    g.userData.adminInvisibleOpacity = opacity;
    g.traverse((child) => {
      if (child.userData["tagStungHalo"]) return;
      if (child instanceof THREE.Sprite) {
        const sm = child.material as THREE.SpriteMaterial;
        sm.opacity = opacity;
        sm.transparent = true;
      }
      if (child instanceof THREE.Mesh) {
        const mat = child.material as THREE.Material & { opacity?: number; transparent?: boolean };
        if (typeof mat.opacity === "number") {
          mat.opacity = opacity;
          mat.transparent = true;
        }
      }
    });
  }

  private disposeAvatarGroup(g: THREE.Group): void {
    const addr = g.userData.address as string | undefined;
    if (addr) this.removeChatBubbleEntry(addr);
    if (addr) this.removeTypingIndicator(addr);
    if (addr) this.removeMosquitoTagAvatarCues(addr);
    disposeCosmeticTrailPuffs(g);
    g.traverse((child: THREE.Object3D) => {
      if (child instanceof THREE.Mesh) {
        const mat = child.material as THREE.MeshStandardMaterial;
        if (mat.map && !isCachedIdenticonTexture(mat.map)) mat.map.dispose();
        child.geometry.dispose();
        mat.dispose();
      }
      if (child instanceof THREE.Sprite) {
        const sm = child.material as THREE.SpriteMaterial;
        if (sm.map && !isCachedIdenticonTexture(sm.map)) sm.map.dispose();
        sm.dispose();
      }
    });
  }

  private makeAvatar(
    address: string,
    displayName?: string,
    withNameLabel = true
  ): THREE.Group {
    const g = new THREE.Group();
    g.userData.address = address;
    g.userData.displayName = displayName ?? "";
    const d = this.avatarIdenticonWorldDiameter();
    const mat = new THREE.SpriteMaterial({
      color: 0x8899aa,
      transparent: true,
      depthTest: true,
      /**
       * Keep depthWrite off: Sprite depth is not reliable vs tilted meshes and can erase
       * billboards near the avatar. Billboards use depthWrite + lower renderOrder so they
       * draw first; the identicon then depth-tests correctly against the plane.
       */
      depthWrite: false,
    });
    const body = new THREE.Sprite(mat);
    /** After billboards (see billboardVisual mesh renderOrder) so plane depth is in the buffer. */
    body.renderOrder = 2;
    body.scale.set(d, d, 1);
    body.position.y = d / 2;
    body.rotation.copy(this.getIdenticonEuler());
    g.userData.identiconMesh = body;
    g.add(body);
    // Usables (disco ball, rain…) draw around the player, not just behind the identicon.
    attachAvatarDepthOccluder(body);

    const applyIdenticonTexture = (tex: THREE.CanvasTexture): void => {
      if (g.userData["address"] !== address) return;
      mat.map = tex;
      mat.color.setHex(0xffffff);
      mat.needsUpdate = true;
      this.requestRender();
      if (this.wardrobeAvatarPreviewPort?.avatarGroup === g) {
        this.renderWardrobeAvatarPreview();
      }
    };

    const loading = loadIdenticonTexture(address, mat);
    const cached = peekIdenticonTexture(address);
    if (cached) {
      applyIdenticonTexture(cached);
    } else {
      void loading
        .then((tex) => {
          if (g.userData["address"] !== address) return;
          applyIdenticonTexture(tex);
        })
        .catch(() => {
          /* Invalid / non-wallet ids (e.g. server NPCs) keep the placeholder material. */
        });
    }

    if (!withNameLabel) return g;
    const label = displayName || walletDisplayName(address);
    const { sprite: nameSprite, texture: nameTex } = createNameLabelSprite(
      label,
      { away: false }
    );
    g.userData.nameSprite = nameSprite;
    g.userData.nameTexture = nameTex;
    g.add(nameSprite);
    this.syncNameLabelScaleAndPosition(g);
    return g;
  }

  private disposeInspectorPreviewSubtree(root: THREE.Object3D): void {
    root.traverse((child: THREE.Object3D) => {
      if (child instanceof THREE.Mesh || child instanceof THREE.Points) {
        child.geometry.dispose();
        const m = child.material;
        if (Array.isArray(m)) {
          for (const mm of m) m.dispose();
        } else {
          (m as THREE.Material).dispose();
        }
      }
    });
  }

  private disposeInspectorPreviewBlockChildren(
    port: InspectorTilePreviewPort
  ): void {
    while (port.blockSlot.children.length > 0) {
      const c = port.blockSlot.children[0]!;
      port.blockSlot.remove(c);
      this.disposeInspectorPreviewSubtree(c);
    }
  }

  private resetInspectorPreviewBlockSlot(port: InspectorTilePreviewPort): void {
    this.disposeInspectorPreviewBlockChildren(port);
    port.lastSig = "";
  }

  /** Swap a preview canvas for a fresh element so a new WebGL context can bind. */
  private recycleInspectorPreviewCanvas(
    canvas: HTMLCanvasElement
  ): HTMLCanvasElement {
    const fresh = document.createElement("canvas");
    if (canvas.id) fresh.id = canvas.id;
    fresh.className = canvas.className;
    fresh.width = canvas.width;
    fresh.height = canvas.height;
    const ariaHidden = canvas.getAttribute("aria-hidden");
    if (ariaHidden != null) fresh.setAttribute("aria-hidden", ariaHidden);
    const ariaLabel = canvas.getAttribute("aria-label");
    if (ariaLabel != null) fresh.setAttribute("aria-label", ariaLabel);
    canvas.replaceWith(fresh);
    return fresh;
  }

  private disposeInspectorTilePreviewPort(port: InspectorTilePreviewPort): void {
    port.resizeObserver.disconnect();
    this.resetInspectorPreviewBlockSlot(port);
    port.renderer.dispose();
    // Release the WebGL context (not just GPU resources) so rebinding preview
    // canvases does not leak contexts toward the browser's per-page limit.
    if (typeof port.renderer.forceContextLoss === "function") {
      port.renderer.forceContextLoss();
    }
    port.scene.clear();
    // forceContextLoss leaves the canvas unusable until it is replaced; the slot
    // stays in the dock so the next bind must get a fresh surface.
    this.recycleInspectorPreviewCanvas(port.canvas);
  }

  private inspectorTilePreviewSignature(meta: BlockStyleProps): string {
    const rot = cubeRotationForPlainCube(
      {
        hex: meta.hex,
        pyramid: meta.pyramid,
        sphere: meta.sphere,
        ramp: meta.ramp,
      },
      meta
    );
    return `${meta.half}|${meta.quarter}|${meta.hex}|${meta.pyramid}|${meta.pyramidBaseScale ?? 1}|${meta.hexRadiusScale ?? 1}|${meta.sphere}|${meta.sphereRadiusScale ?? 1}|${meta.ramp}|${meta.rampDir}|${rot.cubeRotX}|${rot.cubeRotY}|${rot.cubeRotZ}|${meta.colorRgb}|${Boolean(meta.claimable)}|${meta.active ? 1 : 0}|${JSON.stringify(meta.gate ?? null)}|${this.blockVisualScale}|${this.floorTileQuadSize}`;
  }

  private applyInspectorPreviewFloorPortalGlow(
    port: InspectorTilePreviewPort,
    portalGlow: boolean
  ): void {
    const mat = port.floor.material;
    if (!(mat instanceof THREE.MeshStandardMaterial)) return;
    if (portalGlow) {
      mat.color.setHex(TERRAIN_TILE_DOOR_COLOR);
      mat.roughness = 0.3;
      mat.metalness = 0.5;
      mat.emissive.setHex(TERRAIN_TILE_DOOR_EMISSIVE);
      mat.emissiveIntensity = TERRAIN_TILE_DOOR_EMISSIVE_INTENSITY;
    } else {
      mat.color.setHex(TERRAIN_TILE_CORE_COLOR);
      mat.roughness = 0.9;
      mat.metalness = 0.05;
      mat.emissive.setHex(0x000000);
      mat.emissiveIntensity = 0;
    }
  }

  /** Centers a billboard mesh on the inspector ortho look-at (default y = 0.1). */
  private centerBillboardRootInPreviewFrame(
    root: THREE.Group,
    scale: number,
    lookY = 0.1
  ): void {
    if (Math.abs(scale - 1) > 1e-6) {
      root.scale.setScalar(scale);
    }
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const center = new THREE.Vector3();
    box.getCenter(center);
    root.position.x -= center.x;
    root.position.y -= center.y - lookY;
    root.position.z -= center.z;
  }

  /**
   * Scale and center a design/prefab preview group so the full footprint and stack
   * height fit inside the orthographic inspector / dock thumbnail frame.
   */
  private fitDesignPreviewRootInInspectorFrame(root: THREE.Group): void {
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    if (box.isEmpty()) return;
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    const maxDim = Math.max(size.x, size.y, size.z, 1e-6);
    const margin = 0.84;
    const viewDiameter =
      (INSPECTOR_PREVIEW_HALF_V * 2 * margin) / INSPECTOR_PREVIEW_SCENE_SCALE;
    const fitScale = Math.min(1, viewDiameter / maxDim);
    if (fitScale < 1 - 1e-6) {
      root.scale.multiplyScalar(fitScale);
    }
    root.updateMatrixWorld(true);
    box.setFromObject(root);
    box.getCenter(center);
    root.position.x -= center.x;
    root.position.y -= center.y;
    root.position.z -= center.z;
  }

  private prepareInspectorBillboardPreviewRoot(
    root: THREE.Group,
    port: InspectorTilePreviewPort,
    scale = INSPECTOR_BILLBOARD_PREVIEW_SCALE
  ): void {
    this.centerBillboardRootInPreviewFrame(root, scale);
    port.floor.visible = false;
  }

  private inspectorBillboardPreviewSignature(
    orientation: "horizontal" | "vertical",
    yawSteps: number,
    texture: THREE.Texture,
    slot: "placement" | "selection",
    billboardId?: string
  ): string {
    const idPart = billboardId ? `|${billboardId}` : "";
    return `bb_${slot}|${orientation}|${yawSteps}|${texture.uuid}${idPart}|${this.blockVisualScale}|${this.floorTileQuadSize}`;
  }

  private mountInspectorBillboardPreview(
    port: InspectorTilePreviewPort,
    spec: {
      orientation: "horizontal" | "vertical";
      yawSteps: number;
      billboardKind?: string;
    },
    texture: THREE.Texture,
    scale = INSPECTOR_BILLBOARD_PREVIEW_SCALE
  ): void {
    port.blockSlot.position.set(0, 0, 0);
    const root = createBillboardRoot(
      {
        anchorX: 0,
        anchorZ: 0,
        orientation: spec.orientation,
        yawSteps: spec.yawSteps,
        billboardKind: spec.billboardKind,
      },
      BLOCK_SIZE,
      texture
    );
    this.prepareInspectorBillboardPreviewRoot(root, port, scale);
    port.blockSlot.add(root);
  }

  private billboardTextureForInspectorPreview(id: string): THREE.Texture {
    const root = this.billboardRoots.get(id);
    const mesh = root?.userData["billboardMesh"] as THREE.Mesh | undefined;
    const map = (mesh?.material as THREE.MeshBasicMaterial | undefined)?.map;
    if (map) return map;
    return this.billboardPreviewPlaceholderTex;
  }

  private refreshInspectorBillboardSelectionPreviewIfNeeded(
    billboardId: string
  ): void {
    if (
      this.inspectorSelectionBillboardId !== billboardId ||
      !this.inspectorSelectionPort
    ) {
      return;
    }
    this.inspectorSelectionPort.lastSig = "";
    this.renderInspectorTilePreview("selection");
  }

  private applyInspectorPreviewFrustum(
    camera: THREE.OrthographicCamera,
    rw: number,
    rh: number
  ): void {
    const asp = Math.max(0.2, rw / Math.max(1, rh));
    const halfV = INSPECTOR_PREVIEW_HALF_V;
    const halfH = halfV * asp;
    camera.left = -halfH;
    camera.right = halfH;
    camera.top = halfV;
    camera.bottom = -halfV;
    camera.updateProjectionMatrix();
  }

  private renderInspectorTilePreview(slot: "placement" | "selection"): void {
    const port =
      slot === "placement"
        ? this.inspectorPlacementPort
        : this.inspectorSelectionPort;
    if (!port) return;
    port.floor.visible = true;
    if (
      slot === "selection" &&
      this.inspectorSelectionSpecialDockKind === "teleporter"
    ) {
      const pending = this.inspectorSelectionTeleporterPending;
      const tRef = this.inspectorSelectionTeleporterTileRef;
      const placed =
        tRef !== null
          ? this.getPlacedAt(tRef.x, tRef.z, tRef.y)
          : null;
      const blockSig = placed
        ? `${this.inspectorTilePreviewSignature(placed)}|${resolveTeleporterPillarColorRgb(placed)}|${this.teleporterSelectionPreviewColorRgb ?? ""}`
        : "none";
      const sig = `tp_sel|${pending ? "off" : "on"}|${
        tRef !== null ? `${tRef.x},${tRef.z},${tRef.y}|` : ""
      }${blockSig}|${this.blockVisualScale}|${this.floorTileQuadSize}`;
      if (port.lastSig !== sig) {
        port.lastSig = sig;
        this.resetInspectorPreviewBlockSlot(port);
        this.applyInspectorPreviewFloorPortalGlow(port, !pending);
        port.blockSlot.position.set(0, 0, 0);
        const pillarColor =
          this.teleporterSelectionPreviewColorRgb ??
          (placed
            ? resolveTeleporterPillarColorRgb(placed)
            : TELEPORTER_DEFAULT_PILLAR_COLOR_RGB);
        port.blockSlot.add(
          this.createPortalPillarMesh(0, 0, {
            dim: pending,
            pillarColorRgb: pillarColor,
          })
        );
      }
      const r = port.canvas.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return;
      const rw = Math.max(1, Math.floor(r.width));
      const rh = Math.max(1, Math.floor(r.height));
      port.renderer.setSize(rw, rh, false);
      port.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      this.applyInspectorPreviewFrustum(port.camera, rw, rh);
      port.renderer.render(port.scene, port.camera);
      return;
    }
    if (
      slot === "selection" &&
      this.inspectorSelectionSpecialDockKind === "billboard"
    ) {
      const id = this.inspectorSelectionBillboardId;
      const spec = id ? this.billboardSpecs.get(id) : undefined;
      if (!id || !spec) {
        this.resetInspectorPreviewBlockSlot(port);
      } else {
        const tex = this.billboardTextureForInspectorPreview(id);
        const sig = this.inspectorBillboardPreviewSignature(
          spec.orientation,
          spec.yawSteps,
          tex,
          "selection",
          id
        );
        if (port.lastSig !== sig) {
          port.lastSig = sig;
          this.resetInspectorPreviewBlockSlot(port);
          this.applyInspectorPreviewFloorPortalGlow(port, false);
          this.mountInspectorBillboardPreview(
            port,
            {
              orientation: spec.orientation,
              yawSteps: spec.yawSteps,
              billboardKind: spec.billboardKind,
            },
            tex
          );
        }
      }
      const rBb = port.canvas.getBoundingClientRect();
      if (rBb.width < 2 || rBb.height < 2) return;
      const rwBb = Math.max(1, Math.floor(rBb.width));
      const rhBb = Math.max(1, Math.floor(rBb.height));
      port.renderer.setSize(rwBb, rhBb, false);
      port.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      this.applyInspectorPreviewFrustum(port.camera, rwBb, rhBb);
      port.renderer.render(port.scene, port.camera);
      return;
    }
    if (
      slot === "selection" &&
      this.inspectorSelectionSpecialDockKind === "attention-marker"
    ) {
      const am = this.inspectorAttentionMarkerPreview;
      const colorRgb = am?.colorRgb ?? this.placementColorRgb;
      const hoverHeight = am?.hoverHeight ?? 1;
      const sizePercent = am?.sizePercent ?? 100;
      const sig = `am_sel|${hoverHeight}|${sizePercent}|${colorRgb}|${this.floorTileQuadSize}`;
      if (port.lastSig !== sig) {
        port.lastSig = sig;
        this.resetInspectorPreviewBlockSlot(port);
        this.applyInspectorPreviewFloorPortalGlow(port, false);
        this.mountInspectorAttentionMarkerPreview(
          port,
          colorRgb,
          hoverHeight,
          sizePercent
        );
      }
      const rAm = port.canvas.getBoundingClientRect();
      if (rAm.width < 2 || rAm.height < 2) return;
      const rwAm = Math.max(1, Math.floor(rAm.width));
      const rhAm = Math.max(1, Math.floor(rAm.height));
      port.renderer.setSize(rwAm, rhAm, false);
      port.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      this.applyInspectorPreviewFrustum(port.camera, rwAm, rhAm);
      port.renderer.render(port.scene, port.camera);
      return;
    }
    if (
      slot === "placement" &&
      this.inspectorPlacementPreviewKind === "billboard"
    ) {
      const d = this.billboardPlacementDraft;
      const tex = this.billboardPreviewPlaceholderTex;
      const sig = this.inspectorBillboardPreviewSignature(
        d.orientation,
        d.yawSteps,
        tex,
        "placement"
      );
      if (port.lastSig !== sig) {
        port.lastSig = sig;
        this.resetInspectorPreviewBlockSlot(port);
        this.applyInspectorPreviewFloorPortalGlow(port, false);
        this.mountInspectorBillboardPreview(
          port,
          { orientation: d.orientation, yawSteps: d.yawSteps },
          tex
        );
      }
      const rPlBb = port.canvas.getBoundingClientRect();
      if (rPlBb.width < 2 || rPlBb.height < 2) return;
      const rwPlBb = Math.max(1, Math.floor(rPlBb.width));
      const rhPlBb = Math.max(1, Math.floor(rPlBb.height));
      port.renderer.setSize(rwPlBb, rhPlBb, false);
      port.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      this.applyInspectorPreviewFrustum(port.camera, rwPlBb, rhPlBb);
      port.renderer.render(port.scene, port.camera);
      return;
    }
    if (
      slot === "placement" &&
      this.inspectorPlacementPreviewKind !== "block"
    ) {
      const tool = this.inspectorPlacementPreviewKind;
      const sig = this.dockStripToolThumbnailSignature(tool);
      if (port.lastSig !== sig) {
        port.lastSig = sig;
        this.resetInspectorPreviewBlockSlot(port);
        this.applyInspectorPreviewFloorPortalGlow(port, tool === "teleporter");
        this.renderDockStripToolIntoBakePort(port, tool);
      }
      const rPl = port.canvas.getBoundingClientRect();
      if (rPl.width < 2 || rPl.height < 2) return;
      const rwPl = Math.max(1, Math.floor(rPl.width));
      const rhPl = Math.max(1, Math.floor(rPl.height));
      port.renderer.setSize(rwPl, rhPl, false);
      port.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      this.applyInspectorPreviewFrustum(port.camera, rwPl, rhPl);
      port.renderer.render(port.scene, port.camera);
      return;
    }
    const meta =
      slot === "placement"
        ? this.placementPreviewMetaForNewBlock()
        : this.inspectorSelectionObstacle === null
          ? null
          : ({
              passable: this.inspectorSelectionObstacle.passable,
              half: this.inspectorSelectionObstacle.half,
              quarter: this.inspectorSelectionObstacle.quarter,
              hex: this.inspectorSelectionObstacle.hex,
              pyramid: this.inspectorSelectionObstacle.pyramid,
              pyramidBaseScale: this.inspectorSelectionObstacle.pyramidBaseScale,
              hexRadiusScale: this.inspectorSelectionObstacle.hexRadiusScale,
              sphere: this.inspectorSelectionObstacle.sphere,
              sphereRadiusScale:
                this.inspectorSelectionObstacle.sphereRadiusScale,
              ramp: this.inspectorSelectionObstacle.ramp,
              rampDir: this.inspectorSelectionObstacle.rampDir,
              ...cubeRotationForPlainCube(
                {
                  hex: this.inspectorSelectionObstacle.hex,
                  pyramid: this.inspectorSelectionObstacle.pyramid,
                  sphere: this.inspectorSelectionObstacle.sphere,
                  ramp: this.inspectorSelectionObstacle.ramp,
                },
                this.inspectorSelectionObstacle
              ),
              colorRgb: this.inspectorSelectionObstacle.colorRgb,
              ...(this.inspectorSelectionObstacle.claimable
                ? {
                    claimable: true,
                    active: this.inspectorSelectionObstacle.active,
                  }
                : {}),
              ...(this.inspectorSelectionObstacle.gate
                ? { gate: this.inspectorSelectionObstacle.gate }
                : {}),
              ...(this.inspectorSelectionObstacle.unlockPad
                ? { unlockPad: this.inspectorSelectionObstacle.unlockPad }
                : {}),
            } as BlockStyleProps);
    if (!meta) {
      this.resetInspectorPreviewBlockSlot(port);
      const w0 = port.canvas.clientWidth || 1;
      const h0 = port.canvas.clientHeight || 1;
      port.renderer.setSize(w0, h0, false);
      port.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      this.applyInspectorPreviewFrustum(port.camera, w0, h0);
      port.renderer.render(port.scene, port.camera);
      return;
    }
    const tRef = slot === "selection" ? this.inspectorSelectionTileRef : null;
    const sig = `${
      tRef !== null ? `${tRef.x},${tRef.z},${tRef.y}|` : ""
    }${this.inspectorTilePreviewSignature(meta)}`;
    const h = this.obstacleHeight(meta);
    const vis = this.blockVisualScale;
    const yWorld = (h * vis) / 2;
    port.blockSlot.position.set(0, yWorld, 0);
    if (port.lastSig !== sig) {
      port.lastSig = sig;
      this.disposeInspectorPreviewBlockChildren(port);
      port.blockSlot.add(
        this.makeBlockMesh(meta, {
          ghost: false,
          tileX: tRef?.x,
          tileZ: tRef?.z,
          inspectorPreview: true,
        })
      );
    }
    const r = port.canvas.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return;
    const rw = Math.max(1, Math.floor(r.width));
    const rh = Math.max(1, Math.floor(r.height));
    port.renderer.setSize(rw, rh, false);
    port.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.applyInspectorPreviewFrustum(port.camera, rw, rh);
    port.renderer.render(port.scene, port.camera);
  }

  private mountInspectorAttentionMarkerPreview(
    port: InspectorTilePreviewPort,
    colorRgb: number,
    hoverHeight: number,
    sizePercent = 100
  ): void {
    port.floor.visible = true;
    port.blockSlot.position.set(0, 0, 0);
    const group = makeAttentionMarkerGroup(
      attentionMarkerPreviewContrastRgb(colorRgb)
    );
    group.position.set(0, attentionMarkerHoverLift(hoverHeight), 0);
    // Fit the tall V into the inspector frame, then apply Size percent.
    group.scale.setScalar(0.85 * attentionMarkerScaleFromPercent(sizePercent));
    port.blockSlot.add(group);
  }

  private dockStripToolThumbnailSignature(
    tool:
      | "teleporter"
      | "gate"
      | "unlock-pad"
      | "billboard"
      | "signpost"
      | "dice"
      | "attention-marker"
  ): string {
    const lay = `${this.blockVisualScale}|${this.floorTileQuadSize}`;
    if (tool === "teleporter") return `tp|${lay}`;
    if (tool === "dice") return `dice|${lay}`;
    if (tool === "gate") {
      return `gate|${this.placementRampDir & 3}|${this.placementColorRgb}|${lay}`;
    }
    if (tool === "unlock-pad") {
      return `unlock-pad|${this.placementColorRgb}|${lay}`;
    }
    if (tool === "billboard") {
      const b = this.billboardPlacementDraft;
      return `bb|${b.orientation}|${b.yawSteps}|${DOCK_STRIP_BILLBOARD_THUMB_SCALE}|${lay}`;
    }
    if (tool === "attention-marker") {
      return `am|${this.placementColorRgb}|${lay}`;
    }
    return `sp|${this.placementPreviewStyleSignature(this.placementPreviewMetaForNewBlock())}|${lay}`;
  }

  private terrainDockThumbMetaForShape(
    shape: "cube" | "hex" | "pyramid" | "sphere" | "ramp"
  ): BlockStyleProps {
    const b = this.placementPreviewMetaForNewBlock();
    return {
      ...b,
      hex: shape === "hex",
      pyramid: shape === "pyramid",
      pyramidBaseScale: shape === "pyramid" ? b.pyramidBaseScale : 1,
      hexRadiusScale: shape === "hex" ? (b.hexRadiusScale ?? 1) : 1,
      sphere: shape === "sphere",
      sphereRadiusScale:
        shape === "sphere" ? (b.sphereRadiusScale ?? 1) : 1,
      ramp: shape === "ramp",
      rampDir: shape === "ramp" ? b.rampDir : 0,
    };
  }

  private disposeDockStripBakePort(): void {
    if (!this.dockStripBakePort) return;
    this.disposeInspectorTilePreviewPort(this.dockStripBakePort);
    this.dockStripBakePort = null;
  }

  private getOrCreateDockStripBakePort(): InspectorTilePreviewPort {
    if (this.dockStripBakePort) return this.dockStripBakePort;
    const canvas = document.createElement("canvas");
    canvas.width = DOCK_STRIP_THUMB_PX;
    canvas.height = DOCK_STRIP_THUMB_PX;
    const renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: "low-power",
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(INSPECTOR_TILE_PREVIEW_BG);
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.05, 72);
    this.applyInspectorPreviewFrustum(
      camera,
      DOCK_STRIP_THUMB_PX,
      DOCK_STRIP_THUMB_PX
    );
    const camDir = new THREE.Vector3(18, 21, 18).normalize().multiplyScalar(6.4);
    camera.position.copy(camDir);
    camera.lookAt(0, 0.1, 0);
    camera.up.copy(this.worldUp);

    const amb = new THREE.AmbientLight(0xffffff, 0.58);
    scene.add(amb);
    const dir = new THREE.DirectionalLight(0xfff5ee, 0.82);
    dir.position.set(5, 11, 7);
    scene.add(dir);

    const content = new THREE.Group();
    content.scale.setScalar(INSPECTOR_PREVIEW_SCENE_SCALE);
    scene.add(content);

    const topY = 0.01;
    const floorGeom = new THREE.BoxGeometry(1, WALKABLE_FLOOR_TILE_THICKNESS, 1);
    const floor = new THREE.Mesh(
      floorGeom,
      createWalkableFloorTileMaterials(false, false)
    );
    floor.scale.set(this.floorTileQuadSize, 1, this.floorTileQuadSize);
    floor.position.set(0, topY - WALKABLE_FLOOR_TILE_THICKNESS / 2, 0);
    content.add(floor);

    const blockSlot = new THREE.Group();
    content.add(blockSlot);

    const resizeObserver = new ResizeObserver(() => {});
    resizeObserver.observe(canvas);

    this.dockStripBakePort = {
      canvas,
      renderer,
      scene,
      camera,
      content,
      blockSlot,
      floor,
      resizeObserver,
      lastSig: "",
    };
    return this.dockStripBakePort;
  }

  /**
   * Clears `blockSlot` for a dock bake. Skips disposing shared textures used by billboards
   * and signpost hint sprites so global materials stay valid.
   */
  private clearDockStripBakeBlockSlot(port: InspectorTilePreviewPort): void {
    const neverDisposeMap = new Set<THREE.Texture>([
      this.billboardPreviewPlaceholderTex,
      this.signpostHintPlaceholderTexture,
    ]);
    if (this.signpostHintDocTexture) {
      neverDisposeMap.add(this.signpostHintDocTexture);
    }
    while (port.blockSlot.children.length > 0) {
      const c = port.blockSlot.children[0]!;
      port.blockSlot.remove(c);
      c.traverse((child: THREE.Object3D) => {
        if (
          child instanceof THREE.Mesh ||
          child instanceof THREE.Sprite ||
          child instanceof THREE.Line ||
          child instanceof THREE.LineSegments
        ) {
          const drawable = child as THREE.Mesh;
          drawable.geometry.dispose();
          const m = drawable.material;
          const mats = Array.isArray(m) ? m : [m];
          for (const mm of mats) {
            const mat = mm as THREE.Material & { map?: THREE.Texture | null };
            if (mat.map && !neverDisposeMap.has(mat.map)) {
              mat.map.dispose();
            }
            mat.dispose();
          }
        }
      });
    }
    port.lastSig = "";
  }

  private finishDockStripBakeRender(port: InspectorTilePreviewPort): void {
    const rw = DOCK_STRIP_THUMB_PX;
    const rh = DOCK_STRIP_THUMB_PX;
    port.renderer.setSize(rw, rh, false);
    port.renderer.setPixelRatio(1);
    this.applyInspectorPreviewFrustum(port.camera, rw, rh);
    port.renderer.render(port.scene, port.camera);
  }

  private renderDockStripToolIntoBakePort(
    port: InspectorTilePreviewPort,
    tool:
      | "teleporter"
      | "gate"
      | "unlock-pad"
      | "billboard"
      | "signpost"
      | "dice"
      | "attention-marker"
  ): void {
    port.floor.visible = tool !== "billboard";
    if (tool === "attention-marker") {
      this.mountInspectorAttentionMarkerPreview(
        port,
        this.inspectorAttentionMarkerPreview?.colorRgb ??
          this.placementColorRgb,
        this.inspectorAttentionMarkerPreview?.hoverHeight ?? 1,
        this.inspectorAttentionMarkerPreview?.sizePercent ?? 100
      );
      return;
    }
    if (tool === "teleporter") {
      port.blockSlot.position.set(0, 0, 0);
      port.blockSlot.add(this.createPortalPillarMesh(0, 0, { dim: true }));
      return;
    }
    if (tool === "gate") {
      const dirs: readonly [number, number][] = [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
      ];
      const [dx, dz] = dirs[this.placementRampDir & 3]!;
      const meta: BlockStyleProps = {
        passable: false,
        half: false,
        quarter: false,
        hex: false,
        pyramid: false,
        pyramidBaseScale: 1,
        hexRadiusScale: 1,
        sphere: false,
        ramp: false,
        rampDir: 0,
        colorRgb: this.placementColorRgb,
        gate: {
          adminAddress: "NQ1000000000000000000000000000000000000",
          authorizedAddresses: [],
          exitX: dx,
          exitZ: dz,
        },
      };
      const h = this.obstacleHeight(meta);
      const vis = this.blockVisualScale;
      port.blockSlot.position.set(0, (h * vis) / 2, 0);
      port.blockSlot.add(
        this.makeBlockMesh(meta, {
          ghost: false,
          tileX: 0,
          tileZ: 0,
          inspectorPreview: true,
        })
      );
      return;
    }
    if (tool === "unlock-pad") {
      const meta: BlockStyleProps = {
        passable: false,
        half: false,
        quarter: false,
        hex: false,
        pyramid: false,
        pyramidBaseScale: 1,
        hexRadiusScale: 1,
        sphere: false,
        ramp: false,
        rampDir: 0,
        colorRgb: this.placementColorRgb,
        unlockPad: {
          amountLuna: "100000",
          recipient: "",
          buttonLabel: "Unlock",
          proofMode: "payment_intent",
          instanceId: "__preview__",
        },
      };
      const h = this.obstacleHeight(meta);
      const vis = this.blockVisualScale;
      port.blockSlot.position.set(0, (h * vis) / 2, 0);
      port.blockSlot.add(
        this.makeBlockMesh(meta, {
          ghost: false,
          tileX: 0,
          tileZ: 0,
          inspectorPreview: true,
        })
      );
      return;
    }
    if (tool === "billboard") {
      const d = this.billboardPlacementDraft;
      this.mountInspectorBillboardPreview(
        port,
        { orientation: d.orientation, yawSteps: d.yawSteps },
        this.billboardPreviewPlaceholderTex,
        DOCK_STRIP_BILLBOARD_THUMB_SCALE
      );
      return;
    }
    if (tool === "dice") {
      const meta = this.diePlacementPreviewMeta();
      port.blockSlot.position.set(0, (this.obstacleHeight(meta) * this.blockVisualScale) / 2, 0);
      port.blockSlot.add(this.makeBlockMesh(meta));
      return;
    }
    const meta: BlockStyleProps = {
      ...this.signpostPlacementPreviewMeta(),
      signboardId: "__hud_thumb__",
    };
    const h = this.obstacleHeight(meta);
    const vis = this.blockVisualScale;
    port.blockSlot.position.set(0, (h * vis) / 2, 0);
    /* Model only: the floating hint icon would shrink the post in a small thumbnail. */
    const g = this.makeSignpostModelGroup(meta, false);
    port.blockSlot.add(g);
  }

  /**
   * Build HUD calls this when switching placement tools. This Game build keeps the
   * placement inspector block-only; the call must exist so HUD never throws.
   */
  setPlacementInspectorPreviewKind(
    kind:
      | "block"
      | "teleporter"
      | "gate"
      | "unlock-pad"
      | "billboard"
      | "signpost"
      | "dice"
      | "attention-marker"
  ): void {
    if (this.inspectorPlacementPreviewKind === kind) {
      if (kind === "attention-marker") {
        this.inspectorAttentionMarkerPreview = {
          hoverHeight: this.inspectorAttentionMarkerPreview?.hoverHeight ?? 1,
          sizePercent: this.inspectorAttentionMarkerPreview?.sizePercent ?? 100,
          colorRgb: this.placementColorRgb,
        };
        if (this.inspectorPlacementPort) this.inspectorPlacementPort.lastSig = "";
        this.renderInspectorTilePreview("placement");
      }
      return;
    }
    this.inspectorPlacementPreviewKind = kind;
    if (kind === "attention-marker") {
      this.inspectorAttentionMarkerPreview = {
        hoverHeight: this.inspectorAttentionMarkerPreview?.hoverHeight ?? 1,
        sizePercent: this.inspectorAttentionMarkerPreview?.sizePercent ?? 100,
        colorRgb: this.placementColorRgb,
      };
    } else if (this.inspectorSelectionSpecialDockKind !== "attention-marker") {
      this.inspectorAttentionMarkerPreview = null;
    }
    if (this.inspectorPlacementPort) {
      this.inspectorPlacementPort.lastSig = "";
      this.renderInspectorTilePreview("placement");
    }
  }

  private prefabDesignThumbnailSignature(
    designId: string,
    footprintW: number,
    footprintD: number,
    snapshot: DesignSnapshotV1,
    version?: number
  ): string {
    return `prefab|${designId}|v${version ?? 0}|${footprintW}|${footprintD}|${snapshot.obstacles.length}|${this.blockVisualScale}|fitBounds`;
  }

  private renderPrefabDesignIntoBakePort(
    port: InspectorTilePreviewPort,
    snapshot: DesignSnapshotV1,
    footprintW: number,
    footprintD: number
  ): void {
    port.floor.visible = false;
    port.blockSlot.position.set(0, 0, 0);
    const cx = (footprintW - 1) / 2;
    const cz = (footprintD - 1) / 2;
    const vis = this.blockVisualScale;
    const prefabRoot = new THREE.Group();
    for (const obs of snapshot.obstacles) {
      const yLevel = Math.max(0, Math.min(2, Math.floor(obs.y)));
      const meta = { ...obs.props } as BlockStyleProps;
      const h = this.obstacleHeight(meta);
      const mesh = this.makeBlockMesh(meta, {
        ghost: false,
        inspectorPreview: true,
      });
      mesh.position.set(
        obs.dx - cx,
        yLevel * BLOCK_SIZE + (h * vis) / 2,
        obs.dz - cz
      );
      prefabRoot.add(mesh);
    }
    this.fitDesignPreviewRootInInspectorFrame(prefabRoot);
    port.blockSlot.add(prefabRoot);
  }

  getPrefabDesignThumbnailDataUrls(
    entries: readonly {
      id: string;
      snapshot: DesignSnapshotV1;
      footprintW: number;
      footprintD: number;
      version?: number;
    }[]
  ): Map<string, string> {
    const out = new Map<string, string>();
    if (entries.length === 0) return out;
    const port = this.getOrCreateDockStripBakePort();
    for (const e of entries) {
      const sig = this.prefabDesignThumbnailSignature(
        e.id,
        e.footprintW,
        e.footprintD,
        e.snapshot,
        e.version
      );
      const cached = this.dockStripThumbByPrefabDesign.get(e.id);
      if (cached?.sig === sig) {
        out.set(e.id, cached.dataUrl);
        continue;
      }
      this.clearDockStripBakeBlockSlot(port);
      this.renderPrefabDesignIntoBakePort(
        port,
        e.snapshot,
        e.footprintW,
        e.footprintD
      );
      this.finishDockStripBakeRender(port);
      const dataUrl = port.canvas.toDataURL("image/png");
      this.dockStripThumbByPrefabDesign.set(e.id, { sig, dataUrl });
      out.set(e.id, dataUrl);
    }
    return out;
  }

  getDockStripThumbnailDataUrls(
    tools: readonly (
      | "teleporter"
      | "gate"
      | "unlock-pad"
      | "billboard"
      | "signpost"
      | "attention-marker"
    )[]
  ): Map<string, string> {
    const out = new Map<string, string>();
    const port = this.getOrCreateDockStripBakePort();
    for (const t of tools) {
      const sig = this.dockStripToolThumbnailSignature(t);
      const cached = this.dockStripThumbByTool.get(t);
      if (cached?.sig === sig) {
        out.set(t, cached.dataUrl);
        continue;
      }
      this.clearDockStripBakeBlockSlot(port);
      this.renderDockStripToolIntoBakePort(port, t);
      this.finishDockStripBakeRender(port);
      const dataUrl = port.canvas.toDataURL("image/png");
      this.dockStripThumbByTool.set(t, { sig, dataUrl });
      out.set(t, dataUrl);
    }
    return out;
  }

  getTerrainDockShapeThumbnailDataUrls(
    shapes: readonly ("cube" | "hex" | "pyramid" | "sphere" | "ramp")[]
  ): Map<string, string> {
    const out = new Map<string, string>();
    const port = this.getOrCreateDockStripBakePort();
    for (const s of shapes) {
      const meta = this.terrainDockThumbMetaForShape(s);
      const sig = `shape|${s}|${this.inspectorTilePreviewSignature(meta)}`;
      const cached = this.dockStripThumbByTerrainShape.get(s);
      if (cached?.sig === sig) {
        out.set(s, cached.dataUrl);
        continue;
      }
      this.clearDockStripBakeBlockSlot(port);
      const h = this.obstacleHeight(meta);
      const vis = this.blockVisualScale;
      port.blockSlot.position.set(0, (h * vis) / 2, 0);
      port.blockSlot.add(
        this.makeBlockMesh(meta, {
          ghost: false,
          tileX: 0,
          tileZ: 0,
          inspectorPreview: true,
        })
      );
      this.finishDockStripBakeRender(port);
      const dataUrl = port.canvas.toDataURL("image/png");
      this.dockStripThumbByTerrainShape.set(s, { sig, dataUrl });
      out.set(s, dataUrl);
    }
    return out;
  }

  getFloorDockThumbnailDataUrl(): string {
    return this.getRoomFloorToolDockThumbnailDataUrl("floor");
  }

  /**
   * WebGL bake for Floor-tab tool cards: plain floor, floor + No-Walk cue, or floor + Join Spawn ring.
   */
  getRoomFloorToolDockThumbnailDataUrl(
    tool: "floor" | "noWalk" | "spawn"
  ): string {
    const sig = `${tool}|v2|${this.floorTileQuadSize}`;
    const cached = this.dockStripThumbRoomFloorTools.get(tool);
    if (cached?.sig === sig) {
      return cached.dataUrl;
    }
    const port = this.getOrCreateDockStripBakePort();
    this.clearDockStripBakeBlockSlot(port);
    port.blockSlot.position.set(0, 0, 0);
    port.floor.visible = true;
    applyWalkableFloorTileMaterials(port.floor, false, true);
    if (tool === "noWalk") {
      this.attachDockStripNoWalkFloorOverlay(port);
    } else if (tool === "spawn") {
      this.attachDockStripJoinSpawnRingOverlay(port);
    }
    this.finishDockStripBakeRender(port);
    const dataUrl = port.canvas.toDataURL("image/png");
    this.dockStripThumbRoomFloorTools.set(tool, { sig, dataUrl });
    return dataUrl;
  }

  /** Ephemeral No-Walk Floor Cue on the bake floor (owned by `blockSlot`, disposed on clear). */
  private attachDockStripNoWalkFloorOverlay(
    port: InspectorTilePreviewPort
  ): void {
    const group = makeEphemeralNoWalkFloorCueGroup();
    group.name = "dockStripNoWalkCue";
    group.position.set(0, NO_WALK_FLOOR_CUE_Y, 0);
    port.blockSlot.add(group);
  }

  /** Ephemeral Join Spawn ring matching `roomEntrySpawnRing` in floor mode. */
  private attachDockStripJoinSpawnRingOverlay(
    port: InspectorTilePreviewPort
  ): void {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.22, 0.42, 48),
      new THREE.MeshBasicMaterial({
        color: 0x2dd4bf,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;
    ring.renderOrder = 6;
    port.blockSlot.add(ring);
  }

  clearDockStripThumbnailCache(): void {
    this.dockStripThumbByTool.clear();
    this.dockStripThumbByTerrainShape.clear();
    this.dockStripThumbByPrefabDesign.clear();
    this.dockStripThumbRoomFloorTools.clear();
    this.disposeDockStripBakePort();
  }

  /** One job per build dock thumbnail, so the caller can spread them out; a baked one costs nothing. */
  dockStripThumbnailJobs(): (() => void)[] {
    const shapes = ["cube", "hex", "pyramid", "sphere", "ramp"] as const;
    const floorTools = ["floor", "noWalk", "spawn"] as const;
    /* No signpost: its dock slot uses a drawn icon. */
    const tools = [
      "teleporter",
      "gate",
      "unlock-pad",
      "billboard",
      "attention-marker",
    ] as const;
    return [
      ...shapes.map((s) => () => void this.getTerrainDockShapeThumbnailDataUrls([s])),
      ...tools.map((t) => () => void this.getDockStripThumbnailDataUrls([t])),
      /* Last: these restyle the floor tile that the others stand on. */
      ...floorTools.map((t) => () => void this.getRoomFloorToolDockThumbnailDataUrl(t)),
    ];
  }

  /** First-person toggle (not wired in this build). */
  toggleFirstPersonView(): boolean {
    return false;
  }

  /**
   * Renders a 1×1 floor tile + block in an isolated WebGL canvas (build rail / object panel).
   * Pass `null` to release GPU resources for that slot.
   */
  bindInspectorTilePreviewCanvas(
    slot: "placement" | "selection",
    canvas: HTMLCanvasElement | null
  ): void {
    this.inspectorPreviewWaiting.get(slot)?.disconnect();
    this.inspectorPreviewWaiting.delete(slot);
    const prev =
      slot === "placement"
        ? this.inspectorPlacementPort
        : this.inspectorSelectionPort;
    if (prev) {
      this.disposeInspectorTilePreviewPort(prev);
      if (slot === "placement") this.inspectorPlacementPort = null;
      else this.inspectorSelectionPort = null;
    }
    if (!canvas) return;
    if (canvas.clientWidth < 2) {
      const waiting = new ResizeObserver(() => {
        if (canvas.clientWidth >= 2) this.bindInspectorTilePreviewCanvas(slot, canvas);
      });
      waiting.observe(canvas);
      this.inspectorPreviewWaiting.set(slot, waiting);
      return;
    }

    const renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: "low-power",
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(INSPECTOR_TILE_PREVIEW_BG);
    const cw = Math.max(1, canvas.clientWidth);
    const ch = Math.max(1, canvas.clientHeight);
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.05, 72);
    this.applyInspectorPreviewFrustum(camera, cw, ch);
    const camDir = new THREE.Vector3(18, 21, 18).normalize().multiplyScalar(6.4);
    camera.position.copy(camDir);
    camera.lookAt(0, 0.1, 0);
    camera.up.copy(this.worldUp);

    const amb = new THREE.AmbientLight(0xffffff, 0.58);
    scene.add(amb);
    const dir = new THREE.DirectionalLight(0xfff5ee, 0.82);
    dir.position.set(5, 11, 7);
    scene.add(dir);

    const content = new THREE.Group();
    content.scale.setScalar(INSPECTOR_PREVIEW_SCENE_SCALE);
    scene.add(content);

    const topY = 0.01;
    const floorGeom = new THREE.BoxGeometry(1, WALKABLE_FLOOR_TILE_THICKNESS, 1);
    const floor = new THREE.Mesh(
      floorGeom,
      createWalkableFloorTileMaterials(false, false)
    );
    floor.scale.set(this.floorTileQuadSize, 1, this.floorTileQuadSize);
    floor.position.set(0, topY - WALKABLE_FLOOR_TILE_THICKNESS / 2, 0);
    content.add(floor);

    const blockSlot = new THREE.Group();
    content.add(blockSlot);

    const port: InspectorTilePreviewPort = {
      canvas,
      renderer,
      scene,
      camera,
      content,
      blockSlot,
      floor,
      resizeObserver: new ResizeObserver(() => {
        this.renderInspectorTilePreview(slot);
      }),
      lastSig: "",
    };
    port.resizeObserver.observe(canvas);
    if (slot === "placement") this.inspectorPlacementPort = port;
    else this.inspectorSelectionPort = port;
    this.renderInspectorTilePreview(slot);
  }

  /** Re-measure and redraw after the dock preview slot becomes visible. */
  relayoutInspectorTilePreview(slot: "placement" | "selection"): void {
    const port =
      slot === "placement"
        ? this.inspectorPlacementPort
        : this.inspectorSelectionPort;
    if (port) port.lastSig = "";
    this.renderInspectorTilePreview(slot);
  }

  /** Updates the object-panel 3D preview; pass `null` when the panel closes. */
  syncInspectorSelectionTilePreview(props: ObstacleProps | null): void {
    this.inspectorSelectionSpecialDockKind = null;
    this.inspectorSelectionBillboardId = null;
    this.inspectorAttentionMarkerPreview = null;
    this.inspectorSelectionTeleporterPending = false;
    this.inspectorSelectionTeleporterTileRef = null;
    this.inspectorSelectionObstacle = props;
    if (
      props &&
      props.editorTileX !== undefined &&
      props.editorTileZ !== undefined &&
      props.editorTileY !== undefined
    ) {
      this.inspectorSelectionTileRef = {
        x: props.editorTileX,
        z: props.editorTileZ,
        y: props.editorTileY,
      };
    } else {
      this.inspectorSelectionTileRef = null;
    }
    if (this.inspectorSelectionPort) {
      this.inspectorSelectionPort.lastSig = "";
    }
    this.renderInspectorTilePreview("selection");
    if (props === null && this.inspectorPlacementPort) {
      this.inspectorPlacementPort.lastSig = "";
      this.renderInspectorTilePreview("placement");
    }
  }

  /**
   * Selection-slot preview while the teleporter destination panel is open (no block props).
   * Pending teleporters show a dim portal pillar; configured ones show the full pillar.
   */
  syncInspectorSelectionTeleporterPreview(
    opts: {
      pending: boolean;
      tileX: number;
      tileZ: number;
      tileY: number;
    } | null
  ): void {
    if (opts === null) {
      this.inspectorSelectionSpecialDockKind = null;
      this.inspectorSelectionBillboardId = null;
      this.inspectorSelectionTeleporterPending = false;
      this.inspectorSelectionTeleporterTileRef = null;
      this.teleporterSelectionPreviewColorRgb = null;
      this.inspectorSelectionObstacle = null;
      this.inspectorSelectionTileRef = null;
    } else {
      this.inspectorSelectionSpecialDockKind = "teleporter";
      this.inspectorSelectionBillboardId = null;
      this.inspectorSelectionTeleporterPending = opts.pending;
      this.inspectorSelectionTeleporterTileRef = {
        x: opts.tileX,
        z: opts.tileZ,
        y: opts.tileY,
      };
      this.inspectorSelectionObstacle = null;
      this.inspectorSelectionTileRef = {
        x: opts.tileX,
        z: opts.tileZ,
        y: opts.tileY,
      };
    }
    if (this.inspectorSelectionPort) {
      this.inspectorSelectionPort.lastSig = "";
    }
    this.renderInspectorTilePreview("selection");
  }

  /** Live pillar recolor while the teleporter hue ring is adjusted. */
  previewTeleporterPillarColorAt(
    tileX: number,
    tileZ: number,
    tileY: number,
    colorRgb: number
  ): void {
    const rgb = resolveTeleporterPillarColorRgb({
      teleporter: {},
      colorRgb,
    });
    this.teleporterSelectionPreviewColorRgb = rgb;
    const k = `${tileX},${tileZ},${tileY}`;
    const marker = this.teleporterMarkerMeshes.get(k);
    if (marker) {
      const mat = marker.material as THREE.ShaderMaterial;
      if (mat.uniforms?.uColor?.value instanceof THREE.Color) {
        mat.uniforms.uColor.value.setHex(rgb);
      }
      marker.userData.tpColorRgb = rgb;
      this.requestRender(120);
    }
    if (this.inspectorSelectionPort) {
      this.inspectorSelectionPort.lastSig = "";
    }
    this.renderInspectorTilePreview("selection");
  }

  /** Selection-slot preview for a placed billboard (no floor block props). */
  syncInspectorSelectionBillboardPreview(billboardId: string | null): void {
    if (billboardId === null) {
      this.inspectorSelectionSpecialDockKind = null;
      this.inspectorSelectionBillboardId = null;
      this.inspectorSelectionObstacle = null;
      this.inspectorSelectionTileRef = null;
    } else {
      const spec = this.billboardSpecs.get(billboardId);
      this.inspectorSelectionSpecialDockKind = "billboard";
      this.inspectorSelectionBillboardId = billboardId;
      this.inspectorAttentionMarkerPreview = null;
      this.inspectorSelectionTeleporterPending = false;
      this.inspectorSelectionTeleporterTileRef = null;
      this.inspectorSelectionObstacle = null;
      this.inspectorSelectionTileRef = spec
        ? { x: spec.anchorX, z: spec.anchorZ, y: 0 }
        : null;
    }
    if (this.inspectorSelectionPort) {
      this.inspectorSelectionPort.lastSig = "";
    }
    this.renderInspectorTilePreview("selection");
    if (billboardId === null && this.inspectorPlacementPort) {
      this.inspectorPlacementPort.lastSig = "";
      this.renderInspectorTilePreview("placement");
    }
  }

  /** Selection-slot preview for a placed Attention Marker (V glyph). */
  syncInspectorSelectionAttentionMarkerPreview(
    opts: {
      hoverHeight: number;
      sizePercent: number;
      colorRgb: number;
    } | null
  ): void {
    if (opts === null) {
      if (this.inspectorSelectionSpecialDockKind === "attention-marker") {
        this.inspectorSelectionSpecialDockKind = null;
        this.inspectorAttentionMarkerPreview = null;
        this.inspectorSelectionObstacle = null;
        this.inspectorSelectionTileRef = null;
      }
    } else {
      this.inspectorSelectionSpecialDockKind = "attention-marker";
      this.inspectorSelectionBillboardId = null;
      this.inspectorSelectionTeleporterPending = false;
      this.inspectorSelectionTeleporterTileRef = null;
      this.inspectorSelectionObstacle = null;
      this.inspectorAttentionMarkerPreview = {
        hoverHeight: Math.max(0, Math.min(3, Math.floor(opts.hoverHeight))),
        sizePercent: clampAttentionMarkerSizePercent(opts.sizePercent),
        colorRgb: (opts.colorRgb >>> 0) & 0xffffff,
      };
    }
    if (this.inspectorSelectionPort) {
      this.inspectorSelectionPort.lastSig = "";
    }
    this.renderInspectorTilePreview("selection");
  }

  /** Live update for Attention Marker placement/selection dock preview. */
  setAttentionMarkerInspectorPreview(
    opts: {
      hoverHeight: number;
      sizePercent: number;
      colorRgb: number;
    } | null
  ): void {
    if (opts === null) {
      if (this.inspectorPlacementPreviewKind === "attention-marker") {
        this.inspectorAttentionMarkerPreview = {
          hoverHeight: 1,
          sizePercent: 100,
          colorRgb: this.placementColorRgb,
        };
      } else if (this.inspectorSelectionSpecialDockKind !== "attention-marker") {
        this.inspectorAttentionMarkerPreview = null;
      }
    } else {
      this.inspectorAttentionMarkerPreview = {
        hoverHeight: Math.max(0, Math.min(3, Math.floor(opts.hoverHeight))),
        sizePercent: clampAttentionMarkerSizePercent(opts.sizePercent),
        colorRgb: (opts.colorRgb >>> 0) & 0xffffff,
      };
    }
    if (this.inspectorSelectionPort) this.inspectorSelectionPort.lastSig = "";
    if (this.inspectorPlacementPort) this.inspectorPlacementPort.lastSig = "";
    if (this.inspectorSelectionSpecialDockKind === "attention-marker") {
      this.renderInspectorTilePreview("selection");
    }
    if (this.inspectorPlacementPreviewKind === "attention-marker") {
      this.renderInspectorTilePreview("placement");
    }
  }

  private animateDoorTiles(): void {
    const pulse = Math.sin(this.doorPulseTime * 2) * 0.5 + 0.5;
    const doorIntensity = TERRAIN_TILE_DOOR_EMISSIVE_INTENSITY * (0.6 + pulse * 0.4);
    for (const mesh of this.walkableFloorVisualMeshes) {
      if (mesh.userData["floorVisualKind"] !== "portal") continue;
      const mat = mesh.material;
      if (mat instanceof THREE.MeshStandardMaterial) {
        mat.emissive.setHex(TERRAIN_TILE_DOOR_EMISSIVE);
        mat.emissiveIntensity = doorIntensity;
      }
    }
  }

  private applyWardrobePreviewFrustum(
    camera: THREE.OrthographicCamera,
    rw: number,
    rh: number
  ): void {
    const asp = Math.max(0.2, rw / Math.max(1, rh));
    const halfV = WARDROBE_PREVIEW_FRUSTUM_HALF_V;
    const halfH = halfV * asp;
    camera.left = -halfH;
    camera.right = halfH;
    camera.top = halfV;
    camera.bottom = -halfV;
    camera.updateProjectionMatrix();
  }

  private syncWardrobePreviewNameLabelScale(g: THREE.Group): void {
    const port = this.wardrobeAvatarPreviewPort;
    const nameSprite = g.userData.nameSprite as THREE.Sprite | undefined;
    if (!port || !nameSprite) return;
    const tw = nameSprite.userData.nameLabelTexW as number | undefined;
    const th = nameSprite.userData.nameLabelTexH as number | undefined;
    if (!tw || !th) return;
    nameSprite.visible = true;
    const rh = Math.max(1, port.canvas.clientHeight);
    const worldPerPx = (WARDROBE_PREVIEW_FRUSTUM_HALF_V * 2) / rh;
    let worldH = worldPerPx * NAME_LABEL_SCREEN_HEIGHT_PX;
    let worldW = worldH * (tw / th);
    const maxW = worldPerPx * NAME_LABEL_MAX_PX;
    if (worldW > maxW) {
      const s = maxW / worldW;
      worldW *= s;
      worldH *= s;
    }
    nameSprite.scale.set(worldW, worldH, 1);
    this.updateAvatarNameLabelHeight(g);
    this.layoutWardrobePreviewChatBubble(g);
  }

  private disposeWardrobePreviewChatBubble(g: THREE.Group): void {
    const entry = g.userData[WARDROBE_PREVIEW_CHAT_BUBBLE_KEY] as
      | {
          sprite: THREE.Sprite;
          tex: THREE.CanvasTexture;
        }
      | undefined;
    if (!entry) return;
    g.remove(entry.sprite);
    entry.sprite.material.dispose();
    entry.tex.dispose();
    delete g.userData[WARDROBE_PREVIEW_CHAT_BUBBLE_KEY];
    delete g.userData[WARDROBE_PREVIEW_CHAT_BUBBLE_PRESET_KEY];
  }

  private syncWardrobePreviewChatBubble(
    g: THREE.Group,
    presetId: string | null | undefined
  ): void {
    const next = presetId ?? null;
    const prev = g.userData[WARDROBE_PREVIEW_CHAT_BUBBLE_PRESET_KEY] as
      | string
      | null
      | undefined;
    if (prev === next && g.userData[WARDROBE_PREVIEW_CHAT_BUBBLE_KEY]) return;
    g.userData[WARDROBE_PREVIEW_CHAT_BUBBLE_PRESET_KEY] = next;
    this.disposeWardrobePreviewChatBubble(g);
    if (!next) return;
    const { sprite, texture, width, height } = createChatBubbleSprite("Hello!", {
      bubblePreset: next,
    });
    sprite.userData[SKIP_BLOCK_PICK_AND_BOUNDS] = true;
    sprite.raycast = (_raycaster: THREE.Raycaster, _intersects: THREE.Intersection[]) => {};
    g.add(sprite);
    g.userData[WARDROBE_PREVIEW_CHAT_BUBBLE_KEY] = {
      sprite,
      tex: texture,
      width,
      height,
    };
    this.layoutWardrobePreviewChatBubble(g);
  }

  private layoutWardrobePreviewChatBubble(g: THREE.Group): void {
    const port = this.wardrobeAvatarPreviewPort;
    const entry = g.userData[WARDROBE_PREVIEW_CHAT_BUBBLE_KEY] as
      | {
          sprite: THREE.Sprite;
          width: number;
          height: number;
        }
      | undefined;
    if (!port || !entry) return;
    const rh = Math.max(1, port.canvas.clientHeight);
    const worldPerPx = (WARDROBE_PREVIEW_FRUSTUM_HALF_V * 2) / rh;
    const targetScreenHeight = Math.max(CHAT_BUBBLE_MIN_HEIGHT_PX, entry.height);
    let worldH = worldPerPx * targetScreenHeight;
    let worldW = worldH * (entry.width / entry.height);
    const maxW = worldPerPx * CHAT_MAX_WIDTH_SCREEN_PX;
    if (worldW > maxW) worldW = maxW;
    entry.sprite.scale.set(worldW, worldH, 1);
    const avatarTop = this.avatarIdenticonWorldDiameter();
    entry.sprite.position.set(0, avatarTop + worldPerPx * 2 + worldH / 2, 0);
    entry.sprite.renderOrder = 1000;
  }

  private disposeWardrobeAvatarPreviewPort(): void {
    const port = this.wardrobeAvatarPreviewPort;
    if (!port) return;
    if (port.rafId != null) {
      cancelAnimationFrame(port.rafId);
      port.rafId = null;
    }
    if (port.onCanvasPointerDown) {
      port.canvas.removeEventListener("pointerdown", port.onCanvasPointerDown);
      port.onCanvasPointerDown = null;
    }
    port.canvas.removeAttribute("title");
    port.canvas.style.cursor = "";
    port.deployableFx?.dispose();
    port.deployableFx = null;
    port.resizeObserver.disconnect();
    this.disposeWardrobePreviewChatBubble(port.avatarGroup);
    disposeCosmeticTrailPuffs(port.avatarGroup);
    this.disposeAvatarGroup(port.avatarGroup);
    for (const tile of port.floorTiles) {
      port.rootGroup.remove(tile.mesh);
      tile.geo.dispose();
      tile.mat.dispose();
    }
    for (const g of port.blockGroups) {
      port.rootGroup.remove(g);
      disposePlacedBlockGroupContents(g);
    }
    port.renderer.dispose();
    // Release the WebGL context so short-lived previews do not leak toward the
    // browser per-page limit. forceContextLoss leaves the canvas unusable until
    // replaced - same pattern as inspector tile previews.
    if (typeof port.renderer.forceContextLoss === "function") {
      port.renderer.forceContextLoss();
    }
    this.recycleInspectorPreviewCanvas(port.canvas);
    this.wardrobeAvatarPreviewPort = null;
  }

  private wardrobePreviewFloorContext(): WardrobePreviewFloorContext {
    return {
      roomId: this.roomId,
      extraFloorKeys: this.extraFloorKeys,
      extraFloorColorByKey: this.extraFloorColorByKey,
      baseFloorColorByKey: this.baseFloorColorByKey,
      removedBaseFloorKeys: this.removedBaseFloorKeys,
      doorTileKeys: this.doorTileKeys,
    };
  }

  private snapshotWardrobePreviewSkyRgb(): number {
    return this.roomSkyColor.getHex();
  }

  private resolveWardrobePreviewAnchor(): { x: number; z: number } {
    const selfPos = this.getSelfPosition();
    return resolveWardrobePreviewAnchorTile(
      selfPos ? { x: selfPos.x, z: selfPos.z } : null,
      getRoomDefaultSpawnTile(this.roomId)
    );
  }

  private buildWardrobePreviewFloorTiles(
    rootGroup: THREE.Group,
    anchor: { x: number; z: number },
    cameraOrbitYawRad: number
  ): WardrobePreviewFloorTile[] {
    const patch = buildWardrobePreviewFloorPatch(
      anchor.x,
      anchor.z,
      this.wardrobePreviewFloorContext(),
      cameraOrbitYawRad
    );
    const q = this.floorTileQuadSize;
    const tiles: WardrobePreviewFloorTile[] = [];
    for (const cell of patch) {
      const geo = new THREE.PlaneGeometry(q, q);
      const mat = new THREE.MeshBasicMaterial({ color: cell.colorRgb });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(
        (cell.worldX - anchor.x) * q,
        WALKABLE_FLOOR_TOP_Y,
        (cell.worldZ - anchor.z) * q
      );
      rootGroup.add(mesh);
      tiles.push({ mesh, geo, mat });
    }
    return tiles;
  }

  private disposeWardrobePreviewBackdropMeshes(port: WardrobeAvatarPreviewPort): void {
    for (const tile of port.floorTiles) {
      port.rootGroup.remove(tile.mesh);
      tile.geo.dispose();
      tile.mat.dispose();
    }
    for (const g of port.blockGroups) {
      port.rootGroup.remove(g);
      disposePlacedBlockGroupContents(g);
    }
  }

  private rebuildWardrobePreviewBackdrop(port: WardrobeAvatarPreviewPort): void {
    this.disposeWardrobePreviewBackdropMeshes(port);
    const previewAnchor = this.resolveWardrobePreviewAnchor();
    port.floorTiles = this.buildWardrobePreviewFloorTiles(
      port.rootGroup,
      previewAnchor,
      port.cameraOrbitYawRad
    );
    port.blockGroups = this.buildWardrobePreviewBlockGroups(
      port.rootGroup,
      previewAnchor,
      port.cameraOrbitYawRad
    );
  }

  private buildWardrobePreviewBlockGroups(
    rootGroup: THREE.Group,
    anchor: { x: number; z: number },
    cameraOrbitYawRad: number
  ): THREE.Group[] {
    const candidates = collectWardrobePreviewBlocksInPatch(
      anchor.x,
      anchor.z,
      this.placedObjects.keys(),
      cameraOrbitYawRad
    );
    const q = this.floorTileQuadSize;
    const vis = this.blockVisualScale;
    const groups: THREE.Group[] = [];
    for (const c of candidates) {
      if (
        !shouldRenderWardrobePreviewBlock({
          worldDx: c.worldX - anchor.x,
          worldDz: c.worldZ - anchor.z,
          cameraOrbitYawRad,
        })
      ) {
        continue;
      }
      if (this.billboardFootprintFloorKeys.has(tileKey(c.worldX, c.worldZ))) {
        continue;
      }
      const metaRaw = this.placedObjects.get(c.blockKey);
      if (!metaRaw) continue;
      const meta = this.gateRepositionPlacedRenderMeta(
        c.worldX,
        c.worldZ,
        c.yLevel,
        metaRaw
      );
      const h = this.obstacleHeight(meta);
      const g = this.makeBlockMesh(meta, {
        tileX: c.worldX,
        tileZ: c.worldZ,
        floorLayer: c.yLevel,
        inspectorPreview: true,
      });
      g.position.set(
        (c.worldX - anchor.x) * q,
        c.yLevel * BLOCK_SIZE + (h * vis) / 2,
        (c.worldZ - anchor.z) * q
      );
      rootGroup.add(g);
      groups.push(g);
    }
    return groups;
  }

  private applyWardrobePreviewCameraPose(port: WardrobeAvatarPreviewPort): void {
    const lookAt = new THREE.Vector3(0, WARDROBE_PREVIEW_LOOK_AT_Y, 0);
    const offset = new THREE.Vector3(
      WARDROBE_PREVIEW_CAMERA_OFFSET,
      WARDROBE_PREVIEW_CAMERA_OFFSET,
      WARDROBE_PREVIEW_CAMERA_OFFSET
    );
    offset.applyAxisAngle(this.worldUp, port.cameraOrbitYawRad);
    port.camera.up.copy(this.worldUp);
    port.camera.position.set(lookAt.x + offset.x, lookAt.y + offset.y, lookAt.z + offset.z);
    port.camera.lookAt(lookAt);
    // Keep the persistent trail stub trailing away from the viewer at every camera corner.
    orientStaticPreviewTrail(port.avatarGroup, port.cameraOrbitYawRad);
  }

  private stopWardrobePreviewAnimationLoop(): void {
    const port = this.wardrobeAvatarPreviewPort;
    if (!port || port.rafId == null) return;
    cancelAnimationFrame(port.rafId);
    port.rafId = null;
  }

  private startWardrobePreviewAnimationLoop(): void {
    const port = this.wardrobeAvatarPreviewPort;
    if (!port || port.rafId != null) return;
    const tick = (): void => {
      if (this.wardrobeAvatarPreviewPort !== port) return;
      port.rafId = requestAnimationFrame(tick);
      const now = performance.now();
      const phase = (now - port.previewPhaseStart) * 0.0012;
      let dirty = tickCosmeticPreviewMotion(port.scene, port.avatarGroup, now, phase);
      if (dirty) this.renderWardrobeAvatarPreview();
    };
    port.rafId = requestAnimationFrame(tick);
  }

  private renderWardrobeAvatarPreview(): void {
    const port = this.wardrobeAvatarPreviewPort;
    if (!port) return;
    const rw = Math.max(1, port.canvas.clientWidth);
    const rh = Math.max(1, port.canvas.clientHeight);
    if (rw < 2 || rh < 2) return;
    this.applyWardrobePreviewFrustum(port.camera, rw, rh);
    this.applyWardrobePreviewCameraPose(port);
    port.renderer.setSize(rw, rh, false);
    this.syncWardrobePreviewNameLabelScale(port.avatarGroup);
    port.renderer.render(port.scene, port.camera);
  }

  private applyWardrobePreviewCosmeticsToAvatar(): void {
    const port = this.wardrobeAvatarPreviewPort;
    if (!port) return;
    const p: PlayerState = {
      address: port.wallet,
      displayName: port.displayName,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vz: 0,
      cosmeticAura: port.cosmetics.aura,
      cosmeticNameplate: port.cosmetics.nameplate,
      cosmeticChatBubble: port.cosmetics.chatBubble,
      cosmeticTrail: port.cosmetics.trail,
    };
    this.syncAvatarNameLabelFromState(port.avatarGroup, p);
    syncCosmeticLoadoutVfx(port.avatarGroup, p, Boolean(port.cosmetics.trail));
    this.syncWardrobePreviewChatBubble(
      port.avatarGroup,
      port.cosmetics.chatBubble
    );
    // Static preview: lay a fixed, persistent trail stub behind the avatar instead of
    // emitting moving marks (the avatar no longer drifts).
    buildStaticPreviewTrail(port.avatarGroup, port.cosmetics.trail);
    this.renderWardrobeAvatarPreview();
    this.startWardrobePreviewAnimationLoop();
  }

  /**
   * Isolated WebGL avatar preview for Wardrobe / Sale Display Buy.
   * - Default (`backdrop: "room"`): Wardrobe Preview Backdrop - room sky + 4×4 floor patch.
   * - `backdrop: "stock"`: solid Black / White / Dark green; click canvas to cycle
   *   (Sale Display try-on / buy).
   * Pass `null` to release GPU resources.
   */
  bindWardrobeAvatarPreviewCanvas(
    canvas: HTMLCanvasElement | null,
    wallet?: string,
    displayName?: string,
    opts?: { backdrop?: "room" | "stock" }
  ): void {
    this.disposeWardrobeAvatarPreviewPort();
    if (!canvas) return;

    const backdropMode = opts?.backdrop === "stock" ? "stock" : "room";
    const w = String(wallet ?? "").trim();
    const label = String(displayName ?? "").trim() || (w ? walletDisplayName(w) : "Player");

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: "low-power",
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    // Match device pixel ratio so the identicon and name label stay crisp on high-DPR / mobile
    // screens (e.g. the Nimiq Pay webview); without this the backing store is 1x and upscaled.
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    const stockBgIndex = 0;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(
      backdropMode === "stock"
        ? WARDROBE_PREVIEW_STOCK_BG_RGBS[stockBgIndex]!
        : this.snapshotWardrobePreviewSkyRgb()
    );

    const amb = new THREE.AmbientLight(0xffffff, 0.62);
    scene.add(amb);
    const dir = new THREE.DirectionalLight(0xfff8f0, 0.72);
    dir.position.set(8, 20, 10);
    scene.add(dir);

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    const cameraOrbitYawRad = snapWardrobePreviewCameraOrbitYaw(
      this.cameraOrbitYawRad
    );

    let floorTiles: WardrobePreviewFloorTile[] = [];
    let blockGroups: THREE.Group[] = [];
    if (backdropMode === "room") {
      const previewAnchor = this.resolveWardrobePreviewAnchor();
      floorTiles = this.buildWardrobePreviewFloorTiles(
        rootGroup,
        previewAnchor,
        cameraOrbitYawRad
      );
      blockGroups = this.buildWardrobePreviewBlockGroups(
        rootGroup,
        previewAnchor,
        cameraOrbitYawRad
      );
    }

    const avatarGroup = w ? this.makeAvatar(w, label) : new THREE.Group();
    rootGroup.add(avatarGroup);

    const lookAt = new THREE.Vector3(0, WARDROBE_PREVIEW_LOOK_AT_Y, 0);
    const cw = Math.max(1, canvas.clientWidth);
    const ch = Math.max(1, canvas.clientHeight);
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 2000);
    this.applyWardrobePreviewFrustum(camera, cw, ch);
    camera.up.set(0, 1, 0);
    camera.position.set(
      lookAt.x + WARDROBE_PREVIEW_CAMERA_OFFSET,
      lookAt.y + WARDROBE_PREVIEW_CAMERA_OFFSET,
      lookAt.z + WARDROBE_PREVIEW_CAMERA_OFFSET
    );
    camera.lookAt(lookAt);

    let onCanvasPointerDown: ((ev: PointerEvent) => void) | null = null;
    if (backdropMode === "stock") {
      onCanvasPointerDown = (ev: PointerEvent): void => {
        if (ev.button !== 0) return;
        ev.preventDefault();
        this.cycleWardrobeAvatarPreviewStockBackground();
      };
      canvas.addEventListener("pointerdown", onCanvasPointerDown);
      canvas.title = "Click to cycle background (Black / White / Dark green)";
      canvas.style.cursor = "pointer";
    } else {
      canvas.removeAttribute("title");
      canvas.style.cursor = "";
    }

    const port: WardrobeAvatarPreviewPort = {
      canvas,
      renderer,
      scene,
      camera,
      rootGroup,
      avatarGroup,
      floorTiles,
      blockGroups,
      resizeObserver: new ResizeObserver(() => this.renderWardrobeAvatarPreview()),
      wallet: w,
      displayName: label,
      cameraOrbitYawRad,
      rafId: null,
      previewPhaseStart: performance.now(),
      deployableFx: null,
      backdropMode,
      stockBgIndex,
      onCanvasPointerDown,
      cosmetics: {
        aura: null,
        nameplate: null,
        chatBubble: null,
        trail: null,
        deployable: null,
      },
    };
    this.wardrobeAvatarPreviewPort = port;
    this.applyWardrobePreviewCameraPose(port);
    port.resizeObserver.observe(canvas);
    this.renderWardrobeAvatarPreview();
    let repoll = 0;
    const repollRender = (): void => {
      if (this.wardrobeAvatarPreviewPort?.canvas !== canvas) return;
      this.renderWardrobeAvatarPreview();
      if (++repoll < 15) requestAnimationFrame(repollRender);
    };
    requestAnimationFrame(repollRender);
    if (canvas.getBoundingClientRect().width < 2) {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => this.renderWardrobeAvatarPreview());
      });
    }
  }

  /** Cycle Sale Display try-on solid backdrop: Black → White → Dark green. */
  cycleWardrobeAvatarPreviewStockBackground(): void {
    const port = this.wardrobeAvatarPreviewPort;
    if (!port || port.backdropMode !== "stock") return;
    port.stockBgIndex =
      (port.stockBgIndex + 1) % WARDROBE_PREVIEW_STOCK_BG_RGBS.length;
    port.scene.background = new THREE.Color(
      WARDROBE_PREVIEW_STOCK_BG_RGBS[port.stockBgIndex]!
    );
    this.renderWardrobeAvatarPreview();
  }

  /** Updates passive cosmetic presets on the profile Wardrobe preview canvas. */
  updateWardrobeAvatarPreviewCosmetics(presets: {
    aura?: string | null;
    nameplate?: string | null;
    chatBubble?: string | null;
    trail?: string | null;
    deployable?: string | null;
  }): void {
    const port = this.wardrobeAvatarPreviewPort;
    if (!port) return;
    if (presets.aura !== undefined) port.cosmetics.aura = presets.aura;
    if (presets.nameplate !== undefined) port.cosmetics.nameplate = presets.nameplate;
    if (presets.chatBubble !== undefined) port.cosmetics.chatBubble = presets.chatBubble;
    if (presets.trail !== undefined) port.cosmetics.trail = presets.trail;
    if (presets.deployable !== undefined) {
      port.cosmetics.deployable = presets.deployable;
      port.deployableFx?.dispose();
      port.deployableFx = null;
      if (presets.deployable) {
        port.deployableFx = attachPersistentDeployableVfx(
          port.scene,
          presets.deployable,
          port.avatarGroup.position.x,
          port.avatarGroup.position.z + 0.45
        );
      }
    }
    this.applyWardrobePreviewCosmeticsToAvatar();
  }

  /** Admin / wardrobe - snap isometric preview to one of four corner yaws (0–3). */
  setWardrobeAvatarPreviewCameraCorner(cornerIndex: number): void {
    const port = this.wardrobeAvatarPreviewPort;
    if (!port) return;
    const k = ((Math.floor(cornerIndex) % 4) + 4) % 4;
    port.cameraOrbitYawRad = k * (Math.PI / 2);
    if (port.backdropMode === "room") {
      this.rebuildWardrobePreviewBackdrop(port);
    }
    this.applyWardrobePreviewCameraPose(port);
    this.renderWardrobeAvatarPreview();
  }

  /** Replay deployable burst VFX at the preview avatar's feet. */
  pulseWardrobeAvatarPreviewDeployable(): void {
    const port = this.wardrobeAvatarPreviewPort;
    if (!port?.cosmetics.deployable) return;
    port.deployableFx?.dispose();
    port.deployableFx = attachPersistentDeployableVfx(
      port.scene,
      port.cosmetics.deployable,
      port.avatarGroup.position.x,
      port.avatarGroup.position.z + 0.45
    );
    this.renderWardrobeAvatarPreview();
  }

  /**
   * Viewer-filtered Sale Displays. Unbound / inactive binds are admin-only silhouettes;
   * active binds show slot-aware mannequin or floor deployable presentation.
   */
  setSaleDisplays(wires: SaleDisplayWire[] | null | undefined): void {
    const list = wires ?? [];
    const nextIds = new Set(list.map((w) => w.id));
    for (const [id, entry] of this.saleDisplayEntries) {
      if (nextIds.has(id)) continue;
      this.disposeSaleDisplayGroup(entry.group);
      this.saleDisplayEntries.delete(id);
    }
    for (const wire of list) {
      const existing = this.saleDisplayEntries.get(wire.id);
      const presentationKey = this.saleDisplayPresentationKey(wire);
      if (existing) {
        const prevKey = this.saleDisplayPresentationKey(existing.wire);
        existing.wire = wire;
        if (prevKey !== presentationKey) {
          this.disposeSaleDisplayGroup(existing.group);
          const built = this.makeSaleDisplayGroup(wire);
          built.root.position.set(wire.x, 0, wire.z);
          this.scene.add(built.root);
          existing.group = built.root;
          existing.walkBody = built.walkBody;
          existing.walkTargetIndex = undefined;
          existing.walkDir = undefined;
        } else {
          existing.group.position.set(wire.x, 0, wire.z);
        }
        continue;
      }
      const built = this.makeSaleDisplayGroup(wire);
      built.root.position.set(wire.x, 0, wire.z);
      this.scene.add(built.root);
      this.saleDisplayEntries.set(wire.id, {
        wire,
        group: built.root,
        walkBody: built.walkBody,
      });
    }
    this.markSceneMutation("saleDisplays:set");
    this.requestRender();
  }

  private saleDisplayPresentationKey(wire: SaleDisplayWire): string {
    const walkKey = (wire.walkTiles ?? [])
      .map((t) => `${t.x},${t.z}`)
      .join(";");
    return [
      wire.x,
      wire.z,
      wire.cosmeticSku ?? "",
      wire.presetId ?? "",
      wire.kind ?? "",
      wire.slot ?? "",
      wire.bindInactive ? "1" : "0",
      wire.label ?? "",
      wire.walkEnabled ? "1" : "0",
      walkKey,
    ].join("|");
  }

  private disposeSaleDisplayGroup(group: THREE.Group): void {
    const padLabel = group.userData.saleDisplayBuyPadLabel as
      | THREE.Sprite
      | undefined;
    if (padLabel) {
      group.remove(padLabel);
      const sm = padLabel.material as THREE.SpriteMaterial;
      sm.map?.dispose();
      sm.dispose();
      delete group.userData.saleDisplayBuyPadLabel;
    }
    this.scene.remove(group);
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        const mat = obj.material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else mat.dispose();
      } else if (obj instanceof THREE.Sprite) {
        obj.material.dispose();
      }
    });
    const fx = group.userData.deployableFx as PersistentDeployableFx | null | undefined;
    if (fx) {
      fx.dispose();
      group.userData.deployableFx = null;
    }
  }

  private clearSaleDisplays(): void {
    if (this.saleDisplayEntries.size === 0) return;
    for (const entry of this.saleDisplayEntries.values()) {
      this.disposeSaleDisplayGroup(entry.group);
    }
    this.saleDisplayEntries.clear();
    this.markSceneMutation("saleDisplays:clear");
  }

  private makeSaleDisplayGroup(wire: SaleDisplayWire): {
    root: THREE.Group;
    walkBody: THREE.Group | null;
  } {
    const activeBound =
      Boolean(wire.presetId) &&
      Boolean(wire.kind) &&
      !wire.bindInactive &&
      Boolean(wire.cosmeticSku);
    let root: THREE.Group;
    let walkBody: THREE.Group | null = null;
    if (!activeBound) {
      root = this.makeSaleDisplaySilhouette(wire);
    } else if (wire.kind === "floor") {
      root = this.makeSaleDisplayFloor(wire);
    } else {
      const built = this.makeSaleDisplayMannequin(wire);
      root = built.root;
      walkBody = built.body;
    }
    if (activeBound) {
      this.attachSaleDisplayBuyPad(root, wire.label ?? wire.cosmeticSku ?? "");
    }
    return { root, walkBody };
  }

  /** Green stand-here plate one tile in front of the display (client-only; buy gate). */
  private attachSaleDisplayBuyPad(group: THREE.Group, productLabel: string): void {
    const size = BLOCK_SIZE * 0.92;
    const mat = new THREE.MeshBasicMaterial({
      color: 0x4ade80,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(
      SALE_DISPLAY_BUY_PAD_OFFSET.dx,
      0.035,
      SALE_DISPLAY_BUY_PAD_OFFSET.dz
    );
    pad.userData[SKIP_BLOCK_PICK_AND_BOUNDS] = true;
    pad.raycast = () => {};
    group.add(pad);

    const title = productLabel.trim();
    if (!title) return;
    const plaque = this.makeGalleryFloorPlaque(title);
    plaque.position.set(
      SALE_DISPLAY_BUY_PAD_OFFSET.dx,
      0.42,
      SALE_DISPLAY_BUY_PAD_OFFSET.dz
    );
    plaque.userData[SKIP_BLOCK_PICK_AND_BOUNDS] = true;
    plaque.raycast = () => {};
    group.userData.saleDisplayBuyPadLabel = plaque;
    group.add(plaque);
  }

  private clearSaleDisplayMannequinNameLabel(body: THREE.Group): void {
    const nameSprite = body.userData.nameSprite as THREE.Sprite | undefined;
    const nameTex = body.userData.nameTexture as THREE.CanvasTexture | undefined;
    if (nameSprite) {
      body.remove(nameSprite);
      const sm = nameSprite.material as THREE.SpriteMaterial;
      sm.map = null;
      sm.dispose();
    }
    if (nameTex) nameTex.dispose();
    delete body.userData.nameSprite;
    delete body.userData.nameTexture;
    delete body.userData.nameLabelSyncState;
  }

  private updateSaleDisplays(dt: number): boolean {
    if (this.saleDisplayEntries.size === 0) return false;
    const now = performance.now();
    let any = false;
    for (const entry of this.saleDisplayEntries.values()) {
      const { wire, walkBody } = entry;
      // Nameplate demos keep a sample head label; product title lives on the buy pad.
      if (
        walkBody?.userData.saleDisplayMannequin &&
        walkBody.userData.nameSprite &&
        wire.slot === "nameplate"
      ) {
        this.layoutSaleDisplayHeadLabel(walkBody);
        any = true;
      }
      if (walkBody && updateCosmeticAuraForGroup(walkBody, now)) any = true;

      const tiles = wire.walkTiles;
      const canWalk =
        Boolean(walkBody) &&
        wire.kind === "mannequin" &&
        wire.walkEnabled === true &&
        Array.isArray(tiles) &&
        tiles.length >= 2;
      if (!canWalk || !walkBody || !tiles) {
        if (walkBody && !canWalk) {
          walkBody.position.set(0, 0, 0);
        }
        continue;
      }

      if (entry.walkTargetIndex === undefined || entry.walkDir === undefined) {
        entry.walkDir = 1;
        entry.walkTargetIndex = 1;
        const t0 = tiles[0]!;
        walkBody.position.set(t0.x - wire.x, 0, t0.z - wire.z);
      }

      let targetIndex = entry.walkTargetIndex;
      if (targetIndex < 0 || targetIndex >= tiles.length) {
        targetIndex = 1;
        entry.walkTargetIndex = targetIndex;
        entry.walkDir = 1;
      }
      const target = tiles[targetIndex]!;
      const tx = target.x - wire.x;
      const tz = target.z - wire.z;
      const dx = tx - walkBody.position.x;
      const dz = tz - walkBody.position.z;
      const dist = Math.hypot(dx, dz);
      const step = SERVER_PLAYER_MOVE_SPEED * dt;
      if (dist <= step || dist < 1e-6) {
        walkBody.position.x = tx;
        walkBody.position.z = tz;
        let next = targetIndex + (entry.walkDir ?? 1);
        if (next < 0 || next >= tiles.length) {
          entry.walkDir = entry.walkDir === 1 ? -1 : 1;
          next = targetIndex + entry.walkDir;
        }
        entry.walkTargetIndex = Math.max(0, Math.min(tiles.length - 1, next));
      } else {
        walkBody.position.x += (dx / dist) * step;
        walkBody.position.z += (dz / dist) * step;
      }
      any = true;

      if (wire.slot === "trail" && wire.presetId) {
        const worldX = wire.x + walkBody.position.x;
        const worldZ = wire.z + walkBody.position.z;
        const player: PlayerState = {
          address: `sale-display:${wire.id}`,
          displayName: "",
          x: worldX,
          y: 0,
          z: worldZ,
          vx: 0,
          vz: 0,
          cosmeticTrail: wire.presetId,
        };
        syncCosmeticLoadoutVfx(walkBody, player, true);
        tickCosmeticTrailForAvatar(
          this.scene,
          walkBody,
          worldX,
          0,
          worldZ,
          now
        );
        if (updateCosmeticTrailPuffsForGroup(walkBody, now)) any = true;
      }
    }
    return any;
  }

  /** Smaller product-title label; camera-synced like avatar nameplates. */
  private layoutSaleDisplayHeadLabel(g: THREE.Group): void {
    const nameSprite = g.userData.nameSprite as THREE.Sprite | undefined;
    if (!nameSprite) return;
    const tw = nameSprite.userData.nameLabelTexW as number | undefined;
    const th = nameSprite.userData.nameLabelTexH as number | undefined;
    if (!tw || !th) return;
    nameSprite.visible = true;
    let worldH = this.pixelToWorldY(SALE_DISPLAY_NAME_LABEL_SCREEN_HEIGHT_PX);
    let worldW = worldH * (tw / th);
    const maxW = this.pixelToWorldX(SALE_DISPLAY_NAME_LABEL_MAX_PX);
    if (worldW > maxW) {
      const s = maxW / worldW;
      worldW *= s;
      worldH *= s;
    }
    nameSprite.scale.set(worldW, worldH, 1);
    const gapWorld = this.pixelToWorldY(NAME_GAP_BELOW_IDENTICON_PX);
    nameSprite.position.y = -gapWorld - worldH / 2;
  }

  private makeSaleDisplaySilhouette(wire: SaleDisplayWire): THREE.Group {
    const group = new THREE.Group();
    group.userData.saleDisplayId = wire.id;
    const mat = new THREE.MeshStandardMaterial({
      color: wire.cosmeticSku ? 0x58c4dd : 0xffb347,
      transparent: true,
      opacity: wire.cosmeticSku ? 0.55 : 0.4,
      depthWrite: false,
    });
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.42, 0.18, 16), mat);
    pedestal.position.y = 0.09;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.7, 10), mat);
    pole.position.y = 0.53;
    group.add(pedestal, pole);
    return group;
  }

  private makeSaleDisplayFloor(wire: SaleDisplayWire): THREE.Group {
    const group = new THREE.Group();
    group.userData.saleDisplayId = wire.id;
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.4, 0.45, 0.12, 16),
      new THREE.MeshStandardMaterial({ color: 0x2a3340, roughness: 0.85 })
    );
    base.position.y = 0.06;
    group.add(base);
    if (wire.presetId) {
      group.userData.deployableFx = attachPersistentDeployableVfx(
        this.scene,
        wire.presetId,
        wire.x,
        wire.z
      );
    }
    return group;
  }

  private makeSaleDisplayMannequin(wire: SaleDisplayWire): {
    root: THREE.Group;
    body: THREE.Group;
  } {
    const root = new THREE.Group();
    root.userData.saleDisplayId = wire.id;
    const fakeAddress = `sale-display:${wire.id}`;
    const body = this.makeAvatar(fakeAddress, "");
    body.userData.saleDisplayId = wire.id;
    body.userData.saleDisplayMannequin = true;
    const player: PlayerState = {
      address: fakeAddress,
      displayName: "",
      x: wire.x,
      y: 0,
      z: wire.z,
      vx: 0,
      vz: 0,
      cosmeticAura: wire.slot === "aura" ? wire.presetId ?? null : null,
      cosmeticNameplate: wire.slot === "nameplate" ? wire.presetId ?? null : null,
      cosmeticChatBubble:
        wire.slot === "chatBubble" ? wire.presetId ?? null : null,
      cosmeticTrail: wire.slot === "trail" ? wire.presetId ?? null : null,
    };
    if (wire.slot === "chatBubble" && wire.presetId) {
      this.clearSaleDisplayMannequinNameLabel(body);
      const { sprite, texture, width, height } = createChatBubbleSprite("Hello!", {
        bubblePreset: wire.presetId,
      });
      body.add(sprite);
      this.layoutGalleryChatBubble(body, {
        sprite,
        mat: sprite.material as THREE.SpriteMaterial,
        tex: texture,
        width,
        height,
      });
    } else if (wire.slot === "nameplate" && wire.presetId) {
      // Demo sample name for the nameplate Slot; catalog title sits on the buy pad.
      this.replaceAvatarNameLabel(body, "Player", false, wire.presetId);
      this.layoutSaleDisplayHeadLabel(body);
    } else {
      this.clearSaleDisplayMannequinNameLabel(body);
    }
    syncCosmeticLoadoutVfx(body, player, wire.slot === "trail");
    const tiles = wire.walkTiles;
    if (
      wire.walkEnabled &&
      Array.isArray(tiles) &&
      tiles.length >= 2
    ) {
      const t0 = tiles[0]!;
      body.position.set(t0.x - wire.x, 0, t0.z - wire.z);
    }
    root.add(body);
    return { root, body };
  }

  /** Dev-only Preset Gallery (`cosmetic-gallery` / join code SPACER). */
  setCosmeticGallery(payload: CosmeticGalleryWire | null | undefined): void {
    this.clearCosmeticGallery();
    const showcases = payload?.showcases;
    if (!showcases?.length) return;
    for (const showcase of showcases) {
      const plaque = this.makeGalleryFloorPlaque(showcase.label);
      const plaqueX = showcase.tryOnX ?? showcase.x;
      const plaqueZ = showcase.tryOnZ ?? showcase.z + 0.85;
      plaque.position.set(plaqueX, 0.12, plaqueZ);
      this.scene.add(plaque);

      if (showcase.kind === "floor") {
        this.cosmeticGalleryEntries.push({
          showcase,
          group: null,
          plaque,
          plaqueMat: plaque.material as THREE.SpriteMaterial,
          plaqueTex: (plaque.material as THREE.SpriteMaterial).map as THREE.CanvasTexture,
          player: {
            address: showcase.fakeAddress,
            displayName: "",
            x: showcase.x,
            y: 0,
            z: showcase.z,
            vx: 0,
            vz: 0,
          },
          deployableFx: attachPersistentDeployableVfx(
            this.scene,
            showcase.presetId,
            showcase.x,
            showcase.z
          ),
        });
        continue;
      }

      const g = this.makeAvatar(showcase.fakeAddress, "");
      g.userData.galleryShowcase = true;
      g.position.set(showcase.x, showcase.y ?? 0, showcase.z);
      this.scene.add(g);
      this.markSceneMutation("cosmeticGallery:add");

      const player: PlayerState = {
        address: showcase.fakeAddress,
        displayName: "",
        x: showcase.x,
        y: 0,
        z: showcase.z,
        vx: 0,
        vz: 0,
        cosmeticAura: showcase.slot === "aura" ? showcase.presetId : null,
        cosmeticNameplate:
          showcase.slot === "nameplate" ? showcase.presetId : null,
        cosmeticChatBubble:
          showcase.slot === "chatBubble" ? showcase.presetId : null,
        cosmeticTrail: showcase.slot === "trail" ? showcase.presetId : null,
      };

      if (showcase.slot === "chatBubble") {
        const nameSprite = g.userData.nameSprite as THREE.Sprite | undefined;
        const nameTex = g.userData.nameTexture as THREE.CanvasTexture | undefined;
        if (nameSprite) {
          g.remove(nameSprite);
          const sm = nameSprite.material as THREE.SpriteMaterial;
          sm.map = null;
          sm.dispose();
        }
        if (nameTex) nameTex.dispose();
        delete g.userData.nameSprite;
        delete g.userData.nameTexture;
        delete g.userData.nameLabelSyncState;
        const { sprite, texture, width, height } = createChatBubbleSprite("Hello!", {
          bubblePreset: showcase.presetId,
        });
        g.add(sprite);
        const chatBubble = {
          sprite,
          mat: sprite.material as THREE.SpriteMaterial,
          tex: texture,
          width,
          height,
        };
        this.layoutGalleryChatBubble(g, chatBubble);
        this.cosmeticGalleryEntries.push({
          showcase,
          group: g,
          plaque,
          plaqueMat: plaque.material as THREE.SpriteMaterial,
          plaqueTex: (plaque.material as THREE.SpriteMaterial)
            .map as THREE.CanvasTexture,
          chatBubble,
          player,
          deployableFx: null,
        });
      } else if (showcase.slot === "nameplate") {
        this.replaceAvatarNameLabel(g, showcase.label, false, showcase.presetId);
        this.layoutGalleryHeadLabel(g);
        this.cosmeticGalleryEntries.push({
          showcase,
          group: g,
          plaque,
          plaqueMat: plaque.material as THREE.SpriteMaterial,
          plaqueTex: (plaque.material as THREE.SpriteMaterial)
            .map as THREE.CanvasTexture,
          player,
          deployableFx: null,
        });
      } else {
        this.replaceAvatarNameLabel(g, showcase.label, false, null);
        this.layoutGalleryHeadLabel(g);
        this.cosmeticGalleryEntries.push({
          showcase,
          group: g,
          plaque,
          plaqueMat: plaque.material as THREE.SpriteMaterial,
          plaqueTex: (plaque.material as THREE.SpriteMaterial)
            .map as THREE.CanvasTexture,
          player,
          deployableFx: null,
        });
      }

      const entry = this.cosmeticGalleryEntries[this.cosmeticGalleryEntries.length - 1]!;
      if (entry.group) {
        syncCosmeticLoadoutVfx(
          entry.group,
          entry.player,
          showcase.slot === "trail"
        );
      }
    }
    for (const e of this.cosmeticGalleryEntries) {
      if (!e.showcase.price) continue;
      e.priceTag = this.makeGalleryPriceTag(e.showcase.price);
      if (e.group) e.group.add(e.priceTag.sprite);
      else this.scene.add(e.priceTag.sprite);
      this.layoutGalleryPriceTag(e);
    }
    if (payload?.atelier) {
      // Mannequins already wear their name, so their floor plaques would only repeat it.
      for (const e of this.cosmeticGalleryEntries) {
        if (e.showcase.kind === "mannequin" && e.showcase.slot !== "chatBubble") {
          e.plaque.visible = false;
        }
      }
      this.buildAtelier(payload.atelier);
    }
    this.ensureGalleryTryOnUi();
    this.requestRender(400);
  }

  private static readonly GALLERY_TRY_ON_RADIUS = 2.35;
  /** Under one tile: only the hex you are standing on counts, not its neighbours. */
  private static readonly ATELIER_TRY_ON_RADIUS = 0.6;

  private ensureGalleryTryOnUi(): void {
    if (this.galleryTryOnUi) return;
    const host = this.canvasHost.parentElement ?? this.canvasHost;
    const wrap = document.createElement("div");
    wrap.className = "shaper-tryon";
    wrap.hidden = true;
    const panel = document.createElement("div");
    panel.className = "shaper-tryon__panel";
    const thumb = document.createElement("div");
    thumb.className = "shaper-tryon__thumb";
    const info = document.createElement("div");
    info.className = "shaper-tryon__info";
    const name = document.createElement("div");
    name.className = "shaper-tryon__name";
    const sub = document.createElement("div");
    sub.className = "shaper-tryon__sub";
    info.append(name, sub);
    const actions = document.createElement("div");
    actions.className = "shaper-tryon__actions";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "gw__btn shaper-tryon__try";
    btn.addEventListener("click", () => {
      if (this.galleryNearestShowcase) {
        this.tryOnGalleryShowcase(this.galleryNearestShowcase);
      } else if (this.atelierNearestInteract) {
        this.atelierInteractHandler?.(this.atelierNearestInteract.tab);
      }
    });
    const shopBtn = document.createElement("button");
    shopBtn.type = "button";
    shopBtn.className = "gw__btn gw__btn--primary shaper-tryon__shop";
    shopBtn.textContent = "Details & buy";
    shopBtn.hidden = true;
    shopBtn.addEventListener("click", () => {
      const sc = this.galleryNearestShowcase;
      if (!sc) return;
      const tab: AtelierTab = sc.slot;
      this.atelierInteractHandler?.(tab, sc.presetId);
    });
    actions.append(btn, shopBtn);
    panel.append(thumb, info, actions);
    wrap.append(panel);
    wrap.addEventListener("pointerdown", (e) => e.stopPropagation());
    notes(host).appendChild(wrap);
    this.galleryTryOnUi = wrap;
  }

  /** What the try-on bar currently shows; rebuilt only when this changes. */
  private tryOnBarShownKey = "";

  private static readonly TRY_ON_SLOT_NOUN: Record<CosmeticGalleryShowcaseWire["slot"], string> = {
    aura: "Aura",
    trail: "Trail",
    nameplate: "Nameplate",
    chatBubble: "Chat bubble",
    deployable: "Usable",
  };

  private removeGalleryTryOnUi(): void {
    this.galleryTryOnUi?.remove();
    this.galleryTryOnUi = null;
    this.tryOnBarShownKey = "";
  }

  private isGalleryShowcaseWorn(showcase: CosmeticGalleryShowcaseWire): boolean {
    if (showcase.slot === "deployable") {
      return this.galleryTryOnDeployablePreset === showcase.presetId;
    }
    if (showcase.slot === "aura") {
      return this.galleryTryOnSlots.aura === showcase.presetId;
    }
    if (showcase.slot === "nameplate") {
      return this.galleryTryOnSlots.nameplate === showcase.presetId;
    }
    if (showcase.slot === "chatBubble") {
      return this.galleryTryOnSlots.chatBubble === showcase.presetId;
    }
    return this.galleryTryOnSlots.trail === showcase.presetId;
  }

  tryOnGalleryShowcase(showcase: CosmeticGalleryShowcaseWire): void {
    if (showcase.slot === "deployable") {
      this.galleryTryOnDeployablePreset = showcase.presetId;
      this.refreshGalleryTryOnDeployableFx();
    } else {
      this.galleryTryOnSlots[showcase.slot] = showcase.presetId;
    }
    if (this.selfPlayerSnapshot) {
      this.refreshSelfCosmeticsFromState(this.selfPlayerSnapshot);
    }
    // After the refresh: the bubble takes its style from the avatar, which now wears the try-on.
    if (showcase.slot === "chatBubble" && this.selfAddress) {
      this.showChatBubble(this.selfAddress, "Hello!");
    }
    this.showSelfPlayerActionMessage(`Trying on ${showcase.label}`);
    this.updateGalleryTryOnUi();
    this.requestRender();
  }

  private refreshGalleryTryOnDeployableFx(): void {
    this.galleryTryOnDeployableFx?.dispose();
    this.galleryTryOnDeployableFx = null;
    if (!this.galleryTryOnDeployablePreset || !this.selfMesh) return;
    this.galleryTryOnDeployableFx = attachPersistentDeployableVfx(
      this.scene,
      this.galleryTryOnDeployablePreset,
      this.selfMesh.position.x,
      this.selfMesh.position.z
    );
  }

  private updateGalleryTryOnProximity(): void {
    if (!this.cosmeticGalleryEntries.length || !this.selfMesh) {
      this.galleryNearestShowcase = null;
      this.updateGalleryTryOnUi();
      return;
    }
    const sx = this.selfMesh.position.x;
    const sz = this.selfMesh.position.z;
    let best: CosmeticGalleryShowcaseWire | null = null;
    // In the Atelier the floor marker is the trigger, so you must actually stand on it.
    let bestDist = this.atelierWire ? Game.ATELIER_TRY_ON_RADIUS : Game.GALLERY_TRY_ON_RADIUS;
    for (const entry of this.cosmeticGalleryEntries) {
      const tx = entry.showcase.tryOnX ?? entry.showcase.x;
      const tz = entry.showcase.tryOnZ ?? entry.showcase.z;
      const d = Math.hypot(sx - tx, sz - tz);
      if (d < bestDist) {
        bestDist = d;
        best = entry.showcase;
      }
    }
    this.galleryNearestShowcase = best;
    let bestInteract: AtelierInteractWire | null = null;
    if (!best && this.atelierWire) {
      let bestI = Infinity;
      for (const it of this.atelierWire.interacts) {
        const d = Math.hypot(sx - it.x, sz - it.z);
        if (d < it.radius && d < bestI) {
          bestI = d;
          bestInteract = it;
        }
      }
    }
    this.atelierNearestInteract = bestInteract;
    this.updateGalleryTryOnUi();
  }

  private updateGalleryTryOnUi(): void {
    const ui = this.galleryTryOnUi;
    if (!ui) return;
    const showcase = this.galleryNearestShowcase;
    const it = showcase ? null : this.atelierNearestInteract;
    const worn = showcase ? this.isGalleryShowcaseWorn(showcase) : false;
    const key = showcase
      ? `s:${showcase.id}:${worn ? 1 : 0}`
      : it && this.atelierInteractHandler
        ? `i:${it.id}`
        : "";
    if (key === this.tryOnBarShownKey) return;
    this.tryOnBarShownKey = key;
    if (!key) {
      ui.hidden = true;
      return;
    }
    const q = <T extends HTMLElement>(sel: string) => ui.querySelector(sel) as T;
    const thumb = q<HTMLDivElement>(".shaper-tryon__thumb");
    const name = q<HTMLDivElement>(".shaper-tryon__name");
    const sub = q<HTMLDivElement>(".shaper-tryon__sub");
    const btn = q<HTMLButtonElement>(".shaper-tryon__try");
    const shopBtn = q<HTMLButtonElement>(".shaper-tryon__shop");
    thumb.replaceChildren();
    if (showcase) {
      const accent =
        this.atelierWire?.stations.find((st) => st.kind === showcase.slot)?.color ?? 0xf6ae2d;
      ui.style.setProperty("--shaper-accent", `#${accent.toString(16).padStart(6, "0")}`);
      const url = cosmeticThumbnailDataUrl(showcase.presetId);
      if (url) {
        const img = document.createElement("img");
        img.src = url;
        img.alt = "";
        thumb.append(img);
      } else {
        thumb.append(createPresetSwatch(showcase.presetId, showcase.slot));
      }
      name.textContent = showcase.label;
      sub.textContent = Game.TRY_ON_SLOT_NOUN[showcase.slot];
      btn.textContent = worn ? "Wearing ✓" : "Try on";
      btn.classList.toggle("shaper-tryon__try--worn", worn);
      shopBtn.hidden = !this.atelierInteractHandler;
    } else if (it) {
      ui.style.setProperty("--shaper-accent", it.kind === "vendor" ? "#f6ae2d" : "#dbe8ff");
      if (it.kind === "vendor") {
        const img = document.createElement("img");
        img.src = ATELIER_NPC_FACE_URL;
        img.alt = "";
        thumb.append(img);
      } else {
        thumb.textContent = "🪞";
      }
      name.textContent = it.kind === "vendor" ? (this.atelierWire?.npc.name ?? "Hexley") : "Fitting Mirror";
      sub.textContent = it.kind === "vendor" ? "The Shaper" : "Try on anything";
      btn.textContent = it.kind === "vendor" ? "Talk" : "Look";
      btn.classList.remove("shaper-tryon__try--worn");
      shopBtn.hidden = true;
    }
    ui.hidden = false;
  }

  private clearGalleryTryOnState(): void {
    this.galleryNearestShowcase = null;
    this.galleryTryOnDeployablePreset = null;
    this.galleryTryOnDeployableFx?.dispose();
    this.galleryTryOnDeployableFx = null;
    this.galleryTryOnSlots = {};
    this.removeGalleryTryOnUi();
    if (this.selfPlayerSnapshot) {
      this.refreshSelfCosmeticsFromState(this.selfPlayerSnapshot);
    }
  }

  private clearCosmeticGallery(): void {
    this.clearGalleryTryOnState();
    this.clearAtelier();
    if (this.cosmeticGalleryEntries.length === 0) return;
    for (const entry of this.cosmeticGalleryEntries) {
      entry.plaque.removeFromParent();
      entry.plaqueMat.map = null;
      entry.plaqueMat.dispose();
      entry.plaqueTex.dispose();
      entry.deployableFx?.dispose();
      if (entry.priceTag) {
        entry.priceTag.sprite.removeFromParent();
        entry.priceTag.mat.map = null;
        entry.priceTag.mat.dispose();
        entry.priceTag.tex.dispose();
      }
      if (entry.chatBubble) {
        entry.chatBubble.sprite.removeFromParent();
        entry.chatBubble.mat.map = null;
        entry.chatBubble.mat.dispose();
        entry.chatBubble.tex.dispose();
      }
      if (entry.group) {
        disposeCosmeticTrailPuffs(entry.group);
        this.disposeAvatarGroup(entry.group);
        this.scene.remove(entry.group);
      }
    }
    this.cosmeticGalleryEntries.length = 0;
    this.markSceneMutation("cosmeticGallery:clear");
  }

  private updateAvatarCosmeticTrails(now: number): boolean {
    let active = false;
    if (this.selfMesh) {
      const g = this.selfMesh;
      // Movement-gated for the local player everywhere (gallery included): standing still
      // emits nothing, so trails only appear on tiles you actually walk over.
      tickCosmeticTrailForAvatar(
        this.scene,
        g,
        g.position.x,
        g.position.y,
        g.position.z,
        now
      );
      if (updateCosmeticTrailPuffsForGroup(g, now)) active = true;
      if (updateCosmeticAuraForGroup(g, now)) active = true;
    }
    for (const g of this.others.values()) {
      tickCosmeticTrailForAvatar(
        this.scene,
        g,
        g.position.x,
        g.position.y,
        g.position.z,
        now
      );
      if (updateCosmeticTrailPuffsForGroup(g, now)) active = true;
      if (updateCosmeticAuraForGroup(g, now)) active = true;
    }
    return active;
  }

  /** Opens the vendor menu (Hexley, stations, mirror, trophy case). Set by main. */
  setAtelierInteractHandler(
    handler: ((tab: AtelierTab, presetId?: string) => void) | null
  ): void {
    this.atelierInteractHandler = handler;
    this.updateGalleryTryOnUi();
  }

  /** True while the local player is in The Shaper's Atelier. */
  isInAtelier(): boolean {
    return this.atelierWire !== null;
  }

  /** Vendor menu "Try on": same local-only channel as walking up to a mannequin. */
  tryOnAtelierPreset(
    slot: CosmeticGalleryShowcaseWire["slot"],
    presetId: string,
    label: string
  ): void {
    this.tryOnGalleryShowcase({
      id: `atelier-menu-${presetId}`,
      presetId,
      label,
      slot,
      fakeAddress: "",
      x: 0,
      z: 0,
      kind: slot === "deployable" ? "floor" : "mannequin",
    });
  }

  /** Is this preset currently being tried on (Atelier / gallery channel)? */
  isAtelierPresetTriedOn(
    slot: CosmeticGalleryShowcaseWire["slot"],
    presetId: string
  ): boolean {
    if (slot === "deployable") return this.galleryTryOnDeployablePreset === presetId;
    return this.galleryTryOnSlots[slot] === presetId;
  }

  /** Drop a try-on (after equipping the real thing, or "Take off"). */
  clearAtelierTryOn(slot: CosmeticGalleryShowcaseWire["slot"]): void {
    if (slot === "deployable") {
      this.galleryTryOnDeployablePreset = null;
      this.refreshGalleryTryOnDeployableFx();
    } else {
      delete this.galleryTryOnSlots[slot];
    }
    if (this.selfPlayerSnapshot) {
      this.refreshSelfCosmeticsFromState(this.selfPlayerSnapshot);
    }
    this.updateGalleryTryOnUi();
    this.requestRender();
  }

  /** Hexley greets you with a chat bubble when you walk up to him. */
  sayAsAtelierNpc(text: string): void {
    const npc = this.atelierNpc;
    if (!npc) return;
    if (npc.bubble) {
      npc.bubble.sprite.removeFromParent();
      npc.bubble.mat.map = null;
      npc.bubble.mat.dispose();
      npc.bubble.tex.dispose();
      npc.bubble = null;
    }
    if (!text) {
      this.requestRender();
      return;
    }
    const { sprite, texture, width, height } = createChatBubbleSprite(text, {
      bubblePreset: "bubble-shaper-glacier",
    });
    npc.group.add(sprite);
    npc.bubble = {
      sprite,
      mat: sprite.material as THREE.SpriteMaterial,
      tex: texture,
      width,
      height,
    };
    this.layoutGalleryChatBubble(npc.group, npc.bubble);
    this.requestRender();
  }

  private atelierGreeted = false;
  private static readonly ATELIER_GREETINGS = [
    "Welcome to The Shaper! Come say hi.",
    "Looking sharp! Want to try something new?",
    "Fresh Looks on every station. Ask me anything!",
  ];

  private buildAtelier(wire: AtelierWire): void {
    this.clearAtelier();
    this.atelierWire = wire;
    const scene = buildAtelierScene(wire);
    this.scene.add(scene.root);
    this.atelierScene = scene;

    const g = this.makeAvatar(wire.npc.fakeAddress, "");
    g.userData.galleryShowcase = true;
    g.position.set(wire.npc.x, 0, wire.npc.z);
    this.scene.add(g);
    const player: PlayerState = {
      address: wire.npc.fakeAddress,
      displayName: wire.npc.name,
      x: wire.npc.x,
      y: 0,
      z: wire.npc.z,
      vx: 0,
      vz: 0,
      cosmeticAura: "aura-shaper-hexfield",
      cosmeticNameplate: "nameplate-shaper-gilded",
      cosmeticChatBubble: "bubble-shaper-glacier",
      cosmeticTrail: null,
    };
    this.replaceAvatarNameLabel(
      g,
      `${wire.npc.name} · ${wire.npc.title}`,
      false,
      "nameplate-shaper-gilded"
    );
    this.layoutGalleryHeadLabel(g);
    this.applyAtelierNpcFace(g);
    syncCosmeticLoadoutVfx(g, player, false);
    this.atelierNpc = { group: g, player, bubble: null };
    this.atelierGreeted = false;
    this.buildAtelierMarkers();
    this.markSceneMutation("atelier:add");
  }

  private atelierMarkers: AtelierMarkers | null = null;
  private buildAtelierMarkers(): void {
    this.atelierMarkers?.dispose();
    this.atelierMarkers = null;
    const wire = this.atelierWire;
    if (!wire) return;
    const slotColor = new Map<string, number>(wire.stations.map((st) => [st.kind, st.color]));
    const spots = this.cosmeticGalleryEntries.map((e) => ({
      id: e.showcase.id,
      x: e.showcase.tryOnX ?? e.showcase.x,
      z: e.showcase.tryOnZ ?? e.showcase.z,
      color:
        e.showcase.id === "atelier-featured"
          ? 0xf9a8d4
          : slotColor.get(e.showcase.slot) ?? 0xffffff,
    }));
    for (const it of wire.interacts) {
      spots.push({
        id: `interact:${it.id}`,
        x: it.x,
        z: it.z,
        color: it.kind === "vendor" ? 0xf6ae2d : 0xdbe8ff,
      });
    }
    const markers = buildAtelierMarkers(spots);
    this.scene.add(markers.root);
    this.atelierMarkers = markers;
  }

  /** Vendor NPC portrait (hexagon face) instead of an address identicon, a touch larger. */
  private applyAtelierNpcFace(g: THREE.Group): void {
    const body = g.userData.identiconMesh as THREE.Sprite | undefined;
    if (!body) return;
    // Stops the async identicon load (it checks the group's address) from overwriting the face.
    g.userData.address = "atelier-npc";
    const mat = body.material as THREE.SpriteMaterial;
    new THREE.TextureLoader().load(ATELIER_NPC_FACE_URL, (tex: THREE.Texture) => {
      if (!this.atelierNpc || this.atelierNpc.group !== g) {
        tex.dispose();
        return;
      }
      tex.colorSpace = THREE.SRGBColorSpace;
      mat.map = tex;
      mat.color.setHex(0xffffff);
      mat.needsUpdate = true;
      this.requestRender();
    });
    const k = 1.25;
    body.scale.multiplyScalar(k);
    body.position.y *= k;
  }

  /** Display name of the Atelier vendor (from the welcome wire). */
  atelierNpcName(): string | null {
    return this.atelierWire?.npc.name ?? null;
  }

  private clearAtelier(): void {
    this.atelierNearestInteract = null;
    if (this.atelierNpc) {
      this.sayAsAtelierNpc("");
      this.disposeAvatarGroup(this.atelierNpc.group);
      this.scene.remove(this.atelierNpc.group);
      this.atelierNpc = null;
    }
    if (this.atelierScene) {
      this.atelierScene.dispose();
      this.atelierScene = null;
    }
    this.atelierMarkers?.dispose();
    this.atelierMarkers = null;
    if (this.atelierWire) {
      this.atelierWire = null;
      this.markSceneMutation("atelier:clear");
    }
  }

  private updateAtelier(now: number): boolean {
    let active = false;
    if (this.atelierScene?.tick(now)) active = true;
    if (this.atelierMarkers && this.selfMesh) {
      const activeId =
        this.galleryNearestShowcase?.id ??
        (this.atelierNearestInteract ? `interact:${this.atelierNearestInteract.id}` : null);
      if (this.atelierMarkers.update(now, activeId)) active = true;
    }
    const npc = this.atelierNpc;
    if (npc) {
      if (updateCosmeticAuraForGroup(npc.group, now)) active = true;
      if (this.selfMesh) {
        const d = Math.hypot(
          this.selfMesh.position.x - npc.group.position.x,
          this.selfMesh.position.z - npc.group.position.z
        );
        if (d < 4.2 && !this.atelierGreeted) {
          this.atelierGreeted = true;
          const lines = Game.ATELIER_GREETINGS;
          this.sayAsAtelierNpc(lines[Math.floor(Math.random() * lines.length)]!);
        } else if (d > 6 && this.atelierGreeted) {
          this.atelierGreeted = false;
          this.sayAsAtelierNpc("");
        }
      }
      if (npc.group.userData.nameSprite) this.layoutGalleryHeadLabel(npc.group);
      if (npc.bubble) this.layoutGalleryChatBubble(npc.group, npc.bubble);
    }
    return active;
  }

  /**
   * The pedestal's deal price as its own tag: old price struck through (a drawn line, not
   * combining characters) and the deal price in gold, e.g. "DEAL  4,500  2,250 NIM".
   */
  private makeGalleryPriceTag(price: { was: string; now: string }): GalleryPriceTag {
    const fmt = (v: string): string => {
      const n = Number(v);
      return Number.isFinite(n) ? n.toLocaleString("en-US", { maximumFractionDigits: 2 }) : v;
    };
    const dpr = 2;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d")!;
    const badgeFont = "800 15px 'Muli', sans-serif";
    const wasFont = "600 19px 'Muli', sans-serif";
    const nowFont = "800 22px 'Muli', sans-serif";
    const badge = "DEAL";
    const was = fmt(price.was);
    const now = `${fmt(price.now)} NIM`;
    ctx.font = badgeFont;
    const badgeW = ctx.measureText(badge).width + 12;
    ctx.font = wasFont;
    const wasW = ctx.measureText(was).width;
    ctx.font = nowFont;
    const nowW = ctx.measureText(now).width;
    const padX = 10;
    const gap = 9;
    const h = 34;
    const w = Math.ceil(padX + badgeW + gap + wasW + gap + nowW + padX);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);
    ctx.fillStyle = "rgba(14, 12, 6, 0.88)";
    ctx.beginPath();
    ctx.roundRect(0.5, 0.5, w - 1, h - 1, 9);
    ctx.fill();
    ctx.strokeStyle = "rgba(251, 191, 36, 0.85)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.textBaseline = "middle";
    let x = padX;
    ctx.fillStyle = "#fbbf24";
    ctx.beginPath();
    ctx.roundRect(x, 8, badgeW, h - 16, 4);
    ctx.fill();
    ctx.font = badgeFont;
    ctx.fillStyle = "#1a1405";
    ctx.textAlign = "center";
    ctx.fillText(badge, x + badgeW / 2, h / 2 + 0.5);
    ctx.textAlign = "left";
    x += badgeW + gap;
    ctx.font = wasFont;
    ctx.fillStyle = "#9ca3af";
    ctx.fillText(was, x, h / 2 + 0.5);
    ctx.strokeStyle = "#d1d5db";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x - 1, h / 2 + 0.5);
    ctx.lineTo(x + wasW + 1, h / 2 + 0.5);
    ctx.stroke();
    x += wasW + gap;
    ctx.font = nowFont;
    ctx.fillStyle = "#fde68a";
    ctx.fillText(now, x, h / 2 + 0.5);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false });
    const sprite = new THREE.Sprite(mat);
    sprite.renderOrder = 1001;
    return { sprite, mat, tex, w, h };
  }

  /** Constant on-screen size; sits above the identicon (or above a chat-bubble preview). */
  private layoutGalleryPriceTag(entry: {
    showcase: CosmeticGalleryShowcaseWire;
    group: THREE.Group | null;
    chatBubble?: { sprite: THREE.Sprite };
    priceTag?: GalleryPriceTag;
  }): void {
    const tag = entry.priceTag;
    if (!tag) return;
    const worldH = this.pixelToWorldY(GALLERY_PRICE_TAG_SCREEN_HEIGHT_PX);
    tag.sprite.scale.set(worldH * (tag.w / tag.h), worldH, 1);
    const gap = this.pixelToWorldY(6);
    if (!entry.group) {
      tag.sprite.position.set(entry.showcase.x, (entry.showcase.y ?? 0) + 1.1, entry.showcase.z);
      return;
    }
    let top = this.avatarIdenticonWorldDiameter();
    const bubble = entry.chatBubble?.sprite;
    if (bubble) top = bubble.position.y + bubble.scale.y / 2;
    tag.sprite.position.set(0, top + gap + worldH / 2, 0);
  }

  private makeGalleryFloorPlaque(label: string): THREE.Sprite {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d")!;
    const font = "600 22px 'Muli', sans-serif";
    ctx.font = font;
    const text =
      label.length > 28 ? `${label.slice(0, 26)}…` : label;
    const padX = 10;
    const w = Math.ceil(ctx.measureText(text).width + padX * 2);
    const h = 30;
    canvas.width = w;
    canvas.height = h;
    ctx.font = font;
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(12, 16, 24, 0.82)";
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, 6);
    ctx.fill();
    ctx.strokeStyle = "rgba(148, 163, 184, 0.45)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "#e2e8f0";
    ctx.fillText(text, w / 2, h / 2 + 0.5);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.renderOrder = 998;
    // Fixed world HEIGHT (not width) so the plaque text stays the same size regardless of how
    // long the preset name is; width follows the texture aspect ratio.
    const worldH = 0.34;
    sprite.scale.set(worldH * (w / h), worldH, 1);
    return sprite;
  }

  /**
   * Size a gallery mannequin's head label to a constant on-screen height regardless of text
   * length (unlike {@link syncNameLabelScaleAndPosition}, which shrinks height to fit width and
   * makes long preset names hard to read). Position sits just below the identicon like a real
   * nameplate.
   */
  private layoutGalleryHeadLabel(g: THREE.Group): void {
    const nameSprite = g.userData.nameSprite as THREE.Sprite | undefined;
    if (!nameSprite) return;
    const tw = nameSprite.userData.nameLabelTexW as number | undefined;
    const th = nameSprite.userData.nameLabelTexH as number | undefined;
    if (!tw || !th) return;
    nameSprite.visible = true;
    const worldH = this.pixelToWorldY(NAME_LABEL_SCREEN_HEIGHT_PX);
    const worldW = worldH * (tw / th);
    nameSprite.scale.set(worldW, worldH, 1);
    const gapWorld = this.pixelToWorldY(NAME_GAP_BELOW_IDENTICON_PX);
    nameSprite.position.y = -gapWorld - worldH / 2;
  }

  /**
   * Size the gallery chat-bubble demo with the same screen-relative scaling real chat bubbles
   * use ({@link syncChatBubbleScaleAndPosition}), so it matches in-game bubbles and the nameplate
   * demo rather than a fixed world size that looks oversized when zoomed in.
   */
  private layoutGalleryChatBubble(
    g: THREE.Group,
    chatBubble: {
      sprite: THREE.Sprite;
      width: number;
      height: number;
    }
  ): void {
    const tw = chatBubble.width;
    const th = chatBubble.height;
    const targetScreenHeight = Math.max(CHAT_BUBBLE_MIN_HEIGHT_PX, th);
    const worldH = this.pixelToWorldY(targetScreenHeight);
    let worldW = worldH * (tw / th);
    const maxW = this.pixelToWorldX(CHAT_MAX_WIDTH_SCREEN_PX);
    if (worldW > maxW) worldW = maxW;
    chatBubble.sprite.scale.set(worldW, worldH, 1);
    const avatarTop = this.avatarIdenticonWorldDiameter();
    chatBubble.sprite.position.set(0, avatarTop + 0.12 + worldH / 2, 0);
    chatBubble.sprite.renderOrder = 1000;
  }

  private updateCosmeticGallery(dt: number): boolean {
    if (this.cosmeticGalleryEntries.length === 0) return false;
    const now = performance.now();
    let active = false;
    if (this.updateAtelier(now)) active = true;
    this.updateGalleryTryOnProximity();
    if (this.galleryTryOnDeployableFx?.root && this.selfMesh) {
      this.galleryTryOnDeployableFx.root.position.set(
        this.selfMesh.position.x,
        0,
        this.selfMesh.position.z
      );
      this.galleryTryOnDeployableFx.root.rotation.y = now * 0.00035;
      active = true;
    }
    for (const entry of this.cosmeticGalleryEntries) {
      if (entry.priceTag) this.layoutGalleryPriceTag(entry);
      if (entry.showcase.kind === "floor") {
        if (entry.deployableFx?.root) {
          entry.deployableFx.root.rotation.y = now * 0.00035;
          active = true;
        }
        continue;
      }
      const g = entry.group;
      if (!g) continue;
      if (updateCosmeticAuraForGroup(g, now)) active = true;
      const pace = entry.showcase.trailPaceTiles;
      if (pace && pace > 0) {
        if (entry.galleryLaneDir === undefined) entry.galleryLaneDir = 1;
        const zMin = entry.showcase.z;
        const zMax = entry.showcase.z + pace;
        let nz = g.position.z + entry.galleryLaneDir * SERVER_PLAYER_MOVE_SPEED * dt;
        if (nz >= zMax) {
          nz = zMax;
          entry.galleryLaneDir = -1;
        } else if (nz <= zMin) {
          nz = zMin;
          entry.galleryLaneDir = 1;
        }
        g.position.x = entry.showcase.x;
        g.position.z = nz;
        entry.player.x = g.position.x;
        entry.player.z = g.position.z;
        active = true;
        syncCosmeticLoadoutVfx(g, entry.player, true);
        const trailPreset = cosmeticTrailPresetForGroup(g);
        if (trailPreset) {
          tickCosmeticTrailForAvatar(
            this.scene,
            g,
            g.position.x,
            g.position.y,
            g.position.z,
            now
          );
          if (updateCosmeticTrailPuffsForGroup(g, now)) active = true;
        }
      }
      // Keep labels at a constant on-screen size at any zoom (gallery groups are not in
      // `this.others`, so they miss the normal name-label refresh and would otherwise freeze
      // at whatever scale the zoom happened to be when the room loaded).
      if (g.userData.nameSprite) this.layoutGalleryHeadLabel(g);
      if (entry.chatBubble) {
        this.layoutGalleryChatBubble(g, entry.chatBubble);
      }
    }
    return active;
  }
}
