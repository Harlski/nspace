import { currentDayNightState, isNight, type DayNightState } from "./dayNight.js";
import { getNimUsdRate } from "./nimUsdRate.js";
import {
  GoldRooms,
  GoldRoomStore,
  goldPayments,
  type GoldAdminView,
  type GoldHost,
  type GoldOutMsg,
  type GoldRoomMode,
  type GoldSubResult,
} from "./goldRoom/index.js";
import { isTelegramConfigured, sendTelegramPlainText } from "./telegramNotify.js";
import { isJackpot } from "./mineJackpot.js";
import { Waves } from "./waves.js";
import { pickArrivalTile } from "./arrivalSpot.js";
import { pickFollowLanding } from "./followLanding.js";
import { arcadeExists, arcadeOpen, featureOpen, featuresFor, hallDoorwayStands, hallGameInArcade, hallGameOpen } from "./connected/access.js";
import { areFriends, createFriendsService } from "./connected/friends.js";
import { Homes, type HomesHost } from "./connected/homes.js";
import { homeBlockProps, sceneBlock, type HomeBlock } from "./connected/homesLooks.js";
import { Courses, COURSES_MESSAGE_MAX_BYTES } from "./connected/courses.js";
// hall: games of our own, each run in a room of its own (docs/experience-hall.md - grep "hall:")
import { placeEvents } from "./hall/achievements.js";
import { HALL_GAMES, behindHallBanner, hallBannerId, hallGameSwitch, type HallWorldId } from "./hall/catalog.js";
import { ExperienceHall, HALL_MESSAGE_MAX_BYTES } from "./hall/hall.js";
import type { HallReplay } from "./hall/wire.js";
import { ARCADE_ROOM_ID, ARCADE_ROOM_IDS, arcadePlan, isArcadeRoomId, planArcade } from "./guests/arcadeRoom.js";
import { isArcadeGuest } from "./guests/ids.js";
import { guestNameFor } from "./guests/names.js";
import { guestMay, guestMayBeIn } from "./guests/rules.js";
import { EXPERIENCE_HALL_ROOM_ID, hallLayout, hallSky, isHallRunRoomId, keepHallLayout, type HallBlock, type HallLayout } from "./hall/rooms.js";
import {
  isEarnedEntryRoom,
  listOnlinePlayersFor,
  type OnlinePlayerWire,
  type OnlineRealPlayer,
  type OnlineRoomAccess,
} from "./onlinePlayers.js";
import { currentHolidayState, type HolidayState } from "./holidayCalendar.js";
import { findMapWalk } from "./mapWalk.js";
import {
  advanceWanderer, allowsWanderers, NPC_REST_MS, pickNpcSpawn, planWander, type Wanderer,
} from "./npcWandering.js";
import { allowedBots, limitBots, runningBotScript } from "./roomBots.js";
import { observed, observeWork } from "./addons/host.js";
import { reportSlowWork } from "./adminSystemMonitor.js";
import { randomBytes, randomInt } from "node:crypto";
import type { RawData, WebSocket } from "ws";
import {
  isValidTeleporterLandingHint,
  resolveTeleporterLanding,
  parsePlacedKey,
  type TeleporterLandingContext,
} from "./teleporterLanding.js";
import { pickReturnTile, type ReturnTeleporter } from "./teleporterReturn.js";
import {
  DIE_REST_MS,
  dieWire,
  isWalkingTo,
  MAX_DICE,
  newDie,
  rollFace,
  rollMs,
  rollTo,
  rollWire,
  tileAhead,
  type DieRoll,
  type DieWire,
} from "./dice/index.js";
import {
  blockKey,
  canPlaceTeleporterAt,
  canPlaceTeleporterFoot,
  floorWalkableTerrain,
  floorWalkableTerrainForMover,
  type FloorBrushSize,
  floorBrushTiles,
  inTileBounds,
  inferTerrainStartLayer,
  isBaseTile,
  isOrthogonallyAdjacentToTile,
  isWalkableTile,
  cubeRotationForPlainCube,
  clampHexRadiusScale,
  clampSphereRadiusScale,
  clampPyramidBaseScale,
  GATE_AUTH_MAX,
  gateWirePayload,
  normalizeBlockPrismParts,
  normalizeGateConfig,
  pathfindTerrain as pathfindTerrainUntimed,
  level1SurfaceOpen,
  snapToTile,
  STACK_MAX_LEVEL,
  stackEntriesAt,
  terrainObstacleHeight,
  tileHasPlacedBlocks,
  tileKey,
  type PathfindMoverContext,
  type TerrainProps,
  type ExtraWalkableRef,
} from "./grid.js";
import { timedBlockKeys } from "./timedBlocks.js";
import {
  DEFAULT_INTEREST_HALF_TILES,
  interestChunksFromRect,
  TELESCOPE_MAX_INTEREST_HALF_TILES,
  parseTileKeyXZ,
  roomUsesSpatialInterest,
  tileInInterestChunks,
  type ViewInterestRect,
} from "./interestChunks.js";
import { ChunkIndexedMap, keysInChunks, parseKeyXZ } from "./chunkIndexedMap.js";
import {
  createOfficialRoomWithSize,
  createRoomWithSize,
  getDoorsForRoom,
  isClosedPublicRoomsHall,
  getRoomBaseBounds,
  HUB_ROOM_ID,
  hasRoom,
  isHubSpawnSafeZone,
  isBuiltinRoomId,
  isPlayerCreatedRoom,
  playerRoomCanGrowTo,
  isLandRoomId,
  isOverspaceRoomId,
  isWildsRoomId,
  listDeletedRoomDefinitions,
  listRoomDefinitions,
  normalizeRoomId,
  registerPlaySpaceRoomRuntime,
  clearPlaySpaceRoomRuntime,
  getPlaySpaceRoomRuntime,
  setPlaySpaceJoinSpawn,
  setPlaySpaceBackground,
  type RoomBounds,
  type RoomDefinition,
} from "./roomLayouts.js";
import {
  getBuiltinRoomBackgroundState,
  isBuiltinRoomBuilder,
  patchBuiltinRoomSettings,
} from "./builtinRoomNames.js";
import {
  allowActorRoomBackgroundHueEdit,
  allowActorRoomJoinSpawnEdit,
  getDynamicRoomBackgroundState,
  getDynamicRoomJoinSpawn,
  getDynamicRoomOwnerAddress,
  hasDynamicRoom,
  hasDynamicRoomEntry,
  isDynamicRoomBuilder,
  normalizeBackgroundHuePatch,
  normalizeBackgroundNeutralPatch,
  restoreDynamicRoom,
  getDynamicRoomLand,
  listDynamicLandRoomIds,
  setDynamicRoomLand,
  softDeleteDynamicRoom,
  updateDynamicRoomMetadata,
  getDynamicRoomDeployablesAllowed,
  forceDynamicRoomPrivate,
  getDynamicRoomListingMeta,
  isPrivateDynamicRoom,
  listRoomsOwnedBy,
  listDynamicRooms,
  runsDynamicRoom,
  type RoomBackgroundNeutral,
} from "./roomRegistry.js";
import {
  PUBLIC_DIRECTORY_ROOM_ID,
  PUBLIC_DIRECTORY_SPAWN,
  DIRECTORY_PODIUM_FLOOR_RGB,
  directoryPodiumFloorTiles,
  directoryRankingSchedule,
  directoryShownPlayerCount,
  nextDirectoryPodium,
  reconcilePublicDirectory,
  DIRECTORY_HUB_RETURN,
} from "./publicDirectory.js";
import {
  canEnablePublicVisibility,
  MIN_BUILDS_FOR_PUBLIC,
  publicBuildGateMessage,
  publicBuildGateCreateMessage,
} from "./roomBuildScore.js";
import {
  getRoomThumbsUpCount,
  likesSeenByOwner,
  loadRoomThumbsUp,
  noteLikesSeen,
  toggleRoomThumbsUp,
  viewerHasRoomThumbedUp,
} from "./roomThumbsUp.js";
import {
  consumePublicDemotionNotices,
  loadPublicDemotionNoticesStore,
  runRoomPublicBuildGateMigration,
} from "./roomPublicDemotion.js";
import {
  deployRejectMessage,
  getDeployCooldownRemainingMs,
  recordCosmeticDeploy,
  validateCosmeticDeploy,
} from "./cosmeticDeploy.js";
import {
  ensureAchievementRewardEntitlements,
  ensureOnboardingCompleteAchievements,
  evaluateVisitDayAchievements,
  fireAchievementEvent,
  getAchievementCounterValue,
  isAchievementEligibleWallet,
  recordBlockMined,
  recordBlockPlaced,
  recordChatMessageSent,
  queueBillboardDwellMs,
  queueDistinctTilesWalked,
  queueOwnedFloorAdded,
  recordBagItemUsed,
  recordChristmasVisit,
  recordJackpot,
  recordLandVisitor,
  recordVoxelText,
  recordWildsProgress,
  recordExplorationDoorFromSpawn,
  recordExplorationRoomEntry,
  recordFieldGoalPayout,
  recordFieldGoalScored,
  recordFloorRecolored,
  recordGatekeeperOpen,
  recordImpatientMiner,
  recordMatchChallengeStarted,
  recordMatchEnd,
  recordMineCooldownAttempt,
  recordOutfieldTilesWalked,
  recordOwnedRoomBlockPlaced,
  recordPixelPaintAchievements,
  recordPixelPainted,
  recordPrefabPublished,
  recordPrefabStampedByOther,
  recordRoomCreatedForDeluxe,
  recordRoomJoinSpawnForDeluxe,
  recordSignboardOpened,
  recordSignpostPlaced,
  recordTeleporterActivated,
  recordTerrainShapePlaced,
  uncountPlacedBlock,
  recordTeleporterWarp,
  recordTrustCircleWalk,
  evaluateOwnedRoomStateAchievements,
  recordPublicRoomVisitor,
  recordRoomToRoom,
  tickExplorationDailyRollover,
  totalPointsForWallet,
  type AchievementUnlockWire,
  type MatchEndParticipantInput,
  getPublicAchievementSummary,
  countAchievementSeenWithPrefix,
  setAchievementGames,
} from "./achievementStore.js";
import type { AchievementEventKey } from "./achievementDefinitions.js";
import { hueBucketFromColorRgb, terrainShapeKindFromPrism } from "./worldcraftAchievementEvaluator.js";
import { recordLoginStreakForWallet } from "./loginStreakStore.js";
import {
  isRushHourFieldGoal,
  isUnderdogCountryAtGoalTime,
} from "./fieldGoalAchievementEvaluator.js";
import { explorationRoomSeenKey, isKnockKnockEligibleVisit } from "./explorationAchievementEvaluator.js";
import {
  isBetweenUsEligibleWhisper,
  isComeOnInHostEligible,
  isTakeALookEligibleProfileView,
} from "./socialPlaySpaceAchievementEvaluator.js";
import { achievementCelebrationCount } from "./achievementCelebration.js";
import { dailyShaperDealFeatured, getCatalogEntry, getPublicLoadoutForWallet, listEntitlements } from "./cosmeticStore.js";
import {
  COSMETIC_GALLERY_DEFAULT_SPAWN,
  COSMETIC_GALLERY_ROOM_ID,
  cosmeticGalleryWelcomeExtras,
  isCosmeticGalleryRoom,
  isShaperReachable,
  canEnterShaper,
  resolveCosmeticGalleryJoinCode,
} from "./cosmeticGallery.js";
import { atelierBlockedTiles, atelierFloorColors } from "./shaperAtelier.js";
import { isShopPubliclyOpen } from "./shopAccess.js";
import {
  isJoinCode,
  isLegacyPlaySpaceSlug,
  normalizeJoinCode,
  walletRoomIdFromJoinCode,
} from "./joinCode.js";
import { generateMaze } from "./mazeGenerator.js";
import {
  loadWorldState,
  registerWorldStateRefs,
  hasPixelCheckerboardFloorMigration,
  hasPixelImplicitFloorMigration,
  hasPixelNeutralFloorMigration,
  markPixelCheckerboardFloorMigration,
  markPixelImplicitFloorMigration,
  markPixelNeutralFloorMigration,
  schedulePersistWorldState,
  scheduleRoomSave as persistRoomSave,
} from "./worldPersistence.js";
// atlas: the world map (`connected/atlas.ts`)
import { connectedDb } from "./connected/database.js";
import { Atlas, type AtlasActivity, type AtlasSource } from "./connected/atlas.js";
import {
  enqueueBlockClaimPayIntent,
  enqueuePayIntent,
  getPayoutWalletBalanceLuna,
  getPendingQueueTotals,
  isPayoutSenderConfigured,
  peekPayoutBalanceCacheLuna,
  LUNA_PER_NIM,
} from "./payoutGateway.js";
import {
  CAMPAIGN_IMPRESSION_BATCH_MAX,
  recordCampaignImpressions,
  recordCampaignLinkClick,
} from "./campaignAnalyticsStore.js";
import {
  ANALYTICS_EVENT_KINDS,
  beginSession,
  endSession,
  logGameplayEvent,
} from "./eventLog.js";
import { censorChat, isEmptyAfterCensor } from "./profanityFilter.js";
import { applyStoredChatSubstitution } from "./chatSubstitutionStore.js";
import {
  getPlayerLastSession,
  PLAYER_RECONNECT_GRACE_MS,
  setPlayerLastSession,
  type PlayerLastSession,
} from "./playerLastSessionStore.js";
import { ensurePixelPaintBaseline, logPixelPaint } from "./pixelPaintLog.js";
import {
  invalidatePixelBoardPngCache,
  setPixelBoardColorSource,
} from "./pixelBoardImage.js";
import {
  formatNpcDisplayName,
  npcDisplayNameBase,
  pickGuestDisplayName,
} from "./guestNames.js";
import { walletDisplayName } from "./walletDisplayName.js";
import {
  getEffectivePlayerDisplayName,
  getRecentAliases,
  findWalletByCustomUsername,
  getEffectivePlayerDisplayNames,
} from "./playerProfileStore.js";
import { isChannelMuted } from "./moderationStore.js";
import {
  blockClaimAccessDeniedReason,
  BLOCK_CLAIM_MSG_GUEST,
} from "./blockClaimAccess.js";
import {
  BLOCK_CLAIM_MSG_MINING_CHALLENGE,
  clearMiningChallengeForSelf,
  considerGameplayBegin,
  openMiningChallengeForSelf,
  passMiningChallenge,
  turnstileSiteKeyForClient,
} from "./miningChallenge.js";
import {
  claimTile,
  getClaimsInBounds,
  loadCanvasClaims,
  clearAllClaims,
} from "./canvasCanvas.js";
import {
  CANVAS_ROOM_ID,
  CHAMBER_DEFAULT_SPAWN,
  CHAMBER_ROOM_ID,
  HUB_MAZE_EXIT_SPAWN,
  MAZE_START,
  PIXEL_ROOM_ID,
  PIXEL_DEFAULT_SPAWN,
  PIXEL_HUB_TELEPORTER,
} from "./roomLayouts.js";
// worldcup: seasonal soccer (feature-flagged, deletable - grep "worldcup")
import {
  WORLDCUP_ENABLED,
  FIELD_ROOM_ID as WORLDCUP_FIELD_ROOM_ID,
  FIELD_BOUNDS as WORLDCUP_FIELD_BOUNDS,
  FIELD_OUTFIELD_MARGIN as WORLDCUP_FIELD_OUTFIELD_MARGIN,
  FIELD_GOALS as WORLDCUP_FIELD_GOALS,
  GOALIE as WORLDCUP_GOALIE,
  GOALIE_SENTINEL_ADDRESS as WORLDCUP_GOALIE_SENTINEL,
  GOALIE_STATE_BROADCAST_MIN_MS as WORLDCUP_GOALIE_STATE_BROADCAST_MIN_MS,
  GOAL_REWARD as WORLDCUP_GOAL_REWARD,
  MATCH as WORLDCUP_MATCH,
  WORLDCUP_GOALIE_MODE,
  isMatchPitchRoomId as worldcupIsMatchPitch,
  makeMatchPitchRoomId as worldcupMakeMatchPitchRoomId,
  type GoalZone as WorldcupGoalZone,
} from "./worldcup/config.js";
import {
  MOSQUITO_TAG_ENABLED,
  TAG_DEFAULTS,
  applyMosquitoTagEvent,
  evaluateMosquitoTagAchievementEvents,
  getMosquitoTag,
  isPlayerInTag,
  mosquitoTagAllowedInRoom,
  mosquitoTagOccupiedTileKeys,
  participantRoomLocked,
  roomsWithMosquitoTag,
  tagWireSnapshot,
  walkSpeedMul,
  type MosquitoTagWire,
  type TagEvent,
} from "./mosquitoTag/index.js";
import { isGameWorldRoomId } from "./gameWorlds.js";
import {
  ADDON_CALL_MAX_BYTES,
  communityGameIsOn,
  createCommunityGames,
  type GamesMsg,
  type GamesWelcome,
  type LeapMsg,
  type AddonListEntry,
} from "./communityGames/index.js";
// wilds: dev gathering / building / PvE room (feature-flagged, deletable - grep "wilds")
import {
  WILDS_ENABLED,
  WILDS_INBOUND_TYPES,
  WILDS_NIM_REWARD_SCALE,
  WILDS_ROOM_ID,
  WILDS_HUB_DOOR,
  WILDS_SPAWN,
  WILDS_TICK_MS,
  WILDS_ZONES,
  OVERSPACE_BOUNDS,
  OVERSPACE_PORTAL,
  OVERSPACE_ROOM_ID,
  OVERSPACE_SCENERY,
  OVERSPACE_SPAWNS,
  Overspace,
  overspaceExtraFloor,
  WildsWorld,
  loadWildsSnapshot,
  scheduleWildsPersist,
  wildsFloorColors,
  wildsStaticBlockedTiles,
  wildsUtcDay,
  type WildsBoardWire,
  type WildsEngine,
  type WildsHost,
  type WildsOutMsg,
  type WildsZoneDef,
} from "./wilds/index.js";
// land: shared map of player-owned zones (feature-flagged pilot - grep "land")
import { getConnectedModeSetting, getLandDefaults, isPlayerBlocksEnabled } from "./adminRuntimeSettingsStore.js";
import { PlayerBlocks } from "./playerBlocks.js";
import {
  canEnterLand,
  LAND_ROOM_ID,
  LAND_SPAWN,
  LandStore,
  LandWorld,
  landMode,
  landPayments,
  type LandPayments,
  plazaFloor,
  rectHas,
  type LandEditProblem,
  type LandHost,
  type LandProgress,
  type LandLateOrder,
  type LandAdminView,
  type LandOutMsg,
  type LandPricingView,
} from "./land/index.js";
import {
  DIRECT_INVITE_ENABLED,
  buildInviteStateWire,
  closeInvite,
  generateGuestId,
  getInviteBySlug,
  getParticipant,
  getParticipantByWallet,
  isInviteLobbyRoomId,
  joinInviteAsWallet,
  markGuestJoinedLobby,
  markHostJoinedLobby,
  markHostLeftLobby,
  removeInviteParticipant,
  expireInvitePastTtl,
  listOpenInvites,
  type DirectInviteRecord,
} from "./directInvite/index.js";
import {
  INVITE_LOBBY_PREFIX,
} from "./directInvite/config.js";
import {
  applyBuildShell,
  buildShellFromLayoutSnapshot,
  getDefaultPlaySpaceTemplate,
  getPlaySpaceTemplate,
  initPlaySpaceTemplateStore,
  type BuildShell,
} from "./playSpaceTemplate/index.js";
import {
  applyDefaultTutorialTemplateToRuntimeShell,
  initTutorialTemplateStore,
  patchDefaultTutorialTemplateJoinSpawn,
  patchDefaultTutorialTemplateBackground,
} from "./tutorialTemplate/store.js";
import {
  TUTORIAL_ROOM_ID,
  isTutorialFeatureEnabled,
  isTutorialRuntimeRoomId,
  isTutorialStagingRoomId,
  isTutorialBuilderWallet,
  canEditTutorialRoomContent,
} from "./tutorial/config.js";
import {
  buildTutorialWelcomeForConn,
  teleporterMayTargetTutorialRoom,
  tutorialBypassBalancePeek,
  tutorialGateMayOpen,
  tutorialJoinRoomAllowed,
  tutorialLessonSuppressesChat,
  tutorialMaybeCompleteOnHubEntry,
  tutorialRoomHiddenFromCatalog,
  tutorialTryFinalizeMineClaim,
} from "./tutorial/roomsIntegration.js";
import type { TutorialWelcome } from "./tutorialSessionService.js";
import {
  defaultUnlockPadConfig,
  forgetUnlockPadInstance,
  listUnlockPadInstanceIdsForWallet,
  normalizeUnlockPadConfig,
  type UnlockPadConfig,
} from "./unlockPad/index.js";
import { setUnlockPadLookup } from "./unlockPad/fulfill.js";
import {
  clearRoomAttentionMarkersGlobal,
  listRoomAttentionMarkers,
  moveRoomAttentionMarker,
  removeRoomAttentionMarker,
  replaceRoomAttentionMarkers,
  upsertRoomAttentionMarker,
  type AttentionMarker,
} from "./attentionMarker/index.js";
import {
  addRoomNoWalkFloor,
  clearRoomNoWalkFloorGlobal,
  listRoomNoWalkFloor,
  listRoomNoWalkFloorKeys,
  noWalkFloorReadonly,
  removeRoomNoWalkFloor,
  replaceRoomNoWalkFloor,
} from "./noWalkFloor/index.js";
import { canPaintNoWalkFloor } from "./noWalkFloor/policy.js";
import {
  PLAY_SPACE_BACKGROUND_HUE_DEG,
  PLAY_SPACE_SPAWN,
} from "./directInvite/playSpaceLayout.js";
import {
  initMatchState as worldcupInitMatchState,
  matchTimeRemainingMs as worldcupMatchTimeRemainingMs,
  reduceMatch as worldcupReduceMatch,
  type MatchConfig as WorldcupMatchConfig,
  type MatchOutcome as WorldcupMatchOutcome,
  type MatchPhase as WorldcupMatchPhase,
  type MatchSide as WorldcupMatchSide,
  type MatchState as WorldcupMatchState,
} from "./worldcup/match.js";
import {
  matchSpawn as worldcupMatchSpawn,
  scoringSideForGoal as worldcupScoringSideForGoal,
} from "./worldcup/matchPitch.js";
import {
  decideAndCommitGoalReward as worldcupDecideGoalReward,
  loadGoalRewards as loadWorldcupGoalRewards,
} from "./worldcup/goalReward.js";
import type { GoalRewardDecision } from "./worldcup/goalReward.js";
import {
  enqueueGameplayPayIntent,
  loadDailyEarnAllowance,
  peekDailyEarnRemaining,
  decideAndCommitGameplayEarn,
} from "./dailyEarnAllowance.js";
import { playerLevelFromPoints, canBeginClaimableBlockEarn } from "./playerLevel.js";
import {
  addUndoStep,
  buildUndoOpenTo,
  endUndoStep,
  keepPlacedCredit,
  undoSteps,
  undoStepsOnArrival,
  undoStepsOnDisconnect,
  type Levels,
  type PlacedCredit,
  type UndoKind,
  type UndoTile,
} from "./buildUndo.js";
import { membershipOpenTo, noteVisit, roomLimitFor, visitsLeft } from "./membership/access.js";
import { MEMBERSHIP_PERKS, type MembershipLevel } from "./membership/levels.js";
import { memberDiscountPct, membershipLevelOf } from "./membership/store.js";
import {
  goalieCollider as worldcupGoalieCollider,
  goalieLineX as worldcupGoalieLineX,
  initGoalieState as worldcupInitGoalieState,
  stepGoalie as worldcupStepGoalie,
  type GoalieState as WorldcupGoalieState,
} from "./worldcup/goalie.js";
import {
  addPlacedBall as worldcupAddPlacedBall,
  ballsToWire as worldcupBallsToWire,
  clearRoomBalls as worldcupClearRoomBalls,
  getBalls as worldcupGetBalls,
  loadBalls as loadWorldcupBalls,
  removeBall as worldcupRemoveBall,
  roomHasBalls as worldcupRoomHasBalls,
  spawnMatchBall as worldcupSpawnMatchBall,
  type BallWire as WorldcupBallWire,
} from "./worldcup/ballStore.js";
import {
  forgetRoomBallBroadcast as worldcupForgetRoomBallBroadcast,
  tickRoomBalls as worldcupTickRoomBalls,
} from "./worldcup/ballTick.js";
import {
  getPlayerCountry as worldcupGetPlayerCountry,
  getPreviousDayWinner as worldcupGetPreviousDayWinner,
  getTopCountries as worldcupGetTopCountries,
  isValidCountryCode as worldcupIsValidCountryCode,
  loadScores as loadWorldcupScores,
  recordGoal as worldcupRecordGoal,
  rolloverIfNeeded as worldcupRolloverIfNeeded,
  setCountry as worldcupSetCountry,
} from "./worldcup/scoreStore.js";
import {
  deleteDesign,
  designToWire,
  loadDesigns,
  publishDesign,
  updateDesignVisibility,
} from "./designs.js";
import { planDesignStampInRoom } from "./designPlacement.js";
import type { DesignKind } from "./designSnapshot.js";
import {
  createSignboard,
  deleteSignboard,
  getSignboardAt,
  getSignboardById,
  getSignboardsForRoom,
  loadSignboards,
  SIGNBOARD_MESSAGE_MAX_LEN,
  updateSignboard,
  updateSignboardPosition,
  replaceSignboardsInArea,
} from "./signboards.js";
import {
  BILLBOARD_LIVE_CHART_PLACEHOLDER_SLIDE,
  parseBillboardLiveChartFromMessage,
} from "./billboardLiveChart.js";
import {
  billboardToWire,
  createBillboard,
  deleteBillboard,
  footprintTileCoords,
  GAME_BANNER_SLIDE,
  gameBannersIn,
  getBillboardAtTile,
  getBillboardById,
  getBillboardsForRoom,
  hasBillboardFootprintConflict,
  isAllowedBillboardImageUrl,
  isManagedCampaignBillboard,
  PATRONS_BOARD_SLIDE,
  patchBillboardRecord,
  loadBillboards,
  setBannerGame,
  setBillboardContent,
  type Billboard,
  type BillboardOrientation,
} from "./billboards.js";
import {
  bindSaleDisplay,
  clearSaleDisplayBind,
  createSaleDisplay,
  deleteSaleDisplay,
  flushSaleDisplaysSync,
  getSaleDisplayById,
  listSaleDisplaysWire,
  loadSaleDisplays,
  moveSaleDisplay,
  setSaleDisplayWalk,
  type SaleDisplayWire,
} from "./saleDisplays.js";
import { canPlaceSaleDisplay } from "./saleDisplays/policy.js";
import {
  getBillboardAdvertById,
  parseBillboardAdvertIdsFromMessage,
  validateAdvertRotationVisitHttps,
} from "./billboardAdvertsCatalog.js";
import { compileRotationSet } from "./rotationSetCompile.js";
import { getRotationSetById } from "./rotationSetStore.js";
import {
  isWithinBillboardProximity,
  otherPresentWalletsFromOccupants,
} from "./miningPixelAchievementEvaluator.js";
import {
  clearVoxelTextsForRoom,
  countVoxelTextsForRoom,
  getVoxelTextsForRoom,
  loadVoxelTexts,
  type VoxelTextSpec,
} from "./voxelTexts.js";
import {
  deleteVoxelText,
  placeVoxelText,
  updateVoxelText,
  voxelTextOwnLimit,
  type VoxelTextActor,
  type VoxelTextErrorCode,
  type VoxelTextResult,
} from "./voxelTextActions.js";
import { loadMazeRecords, recordMazeCompletion } from "./mazeRecords.js";
import { isAdmin } from "./config.js";
import {
  recordGameWsInbound,
  recordGameWsOutbound,
  utf8ByteLengthOfWsData,
} from "./gameWsMetrics.js";
import {
  buildMoveAbortFromPlayer,
  shouldEmitMoveAbort,
  type MoveAbortOutMsg,
} from "./moveAbortBroadcast.js";
import {
  CUT_MOVEMENT_STREAM,
  presenceDeltaPlayers,
  shouldIncludeInTickStateDelta,
} from "./cutMovementStream.js";
import {
  MOVE_ORDER_BROADCAST,
  shouldDuplicateInFlightMoveOrder,
  shouldEmitMoveOrder,
} from "./moveOrderBroadcast.js";
import { buildInFlightMoveOrder, nextWalkId } from "./inFlightMoveOrder.js";
import {
  buildPoseHeartbeatOutMsg,
  buildPoseHeartbeatPlayer,
  heartbeatDue,
  heartbeatWalkingState,
  type PoseHeartbeatOutMsg,
} from "./pathPoseHeartbeat.js";
import {
  buildMovementWatchAcceptedClick,
  buildMovementWatchActive,
  buildMovementWatchClear,
  buildMovementWatchRejectedClick,
  buildMovementWatchSnapshot,
  buildMovementWatchWalkFromConn,
  canSubscribeMovementWatch,
  countMovementWatchSubscribers,
  filterMovementWatchRecipients,
  movementWatchDestKey,
  noteMovementWatchMarkerShown,
  parseMovementWatchClientIntentReason,
  shouldShowMovementWatchMarker,
  takeMovementWatchClickInterval,
  clearMovementWatchClickInterval,
  type MovementWatchClickIntervalState,
  type MovementWatchClickThrottleState,
  type MovementWatchOutMsg,
  type MovementWatchRejectReason,
} from "./movementWatch.js";
import {
  adminInvisibleToggleRecipientAction,
  canToggleAdminInvisible,
  playerVisibleToViewer,
  playersVisibleToViewer,
  shouldSuppressChatBubble,
  worldMutationsBlockedByInvisibility,
} from "./adminPresence.js";
import {
  frozenCueVisibleToViewer,
  mayFreezeTarget,
  movementBlockedByFreeze,
} from "./adminFreeze.js";
import { stepHumanAlongPath } from "./pathPosition.js";
import { haltPathVelocity } from "./pathHalt.js";
import {
  ANALYTIC_PATH_SKIP_STEPPING,
  applyPoseToPlayer,
  gameplayPoseFromConn,
  overlayGameplayPose,
  snapshotPathMoveBegin,
  tickAnalyticPathHuman,
  resolveConnPathMoveAt,
  type ConnPathMoveState,
} from "./playerPathPose.js";
import {
  isPlausibleClick,
  noteBlockedClick,
  REPLAY_EVENT_KINDS,
  walkPayloadForLog,
  type BlockedClickState,
  type SessionDevice,
} from "./replayCapture.js";
import { TraceWriter, type TraceThrottle } from "./replay/playTrace.js";
import { deedOf, roomDeedsOf, type Deed, wildsKill } from "./replay/deeds.js";
import { noteRefusal, refusalOf, type Refusal, type RefusalThrottle } from "./replay/refusals.js";
import { standOf, WildsTold } from "./replay/wildsTold.js";
import { isDiskLow } from "./replay/retention.js";
import { RoomRecorder, type Keyframe, type Msg as RecordedMsg } from "./replay/roomRecorder.js";
import { isPlayTraceEnabled, isRoomRecordingEnabled } from "./adminRuntimeSettingsStore.js";
import {
  BLOCK_COLOR_BILLBOARD_SLAB_RGB,
  BLOCK_COLOR_EXIT_PORTAL_RGB,
  BLOCK_COLOR_MAZE_RGB,
  BLOCK_COLOR_SIGNPOST_RGB,
  clampColorRgb,
  DEFAULT_BLOCK_COLOR_RGB,
  DEFAULT_GATE_BLOCK_COLOR_RGB,
  DEFAULT_PIXEL_CENTRAL_DARK_COLOR_RGB,
  TELEPORTER_DEFAULT_PILLAR_COLOR_RGB,
  pixelImplicitFloorColorRgb,
  resolveBlockColorRgb,
  resolveTeleporterPillarColorRgb,
  resolveExtraFloorColorRgb,
} from "./blockColors.js";

/** land: one world per room with land. Up here because room migrations save rooms while this file is still loading. */
const landWorlds = new Map<string, LandWorld>();
/** goldRoom: null until the land worlds stand. */
let goldRooms: GoldRooms | null = null;
let atlasNow: Atlas | null = null;

function buildBillboardSlidesFromAdvertIds(
  ids: readonly string[]
): string[] | null {
  const slides: string[] = [];
  for (const id of ids) {
    const ad = getBillboardAdvertById(id);
    if (!ad) return null;
    let hit = "";
    for (const u of ad.slides) {
      const t = String(u).trim();
      if (isAllowedBillboardImageUrl(t)) {
        hit = t;
        break;
      }
    }
    if (!hit) return null;
    slides.push(hit);
  }
  return slides;
}

const MOVE_SPEED = 5;
/** NPCs move 20% slower than human path-follow speed. */
const NPC_MOVE_SPEED = MOVE_SPEED * 0.8;
const TICK_MS = 50;
/**
 * Min interval between tick-driven full-room `state` broadcasts (JSON over WS).
 * Simulation still runs every {@link TICK_MS}; this only limits how often clients
 * receive position snapshots. Override with `STATE_BROADCAST_MIN_MS` (e.g. 200).
 */
const STATE_BROADCAST_MIN_MS = Math.max(
  TICK_MS,
  Math.floor(Number(process.env.STATE_BROADCAST_MIN_MS ?? "120"))
);

/**
 * Temporary: refuse new vertical billboards and horizontal→vertical updates.
 * Match `BILLBOARD_VERTICAL_PLACEMENT_TEMP_DISABLED` in `client/src/game/billboardPlacementFlags.ts`.
 */
const BILLBOARD_VERTICAL_PLACEMENT_TEMP_DISABLED = true;

/** Set `STATE_BROADCAST_DELTA=0` to always send full `state` on ticks (debug / compat). */
const USE_STATE_TICK_DELTA = process.env.STATE_BROADCAST_DELTA !== "0";

const lastTickStateBroadcastAt = new Map<string, number>();
const pendingTickStateBroadcast = new Set<string>();
/** Last tick `state` / `stateDelta` payload per room (for delta tick sends). */
const lastTickBroadcastPlayers = new Map<string, PlayerState[]>();

function clonePlayerState(p: PlayerState): PlayerState {
  return { ...p };
}

/** Ignore sub-epsilon float noise when diffing tick snapshots (avoids pointless `stateDelta`). */
const TICK_STATE_EQ_POS_EPS = 1e-5;
const TICK_STATE_EQ_VEL_EPS = 1e-8;

function nearTickCoord(a: number, b: number, eps: number): boolean {
  return Math.abs(a - b) <= eps;
}

function tickPlayerStatesEqual(a: PlayerState, b: PlayerState): boolean {
  return (
    a.displayName === b.displayName &&
    nearTickCoord(a.x, b.x, TICK_STATE_EQ_POS_EPS) &&
    nearTickCoord(a.y, b.y, TICK_STATE_EQ_POS_EPS) &&
    nearTickCoord(a.z, b.z, TICK_STATE_EQ_POS_EPS) &&
    nearTickCoord(a.vx, b.vx, TICK_STATE_EQ_VEL_EPS) &&
    nearTickCoord(a.vz, b.vz, TICK_STATE_EQ_VEL_EPS) &&
    (a.nimiqPay ?? false) === (b.nimiqPay ?? false) &&
    (a.nimSendAway ?? false) === (b.nimSendAway ?? false) &&
    (a.chatTyping ?? false) === (b.chatTyping ?? false) &&
    (a.challengeOpen ?? false) === (b.challengeOpen ?? false) &&
    (a.worldcupCountry ?? null) === (b.worldcupCountry ?? null) &&
    (a.cosmeticAura ?? null) === (b.cosmeticAura ?? null) &&
    (a.cosmeticNameplate ?? null) === (b.cosmeticNameplate ?? null) &&
    (a.cosmeticChatBubble ?? null) === (b.cosmeticChatBubble ?? null) &&
    (a.cosmeticTrail ?? null) === (b.cosmeticTrail ?? null) &&
    (a.adminInvisible ?? false) === (b.adminInvisible ?? false) &&
    (a.frozen ?? false) === (b.frozen ?? false) &&
    (a.playerLevel ?? null) === (b.playerLevel ?? null) &&
    (a.membership ?? null) === (b.membership ?? null)
  );
}

function pruneTickBaselinePlayer(roomId: string, address: string): void {
  const cur = lastTickBroadcastPlayers.get(roomId);
  if (!cur) return;
  const next = cur.filter((p) => p.address !== address);
  if (next.length === 0) lastTickBroadcastPlayers.delete(roomId);
  else lastTickBroadcastPlayers.set(roomId, next);
}

/** Keep tick delta baseline aligned with joins so the next tick rarely needs a full `state`. */
function mergeTickBaselinePlayer(roomId: string, player: PlayerState): void {
  const cur = lastTickBroadcastPlayers.get(roomId);
  if (!cur) return;
  if (cur.some((p) => p.address === player.address)) return;
  cur.push(clonePlayerState(player));
}

function replaceTickBroadcastBaseline(roomId: string): void {
  lastTickBroadcastPlayers.set(
    roomId,
    snapshotPlayers(roomId).map(clonePlayerState)
  );
}

/** Full room snapshot + refresh tick delta baseline (use for non-tick `state` sends). */
function broadcastRoomStateFull(roomId: string): void {
  broadcast(roomId, {
    type: "state",
    players: snapshotPlayers(roomId),
  });
  replaceTickBroadcastBaseline(roomId);
}

/**
 * Presence / flag change for one or more players: `stateDelta` of those players only.
 * Pose is omitted for CUT-eligible grid walkers. Tick baseline keeps the full (posed) record.
 */
function broadcastPresenceStateDelta(
  roomId: string,
  subjects: ClientConn[]
): void {
  if (subjects.length === 0) return;
  const isFieldFreeMove = worldcupIsFieldLikeRoom(roomId);
  const fullByAddr = new Map<string, PlayerState>();
  const subjectsForDelta = subjects.map((conn) => {
    const full = playerToOutState(conn, roomId);
    fullByAddr.set(conn.address, full);
    return {
      player: full,
      pathQueueLength: conn.pathQueue.length,
      isFieldFreeMove,
    };
  });
  const players = presenceDeltaPlayers({
    enabled: CUT_MOVEMENT_STREAM,
    subjects: subjectsForDelta,
  }) as PlayerState[];
  broadcast(roomId, { type: "stateDelta", players });
  for (const conn of subjects) {
    const full = fullByAddr.get(conn.address);
    if (!full) continue;
    pruneTickBaselinePlayer(roomId, conn.address);
    mergeTickBaselinePlayer(roomId, full);
  }
}

function broadcastTickStateIfAllowed(
  roomId: string,
  room: Map<string, ClientConn>,
  now: number,
  dirty: boolean
): void {
  if (room.size === 0) {
    pendingTickStateBroadcast.delete(roomId);
    lastTickStateBroadcastAt.delete(roomId);
    lastTickBroadcastPlayers.delete(roomId);
    return;
  }
  const want = dirty || pendingTickStateBroadcast.has(roomId);
  if (!want) return;
  const last = lastTickStateBroadcastAt.get(roomId) ?? 0;
  if (now - last < STATE_BROADCAST_MIN_MS) {
    if (dirty) pendingTickStateBroadcast.add(roomId);
    return;
  }

  const full = snapshotPlayers(roomId);
  const prev = lastTickBroadcastPlayers.get(roomId);
  let sendFull =
    !USE_STATE_TICK_DELTA || !prev || prev.length !== full.length;

  if (!sendFull && prev) {
    const prevSet = new Set(prev.map((p) => p.address));
    for (const p of full) {
      if (!prevSet.has(p.address)) {
        sendFull = true;
        break;
      }
    }
  }

  const changed: PlayerState[] = [];
  if (!sendFull && prev) {
    const prevByAddr = new Map(prev.map((p) => [p.address, p]));
    const connByAddr = new Map(
      [...room.values()].map((c) => [c.address, c] as const)
    );
    const isFieldFreeMove = worldcupIsFieldLikeRoom(roomId);
    let suppressedMovementOnly = false;
    for (const p of full) {
      const o = prevByAddr.get(p.address);
      if (!o) {
        changed.push(clonePlayerState(p));
        continue;
      }
      if (tickPlayerStatesEqual(o, p)) continue;
      const conn = connByAddr.get(p.address);
      const decision = shouldIncludeInTickStateDelta({
        enabled: CUT_MOVEMENT_STREAM,
        pathQueueLength: conn?.pathQueue.length ?? 0,
        isFieldFreeMove,
        prev: o,
        next: p,
      });
      if (decision.suppressedMovementOnly) suppressedMovementOnly = true;
      if (decision.include) changed.push(clonePlayerState(p));
    }
    if (changed.length === 0) {
      if (suppressedMovementOnly) replaceTickBroadcastBaseline(roomId);
      lastTickStateBroadcastAt.set(roomId, now);
      pendingTickStateBroadcast.delete(roomId);
      return;
    }
    if (changed.length === full.length) sendFull = true;
  }

  if (sendFull || !USE_STATE_TICK_DELTA) {
    broadcast(roomId, { type: "state", players: full });
  } else {
    broadcast(roomId, { type: "stateDelta", players: changed });
  }
  replaceTickBroadcastBaseline(roomId);
  lastTickStateBroadcastAt.set(roomId, now);
  pendingTickStateBroadcast.delete(roomId);
}

const CHAT_MAX = 256;
/** Room-scoped chat replayed on `welcome` (lines that also hit `broadcast` as non-bubble chat). */
const CHAT_BACKLOG_MAX_LINES = 50;
const CHAT_BACKLOG_WINDOW_MS = 10 * 60 * 1000;

type ChatBacklogLine = {
  from: string;
  fromAddress: string;
  text: string;
  at: number;
};

const chatBacklogByNormalizedRoom = new Map<string, ChatBacklogLine[]>();

/** The number (`chatSeq`) of the last line taken from each player, for `lastChatSeq` in `welcome`. */
const lastChatSeqByAddress = new Map<string, number>();

function appendChatBacklogLine(roomId: string, line: ChatBacklogLine): void {
  const key = normalizeRoomId(roomId);
  let buf = chatBacklogByNormalizedRoom.get(key);
  if (!buf) {
    buf = [];
    chatBacklogByNormalizedRoom.set(key, buf);
  }
  buf.push(line);
  const cutoff = line.at - CHAT_BACKLOG_WINDOW_MS;
  while (buf.length > 0 && buf[0]!.at < cutoff) {
    buf.shift();
  }
  while (buf.length > CHAT_BACKLOG_MAX_LINES) {
    buf.shift();
  }
}

function chatBacklogSnapshotForWelcome(roomId: string, conn: ClientConn, now: number): ChatBacklogLine[] {
  const key = normalizeRoomId(roomId);
  const buf = chatBacklogByNormalizedRoom.get(key);
  if (!buf?.length) return [];
  const cutoff = now - CHAT_BACKLOG_WINDOW_MS;
  return buf.filter((l) => l.at >= cutoff && hears(conn, l.fromAddress));
}

// ---- Block a person (`playerBlocks.ts`) ------------------------------------------------------
// The person who is blocked must not be able to tell. Every answer they get is one they also get
// from somebody who is in a private room, or who does not react.

const playerBlocks = new PlayerBlocks();
/** One tap after the other on a list is slower than this. */
const RATE_BLOCK_MS = 200;

/** `by` blocked `who`. Admins get through to everybody: they look after the place. */
function hasBlocked(by: string, who: string): boolean {
  return playerBlocks.has(by, who) && !isAdmin(who);
}

/** One of the two blocked the other: no games together, and no Go. */
function keptApart(a: string, b: string): boolean {
  return hasBlocked(a, b) || hasBlocked(b, a);
}

/** Friends and homes: they also reach people who are away. */
function hasBlockedEvenAway(by: string, who: string): boolean {
  return isPlayerBlocksEnabled() && !isAdmin(who) && playerBlocks.hasEvenAway(by, who);
}

/** How a speaker is written on the lists. Null for admins: they are heard by everybody. */
const speakerKey = (fromAddress: string): string | null => (isAdmin(fromAddress) ? null : compactAddress(fromAddress));

/** Whether this player blocked the speaker. System lines always arrive. */
const isDeafTo = (listener: ClientConn, speaker: string | null): boolean =>
  speaker !== null && listener.blocked !== null && listener.blocked.has(speaker);

/** Whether a line under this name reaches this player. */
function hears(listener: ClientConn, fromAddress: string): boolean {
  return !listener.blocked?.size || !isDeafTo(listener, speakerKey(fromAddress));
}

/** Typing dots of somebody you blocked are not shown, and an open 1v1 is not offered either way. */
function presenceBetweenBlocked(players: PlayerState[], viewer: ClientConn): PlayerState[] {
  // Null also for admins, whom nobody can block.
  if (!viewer.blocked) return players;
  return players.map((p) => {
    if ((!p.chatTyping && !p.challengeOpen) || p.address === viewer.address) return p;
    const blockedThem = hasBlocked(viewer.address, p.address);
    if (!blockedThem && !hasBlocked(p.address, viewer.address)) return p;
    const { challengeOpen: _open, chatTyping, ...rest } = p;
    return { ...rest, ...(chatTyping && !blockedThem ? { chatTyping } : {}) };
  });
}

/** A Tag Call by somebody you blocked is not there for you, until the round starts for the room. */
function tagWireFor<W extends MosquitoTagWire>(roomId: string, wire: W, viewer: ClientConn): W {
  if (wire.phase !== "calling" || !wire.caller || !hasBlocked(viewer.address, wire.caller)) return wire;
  if (isPlayerInTag(getMosquitoTag(roomId), viewer.address)) return wire;
  return { ...wire, phase: "idle", caller: null, joiners: [] };
}

function sendBlockedPeople(conn: ClientConn): void {
  const people = playerBlocks.people(conn.address).map((address) => ({
    address,
    name: address.startsWith("GUEST:")
      ? (findConnByWallet(address)?.displayName ?? "")
      : getEffectivePlayerDisplayName(address),
  }));
  wsSafeSend(conn.ws, { type: "blockedPeople", people } satisfies OutMsg);
}

/** On arrival, and when an admin switches it on. */
function giveBlockList(conn: ClientConn): void {
  conn.blocked = null;
  if (!isPlayerBlocksEnabled() || conn.streamObserver || isAdmin(conn.address)) return;
  try {
    conn.blocked = playerBlocks.enter(conn.address);
  } catch (err) {
    // They come in without a list and without the button, instead of not at all.
    console.error("[blocks] not read", err);
  }
}

/** Their visit is over: guests are taken off every list. */
function leaveBlockLists(conn: ClientConn): void {
  if (!conn.blocked) return;
  for (const owner of playerBlocks.leave(conn.address)) {
    const c = findConnByWallet(owner);
    if (c) sendBlockedPeople(c);
  }
}

/** An admin switched it on or off. What was saved before counts again when it comes back on. */
export function applyPlayerBlocksSetting(): void {
  if (!isPlayerBlocksEnabled()) playerBlocks.clear();
  for (const [roomId, room] of rooms) {
    for (const conn of room.values()) {
      const had = conn.blocked !== null;
      giveBlockList(conn);
      if (conn.blocked) sendBlockedPeople(conn);
      else if (had) wsSafeSend(conn.ws, { type: "blockedPeople", people: null } satisfies OutMsg);
    }
    if (room.size === 0) continue;
    broadcast(roomId, { type: "state", players: snapshotPlayers(roomId) });
    if (MOSQUITO_TAG_ENABLED) broadcastMosquitoTag(roomId);
    communityGames.publishRoom(roomId);
  }
}

/** `blockPlayer`: put somebody on the list, or take them off it. Only the owner hears about it. */
function changeBlock(conn: ClientConn, msg: Record<string, unknown>): void {
  if (!conn.blocked) return;
  const refuse = (code: string): void => wsSafeSend(conn.ws, { type: "error", code } satisfies OutMsg);
  const who = String(msg.address ?? "");
  const on = msg.on === true;
  const now = Date.now();
  if (now - (conn.lastBlockAt ?? 0) < RATE_BLOCK_MS) return refuse("block_failed");
  conn.lastBlockAt = now;
  if (on && isAdmin(who)) return refuse("block_admin");
  const other = findConnByWallet(who);
  // A guest who has left is nobody any more.
  if (on && !other && /^guest:/i.test(who)) return refuse("block_failed");
  let done: ReturnType<PlayerBlocks["set"]> | "failed" = "failed";
  try {
    done = playerBlocks.set(conn.address, who, on, now);
  } catch (err) {
    console.error("[blocks] not saved", err);
  }
  if (done !== "ok") return refuse(done === "full" ? "block_full" : "block_failed");
  sendBlockedPeople(conn);
  const roomId = findPlayerRoom(conn.address);
  if (!roomId || !other || findPlayerRoom(other.address) !== roomId) return;
  if (other.chatTyping || other.challengeOpen) sendPresenceOf(other, conn, roomId);
  if (conn.challengeOpen) sendPresenceOf(conn, other, roomId);
  const { mosquitoTag } = mosquitoTagWelcomeExtras(roomId);
  if (mosquitoTag?.caller === other.address) {
    wsSafeSend(conn.ws, { type: "mosquitoTag", roomId, ...tagWireFor(roomId, mosquitoTag, conn) } satisfies OutMsg);
  }
  communityGames.blockChanged(conn.address, other.address, roomId);
}

function sendPresenceOf(subject: ClientConn, viewer: ClientConn, roomId: string): void {
  const msg = filterPresenceOutMsgForViewer(
    roomId,
    { type: "stateDelta", players: [playerToOutState(subject, roomId)] },
    viewer
  );
  if (msg) wsSafeSend(viewer.ws, msg);
}

/** Recent chat lines from one wallet (server backlog, ~10 min window) for moderation reports. */
export function snapshotChatHistoryForWallet(
  wallet: string,
  roomId?: string
): ChatBacklogLine[] {
  const key = compactAddress(wallet);
  if (!key) return [];
  const now = Date.now();
  const cutoff = now - CHAT_BACKLOG_WINDOW_MS;
  const out: ChatBacklogLine[] = [];
  const collect = (buf: ChatBacklogLine[] | undefined): void => {
    if (!buf?.length) return;
    for (const line of buf) {
      if (line.at < cutoff) continue;
      if (compactAddress(line.fromAddress) !== key) continue;
      out.push({ ...line });
    }
  };
  if (roomId) {
    collect(chatBacklogByNormalizedRoom.get(normalizeRoomId(roomId)));
  } else {
    for (const buf of chatBacklogByNormalizedRoom.values()) {
      collect(buf);
    }
  }
  // land: chat inside zones is kept by the Land map, not in the room backlog
  for (const world of landWorlds.values()) out.push(...world.chatFrom(key, cutoff));
  out.sort((a, b) => a.at - b.at);
  return out;
}
const RATE_MOVE_TO_MS = 120;
/** This many clicks to walk count one right after the other; then one per `RATE_MOVE_TO_MS`. */
const MOVE_TO_BURST = 3;
/** worldcup: pitch free-move (joystick / any-angle) needs faster heading updates than tap-to-walk. */
const RATE_MOVE_TO_FIELD_MS = TICK_MS;
/** Gate stays open for the opener to cross; then server clears `gateOpen`. */
const GATE_OPEN_PASS_MS = 1_000;

const CARDINAL_DIRS: readonly [number, number][] = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];
/** Set `NSPACE_DEBUG_MOVEMENT=1` on the server for `[movement]` path and tile-crossing logs. */
const DEBUG_MOVEMENT =
  process.env.NSPACE_DEBUG_MOVEMENT === "1" ||
  String(process.env.NSPACE_DEBUG_MOVEMENT ?? "").toLowerCase() === "true";
const RATE_CHAT_MS = 800;
const RATE_PLACE_MS = 200;
/** This many edits may come in at once; over time it stays one per {@link RATE_PLACE_MS}. */
const EDIT_BURST = 5;
const VOXEL_TEXT_COMMAND_BURST = 24;
const VOXEL_TEXT_COMMANDS_PER_SEC = 8;
const RATE_PUBLISH_DESIGN_MS = 1200;
const RATE_DESIGN_STAMP_MS = 800;
const ARRIVE_EPS = 0.04;
/** If idle (no path) and farther than this from the nearest legal stance, snap to that stance (unstick). */
const STANCE_SNAP_DRIFT_EPS = 0.48;
/** Wanderers per eligible public room. Set FAKE_PLAYER_COUNT=0 to disable. */
const FAKE_PLAYER_COUNT = Math.max(
  0,
  Math.min(32, Math.floor(Number(process.env.FAKE_PLAYER_COUNT ?? "2")) || 0)
);

/** Max distance on XZ (world units) from player to tile for block edit actions; enforced server-side. */
const PLACE_RADIUS_BLOCKS = Math.max(
  0,
  Math.min(64, Number(process.env.PLACE_RADIUS_BLOCKS ?? "9"))
);

/**
 * Max custom rooms a single wallet may create (default 10).
 * Override with `MAX_OWNED_ROOMS_PER_PLAYER`. Counts while membership is off; see `roomLimitFor`.
 */
export const MAX_OWNED_ROOMS_PER_PLAYER = ((): number => {
  const raw = process.env.MAX_OWNED_ROOMS_PER_PLAYER;
  if (raw === undefined || raw === "") return 10;
  const n = Math.floor(Number(raw));
  if (!Number.isFinite(n)) return 10;
  return Math.max(1, Math.min(256, n));
})();

/** Server-authoritative NIM / claimable-block flow (see beginBlockClaim / blockClaimTick / completeBlockClaim). */
const BLOCK_CLAIM_HOLD_MS = 3000;
/** `beginBlockClaim.claimIntent` values from the world context menu Mine action - longer required adjacent hold. */
const BLOCK_CLAIM_CONTEXT_MENU_MINE_INTENTS = new Set([
  "world_ctx_adjacent",
  "world_ctx_auto_walk",
]);
const BLOCK_CLAIM_SESSION_MS = 45_000;
const RATE_BEGIN_BLOCK_CLAIM_MS = 600;
const RATE_BLOCK_CLAIM_TICK_MS = 170;
const RATE_COMPLETE_BLOCK_CLAIM_MS = 450;
const CLAIM_ACCUM_GAP_BREAK_MS = 950;
const CLAIM_ACCUM_DT_CAP_MS = 480;

/**
 * When > 0, `completeBlockClaim` uses any in-memory payout balance cache (`peek…`) for the
 * funds gate if it shows enough for the minimum reward - **without** an age check - so the
 * claim path does not await Nimiq behind in-flight payouts. Payout jobs still send on-chain
 * asynchronously; a stale-high cache is rare for a dedicated hot wallet. Set `0` to always
 * `await getPayoutWalletBalanceLuna()` on each complete (blocks on the Nimiq mutex).
 */
const NIM_CLAIM_BALANCE_PEEK_MAX_MS = Math.max(
  0,
  Number(process.env.NIM_CLAIM_BALANCE_PEEK_MAX_MS ?? 30_000)
);

const CLAIM_REWARD_MIN_LUNA = 2000; // 0.0200 NIM
const CLAIM_REWARD_MAX_LUNA = 200000; // 2.0000 NIM
const MINEABLE_BLOCK_PLACER_ALLOWLIST = new Set([
  "NQ974M1T4TGDVC7FLHLQY2DY425N5CVHM02Y",
]);

/** NPC chat messages - randomly displayed as bubbles only */
const NPC_MESSAGES = [
  "Thanks for playing Nimiq Space!",
  "Find us on Telegram and let us know what you think!",
  "Check out twitch.tv/nimiqlive - to earn NIM!",
];

/** Min/max time (ms) between NPC chat messages */
const NPC_CHAT_MIN_INTERVAL = 30_000; // 30 seconds
const NPC_CHAT_MAX_INTERVAL = 90_000; // 90 seconds

function getRandomNpcMessage(rng: () => number): string {
  return NPC_MESSAGES[Math.floor(rng() * NPC_MESSAGES.length)]!;
}

function getRandomNpcChatDelay(rng: () => number): number {
  return NPC_CHAT_MIN_INTERVAL + rng() * (NPC_CHAT_MAX_INTERVAL - NPC_CHAT_MIN_INTERVAL);
}

export interface PlayerState {
  address: string;
  displayName: string;
  x: number;
  /** World vertical position (feet on floor or on block top). */
  y: number;
  z: number;
  vx: number;
  vz: number;
  /** Prior display names (newest first), for profile tooltip. */
  recentAliases?: string[];
  /** From session JWT when this client connected via Nimiq Pay mini-app (broadcast to room for profile UI). */
  nimiqPay?: boolean;
  /** Ephemeral: client tab hidden/background or NIM send / wallet flow. */
  nimSendAway?: boolean;
  /** Ephemeral: composing a chat message. */
  chatTyping?: boolean;
  /** worldcup: this player has an open 1v1 Challenge floating above them (click to accept). */
  challengeOpen?: boolean;
  /** worldcup: this player's chosen country (ISO alpha-2), so the field crowd can wave their flag. */
  worldcupCountry?: string | null;
  /** Equipped passive cosmetic preset ids (compact; client renders VFX). */
  cosmeticAura?: string | null;
  cosmeticNameplate?: string | null;
  cosmeticChatBubble?: string | null;
  cosmeticTrail?: string | null;
  /** Admin Invisibility: set for game-admin viewers so clients can render the Invisible cue. */
  adminInvisible?: boolean;
  /** Admin Freeze cue for game-admin viewers (Frozen tag). */
  frozen?: boolean;
  /** Wallet Player Level from Achievement Points; omitted for guests. */
  playerLevel?: number;
  /** Paid membership, for the badge by the name; omitted without one. */
  membership?: MembershipLevel;
}

export type ObstacleTile = {
  x: number;
  z: number;
  /** Vertical stack level (0..2). */
  y: number;
  passable: boolean;
  /** Shorter Y extent when `quarter` is false. */
  half: boolean;
  /** Quarter-unit height slab; wins over `half`. */
  quarter: boolean;
  /** Hexagonal prism footprint. */
  hex: boolean;
  /** Square pyramid (apex up); mutually exclusive with hex / sphere / ramp. */
  pyramid: boolean;
  /** When `pyramid`: base radius multiplier (1 = default). */
  pyramidBaseScale: number;
  /** When `hex`: inscribed radius multiplier (1 = default; lower = thinner prism). */
  hexRadiusScale: number;
  /** Sphere column inscribed in tile; mutually exclusive with hex / pyramid / ramp. */
  sphere: boolean;
  /** When `sphere`: radius multiplier (1 = default). */
  sphereRadiusScale: number;
  /** Sloped ramp (walkable floor); `rampDir` 0–3 = +X,+Z,−X,−Z toward climbed block. */
  ramp: boolean;
  rampDir: number;
  /** Plain cube only: 0–3 = 90° steps per axis (visual). */
  cubeRotX: number;
  cubeRotY: number;
  cubeRotZ: number;
  /** Block tint 0xRRGGBB (hue ring). */
  colorRgb: number;
  /** Optional signboard ID if there's a signboard at this location. */
  signboardId?: string;
  /** Whether this obstacle is locked (admin-only editing). */
  locked?: boolean;
  // Experimental: Claimable/minable blocks
  claimable?: boolean;
  tutorialMineSlot?: boolean;
  active?: boolean;
  cooldownMs?: number;
  lastClaimedAt?: number;
  claimReactivateAtMs?: number;
  claimedBy?: string;
  teleporter?:
    | { pending: true }
    | {
        targetRoomId: string;
        targetX: number;
        targetZ: number;
        /** Snapshot of destination room name when configured (private rooms may be absent from catalog). */
        targetRoomDisplayName?: string;
        /** Directory hall: owner wallet drawn beside the room name. */
        targetRoomOwnerAddress?: string;
        /** Directory hall: people currently in the destination room. */
        targetRoomPlayerCount?: number;
        /** Directory hall: true when at least one real player is in the destination. */
        targetRoomOccupied?: boolean;
      };
  gate?: {
    adminAddress: string;
    authorizedAddresses: string[];
    exitX: number;
    exitZ: number;
  };
  gateOpen?: {
    openedBy: string;
    untilMs: number;
  };
  unlockPad?: {
    amountLuna: string;
    recipient: string;
    buttonLabel: string;
    proofMode: "optimistic" | "payment_intent";
    instanceId: string;
  };
  /**
   * Sale Display foot: exclusive tile claim (passable half slab). Bind state lives in
   * the saleDisplays store; this id links the obstacle for select / move / remove.
   */
  saleDisplayId?: string;
  /** `roll` only for players in the room, for as long as it cannot be rolled again. */
  die?: DieWire;
};

type PlacedProps = TerrainProps;

function colorRgbFromWire(msg: {
  colorRgb?: unknown;
  colorId?: unknown;
}): number {
  if (msg.colorRgb !== undefined && Number.isFinite(Number(msg.colorRgb))) {
    return clampColorRgb(Number(msg.colorRgb));
  }
  const legacyId = msg.colorId;
  if (legacyId !== undefined && Number.isFinite(Number(legacyId))) {
    return resolveBlockColorRgb({ colorId: Number(legacyId) });
  }
  return resolveBlockColorRgb({});
}

export type ExtraFloorTile = { x: number; z: number; colorRgb?: number };

/**
 * Room Recording: every room somebody is in, when an admin has switched it on, and always the
 * rooms of the Experience Hall, because the Event Log has nothing of what is played in them. Made
 * before anything else here, because rooms are already told things while this file loads.
 */
export const roomRecorder = new RoomRecorder({
  enabled: (roomId) => (isRoomRecordingEnabled() || isHallRunRoomId(roomId)) && !isDiskLow(),
  occupied: function* () {
    for (const roomId of rooms.keys()) if (hasPlayer(roomId)) yield roomId;
  },
  keyframe: recordingKeyframe,
});

/** Pointer Trails of players, when an admin has switched them on. */
export const traceWriter = new TraceWriter();

interface ClientConn {
  ws: WebSocket;
  /** Which game window this is; null from a client that does not say. See `claimAccountForWindow`. */
  windowId: string | null;
  /** Counts up with every connect of the window; 0 from a client that does not say. */
  attempt: number;
  /** Take the player out of the game now, once; also runs when the socket closes. */
  leave: (o?: { keepPlaySpace?: boolean }) => void;
  address: string;
  displayName: string;
  sessionId: string;
  /** Address reported by the trusted reverse proxy, when the peer is loopback. */
  clientIp?: string | null;
  sessionStartedAt: number;
  lastMoveToAt: number;
  /** Refilling allowance for clicks to walk. Not used on the pitch (`lastMoveToAt`). */
  moveToBudget: { tokens: number; at: number };
  /** The last edit came too soon and was not done. */
  editTooSoon: boolean;
  /** Undo: what became of the last edit, for `editDone`. */
  undoStep?: number | null;
  /** Refilling allowance for voxel text commands (live edits send several a second). */
  voxelTextBudget: { tokens: number; at: number };
  /** land: last buy / link / go-to request, for rate limiting. */
  lastLandActionAt?: number;
  lastGoldActionAt?: number;
  lastPublishDesignAt?: number;
  lastDesignStampAt?: number;
  /** Whisper: normalized wallet of the last person this connection whispered with (send or receive); target for `/r`. */
  lastWhisperPartner?: string;
  /** Compact addresses of everybody this player blocked. Null for those who can't: admins, streams, and while it is off. */
  blocked: ReadonlySet<string> | null;
  lastBlockAt?: number;
  player: PlayerState;
  pathQueue: { x: number; z: number; layer: 0 | 1 }[];
  /** Immutable path start for analytic pose (move-order rollout). */
  pathMove: ConnPathMoveState | null;
  /** Monotonic walk session id; incremented on each accepted path. */
  walkId: number;
  /** When the last in-flight path drained or aborted (heartbeat after-drain window). */
  pathDrainedAtMs: number | null;
  /** Duplicate the last `moveOrder` once on the next tick. */
  moveOrderDupPending: boolean;
  /** Duplicate the last `moveAbort` once on the next tick. */
  moveAbortDup: MoveAbortOutMsg | null;
  lastPoseHeartbeatAtMs: number | null;
  /** Single active claim session id for this connection (enforces one claim at a time). */
  pendingBlockClaimId: string | null;
  lastBlockClaimBeginAt: number;
  lastBlockClaimTickAt: number;
  lastBlockClaimCompleteAttemptAt: number;
  /** Client away from game tab or in NIM send / wallet flow (broadcast as nimSendAway). */
  nimSendIntent: boolean;
  /** Composing chat (broadcast as `chatTyping`). */
  chatTyping: boolean;
  /** worldcup: open 1v1 Challenge raised by this player (broadcast as `challengeOpen`). */
  challengeOpen: boolean;
  /** worldcup: when the open Challenge was raised (ms epoch), for the auto-clear timeout. */
  challengeRaisedAtMs: number;
  /** worldcup: normalized Match Pitch room id while this player is in a 1v1, else null. */
  matchId: string | null;
  /** worldcup: pending-match id while in the pre-teleport handshake countdown, else null. */
  pendingMatchId: string | null;
  /** worldcup: pitch room id this player is *spectating* (in the stands), else null. */
  spectatingMatchId: string | null;
  /** directInvite: slug while host or guest is in a Direct Invite lobby. */
  directInviteSlug: string | null;
  /** Camera / view interest for spatial sync in large rooms. */
  viewInterest: ViewInterestRect;
  /** Chunk keys (`cx,cz`) currently loaded for this client. */
  subscribedChunks: Set<string>;
  /** `?stream=1` cinema view - receives room sync but is not a visible participant. */
  streamObserver?: boolean;
  /** Nimiq Pay mini-app session (first-contact tutorial routing). */
  sessionNimiqPay?: boolean;
  /** Suppress chat/emotes during tutorial lesson mode. */
  tutorialSuppressSocial?: boolean;
  /** Entered tutorial room via teleporter (sandbox revisit). */
  tutorialViaTeleporter?: boolean;
  /** Admin opted into Movement Watch side channel for this connection. */
  movementWatch?: boolean;
  /** Throttle Click Markers emitted for this mover's intents. */
  movementWatchThrottle: MovementWatchClickThrottleState;
  /** Thins out Event Log lines for the same unreachable tile clicked repeatedly. */
  blockedClickLog: BlockedClickState;
  /** Event Log: the last time the server said no to this player. */
  refusalLog: RefusalThrottle;
  /** Pointer Trail: when the last batch was taken. */
  traceThrottle: TraceThrottle;
  /** Admin Invisibility: omitted from non-admin presence while set. */
  adminInvisible?: boolean;
  /** Admin Freeze: locomotion lock until Unfreeze / leave / disconnect. */
  frozen?: boolean;
  /** Mosquito Tag: Stung slow until this epoch ms (follows the player across rooms). */
  mosquitoTagStungUntilMs: number;
  /** Tile the player was standing on when they last took a teleporter. */
  lastTeleporterOrigin?: { roomId: string; x: number; z: number };
}

function withinBlockActionRange(
  player: { x: number; z: number },
  tileX: number,
  tileZ: number
): boolean {
  if (PLACE_RADIUS_BLOCKS <= 0) return true;
  const dx = player.x - tileX;
  const dz = player.z - tileZ;
  return Math.hypot(dx, dz) <= PLACE_RADIUS_BLOCKS + 1e-6;
}

/** Analytic pose at `nowMs` for gameplay authority while a path walk is in flight. */
function playerPoseNow(
  conn: ClientConn,
  nowMs: number,
  roomId: string,
  placed: ReadonlyMap<string, PlacedProps>
): { x: number; y: number; z: number; vx: number; vz: number } {
  return gameplayPoseFromConn({
    player: conn.player,
    pathQueue: conn.pathQueue,
    pathMove: conn.pathMove,
    nowMs,
    bounds: worldcupMoveClampBounds(roomId),
    waypointY: (layer, gx, gz) => waypointY(layer, gx, gz, placed),
  });
}

function copyAnalyticPoseOntoConn(
  conn: ClientConn,
  nowMs: number,
  roomId: string,
  placed: ReadonlyMap<string, PlacedProps>
): void {
  applyPoseToPlayer(conn.player, playerPoseNow(conn, nowMs, roomId, placed));
}

function withinBlockActionRangeNow(
  conn: ClientConn,
  roomId: string,
  tileX: number,
  tileZ: number,
  nowMs: number = Date.now()
): boolean {
  return withinBlockActionRange(
    playerPoseNow(conn, nowMs, roomId, placedMap(roomId)),
    tileX,
    tileZ
  );
}

function beginConnPathMove(
  conn: ClientConn,
  startAtMs: number,
  speed: number = MOVE_SPEED
): void {
  conn.walkId = nextWalkId(conn.walkId);
  conn.pathDrainedAtMs = null;
  conn.pathMove = snapshotPathMoveBegin({
    player: conn.player,
    pathQueue: conn.pathQueue,
    startAtMs,
    speed,
  });
}

function clearConnPathMove(conn: ClientConn): void {
  conn.pathMove = null;
}

function haltConnPath(conn: ClientConn, nowMs: number = Date.now()): void {
  if (conn.pathQueue.length > 0 || conn.pathMove) {
    conn.pathDrainedAtMs = nowMs;
  }
  conn.pathQueue = [];
  conn.moveOrderDupPending = false;
  clearConnPathMove(conn);
  haltPathVelocity(conn.player);
}

/** Event Log: a walk that did not come from a click (see `REPLAY_EVENT_KINDS.auto`). */
function logAutoWalk(roomId: string, conn: ClientConn): void {
  const walk = walkPayloadForLog(conn.pathMove);
  if (!walk.route) return;
  logGameplayEvent(conn.sessionId, conn.address, roomId, REPLAY_EVENT_KINDS.auto, walk);
}

/** Edits each player may still do at once, as of `at`. Kept through a change of room. */
const editTurns = new Map<string, { credit: number; at: number }>();
const editCreditAt = (turn: { credit: number; at: number }, now: number): number =>
  Math.min(EDIT_BURST, turn.credit + (now - turn.at) / RATE_PLACE_MS);

/** Whether this edit may be done now: a few at once, then one per {@link RATE_PLACE_MS}. */
function takeEditTurn(conn: ClientConn, now: number): boolean {
  const key = compactAddress(conn.address);
  const turn = editTurns.get(key) ?? { credit: EDIT_BURST, at: now };
  const credit = editCreditAt(turn, now);
  conn.editTooSoon = credit < 1;
  if (conn.editTooSoon) return false;
  if (editTurns.size >= 500 && !editTurns.has(key)) {
    // Whoever has all their edits again needs no entry.
    for (const [k, t] of editTurns) if (editCreditAt(t, now) === EDIT_BURST) editTurns.delete(k);
  }
  editTurns.set(key, { credit: credit - 1, at: now });
  return true;
}

/** When each player last said something, in a room or as a whisper. Kept through a new connection. */
const lastChatAt = new Map<string, number>();

/** 0: the player may say this now, and it counts. Otherwise the ms until their next line may come. */
function takeChatTurn(address: string, now: number): number {
  const key = compactAddress(address);
  const since = now - (lastChatAt.get(key) ?? -Infinity);
  if (since >= 0 && since < RATE_CHAT_MS) return RATE_CHAT_MS - since;
  if (lastChatAt.size >= 500 && !lastChatAt.has(key)) {
    for (const [k, at] of lastChatAt) if (now - at >= RATE_CHAT_MS) lastChatAt.delete(k);
  }
  lastChatAt.set(key, now);
  return 0;
}

/** Event Log: a click that led nowhere, because there is no way to it or no NIM left in it. */
function logBlockedClick(
  roomId: string,
  conn: ClientConn,
  at: { x: number; z: number; layer: 0 | 1 },
  nowMs: number,
  /** `stopped`: the server also ended the walk that was going on. */
  { why = "blocked", stopped = false }: { why?: "blocked" | "empty"; stopped?: boolean } = {}
): void {
  const { log, skipped } = noteBlockedClick(
    conn.blockedClickLog,
    `${why}:${roomId}:${at.x},${at.z},${at.layer}`,
    nowMs
  );
  if (!log) return;
  const pose = playerPoseNow(conn, nowMs, roomId, placedMap(roomId));
  logGameplayEvent(conn.sessionId, conn.address, roomId, REPLAY_EVENT_KINDS[why], {
    x: at.x,
    z: at.z,
    layer: at.layer,
    fromX: Math.round(pose.x * 100) / 100,
    fromZ: Math.round(pose.z * 100) / 100,
    ...(stopped ? { stopped } : {}),
    ...(skipped > 0 ? { skipped } : {}),
  });
}

/** A build action the server refuses: tell the player why. Repeats of the same click are left out, as in {@link logBlockedClick}. */
function refuseBuild(ws: WebSocket, conn: ClientConn, roomId: string, code: string, at: { x: number; z: number }): void {
  if (!isPlausibleClick(at.x, at.z)) return;
  if (noteBlockedClick(conn.blockedClickLog, `${code}:${roomId}:${at.x},${at.z}`, Date.now()).log) {
    wsSafeSend(ws, { type: "error", code } satisfies OutMsg);
  }
}

/** Refusal code when somebody stands on this tile or is walking to it, or null. */
function playerInTheWay(
  room: ReadonlyMap<string, ClientConn>,
  self: ClientConn,
  tile: { x: number; z: number }
): string | null {
  for (const c of room.values()) {
    if (!standsOrWalksTo(c, tile)) continue;
    const st = snapToTile(c.player.x, c.player.z);
    const walks = st.x !== tile.x || st.z !== tile.z;
    if (c === self) return walks ? "place_own_walk" : "place_own_tile";
    // Someone who cannot be seen must not be given away.
    if (c.adminInvisible || c.streamObserver) return "place_blocked";
    return walks ? "place_player_walks" : "place_player";
  }
  return null;
}

/** Event Log: the player was put here without walking. */
function logArrival(roomId: string, conn: ClientConn, fromRoomId: string | null): void {
  logGameplayEvent(conn.sessionId, conn.address, roomId, REPLAY_EVENT_KINDS.arrive, {
    x: conn.player.x,
    z: conn.player.z,
    ...(fromRoomId && normalizeRoomId(fromRoomId) !== normalizeRoomId(roomId)
      ? { fromRoomId }
      : {}),
  });
}

/** What is built on this tile, or taken away from under it, would lock the player in. */
function standsOrWalksTo(conn: ClientConn, tile: { x: number; z: number }): boolean {
  const on = snapToTile(conn.player.x, conn.player.z);
  if (on.x === tile.x && on.z === tile.z) return true;
  const end = conn.pathQueue.at(-1);
  return end?.x === tile.x && end.z === tile.z;
}

/** Floor recolor: axis-aligned square from the player's tile (±R tiles on X and Z). */
function withinFloorActionRange(
  player: { x: number; z: number },
  tileX: number,
  tileZ: number
): boolean {
  if (PLACE_RADIUS_BLOCKS <= 0) return true;
  const stand = snapToTile(player.x, player.z);
  return (
    Math.abs(tileX - stand.x) <= PLACE_RADIUS_BLOCKS &&
    Math.abs(tileZ - stand.z) <= PLACE_RADIUS_BLOCKS
  );
}

function withinFloorActionRangeNow(
  conn: ClientConn,
  roomId: string,
  tileX: number,
  tileZ: number,
  nowMs: number = Date.now()
): boolean {
  return withinFloorActionRange(
    playerPoseNow(conn, nowMs, roomId, placedMap(roomId)),
    tileX,
    tileZ
  );
}

function isOrthogonallyAdjacentToTileNow(
  conn: ClientConn,
  roomId: string,
  tileX: number,
  tileZ: number,
  nowMs: number = Date.now()
): boolean {
  const pose = playerPoseNow(conn, nowMs, roomId, placedMap(roomId));
  return isOrthogonallyAdjacentToTile(pose.x, pose.z, tileX, tileZ);
}

function clamp(v: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, v));
}

function compactAddress(addr: string): string {
  return String(addr).replace(/\s+/g, "").toUpperCase();
}

/** Placer or admin may change/remove/move/rotate/update a billboard (managed campaign boards and the Patrons board: admin only). */
function canModifyOwnBillboard(bb: Billboard, address: string): boolean {
  if (isManagedCampaignBillboard(bb) || bb.billboardKind === "patrons" || bb.billboardKind === "game") return isAdmin(address);
  if (isAdmin(address)) return true;
  const owner = String(bb.createdBy ?? "").trim();
  if (!owner) return false;
  return compactAddress(owner) === compactAddress(address);
}

function canPlaceMineableBlocks(address: string): boolean {
  if (isAdmin(address)) return true;
  return MINEABLE_BLOCK_PLACER_ALLOWLIST.has(compactAddress(address));
}

/**
 * Per-room edit permissions:
 * - Canvas: no edits for anyone (view-only).
 * - Chamber: admins only.
 * - Pixel: floor recolor only (no blocks).
 * - Wallet-created rooms: owner, admin, or a wallet on the room's builder allowlist.
 * - Official rooms (no owner): admin or a wallet on the builder allowlist.
 * - Hub and other built-ins: anyone may edit (subject to hub safe zone, etc.).
 * - Public Directory: admins only. Teleporter tiles persist; popularity rebinds destinations.
 * - Tutorial Room / Tutorial Staging: admins, `TUTORIAL_BUILDER_ALLOWLIST`, and
 *   per-room builders from `/admin/rooms` (`builtin-room-names.json`).
 */
function canEditRoomContent(roomId: string, address: string): boolean {
  const id = normalizeRoomId(roomId);
  // wilds: code-seeded map; only resource-cost blocks (`wildsPlace`) change it.
  if (isWildsRoomId(id) || isOverspaceRoomId(id) || isGameWorldRoomId(id)) return false;
  if (id === PUBLIC_DIRECTORY_ROOM_ID) return isAdmin(address);
  // hall: laid by the server, and never saved.
  if (hallLayout(id)) return false;
  if (isInviteLobbyRoomId(id)) return true;
  if (id === CANVAS_ROOM_ID) return false;
  if (isTutorialRuntimeRoomId(id) || isTutorialStagingRoomId(id)) {
    return canEditTutorialRoomContent(address, id);
  }
  if (id === CHAMBER_ROOM_ID) {
    return isAdmin(address) || isBuiltinRoomBuilder(id, address);
  }
  // land: everyone has tools there; `landEditProblem` decides tile by tile.
  if (isLandRoomId(id)) return true;
  if (isPlayerCreatedRoom(id)) {
    if (isAdmin(address)) return true;
    if (isDynamicRoomBuilder(id, address)) return true;
    const owner = getDynamicRoomOwnerAddress(id);
    if (!owner) return false;
    return compactAddress(address) === owner;
  }
  return true;
}

function isPixelRoom(roomId: string): boolean {
  return normalizeRoomId(roomId) === PIXEL_ROOM_ID;
}

function isWalletOwnedRoomOwner(roomId: string, address: string): boolean {
  const id = normalizeRoomId(roomId);
  if (!isPlayerCreatedRoom(id)) return false;
  const owner = getDynamicRoomOwnerAddress(id);
  if (!owner) return false;
  return compactAddress(address) === owner;
}

function trackFloorRecolorAchievement(
  wallet: string,
  roomId: string,
  x: number,
  z: number,
  colorRgb: number,
  ws: WebSocket
): void {
  recordFloorRecolored(
    wallet,
    roomId,
    x,
    z,
    colorRgb,
    achievementUnlockHandler(ws),
    { ownedRoomDeluxe: isWalletOwnedRoomOwner(roomId, wallet) }
  );
}

export function canPlaceBlocksInRoom(roomId: string, address: string): boolean {
  // wilds: blocks cost resources there and go through `wildsPlace`, never free Build.
  if (isWildsRoomId(roomId) || isOverspaceRoomId(roomId)) return false;
  // The Shaper: admins get full Build (Sale Displays + terrain/props); players stay locked out.
  if (isCosmeticGalleryRoom(roomId)) return isAdmin(address);
  if (isInviteLobbyRoomId(roomId)) return canEditRoomContent(roomId, address);
  if (isPixelRoom(roomId)) return false;
  // worldcup: keep field + 1v1 match pitches clear of placed blocks
  if (worldcupIsFieldLikeRoom(roomId)) return false;
  return canEditRoomContent(roomId, address);
}

/** Admins, a wallet room's owner and the official rooms' builders may change anyone's voxel text. */
function managesVoxelTextInRoom(roomId: string, address: string): boolean {
  if (isAdmin(address)) return true;
  const id = normalizeRoomId(roomId);
  if (!canPlaceBlocksInRoom(id, address)) return false;
  return (
    isWalletOwnedRoomOwner(id, address) ||
    id === CHAMBER_ROOM_ID ||
    isTutorialRuntimeRoomId(id) ||
    isTutorialStagingRoomId(id)
  );
}

function voxelTextActorFor(conn: ClientConn, roomId: string): VoxelTextActor {
  const id = normalizeRoomId(roomId);
  const address = compactAddress(conn.address);
  const hasFloor = (x: number, z: number): boolean =>
    isWalkableTile(x, z, extraFloorMap(id), id, baseRemovedReadonly(id));
  return {
    roomId: id,
    address,
    name: conn.displayName.trim() || walletDisplayName(conn.address),
    isAdmin: isAdmin(conn.address),
    canBuild: canPlaceBlocksInRoom(id, conn.address),
    managesRoom: managesVoxelTextInRoom(id, conn.address),
    muted: isChannelMuted(address),
    isSharedRoom: !isPlayerCreatedRoom(id),
    spotAllowed: (x, z) => {
      if (id === HUB_ROOM_ID && isHubSpawnSafeZone(x, z)) return false;
      // One tile of overhang, so text can hang on the outer face of an edge block.
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) if (hasFloor(x + dx, z + dz)) return true;
      }
      return false;
    },
  };
}

function takeMoveToToken(conn: ClientConn, now: number): boolean {
  const b = conn.moveToBudget;
  b.tokens = Math.min(MOVE_TO_BURST, b.tokens + (now - b.at) / RATE_MOVE_TO_MS);
  b.at = now;
  if (b.tokens < 1) return false;
  b.tokens -= 1;
  return true;
}

/** When a player last placed a prefab, bought and so on: the pace belongs to the player, not to one connection. */
const PACE_KEYS = [
  "voxelTextBudget",
  "lastLandActionAt",
  "lastGoldActionAt",
  "lastPublishDesignAt",
  "lastDesignStampAt",
] as const;
type Pace = Pick<ClientConn, (typeof PACE_KEYS)[number]>;

/** Pace of the players who just left. After this long every limit is over. */
const PACE_KEPT_MS = 5000;
const paceOnLeave = new Map<string, { at: number; pace: Pace }>();

function keepPace(conn: ClientConn, now: number): void {
  if (paceOnLeave.size >= 500) {
    for (const [k, p] of paceOnLeave) if (now - p.at >= PACE_KEPT_MS) paceOnLeave.delete(k);
  }
  const pace = Object.fromEntries(PACE_KEYS.map((k) => [k, conn[k]])) as Pace;
  paceOnLeave.set(compactAddress(conn.address), { at: now, pace });
}

/** The pace the player left with, for their next connection. */
function takePaceBack(address: string): Pace | undefined {
  const key = compactAddress(address);
  const kept = paceOnLeave.get(key);
  paceOnLeave.delete(key);
  return kept?.pace;
}

function takeVoxelTextCommandToken(conn: ClientConn): boolean {
  const b = conn.voxelTextBudget;
  const now = Date.now();
  b.tokens = Math.min(
    VOXEL_TEXT_COMMAND_BURST,
    b.tokens + ((now - b.at) / 1000) * VOXEL_TEXT_COMMANDS_PER_SEC
  );
  b.at = now;
  if (b.tokens < 1) return false;
  b.tokens -= 1;
  return true;
}

/** Teleporter destination rooms: editors' rooms, plus Free Play Field for admins. */
export function canTeleporterDestinationRoom(
  roomId: string,
  address: string
): boolean {
  const id = normalizeRoomId(roomId);
  if (isTutorialRuntimeRoomId(id)) {
    return teleporterMayTargetTutorialRoom(id, isAdmin(address));
  }
  // wilds: alpha - only admins can point a teleporter at it, and only at zone 1
  if (isWildsRoomId(id)) return id === WILDS_ROOM_ID && isAdmin(address);
  if (isOverspaceRoomId(id)) return false;
  if (isClosedLand(id, address)) return false;
  if (id === EXPERIENCE_HALL_ROOM_ID || isArcadeRoomId(id)) return hasRoom(id) && isAdmin(address);
  // A deleted room is for the admins, who can bring it back.
  if (hasDynamicRoomEntry(id) && !hasDynamicRoom(id)) return isAdmin(address);
  if (
    WORLDCUP_ENABLED &&
    id === WORLDCUP_FIELD_ROOM_ID &&
    isAdmin(address) &&
    hasRoom(id)
  ) {
    return true;
  }
  return canPlaceBlocksInRoom(roomId, address);
}

/** In-world room background control. Directory follows the same admin rule as other official rooms. */
function allowWelcomeRoomBackgroundHueEdit(roomId: string, address: string): boolean {
  const n = normalizeRoomId(roomId);
  if (isTutorialRuntimeRoomId(n) || isTutorialStagingRoomId(n)) {
    return canEditTutorialRoomContent(address, n);
  }
  if (isPlayerCreatedRoom(n)) {
    return allowActorRoomBackgroundHueEdit(
      n,
      compactAddress(address),
      isAdmin(address)
    );
  }
  if (n === PUBLIC_DIRECTORY_ROOM_ID) return isAdmin(address);
  return false;
}

function canRecolorFloorInRoom(roomId: string, address: string): boolean {
  const id = normalizeRoomId(roomId);
  // The Shaper: same admin Build unlock as canPlaceBlocksInRoom.
  if (isCosmeticGalleryRoom(id)) return isAdmin(address);
  if (isInviteLobbyRoomId(id)) return canEditRoomContent(roomId, address);
  if (id === CANVAS_ROOM_ID) return false;
  if (id === PIXEL_ROOM_ID) return true;
  // worldcup: no floor painting on field or match pitches
  if (worldcupIsFieldLikeRoom(roomId)) return false;
  return canEditRoomContent(roomId, address);
}

/** No-Walk Floor paint/erase ACL (ADR 0011): Hub admins only; never Pixel/Canvas/World Cup. */
function canPaintNoWalkFloorInRoom(roomId: string, address: string): boolean {
  const id = normalizeRoomId(roomId);
  return canPaintNoWalkFloor({
    isAdmin: isAdmin(address),
    canEditContent: canEditRoomContent(id, address),
    isHub: id === HUB_ROOM_ID,
    isPixel: id === PIXEL_ROOM_ID,
    isCanvas: id === CANVAS_ROOM_ID,
    isWorldCupField: worldcupIsFieldLikeRoom(id),
    isCosmeticGallery: isCosmeticGalleryRoom(id),
  });
}

/** Floor mesh still present (not a removed-base hole); independent of No-Walk walkability. */
function tileHasFloorMesh(roomId: string, x: number, z: number): boolean {
  const k = tileKey(x, z);
  if (isPlayerCreatedRoom(roomId) && roomBaseFloorRemoved.get(roomId)?.has(k)) {
    return false;
  }
  if (isBaseTile(x, z, roomId)) return true;
  return extraFloorMap(roomId).has(k);
}

/** Same rooms where the wallet may place blocks (Hub, owned wallet room, etc.). */
function canPublishDesign(roomId: string, address: string): boolean {
  return canPlaceBlocksInRoom(roomId, address);
}


type OutMsg =
  | WildsOutMsg
  | LandOutMsg
  | GoldOutMsg
  | {
      type: "welcome";
      self: PlayerState;
      others: PlayerState[];
      /** A `moveTo` with a `seq` gets a `moveAck`, so the client can walk before the answer. */
      moveAck?: true;
      /** In-flight Path Playback orders so a joiner starts mid-path. */
      moveOrders?: Array<{
        type: "moveOrder";
        address: string;
        path: { x: number; z: number; layer: 0 | 1 }[];
        startX: number;
        startZ: number;
        startAtMs: number;
        speed: number;
        serverNowMs: number;
        walkId: number;
      }>;
      roomId: string;
      /** land: players can own land in this room. */
      land?: true;
      roomBounds: RoomBounds;
      doors: {
        x: number;
        z: number;
        targetRoomId: string;
        spawnX: number;
        spawnZ: number;
      }[];
      /** Max horizontal distance (world units) from player to tile center for place/move actions; 0 = unlimited. */
      placeRadiusBlocks: number;
      obstacles: ObstacleTile[];
      extraFloorTiles: ExtraFloorTile[];
      /** Custom tint on core/base walkable floor tiles. */
      baseFloorColorTiles?: ExtraFloorTile[];
      /** Base tiles removed in custom rooms (same shape as extra floor coords). */
      removedBaseFloorTiles?: ExtraFloorTile[];
      /** Soft-blocked floor tiles (ADR 0011); mesh stays, walk rejects. */
      noWalkFloorTiles?: ExtraFloorTile[];
      canvasClaims?: Array<{ x: number; z: number; address: string }>;
      signboards: Array<{
        id: string;
        x: number;
        z: number;
        message: string;
        createdBy: string;
        createdAt: number;
      }>;
      attentionMarkers?: AttentionMarker[];
      billboards: Array<{
        id: string;
        anchorX: number;
        anchorZ: number;
        orientation: "horizontal" | "vertical";
        yawSteps: number;
        slides: string[];
        intervalMs: number;
        advertId: string;
        advertIds: string[];
        slideshowEpochMs: number;
        visitName: string;
        visitUrl: string;
        liveChart?: {
          range: "24h" | "7d";
          fallbackAdvertId: string;
          rangeCycle?: boolean;
          cycleIntervalSec?: number;
        };
        createdBy: string;
        createdAt: number;
      }>;
      voxelTexts: VoxelTextSpec[];
      /** Viewer may change everyone's voxel text in this room, not only their own. */
      managesVoxelText: boolean;
      /** Texts this viewer may have here; null when only the room's limit applies. */
      voxelTextOwnLimit: number | null;
      /** Real players online across all rooms (NPCs excluded). */
      onlinePlayerCount: number;
      /**
       * Public Directory only. Next popularity rebind, so the hint strip can
       * count down in step with the server.
       */
      directoryRanking?: {
        nextAtMs: number;
        serverNowMs: number;
        intervalMs: number;
      };
      /** Client may show build mode only when true; server still enforces. */
      allowPlaceBlocks: boolean;
      /** Wallet-room owner may capture object/room prefabs from this room. */
      allowPublishDesign?: boolean;
      /** Client may show floor-expand mode only when true; server still enforces. */
      allowExtraFloor: boolean;
      /** Cinema `?stream=1` session - observer only, not listed as a player. */
      streamObserver?: boolean;
      /** Dynamic rooms: this player may PATCH `backgroundHueDeg` (sidebar hue ring). */
      allowRoomBackgroundHueEdit?: boolean;
      /** Dynamic rooms: custom sky hue (0–359); null when using neutral or default. */
      roomBackgroundHueDeg?: number | null;
      /** Dynamic rooms: solid black / white / gray sky; overrides hue when non-null. */
      roomBackgroundNeutral?: RoomBackgroundNeutral | null;
      /** Seasonal decorations; null = none right now, omitted = this room never has any. */
      holiday?: HolidayState | null;
      /** Time of day; null = switched off, omitted = this room keeps its own sky. */
      dayNight?: DayNightState | null;
      /** Dynamic rooms: tile used for default visitor spawn (custom or room center). */
      roomJoinSpawn?: { x: number; z: number; customized: boolean };
      /** True when this connection arrived through a teleporter and can step back onto it. */
      canReturnToLastRoom?: boolean;
      /** Dynamic rooms: this client may PATCH `joinSpawn` via `updateRoom`. */
      allowRoomJoinSpawnEdit?: boolean;
      /** Dynamic rooms: deployable cosmetics allowed (default true). */
      roomDeployablesAllowed?: boolean;
      /** When set, this wallet cannot earn NIM from block claims. */
      blockClaimDeniedReason?: string;
      /** Public Turnstile site key. Present when a Mining Challenge captcha can be shown. */
      turnstileSiteKey?: string;
      /** Nimiq Pay first-contact tutorial state (lesson or sandbox). */
      tutorial?: TutorialWelcome;
      /** Learner tutorial flow live (env + admin toggle). */
      tutorialEnabled?: boolean;
      /** Shop open for this session (env kill switch and admin checkbox). */
      shopOpen?: boolean;
      /** The Shaper joinable (Shop open and SHAPER_ENABLED=1). */
      shaperReachable?: boolean;
      /** This server answers a numbered edit (`editSeq`) with `editDone`. */
      answersEdits: true;
      /** Undo is on for this player: the steps they can still take back here, oldest first. */
      undoSteps?: number[];
      /** Unlock Pad instance ids this wallet has already unlocked in this room. */
      unlockedPadInstanceIds?: string[];
      /** Dynamic rooms: owner may toggle deployables via `updateRoom`. */
      allowRoomDeployablesEdit?: boolean;
      /** This player may paint No-Walk Floor here (same ACL as `setNoWalkFloor`). */
      allowNoWalkFloorPaint?: boolean;
      /** Recent room chat (non-bubble); same order as live `chat` messages. */
      chatBacklog: ChatBacklogLine[];
      /**
       * This server answers a numbered line (`chatSeq`) with `chatDone`. The value is the last one
       * it took from this player, 0 for none: after a lost connection the client knows what to say
       * again.
       */
      lastChatSeq: number;
      /** Send the Pointer Trail and Player View (`playTrace`). Omitted while that is off. */
      playTrace?: true;
      // worldcup: current balls in this room (seasonal soccer)
      balls?: WorldcupBallWire[];
      /** worldcup: this player's chosen country (null until picked). */
      worldcupSelfCountry?: string | null;
      /** worldcup: leading countries for the in-room scoreboard (today, UTC). */
      worldcupTopCountries?: Array<{ code: string; goals: number }>;
      /** worldcup: previous UTC day's winning country (crowd waves this flag). */
      worldcupPrevWinnerCountry?: string | null;
      /** worldcup: live 1v1 spectate portals in this room (click to watch the Match). */
      worldcupPortals?: WorldcupPortalWire[];
      /** Dev-only Preset Gallery (`cosmetic-gallery` / join code SPACER). */
      cosmeticGallery?: import("./cosmeticGallery.js").CosmeticGalleryWire;
      /** Sale Displays in this room (viewer-filtered: players omit unbound). */
      saleDisplays?: SaleDisplayWire[];
      /** Mosquito Tag Tag Call / Tag Round snapshot (omitted when idle). */
      mosquitoTag?: MosquitoTagWire;
      /** Community games: what can be started here, and what is running. */
      addons?: GamesWelcome;
    }
  | {
      type: "roomBackgroundHue";
      roomId: string;
      hueDeg: number | null;
      neutral?: RoomBackgroundNeutral | null;
    }
  | {
      type: "roomJoinSpawn";
      roomId: string;
      x: number;
      z: number;
      customized: boolean;
    }
  | {
      type: "roomDeployablesAllowed";
      roomId: string;
      allowed: boolean;
    }
  | {
      type: "cosmeticDeployed";
      cosmeticSku: string;
      presetId: string;
      x: number;
      z: number;
      by: string;
      expiresAt: number;
      /** When the deployer may use this item again (their Bag shows the countdown). */
      cooldownEndsAt?: number;
    }
  | { type: "playerJoined"; player: PlayerState; silent?: boolean }
  | {
      type: "playerLeft";
      address: string;
      silent?: boolean;
      /** Set when the leaver was under Admin Invisibility (conn may already be gone). */
      adminInvisible?: boolean;
    }
  | { type: "state"; players: PlayerState[] }
  /** Changed players only (tick diffs, presence flags, freeze / level / invis). */
  | { type: "stateDelta"; players: PlayerState[] }
  | {
      type: "moveOrder";
      address: string;
      path: { x: number; z: number; layer: 0 | 1 }[];
      startX: number;
      startZ: number;
      startAtMs: number;
      speed: number;
      serverNowMs: number;
      walkId: number;
    }
  | {
      type: "moveAbort";
      address: string;
      x: number;
      z: number;
      y: number;
      vx: number;
      vz: number;
      walkId?: number;
    }
  /** Only to the player who clicked. No `walkId`: the click started no walk. */
  | { type: "moveAck"; seq: number; walkId?: number }
  | PoseHeartbeatOutMsg
  | MovementWatchOutMsg
  /** `guests`: people in the Arcade without an account, who are not in `count`. */
  | { type: "onlineCount"; count: number; guests: number }
  /** `visitsLeft`: trips left today without a membership; omitted when there is no limit. */
  | { type: "onlinePlayers"; players: OnlinePlayerWire[]; visitsLeft?: number }
  | import("./connected/access.js").ConnectedFeaturesMessage
  | import("./connected/friends.js").FriendsMessage
  | import("./connected/homes.js").HomesMessage
  | import("./connected/courses.js").CoursesMessage
  | import("./hall/wire.js").HallMessage
  | { type: "membershipChanged"; level: MembershipLevel | null; paid: boolean }
  | { type: "obstacles"; roomId: string; tiles: ObstacleTile[] }
  /**
   * Only to the editor, after everything their edit changed: the edit with this number is done or
   * refused. `tooSoon`: it was not looked at, send it again.
   */
  | {
      type: "editDone";
      editSeq: number;
      tooSoon?: true;
      /**
       * Undo is on: the step to take this edit back with. 0 = done, but such a thing cannot be
       * taken back; null = it changed nothing; omitted = it was not done.
       */
      undoStep?: number | null;
    }
  /**
   * Only to whoever asked for `undoBuild`. `restored` and `skipped` count tiles. `kept`: nothing
   * happened, and the step can still be taken back later.
   */
  | {
      type: "undoResult";
      ok: boolean;
      step: number;
      restored: number;
      skipped: number;
      kept?: true;
      code?: string;
    }
  | {
      type: "obstaclesDelta";
      roomId: string;
      add: ObstacleTile[];
      /** Tile keys ("x,z") that should be removed from the room. */
      remove: string[];
      /** Public Directory: hall bounds when slots grow while people are inside. */
      roomBounds?: RoomBounds;
    }
  | { type: "extraFloor"; roomId: string; tiles: ExtraFloorTile[] }
  | {
      type: "extraFloorDelta";
      roomId: string;
      add: ExtraFloorTile[];
      /** Tile keys ("x,z") that should be removed from the room. */
      remove: string[];
    }
  | {
      type: "baseFloorColorDelta";
      roomId: string;
      add: ExtraFloorTile[];
      remove: string[];
      loadChunks?: string[];
    }
  | {
      type: "removedBaseFloorDelta";
      roomId: string;
      /** Tile keys added to the "removed base" set (floor hole). */
      add: string[];
      /** Tile keys removed from the set (restore base floor). */
      remove: string[];
    }
  | {
      type: "noWalkFloorDelta";
      roomId: string;
      /** Tile keys newly marked No-Walk. */
      add: string[];
      /** Tile keys cleared of No-Walk. */
      remove: string[];
    }
  | { type: "canvasClaim"; x: number; z: number; address: string }
  | { type: "canvasTimer"; timeRemaining: number }
  | {
      type: "signboards";
      roomId: string;
      signboards: Array<{
        id: string;
        x: number;
        z: number;
        message: string;
        createdBy: string;
        createdAt: number;
      }>;
    }
  | {
      type: "attentionMarkers";
      roomId: string;
      attentionMarkers: AttentionMarker[];
    }
  | {
      type: "saleDisplays";
      roomId: string;
      saleDisplays: SaleDisplayWire[];
    }
  | {
      type: "billboards";
      roomId: string;
      billboards: Array<{
        id: string;
        anchorX: number;
        anchorZ: number;
        orientation: "horizontal" | "vertical";
        yawSteps: number;
        slides: string[];
        intervalMs: number;
        advertId: string;
        advertIds: string[];
        slideshowEpochMs: number;
        visitName: string;
        visitUrl: string;
        liveChart?: {
          range: "24h" | "7d";
          fallbackAdvertId: string;
          rangeCycle?: boolean;
          cycleIntervalSec?: number;
        };
        createdBy: string;
        createdAt: number;
      }>;
    }
  | {
      type: "voxelTextDelta";
      roomId: string;
      upsert?: VoxelTextSpec[];
      remove?: string[];
    }
  | {
      /** Answer to the sender of a voxel text command, matched by `ref`. */
      type: "voxelTextResult";
      ref: number;
      ok: boolean;
      spec?: VoxelTextSpec;
      code?: VoxelTextErrorCode;
    }
  | {
      type: "chat";
      from: string;
      fromAddress: string;
      text: string;
      at: number;
      bubbleOnly?: boolean; // If true, only show as bubble, not in chat log
      /** Admin Invisibility: log yes, speech bubble no. */
      suppressBubble?: boolean;
      /** land: said inside this zone and sent only to the players in it. */
      landZoneId?: number;
    }
  /**
   * Private whisper (WoW-style). Never broadcast: delivered only to the recipient
   * (`direction: "in"`, partner = sender) and echoed to the sender (`direction: "out"`,
   * partner = recipient). No 3D bubble.
   */
  | {
      type: "whisper";
      direction: "in" | "out";
      partnerAddress: string;
      partnerName: string;
      text: string;
      at: number;
    }
  /**
   * Only to the writer, after everything their line brought about: the line or whisper with this
   * number was said or refused. `waitMs`: it came too soon and was not looked at, send it again.
   */
  | { type: "chatDone"; chatSeq: number; said: boolean; waitMs?: number }
  /** Only to the owner: everybody they blocked, newest first. Null: nobody can block any more. */
  | { type: "blockedPeople"; people: { address: string; name: string }[] | null }
  /** Opening player only: gate swung visually but they cannot walk onto exit/front (or no path). */
  | { type: "gateWalkBlocked"; x: number; z: number; y: number }
  | { type: "error"; code: string }
  | {
      type: "designPublished";
      design: ReturnType<typeof designToWire>;
    }
  | { type: "designDeleted"; designId: string }
  | {
      type: "designUpdated";
      design: ReturnType<typeof designToWire>;
    }
  | {
      type: "designStampResult";
      ok: boolean;
      code?: string;
      obstacleCount?: number;
    }
  | {
      type: "blockClaimOffered";
      claimId: string;
      x: number;
      z: number;
      /** Stack index in `blockKey` (0..2). Omitted or 0 for legacy floor blocks. */
      y?: number;
      holdMs: number;
      completeBy: number;
    }
  | {
      type: "miningChallengeResult";
      ok: boolean;
      reason?: string;
    }
  | {
      type: "miningChallengeSelfResult";
      ok: boolean;
      action: "open" | "clear";
      reason?: string;
    }
  | {
      /** Admin > Bots: `count` of the room's `total` bots may be there, `here` are right now. */
      type: "adminBots";
      roomId: string;
      total: number;
      count: number;
      here: number;
    }
  | {
      type: "blockClaimResult";
      ok: boolean;
      reason?: string;
      /** If true, keep the local claim UI; only the message is informational. */
      recoverable?: boolean;
      x?: number;
      z?: number;
      /** Stack level of the mined block. */
      y?: number;
      amountNim?: string;
      /** True when Daily Earn Allowance partial-filled or zeroed this claim. */
      dailyEarnAllowanceBound?: boolean;
      /** Nothing remains today: the claim is refused (hostage gate), or this one was the last. */
      dailyEarnAllowanceExhausted?: boolean;
      /** After a successful capped earn: remaining NIM toward today's ceiling. */
      dailyEarnRemainingNim?: string;
      /** After a successful capped earn: today's ceiling NIM. */
      dailyEarnCeilingNim?: string;
      /** Tutorial Room: mine completed Step 1 - client advances Step Coach to Pay. */
      tutorialMineComplete?: boolean;
    }
  | {
      type: "joinRoomFailed";
      roomId: string;
      reason: "not_found" | "forbidden" | "tag_round" | "same_room" | "visit_limit";
    }
  | {
      type: "shaperReturnFailed";
      reason: "not_in_shaper";
    }
  | {
      type: "roomCatalog";
      rooms: Array<{
        id: string;
        displayName: string;
        /** Wallet of the creator; null for built-in rooms. */
        ownerAddress: string | null;
        playerCount: number;
        isPublic: boolean;
        /** Hub / Chamber / Canvas vs player-created. */
        isBuiltin: boolean;
        /** Admin-created official (dynamic id); listed with built-ins when public. */
        isOfficial?: boolean;
        /** Server-side hint for showing edit UI (owner or admin). */
        canEdit: boolean;
        isDeleted?: boolean;
        canDelete?: boolean;
        canRestore?: boolean;
        backgroundHueDeg?: number | null;
        backgroundNeutral?: RoomBackgroundNeutral | null;
        buildScore: number;
        thumbsUpCount: number;
        viewerThumbedUp: boolean;
        /** Your own public rooms, unless `ROOM_LIKE_NEWS_ENABLED=0`: likes on top of this are new to you. */
        likesSeen?: { count: number; agoMs?: number };
      }>;
    }
  | {
      type: "roomThumbsUpResult";
      roomId: string;
      ok: boolean;
      thumbsUpCount?: number;
      viewerThumbedUp?: boolean;
      reason?: string;
    }
  | {
      type: "roomActionResult";
      action: "deleteRoom" | "restoreRoom";
      ok: boolean;
      roomId?: string;
      reason?: string;
    }
  | { type: "canvasCountdown"; text: string; msRemaining: number }
  | {
      type: "directoryRanking";
      nextAtMs: number;
      serverNowMs: number;
      intervalMs: number;
    }
  // worldcup: dynamic ball positions (throttled) + goal celebration
  | { type: "ballState"; roomId: string; balls: WorldcupBallWire[] }
  | { type: "goalieState"; roomId: string; goalies: WorldcupGoalieWire[] }
  | {
      type: "goalScored";
      roomId: string;
      goalId: string;
      scorerAddress: string | null;
      scorerName: string | null;
      /** ISO country code credited, or null if the scorer has not picked one yet. */
      country: string | null;
      /** Leading countries after this goal (code + total goals). */
      topCountries: Array<{ code: string; goals: number }>;
    }
  // worldcup: per-scorer NIM reward outcome for a Free Play Field goal (sent only to the
  // scorer, never broadcast - the reward cap/budget is personal, not public).
  | {
      type: "goalRewardOutcome";
      roomId: string;
      /** `ok` = NIM credited; `wallet_cap`/`budget_exhausted` = no NIM this time. */
      reason: "ok" | "wallet_cap" | "budget_exhausted";
      /** Set only when `reason === "ok"` - the NIM credited, e.g. "0.25". */
      amountNim?: string;
    }
  // worldcup: spawn / remove a 1v1 spectate portal in a room (room-scoped)
  | ({ type: "matchPortalSpawn"; roomId: string } & WorldcupPortalWire)
  | { type: "matchPortalRemove"; roomId: string; matchId: string }
  // worldcup: pre-teleport handshake countdown shown to both players in the origin room
  | {
      type: "matchCountdown";
      roomId: string;
      /** ms until both players are teleported into the Match Pitch. */
      durationMs: number;
      /** The other player's wallet + chosen country (ISO alpha-2) or null, for the overlay. */
      opponentAddress: string;
      opponentCountry: string | null;
      /** The receiving player's chosen country (ISO alpha-2) or null. */
      selfCountry: string | null;
    }
  // worldcup: 1v1 Match live state + terminal result (Match Pitch rooms only)
  | {
      type: "matchState";
      roomId: string;
      matchId: string;
      scoreA: number;
      scoreB: number;
      phase: WorldcupMatchPhase;
      /** Remaining ms in the current phase (regulation, then golden goal). */
      remainingMs: number;
      /** Post-goal kickoff freeze remaining (0 = movement allowed). */
      kickoffRemainingMs: number;
      /** Wallet of side a (challenger) / side b (accepter), so the client knows its side. */
      aAddress: string;
      bAddress: string;
      /** Chosen country (ISO alpha-2) of each side, or null; for the flag scoreboard + crowd. */
      aCountry: string | null;
      bCountry: string | null;
    }
  | {
      type: "matchEnded";
      roomId: string;
      matchId: string;
      outcome: WorldcupMatchOutcome;
      scoreA: number;
      scoreB: number;
      aAddress: string;
      bAddress: string;
      aCountry: string | null;
      bCountry: string | null;
      /** ms before entrants are returned home (drives the Match Result Overlay countdown). */
      resultLingerMs: number;
    }
  // worldcup: a goal was scored in a 1v1 Match - announce it + drive the kickoff reset countdown
  | {
      type: "matchGoal";
      roomId: string;
      matchId: string;
      /** Which side scored (after own-goal resolution). */
      side: WorldcupMatchSide;
      scoreA: number;
      scoreB: number;
      /** Chosen country (ISO alpha-2) of the scoring side, or null, for the goal banner flag. */
      country: string | null;
      /**
       * ms both players are reset + frozen before play resumes (0 when this goal ended the
       * Match, so the client just flashes "GOAL!" and lets `matchEnded` show the result).
       */
      kickoffMs: number;
    }
  | ({ type: "mosquitoTag"; roomId: string } & MosquitoTagWire)
  | GamesMsg
  | import("./connected/atlas.js").AtlasMessage
  | {
      type: "worldcupLeaderboard";
      roomId: string;
      /** The receiving player's chosen country (null until picked). */
      selfCountry: string | null;
      /** Leading countries today (UTC); empty right after a daily reset. */
      topCountries: Array<{ code: string; goals: number }>;
      /** Previous UTC day's winning country (crowd flag); null if none yet. */
      prevWinnerCountry?: string | null;
      /** True when this update was triggered by the daily UTC reset. */
      dailyReset?: boolean;
    }
  // directInvite: Play Space overlay state (roster + capacity) for every member
  | {
      type: "directInviteState";
      slug: string;
      phase: string;
      hostDisplayName: string;
      shareUrl: string;
      expiresAtMs: number;
      isHost: boolean;
      roster: Array<{ displayName: string }>;
      occupancy: number;
      capacity: number;
    }
  | {
      type: "directInviteError";
      code: "expired" | "full" | "closed" | "not_found" | "disabled";
      message?: string;
    }
  /** Echo for RTT / latency HUD (see `clientPing` inbound). */
  | { type: "clientPong"; id: number }
  /** The next message is this long. A browser cannot see it coming in, and may think the line is dead. */
  | { type: "bigMessageNext"; chars: number }
  | {
      /** Something in the forum concerns this player: refetch `GET /api/forum/summary`. */
      type: "forumActivity";
      /** Sent to everyone because a topic opened, so clients spread their refetch out. */
      newThread: boolean;
    }
  | {
      /** Header Announcement: a short-lived line that takes over the header marquee. */
      type: "headerAnnouncement";
      id: string;
      text: string;
      durationMs: number;
    }
  | {
      type: "serverNotice";
      kind: "restart_pending";
      /** Seconds until the server process is expected to exit (operator-scheduled). */
      etaSeconds: number;
      message?: string;
      /** Monotonic per-process; higher values supersede older notices on the client. */
      seq: number;
    }
  | {
      type: "holidayState";
      holiday: HolidayState | null;
    }
  | {
      type: "dayNightState";
      dayNight: DayNightState | null;
    }
  | {
      /** Someone else in the room mined a gold block. Nothing in here says how much it paid. */
      type: "mineBurst";
      x: number;
      z: number;
      y: number;
      minerAddress: string;
    }
  | {
      /** Somebody likes this room. Who it was stays between them and the server. */
      type: "roomLiked";
      x: number;
      z: number;
    }
  | {
      type: "wave";
      fromAddress: string;
      /** Who they wave at. Missing when that player wants no waves from them. */
      toAddress?: string;
      /** An answer to a wave. */
      back: boolean;
    }
  | {
      type: "shopAccess";
      shopOpen: boolean;
      shaperReachable: boolean;
    }
  | {
      type: "achievementUnlocked";
      achievementId: string;
      title: string;
      description: string;
      points: number;
      rewardSku: string | null;
      rewardDisplayName: string | null;
      totalPoints: number;
    }
  | {
      type: "achievementCelebration";
      address: string;
    }
  | {
      type: "cosmeticUnlockGranted";
      cosmeticSku: string;
      presetId: string;
      displayName: string;
      intentId: string;
    };

function deliverAchievementUnlocks(
  ws: WebSocket,
  unlocks: AchievementUnlockWire[]
): void {
  for (const u of unlocks) {
    wsSafeSend(ws, {
      type: "achievementUnlocked",
      achievementId: u.achievementId,
      title: u.title,
      description: u.description,
      points: u.points,
      rewardSku: u.rewardSku,
      rewardDisplayName: u.rewardDisplayName,
      totalPoints: u.totalPoints,
    } satisfies OutMsg);
  }
}

function broadcastAchievementCelebrations(
  roomId: string,
  address: string,
  unlockCount: number
): void {
  const n = achievementCelebrationCount(unlockCount);
  for (let i = 0; i < n; i++) {
    broadcast(roomId, { type: "achievementCelebration", address });
  }
}

function findClientConnByWs(
  ws: WebSocket
): { roomId: string; conn: ClientConn } | null {
  for (const [roomId, room] of rooms) {
    for (const conn of room.values()) {
      if (conn.ws === ws) return { roomId, conn };
    }
  }
  return null;
}

function deliverAchievementUnlocksWithCelebration(
  unlocks: AchievementUnlockWire[],
  ctx: { ws: WebSocket; address: string; roomId: string } | null,
  wsFallback?: WebSocket
): void {
  if (unlocks.length === 0) return;
  const ws = ctx?.ws ?? wsFallback;
  if (!ws) return;
  deliverAchievementUnlocks(ws, unlocks);
  if (ctx) {
    broadcastAchievementCelebrations(ctx.roomId, ctx.address, unlocks.length);
    const room = roomOf(ctx.roomId);
    const conn = room.get(ctx.address);
    if (conn) {
      const prevLevel = conn.player.playerLevel;
      refreshPlayerLevelOnPlayer(conn.player);
      if (conn.player.playerLevel !== prevLevel) {
        broadcastPresenceStateDelta(ctx.roomId, [conn]);
      }
    }
  }
}

function achievementUnlockHandler(ws: WebSocket) {
  return (unlocks: AchievementUnlockWire[]) => {
    const found = findClientConnByWs(ws);
    deliverAchievementUnlocksWithCelebration(
      unlocks,
      found
        ? { ws, address: found.conn.address, roomId: found.roomId }
        : null,
      ws
    );
  };
}

function achievementUnlockHandlerForAddress(address: string) {
  const compact = compactAddress(address);
  return (unlocks: AchievementUnlockWire[]) => {
    if (unlocks.length === 0) return;
    for (const [roomId, room] of rooms) {
      for (const conn of room.values()) {
        if (compactAddress(conn.address) === compact) {
          deliverAchievementUnlocksWithCelebration(unlocks, {
            ws: conn.ws,
            address: conn.address,
            roomId,
          });
          return;
        }
      }
    }
  };
}

/** A paid Cosmetic Unlock was granted: tell every open connection of that wallet. */
export function notifyCosmeticUnlockGranted(
  wallet: string,
  info: { cosmeticSku: string; presetId: string; displayName: string; intentId: string }
): void {
  const compact = compactAddress(wallet);
  for (const room of rooms.values()) {
    for (const conn of room.values()) {
      if (compactAddress(conn.address) === compact) {
        wsSafeSend(conn.ws, { type: "cosmeticUnlockGranted", ...info } satisfies OutMsg);
      }
    }
  }
}

/** A membership was paid for, or it changed or ended (`paid` false): show the badge, tell the player, and update the land price for them. */
export function notifyMembershipChanged(wallet: string, paid = true): void {
  const compact = compactAddress(wallet);
  const level = membershipLevelOf(wallet);
  for (const [roomId, room] of rooms) {
    for (const conn of room.values()) {
      if (compactAddress(conn.address) !== compact) continue;
      shownMembership.set(conn, level);
      wsSafeSend(conn.ws, { type: "membershipChanged", level, paid } satisfies OutMsg);
      if (conn.streamObserver) continue;
      broadcastPresenceStateDelta(roomId, [conn]);
      if (isLandRoomId(roomId)) landWorld(roomId)?.tellPrice(conn.address);
    }
  }
}

const MEMBERSHIP_SWEEP_MS = 10_000;
const PLACES_SAVE_MS = 30_000;
const shownMembership = new WeakMap<ClientConn, MembershipLevel | null>();

/** Paid time runs out by the clock, and someone standing still sends nothing that would drop their badge. */
function sweepEndedMemberships(): void {
  for (const room of rooms.values()) {
    for (const conn of [...room.values()]) {
      const level = membershipLevelOf(conn.address);
      const shown = shownMembership.get(conn);
      if (shown === undefined) shownMembership.set(conn, level);
      else if (shown !== level) notifyMembershipChanged(conn.address, false);
    }
  }
}

/** HTTP/fulfill paths that unlock achievements while a wallet is online. */
export function deliverAchievementUnlocksForWallet(
  wallet: string,
  unlocks: AchievementUnlockWire[]
): void {
  achievementUnlockHandlerForAddress(wallet)(unlocks);
}

function onPlayerEnteredRoom(
  conn: ClientConn,
  roomId: string,
  opts?: {
    isRoomChange?: boolean;
    spawnHint?: { x: number; z: number };
    /** True when spawn came from an explicit door transition (not resume reconnect). */
    doorSpawn?: boolean;
    /** Out of the world of a game, to where they stood: no visit either. */
    backFromGame?: boolean;
  }
): void {
  // goldRoom: the stream shows the banner too.
  goldRooms?.onEnter(conn.player.address);
  if (conn.streamObserver) return;
  if (isWildsRoomId(roomId)) wildsEngineFor(roomId)?.onEnter(conn.player.address);
  if (isOverspaceRoomId(roomId)) wildsOverspace?.onConnect(conn.player.address);
  if (isLandRoomId(roomId)) landWorld(roomId)?.onEnter(conn.player.address);
  if (isGameWorldRoomId(roomId)) homes.playing(conn.player.address);
  else homes.entered(conn.player.address, normalizeRoomId(roomId), isHallRunRoomId(roomId));
  if (opts?.isRoomChange) friends.moved(conn.player.address);
  // The world of a game is not a place to have been.
  if (isGameWorldRoomId(roomId) || opts?.backFromGame) return;
  // guests: nothing of them is kept.
  if (isArcadeGuest(conn.player.address)) return;
  ensureAchievementRewardEntitlements(conn.player.address);
  const onUnlock = achievementUnlockHandler(conn.ws);
  try {
    recordLoginStreakForWallet(conn.player.address);
  } catch (e) {
    console.error("[login-streak]", e);
  }
  evaluateVisitDayAchievements(conn.player.address, onUnlock);
  if (normalizeRoomId(roomId) === HUB_ROOM_ID) {
    fireAchievementEvent(conn.player.address, "enter_commons", onUnlock);
  }
  if (isCosmeticGalleryRoom(roomId)) {
    fireAchievementEvent(conn.player.address, "enter_the_shaper", onUnlock);
  }
  // hall: every run has a new room, which is no new place.
  if (!isHallRunRoomId(roomId)) recordExplorationRoomEntry(conn.player.address, roomId, onUnlock);
  atlas().entered(conn.player.address, normalizeRoomId(roomId));
  noteSeasonalPresence(conn, normalizeRoomId(roomId));
  if (opts?.doorSpawn && opts.spawnHint) {
    recordExplorationDoorFromSpawn(
      conn.player.address,
      roomId,
      opts.spawnHint.x,
      opts.spawnHint.z,
      onUnlock
    );
  }
  if (opts?.isRoomChange) {
    fireAchievementEvent(conn.player.address, "visit_room", onUnlock);
  }
  {
    const listing = getDynamicRoomListingMeta(roomId);
    if (
      listing &&
      isKnockKnockEligibleVisit({
        roomId,
        isPublic: listing.isPublic,
        isBuiltin: isBuiltinRoomId(roomId),
        isOfficial: listing.isOfficial,
        isPlaySpace: isInviteLobbyRoomId(roomId),
        ownerAddress: listing.ownerAddress,
        visitorAddress: conn.player.address,
      })
    ) {
      fireAchievementEvent(conn.player.address, "knock_knock", onUnlock);
    }
  }
  {
    const listing = getDynamicRoomListingMeta(roomId);
    if (listing?.ownerAddress) {
      recordPublicRoomVisitor(
        listing.ownerAddress,
        conn.player.address,
        roomId,
        (unlocks) => deliverAchievementUnlocksForWallet(listing.ownerAddress!, unlocks)
      );
    }
  }
  for (const notice of consumePublicDemotionNotices(conn.player.address)) {
    wsSafeSend(conn.ws, {
      type: "chat",
      from: "System",
      fromAddress: "SYSTEM",
      text: `Your room ${notice.displayName} was set to private until it has ${MIN_BUILDS_FOR_PUBLIC} builds (currently ${notice.score}).`,
      at: Date.now(),
    } satisfies OutMsg);
  }
}

function spatialFilteredOutMsgType(type: OutMsg["type"]): boolean {
  return (
    type === "obstaclesDelta" ||
    type === "baseFloorColorDelta" ||
    type === "extraFloorDelta" ||
    type === "removedBaseFloorDelta" ||
    type === "noWalkFloorDelta"
  );
}

const rooms = new Map<string, Map<string, ClientConn>>();

/** Per-room last shown Click Marker time, keyed by player address. */
const movementWatchClickIntervalByRoom = new Map<
  string,
  MovementWatchClickIntervalState
>();

/** Server-authoritative Shaper return origin (room + tile when they entered The Shaper). */
const SHAPER_RETURN_TTL_MS = 30 * 60 * 1000;
type ShaperReturnOrigin = { roomId: string; x: number; z: number; ts: number };
const shaperReturnOrigins = new Map<string, ShaperReturnOrigin>();

function rememberShaperReturnOrigin(
  address: string,
  fromRoomId: string,
  x: number,
  z: number
): void {
  if (isCosmeticGalleryRoom(fromRoomId)) return;
  shaperReturnOrigins.set(address, {
    roomId: normalizeRoomId(fromRoomId),
    x,
    z,
    ts: Date.now(),
  });
}

function consumeShaperReturnOrigin(address: string): ShaperReturnOrigin | null {
  const stored = shaperReturnOrigins.get(address);
  shaperReturnOrigins.delete(address);
  if (!stored) return null;
  if (Date.now() - stored.ts > SHAPER_RETURN_TTL_MS) return null;
  return stored;
}

function isValidShaperReturnRoom(roomId: string): boolean {
  const n = normalizeRoomId(roomId);
  return (
    roomId.trim() !== "" &&
    hasRoom(roomId) &&
    !worldcupIsMatchPitch(n) &&
    !isInviteLobbyRoomId(n) &&
    !isCosmeticGalleryRoom(roomId)
  );
}

function humanCompactAddressesInRoom(roomId: string): Set<string> {
  const r = rooms.get(normalizeRoomId(roomId));
  const out = new Set<string>();
  if (!r) return out;
  for (const c of r.values()) {
    if (String(c.displayName || "").trimStart().startsWith("[NPC]")) continue;
    out.add(compactAddress(c.address));
  }
  return out;
}

/** Human wallets a line of `from` reaches (excludes stream observers and NPC labels). */
function liveChatAudienceInRoom(roomId: string, from: string): string[] {
  const r = rooms.get(normalizeRoomId(roomId));
  const out: string[] = [];
  if (!r) return out;
  const speaker = speakerKey(from);
  for (const c of r.values()) {
    if (c.streamObserver) continue;
    if (String(c.displayName || "").trimStart().startsWith("[NPC]")) continue;
    if (isDeafTo(c, speaker)) continue;
    out.push(compactAddress(c.address));
  }
  return out.sort();
}

function logChatBacklogDelivered(
  sessionId: string,
  address: string,
  roomId: string,
  backlog: ChatBacklogLine[]
): void {
  if (!backlog.length) return;
  logGameplayEvent(
    sessionId,
    address,
    roomId,
    ANALYTICS_EVENT_KINDS.chatBacklogDelivered,
    {
      lines: backlog.map((l) => ({
        at: l.at,
        fromAddress: compactAddress(l.fromAddress),
      })),
    }
  );
}
/** Server-driven avatars (not WebSocket clients); merged into player snapshots / ticks. */
type NpcGroup = {
  bots: Wanderer<PlayerState>[];
  rng: () => number;
  canStand: (x: number, z: number) => boolean;
  retryAt: number;
};
const wanderers = new Map<string, NpcGroup>();
/** Last known spawn position per room + wallet (persists across sessions). */
const lastSpawnByRoom = new Map<
  string,
  Map<string, { x: number; z: number; y?: number }>
>();
/** Placed objects per room: key = blockKey(x,z,y), value = props. */
const roomPlaced = new Map<string, Map<string, PlacedProps>>();
/** Walkable tiles outside the core room (must connect to core or another extra). */
const roomExtraFloor = new Map<string, Map<string, number>>();
/** Custom tint on core/base walkable floor tiles within the room grid. */
const roomBaseFloorColors = new Map<string, Map<string, number>>();
/** Base-room tiles carved away in custom (dynamic) rooms only; tileKey "x,z". */
const roomBaseFloorRemoved = new Map<string, Set<string>>();

loadWorldState(
  roomPlaced,
  roomExtraFloor,
  roomBaseFloorColors,
  roomBaseFloorRemoved,
  lastSpawnByRoom,
  normalizeRoomId
);
registerWorldStateRefs(
  roomPlaced,
  roomExtraFloor,
  roomBaseFloorColors,
  roomBaseFloorRemoved,
  lastSpawnByRoom,
  normalizeRoomId
);
initPlaySpaceTemplateStore();
initTutorialTemplateStore();

setUnlockPadLookup((roomId, instanceId) => {
  const placed = roomPlaced.get(normalizeRoomId(roomId));
  if (!placed) return null;
  const want = instanceId.trim();
  for (const v of placed.values()) {
    const cfg = v.unlockPad ? normalizeUnlockPadConfig(v.unlockPad) : null;
    if (cfg && cfg.instanceId === want) return cfg;
  }
  return null;
});

function tutorialWelcomeForAddress(
  address: string,
  roomId: string,
  nimiqPay: boolean,
  viaTeleporter?: boolean
): TutorialWelcome | undefined {
  ensureTutorialRoomLayout(roomId);
  return buildTutorialWelcomeForConn({
    wallet: address,
    roomId,
    sessionNimiqPay: nimiqPay,
    viaTeleporter,
    listMineSlots: () => listTutorialMineSlotTileKeys(roomId),
    isAdmin: isAdmin(address),
  });
}

/** One-time: replace Pixel random-color seed with uniform neutral gray; then fill gaps. */
function migratePixelRoomToNeutralBaseFloor(): void {
  if (hasPixelNeutralFloorMigration()) return;
  const id = normalizeRoomId(PIXEL_ROOM_ID);
  const colors = baseFloorColorMap(id);
  colors.clear();
  markPixelNeutralFloorMigration();
  scheduleRoomSave(id, "pixelMigration");
  console.log("[pixel] cleared floor color map for neutral implicit default");
}

/** Drop persisted neutral-gray entries - only non-default paints are stored. */
function migratePixelRoomToImplicitDefaultFloor(): void {
  if (hasPixelImplicitFloorMigration()) return;
  const id = normalizeRoomId(PIXEL_ROOM_ID);
  const colors = baseFloorColorMap(id);
  let removed = 0;
  for (const [k, v] of [...colors]) {
    const [x, z] = k.split(",").map(Number);
    if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
    if (
      pixelImplicitFloorColorRgb(x!, z!) === v ||
      v === DEFAULT_PIXEL_CENTRAL_DARK_COLOR_RGB
    ) {
      colors.delete(k);
      removed++;
    }
  }
  markPixelImplicitFloorMigration();
  if (removed > 0) scheduleRoomSave(id, "pixelMigration");
  console.log(
    `[pixel] implicit default floor - removed ${removed} redundant entries, ${colors.size} painted tiles kept`
  );
}

/** One-time: drop persisted tiles that match checkerboard / spawn-square implicit colors. */
function migratePixelRoomCheckerboardFloor(): void {
  if (hasPixelCheckerboardFloorMigration()) return;
  const id = normalizeRoomId(PIXEL_ROOM_ID);
  const colors = baseFloorColorMap(id);
  let removed = 0;
  for (const [k, v] of [...colors]) {
    const [x, z] = k.split(",").map(Number);
    if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
    if (
      pixelImplicitFloorColorRgb(x!, z!) === v ||
      v === DEFAULT_PIXEL_CENTRAL_DARK_COLOR_RGB
    ) {
      colors.delete(k);
      removed++;
    }
  }
  markPixelCheckerboardFloorMigration();
  if (removed > 0) scheduleRoomSave(id, "pixelMigration");
  invalidatePixelBoardPngCache();
  console.log(
    `[pixel] checkerboard implicit floor - removed ${removed} redundant entries`
  );
}

migratePixelRoomToNeutralBaseFloor();
migratePixelRoomToImplicitDefaultFloor();
migratePixelRoomCheckerboardFloor();

/** Canvas room timer (in milliseconds) - 1 minute */
const CANVAS_TIMER_DURATION_MS = 1 * 60 * 1000;
const CANVAS_SPAWN_X = 0;
const CANVAS_SPAWN_Z = 14;
const CANVAS_COUNTDOWN_MS = 15_000;
/** Cooldown period between rounds (in milliseconds) - 10 seconds */
const CANVAS_COOLDOWN_MS = 10 * 1000;

// Initialize canvas room with maze layout
function generateCanvasMaze(): void {
  const canvasId = normalizeRoomId(CANVAS_ROOM_ID);
  const bounds = getRoomBaseBounds(canvasId);
  
  // Spawn point where players enter
  const spawnX = CANVAS_SPAWN_X;
  const spawnZ = CANVAS_SPAWN_Z;
  
  // Pick a random exit portal location far from spawn
  // Generate random coordinates in the maze bounds, ensuring distance from spawn
  const minDistance = 15; // Minimum distance from spawn to ensure challenge
  let exitX: number;
  let exitZ: number;
  let attempts = 0;
  
  do {
    exitX = Math.floor(bounds.minX + Math.random() * (bounds.maxX - bounds.minX + 1));
    exitZ = Math.floor(bounds.minZ + Math.random() * (bounds.maxZ - bounds.minZ + 1));
    const distance = Math.sqrt((exitX - spawnX) ** 2 + (exitZ - spawnZ) ** 2);
    if (distance >= minDistance) break;
    attempts++;
  } while (attempts < 100); // Failsafe to prevent infinite loop
  
  // Fallback to far corner if we couldn't find a good spot
  if (attempts >= 100) {
    exitX = -14;
    exitZ = -14;
  }

  console.log(`[canvas] Generating maze from spawn (${spawnX}, ${spawnZ}) to exit portal (${exitX}, ${exitZ})`);

  // Generate maze with a random seed for variety each round
  const seed = Math.floor(Math.random() * 1000000);
  const walls = generateMaze(
    bounds.minX,
    bounds.maxX,
    bounds.minZ,
    bounds.maxZ,
    spawnX,
    spawnZ,
    exitX,
    exitZ,
    seed
  );

  // Get or create placed map for canvas room
  let placed = roomPlaced.get(canvasId);
  if (!placed) {
    placed = new ChunkIndexedMap();
    roomPlaced.set(canvasId, placed);
  }

  // Clear existing maze walls and portal (keep only non-maze blocks)
  const keysToRemove: string[] = [];
  for (const [key, props] of placed) {
    // Remove locked blocks (maze walls and portal from previous round)
    if (props.locked) {
      keysToRemove.push(key);
    }
  }
  for (const key of keysToRemove) {
    placed.delete(key);
  }

  // Place new maze walls
  for (const wallKey of walls) {
    placed.set(wallKey, {
      passable: false,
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
      colorRgb: BLOCK_COLOR_MAZE_RGB,
      locked: true, // Lock maze walls so they can't be edited
    });
  }

  // Always place a visible portal/teleport at the exit
  const exitKey = tileKey(exitX, exitZ);
  placed.set(exitKey, {
    passable: true, // Players can walk through it
    half: false,
    quarter: true, // Make it a quarter-height platform
    hex: true, // Hexagonal shape for visual distinction
    pyramid: false,
    pyramidBaseScale: 1,
    hexRadiusScale: 1,
    sphere: false,
    sphereRadiusScale: 1,
    ramp: false,
    rampDir: 0,
    colorRgb: BLOCK_COLOR_EXIT_PORTAL_RGB,
    locked: true, // Lock so players can't edit it
  });
  
  // Broadcast the new maze to all players in canvas room
  broadcast(CANVAS_ROOM_ID, {
    type: "obstacles",
    roomId: canvasId,
    tiles: obstaclesToList(canvasId),
  });

  console.log(`[canvas] New maze generated with ${walls.size} wall blocks and exit portal at (${exitX}, ${exitZ}), seed: ${seed}`);
}

// Initialize maze on server startup
generateCanvasMaze();

function placedMap(roomId: string): Map<string, PlacedProps> {
  let m = roomPlaced.get(roomId);
  if (!m) {
    m = new ChunkIndexedMap();
    roomPlaced.set(roomId, m);
  }
  return m;
}

/** Play Space rooms that already received a template seed. */
const playSpaceLayoutSeeded = new Set<string>();

function playSpaceJoinSpawn(roomId: string): { x: number; z: number } {
  const runtime = getPlaySpaceRoomRuntime(roomId);
  if (runtime?.joinSpawn) return runtime.joinSpawn;
  return { x: PLAY_SPACE_SPAWN.x, z: PLAY_SPACE_SPAWN.z };
}

function playSpaceBackgroundState(roomId: string): {
  hueDeg: number | null;
  neutral: RoomBackgroundNeutral | null;
} {
  const runtime = getPlaySpaceRoomRuntime(roomId);
  if (runtime) {
    return { hueDeg: runtime.backgroundHueDeg, neutral: runtime.backgroundNeutral };
  }
  return { hueDeg: PLAY_SPACE_BACKGROUND_HUE_DEG, neutral: null };
}

function backgroundOf(roomId: string): { hueDeg: number | null; neutral: RoomBackgroundNeutral | null } {
  if (isInviteLobbyRoomId(roomId) || isTutorialRuntimeRoomId(roomId) || isTutorialStagingRoomId(roomId)) {
    return playSpaceBackgroundState(roomId);
  }
  if (isPlayerCreatedRoom(roomId)) return getDynamicRoomBackgroundState(roomId);
  const set = getBuiltinRoomBackgroundState(roomId);
  const hall = hallLayout(roomId);
  return hall && set.hueDeg === null && set.neutral === null ? { hueDeg: null, neutral: hall.background } : set;
}

function templateIdForInviteLobbyRoom(roomId: string): string {
  if (!isInviteLobbyRoomId(roomId)) {
    return getDefaultPlaySpaceTemplate()?.id ?? "";
  }
  const slug = roomId.startsWith(INVITE_LOBBY_PREFIX)
    ? roomId.slice(INVITE_LOBBY_PREFIX.length)
    : roomId.replace("invite-lobby-", "");
  const inv = getInviteBySlug(slug);
  if (inv?.templateId) return inv.templateId;
  return getDefaultPlaySpaceTemplate()?.id ?? "";
}

function resolvePlaySpaceTemplateForRoom(roomId: string) {
  const templateId = templateIdForInviteLobbyRoom(roomId);
  return (
    getPlaySpaceTemplate(templateId) ??
    getDefaultPlaySpaceTemplate() ??
    null
  );
}

/** Apply the Play Space Template build shell once per invite-lobby room id. */
function ensurePlaySpaceLayout(roomId: string): void {
  if (!isInviteLobbyRoomId(roomId) || playSpaceLayoutSeeded.has(roomId)) return;
  playSpaceLayoutSeeded.add(roomId);
  const template = resolvePlaySpaceTemplateForRoom(roomId);
  if (!template) return;
  const shell = template.buildShell;
  registerPlaySpaceRoomRuntime(roomId, {
    bounds: shell.bounds,
    backgroundHueDeg: shell.backgroundHueDeg,
    backgroundNeutral: shell.backgroundNeutral,
    joinSpawn: shell.joinSpawn,
  });
  applyBuildShell(shell, {
    clearGeometry: () => {
      roomPlaced.delete(roomId);
      roomBaseFloorColors.delete(roomId);
      roomExtraFloor.delete(roomId);
      roomBaseFloorRemoved.delete(roomId);
      clearRoomAttentionMarkersGlobal(roomId);
      clearRoomNoWalkFloorGlobal(roomId);
    },
    setObstacle: (tile, props) => {
      placedMap(roomId).set(tile, { ...props, locked: false });
    },
    setExtraFloor: (x, z, colorRgb) => {
      extraFloorMap(roomId).set(tileKey(x, z), colorRgb);
    },
    setBaseFloorColor: (x, z, colorRgb) => {
      baseFloorColorMap(roomId).set(tileKey(x, z), colorRgb);
    },
    addRemovedBaseFloor: (key) => {
      baseFloorRemovedEnsure(roomId).add(key);
    },
    setAttentionMarkers: (markers) => {
      replaceRoomAttentionMarkers(roomId, markers);
    },
    setNoWalkFloor: (keys) => {
      replaceRoomNoWalkFloor(roomId, keys);
    },
  });
}

/** Drop ephemeral Play Space geometry when the room is torn down. */
function clearPlaySpaceLayout(roomId: string): void {
  if (!isInviteLobbyRoomId(roomId)) return;
  playSpaceLayoutSeeded.delete(roomId);
  clearPlaySpaceRoomRuntime(roomId);
  roomPlaced.delete(roomId);
  roomBaseFloorColors.delete(roomId);
  roomExtraFloor.delete(roomId);
  roomBaseFloorRemoved.delete(roomId);
  clearRoomAttentionMarkersGlobal(roomId);
  clearRoomNoWalkFloorGlobal(roomId);
  lastSpawnByRoom.delete(roomId);
}

const tutorialLayoutSeeded = new Set<string>();

function listTutorialMineSlotTileKeys(roomId: string): string[] {
  const placed = roomPlaced.get(roomId);
  if (!placed) return [];
  const out: string[] = [];
  for (const [k, v] of placed) {
    if (v.tutorialMineSlot) out.push(k);
  }
  return out;
}

/**
 * wilds: the teleporter tile each wallet entered the Wilds from. Kept across zone travel and
 * reconnects (door transitions reconnect), so the zone 1 door can take them back onto it.
 * In memory only: after a server restart the door falls back to the Hub default spawn.
 */
const wildsEntryOrigin = new Map<string, { roomId: string; x: number; z: number }>();

/**
 * wilds: the west door goes back the way you came. Zone 1: onto the teleporter you entered by
 * (its room's default spawn if it is gone). Later zones: the previous zone's start, in its camp.
 * Null keeps the static door (Hub default spawn).
 */
function wildsDoorTargetFor(
  roomId: string,
  wallet: string
): { targetRoomId: string; spawnX: number; spawnZ: number } | null {
  const zone = WILDS_ZONES.find((z) => z.roomId === normalizeRoomId(roomId));
  if (!zone) return null;
  if (zone.index > 1) {
    const prev = WILDS_ZONES.find((z) => z.index === zone.index - 1);
    return prev ? { targetRoomId: prev.roomId, spawnX: WILDS_SPAWN.x, spawnZ: WILDS_SPAWN.z } : null;
  }
  const origin = wildsEntryOrigin.get(wallet);
  if (!origin) return null;
  const originId = normalizeRoomId(origin.roomId);
  if (isWildsRoomId(originId) || !hasRoom(originId)) return null;
  const tile = snapToTile(origin.x, origin.z);
  const onTeleporter =
    teleporterStillOnTile(originId, tile.x, tile.z) && isWalkableForRoom(originId, tile.x, tile.z);
  const spawn = onTeleporter
    ? tile
    : originId === CHAMBER_ROOM_ID
      ? { x: CHAMBER_DEFAULT_SPAWN.x, z: CHAMBER_DEFAULT_SPAWN.z }
      : resolveStandardJoinSpawn(originId);
  return { targetRoomId: originId, spawnX: spawn.x, spawnZ: spawn.z };
}

/** Placed teleporters of a room that have a destination, one per tile (what you can stand on). */
function configuredTeleporters(roomId: string): ReturnTeleporter[] {
  const placed = placedMap(roomId);
  const out: ReturnTeleporter[] = [];
  for (const [key, props] of placed) {
    const tp = props.teleporter;
    const at = tp && "targetRoomId" in tp ? parsePlacedKey(key) : null;
    if (!at || !teleporterStillOnTile(roomId, at.x, at.z)) continue;
    const { targetRoomId, targetX, targetZ } = tp as Extract<typeof tp, { targetRoomId: string }>;
    out.push({ x: at.x, z: at.z, targetRoomId: normalizeRoomId(targetRoomId), targetX, targetZ });
  }
  return out;
}

/** Arrive on the door or teleporter back to where you came from, if the room has one. */
function arrivalTile(
  fromRoomId: string,
  from: { x: number; z: number },
  toRoomId: string,
  landing: { x: number; z: number }
): { x: number; z: number } {
  const to = normalizeRoomId(toRoomId);
  const fromId = normalizeRoomId(fromRoomId);
  if (to === fromId) return landing;
  return (
    pickReturnTile({
      fromRoomId: fromId,
      from,
      landing,
      authoredLanding: isPlayerCreatedRoom(to),
      doors: getDoorsForRoom(to).map((d) => ({ ...d, targetRoomId: normalizeRoomId(d.targetRoomId) })),
      teleporters: configuredTeleporters(to),
      canStandOn: (t) => isWalkableForRoom(to, t.x, t.z),
    }) ?? landing
  );
}

function welcomeDoorsForRoom(roomId: string, wallet: string) {
  const wildsDoor = isWildsRoomId(roomId) ? wildsDoorTargetFor(roomId, wallet) : null;
  return getDoorsForRoom(roomId)
    .map((d) => {
      if (wildsDoor) return { ...d, ...wildsDoor };
      // The Hub has no door to the Land map or the Wilds, but may have a teleporter there.
      if (!isLandRoomId(roomId) && !isWildsRoomId(roomId)) return d;
      const back = arrivalTile(roomId, d, d.targetRoomId, { x: d.spawnX, z: d.spawnZ });
      return { ...d, spawnX: back.x, spawnZ: back.z };
    })
    .map((d) => ({
    x: d.x,
    z: d.z,
    targetRoomId: normalizeRoomId(d.targetRoomId),
    spawnX: d.spawnX,
    spawnZ: d.spawnZ,
  }));
}

/** Apply the published Tutorial Template to runtime / staging rooms once each. */
function ensureTutorialRoomLayout(roomId: string): void {
  const id = normalizeRoomId(roomId);
  if (!isTutorialRuntimeRoomId(id) && !isTutorialStagingRoomId(id)) return;
  if (tutorialLayoutSeeded.has(id)) return;
  tutorialLayoutSeeded.add(id);
  const shell = applyDefaultTutorialTemplateToRuntimeShell();
  registerPlaySpaceRoomRuntime(id, {
    bounds: shell.bounds,
    backgroundHueDeg: shell.backgroundHueDeg,
    backgroundNeutral: shell.backgroundNeutral,
    joinSpawn: shell.joinSpawn,
  });
  // Keep persisted live/staging edits across process restart. Only seed when empty.
  const hasGeometry =
    (roomPlaced.get(id)?.size ?? 0) > 0 ||
    (roomExtraFloor.get(id)?.size ?? 0) > 0 ||
    (roomBaseFloorColors.get(id)?.size ?? 0) > 0;
  if (hasGeometry) return;
  applyBuildShell(shell, {
    clearGeometry: () => {
      roomPlaced.delete(id);
      roomBaseFloorColors.delete(id);
      roomExtraFloor.delete(id);
      roomBaseFloorRemoved.delete(id);
      clearRoomAttentionMarkersGlobal(id);
      clearRoomNoWalkFloorGlobal(id);
    },
    setObstacle: (tile, props) => {
      placedMap(id).set(tile, { ...props, locked: false });
    },
    setExtraFloor: (x, z, colorRgb) => {
      extraFloorMap(id).set(tileKey(x, z), colorRgb);
    },
    setBaseFloorColor: (x, z, colorRgb) => {
      baseFloorColorMap(id).set(tileKey(x, z), colorRgb);
    },
    addRemovedBaseFloor: (key) => {
      baseFloorRemovedEnsure(id).add(key);
    },
    setAttentionMarkers: (markers) => {
      replaceRoomAttentionMarkers(id, markers);
    },
    setNoWalkFloor: (keys) => {
      replaceRoomNoWalkFloor(id, keys);
    },
  });
}

/** Push full Tutorial Room geometry to everyone currently in the room. */
function broadcastTutorialRoomLayout(roomId: string): void {
  const id = normalizeRoomId(roomId);
  broadcast(id, {
    type: "obstacles",
    roomId: id,
    tiles: obstaclesToList(id),
  });
  broadcast(id, {
    type: "extraFloor",
    roomId: id,
    tiles: extraFloorToList(id),
  });
  broadcastAttentionMarkers(id);
  broadcast(id, {
    type: "noWalkFloorDelta",
    roomId: id,
    add: listRoomNoWalkFloorKeys(id),
    remove: [],
  });
  const baseColors = baseFloorColorToList(id);
  if (baseColors.length > 0) {
    broadcast(id, {
      type: "baseFloorColorDelta",
      roomId: id,
      add: baseColors,
      remove: [],
    });
  }
}

export function refreshTutorialRuntimeLayoutFromTemplate(): void {
  tutorialLayoutSeeded.delete(TUTORIAL_ROOM_ID);
  clearPlaySpaceRoomRuntime(TUTORIAL_ROOM_ID);
  roomPlaced.delete(TUTORIAL_ROOM_ID);
  roomBaseFloorColors.delete(TUTORIAL_ROOM_ID);
  roomExtraFloor.delete(TUTORIAL_ROOM_ID);
  roomBaseFloorRemoved.delete(TUTORIAL_ROOM_ID);
  clearRoomAttentionMarkersGlobal(TUTORIAL_ROOM_ID);
  clearRoomNoWalkFloorGlobal(TUTORIAL_ROOM_ID);
  ensureTutorialRoomLayout(TUTORIAL_ROOM_ID);
  scheduleRoomSave(TUTORIAL_ROOM_ID, "tutorialTemplate");
  broadcastTutorialRoomLayout(TUTORIAL_ROOM_ID);
}

function broadcastAttentionMarkers(roomId: string): void {
  const id = normalizeRoomId(roomId);
  broadcast(id, {
    type: "attentionMarkers",
    roomId: id,
    attentionMarkers: listRoomAttentionMarkers(id),
  });
}

/** Per-viewer Sale Display wire (admins see unbound; players do not). */
function broadcastSaleDisplays(roomId: string): void {
  const id = normalizeRoomId(roomId);
  const room = roomOf(id);
  roomRecorder.message(id, { type: "saleDisplays", roomId: id, saleDisplays: listSaleDisplaysWire(id, { isAdmin: false }) } satisfies OutMsg);
  for (const [, c] of room) {
    if (c.ws.readyState !== 1) continue;
    wsSafeSend(c.ws, {
      type: "saleDisplays",
      roomId: id,
      saleDisplays: listSaleDisplaysWire(id, { isAdmin: isAdmin(c.address) }),
    } satisfies OutMsg);
  }
}

/** Build Shell snapshot for admin Tutorial Template authoring (staging room only). */
export function extractBuildShellForTutorialTemplate(
  roomIdRaw: string
): BuildShell | null {
  const roomId = normalizeRoomId(roomIdRaw);
  if (!isTutorialStagingRoomId(roomId)) return null;
  ensureTutorialRoomLayout(roomId);
  const layout = getRoomLayoutSnapshot(roomId);
  if (!layout || layout.spatial) return null;
  const snap = { ...layout, obstacles: withPrivateTargets(roomId, layout.obstacles, () => true) };
  const custom = getPlaySpaceRoomRuntime(roomId)?.joinSpawn ?? null;
  const joinSpawn = custom ?? {
    x: Math.floor((snap.roomBounds.minX + snap.roomBounds.maxX) / 2),
    z: Math.floor((snap.roomBounds.minZ + snap.roomBounds.maxZ) / 2),
  };
  return buildShellFromLayoutSnapshot(snap, joinSpawn, { keepSpecials: true });
}

/** Build Shell snapshot for admin Play Space Template authoring. */
export function extractBuildShellForPlaySpaceTemplate(
  roomIdRaw: string
): BuildShell | null {
  const roomId = normalizeRoomId(roomIdRaw);
  if (isInviteLobbyRoomId(roomId) || worldcupIsMatchPitch(roomId)) return null;
  const snap = getRoomLayoutSnapshot(roomId);
  if (!snap || snap.spatial) return null;
  const custom = getDynamicRoomJoinSpawn(roomId);
  const joinSpawn = custom ?? {
    x: Math.floor((snap.roomBounds.minX + snap.roomBounds.maxX) / 2),
    z: Math.floor((snap.roomBounds.minZ + snap.roomBounds.maxZ) / 2),
  };
  return buildShellFromLayoutSnapshot(snap, joinSpawn);
}

/**
 * Resolve a block at (x,z,y). Floor level (y=0) may be stored as legacy `tileKey(x,z)` or `blockKey(x,z,0)`.
 */
function getPlacedAtLevel(
  placed: ReadonlyMap<string, PlacedProps>,
  x: number,
  z: number,
  y: number
): { key: string; props: PlacedProps } | null {
  if (y === 0) {
    const k = getFloorLevelPlacedKey(placed, x, z);
    if (!k) return null;
    const props = placed.get(k);
    if (!props) return null;
    return { key: k, props };
  }
  const key = blockKey(x, z, y);
  const props = placed.get(key);
  if (!props) return null;
  return { key, props };
}

function isOccupiedAtLevel(
  placed: ReadonlyMap<string, PlacedProps>,
  x: number,
  z: number,
  y: number
): boolean {
  return getPlacedAtLevel(placed, x, z, y) !== null;
}

function getTopPlacedAtTile(
  placed: ReadonlyMap<string, PlacedProps>,
  x: number,
  z: number
): { y: number; key: string; props: PlacedProps } | null {
  const entries = stackEntriesAt(placed, x, z);
  if (!entries.length) return null;
  return entries[entries.length - 1]!;
}

function getFloorLevelPlacedAtTile(
  placed: ReadonlyMap<string, PlacedProps>,
  x: number,
  z: number
): PlacedProps | undefined {
  return placed.get(blockKey(x, z, 0)) ?? placed.get(tileKey(x, z));
}

/** Actual `roomPlaced` map key for floor-level block (stacking uses `blockKey(x,z,0)`; legacy uses `tileKey(x,z)`). */
function getFloorLevelPlacedKey(
  placed: ReadonlyMap<string, PlacedProps>,
  x: number,
  z: number
): string | undefined {
  const bk = blockKey(x, z, 0);
  if (placed.has(bk)) return bk;
  const tk = tileKey(x, z);
  if (placed.has(tk)) return tk;
  return undefined;
}

function nextOpenStackLevel(
  placed: ReadonlyMap<string, PlacedProps>,
  x: number,
  z: number
): number | null {
  const at0 = getPlacedAtLevel(placed, x, z, 0);
  if (at0?.props.saleDisplayId || at0?.props.die) return null;
  const used = new Set(stackEntriesAt(placed, x, z).map((e) => e.y));
  for (let y = 0; y <= STACK_MAX_LEVEL; y++) {
    if (!used.has(y)) return y;
  }
  return null;
}

interface BlockClaimSession {
  address: string;
  roomId: string;
  tileX: number;
  tileZ: number;
  /** Stack level in `blockKey(x,z,y)` (0..2), not world Y. */
  tileY: number;
  startedAt: number;
  completeBy: number;
  /** Required contiguous adjacent time before `completeBlockClaim` succeeds. */
  holdMsRequired: number;
  accumAdjacentMs: number;
  /** Last wall-clock sample for contiguous adjacent-time accumulation (0 = none). */
  lastSampleAt: number;
  /** Client path that started the claim (`direct_adjacent_click`, etc.). */
  claimIntent?: string;
}

/** Pixel room: last painter wallet per floor tile key (`x,z`). */
const pixelTilePainters = new Map<string, Map<string, string>>();

function pixelTilePainterMap(roomId: string): Map<string, string> {
  const id = normalizeRoomId(roomId);
  let map = pixelTilePainters.get(id);
  if (!map) {
    map = new Map();
    pixelTilePainters.set(id, map);
  }
  return map;
}

function otherPresentWalletsInRoom(
  room: Map<string, ClientConn>,
  excludeAddress: string
): Set<string> {
  return otherPresentWalletsFromOccupants(room.values(), excludeAddress);
}

function tickBillboardAudienceDwell(
  roomId: string,
  room: Map<string, ClientConn>,
  deltaMs: number
): void {
  if (deltaMs <= 0) return;
  if (countRealPlayersInRoom(roomId) < 2) return;
  const billboards = getBillboardsForRoom(roomId).filter(isManagedCampaignBillboard);
  if (billboards.length === 0) return;
  for (const c of room.values()) {
    if (c.streamObserver) continue;
    const stand = snapToTile(c.player.x, c.player.z);
    let nearLive = false;
    for (const bb of billboards) {
      if (
        isWithinBillboardProximity(
          stand.x,
          stand.z,
          footprintTileCoords(bb)
        )
      ) {
        nearLive = true;
        break;
      }
    }
    if (!nearLive) continue;
    queueBillboardDwellMs(
      c.address,
      deltaMs,
      achievementUnlockHandlerForAddress(c.address)
    );
  }
}

const blockClaimSessions = new Map<string, BlockClaimSession>();
const blockClaimReservation = new Map<
  string,
  { claimId: string; address: string; until: number }
>();
const spentBlockClaimIds = new Map<string, number>();

function blockClaimResKey(roomId: string, tx: number, tz: number, ty: number): string {
  return `${roomId}|${blockKey(tx, tz, ty)}`;
}

function newBlockClaimId(): string {
  return randomBytes(21).toString("base64url");
}

function trimSpentBlockClaimIds(now: number): void {
  const maxAge = 86400_000;
  for (const [id, t] of spentBlockClaimIds) {
    if (now - t > maxAge) spentBlockClaimIds.delete(id);
  }
  while (spentBlockClaimIds.size > 8000) {
    const first = spentBlockClaimIds.keys().next().value;
    if (first === undefined) break;
    spentBlockClaimIds.delete(first);
  }
}

function clearConnPendingBlockClaim(
  roomId: string,
  address: string,
  claimId: string
): void {
  const room = rooms.get(roomId);
  const c = room?.get(address);
  if (c?.pendingBlockClaimId === claimId) {
    c.pendingBlockClaimId = null;
  }
}

function releaseBlockClaimSession(claimId: string): void {
  const s = blockClaimSessions.get(claimId);
  if (!s) return;
  blockClaimSessions.delete(claimId);
  const rk = blockClaimResKey(s.roomId, s.tileX, s.tileZ, s.tileY);
  const r = blockClaimReservation.get(rk);
  if (r?.claimId === claimId) {
    blockClaimReservation.delete(rk);
  }
  clearConnPendingBlockClaim(s.roomId, s.address, claimId);
}

function noteSpentBlockClaimId(claimId: string, now: number): void {
  spentBlockClaimIds.set(claimId, now);
  trimSpentBlockClaimIds(now);
}

/** Drop spent tutorial faucet claim ids so Reset tutorial can remine with payout. */
export function clearSpentTutorialMineClaimsForWallet(wallet: string): void {
  const key = String(wallet ?? "")
    .replace(/\s+/g, "")
    .trim()
    .toUpperCase();
  if (!key) return;
  const prefix = `tutorial-mine-${key}`;
  for (const id of [...spentBlockClaimIds.keys()]) {
    if (id === prefix || id.startsWith(`${prefix}-`)) {
      spentBlockClaimIds.delete(id);
    }
  }
}

function randomClaimRewardLuna(): bigint {
  const luna = randomInt(CLAIM_REWARD_MIN_LUNA, CLAIM_REWARD_MAX_LUNA + 1);
  return BigInt(luna);
}

const DEFAULT_CLAIM_COOLDOWN_MS = 60_000;

function claimableCooldownMs(props: PlacedProps): number {
  const c = props.cooldownMs;
  return typeof c === "number" && c > 0 ? c : DEFAULT_CLAIM_COOLDOWN_MS;
}

/**
 * Re-enable claimable blocks after cooldown using persisted timestamps (in-memory
 * `setTimeout` is lost on restart; stale tile keys after moves also break timers).
 */
function tickClaimableBlockReactivations(now: number): void {
  for (const [roomId, placed] of roomPlaced) {
    let changed = false;
    for (const tileKeyStr of timedBlockKeys(placed)) {
      const props = placed.get(tileKeyStr);
      if (!props?.claimable || props.active !== false) continue;
      let due: number;
      if (
        typeof props.claimReactivateAtMs === "number" &&
        Number.isFinite(props.claimReactivateAtMs)
      ) {
        due = props.claimReactivateAtMs;
      } else if (
        typeof props.lastClaimedAt === "number" &&
        Number.isFinite(props.lastClaimedAt)
      ) {
        due = props.lastClaimedAt + claimableCooldownMs(props);
      } else {
        continue;
      }
      if (now < due) continue;
      changed = true;
      const { claimReactivateAtMs: _due, ...rest } = props;
      placed.set(tileKeyStr, { ...rest, active: true });
      const tile = obstacleTileFromPlaced(roomId, tileKeyStr);
      if (tile) {
        broadcast(roomId, {
          type: "obstaclesDelta",
          roomId,
          add: [tile],
          remove: [],
        });
      }
    }
    if (changed) scheduleRoomSave(roomId, "reactivation");
  }
}

/** Change a placed block, unless it was removed or replaced since `from` was read. */
function updatePlacedProps(
  roomId: string,
  key: string,
  from: PlacedProps,
  changes: Partial<PlacedProps>
): void {
  const placed = roomPlaced.get(roomId);
  if (placed?.get(key) === from) placed.set(key, { ...from, ...changes });
}

function finalizeClaimableBlockReward(
  roomId: string,
  tileKeyStr: string,
  props: PlacedProps,
  address: string,
  now: number,
  sessionId: string,
  claimId: string
): {
  rewardLuna: bigint;
  allowanceBound: boolean;
  remainingAfterLuna: bigint | null;
  ceilingLuna: bigint | null;
} {
  const proposedLuna = randomClaimRewardLuna();
  const cooldown = claimableCooldownMs(props);
  updatePlacedProps(roomId, tileKeyStr, props, {
    active: false,
    lastClaimedAt: now,
    claimReactivateAtMs: now + cooldown,
    claimedBy: address,
  });
  const tile = obstacleTileFromPlaced(roomId, tileKeyStr);
  if (tile) {
    broadcast(roomId, {
      type: "obstaclesDelta",
      roomId,
      add: [tile],
      remove: [],
    });
  }
  const parts = tileKeyStr.split(",").map(Number);
  const tx = parts[0]!;
  const tz = parts[1]!;
  const ty =
    parts.length >= 3 && Number.isFinite(parts[2])
      ? Math.max(0, Math.min(STACK_MAX_LEVEL, Math.floor(parts[2]!)))
      : 0;
  const points = totalPointsForWallet(address);
  const peekBefore = peekDailyEarnRemaining({
    wallet: address,
    achievementPoints: points,
    nowMs: now,
  });
  const earn = enqueueGameplayPayIntent(
    {
      claimId,
      recipientAddress: address,
      amountLuna: proposedLuna,
      roomId,
      tileKey: tileKeyStr,
    },
    points,
    now
  );
  logGameplayEvent(sessionId, address, roomId, "claim_block", {
    x: tx,
    z: tz,
    y: ty,
    claimId,
    amountLuna: earn.payLuna.toString(),
    proposedAmountLuna: proposedLuna.toString(),
    allowanceBound: earn.allowanceBound,
    // Only when it is not the usual minute: replay shows the block Spent for this long.
    ...(cooldown !== DEFAULT_CLAIM_COOLDOWN_MS ? { cooldownMs: cooldown } : {}),
  });
  return {
    rewardLuna: earn.payLuna,
    allowanceBound: earn.allowanceBound,
    remainingAfterLuna: earn.remainingAfterLuna,
    ceilingLuna: peekBefore.ceilingLuna,
  };
}

/** goldRoom: pay for a block of the gold room. Asks again after the balance check, as others mine meanwhile. */
async function completeGoldClaim(
  ws: WebSocket,
  conn: ClientConn,
  roomId: string,
  claimId: string,
  tileKeyStr: string,
  s: BlockClaimSession
): Promise<void> {
  const { address } = conn;
  const ip = conn.clientIp ?? null;
  const at = { x: s.tileX, z: s.tileZ };
  const refuse = (reason: string): void => {
    releaseBlockClaimSession(claimId);
    wsSafeSend(ws, { type: "blockClaimResult", ok: false, reason, ...at } satisfies OutMsg);
  };
  const ask = (): { payLuna: bigint; test: boolean } | string => {
    const c = goldRooms?.claim(normalizeRoomId(roomId), tileKeyStr, address, ip);
    return !c?.gold ? "This block is no longer available." : "no" in c ? c.no : c;
  };
  const first = ask();
  if (typeof first === "string") return refuse(first);
  if (!first.test) {
    let funded = false;
    if (isPayoutSenderConfigured()) {
      try {
        const peek = NIM_CLAIM_BALANCE_PEEK_MAX_MS > 0 ? peekPayoutBalanceCacheLuna() : null;
        funded = (peek ? peek.luna : await getPayoutWalletBalanceLuna()) >= first.payLuna;
      } catch (err) {
        console.error("[gold-room] Failed to check payout wallet balance:", err);
      }
    }
    if (!funded) return refuse("The gold can't be paid out right now. Try again in a moment.");
  }
  if (spentBlockClaimIds.has(claimId)) return;
  const now = ask();
  if (typeof now === "string") return refuse(now);
  noteSpentBlockClaimId(claimId, Date.now());
  releaseBlockClaimSession(claimId);
  goldRooms!.take(tileKeyStr, address, ip);
  if (!now.test) enqueuePayIntent({ claimId, recipientAddress: address, amountLuna: now.payLuna, roomId, tileKey: tileKeyStr });
  logGameplayEvent(conn.sessionId, address, roomId, "claim_block", {
    ...at,
    y: s.tileY,
    claimId,
    amountLuna: now.test ? "0" : now.payLuna.toString(),
    goldRoom: true,
  });
  wsSafeSend(ws, {
    type: "blockClaimResult",
    ok: true,
    ...at,
    y: s.tileY,
    amountNim: (Number(now.payLuna) / 100_000).toFixed(4),
  } satisfies OutMsg);
  if (!conn.adminInvisible) {
    broadcast(roomId, { type: "mineBurst", ...at, y: s.tileY, minerAddress: address }, address);
  }
  recordBlockMined(address, achievementUnlockHandler(ws));
}

/** Likes that were shown since the server started: taking one back and giving it again is no news. */
const likesShown = new Set<string>();

/** Everybody in the room sees a like arrive, in the middle of those who are there. */
function showRoomLike(roomId: string, liker: string): void {
  const key = `${roomId}|${liker}`;
  const here = [...(rooms.get(roomId)?.values() ?? [])].filter((c) => !c.streamObserver && !c.adminInvisible);
  if (likesShown.has(key) || !here.length) return;
  likesShown.add(key);
  const middle = (axis: "x" | "z"): number =>
    Math.round(here.reduce((sum, c) => sum + c.player[axis], 0) / here.length);
  const [mx, mz] = [middle("x"), middle("z")];
  // The nearest floor, and not on anybody's head.
  for (let far = 0; far <= 4; far++) {
    for (let x = mx - far; x <= mx + far; x++) {
      for (let z = mz - far; z <= mz + far; z++) {
        if (Math.max(Math.abs(x - mx), Math.abs(z - mz)) !== far || !tileHasFloorMesh(roomId, x, z)) continue;
        if (here.some((c) => Math.abs(c.player.x - x) < 0.75 && Math.abs(c.player.z - z) < 0.75)) continue;
        broadcast(roomId, { type: "roomLiked", x, z });
        return;
      }
    }
  }
}

function formatDailyEarnNimLabel(luna: bigint): string {
  const nim = Number(luna) / Number(LUNA_PER_NIM);
  return nim.toFixed(2).replace(/\.?0+$/, "") || "0";
}

/** True when this room's claimable mines are gated by Daily Earn Allowance. */
function isDailyEarnGatedBlockClaimRoom(roomId: string): boolean {
  return !(
    isTutorialRuntimeRoomId(roomId) || isTutorialStagingRoomId(roomId)
  );
}

function miningClaimWelcomeExtras(address: string): {
  blockClaimDeniedReason?: string;
  turnstileSiteKey?: string;
} {
  const denied = blockClaimAccessDeniedReason(address);
  const siteKey = turnstileSiteKeyForClient();
  return {
    ...(denied ? { blockClaimDeniedReason: denied } : {}),
    ...(siteKey ? { turnstileSiteKey: siteKey } : {}),
  };
}

function sendDailyEarnAllowanceExhausted(
  ws: WebSocket,
  coords?: { x: number; z: number }
): void {
  wsSafeSend(ws, {
    type: "blockClaimResult",
    ok: false,
    recoverable: false,
    reason: "Daily NIM limit reached",
    dailyEarnAllowanceExhausted: true,
    ...(coords ? { x: coords.x, z: coords.z } : {}),
  } satisfies OutMsg);
}

/** Tile keys that block floor movement (solid blocks; ramps are walkable). */
function blockingKeys(roomId: string): Set<string> {
  const m = roomPlaced.get(roomId);
  const s = new Set<string>();
  if (!m) return s;
  for (const [k, v] of m) {
    const parts = k.split(",").map(Number);
    const y = Number.isFinite(parts[2]) ? Math.floor(parts[2]!) : 0;
    if (y === 0 && !v.passable && !v.ramp) s.add(tileKey(parts[0]!, parts[1]!));
  }
  return s;
}

function inferStartLayer(
  p: PlayerState,
  placed: ReadonlyMap<string, PlacedProps>,
  moverCtx: PathfindMoverContext | null | undefined,
  roomId: string
): 0 | 1 {
  return inferTerrainStartLayer(
    p.x,
    p.z,
    p.y,
    placed,
    moverCtx ?? undefined,
    roomId
  );
}

function waypointY(
  layer: 0 | 1,
  gx: number,
  gz: number,
  placed: ReadonlyMap<string, PlacedProps>
): number {
  if (layer === 0) return 0;
  const p = getFloorLevelPlacedAtTile(placed, gx, gz);
  if (!p || p.passable || p.ramp) return 0;
  return terrainObstacleHeight(p);
}

/**
 * Nearest legal floor or block-top stance in a 3×3 around `snapToTile(px,pz)` (for rounding
 * off ramp/solid edges and post-cancel snaps).
 */
function resolveNearestTerrainNode(
  roomId: string,
  px: number,
  py: number,
  pz: number,
  placed: ReadonlyMap<string, PlacedProps>,
  moverCtx?: PathfindMoverContext | null
): { x: number; z: number; layer: 0 | 1 } | null {
  const extra = extraFloorMap(roomId);
  const br = baseRemovedReadonly(roomId);
  const nw = noWalkReadonly(roomId);
  const center = snapToTile(px, pz);
  let bestD = Number.POSITIVE_INFINITY;
  let best: { x: number; z: number; layer: 0 | 1 } | null = null;
  const floorOk = (x: number, z: number): boolean =>
    moverCtx
      ? floorWalkableTerrainForMover(
          x,
          z,
          placed,
          extra,
          roomId,
          br,
          moverCtx.address,
          moverCtx.nowMs,
          nw
        )
      : floorWalkableTerrain(x, z, placed, extra, roomId, br, nw);
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const x = center.x + dx;
      const z = center.z + dz;
      if (!inTileBounds(x, z)) continue;
      if (floorOk(x, z)) {
        const wy = waypointY(0, x, z, placed);
        const d =
          (px - x) ** 2 + (pz - z) ** 2 + (py - wy) ** 2;
        if (d < bestD) {
          bestD = d;
          best = { x, z, layer: 0 };
        }
      }
      if (level1SurfaceOpen(placed, x, z)) {
        const wy = waypointY(1, x, z, placed);
        const d =
          (px - x) ** 2 + (pz - z) ** 2 + (py - wy) ** 2;
        if (d < bestD) {
          bestD = d;
          best = { x, z, layer: 1 };
        }
      }
    }
  }
  return best;
}

/** Pathfind / moveTo start tile: snapped stance if valid, else nearest legal node (never a solid floor cell). */
function resolvePathfindStartNode(
  roomId: string,
  p: PlayerState,
  placed: ReadonlyMap<string, PlacedProps>,
  moverCtx?: PathfindMoverContext | null
): { x: number; z: number; layer: 0 | 1 } | null {
  const extra = extraFloorMap(roomId);
  const br = baseRemovedReadonly(roomId);
  const nw = noWalkReadonly(roomId);
  const t = snapToTile(p.x, p.z);
  const layer = inferStartLayer(p, placed, moverCtx, roomId);
  const floorOk =
    layer === 0 &&
    (moverCtx
      ? floorWalkableTerrainForMover(
          t.x,
          t.z,
          placed,
          extra,
          roomId,
          br,
          moverCtx.address,
          moverCtx.nowMs,
          nw
        )
      : floorWalkableTerrain(t.x, t.z, placed, extra, roomId, br, nw));
  const ok =
    floorOk || (layer === 1 && level1SurfaceOpen(placed, t.x, t.z));
  if (ok) return { x: t.x, z: t.z, layer };
  return resolveNearestTerrainNode(roomId, p.x, p.y, p.z, placed, moverCtx);
}

/** When a path is cleared mid-walk, snap to the nearest legal terrain stance (never into a solid from bad rounding). */
function snapPlayerToTerrainGrid(
  p: PlayerState,
  placed: ReadonlyMap<string, PlacedProps>,
  roomId: string,
  moverCtx?: PathfindMoverContext | null
): void {
  const solved = resolveNearestTerrainNode(
    roomId,
    p.x,
    p.y,
    p.z,
    placed,
    moverCtx
  );
  if (solved) {
    p.x = solved.x;
    p.z = solved.z;
    p.y = waypointY(solved.layer, solved.x, solved.z, placed);
  } else {
    const t = snapToTile(p.x, p.z);
    p.x = t.x;
    p.z = t.z;
    const layer = inferStartLayer(p, placed, moverCtx, roomId);
    p.y = waypointY(layer, t.x, t.z, placed);
  }
  p.vx = 0;
  p.vz = 0;
}

function findRecoveryTerrainPath(
  roomId: string,
  player: PlayerState,
  dest: { x: number; z: number },
  goalLayer: 0 | 1,
  placed: ReadonlyMap<string, PlacedProps>,
  extra: ExtraWalkableRef,
  /** Layer already used in the failed primary `pathfindTerrain` from `snapToTile(player)`. */
  primaryStartLayer: 0 | 1,
  moverCtx?: PathfindMoverContext | null
):
  | {
      full: { x: number; z: number; layer: 0 | 1 }[];
      start: { x: number; z: number; layer: 0 | 1 };
    }
  | null {
  const center = snapToTile(player.x, player.z);
  if (!inTileBounds(center.x, center.z)) return null;

  const prop = placed.get(blockKey(center.x, center.z, 0));
  const alternateLayers: (0 | 1)[] = [];
  if (
    isWalkableForRoom(roomId, center.x, center.z) &&
    (!prop || prop.passable || prop.ramp)
  ) {
    alternateLayers.push(0);
  }
  if (
    prop &&
    !prop.passable &&
    !prop.ramp &&
    level1SurfaceOpen(placed, center.x, center.z) &&
    player.y >= terrainObstacleHeight(prop) - 0.2
  ) {
    alternateLayers.push(1);
  }
  const uniq: (0 | 1)[] = [];
  for (const L of alternateLayers) {
    if (!uniq.includes(L)) uniq.push(L);
  }
  for (const startLayer of uniq) {
    if (startLayer === primaryStartLayer) continue;
    const full = pathfindTerrain(
      center.x,
      center.z,
      startLayer,
      dest.x,
      dest.z,
      goalLayer,
      placed,
      extra,
      roomId,
      baseRemovedReadonly(roomId),
      moverCtx ?? undefined,
      noWalkReadonly(roomId)
    );
    if (full && full.length > 0) {
      return {
        full,
        start: { x: center.x, z: center.z, layer: startLayer },
      };
    }
  }
  return null;
}

function obstacleTileFromPlaced(roomId: string, tileKeyStr: string): ObstacleTile | null {
  const placed = roomPlaced.get(roomId);
  if (!placed) return null;
  const v = placed.get(tileKeyStr);
  if (!v) return null;
  const [x, z, yRaw] = tileKeyStr.split(",").map(Number);
  const y = Number.isFinite(yRaw) ? Math.max(0, Math.min(2, Math.floor(yRaw))) : 0;
  const signboard = getSignboardAt(roomId, x, z);
  const tile: ObstacleTile = {
    x: x!,
    z: z!,
    y,
    passable: v.passable,
    half: v.half ?? false,
    quarter: v.quarter ?? false,
    hex: v.hex ?? false,
    pyramid: v.pyramid ?? false,
    pyramidBaseScale: clampPyramidBaseScale(v.pyramidBaseScale ?? 1),
    hexRadiusScale: clampHexRadiusScale(
      v.hexRadiusScale ?? (v as { hexHeightScale?: number }).hexHeightScale ?? 1
    ),
    sphere: v.sphere ?? false,
    sphereRadiusScale: clampSphereRadiusScale(v.sphereRadiusScale ?? 1),
    ramp: v.ramp ?? false,
    rampDir: Math.max(0, Math.min(3, Math.floor(v.rampDir ?? 0))),
    ...cubeRotationForPlainCube(
      {
        hex: v.hex ?? false,
        pyramid: v.pyramid ?? false,
        sphere: v.sphere ?? false,
        ramp: v.ramp ?? false,
      },
      v
    ),
    colorRgb: resolveBlockColorRgb(v),
    signboardId: signboard?.id,
    locked: v.locked ?? false,
    // Experimental: claimable blocks
    claimable: v.claimable,
    tutorialMineSlot: v.tutorialMineSlot,
    active: v.active,
    cooldownMs: v.cooldownMs,
    lastClaimedAt: v.lastClaimedAt,
    claimReactivateAtMs: v.claimReactivateAtMs,
    claimedBy: v.claimedBy,
    teleporter: v.teleporter,
    gate: v.gate ? gateWirePayload(v.gate) : undefined,
    gateOpen: v.gateOpen,
    unlockPad: v.unlockPad
      ? {
          amountLuna: String(v.unlockPad.amountLuna),
          recipient: String(v.unlockPad.recipient),
          buttonLabel: String(v.unlockPad.buttonLabel ?? "Unlock"),
          proofMode:
            v.unlockPad.proofMode === "optimistic"
              ? "optimistic"
              : "payment_intent",
          instanceId: String(v.unlockPad.instanceId),
        }
      : undefined,
    saleDisplayId: v.saleDisplayId ? String(v.saleDisplayId) : undefined,
    die: v.die ? dieWire(v.die) : undefined,
  };
  return dressed(roomId, tileKeyStr, tile);
}

/** How a block looks to players right now. What is saved stays as the builder left it. */
function dressed(roomId: string, k: string, tile: ObstacleTile): ObstacleTile {
  const shown = leadsToPrivateRoom(roomId, tile.teleporter) ? { ...tile, teleporter: PRIVATE_TARGET } : tile;
  return goldRooms ? goldRooms.dress(roomId, k, shown) : shown;
}

/** What players get about a teleporter to a private room: it is there and `enterPortal` works. */
const PRIVATE_TARGET = { targetRoomId: "", targetX: 0, targetZ: 0 };

function leadsToPrivateRoom(roomId: string, tp: TerrainProps["teleporter"]): boolean {
  return Boolean(tp && "targetRoomId" in tp && tp.targetRoomId !== roomId && isPrivateDynamicRoom(tp.targetRoomId));
}

/** The private rooms that teleporters in this room lead to. */
function privateTargetsIn(roomId: string): string[] {
  const out: string[] = [];
  for (const { teleporter: tp } of roomPlaced.get(roomId)?.values() ?? []) {
    if (tp && "targetRoomId" in tp && leadsToPrivateRoom(roomId, tp)) out.push(tp.targetRoomId);
  }
  return out;
}

/** Those who can point a teleporter at a private room see which room it is. */
function knowsPrivateRoom(address: string): (targetRoomId: string) => boolean {
  return (id) => isAdmin(address) || runsDynamicRoom(id, address);
}

/** The same blocks, with the targets of teleporters to the private rooms that `knows` accepts. */
function withPrivateTargets(
  roomId: string,
  tiles: ObstacleTile[],
  knows: (targetRoomId: string) => boolean
): ObstacleTile[] {
  let out: ObstacleTile[] | null = null;
  for (const [i, tile] of tiles.entries()) {
    if (tile.teleporter !== PRIVATE_TARGET) continue;
    const saved = getPlacedAtLevel(placedMap(roomId), tile.x, tile.z, tile.y)?.props.teleporter;
    if (!saved || !("targetRoomId" in saved) || !knows(saved.targetRoomId)) continue;
    out ??= [...tiles];
    out[i] = { ...tile, teleporter: saved };
  }
  return out ?? tiles;
}

function withPrivateTargetsFor(conn: ClientConn, roomId: string, msg: OutMsg): OutMsg {
  if (msg.type === "obstaclesDelta") {
    const add = withPrivateTargets(roomId, msg.add, knowsPrivateRoom(conn.address));
    return add === msg.add ? msg : { ...msg, add };
  }
  if (msg.type === "obstacles") {
    const tiles = withPrivateTargets(roomId, msg.tiles, knowsPrivateRoom(conn.address));
    return tiles === msg.tiles ? msg : { ...msg, tiles };
  }
  return msg;
}

function signboardIdsByTile(roomId: string): Map<string, string> {
  return new Map(
    getSignboardsForRoom(roomId).map((s) => [tileKey(s.x, s.z), s.id])
  );
}

function obstaclesToList(roomId: string): ObstacleTile[] {
  const m = roomPlaced.get(roomId);
  if (!m) return [];
  const signboardMap = signboardIdsByTile(roomId);
  const out: ObstacleTile[] = [];
  for (const [k, v] of m) out.push(dressed(roomId, k, obstacleTileFromEntry(k, v, signboardMap)));
  return out;
}

function obstacleTileFromEntry(
  k: string,
  v: PlacedProps,
  signboardMap: ReadonlyMap<string, string>
): ObstacleTile {
    const [x, z, yRaw] = k.split(",").map(Number);
    const y = Number.isFinite(yRaw) ? Math.max(0, Math.min(2, Math.floor(yRaw))) : 0;
    return {
      x: x!,
      z: z!,
      y,
      passable: v.passable,
      half: v.half ?? false,
      quarter: v.quarter ?? false,
      hex: v.hex ?? false,
      pyramid: v.pyramid ?? false,
      pyramidBaseScale: clampPyramidBaseScale(v.pyramidBaseScale ?? 1),
      hexRadiusScale: clampHexRadiusScale(
      v.hexRadiusScale ?? (v as { hexHeightScale?: number }).hexHeightScale ?? 1
    ),
      sphere: v.sphere ?? false,
      sphereRadiusScale: clampSphereRadiusScale(v.sphereRadiusScale ?? 1),
      ramp: v.ramp ?? false,
      rampDir: Math.max(0, Math.min(3, Math.floor(v.rampDir ?? 0))),
      ...cubeRotationForPlainCube(
        {
          hex: v.hex ?? false,
          pyramid: v.pyramid ?? false,
          sphere: v.sphere ?? false,
          ramp: v.ramp ?? false,
        },
        v
      ),
      colorRgb: resolveBlockColorRgb(v),
      signboardId: signboardMap.get(tileKey(x!, z!)),
      locked: v.locked ?? false,
      // Experimental: claimable blocks
      claimable: v.claimable,
    tutorialMineSlot: v.tutorialMineSlot,
      active: v.active,
      cooldownMs: v.cooldownMs,
      lastClaimedAt: v.lastClaimedAt,
      claimReactivateAtMs: v.claimReactivateAtMs,
      claimedBy: v.claimedBy,
      teleporter: v.teleporter,
      gate: v.gate ? gateWirePayload(v.gate) : undefined,
      gateOpen: v.gateOpen,
      unlockPad: v.unlockPad
        ? {
            amountLuna: String(v.unlockPad.amountLuna),
            recipient: String(v.unlockPad.recipient),
            buttonLabel: String(v.unlockPad.buttonLabel ?? "Unlock"),
            proofMode:
              v.unlockPad.proofMode === "optimistic"
                ? "optimistic"
                : "payment_intent",
            instanceId: String(v.unlockPad.instanceId),
          }
        : undefined,
      saleDisplayId: v.saleDisplayId ? String(v.saleDisplayId) : undefined,
      die: v.die ? dieWire(v.die) : undefined,
    };
}

export { MIN_BUILDS_FOR_PUBLIC } from "./roomBuildScore.js";

function roomExemptFromPublicBuildGate(roomId: string): boolean {
  if (isBuiltinRoomId(roomId)) return true;
  const def = listRoomDefinitions().find(
    (d) => d.id === normalizeRoomId(roomId)
  );
  return def?.isOfficial === true;
}

export function getRoomBuildScore(roomIdRaw: string): number {
  const roomId = normalizeRoomId(roomIdRaw);
  let score = 0;
  const placed = roomPlaced.get(roomId);
  if (placed) score += placed.size;
  score += getSignboardsForRoom(roomId).length;
  score += getBillboardsForRoom(roomId).length;
  score += countVoxelTextsForRoom(roomId);
  const extra = roomExtraFloor.get(roomId);
  if (extra) score += extra.size;
  const baseColors = roomBaseFloorColors.get(roomId);
  if (baseColors) score += baseColors.size;
  return score;
}

export function canPreviewRoomLayout(
  roomIdRaw: string,
  viewerAddress: string
): boolean {
  const roomId = normalizeRoomId(roomIdRaw);
  if (isClosedRoom(roomId, viewerAddress)) return false;
  const def =
    listRoomDefinitions().find((d) => d.id === roomId) ??
    listDeletedRoomDefinitions().find((d) => d.id === roomId);
  if (!def) return false;
  if (def.isPublic) return true;
  if (isAdmin(viewerAddress)) return true;
  if (!def.ownerAddress) return false;
  return compactAddress(def.ownerAddress) === compactAddress(viewerAddress);
}

function rejectPublicVisibilityIfBelowGate(
  roomId: string,
  wantPublic: boolean
): { ok: true } | { ok: false; reason: string } {
  if (!wantPublic) return { ok: true };
  if (roomExemptFromPublicBuildGate(roomId)) return { ok: true };
  const score = getRoomBuildScore(roomId);
  if (canEnablePublicVisibility(score, false)) return { ok: true };
  return { ok: false, reason: publicBuildGateMessage(score) };
}

function roomCatalogSocialFields(
  roomId: string,
  viewerCompact: string,
  ownerAddress: string | null,
  isPublic: boolean
): {
  buildScore: number;
  thumbsUpCount: number;
  viewerThumbedUp: boolean;
  likesSeen?: { count: number; agoMs?: number };
} {
  const buildScore = getRoomBuildScore(roomId);
  const thumbsUpCount = isPublic ? getRoomThumbsUpCount(roomId) : 0;
  const ownerC = ownerAddress ? compactAddress(ownerAddress) : "";
  const viewerThumbedUp =
    isPublic &&
    ownerC !== viewerCompact &&
    viewerHasRoomThumbedUp(roomId, viewerCompact);
  const likesSeen =
    isPublic && ownerC !== "" && ownerC === viewerCompact ? likesSeenByOwner(roomId) : null;
  return { buildScore, thumbsUpCount, viewerThumbedUp, ...(likesSeen ? { likesSeen } : {}) };
}

function extraFloorMap(roomId: string): Map<string, number> {
  let s = roomExtraFloor.get(roomId);
  if (!s) {
    s = new ChunkIndexedMap();
    roomExtraFloor.set(roomId, s);
  }
  return s;
}

function extraFloorToList(roomId: string): ExtraFloorTile[] {
  const s = roomExtraFloor.get(roomId);
  if (!s) return [];
  const out: ExtraFloorTile[] = [];
  for (const [k, colorRgb] of s) {
    const [x, z] = k.split(",").map(Number);
    out.push({ x: x!, z: z!, colorRgb });
  }
  return out;
}

function baseFloorColorMap(roomId: string): Map<string, number> {
  let s = roomBaseFloorColors.get(roomId);
  if (!s) {
    s = new ChunkIndexedMap();
    roomBaseFloorColors.set(roomId, s);
  }
  return s;
}

function baseFloorColorToList(roomId: string): ExtraFloorTile[] {
  const s = roomBaseFloorColors.get(roomId);
  if (!s) return [];
  const out: ExtraFloorTile[] = [];
  for (const [k, colorRgb] of s) {
    const [x, z] = k.split(",").map(Number);
    out.push({ x: x!, z: z!, colorRgb });
  }
  return out;
}

function initPixelPaintLogAndBoardImage(): void {
  const id = normalizeRoomId(PIXEL_ROOM_ID);
  setPixelBoardColorSource(() => baseFloorColorMap(id));
  const tiles = baseFloorColorToList(id).flatMap((t) =>
    t.colorRgb === undefined ? [] : [{ x: t.x, z: t.z, colorRgb: t.colorRgb }]
  );
  ensurePixelPaintBaseline(tiles);
}
initPixelPaintLogAndBoardImage();

function otherPlayerOnTile(
  room: Map<string, ClientConn>,
  tile: { x: number; z: number },
  selfAddress: string
): boolean {
  for (const c of room.values()) {
    if (c.address === selfAddress) continue;
    const st = snapToTile(c.player.x, c.player.z);
    if (st.x === tile.x && st.z === tile.z) return true;
  }
  return false;
}

function anyPlayerOnTile(
  room: Map<string, ClientConn>,
  tile: { x: number; z: number }
): boolean {
  for (const c of room.values()) {
    const st = snapToTile(c.player.x, c.player.z);
    if (st.x === tile.x && st.z === tile.z) return true;
  }
  return false;
}

function baseFloorRemovedEnsure(roomId: string): Set<string> {
  let s = roomBaseFloorRemoved.get(roomId);
  if (!s) {
    s = new Set();
    roomBaseFloorRemoved.set(roomId, s);
  }
  return s;
}

function baseRemovedReadonly(
  roomId: string
): ReadonlySet<string> | undefined {
  if (!isPlayerCreatedRoom(roomId)) return undefined;
  const s = roomBaseFloorRemoved.get(roomId);
  if (!s || s.size === 0) return undefined;
  return s;
}

function noWalkReadonly(roomId: string): ReadonlySet<string> | null {
  return noWalkFloorReadonly(roomId);
}

function removedBaseFloorToList(roomId: string): ExtraFloorTile[] {
  const s = roomBaseFloorRemoved.get(roomId);
  if (!s) return [];
  const out: ExtraFloorTile[] = [];
  for (const k of s) {
    const [x, z] = k.split(",").map(Number);
    out.push({ x: x!, z: z! });
  }
  return out;
}

const ADJ_DIRS: readonly [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

function mulberry32(seed: number): () => number {
  return () => {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function isWalkableForRoom(roomId: string, x: number, z: number): boolean {
  return isWalkableTile(
    x,
    z,
    extraFloorMap(roomId),
    roomId,
    baseRemovedReadonly(roomId),
    noWalkReadonly(roomId)
  );
}

/** New extra tile must be outside the core grid and orthogonally adjacent to some walkable tile. */
function canPlaceExtraFloor(roomId: string, x: number, z: number): boolean {
  if (isPlayerCreatedRoom(roomId) && !playerRoomCanGrowTo(walkBounds(roomId), x, z)) {
    return false;
  }
  const ex = extraFloorMap(roomId);
  const br = baseRemovedReadonly(roomId);
  const nw = noWalkReadonly(roomId);
  if (ex.has(tileKey(x, z))) return false;
  if (isBaseTile(x, z, roomId)) return false;
  for (const [dx, dz] of ADJ_DIRS) {
    if (isWalkableTile(x + dx, z + dz, ex, roomId, br, nw)) return true;
  }
  return false;
}

type PlaceExtraFloorTileOutcome =
  | { kind: "none" }
  | { kind: "restore_base"; key: string; x: number; z: number }
  | { kind: "recolor_extra"; x: number; z: number; colorRgb: number }
  | { kind: "recolor_base"; x: number; z: number; colorRgb: number }
  | { kind: "place_extra"; x: number; z: number; colorRgb: number };

function applyPlaceExtraFloorAtTile(
  roomId: string,
  room: Map<string, ClientConn>,
  address: string,
  tile: { x: number; z: number },
  colorRgb: number
): PlaceExtraFloorTileOutcome {
  const k = tileKey(tile.x, tile.z);

  if (isPixelRoom(roomId)) {
    if (!isBaseTile(tile.x, tile.z, roomId)) return { kind: "none" };
    const br = baseRemovedReadonly(roomId);
    if (br?.has(k)) return { kind: "none" };
    if (otherPlayerOnTile(room, tile, address)) return { kind: "none" };
    const baseColors = baseFloorColorMap(roomId);
    if (baseColors.get(k) === colorRgb) return { kind: "none" };
    baseColors.set(k, colorRgb);
    return { kind: "recolor_base", x: tile.x, z: tile.z, colorRgb };
  }

  if (
    isPlayerCreatedRoom(roomId) &&
    baseFloorRemovedEnsure(roomId).has(k)
  ) {
    const placedRm = placedMap(roomId);
    if (tileHasPlacedBlocks(placedRm, tile.x, tile.z)) return { kind: "none" };
    if (anyPlayerOnTile(room, tile)) return { kind: "none" };
    const rm = baseFloorRemovedEnsure(roomId);
    rm.delete(k);
    if (rm.size === 0) {
      roomBaseFloorRemoved.delete(roomId);
    }
    return { kind: "restore_base", key: k, x: tile.x, z: tile.z };
  }

  const ex = extraFloorMap(roomId);

  if (ex.has(k)) {
    if (otherPlayerOnTile(room, tile, address)) return { kind: "none" };
    if (ex.get(k) === colorRgb) return { kind: "none" };
    ex.set(k, colorRgb);
    return { kind: "recolor_extra", x: tile.x, z: tile.z, colorRgb };
  }

  if (isBaseTile(tile.x, tile.z, roomId)) {
    const br = baseRemovedReadonly(roomId);
    if (br?.has(k)) return { kind: "none" };
    if (otherPlayerOnTile(room, tile, address)) return { kind: "none" };
    const baseColors = baseFloorColorMap(roomId);
    if (baseColors.get(k) === colorRgb) return { kind: "none" };
    baseColors.set(k, colorRgb);
    return { kind: "recolor_base", x: tile.x, z: tile.z, colorRgb };
  }

  if (!canPlaceExtraFloor(roomId, tile.x, tile.z)) return { kind: "none" };
  if (anyPlayerOnTile(room, tile)) return { kind: "none" };
  ex.set(k, colorRgb);
  return { kind: "place_extra", x: tile.x, z: tile.z, colorRgb };
}

function parseFloorBrushSize(raw: unknown): FloorBrushSize {
  const n = Math.floor(Number(raw));
  if (n === 2) return 2;
  return 1;
}

function walkBounds(roomId: string): {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
} {
  const b = getRoomBaseBounds(roomId);
  let minX = b.minX;
  let maxX = b.maxX;
  let minZ = b.minZ;
  let maxZ = b.maxZ;
  const ex = roomExtraFloor.get(roomId);
  if (ex && ex.size > 0) {
    const e = extraFloorExtent(ex);
    minX = Math.min(minX, e.minX);
    maxX = Math.max(maxX, e.maxX);
    minZ = Math.min(minZ, e.minZ);
    maxZ = Math.max(maxZ, e.maxZ);
  }
  return { minX, maxX, minZ, maxZ };
}

type TileExtent = { minX: number; maxX: number; minZ: number; maxZ: number };

/**
 * Extent of a room's extra-floor tiles, cached per map until a tile is added or removed.
 * `walkBounds` runs for every player on every 50 ms tick (via `playerPoseNow`), so rescanning
 * the hub's ~44k extra-floor keys each call was most of the server's CPU and the source of
 * the 500 ms+ event-loop stalls on `/admin/system`.
 */
const extraFloorExtentCache = new WeakMap<
  Map<string, number>,
  { keyVersion: number; extent: TileExtent }
>();

function scanExtraFloorExtent(ex: Map<string, number>): TileExtent {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const k of ex.keys()) {
    const p = parseKeyXZ(k);
    if (!p) continue;
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }
  return { minX, maxX, minZ, maxZ };
}

function extraFloorExtent(ex: Map<string, number>): TileExtent {
  // Only ChunkIndexedMap tracks edits; any other Map is scanned every time (old behaviour).
  if (!(ex instanceof ChunkIndexedMap)) return scanExtraFloorExtent(ex);
  const hit = extraFloorExtentCache.get(ex);
  if (hit && hit.keyVersion === ex.keyVersion) return hit.extent;
  const extent = scanExtraFloorExtent(ex);
  extraFloorExtentCache.set(ex, { keyVersion: ex.keyVersion, extent });
  return extent;
}

/**
 * worldcup: player movement clamp for a room. Field-like rooms (the pitch / Match Pitches) widen
 * the base walk bounds by the outfield margin so a player can step just behind the ball; the
 * ball's own collision walls are unchanged. Non-field rooms use the plain walk bounds.
 */
function worldcupMoveClampBounds(roomId: string): {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
} {
  const wb = walkBounds(roomId);
  if (!worldcupIsFieldLikeRoom(roomId) || WORLDCUP_FIELD_OUTFIELD_MARGIN <= 0) {
    return wb;
  }
  const m = WORLDCUP_FIELD_OUTFIELD_MARGIN;
  return {
    minX: wb.minX - m,
    maxX: wb.maxX + m,
    minZ: wb.minZ - m,
    maxZ: wb.maxZ + m,
  };
}

const MOSQUITO_TAG_ACTIONS = new Set([
  "raise",
  "cancel",
  "join",
  "leave",
  "start",
]);

function mosquitoTagWalkableTiles(roomId: string, max = 220): Array<{ x: number; z: number }> {
  const wb = walkBounds(roomId);
  const occupied = mosquitoTagOccupiedTileKeys(placedMap(roomId).keys());
  const out: Array<{ x: number; z: number }> = [];
  for (let x = wb.minX; x <= wb.maxX; x++) {
    for (let z = wb.minZ; z <= wb.maxZ; z++) {
      if (!isWalkableForRoom(roomId, x, z)) continue;
      if (occupied.has(tileKey(x, z))) continue;
      out.push({ x, z });
      if (out.length >= max) return out;
    }
  }
  return out;
}

function mosquitoTagPoses(
  roomId: string,
  nowMs: number
): Record<string, { x: number; z: number }> {
  const placed = placedMap(roomId);
  const out: Record<string, { x: number; z: number }> = {};
  for (const c of roomOf(roomId).values()) {
    if (c.streamObserver) continue;
    const p = playerPoseNow(c, nowMs, roomId, placed);
    out[c.address] = { x: p.x, z: p.z };
  }
  return out;
}

function connPathSpeedForRoom(
  roomId: string,
  address: string,
  nowMs: number
): number {
  if (!MOSQUITO_TAG_ENABLED) return MOVE_SPEED;
  let mul = walkSpeedMul(getMosquitoTag(roomId), address, nowMs);
  const conn = rooms.get(normalizeRoomId(roomId))?.get(address);
  const stungUntil = conn?.mosquitoTagStungUntilMs ?? 0;
  if (stungUntil > nowMs && mul === 1) {
    mul = TAG_DEFAULTS.stungSlowMul;
  }
  return MOVE_SPEED * mul;
}

function mosquitoTagWelcomeExtras(
  roomId: string,
  viewer?: ClientConn
): { mosquitoTag?: MosquitoTagWire } {
  if (!MOSQUITO_TAG_ENABLED) return {};
  const s = getMosquitoTag(roomId);
  const now = Date.now();
  if (s.phase === "idle" && !(s.stungPlayerId && now < s.stungUntilMs)) {
    return {};
  }
  const wire = tagWireSnapshot(s, now);
  return { mosquitoTag: viewer ? tagWireFor(roomId, wire, viewer) : wire };
}

function broadcastMosquitoTag(roomId: string): void {
  const n = normalizeRoomId(roomId);
  const wire = tagWireSnapshot(getMosquitoTag(n), Date.now());
  broadcast(n, { type: "mosquitoTag", roomId: n, ...wire });
}

function restampConnWalkSpeed(
  roomId: string,
  conn: ClientConn,
  nowMs: number
): void {
  const placed = placedMap(roomId);
  copyAnalyticPoseOntoConn(conn, nowMs, roomId, placed);
  if (conn.pathMove) {
    const resolved = resolveConnPathMoveAt({
      state: conn.pathMove,
      nowMs,
      bounds: worldcupMoveClampBounds(roomId),
      waypointY: (layer, gx, gz) => waypointY(layer, gx, gz, placed),
    });
    conn.pathQueue = resolved.pathQueue;
  }
  if (conn.pathQueue.length === 0) {
    haltConnPath(conn, nowMs);
    return;
  }
  beginConnPathMove(conn, nowMs, connPathSpeedForRoom(roomId, conn.address, nowMs));
  logAutoWalk(roomId, conn);
  maybeBroadcastMoveOrder(roomId, conn.address, conn);
}

function applyMosquitoTagMovementEffects(
  roomId: string,
  prev: ReturnType<typeof getMosquitoTag>,
  next: ReturnType<typeof getMosquitoTag>,
  nowMs: number
): void {
  if (prev === next) return;
  const room = rooms.get(normalizeRoomId(roomId));
  if (!room) return;

  const ids = new Set([...prev.participantIds, ...next.participantIds]);
  if (prev.callerId) ids.add(prev.callerId);
  if (next.callerId) ids.add(next.callerId);
  if (prev.stungPlayerId) ids.add(prev.stungPlayerId);
  if (next.stungPlayerId) ids.add(next.stungPlayerId);
  if (
    next.stungPlayerId &&
    next.stungUntilMs > (prev.stungUntilMs ?? 0)
  ) {
    const stung =
      room.get(next.stungPlayerId) ?? findConnByWallet(next.stungPlayerId);
    if (stung) stung.mosquitoTagStungUntilMs = next.stungUntilMs;
  }
  if (prev.stungPlayerId && !next.stungPlayerId) {
    const stung = findConnByWallet(prev.stungPlayerId);
    if (stung) {
      stung.mosquitoTagStungUntilMs = 0;
      const rid = findPlayerRoom(stung.address);
      if (rid) restampConnWalkSpeed(rid, stung, nowMs);
    }
  }
  for (const id of ids) {
    const c = room.get(id);
    if (!c) continue;
    const was = walkSpeedMul(prev, id, nowMs);
    const nowMul = walkSpeedMul(next, id, nowMs);
    if (was !== nowMul) restampConnWalkSpeed(roomId, c, nowMs);
  }
}

function applyMosquitoTagProgress(
  prev: ReturnType<typeof getMosquitoTag>,
  next: ReturnType<typeof getMosquitoTag>,
  nowMs: number
): void {
  if (prev === next) return;
  for (const fire of evaluateMosquitoTagAchievementEvents(prev, next, nowMs)) {
    fireAchievementEvent(
      fire.playerId,
      fire.event,
      achievementUnlockHandlerForAddress(fire.playerId)
    );
  }
}

function commitMosquitoTag(
  roomId: string,
  event: TagEvent
): ReturnType<typeof applyMosquitoTagEvent> {
  const nowMs = Date.now();
  const result = applyMosquitoTagEvent(roomId, event);
  applyMosquitoTagMovementEffects(roomId, result.prev, result.next, nowMs);
  applyMosquitoTagProgress(result.prev, result.next, nowMs);
  if (result.prev !== result.next) {
    broadcastMosquitoTag(roomId);
    if ("playerId" in event) logDeed({ address: event.playerId, kind: `mosquito_tag_${event.type}`, payload: {} });
  }
  return result;
}

function mosquitoTagOnPlayerLeave(roomId: string, address: string): void {
  if (!MOSQUITO_TAG_ENABLED) return;
  const prev = getMosquitoTag(roomId);
  if (prev.phase === "idle") return;
  if (!isPlayerInTag(prev, address)) return;
  commitMosquitoTag(roomId, {
    type: "leave",
    playerId: address,
    nowMs: Date.now(),
    rng: Math.random,
  });
}

function mosquitoTagBlocksRoomChange(roomId: string, address: string): boolean {
  if (!MOSQUITO_TAG_ENABLED) return false;
  return participantRoomLocked(getMosquitoTag(roomId), address);
}

function sendTagRoomLockedNotice(ws: WebSocket): void {
  wsSafeSend(ws, {
    type: "chat",
    from: "System",
    fromAddress: "",
    text: "Stay in this room until Mosquito Tag ends.",
    at: Date.now(),
  } satisfies OutMsg);
}

function tickMosquitoTagRooms(nowMs: number): void {
  if (!MOSQUITO_TAG_ENABLED) return;
  for (const roomId of roomsWithMosquitoTag()) {
    const result = applyMosquitoTagEvent(roomId, {
      type: "tick",
      nowMs,
      poses: mosquitoTagPoses(roomId, nowMs),
      walkable: () => mosquitoTagWalkableTiles(roomId),
      rng: Math.random,
    });
    applyMosquitoTagMovementEffects(roomId, result.prev, result.next, nowMs);
    applyMosquitoTagProgress(result.prev, result.next, nowMs);
    if (result.prev !== result.next) broadcastMosquitoTag(roomId);
  }
}

/** Quick 1v1 games made by the community (`addons/`). Rules, seats and clocks: `communityGames/`. */
export const communityGames = createCommunityGames(
  {
    now: Date.now,
    random: Math.random,
    playerName: (roomId, address) => {
      const c = rooms.get(roomId)?.get(address);
      return c && !c.streamObserver && !c.adminInvisible ? c.player.displayName : null;
    },
    findPlayer: (roomId, named) => {
      const key = compactAddress(named);
      for (const address of rooms.get(roomId)?.keys() ?? []) if (compactAddress(address) === key) return address;
      return null;
    },
    busyElsewhere: (roomId, address) => {
      const c = rooms.get(roomId)?.get(address);
      return (
        Boolean(c?.matchId || c?.pendingMatchId || c?.challengeOpen) ||
        courses.isPlaying(address) ||
        hall.inRun(address) ||
        (MOSQUITO_TAG_ENABLED && isPlayerInTag(getMosquitoTag(roomId), address))
      );
    },
    send: (address, msg) => {
      const roomId = findPlayerRoom(address);
      const c = roomId && rooms.get(roomId)?.get(address);
      if (c) wsSafeSend(c.ws, msg);
    },
    broadcast: (roomId, msg) => broadcast(roomId, msg),
    blocked: hasBlocked,
    toWorld: bringToGameWorld,
    fromWorld: bringBackFromGameWorld,
    closeWorld: closeGameWorld,
    stood: (address) => {
      const at = gameWorldOrigins.get(address);
      return at ? { x: at.x, z: at.z, ...(at.y ? { y: at.y } : {}) } : null;
    },
    nameOf: getEffectivePlayerDisplayName,
    bannerGame: (roomId, address, banner) => {
      const b = getBillboardById(banner);
      const c = rooms.get(roomId)?.get(address);
      if (!c || b?.billboardKind !== "game" || normalizeRoomId(b.roomId) !== normalizeRoomId(roomId)) return null;
      const { x, z } = c.player;
      return footprintTileCoords(b).some((t) => Math.hypot(t.x - x, t.z - z) <= BANNER_REACH_TILES) ? (b.gameId ?? null) : null;
    },
    bannersIn: (roomId) => gameBannersIn(normalizeRoomId(roomId)).map((b) => b.gameId!),
    bannerRooms: (addonId) => [...rooms.keys()].filter((roomId) => hasPlayer(roomId) && gameBannersIn(normalizeRoomId(roomId)).some((b) => b.gameId === addonId)),
    liveRooms: () => [...rooms.keys()].filter((roomId) => hasPlayer(roomId) && !isGameWorldRoomId(roomId)),
    hall: {
      enter: (address, id, banner) => hall.enter(address, behindHallBanner(id)!, banner),
      board: (id) => {
        const { people, best } = hall.board(behindHallBanner(id)!);
        return { addonId: id, people: people.filter((p) => !findConnByWallet(p.address)?.adminInvisible), best: best ? [{ ...best, ever: true }] : [] };
      },
      // Guests of a Play Space see what everybody sees, and stay outside.
      open: (viewer, id) => hallGameOpen(behindHallBanner(id)!.id, viewer.startsWith("guest:") && !isArcadeGuest(viewer) ? "" : viewer),
    },
    record: (worldId, msg) => roomRecorder.message(worldId, msg),
    marked: (address, book, points) => {
      const what = placeEvents(book, points);
      if (what.length) achieved(address, what);
    },
    log: ({ address, roomId, event, ...rest }) => {
      const c = rooms.get(roomId)?.get(address);
      if (c) logGameplayEvent(c.sessionId, address, roomId, `community_game_${event}`, rest);
    },
  },
  // Not in the room of a run of the Experience Hall either, as `mosquitoTagAllowedInRoom` says.
  (roomId, hasWorld) => (isArcadeRoomId(roomId) ? hasWorld : mosquitoTagAllowedInRoom(roomId) && !isWildsRoomId(roomId) && !isOverspaceRoomId(roomId))
);

/** From so far away somebody can jump into a banner. A little more than the page allows: they may still be walking. */
const BANNER_REACH_TILES = 4;

/** By address: where each player in the world of a game came from, and comes back to. */
const gameWorldOrigins = new Map<string, { worldId: string; roomId: string; x: number; z: number; y?: number }>();
/** Whoever is just going from the world of a game into another room, and not back to where they came from. */
const goingElsewhere = new Set<string>();

function bringToGameWorld(worldId: string, from: string, address: string): void {
  const conn = rooms.get(from)?.get(address);
  if (!conn) return;
  const { x, z, y } = conn.player;
  gameWorldOrigins.set(address, { worldId, roomId: from, x, z, y });
  teleportPlayer(conn, worldId, 0, 0);
}

function bringBackFromGameWorld(worldId: string, from: string, address: string): void {
  const conn = rooms.get(worldId)?.get(address);
  if (!conn) return;
  const at = gameWorldOrigins.get(address);
  gameWorldOrigins.delete(address);
  if (goingElsewhere.has(address)) return;
  if (isEnterableRoom(from)) {
    const t = at && snapToTile(at.x, at.z);
    // Somebody may have built there in the meantime.
    if (t && isWalkableForRoom(from, t.x, t.z)) teleportPlayer(conn, from, t.x, t.z, at.y);
    else {
      const start = resolveStandardJoinSpawn(from);
      teleportPlayer(conn, from, start.x, start.z);
    }
  }
  // Their room is gone, or closed to them by now.
  if (rooms.get(worldId)?.has(address)) teleportPlayer(conn, CHAMBER_ROOM_ID, CHAMBER_DEFAULT_SPAWN.x, CHAMBER_DEFAULT_SPAWN.z);
}

function closeGameWorld(worldId: string): void {
  for (const [address, at] of gameWorldOrigins) {
    if (at.worldId !== worldId) continue;
    bringBackFromGameWorld(worldId, at.roomId, address);
    gameWorldOrigins.delete(address);
  }
  rooms.delete(worldId);
  chatBacklogByNormalizedRoom.delete(worldId);
}

/** Half the side of a photo, in tiles. */
const HOMES_PHOTO_REACH = 9;

function homesBroadcastBlocks(roomId: string, keys: readonly string[], remove: string[]): void {
  const add = keys.map((k) => obstacleTileFromPlaced(roomId, k)).filter((t): t is ObstacleTile => t !== null);
  broadcast(roomId, { type: "obstaclesDelta", roomId, add, remove });
  scheduleRoomSave(roomId, "design");
}

const homesHost: HomesHost = {
  now: Date.now,
  open: (address) => featureOpen("homes", address),
  friendsOpen: (address) => featureOpen("friends", address),
  isAdmin,
  isMuted: isChannelMuted,
  areFriends,
  blocked: hasBlockedEvenAway,
  name: getEffectivePlayerDisplayName,
  isOnline: (address) => {
    const c = playingConn(address);
    return c !== null && !c.adminInvisible;
  },
  takesVisitors: (address, visitor) =>
    homesHost.isOnline(address) && friends.visitProblem(address, visitor) === null,
  where: (address) => {
    const c = playingConn(address);
    const roomId = c && findPlayerRoom(c.address);
    return c && roomId ? { roomId: normalizeRoomId(roomId), ...snapToTile(c.player.x, c.player.z) } : null;
  },
  peopleIn: (roomId) =>
    [...(rooms.get(roomId)?.values() ?? [])]
      .filter((c) => !c.streamObserver && !c.adminInvisible)
      .map((c) => compactAddress(c.address)),
  ownRooms: (address) =>
    listRoomsOwnedBy(address).map(({ id, displayName, isPublic }) => ({ id, name: displayName, isPublic })),
  room: (roomId) => {
    const meta = getDynamicRoomListingMeta(roomId);
    if (!meta?.ownerAddress || meta.isOfficial) return null;
    const own = listRoomsOwnedBy(meta.ownerAddress).find((r) => r.id === normalizeRoomId(roomId));
    return own ? { owner: compactAddress(meta.ownerAddress), name: own.displayName, isPublic: own.isPublic } : null;
  },
  isBuilder: isDynamicRoomBuilder,
  roomLimit: (address) => roomLimitFor(address, MAX_OWNED_ROOMS_PER_PLAYER),
  createHome: (address, name, plan) => {
    const made = createRoomWithSize(plan.width, plan.depth, address, homesHost.roomLimit(address) + 1, name, false);
    if (!made.ok) return made.full ? "full" : null;
    const { id, bounds } = made;
    const toRoom = (x: number, z: number) => ({ x: x + bounds.minX, z: z + bounds.minZ });
    const placed = placedMap(id);
    const colors = baseFloorColorMap(id);
    for (const b of plan.blocks) placed.set(blockKey(b.x + bounds.minX, b.z + bounds.minZ, b.y), homeBlockProps(b));
    for (const f of plan.floor) colors.set(tileKey(f.x + bounds.minX, f.z + bounds.minZ), f.color);
    updateDynamicRoomMetadata(
      id,
      { joinSpawn: toRoom(plan.spawn.x, plan.spawn.z), backgroundHueDeg: plan.backgroundHue },
      address,
      false
    );
    scheduleRoomSave(id, "design");
    broadcastRoomCatalogToAll();
    const c = playingConn(address);
    if (c) {
      const onUnlock = achievementUnlockHandler(c.ws);
      fireAchievementEvent(c.address, "create_room", onUnlock);
      recordRoomCreatedForDeluxe(c.address, id, onUnlock);
      evaluateOwnedRoomStateAchievements(c.address, onUnlock);
    }
    return { roomId: id, toRoom };
  },
  canBuild: (address) => {
    const c = playingConn(address);
    const roomId = c && findPlayerRoom(c.address);
    return Boolean(c && roomId && !connBlocksWorldEdit(c) && canPlaceBlocksInRoom(roomId, c.address));
  },
  isFree: (roomId, x, z) => {
    const spawn = resolveStandardJoinSpawn(roomId);
    return (
      isWalkableForRoom(roomId, x, z) &&
      !(spawn.x === x && spawn.z === z) &&
      [0, 1, 2].every((y) => !isOccupiedAtLevel(placedMap(roomId), x, z, y)) &&
      ![...(rooms.get(roomId)?.values() ?? [])].some((c) => standsOrWalksTo(c, { x, z }))
    );
  },
  hasWall: (roomId, x, z) =>
    [0, 1].every((y) => {
      const p = getPlacedAtLevel(placedMap(roomId), x, z, y)?.props;
      return p !== undefined && !p.passable && !p.ramp && !p.half && !p.quarter;
    }),
  putBlocks: (_address, roomId, blocks) => {
    const placed = placedMap(roomId);
    const keys = blocks.map((b) => blockKey(b.x, b.z, b.y));
    blocks.forEach((b, i) => placed.set(keys[i]!, homeBlockProps(b)));
    homesBroadcastBlocks(roomId, keys, []);
  },
  takeBlocks: (_address, roomId, blocks) => {
    const placed = placedMap(roomId);
    const same = (b: HomeBlock): boolean => {
      const now = placed.get(blockKey(b.x, b.z, b.y));
      const put = homeBlockProps(b);
      return (
        now !== undefined &&
        (["colorRgb", "half", "quarter", "hex", "pyramid", "sphere", "ramp", "locked"] as const).every(
          (k) => Boolean(now[k]) === Boolean(put[k]) && (k !== "colorRgb" || now[k] === put[k])
        ) &&
        !now.teleporter && !now.gate && !now.unlockPad
      );
    };
    const ours = blocks.filter(same);
    const own = new Set(ours.map((b) => blockKey(b.x, b.z, b.y)));
    // Whatever was built on top since then keeps what is under it.
    const loose = ours.filter((b) =>
      [1, 2].every((y) => y <= b.y || !isOccupiedAtLevel(placed, b.x, b.z, y) || own.has(blockKey(b.x, b.z, y)))
    );
    const keys = loose.map((b) => blockKey(b.x, b.z, b.y));
    for (const k of keys) placed.delete(k);
    if (keys.length > 0) homesBroadcastBlocks(roomId, [], keys);
    return keys.length;
  },
  canPicture: (address, roomId) => onlineRoomAccess(roomId, address).roomName !== null,
  picture: (address, at) => {
    const place = onlineRoomAccess(at.roomId, address).roomName;
    const floor = place === null ? null : getRoomFloorColorMapForThumbnail(at.roomId);
    if (place === null || !floor) return null;
    const minX = Math.max(floor.bounds.minX, at.x - HOMES_PHOTO_REACH);
    const maxX = Math.min(floor.bounds.maxX, at.x + HOMES_PHOTO_REACH);
    const minZ = Math.max(floor.bounds.minZ, at.z - HOMES_PHOTO_REACH);
    const maxZ = Math.min(floor.bounds.maxZ, at.z + HOMES_PHOTO_REACH);
    const placed = placedMap(at.roomId);
    const scene = { w: maxX - minX + 1, d: maxZ - minZ + 1, floor: [] as number[], blocks: [] as number[][] };
    for (let z = minZ; z <= maxZ; z++) {
      for (let x = minX; x <= maxX; x++) {
        scene.floor.push(floor.colorAt(x, z) ?? -1);
        for (let y = 0; y <= STACK_MAX_LEVEL; y++) {
          const p = getPlacedAtLevel(placed, x, z, y)?.props;
          if (p && !p.saleDisplayId) scene.blocks.push(sceneBlock(x - minX, z - minZ, y, p, resolveBlockColorRgb(p)));
        }
      }
    }
    const y = Math.round((playingConn(address)?.player.y ?? 0) * 100) / 100;
    return { place, scene: { ...scene, me: [at.x - minX, at.z - minZ, y] } };
  },
  trophies: (address, limit) =>
    getPublicAchievementSummary(address, limit).recentHighlights.map((a) => ({
      id: a.achievementId,
      title: a.title,
      points: a.points,
    })),
  items: (address) =>
    listEntitlements(address).flatMap((e) => {
      const name = getCatalogEntry(e.cosmeticSku)?.displayName;
      return name ? [{ id: `item:${e.cosmeticSku}`, kind: "item" as const, name }] : [];
    }),
  bring: (address, roomId) => {
    const c = playingConn(address);
    const from = c && findPlayerRoom(c.address);
    if (!c || !from || movementBlockedByFreeze(Boolean(c.frozen))) return "busy";
    if (normalizeRoomId(from) === roomId) return null;
    if (isTutorialRuntimeRoomId(from) || isTutorialStagingRoomId(from)) return "busy";
    if (isWildsRoomId(from) && wildsEngineFor(from)?.inCombat(c.address)) return "busyFight";
    if (c.matchId || c.pendingMatchId) return "busyMatch";
    if (communityGames.isPlaying(c.address) || hall.isPlaying(c.address)) return "busy";
    if (mosquitoTagBlocksRoomChange(from, c.address)) return "busyTag";
    c.spectatingMatchId = null;
    c.lastTeleporterOrigin = undefined;
    const spawn = resolveStandardJoinSpawn(roomId);
    teleportPlayer(c, roomId, spawn.x, spawn.z);
    return null;
  },
  toHub: (address) => {
    const c = playingConn(address);
    if (!c) return;
    c.lastTeleporterOrigin = undefined;
    teleportPlayer(c, CHAMBER_ROOM_ID, CHAMBER_DEFAULT_SPAWN.x, CHAMBER_DEFAULT_SPAWN.z);
  },
  send: (address, msg) => {
    const c = playingConn(address);
    if (c) wsSafeSend(c.ws, msg);
  },
  log: (address, kind, payload) => {
    const c = playingConn(address);
    if (c) logGameplayEvent(c.sessionId, c.address, findPlayerRoom(c.address) ?? "", kind, payload);
  },
};

/** Personal homes: the front door, guestbook and displays (`connected/homes.ts`). */
const homes = new Homes(homesHost);

/** The membership overview and room creation must agree about the extra home slot. */
export function ownedRoomLimit(address: string): number {
  return homesHost.roomLimit(address) + homes.extraRooms(address);
}

/** Gates and things to pay for count as open: what would be in reach if they were not there. */
function withoutTolls(placed: ReadonlyMap<string, PlacedProps>): ReadonlyMap<string, PlacedProps> {
  return {
    has: (k: string) => placed.has(k),
    get: (k: string) => {
      const p = placed.get(k);
      return p && (p.gate || p.unlockPad) ? { ...p, passable: true, gate: undefined, unlockPad: undefined } : p;
    },
  } as unknown as ReadonlyMap<string, PlacedProps>;
}

/** Whether a player could walk to a floor tile from where they stand. */
function walkExists(
  roomId: string,
  address: string,
  to: { x: number; z: number },
  placed: ReadonlyMap<string, PlacedProps> = placedMap(roomId)
): boolean {
  const c = rooms.get(roomId)?.get(address);
  if (!c) return false;
  const mover: PathfindMoverContext = { address: compactAddress(address), nowMs: Date.now() };
  const from = resolvePathfindStartNode(roomId, c.player, placedMap(roomId), mover);
  return (
    from !== null &&
    pathfindTerrain(
      from.x, from.z, from.layer, to.x, to.z, 0, placed, extraFloorMap(roomId), roomId,
      baseRemovedReadonly(roomId), mover, noWalkReadonly(roomId)
    ) !== null
  );
}

/** Someone who can take part in what goes on in the room. */
function courseConn(roomId: string, address: string): ClientConn | null {
  const c = rooms.get(roomId)?.get(address);
  return c && !c.streamObserver && !c.adminInvisible ? c : null;
}

/** Dice do not count: they roll onto any free tile by themselves, and players walk through them. */
function nothingBuiltAt(roomId: string, x: number, z: number): boolean {
  const there = getPlacedAtLevel(placedMap(roomId), x, z, 0);
  return inTileBounds(x, z) && (!there || Boolean(there.props.die));
}

/** Put a player on another tile of their room at once. They stop walking. */
function putInRoom(roomId: string, address: string, x: number, z: number): void {
  const c = rooms.get(roomId)?.get(address);
  if (!c) return;
  const hadPathQueue = c.pathQueue.length > 0;
  const far = Math.abs(c.player.x - x) + Math.abs(c.player.z - z) > 3;
  c.player.x = x;
  c.player.z = z;
  c.player.y = waypointY(0, x, z, placedMap(roomId));
  haltConnPath(c);
  maybeBroadcastMoveAbort(roomId, address, c, { hadPathQueue, poseCorrection: true });
  if (hadPathQueue) emitMovementWatchClear(roomId, address);
  if (far) {
    logArrival(roomId, c, null);
    broadcastRoomStateFull(roomId);
  } else pendingTickStateBroadcast.add(roomId);
}

/** courses: experiences that owners build in their rooms (`connected/courses.ts`). */
const courses = new Courses({
  now: Date.now,
  open: (address) => featureOpen("courses", address),
  owner: (roomId) => (isPlayerCreatedRoom(roomId) && !isLandRoomId(roomId) ? getDynamicRoomOwnerAddress(roomId) : null),
  isAdmin,
  name: (address) => findConnByWallet(address)?.displayName || getEffectivePlayerDisplayName(compactAddress(address)),
  doorOnly: (roomId) => homes.doorOnly(roomId),
  publicRooms: () =>
    new Map(
      listRoomDefinitions()
        .filter((d) => d.isPublic && isPlayerCreatedRoom(d.id) && !isLandRoomId(d.id))
        .map((d) => [d.id, { name: d.displayName, people: countRealPlayersInRoom(d.id) }])
    ),
  people: (roomId) => [...(rooms.get(roomId)?.keys() ?? [])],
  send: (address, msg) => {
    const roomId = findPlayerRoom(address);
    const c = roomId && rooms.get(roomId)?.get(address);
    if (c) wsSafeSend(c.ws, msg);
  },
  tile: (roomId, address) => {
    const c = courseConn(roomId, address);
    return c && snapToTile(c.player.x, c.player.z);
  },
  usable: (roomId, x, z) => isWalkableForRoom(roomId, x, z) && nothingBuiltAt(roomId, x, z),
  clear: nothingBuiltAt,
  allowed: (roomId, address, x, z) =>
    walkExists(roomId, address, { x, z }) || !walkExists(roomId, address, { x, z }, withoutTolls(placedMap(roomId))),
  canWalk: (roomId, address, x, z) => walkExists(roomId, address, { x, z }),
  put: putInRoom,
  carry: (roomId, address, x, z, tilesPerSec) => {
    const c = rooms.get(roomId)?.get(address);
    if (!c || c.frozen) return;
    const now = Date.now();
    copyAnalyticPoseOntoConn(c, now, roomId, placedMap(roomId));
    c.pathQueue = [{ x, z, layer: 0 }];
    beginConnPathMove(c, now, tilesPerSec);
    logAutoWalk(roomId, c);
    maybeBroadcastMoveOrder(roomId, address, c);
  },
  busy: (roomId, address) => {
    const c = courseConn(roomId, address);
    return (
      !c ||
      Boolean(c.frozen || c.matchId || c.pendingMatchId || c.challengeOpen) ||
      communityGames.isPlaying(address) ||
      (MOSQUITO_TAG_ENABLED && isPlayerInTag(getMosquitoTag(roomId), address))
    );
  },
  clean: (text) => censorChat(text).censored,
});

/** hall: put what a room of the Experience Hall is made of in place. */
function layHallRoom(roomId: string, layout: HallLayout): void {
  for (const store of [roomBaseFloorColors, roomExtraFloor, roomPlaced]) store.delete(roomId);
  const colors = baseFloorColorMap(roomId);
  const floor = extraFloorMap(roomId);
  const placed = placedMap(roomId);
  for (const t of layout.base) colors.set(tileKey(t.x, t.z), t.rgb);
  for (const t of layout.floor) floor.set(tileKey(t.x, t.z), t.rgb);
  for (const b of layout.blocks) placed.set(blockKey(b.x, b.z, b.y), hallBlock(b));
}

const hallBlock = ({ rgb, shape, size = 1, slab }: HallBlock): PlacedProps => ({
  passable: false, half: false, quarter: false, ramp: false, rampDir: 0, colorRgb: rgb, locked: true,
  hex: shape === "hex", hexRadiusScale: clampHexRadiusScale(size),
  pyramid: shape === "pyramid", pyramidBaseScale: clampPyramidBaseScale(size),
  sphere: shape === "sphere", sphereRadiusScale: clampSphereRadiusScale(size),
  ...(slab ? { passable: true, half: true } : {}),
});

/** hall: the hall itself, before the first one comes in. Rooms of runs are laid when the run starts. */
function ensureHallLayout(roomId: string): void {
  if (roomId === EXPERIENCE_HALL_ROOM_ID) hall.layHall();
  if (isArcadeRoomId(roomId)) layArcade(roomId);
}

/* ---------------- guests: the Arcade ---------------- */

/** Light in front of the banners of games with a world of their own. */
const PLACE_RGB: Readonly<Record<string, number>> = { "big-bounce": 0x38bdf8, hush: 0xa78bfa };

/** Everybody who comes to the Arcade can play these. */
const arcadeGames = (): Array<{ id: string; rgb: number }> => [
  ...communityGames.placesIn(ARCADE_ROOM_ID).map((id) => ({ id, rgb: PLACE_RGB[id] ?? 0x8b93ff })),
  ...HALL_GAMES.filter((g) => hallGameInArcade(g.id)).map((g) => ({ id: hallBannerId(g.id), rgb: g.rgb })),
];
/** Games that people without an account can see behind the banners of a room. */
export const gamesIn = (roomId: string): AddonListEntry[] => communityGames.list(roomId);
export const arcadeHasGames = (): boolean => arcadeGames().length > 0;
/**
 * What somebody new plays before they see the Arcade, one after the other, as far as it is open. All of these run in
 * the browser alone. Before these comes Big Bounce. None looks like the one before.
 */
const FIRST_GAMES = ["slide", "overboard", "crossfire", "skid", "paint-rush", "vault", "blend-in", "hidden-path", "long-run"] as const satisfies readonly HallWorldId[];
export const firstGuestGames = (): string[] => FIRST_GAMES.filter(hallGameInArcade);

const arcadesLaid = new Set<string>();
function layArcade(roomId: string): void {
  if (planArcade(arcadeGames())) {
    // Another number of banners is a room of another size, so whoever is there arrives anew.
    for (const id of arcadesLaid) {
      layHallRoom(id, arcadePlan().layout);
      for (const [address, conn] of [...(rooms.get(id) ?? [])]) {
        rooms.get(id)!.delete(address);
        const { x, z } = conn.player;
        const at = isWalkableForRoom(id, Math.round(x), Math.round(z)) ? { x: Math.round(x), z: Math.round(z) } : arcadePlan().layout.spawn;
        teleportPlayer(conn, id, at.x, at.z);
      }
    }
  }
  if (arcadesLaid.has(roomId)) return;
  arcadesLaid.add(roomId);
  layHallRoom(roomId, arcadePlan().layout);
}
/** A switch of a community game does not tell us. */
setInterval(() => {
  const [first] = arcadesLaid;
  if (first && arcadeExists()) layArcade(first);
}, 5_000).unref();

/** Not everybody on the same tile: many come at the same time, and see nobody but themselves then. */
function arcadeSpawn(roomId: string): { x: number; z: number } {
  const { spawn } = arcadePlan().layout;
  for (let i = 0; i < 12; i++) {
    // Along the way, where nobody stands at a banner yet.
    const along = Math.floor(Math.random() * 6) - 2;
    const [x, z] = [[0, 0], [1, 0], [0, 1]][Math.floor(Math.random() * 3)]!;
    const at = { x: spawn.x + along + x!, z: spawn.z + along + z! };
    if (isWalkableForRoom(roomId, at.x, at.z)) return at;
  }
  return { ...spawn };
}

/** So many people are in one Arcade before the next one opens. */
const ARCADE_FULL = 100;
/** The first one with room for somebody else, so that people meet. */
const arcadeWithRoom = (): string => ARCADE_ROOM_IDS.find((id) => countRealPlayersInRoom(id) < ARCADE_FULL) ?? ARCADE_ROOM_ID;

/** Guests by where they connect from, for the front page. */
export function guestCounts(): { all: number; fromIp(ip: string): number } {
  const ips = [...rooms.values()].flatMap((room) => [...room.values()].filter((c) => isArcadeGuest(c.address)).map((c) => c.clientIp ?? ""));
  return { all: ips.length, fromIp: (ip) => ips.filter((x) => x === ip).length };
}

/** guests: the Arcade is closed to this player. */
export const isClosedArcade = (roomId: string, address: string): boolean => isArcadeRoomId(normalizeRoomId(roomId)) && !arcadeOpen(address);

/** Close code: playing without an account is not open any more. */
const WS_GUESTS_CLOSED = 4012;

/** After its switch was changed. */
function arcadeAccessChanged(): void {
  for (const room of [...rooms.values()]) {
    for (const c of [...room.values()]) {
      if (arcadeOpen(c.address)) continue;
      if (isArcadeGuest(c.address)) c.ws.close(WS_GUESTS_CLOSED, "guests_closed");
      else if (isArcadeRoomId(findPlayerRoom(c.address) ?? "")) sendToHub(c);
    }
  }
}

/** hall: games of our own, alone or with others (`hall/hall.ts`). */
const hall = new ExperienceHall({
  now: Date.now,
  key: () => randomBytes(8).toString("hex"),
  open: (address, game) => (game ? hallGameOpen(game, address) : featureOpen("hall", address)),
  letsGuests: (address) => !address.startsWith("guest:") && arcadeOpen(address),
  doorway: hallDoorwayStands,
  name: (address) => findConnByWallet(address)?.displayName || (isArcadeGuest(address) ? guestNameFor(address.slice("guest:".length)) : getEffectivePlayerDisplayName(compactAddress(address))),
  send: (address, msg) => {
    const roomId = findPlayerRoom(address);
    const c = roomId && rooms.get(roomId)?.get(address);
    if (c) wsSafeSend(c.ws, msg);
  },
  records: (roomId) => roomRecorder.isRecording(roomId),
  record: (roomId, line) => roomRecorder.message(roomId, line),
  where: (address) => {
    const roomId = findPlayerRoom(address);
    const c = roomId && courseConn(roomId, address);
    return c ? { roomId: normalizeRoomId(roomId), ...snapToTile(c.player.x, c.player.z), y: c.player.y } : null;
  },
  busy: (address) => {
    const roomId = findPlayerRoom(address);
    const c = roomId && courseConn(roomId, address);
    if (!roomId || !c) return true;
    return (
      Boolean(c.frozen || c.matchId || c.pendingMatchId || c.challengeOpen || c.spectatingMatchId) ||
      isTutorialRuntimeRoomId(roomId) ||
      isTutorialStagingRoomId(roomId) ||
      isWildsRoomId(roomId) ||
      isOverspaceRoomId(roomId) ||
      (roomId === CANVAS_ROOM_ID && canvasTimerActive) ||
      communityGames.isPlaying(address) ||
      courses.isPlaying(address) ||
      mosquitoTagBlocksRoomChange(roomId, address)
    );
  },
  apart: keptApart,
  between: (viewer, other) => (findConnByWallet(other)?.adminInvisible ? null : friends.between(viewer, other)),
  friends: (address) => friends.company(address),
  people: (roomId) => [...(rooms.get(roomId)?.keys() ?? [])].filter((a) => courseConn(roomId, a)),
  lay: (roomId, layout) => {
    keepHallLayout(roomId, layout);
    layHallRoom(roomId, layout);
    // Only the hall itself can have people in it already, when a doorway comes or goes.
    broadcast(roomId, { type: "obstacles", roomId, tiles: obstaclesToList(roomId) });
    broadcast(roomId, { type: "baseFloorColorDelta", roomId, add: baseFloorColorToList(roomId), remove: [] });
  },
  paint: (roomId, tiles) => {
    const floor = extraFloorMap(roomId);
    const add: ExtraFloorTile[] = [];
    const remove: string[] = [];
    for (const { x, z, rgb } of tiles) {
      const key = tileKey(x, z);
      if (rgb === null) {
        if (floor.delete(key)) remove.push(key);
      } else if (floor.get(key) !== rgb) {
        floor.set(key, rgb);
        add.push({ x, z, colorRgb: rgb });
      }
    }
    if (add.length || remove.length) broadcast(roomId, { type: "extraFloorDelta", roomId, add, remove });
  },
  clear: (roomId) => {
    for (const store of [roomPlaced, roomExtraFloor, roomBaseFloorColors, lastSpawnByRoom]) store.delete(roomId);
    for (const c of [...(rooms.get(roomId)?.values() ?? [])]) sendToHub(c);
    if (rooms.get(roomId)?.size === 0) rooms.delete(roomId);
    keepHallLayout(roomId, null);
  },
  bring: (address, to) => {
    const c = findConnByWallet(address);
    if (c) teleportPlayer(c, to.roomId, to.x, to.z);
  },
  back: (address, to, door) => {
    const c = findConnByWallet(address);
    if (!c) return;
    if (!to || !hasRoom(to.roomId) || isClosedRoom(to.roomId, address) || !homes.mayEnter(to.roomId, address)) return sendToHub(c);
    const at = resolveReturnSpawn(to.roomId, address, to.x, to.z);
    // The room hears of the leap before they are there: nobody sees them stand first and then jump.
    const leap: LeapMsg | null = door ? { type: "addonLeap", roomId: to.roomId, address, banner: door, out: true } : null;
    if (leap && !c.adminInvisible) broadcast(to.roomId, leap);
    teleportPlayer(c, to.roomId, at.x, at.z, to.y);
    if (leap) wsSafeSend(c.ws, leap);
  },
  bounceBack: (address, banner) => {
    const roomId = findPlayerRoom(address);
    const c = findConnByWallet(address);
    if (!roomId || !c) return;
    const leap: LeapMsg = { type: "addonLeap", roomId, address, banner, out: true };
    if (c.adminInvisible) wsSafeSend(c.ws, leap);
    else broadcast(roomId, leap);
  },
  boardChanged: (game) => communityGames.boardChanged(hallBannerId(game)),
  scored: (address, game) => communityGames.hopOnBanners(hallBannerId(game), address, { height: 0.3, ms: 620, turns: 1 }),
  put: (roomId, address, { x, z }) => putInRoom(roomId, address, x, z),
  bubble: (roomId, address, text) => {
    const c = rooms.get(roomId)?.get(address);
    if (c && !c.adminInvisible && !isChannelMuted(compactAddress(address))) {
      broadcast(roomId, { type: "chat", from: c.displayName, fromAddress: address, text, at: Date.now(), bubbleOnly: true });
    }
  },
  log: (address, event, data) => {
    const roomId = findPlayerRoom(address);
    const c = roomId && rooms.get(roomId)?.get(address);
    if (c) logGameplayEvent(c.sessionId, address, roomId, `hall_${event}`, data);
  },
  achieved,
  from: (address) => findConnByWallet(address)?.clientIp ?? null,
});

/** A replay that somebody has shared, for whoever has the link. `address`: empty without an account. */
export const sharedHallReplay = (code: string, address: string): HallReplay | null => hall.sharedReplay(code, address);

/** In a game: an achievement for each of these that they do not have yet. */
function achieved(address: string, what: readonly AchievementEventKey[]): void {
  const onUnlock = achievementUnlockHandlerForAddress(address);
  for (const event of what) fireAchievementEvent(address, event, onUnlock);
}
setAchievementGames((game, wallet) => {
  if (game === "game:big-bounce" || game === "game:hush") return communityGameIsOn(game.slice("game:".length));
  const info = HALL_GAMES.find((g) => hallGameSwitch(g.id) === game);
  return !!info && hallGameOpen(info.id, wallet);
});

/** Whoever has no account goes to the Arcade instead: `teleportPlayer` sees to that. */
const sendToHub = (conn: ClientConn): void => teleportPlayer(conn, CHAMBER_ROOM_ID, CHAMBER_DEFAULT_SPAWN.x, CHAMBER_DEFAULT_SPAWN.z);

export function liveRoomIds(): string[] {
  return [...rooms.keys()];
}

function spawnMap(roomId: string): Map<string, { x: number; z: number; y?: number }> {
  let m = lastSpawnByRoom.get(roomId);
  if (!m) {
    m = new Map();
    lastSpawnByRoom.set(roomId, m);
  }
  return m;
}

/** Feet height for avatar on this tile; aligns with pathfinding layer 0 / 1. */
function reconcileSpawnY(player: PlayerState, roomId: string): void {
  const placed = placedMap(roomId);
  const t = snapToTile(player.x, player.z);
  if (!isWalkableForRoom(roomId, t.x, t.z)) return;
  const prop = getFloorLevelPlacedAtTile(placed, t.x, t.z);
  if (prop && !prop.passable && !prop.ramp) {
    const h = terrainObstacleHeight(prop);
    if (!Number.isFinite(player.y) || player.y < h - 0.2) {
      player.y = h;
    }
  }
  const layer = inferStartLayer(player, placed, undefined, roomId);
  player.y = waypointY(layer, t.x, t.z, placed);
}

/** First-time / no-saved spawn for wallet-created rooms: custom join tile, else center, else random walkable. */
function resolveDefaultSpawnForPlayerRoom(roomId: string): {
  x: number;
  z: number;
} | null {
  const n = normalizeRoomId(roomId);
  if (!isPlayerCreatedRoom(n)) return null;
  const b = getRoomBaseBounds(n);
  const cx = Math.floor((b.minX + b.maxX) / 2);
  const cz = Math.floor((b.minZ + b.maxZ) / 2);
  const custom = getDynamicRoomJoinSpawn(n);
  if (custom) {
    const s = snapToTile(custom.x, custom.z);
    if (isWalkableForRoom(n, s.x, s.z)) return { x: s.x, z: s.z };
  }
  const cSnap = snapToTile(cx, cz);
  if (isWalkableForRoom(n, cSnap.x, cSnap.z)) return { x: cSnap.x, z: cSnap.z };
  const seed =
    (n.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0) ^ 0x9e3779b9) >>>
    0;
  const rng = mulberry32(seed);
  return pickRandomWalkableTile(n, rng);
}

/**
 * Resolve where a player lands when returning to `targetRoomId` (e.g. leaving The Shaper).
 * The caller's `(hintX, hintZ)` is an untrusted approximate position: it is used only if it
 * snaps to a walkable tile, otherwise we fall back to the player's saved spawn, the room's
 * default spawn, and finally the room center.
 */
function resolveReturnSpawn(
  targetRoomId: string,
  address: string,
  hintX: number,
  hintZ: number
): { x: number; z: number } {
  const n = normalizeRoomId(targetRoomId);
  if (Number.isFinite(hintX) && Number.isFinite(hintZ)) {
    const t = snapToTile(hintX, hintZ);
    if (isWalkableForRoom(n, t.x, t.z)) return { x: t.x, z: t.z };
  }
  const saved = spawnMap(n).get(address);
  if (saved) {
    const t = snapToTile(saved.x, saved.z);
    if (isWalkableForRoom(n, t.x, t.z)) return { x: t.x, z: t.z };
  }
  const def = resolveDefaultSpawnForPlayerRoom(n);
  if (def) return def;
  const b = getRoomBaseBounds(n);
  const c = snapToTile(
    Math.floor((b.minX + b.maxX) / 2),
    Math.floor((b.minZ + b.maxZ) / 2)
  );
  return { x: c.x, z: c.z };
}

/** Spawn used by room select / `joinRoom`, before any client hint. */
function resolveStandardJoinSpawn(targetRoomId: string): { x: number; z: number } {
  const b = getRoomBaseBounds(targetRoomId);
  let spawnX = Math.floor((b.minX + b.maxX) / 2);
  let spawnZ = Math.floor((b.minZ + b.maxZ) / 2);
  if (normalizeRoomId(targetRoomId) === PIXEL_ROOM_ID) {
    spawnX = PIXEL_DEFAULT_SPAWN.x;
    spawnZ = PIXEL_DEFAULT_SPAWN.z;
  } else if (isCosmeticGalleryRoom(targetRoomId)) {
    spawnX = COSMETIC_GALLERY_DEFAULT_SPAWN.x;
    spawnZ = COSMETIC_GALLERY_DEFAULT_SPAWN.z;
  } else if (isInviteLobbyRoomId(targetRoomId)) {
    const ps = playSpaceJoinSpawn(targetRoomId);
    spawnX = ps.x;
    spawnZ = ps.z;
  } else if (isPlayerCreatedRoom(targetRoomId)) {
    const t = resolveDefaultSpawnForPlayerRoom(targetRoomId);
    if (t) {
      spawnX = t.x;
      spawnZ = t.z;
    }
  } else if (normalizeRoomId(targetRoomId) === PUBLIC_DIRECTORY_ROOM_ID) {
    spawnX = PUBLIC_DIRECTORY_SPAWN.x;
    spawnZ = PUBLIC_DIRECTORY_SPAWN.z;
  } else if (isArcadeRoomId(targetRoomId)) {
    ({ x: spawnX, z: spawnZ } = arcadeSpawn(targetRoomId));
  } else if (hallLayout(targetRoomId)) {
    ({ x: spawnX, z: spawnZ } = hallLayout(targetRoomId)!.spawn);
  } else if (isWildsRoomId(targetRoomId)) {
    ({ x: spawnX, z: spawnZ } = wildsSpawnFor(targetRoomId));
  } else if (isOverspaceRoomId(targetRoomId)) {
    ({ x: spawnX, z: spawnZ } = OVERSPACE_SPAWNS[0]!);
  } else if (isLandRoomId(targetRoomId)) {
    ({ x: spawnX, z: spawnZ } = LAND_SPAWN);
  }
  return { x: spawnX, z: spawnZ };
}

function teleporterStillOnTile(roomId: string, x: number, z: number): boolean {
  const top = getTopPlacedAtTile(placedMap(roomId), x, z);
  const tp = top?.props.teleporter;
  if (!tp || ("pending" in tp && tp.pending)) return false;
  return "targetRoomId" in tp;
}

function canReturnToLastTeleporterRoom(
  conn: ClientConn,
  currentRoomId: string
): boolean {
  const origin = conn.lastTeleporterOrigin;
  if (!origin) return false;
  const from = normalizeRoomId(origin.roomId);
  if (!from || from === normalizeRoomId(currentRoomId)) return false;
  if (isClosedRoom(from, conn.address)) return false;
  return hasRoom(from);
}

function teleporterLandingContext(): TeleporterLandingContext {
  return {
    normalizeRoomId,
    hubRoomId: HUB_ROOM_ID,
    getRoomBounds: getRoomBaseBounds,
    isWalkableForRoom,
    floorWalkableAt: (roomId, x, z) =>
      floorWalkableTerrain(
        x,
        z,
        placedMap(roomId),
        extraFloorMap(roomId),
        roomId,
        baseRemovedReadonly(roomId),
        noWalkReadonly(roomId)
      ),
    resolveDefaultSpawnForPlayerRoom,
  };
}

function resolveTeleporterLandingInRoom(
  targetRoomId: string,
  hintX: number,
  hintZ: number
): { x: number; z: number } {
  return resolveTeleporterLanding(
    targetRoomId,
    hintX,
    hintZ,
    teleporterLandingContext()
  );
}

function joinSpawnBroadcastPayload(roomId: string): {
  x: number;
  z: number;
  customized: boolean;
} {
  const n = normalizeRoomId(roomId);
  const b = getRoomBaseBounds(n);
  const cx = Math.floor((b.minX + b.maxX) / 2);
  const cz = Math.floor((b.minZ + b.maxZ) / 2);
  const cSnap = snapToTile(cx, cz);
  const customDyn = getDynamicRoomJoinSpawn(n);
  if (customDyn) {
    const s = snapToTile(customDyn.x, customDyn.z);
    return { x: s.x, z: s.z, customized: true };
  }
  const ps = getPlaySpaceRoomRuntime(n)?.joinSpawn;
  if (ps) {
    const s = snapToTile(ps.x, ps.z);
    const customized = s.x !== cSnap.x || s.z !== cSnap.z;
    return { x: s.x, z: s.z, customized };
  }
  return { x: cSnap.x, z: cSnap.z, customized: false };
}

function joinSpawnWelcomeExtras(
  roomId: string,
  address: string
): {
  roomJoinSpawn?: { x: number; z: number; customized: boolean };
  allowRoomJoinSpawnEdit?: boolean;
  roomDeployablesAllowed?: boolean;
  allowRoomDeployablesEdit?: boolean;
} {
  const n = normalizeRoomId(roomId);
  if (isTutorialRuntimeRoomId(n) || isTutorialStagingRoomId(n)) {
    return {
      roomJoinSpawn: joinSpawnBroadcastPayload(n),
      allowRoomJoinSpawnEdit: canEditTutorialRoomContent(address, n),
    };
  }
  if (!isPlayerCreatedRoom(n)) return {};
  const owner = getDynamicRoomOwnerAddress(n);
  const actor = compactAddress(address);
  const canEdit =
    isAdmin(address) || (owner != null && compactAddress(owner) === actor);
  return {
    roomJoinSpawn: joinSpawnBroadcastPayload(n),
    allowRoomJoinSpawnEdit: allowActorRoomJoinSpawnEdit(
      n,
      actor,
      isAdmin(address)
    ),
    roomDeployablesAllowed: getDynamicRoomDeployablesAllowed(n),
    allowRoomDeployablesEdit: canEdit,
  };
}

function roomOf(roomId: string): Map<string, ClientConn> {
  let r = rooms.get(roomId);
  if (!r) {
    r = new Map();
    rooms.set(roomId, r);
  }
  return r;
}

/** Find which room a player is currently in */
function findPlayerRoom(address: string): string | null {
  for (const [roomId, room] of rooms) {
    if (room.has(address)) {
      return roomId;
    }
  }
  return null;
}

function initClientViewInterest(
  conn: ClientConn,
  centerX: number,
  centerZ: number
): void {
  conn.viewInterest = {
    centerX,
    centerZ,
    halfW: DEFAULT_INTEREST_HALF_TILES,
    halfH: DEFAULT_INTEREST_HALF_TILES,
  };
  conn.subscribedChunks = interestChunksFromRect(conn.viewInterest);
}

function tileInClientInterest(conn: ClientConn, tx: number, tz: number): boolean {
  return tileInInterestChunks(tx, tz, conn.subscribedChunks);
}

function filterSpatialOutMsgForClient(
  conn: ClientConn,
  msg: OutMsg
): OutMsg | null {
  switch (msg.type) {
    case "obstaclesDelta": {
      const add = msg.add.filter((t) => tileInClientInterest(conn, t.x, t.z));
      const remove = msg.remove.filter((k) => {
        const p = parseTileKeyXZ(k);
        return p ? tileInClientInterest(conn, p.x, p.z) : false;
      });
      if (add.length === 0 && remove.length === 0) return null;
      return { ...msg, add, remove };
    }
    case "baseFloorColorDelta": {
      const add = msg.add.filter((t) => tileInClientInterest(conn, t.x, t.z));
      const remove = msg.remove.filter((k) => {
        const p = parseTileKeyXZ(k);
        return p ? tileInClientInterest(conn, p.x, p.z) : false;
      });
      if (add.length === 0 && remove.length === 0) return null;
      return { ...msg, add, remove };
    }
    case "extraFloorDelta": {
      const add = msg.add.filter((t) => tileInClientInterest(conn, t.x, t.z));
      const remove = msg.remove.filter((k) => {
        const p = parseTileKeyXZ(k);
        return p ? tileInClientInterest(conn, p.x, p.z) : false;
      });
      if (add.length === 0 && remove.length === 0) return null;
      return { ...msg, add, remove };
    }
    case "removedBaseFloorDelta": {
      const add = msg.add.filter((k) => {
        const p = parseTileKeyXZ(k);
        return p ? tileInClientInterest(conn, p.x, p.z) : false;
      });
      const remove = msg.remove.filter((k) => {
        const p = parseTileKeyXZ(k);
        return p ? tileInClientInterest(conn, p.x, p.z) : false;
      });
      if (add.length === 0 && remove.length === 0) return null;
      return { ...msg, add, remove };
    }
    default:
      return msg;
  }
}

function obstaclesInChunks(
  roomId: string,
  chunks: ReadonlySet<string>
): ObstacleTile[] {
  const m = roomPlaced.get(roomId);
  if (!m || m.size === 0) return [];
  const signboardMap = signboardIdsByTile(roomId);
  const out: ObstacleTile[] = [];
  for (const k of keysInChunks(m, chunks)) {
    const v = m.get(k);
    if (v) out.push(withDieRoll(dressed(roomId, k, obstacleTileFromEntry(k, v, signboardMap)), v));
  }
  return out;
}

function baseFloorColorInChunks(
  roomId: string,
  chunks: ReadonlySet<string>
): ExtraFloorTile[] {
  return colorTilesInChunks(roomBaseFloorColors.get(roomId), chunks);
}

function colorTilesInChunks(
  s: ReadonlyMap<string, number> | undefined,
  chunks: ReadonlySet<string>
): ExtraFloorTile[] {
  if (!s || s.size === 0) return [];
  const out: ExtraFloorTile[] = [];
  for (const k of keysInChunks(s, chunks)) {
    const p = parseTileKeyXZ(k);
    const colorRgb = s.get(k);
    if (!p || colorRgb === undefined) continue;
    out.push({ x: p.x, z: p.z, colorRgb });
  }
  return out;
}

function extraFloorInChunks(
  roomId: string,
  chunks: ReadonlySet<string>
): ExtraFloorTile[] {
  return colorTilesInChunks(roomExtraFloor.get(roomId), chunks);
}

function removedBaseFloorInChunks(
  roomId: string,
  chunks: ReadonlySet<string>
): ExtraFloorTile[] {
  const s = roomBaseFloorRemoved.get(roomId);
  if (!s || s.size === 0) return [];
  const out: ExtraFloorTile[] = [];
  for (const k of keysInChunks(s, chunks)) {
    const p = parseTileKeyXZ(k);
    if (p) out.push({ x: p.x, z: p.z });
  }
  return out;
}

function obstacleKeysInChunks(
  roomId: string,
  chunks: ReadonlySet<string>
): string[] {
  const m = roomPlaced.get(roomId);
  if (!m) return [];
  return [...keysInChunks(m, chunks)];
}

function tileKeysInChunks(
  source: ReadonlyMap<string, unknown> | ReadonlySet<string>,
  chunks: ReadonlySet<string>
): string[] {
  return [...keysInChunks(source, chunks)];
}

function noWalkTilesInChunks(
  roomId: string,
  chunks: ReadonlySet<string>
): { x: number; z: number }[] {
  const s = noWalkFloorReadonly(roomId);
  if (!s) return [];
  const out: { x: number; z: number }[] = [];
  for (const k of keysInChunks(s, chunks)) {
    const p = parseTileKeyXZ(k);
    if (p) out.push({ x: p.x, z: p.z });
  }
  return out;
}

function sendInterestChunkLoad(
  conn: ClientConn,
  roomId: string,
  chunks: ReadonlySet<string>
): void {
  const addObs = obstaclesInChunks(roomId, chunks);
  if (addObs.length > 0) {
    wsSafeSend(conn.ws, {
      type: "obstaclesDelta",
      roomId,
      add: withPrivateTargets(roomId, addObs, knowsPrivateRoom(conn.address)),
      remove: [],
    });
  }
  const addBase = baseFloorColorInChunks(roomId, chunks);
  const rb = getRoomBaseBounds(roomId);
  if (roomUsesSpatialInterest(rb)) {
    wsSafeSend(conn.ws, {
      type: "baseFloorColorDelta",
      roomId,
      add: addBase,
      remove: [],
      loadChunks: [...chunks],
    });
  } else if (addBase.length > 0) {
    wsSafeSend(conn.ws, {
      type: "baseFloorColorDelta",
      roomId,
      add: addBase,
      remove: [],
    });
  }
  const addExtra = extraFloorInChunks(roomId, chunks);
  if (addExtra.length > 0) {
    wsSafeSend(conn.ws, {
      type: "extraFloorDelta",
      roomId,
      add: addExtra,
      remove: [],
    });
  }
  const addRemoved = removedBaseFloorInChunks(roomId, chunks);
  if (addRemoved.length > 0) {
    wsSafeSend(conn.ws, {
      type: "removedBaseFloorDelta",
      roomId,
      add: addRemoved.map((t) => tileKey(t.x, t.z)),
      remove: [],
    });
  }
  const addNoWalk = noWalkTilesInChunks(roomId, chunks);
  if (addNoWalk.length > 0) {
    wsSafeSend(conn.ws, {
      type: "noWalkFloorDelta",
      roomId,
      add: addNoWalk.map((t) => tileKey(t.x, t.z)),
      remove: [],
    });
  }
}

function sendInterestChunkUnload(
  conn: ClientConn,
  roomId: string,
  chunks: ReadonlySet<string>
): void {
  const remObs = obstacleKeysInChunks(roomId, chunks);
  if (remObs.length > 0) {
    wsSafeSend(conn.ws, {
      type: "obstaclesDelta",
      roomId,
      add: [],
      remove: remObs,
    });
  }
  const baseMap = roomBaseFloorColors.get(roomId);
  const remBase = baseMap
    ? tileKeysInChunks(baseMap, chunks)
    : [];
  if (remBase.length > 0) {
    wsSafeSend(conn.ws, {
      type: "baseFloorColorDelta",
      roomId,
      add: [],
      remove: remBase,
    });
  }
  const extraMap = roomExtraFloor.get(roomId);
  const remExtra = extraMap
    ? tileKeysInChunks(extraMap, chunks)
    : [];
  if (remExtra.length > 0) {
    wsSafeSend(conn.ws, {
      type: "extraFloorDelta",
      roomId,
      add: [],
      remove: remExtra,
    });
  }
  const removedSet = roomBaseFloorRemoved.get(roomId);
  const remRemoved = removedSet
    ? tileKeysInChunks(removedSet, chunks)
    : [];
  if (remRemoved.length > 0) {
    wsSafeSend(conn.ws, {
      type: "removedBaseFloorDelta",
      roomId,
      add: [],
      remove: remRemoved,
    });
  }
  const noWalkSet = noWalkFloorReadonly(roomId);
  const remNoWalk = noWalkSet
    ? tileKeysInChunks(noWalkSet, chunks)
    : [];
  if (remNoWalk.length > 0) {
    wsSafeSend(conn.ws, {
      type: "noWalkFloorDelta",
      roomId,
      add: [],
      remove: remNoWalk,
    });
  }
}

function updateClientViewInterest(
  conn: ClientConn,
  roomId: string,
  rect: ViewInterestRect,
  retainLoaded?: boolean
): void {
  conn.viewInterest = rect;
  const newChunks = interestChunksFromRect(rect);
  const oldChunks = conn.subscribedChunks;
  const added = new Set<string>();
  if (retainLoaded) {
    for (const c of newChunks) {
      if (!oldChunks.has(c)) {
        added.add(c);
        oldChunks.add(c);
      }
    }
  } else {
    const removed = new Set<string>();
    for (const c of newChunks) {
      if (!oldChunks.has(c)) added.add(c);
    }
    for (const c of oldChunks) {
      if (!newChunks.has(c)) removed.add(c);
    }
    conn.subscribedChunks = newChunks;
    if (removed.size > 0) sendInterestChunkUnload(conn, roomId, removed);
  }
  if (added.size > 0) sendInterestChunkLoad(conn, roomId, added);
}

function welcomeSpatialLists(
  roomId: string,
  conn: ClientConn
): {
  obstacles: ObstacleTile[];
  extraFloorTiles: ExtraFloorTile[];
  baseFloorColorTiles: ExtraFloorTile[];
  removedBaseFloorTiles: ExtraFloorTile[];
  noWalkFloorTiles: ExtraFloorTile[];
} {
  const chunks = conn.subscribedChunks;
  return {
    obstacles: withPrivateTargets(roomId, obstaclesInChunks(roomId, chunks), knowsPrivateRoom(conn.address)),
    extraFloorTiles: extraFloorInChunks(roomId, chunks),
    baseFloorColorTiles: baseFloorColorInChunks(roomId, chunks),
    removedBaseFloorTiles: removedBaseFloorInChunks(roomId, chunks),
    noWalkFloorTiles: noWalkTilesInChunks(roomId, chunks),
  };
}

function stripAdminInvisibleFlag(p: PlayerState): PlayerState {
  if (!p.adminInvisible) return p;
  const { adminInvisible: _drop, ...rest } = p;
  return rest;
}

function stripFrozenFlag(p: PlayerState): PlayerState {
  if (!p.frozen) return p;
  const { frozen: _drop, ...rest } = p;
  return rest;
}

/** Strip admin-only presence cues for non-admin viewers. */
function stripAdminOnlyPresenceCues(p: PlayerState): PlayerState {
  return stripFrozenFlag(stripAdminInvisibleFlag(p));
}

/**
 * Viewer-aware presence filter for Admin Invisibility. Returns null to skip send.
 * Game admins see invisible peers (with cue flag); others omit them.
 */
function filterPresenceOutMsgForViewer(
  roomId: string,
  msg: OutMsg,
  viewer: ClientConn
): OutMsg | null {
  const isGameAdmin = isAdmin(viewer.address);
  const viewerOpts = { isGameAdmin };

  if (msg.type === "state" || msg.type === "stateDelta") {
    const filtered = playersVisibleToViewer(viewerOpts, msg.players);
    const players = isGameAdmin
      ? filtered
      : presenceBetweenBlocked(filtered.map(stripAdminOnlyPresenceCues), viewer);
    return { ...msg, players };
  }

  if (msg.type === "mosquitoTag") return tagWireFor(roomId, msg, viewer);
  if (msg.type === "addonAway") return communityGames.awayFor(viewer.address, msg);
  if (msg.type === "addonRoom") return { ...msg, games: communityGames.offersFor(viewer.address, msg.games) };

  if (msg.type === "playerJoined") {
    const subject = {
      adminInvisible: Boolean(msg.player.adminInvisible),
    };
    if (!playerVisibleToViewer(viewerOpts, subject)) return null;
    if (!isGameAdmin) {
      const stripped = stripAdminOnlyPresenceCues(msg.player);
      if (stripped !== msg.player) {
        return { ...msg, player: stripped };
      }
    }
    return msg;
  }

  if (msg.type === "playerLeft") {
    const subjectConn = roomOf(roomId).get(msg.address);
    const invisible = subjectConn
      ? Boolean(subjectConn.adminInvisible)
      : Boolean(msg.adminInvisible);
    if (
      !playerVisibleToViewer(viewerOpts, {
        adminInvisible: invisible,
      })
    ) {
      return null;
    }
    return msg;
  }

  if (msg.type === "moveOrder" || msg.type === "moveAbort" || msg.type === "poseHeartbeat") {
    if (msg.type === "poseHeartbeat") {
      const filtered = msg.players.filter((p) => {
        const subjectConn = roomOf(roomId).get(p.address);
        if (!subjectConn) return true;
        return playerVisibleToViewer(viewerOpts, {
          adminInvisible: Boolean(subjectConn.adminInvisible),
        });
      });
      if (filtered.length === 0) return null;
      if (filtered.length === msg.players.length) return msg;
      return { ...msg, players: filtered };
    }
    const subjectConn = roomOf(roomId).get(msg.address);
    if (
      subjectConn &&
      !playerVisibleToViewer(viewerOpts, {
        adminInvisible: Boolean(subjectConn.adminInvisible),
      })
    ) {
      return null;
    }
    return msg;
  }

  return msg;
}

function hasPlayer(roomId: string): boolean {
  for (const c of rooms.get(roomId)?.values() ?? []) if (!c.streamObserver) return true;
  return false;
}

/** The whole room as it is now, with everybody in it. */
function recordingKeyframe(roomId: string): Keyframe {
  const now = Date.now();
  ensureShaperAtelierLayout(roomId);
  const layout = {
    // Rooms made for one match, party or zone are in no list, but have the same parts.
    ...(getRoomLayoutSnapshot(roomId) ?? {
      roomId,
      roomBounds: getRoomBaseBounds(roomId),
      doors: getDoorsForRoom(roomId).map((d) => ({ ...d, targetRoomId: normalizeRoomId(d.targetRoomId) })),
      placeRadiusBlocks: PLACE_RADIUS_BLOCKS,
      spatial: false,
      obstacles: obstaclesToList(roomId),
      signboards: getSignboardsForRoom(roomId),
      attentionMarkers: listRoomAttentionMarkers(roomId),
      billboards: getBillboardsForRoom(roomId).map(billboardToWire),
      voxelTexts: getVoxelTextsForRoom(roomId),
    }),
    // Players in a big room get its floor bit by bit; a recording needs all of it.
    extraFloorTiles: extraFloorToList(roomId),
    baseFloorColorTiles: baseFloorColorToList(roomId),
    removedBaseFloorTiles: removedBaseFloorToList(roomId),
    noWalkFloorTiles: listRoomNoWalkFloor(roomId),
  };
  const moveOrders = [...roomOf(roomId).values()]
    .filter((c) => !c.streamObserver)
    .flatMap((c) =>
      buildInFlightMoveOrder({
        address: c.address,
        pathMove: c.pathMove,
        pathQueueLength: c.pathQueue.length,
        walkId: c.walkId,
        serverNowMs: now,
      }) ?? []
    );
  return {
    layout: { ...layout, holiday: holidayStateForRoom(roomId), dayNight: dayNightStateForRoom(roomId) },
    players: snapshotPlayers(roomId),
    moveOrders,
    also: recordingAlso(roomId, now),
  };
}

/**
 * What a player who came in now would find besides the room and the people: the things a kind of
 * room has of its own. Something new in a room that is not part of its layout belongs here too, or a
 * recording that starts later does not have it.
 */
function recordingAlso(roomId: string, now: number): RecordedMsg[] {
  const out: RecordedMsg[] = [];
  if (WORLDCUP_ENABLED) {
    if (worldcupRoomHasBalls(roomId)) out.push({ type: "ballState", roomId, balls: worldcupBallsToWire(roomId) });
    if (worldcupIsFieldLikeRoom(roomId)) {
      out.push({ type: "goalieState", roomId, goalies: worldcupGoalieWireSnapshot(roomId, WORLDCUP_FIELD_GOALS) });
    }
    if (roomId === WORLDCUP_FIELD_ROOM_ID) out.push(worldcupLeaderboardForRecording(roomId));
    const match = worldcupMatches.get(roomId);
    if (match) out.push(worldcupMatchStateMsg(match, now));
    for (const p of worldcupPortalsForRoom(roomId)) out.push({ type: "matchPortalSpawn", roomId, ...p });
  }
  const { mosquitoTag } = mosquitoTagWelcomeExtras(roomId);
  if (mosquitoTag) out.push({ type: "mosquitoTag", roomId, ...mosquitoTag });
  if (roomId === CANVAS_ROOM_ID) {
    const { minX, maxX, minZ, maxZ } = getRoomBaseBounds(roomId);
    out.push({ type: "canvasClaims", claims: getClaimsInBounds(minX, maxX, minZ, maxZ) });
    if (canvasTimerActive) out.push({ type: "canvasTimer", timeRemaining: Math.max(0, canvasTimerEndTime - now) });
  }
  const { cosmeticGallery } = cosmeticGalleryWelcomeExtras(roomId, dailyShaperDealFeatured());
  if (cosmeticGallery) out.push({ type: "cosmeticGallery", cosmeticGallery });
  const saleDisplays = listSaleDisplaysWire(roomId, { isAdmin: false });
  if (saleDisplays.length > 0) out.push({ type: "saleDisplays", roomId, saleDisplays });
  out.push(...communityGames.recording(roomId));
  const run = hall.recording(roomId);
  if (run) out.push(run);
  const land = landWorlds.get(roomId);
  if (land) out.push({ type: "landZones", zones: land.recording() });
  const gold = goldRooms?.recording();
  if (gold?.roomId === roomId) out.push({ type: "goldRoom", now: gold });
  const wilds = wildsEngineFor(roomId)?.recording();
  if (wilds) {
    const { players, ...zone } = wilds;
    out.push({ type: "wildsZone", ...zone });
    for (const p of players) {
      out.push({ type: "wildsGates", address: p.address, open: p.open }, { type: "wildsSelf", address: p.address, self: standOf(p.self) });
    }
  }
  return out;
}

const waves = new Waves();

function broadcast(roomId: string, msg: OutMsg, except?: string): void {
  roomRecorder.message(roomId, msg);
  for (const deed of roomDeedsOf(msg)) logDeed(deed);
  if (msg.type === "chat" && !msg.bubbleOnly) {
    appendChatBacklogLine(roomId, {
      from: msg.from,
      fromAddress: msg.fromAddress,
      text: msg.text,
      at: msg.at,
    });
  }
  const rb = getRoomBaseBounds(roomId);
  if (
    spatialFilteredOutMsgType(msg.type) &&
    roomUsesSpatialInterest(rb)
  ) {
    const r = roomOf(roomId);
    for (const [addr, c] of r) {
      if (except && addr === except) continue;
      if (c.ws.readyState !== 1) continue;
      const filtered = filterSpatialOutMsgForClient(c, msg);
      if (!filtered) continue;
      const forViewer = filterPresenceOutMsgForViewer(roomId, filtered, c);
      if (!forViewer) continue;
      const payload = JSON.stringify(withPrivateTargetsFor(c, roomId, forViewer));
      recordGameWsOutbound(
        forViewer.type,
        Buffer.byteLength(payload, "utf8"),
        1
      );
      c.ws.send(payload);
    }
    return;
  }
  const r = roomOf(roomId);
  const speaker = msg.type === "chat" || msg.type === "wave" ? speakerKey(msg.fromAddress) : null;
  let recipients = 0;
  const payloads: Array<{ c: ClientConn; payload: string; type: string }> = [];
  for (const [addr, c] of r) {
    if (except && addr === except) continue;
    if (c.ws.readyState !== 1) continue;
    if (isDeafTo(c, speaker)) continue;
    const forViewer = filterPresenceOutMsgForViewer(roomId, msg, c);
    if (!forViewer) continue;
    const payload = JSON.stringify(withPrivateTargetsFor(c, roomId, forViewer));
    payloads.push({ c, payload, type: forViewer.type });
    recipients += 1;
  }
  if (recipients > 0) {
    // Approximate: use first payload size × recipients (sizes may differ slightly per viewer).
    const sample = payloads[0]!;
    recordGameWsOutbound(
      sample.type,
      Buffer.byteLength(sample.payload, "utf8"),
      recipients
    );
  }
  for (const { c, payload } of payloads) {
    c.ws.send(payload);
  }
  if (msg.type === "playerLeft") {
    pruneTickBaselinePlayer(roomId, msg.address);
  } else if (msg.type === "playerJoined") {
    mergeTickBaselinePlayer(roomId, msg.player);
  }
}

function broadcastAll(msg: OutMsg): void {
  const payload = JSON.stringify(msg);
  let recipients = 0;
  for (const room of rooms.values()) {
    for (const c of room.values()) {
      if (c.ws.readyState === 1) recipients += 1;
    }
  }
  if (recipients > 0) {
    recordGameWsOutbound(
      msg.type,
      Buffer.byteLength(payload, "utf8"),
      recipients
    );
  }
  for (const room of rooms.values()) {
    for (const c of room.values()) {
      if (c.ws.readyState === 1) c.ws.send(payload);
    }
  }
}

/** Push a Header Announcement to every connected game client (all rooms). */
export function broadcastHeaderAnnouncement(a: {
  id: string;
  text: string;
  durationMs: number;
}): void {
  broadcastAll({
    type: "headerAnnouncement",
    id: a.id,
    text: a.text,
    durationMs: a.durationMs,
  } satisfies OutMsg);
}

/** Nudge the players a forum change concerns; carries no content, the client refetches. */
export function broadcastForumActivity(a: { wallets: ReadonlySet<string>; everyone: boolean }): void {
  if (!a.everyone && a.wallets.size === 0) return;
  for (const room of rooms.values()) {
    for (const c of room.values()) {
      const mine = a.wallets.has(compactAddress(c.address));
      if (!mine && !a.everyone) continue;
      wsSafeSend(c.ws, { type: "forumActivity", newThread: !mine } satisfies OutMsg);
    }
  }
}

/** Broadcast maintenance countdown to every connected game client (all rooms). */
export function broadcastRestartPendingNotice(
  etaSeconds: number,
  message: string | undefined,
  seq: number
): void {
  broadcastAll({
    type: "serverNotice",
    kind: "restart_pending",
    etaSeconds,
    message,
    seq,
  } satisfies OutMsg);
}

/**
 * Per viewer: in admin-only mode (`SHAPER_ENABLED=admin`) admins see the Shop and The Shaper
 * as open so they can test the whole flow; everyone else sees the real public state.
 */
/** Return a player from The Shaper to where they came from (Chamber fallback). */
function sendOutOfShaper(conn: ClientConn): void {
  const address = conn.player.address;
  const stored = consumeShaperReturnOrigin(address);
  let returnRoomId = CHAMBER_ROOM_ID;
  let hintX: number = CHAMBER_DEFAULT_SPAWN.x;
  let hintZ: number = CHAMBER_DEFAULT_SPAWN.z;
  if (stored && isValidShaperReturnRoom(stored.roomId)) {
    returnRoomId = stored.roomId;
    hintX = stored.x;
    hintZ = stored.z;
  }
  const spawn = resolveReturnSpawn(returnRoomId, address, hintX, hintZ);
  teleportPlayer(conn, returnRoomId, spawn.x, spawn.z);
}

/**
 * After The Shaper is switched to admin-only or off (`/admin/settings`): send everyone who
 * may no longer be there back out. Admins stay in admin-only mode. Returns how many moved.
 */
export function evictShaperVisitorsWithoutAccess(): number {
  const room = rooms.get(COSMETIC_GALLERY_ROOM_ID);
  if (!room) return 0;
  let moved = 0;
  for (const conn of [...room.values()]) {
    if (canEnterShaper(conn.player.address)) continue;
    sendOutOfShaper(conn);
    moved += 1;
  }
  return moved;
}

/**
 * After the Public Rooms hall is switched on or off (`/admin/settings`): send anyone still
 * in a closed hall to the Commons and refresh everyone's Rooms menu. Returns how many moved.
 */
export function applyPublicRoomsHallSetting(): number {
  let moved = 0;
  if (isClosedPublicRoomsHall(PUBLIC_DIRECTORY_ROOM_ID)) {
    for (const conn of [...(rooms.get(PUBLIC_DIRECTORY_ROOM_ID)?.values() ?? [])]) {
      teleportPlayer(conn, HUB_ROOM_ID, DIRECTORY_HUB_RETURN.x, DIRECTORY_HUB_RETURN.z);
      moved += 1;
    }
  }
  broadcastRoomCatalogToAll();
  return moved;
}

/** hall: the Experience Hall is closed to this wallet. */
export function isClosedHall(roomId: string, address: string): boolean {
  return normalizeRoomId(roomId) === EXPERIENCE_HALL_ROOM_ID && !featureOpen("hall", address);
}

/** One of the rooms with a switch, and it is closed to this wallet. */
function isClosedRoom(roomId: string, address: string): boolean {
  return isClosedPublicRoomsHall(roomId) || isClosedLand(roomId, address) || isClosedHall(roomId, address) || isClosedArcade(roomId, address);
}

/** land: this room has land and this wallet may not be there right now. */
export function isClosedLand(roomId: string, address: string): boolean {
  return isLandRoomId(roomId) && !canEnterLand(address);
}

/** land: after a switch in `/admin/settings`. Returns how many players had to leave the map. */
export function applyLandMode(): number {
  startLandWorlds();
  let moved = 0;
  for (const roomId of landWorlds.keys()) {
    for (const conn of [...(rooms.get(roomId)?.values() ?? [])]) {
      if (canEnterLand(conn.address)) continue;
      teleportPlayer(conn, HUB_ROOM_ID, 0, 0);
      moved += 1;
    }
  }
  broadcastRoomCatalogToAll();
  return moved;
}

/** land: payments that need a refund, for `/admin/land`. */
export function getLandLateOrders(): Array<LandLateOrder & { roomName: string }> {
  const names = new Map(listRoomDefinitions().map((d) => [d.id, d.displayName]));
  return [...landWorlds].flatMap(([roomId, world]) =>
    world.lateOrders().map((o) => ({ ...o, roomName: names.get(roomId) ?? roomId }))
  );
}

export function markLandOrderRefunded(orderId: string, by: string): boolean {
  return [...landWorlds.values()].some((world) => world.markRefunded(orderId, by));
}

function shopAccessWire(address?: string | null): { shopOpen: boolean; shaperReachable: boolean } {
  const reachable = isShaperReachable();
  const adminPreview = !reachable && canEnterShaper(address);
  return {
    shopOpen: adminPreview || isShopPubliclyOpen(),
    shaperReachable: reachable || adminPreview,
  };
}

/** Rooms that dress up for the holidays: where everyone arrives, and the Commons. */
const HOLIDAY_ROOM_IDS: ReadonlySet<string> = new Set([CHAMBER_ROOM_ID, HUB_ROOM_ID]);

function holidayStateForRoom(roomId: string): HolidayState | null | undefined {
  return HOLIDAY_ROOM_IDS.has(normalizeRoomId(roomId)) ? currentHolidayState() : undefined;
}

let lastHolidaySent: string | null = null;

/** Tell players already in a dressed room when a season starts, ends or is switched by an admin. */
export function syncHolidayState(): void {
  const holiday = currentHolidayState();
  const sig = JSON.stringify(holiday);
  if (sig === lastHolidaySent) return;
  lastHolidaySent = sig;
  for (const roomId of HOLIDAY_ROOM_IDS) {
    const msg: OutMsg = { type: "holidayState", holiday };
    roomRecorder.message(roomId, msg);
    for (const c of rooms.get(roomId)?.values() ?? []) wsSafeSend(c.ws, msg);
  }
}

/** Rooms with day and night: the same two that everyone passes through. */
const DAY_NIGHT_ROOM_IDS: ReadonlySet<string> = new Set([CHAMBER_ROOM_ID, HUB_ROOM_ID]);

export function dayNightStateForRoom(roomId: string): DayNightState | null | undefined {
  const own = hallSky(normalizeRoomId(roomId), Date.now());
  if (own) return own;
  return DAY_NIGHT_ROOM_IDS.has(normalizeRoomId(roomId)) ? currentDayNightState() : undefined;
}

/** What each online player already got credit for, so the check below rarely touches the disk. */
const seasonalNoted = new Set<string>();

/** Achievements for being somewhere at the right time: Christmas, New Year fireworks, night. */
function noteSeasonalPresence(conn: ClientConn, roomId: string): void {
  if (!HOLIDAY_ROOM_IDS.has(roomId) || conn.streamObserver) return;
  const address = conn.player.address;
  if (!isAchievementEligibleWallet(address)) return;
  const onUnlock = achievementUnlockHandlerForAddress(address);
  const once = (what: string, record: () => void): void => {
    const key = `${what}:${compactAddress(address)}`;
    if (seasonalNoted.has(key)) return;
    if (seasonalNoted.size > 20_000) seasonalNoted.clear();
    seasonalNoted.add(key);
    record();
  };
  const holiday = currentHolidayState();
  if (holiday?.theme === "christmas") {
    const place = roomId === HUB_ROOM_ID ? "commons" : "hub";
    once(`snow-${place}`, () => recordChristmasVisit(address, place, onUnlock));
  }
  if (holiday?.fireworks) once("fireworks", () => fireAchievementEvent(address, "new_year_fireworks", onUnlock));
  if (roomId === CHAMBER_ROOM_ID && isNight(currentDayNightState())) {
    once("night", () => fireAchievementEvent(address, "hub_at_night", onUnlock));
  }
}

const SEASONAL_PRESENCE_MS = 5_000;
let seasonalPresenceAt = 0;

/** For players who were already in the room when night fell or the season began. */
function tickSeasonalPresence(now: number): void {
  if (now - seasonalPresenceAt < SEASONAL_PRESENCE_MS) return;
  seasonalPresenceAt = now;
  for (const roomId of HOLIDAY_ROOM_IDS) {
    for (const c of rooms.get(roomId)?.values() ?? []) noteSeasonalPresence(c, roomId);
  }
}

/** After an admin changes it. Otherwise clients keep time by themselves from the welcome. */
export function syncDayNightState(): void {
  const dayNight = currentDayNightState();
  for (const roomId of DAY_NIGHT_ROOM_IDS) {
    const msg: OutMsg = { type: "dayNightState", dayNight };
    roomRecorder.message(roomId, msg);
    for (const c of rooms.get(roomId)?.values() ?? []) wsSafeSend(c.ws, msg);
  }
}

/** Live Shop / The Shaper flags after an admin runtime toggle (no reconnect). */
export function broadcastShopAccessState(): void {
  for (const room of rooms.values()) {
    for (const c of room.values()) {
      wsSafeSend(c.ws, { type: "shopAccess", ...shopAccessWire(c.player.address) } satisfies OutMsg);
    }
  }
}

function countRealPlayersInRoom(roomId: string): number {
  const r = rooms.get(roomId);
  if (!r) return 0;
  let n = 0;
  for (const c of r.values()) {
    if (c.streamObserver) continue;
    if (c.adminInvisible) continue;
    if (!c.displayName.startsWith("[NPC] ")) n += 1;
  }
  return n;
}

/** Live non-NPC client count (HTTP profile, admin tools). */
export function getLiveRealPlayerCountInRoom(roomIdRaw: string): number {
  return countRealPlayersInRoom(normalizeRoomId(roomIdRaw));
}

/** Unified 6-char join codes (wallet rooms + Play Spaces) are case-insensitive. */
function normalizeJoinRoomId(raw: string): string {
  const t = String(raw).trim().replace(/\s+/g, "");
  if (isJoinCode(t)) return walletRoomIdFromJoinCode(t);
  return normalizeRoomId(raw);
}

/** Resolve join target; legacy 8-char Play Space slugs stay case-sensitive. */
function resolveJoinRoomTarget(raw: string, address: string): string {
  const trimmed = String(raw).trim().replace(/\s+/g, "");
  if (!trimmed) return "";
  const galleryTarget = resolveCosmeticGalleryJoinCode(trimmed, address);
  if (galleryTarget) return galleryTarget;
  const normalized = normalizeRoomId(trimmed);
  if (isInviteLobbyRoomId(normalized)) return normalized;

  if (isLegacyPlaySpaceSlug(trimmed)) {
    const invite = getInviteBySlug(trimmed);
    if (invite?.phase === "open" && hasRoom(invite.lobbyRoomId)) {
      return invite.lobbyRoomId;
    }
  }

  if (isJoinCode(trimmed)) {
    const walletId = walletRoomIdFromJoinCode(trimmed);
    if (hasRoom(walletId)) return walletId;
    const code = normalizeJoinCode(trimmed);
    const invite = getInviteBySlug(code);
    if (invite?.phase === "open" && hasRoom(invite.lobbyRoomId)) {
      return invite.lobbyRoomId;
    }
    return walletId;
  }

  if (hasRoom(normalized)) return normalized;
  const invite = getInviteBySlug(trimmed);
  if (invite?.phase === "open" && hasRoom(invite.lobbyRoomId)) {
    return invite.lobbyRoomId;
  }
  const lower = normalizeRoomId(trimmed.toLowerCase());
  if (hasRoom(lower)) return lower;
  return normalized;
}

function roomCatalogMessage(forAddress: string): Extract<OutMsg, { type: "roomCatalog" }> {
  const viewer = compactAddress(forAddress);
  const admin = isAdmin(forAddress);
  // guests: they only ever see the one room they can be in.
  const defs = listRoomDefinitions().filter((d) => !isArcadeGuest(forAddress) || isArcadeRoomId(d.id));
  const catalogRooms: Array<{
    id: string;
    displayName: string;
    ownerAddress: string | null;
    playerCount: number;
    isPublic: boolean;
    isBuiltin: boolean;
    isOfficial: boolean;
    canEdit: boolean;
    isDeleted?: boolean;
    canDelete?: boolean;
    canRestore?: boolean;
    backgroundHueDeg?: number | null;
    backgroundNeutral?: RoomBackgroundNeutral | null;
    buildScore: number;
    thumbsUpCount: number;
    viewerThumbedUp: boolean;
    likesSeen?: { count: number; agoMs?: number };
  }> = [];
  for (const d of defs) {
    if (tutorialRoomHiddenFromCatalog(d.id)) {
      if (!admin || !isTutorialRuntimeRoomId(d.id)) continue;
    }
    // wilds: teleporter-only; admins still get it for the teleporter destination picker
    if (isWildsRoomId(d.id) && !admin) continue;
    if (isClosedRoom(d.id, forAddress)) continue;
    if (d.isBuiltin) {
      if (!d.isPublic && !admin) {
        continue;
      }
      const builtinBg = getBuiltinRoomBackgroundState(d.id);
      const social = roomCatalogSocialFields(d.id, viewer, null, d.isPublic);
      catalogRooms.push({
        id: d.id,
        displayName: d.displayName,
        ownerAddress: null,
        playerCount: d.id === ARCADE_ROOM_ID ? ARCADE_ROOM_IDS.reduce((n, id) => n + countRealPlayersInRoom(id), 0) : countRealPlayersInRoom(d.id),
        isPublic: d.isPublic,
        isBuiltin: true,
        isOfficial: false,
        canEdit: admin,
        isDeleted: false,
        canDelete: false,
        canRestore: false,
        backgroundHueDeg: builtinBg.hueDeg,
        backgroundNeutral: builtinBg.neutral,
        ...social,
      });
      continue;
    }
    if (!d.isPublic) {
      const ownerC = d.ownerAddress ? compactAddress(d.ownerAddress) : "";
      if (!admin && viewer !== ownerC) continue;
    }
    const canEdit =
      admin ||
      (!!d.ownerAddress && compactAddress(d.ownerAddress) === viewer);
    const canDelete =
      admin ||
      (!!d.ownerAddress && compactAddress(d.ownerAddress) === viewer);
    const social = roomCatalogSocialFields(
      d.id,
      viewer,
      d.ownerAddress,
      d.isPublic
    );
    catalogRooms.push({
      id: d.id,
      displayName: d.displayName,
      ownerAddress: d.ownerAddress,
      playerCount: countRealPlayersInRoom(d.id),
      isPublic: d.isPublic,
      isBuiltin: false,
      isOfficial: Boolean(d.isOfficial),
      canEdit,
      isDeleted: false,
      canDelete,
      canRestore: false,
      backgroundHueDeg:
        d.backgroundHueDeg === undefined ? null : d.backgroundHueDeg,
      backgroundNeutral:
        d.backgroundNeutral === undefined ? null : d.backgroundNeutral,
      ...social,
    });
  }
  if (admin) {
    for (const d of listDeletedRoomDefinitions()) {
      const social = roomCatalogSocialFields(
        d.id,
        viewer,
        d.ownerAddress,
        d.isPublic
      );
      catalogRooms.push({
        id: d.id,
        displayName: d.displayName,
        ownerAddress: d.ownerAddress,
        playerCount: countRealPlayersInRoom(d.id),
        isPublic: d.isPublic,
        isBuiltin: false,
        isOfficial: Boolean(d.isOfficial),
        canEdit: false,
        isDeleted: true,
        canDelete: false,
        canRestore: true,
        backgroundHueDeg:
          d.backgroundHueDeg === undefined ? null : d.backgroundHueDeg,
        backgroundNeutral:
          d.backgroundNeutral === undefined ? null : d.backgroundNeutral,
        ...social,
      });
    }
  }
  return { type: "roomCatalog", rooms: catalogRooms };
}

function broadcastRoomCatalogToAll(): void {
  atlasNow?.catalogChanged();
  for (const room of rooms.values()) {
    for (const c of room.values()) {
      if (c.ws.readyState === 1) {
        wsSafeSend(c.ws, roomCatalogMessage(c.address));
      }
    }
  }
}

const ROOM_CATALOG_PAUSE_MS = 1000;
let roomCatalogTimer: ReturnType<typeof setTimeout> | null = null;

/** For likes: everybody gets the whole list, so however many come within a second make one. */
function broadcastRoomCatalogSoon(): void {
  if (roomCatalogTimer) return;
  roomCatalogTimer = setTimeout(() => {
    roomCatalogTimer = null;
    broadcastRoomCatalogToAll();
  }, ROOM_CATALOG_PAUSE_MS);
  roomCatalogTimer.unref();
}

function sendRoomCatalog(ws: WebSocket, address: string): void {
  wsSafeSend(ws, roomCatalogMessage(address));
}

/** atlas: every change of a room is saved through here, so the map knows where somebody built. */
function scheduleRoomSave(roomId: string, reason: Parameters<typeof persistRoomSave>[1]): void {
  persistRoomSave(roomId, reason);
  // Rooms are saved while this module loads too, before the data file may be opened.
  if (atlasNow && getConnectedModeSetting("atlasMode") !== "off") atlasNow.roomSaved(normalizeRoomId(roomId), reason);
}

function atlas(): Atlas {
  return (atlasNow ??= new Atlas(connectedDb(), {
    now: Date.now,
    open: (address) => featureOpen("atlas", address),
    rooms: atlasRooms,
    isListed: (roomId) => listRoomDefinitions().some((d) => d.id === roomId && atlasLists(d)),
    mayFind: (roomId, address) => !isClosedLand(roomId, address) && !isClosedHall(roomId, address),
    exists: hasRoom,
    linksFrom: atlasLinks,
    players: countRealPlayersInRoom,
    activities: atlasActivities,
    wasIn: (address, roomId) => countAchievementSeenWithPrefix(address, explorationRoomSeenKey(roomId)) > 0,
    whereIs: (address) => {
      const roomId = findPlayerRoom(address);
      const c = roomId && rooms.get(roomId)?.get(address);
      return c ? { roomId: normalizeRoomId(roomId), session: c.ws } : null;
    },
    send: (address, msg) => {
      const roomId = findPlayerRoom(address);
      const c = roomId && rooms.get(roomId)?.get(address);
      if (c) wsSafeSend(c.ws, msg);
    },
  }));
}

/**
 * Rooms for the map: what the room list shows to somebody who owns nothing, for admins too, plus the
 * Hub and the Commons, which everyone passes through (the same rule as `onlineRoomAccess`).
 */
function atlasLists(d: RoomDefinition): boolean {
  if (d.id === CHAMBER_ROOM_ID || d.id === HUB_ROOM_ID) return true;
  return (
    d.isPublic &&
    !tutorialRoomHiddenFromCatalog(d.id) &&
    !isWildsRoomId(d.id) &&
    !isOverspaceRoomId(d.id) &&
    !isClosedPublicRoomsHall(d.id)
  );
}

function atlasRooms(): AtlasSource[] {
  const order = { core: 0, official: 1, player: 2 };
  const defs = listRoomDefinitions().filter(atlasLists);
  const owners = getEffectivePlayerDisplayNames(defs.map((d) => d.ownerAddress ?? ""));
  return defs
    .map((d, i): AtlasSource => {
      const bg = d.isBuiltin ? getBuiltinRoomBackgroundState(d.id) : getDynamicRoomBackgroundState(d.id);
      return {
        id: d.id,
        name: d.displayName.trim(),
        kind: d.isBuiltin ? "core" : d.isOfficial ? "official" : "player",
        ownerAddress: d.isOfficial ? null : d.ownerAddress,
        ownerName: d.isOfficial ? "" : owners[i]!,
        width: d.bounds.maxX - d.bounds.minX + 1,
        depth: d.bounds.maxZ - d.bounds.minZ + 1,
        hueDeg: bg.hueDeg,
        neutral: bg.neutral,
        likes: getRoomThumbsUpCount(d.id),
        preview: d.isPublic,
      };
    })
    .sort((a, b) => order[a.kind] - order[b.kind] || b.likes - a.likes || (a.id < b.id ? -1 : 1));
}

/** Rooms you can walk to from here. The hall of public rooms leads to all of them, which says nothing. */
function* atlasLinks(roomId: string): Generator<string> {
  for (const door of getDoorsForRoom(roomId)) yield normalizeRoomId(door.targetRoomId);
  if (roomId === PUBLIC_DIRECTORY_ROOM_ID) return;
  for (const { teleporter } of roomPlaced.get(roomId)?.values() ?? []) {
    if (teleporter && "targetRoomId" in teleporter) yield normalizeRoomId(teleporter.targetRoomId);
  }
}

/** Games in a room that anybody who walks in can see. Personal invitations are not among them. */
function atlasActivities(roomId: string): AtlasActivity[] {
  const out: AtlasActivity[] = [];
  const add = (a: AtlasActivity): void => {
    const same = out.find((o) => o.kind === a.kind && o.phase === a.phase && o.titles?.en === a.titles?.en);
    if (same) same.players += a.players;
    else out.push(a);
  };
  const tag = getMosquitoTag(roomId);
  if (tag.phase === "calling" || tag.phase === "countdown" || tag.phase === "playing") {
    const players = [...(rooms.get(roomId)?.keys() ?? [])].filter((a) => isPlayerInTag(tag, a)).length;
    add({ kind: "tag", phase: tag.phase === "calling" ? "open" : "live", players });
  }
  for (const _match of worldcupPortalsForRoom(roomId)) add({ kind: "soccer", phase: "live", players: 2 });
  // One map for all: experiences are on it once they are open to everybody.
  const experience = getConnectedModeSetting("coursesMode") === "on" ? courses.activity(roomId) : null;
  if (experience) add({ kind: "event", phase: experience.phase, players: experience.players, titles: { en: experience.name } });
  for (const msg of communityGames.recording(roomId)) {
    if (msg.type !== "addonRoom") continue;
    const known = communityGames.list(roomId);
    for (const g of msg.games) {
      const addon = known.find((a) => a.id === g.addonId);
      if (!addon || g.phase === "result") continue;
      add({
        kind: "community",
        phase: g.phase === "inviting" ? "open" : "live",
        players: g.players.length,
        icon: addon.icon,
        titles: addon.titles,
      });
    }
  }
  if (roomId === CANVAS_ROOM_ID && canvasTimerActive) add({ kind: "maze", phase: "live", players: countRealPlayersInRoom(roomId) });
  const gold = goldRooms?.publicView();
  if (gold?.roomId === roomId) add({ kind: "gold", phase: gold.phase === "soon" ? "open" : "live", players: gold.players });
  return out;
}

/** Re-send the room catalog to every connected client (e.g. after admin edits a room). */
export function broadcastRoomCatalogRefresh(): void {
  broadcastRoomCatalogToAll();
}

export type RoomLayoutSnapshot = {
  roomId: string;
  displayName: string;
  isBuiltin: boolean;
  roomBounds: RoomBounds;
  doors: Array<{
    x: number;
    z: number;
    targetRoomId: string;
    spawnX: number;
    spawnZ: number;
  }>;
  placeRadiusBlocks: number;
  /** When true, this is a huge spatial room (e.g. Pixel); heavy tile lists are omitted. */
  spatial: boolean;
  obstacles: ObstacleTile[];
  extraFloorTiles: ExtraFloorTile[];
  baseFloorColorTiles: ExtraFloorTile[];
  removedBaseFloorTiles: ExtraFloorTile[];
  /** Soft-blocked floor (ADR 0011). */
  noWalkFloorTiles: ExtraFloorTile[];
  signboards: Array<{
    id: string;
    x: number;
    z: number;
    message: string;
    createdBy: string;
    createdAt: number;
  }>;
  attentionMarkers: AttentionMarker[];
  billboards: ReturnType<typeof billboardToWire>[];
  voxelTexts: ReturnType<typeof getVoxelTextsForRoom>;
  roomBackgroundHueDeg: number | null;
  roomBackgroundNeutral: RoomBackgroundNeutral | null;
  joinSpawn: { x: number; z: number; customized: boolean };
};

/**
 * Full, non-spatial room layout for offscreen rendering (admin preview).
 * Mirrors the `welcome` geometry payload but with no player/connection context.
 * For huge spatial rooms (Pixel), heavy floor lists are omitted (`spatial: true`)
 * since a 2D raster (`/pixels.png`) is the appropriate preview.
 */
export function getRoomLayoutSnapshot(roomIdRaw: string): RoomLayoutSnapshot | null {
  const roomId = normalizeRoomId(roomIdRaw);
  if (roomId === PUBLIC_DIRECTORY_ROOM_ID) syncPublicDirectoryRoom();
  if (isTutorialRuntimeRoomId(roomId) || isTutorialStagingRoomId(roomId)) {
    ensureTutorialRoomLayout(roomId);
  }
  const defs = listRoomDefinitions();
  const def =
    defs.find((d) => d.id === roomId) ??
    listDeletedRoomDefinitions().find((d) => d.id === roomId);
  if (!def) return null;
  ensureShaperAtelierLayout(roomId);
  ensureHallLayout(roomId);
  const rb = getRoomBaseBounds(roomId);
  const doors = getDoorsForRoom(roomId).map((d) => ({
    x: d.x,
    z: d.z,
    targetRoomId: normalizeRoomId(d.targetRoomId),
    spawnX: d.spawnX,
    spawnZ: d.spawnZ,
  }));
  const spatial = roomUsesSpatialInterest(rb);
  const bgState = backgroundOf(roomId);
  const signboards = getSignboardsForRoom(roomId).map((s) => ({
    id: s.id,
    x: s.x,
    z: s.z,
    message: s.message,
    createdBy: s.createdBy,
    createdAt: s.createdAt,
  }));
  return {
    roomId,
    displayName: def.displayName,
    isBuiltin: def.isBuiltin,
    roomBounds: rb,
    doors,
    placeRadiusBlocks: PLACE_RADIUS_BLOCKS,
    spatial,
    obstacles: obstaclesToList(roomId),
    extraFloorTiles: spatial ? [] : extraFloorToList(roomId),
    baseFloorColorTiles: spatial ? [] : baseFloorColorToList(roomId),
    removedBaseFloorTiles: spatial ? [] : removedBaseFloorToList(roomId),
    noWalkFloorTiles: spatial ? [] : listRoomNoWalkFloor(roomId),
    signboards,
    attentionMarkers: listRoomAttentionMarkers(roomId),
    billboards: getBillboardsForRoom(roomId).map(billboardToWire),
    voxelTexts: getVoxelTextsForRoom(roomId),
    roomBackgroundHueDeg: bgState.hueDeg,
    roomBackgroundNeutral: bgState.neutral,
    joinSpawn: joinSpawnBroadcastPayload(roomId),
  };
}

/** Top-down floor colors for a room (base + extra), for a 2D raster thumbnail. */
export function getRoomFloorColorMapForThumbnail(roomIdRaw: string): {
  bounds: RoomBounds;
  colorAt: (x: number, z: number) => number | null;
} | null {
  const roomId = normalizeRoomId(roomIdRaw);
  const defs = listRoomDefinitions();
  const def =
    defs.find((d) => d.id === roomId) ??
    listDeletedRoomDefinitions().find((d) => d.id === roomId);
  if (!def) return null;
  // Player rooms can be built outward, so show the floor their owners added too.
  const bounds = isPlayerCreatedRoom(roomId)
    ? walkBounds(roomId)
    : getRoomBaseBounds(roomId);
  const baseColors = roomBaseFloorColors.get(roomId);
  const extraColors = roomExtraFloor.get(roomId);
  const removed = roomBaseFloorRemoved.get(roomId);
  const isPixel = roomId === PIXEL_ROOM_ID;
  /** Matches client `TERRAIN_TILE_CORE_COLOR` for un-painted base tiles. */
  const CORE_FLOOR_COLOR_RGB = 0x2d3340;
  return {
    bounds,
    colorAt: (x: number, z: number): number | null => {
      const key = `${x},${z}`;
      const extra = extraColors?.get(key);
      if (extra !== undefined) return extra;
      if (removed?.has(key)) return null;
      if (!isBaseTile(x, z, roomId)) return null;
      const base = baseColors?.get(key);
      if (base !== undefined) return base;
      return isPixel ? pixelImplicitFloorColorRgb(x, z) : CORE_FLOOR_COLOR_RGB;
    },
  };
}

export type { OnlineRealPlayer };

/** Real players currently in a room (no stream observers, hidden admins, or NPCs). Guests of the Arcade are counted on their own ({@link guestCounts}): there can be more of them than of everybody else. */
export function listOnlineRealPlayers(): OnlineRealPlayer[] {
  const out: OnlineRealPlayer[] = [];
  for (const [roomId, room] of rooms) {
    for (const c of room.values()) {
      if (c.streamObserver) continue;
      if (c.adminInvisible) continue;
      if (c.displayName.startsWith("[NPC] ") || isArcadeGuest(c.address)) continue;
      out.push({
        address: c.address,
        displayName: c.displayName,
        roomId,
        nimiqPay: c.sessionNimiqPay === true || c.player.nimiqPay === true,
      });
    }
  }
  return out;
}

/** Visits going on right now, by Event Log session id. */
export function connectedSessionIds(): Set<string> {
  const out = new Set<string>();
  for (const room of rooms.values()) for (const c of room.values()) out.add(c.sessionId);
  return out;
}

/**
 * What a viewer may learn about, and do with, the room another player is in.
 * Private rooms stay unnamed, and no room id is ever sent: a private room's id is its join code.
 */
function onlineRoomAccess(
  roomIdRaw: string,
  viewer: string
): OnlineRoomAccess {
  const roomId = normalizeRoomId(roomIdRaw);
  const wallet = !viewer.startsWith("guest:");
  if (isCosmeticGalleryRoom(roomId)) {
    const open = wallet && canEnterShaper(viewer);
    return { roomName: open ? "The Shaper" : null, canJoin: open };
  }
  if (isInviteLobbyRoomId(roomId) || worldcupIsMatchPitch(roomId) || isGameWorldRoomId(roomId)) {
    return { roomName: null, canJoin: false };
  }
  const def = listRoomDefinitions().find((d) => d.id === roomId);
  if (!def) return { roomName: null, canJoin: false };
  const { displayName: roomName } = def;
  // The Hub and the Commons are where everyone starts, also when they are kept out of the room list.
  const open = roomId === CHAMBER_ROOM_ID || roomId === HUB_ROOM_ID || isWildsRoomId(roomId);
  if (!open && !canPreviewRoomLayout(roomId, viewer)) {
    return { roomName: null, canJoin: false };
  }
  return { roomName, canJoin: wallet && !isEarnedEntryRoom(roomId) };
}

/** friends: where this wallet plays, not where it watches a stream. */
function playingConn(wallet: string): ClientConn | null {
  for (const room of rooms.values()) {
    for (const c of room.values()) {
      if (!c.streamObserver && compactAddress(c.address) === wallet) return c;
    }
  }
  return null;
}

/** friends: lists, requests and parties (`connected/friends.ts`). */
const friends = createFriendsService({
  open: (wallet) => featureOpen("friends", wallet),
  online: listOnlineRealPlayers,
  nameOf: getEffectivePlayerDisplayName,
  publicRoomName(roomIdRaw, viewer) {
    const roomId = normalizeRoomId(roomIdRaw);
    const { roomName, canJoin } = onlineRoomAccess(roomId, viewer);
    // The Online menu also opens private rooms to their owner and to admins. A party never does.
    const isPublic =
      roomId === CHAMBER_ROOM_ID ||
      roomId === HUB_ROOM_ID ||
      isWildsRoomId(roomId) ||
      isCosmeticGalleryRoom(roomId) ||
      listRoomDefinitions().find((d) => d.id === roomId)?.isPublic === true;
    return canJoin && isPublic ? roomName : null;
  },
  connected: (wallet) => playingConn(wallet) !== null,
  blocked: hasBlockedEvenAway,
  gameOf: (wallet, viewer) => hall.gameOf(viewer, wallet),
  send(wallet, msg) {
    const c = playingConn(wallet);
    if (c) wsSafeSend(c.ws, msg);
  },
});
setInterval(() => friends.sweep(), 5000).unref();

/** A switch for friends, homes, experiences or the World map was changed: everybody here gets or loses them now. */
export function connectedFeaturesChanged(): void {
  courses.accessChanged();
  hall.accessChanged();
  arcadeAccessChanged();
  const [arcade] = arcadesLaid;
  if (arcade && arcadeExists()) layArcade(arcade);
  for (const { id } of HALL_GAMES) communityGames.boardChanged(hallBannerId(id));
  homes.accessChanged();
  friends.accessChanged();
  atlas().accessChanged();
  for (const [roomId, room] of rooms) {
    for (const c of [...room.values()]) {
      if (c.streamObserver) continue;
      wsSafeSend(c.ws, featuresFor(c.address));
      atlas().entered(c.address, normalizeRoomId(roomId));
      if (!isGameWorldRoomId(roomId)) homes.entered(c.address, normalizeRoomId(roomId), isHallRunRoomId(roomId));
      if (!courses.isPlaying(c.address)) courses.arrive(c.address, roomId);
      hall.arrive(c.address, roomId);
      friends.refresh(c.address);
    }
  }
  // The Experience Hall is in the list of rooms while it is open.
  broadcastRoomCatalogToAll();
}

/**
 * `usual`, or the nearest free tile if a player stands there. Only for a room's usual arrival tile,
 * never for a door, a teleporter or a saved place. Games and lessons keep their one start.
 */
function arrivalSpot(
  roomId: string,
  visitor: string,
  usual: { x: number; z: number }
): { x: number; z: number } {
  const id = normalizeRoomId(roomId);
  const meetingPlace =
    id === CHAMBER_ROOM_ID ||
    id === HUB_ROOM_ID ||
    id === PUBLIC_DIRECTORY_ROOM_ID ||
    id === EXPERIENCE_HALL_ROOM_ID ||
    isArcadeRoomId(id) ||
    isInviteLobbyRoomId(id) ||
    (isPlayerCreatedRoom(id) && !isLandRoomId(id));
  if (!meetingPlace) return usual;
  const now = Date.now();
  const placed = placedMap(id);
  const taken = new Set<string>();
  for (const c of rooms.get(id)?.values() ?? []) {
    if (c.address === visitor || c.streamObserver || c.adminInvisible) continue;
    const at = playerPoseNow(c, now, id, placed);
    const t = snapToTile(at.x, at.z);
    taken.add(tileKey(t.x, t.z));
  }
  if (taken.size === 0) return usual;
  const doors = new Set(getDoorsForRoom(id).map((d) => tileKey(d.x, d.z)));
  for (const p of worldcupPortalsForRoom(id)) doors.add(tileKey(p.x, p.z));
  return pickArrivalTile(
    usual,
    (x, z) =>
      isWalkableForRoom(id, x, z) &&
      !doors.has(tileKey(x, z)) &&
      !getPlacedAtLevel(placed, x, z, 0) &&
      !getPlacedAtLevel(placed, x, z, 1) &&
      !getPlacedAtLevel(placed, x, z, 2),
    (x, z) => taken.has(tileKey(x, z))
  );
}

/** Next to `target`, or where visitors normally arrive if there is no way to walk there. */
function followSpawn(
  roomId: string,
  visitor: string,
  target: { x: number; z: number }
): { x: number; z: number } {
  const usual = resolveStandardJoinSpawn(roomId);
  // wilds: always from the start of the zone, so a visit can't skip the barriers
  if (isWildsRoomId(roomId)) return usual;
  const placed = placedMap(roomId);
  const extra = extraFloorMap(roomId);
  const removed = baseRemovedReadonly(roomId);
  const noWalk = noWalkReadonly(roomId);
  const wallet = compactAddress(visitor);
  const now = Date.now();
  return (
    pickFollowLanding({
      target: snapToTile(target.x, target.z),
      entrance: snapToTile(usual.x, usual.z),
      canWalk: (x, z) =>
        floorWalkableTerrainForMover(x, z, placed, extra, roomId, removed, wallet, now, noWalk),
      isClear: (x, z) => !tileHasPlacedBlocks(placed, x, z),
    }) ?? usual
  );
}

export function countOnlineRealPlayers(): number {
  let total = 0;
  for (const room of rooms.values()) {
    for (const c of room.values()) {
      if (c.streamObserver) continue;
      if (c.adminInvisible) continue;
      if (!c.displayName.startsWith("[NPC] ") && !isArcadeGuest(c.address)) total += 1;
    }
  }
  return total;
}

function broadcastOnlineCount(): void {
  broadcastAll({ type: "onlineCount", count: countOnlineRealPlayers(), guests: guestCounts().all });
}

/** Synthetic id (for client identicons); not a real wallet. */
function fakePlayerAddress(roomId: string, index: number): string {
  const rid = normalizeRoomId(roomId).replace(/[^a-zA-Z0-9]/g, "").slice(0, 8);
  const r = (rid + "xxxxxxxx").slice(0, 8);
  const idx = String(index).padStart(2, "0");
  return `NQ07${r}${idx}FAKENPC000000000000`.slice(0, 36);
}

function pickRandomWalkableTile(
  roomId: string,
  rng: () => number
): { x: number; z: number } | null {
  const wb = walkBounds(roomId);
  for (let a = 0; a < 80; a++) {
    const x = Math.floor(wb.minX + rng() * (wb.maxX - wb.minX + 1));
    const z = Math.floor(wb.minZ + rng() * (wb.maxZ - wb.minZ + 1));
    if (isWalkableForRoom(roomId, x, z)) return { x, z };
  }
  for (let x = wb.minX; x <= wb.maxX; x++) {
    for (let z = wb.minZ; z <= wb.maxZ; z++) {
      if (isWalkableForRoom(roomId, x, z)) return { x, z };
    }
  }
  return null;
}

function clearWanderers(roomId: string): void {
  const group = wanderers.get(roomId);
  if (!group) return;
  wanderers.delete(roomId);
  if (!rooms.get(roomId)?.size) return;
  for (const { player } of group.bots) {
    broadcast(roomId, { type: "playerLeft", address: player.address });
  }
}

/** Called before a welcome and on occupied ticks so live visibility changes
 * apply to existing visitors as well as new arrivals. */
function syncWanderers(roomId: string, now: number): NpcGroup | undefined {
  const count = allowsWanderers(roomId) ? allowedBots(roomId, FAKE_PLAYER_COUNT) : 0;
  if (!count) {
    clearWanderers(roomId);
    return;
  }
  let group = wanderers.get(roomId);
  if (!group) {
    const seed = Array.from(roomId).reduce((n, c) => Math.imul(n, 31) + c.charCodeAt(0), 0);
    group = {
      bots: [],
      rng: mulberry32(seed),
      retryAt: 0,
      canStand: (x, z) => floorWalkableTerrain(
        x, z, placedMap(roomId), extraFloorMap(roomId), roomId,
        baseRemovedReadonly(roomId), noWalkReadonly(roomId)
      ),
    };
    wanderers.set(roomId, group);
  }
  const { bots, rng, canStand } = group;
  for (const { player } of bots.splice(count)) {
    broadcast(roomId, { type: "playerLeft", address: player.address });
  }
  if (bots.length >= count || now < group.retryAt) return group;
  const usedNames = new Set(bots.map(b => npcDisplayNameBase(b.player.displayName)));
  const bounds = getRoomBaseBounds(roomId);
  while (bots.length < count) {
    const spawn = pickNpcSpawn(bounds, canStand, rng);
    if (!spawn) {
      group.retryAt = now + NPC_REST_MS;
      break;
    }
    const name = pickGuestDisplayName(rng, usedNames);
    usedNames.add(name);
    const player: PlayerState = {
      address: fakePlayerAddress(roomId, bots.length),
      displayName: formatNpcDisplayName(name),
      ...spawn, y: 0, vx: 0, vz: 0,
    };
    bots.push({
      player, origin: spawn, path: [],
      idleUntil: now + Math.floor((bots.length + rng()) * NPC_REST_MS / FAKE_PLAYER_COUNT),
      nextChatTime: now + getRandomNpcChatDelay(rng),
    });
    broadcast(roomId, { type: "playerJoined", player: { ...player } });
  }
  return group;
}

/** Every bot this room can have, whatever the limit: a running bot script, or else its own wanderers. */
function roomBotTotal(roomId: string): number {
  return runningBotScript(roomId)?.total ?? (allowsWanderers(roomId) ? FAKE_PLAYER_COUNT : 0);
}

function roomBotsMsg(roomId: string): OutMsg {
  const total = roomBotTotal(roomId);
  return {
    type: "adminBots",
    roomId,
    total,
    count: allowedBots(roomId, total),
    here: runningBotScript(roomId)?.here ?? wanderers.get(roomId)?.bots.length ?? 0,
  };
}

function tickWanderers(roomId: string, now: number, dt: number): boolean {
  const group = syncWanderers(roomId, now);
  if (!group) return false;
  const { bots, rng, canStand } = group;
  let moved = false;
  let planned = false;
  for (const bot of bots) {
    if (now >= bot.nextChatTime) {
      broadcast(roomId, {
        type: "chat", from: bot.player.displayName, fromAddress: bot.player.address,
        text: getRandomNpcMessage(rng), at: now, bubbleOnly: true,
      });
      bot.nextChatTime = now + getRandomNpcChatDelay(rng);
    }
    if (!bot.path.length) {
      if (planned || now < bot.idleUntil) continue;
      planned = true;
      bot.path = planWander(bot.origin, canStand, rng);
      if (!bot.path.length) bot.idleUntil = now + NPC_REST_MS;
    }
    if (advanceWanderer(bot, now, dt, NPC_MOVE_SPEED, canStand)) moved = true;
  }
  return moved;
}

function formatTerrainPathWaypoint(w: { x: number; z: number; layer: 0 | 1 }): string {
  return `${w.x},${w.z} L${w.layer}`;
}

function logMovementDebug(phase: string, data: Record<string, unknown>): void {
  if (!DEBUG_MOVEMENT) return;
  console.log(`[movement] ${phase}`, data);
}

function maybeBroadcastMoveOrder(
  roomId: string,
  address: string,
  conn: ClientConn
): void {
  if (
    !shouldEmitMoveOrder({
      enabled: MOVE_ORDER_BROADCAST,
      pathQueueLength: conn.pathQueue.length,
    })
  ) {
    return;
  }
  const msg = buildInFlightMoveOrder({
    address,
    pathMove: conn.pathMove,
    pathQueueLength: conn.pathQueue.length,
    walkId: conn.walkId,
    serverNowMs: Date.now(),
  });
  if (!msg) return;
  broadcast(roomId, msg);
  conn.moveOrderDupPending = true;
  conn.moveAbortDup = null;
  conn.lastPoseHeartbeatAtMs = Date.now();
}

function collectInFlightMoveOrders(
  roomId: string,
  viewerAddress: string
): NonNullable<Extract<OutMsg, { type: "welcome" }>["moveOrders"]> {
  if (!MOVE_ORDER_BROADCAST) return [];
  const viewerIsAdmin = isAdmin(viewerAddress);
  const now = Date.now();
  const out: NonNullable<Extract<OutMsg, { type: "welcome" }>["moveOrders"]> =
    [];
  for (const c of roomOf(roomId).values()) {
    if (c.streamObserver) continue;
    if (
      !playerVisibleToViewer(
        { isGameAdmin: viewerIsAdmin },
        { adminInvisible: Boolean(c.adminInvisible) }
      )
    ) {
      continue;
    }
    const msg = buildInFlightMoveOrder({
      address: c.address,
      pathMove: c.pathMove,
      pathQueueLength: c.pathQueue.length,
      walkId: c.walkId,
      serverNowMs: now,
    });
    if (msg) out.push(msg);
  }
  return out;
}

function maybeDuplicatePendingMoveOrders(
  roomId: string,
  room: Map<string, ClientConn>,
  nowMs: number
): void {
  if (!MOVE_ORDER_BROADCAST) return;
  for (const c of room.values()) {
    if (c.moveAbortDup) {
      broadcast(roomId, c.moveAbortDup);
      c.moveAbortDup = null;
    }
    if (
      !shouldDuplicateInFlightMoveOrder({
        enabled: MOVE_ORDER_BROADCAST,
        dupPending: c.moveOrderDupPending,
        pathQueueLength: c.pathQueue.length,
      })
    ) {
      c.moveOrderDupPending = false;
      continue;
    }
    const msg = buildInFlightMoveOrder({
      address: c.address,
      pathMove: c.pathMove,
      pathQueueLength: c.pathQueue.length,
      walkId: c.walkId,
      serverNowMs: nowMs,
    });
    if (msg) broadcast(roomId, msg);
    c.moveOrderDupPending = false;
  }
}

function maybeBroadcastPoseHeartbeat(
  roomId: string,
  room: Map<string, ClientConn>,
  nowMs: number,
  placed: ReadonlyMap<string, PlacedProps>
): void {
  if (!MOVE_ORDER_BROADCAST) return;
  const isFieldFreeMove = worldcupIsFieldLikeRoom(roomId);
  const players = [];
  for (const c of room.values()) {
    if (c.streamObserver) continue;
    const state = heartbeatWalkingState({
      pathQueueLength: c.pathQueue.length,
      pathDrainedAtMs: c.pathDrainedAtMs,
      nowMs,
      isFieldFreeMove,
    });
    if (!state.include) continue;
    if (
      !heartbeatDue({
        nowMs,
        lastHeartbeatAtMs: c.lastPoseHeartbeatAtMs,
      })
    ) {
      continue;
    }
    const pose = playerPoseNow(c, nowMs, roomId, placed);
    players.push(
      buildPoseHeartbeatPlayer({
        address: c.address,
        pose,
        walkId: c.walkId,
        walking: state.walking,
        serverNowMs: nowMs,
      })
    );
    c.lastPoseHeartbeatAtMs = nowMs;
  }
  const msg = buildPoseHeartbeatOutMsg(players);
  if (msg) broadcast(roomId, msg);
}

function maybeBroadcastMoveAbort(
  roomId: string,
  address: string,
  conn: ClientConn,
  args: { hadPathQueue: boolean; poseCorrection?: boolean }
): void {
  if (
    !shouldEmitMoveAbort({
      enabled: MOVE_ORDER_BROADCAST,
      hadPathQueue: args.hadPathQueue,
      poseCorrection: args.poseCorrection,
    })
  ) {
    return;
  }
  const placed = placedMap(roomId);
  applyPoseToPlayer(
    conn.player,
    playerPoseNow(conn, Date.now(), roomId, placed)
  );
  const abortMsg = buildMoveAbortFromPlayer({
    address,
    player: conn.player,
    walkId: conn.walkId,
  });
  broadcast(roomId, abortMsg);
  conn.moveAbortDup = abortMsg;
  conn.moveOrderDupPending = false;
}

function roomHasMovementWatchSubscribers(roomId: string): boolean {
  return countMovementWatchSubscribers(roomOf(roomId).values()) > 0;
}

function movementWatchClickIntervalState(
  roomId: string
): MovementWatchClickIntervalState {
  let state = movementWatchClickIntervalByRoom.get(roomId);
  if (!state) {
    state = new Map();
    movementWatchClickIntervalByRoom.set(roomId, state);
  }
  return state;
}

function takeRoomClickInterval(
  roomId: string,
  address: string,
  nowMs: number,
  showMarker: boolean
): number | undefined {
  if (!showMarker) return undefined;
  return takeMovementWatchClickInterval(
    movementWatchClickIntervalState(roomId),
    address,
    nowMs
  );
}

function clearRoomClickInterval(roomId: string, address: string): void {
  const state = movementWatchClickIntervalByRoom.get(roomId);
  if (!state) return;
  clearMovementWatchClickInterval(state, address);
}

function broadcastMovementWatchActive(roomId: string): void {
  const active = roomHasMovementWatchSubscribers(roomId);
  if (!active) movementWatchClickIntervalByRoom.delete(roomId);
  broadcast(roomId, buildMovementWatchActive(active));
}

function setConnMovementWatch(
  roomId: string,
  conn: ClientConn,
  enabled: boolean
): void {
  const was = Boolean(conn.movementWatch);
  if (was === enabled) {
    if (enabled) sendMovementWatchSnapshotToConn(roomId, conn);
    return;
  }
  conn.movementWatch = enabled;
  broadcastMovementWatchActive(roomId);
  if (enabled) sendMovementWatchSnapshotToConn(roomId, conn);
}

/** Message types denied for stream cinema (observation-only). Admin Invisibility does not use this set. */
const WORLD_MUTATION_BLOCKED_MSG_TYPES: ReadonlySet<string> = new Set([
  "setChallenge",
  "acceptChallenge",
  "mosquitoTag",
  "addonCall",
  "cancelDirectInvite",
  "requestSpectate",
  "placeBall",
  "removeBall",
  "campaignLinkClick",
  "achievementSignal",
  "placeBlock",
  "publishDesign",
  "deleteDesign",
  "updateDesignVisibility",
  "placeDesignInRoom",
  "placePendingTeleporter",
  "placePendingGate",
  "placeUnlockPad",
  "placeAttentionMarker",
  "setAttentionMarkerProps",
  "removeAttentionMarker",
  "setUnlockPadConfig",
  "openGate",
  "setGateAuthorizedAddresses",
  "configureTeleporter",
  "placeTeleporterBidirectionalPair",
  "setObstacleProps",
  "removeObstacle",
  "undoBuild",
  "placeExtraFloor",
  "removeExtraFloor",
  "paintNoWalkFloor",
  "clearNoWalkFloor",
  "beginBlockClaim",
  "blockClaimTick",
  "completeBlockClaim",
  "placeSignboard",
  "placeDie",
  "placeBillboard",
  "placeSaleDisplay",
  "bindSaleDisplay",
  "clearSaleDisplayBind",
  "moveSaleDisplay",
  "deleteSaleDisplay",
  "setSaleDisplayWalk",
  "updateBillboard",
  "updateSignboard",
  "placeVoxelText",
  "updateVoxelText",
  "removeVoxelText",
  "removeSignboard",
  "updateRoom",
  "setRoomBackgroundHue",
]);

/** World edits blocked for stream cinema. Admin Invisibility does not lock edits. */
function connBlocksWorldEdit(conn: ClientConn): boolean {
  if (conn.streamObserver) return true;
  return worldMutationsBlockedByInvisibility(Boolean(conn.adminInvisible));
}

function setConnAdminInvisible(
  roomId: string,
  conn: ClientConn,
  enabled: boolean
): void {
  const was = Boolean(conn.adminInvisible);
  if (was === enabled) return;
  conn.adminInvisible = enabled;
  if (enabled) communityGames.depart(conn.address);
  if (enabled) courses.depart(conn.address);
  if (enabled) hall.depart(conn.address);
  if (enabled) friends.disconnected(conn.address);
  else friends.connected(conn.address);
  console.log(
    `[rooms] adminInvisible ${enabled ? "on" : "off"} ${conn.address.slice(0, 12)}… room=${roomId}`
  );
  const player = playerToOutState(conn, roomId);
  const room = roomOf(roomId);
  for (const [addr, c] of room) {
    if (c.ws.readyState !== 1) continue;
    const action = adminInvisibleToggleRecipientAction({
      subjectAddress: conn.address,
      recipientAddress: addr,
      recipientIsGameAdmin: isAdmin(c.address),
      enabled,
    });
    if (action === "stateDelta") {
      wsSafeSend(c.ws, {
        type: "stateDelta",
        players: [player],
      } satisfies OutMsg);
    } else if (action === "playerLeft") {
      wsSafeSend(c.ws, {
        type: "playerLeft",
        address: conn.address,
        silent: true,
      } satisfies OutMsg);
    } else {
      wsSafeSend(c.ws, {
        type: "playerJoined",
        player: stripAdminOnlyPresenceCues(player),
        silent: true,
      } satisfies OutMsg);
    }
  }
  // Keep tick baseline aligned with the flagged player state.
  pruneTickBaselinePlayer(roomId, conn.address);
  mergeTickBaselinePlayer(roomId, player);
  broadcastOnlineCount();
}

function broadcastFrozenStateDelta(roomId: string, subject: ClientConn): void {
  const player = playerToOutState(subject, roomId);
  const room = roomOf(roomId);
  for (const c of room.values()) {
    if (c.ws.readyState !== 1) continue;
    const payloadPlayer = frozenCueVisibleToViewer(isAdmin(c.address))
      ? player
      : stripFrozenFlag(player);
    wsSafeSend(c.ws, {
      type: "stateDelta",
      players: [payloadPlayer],
    } satisfies OutMsg);
  }
  pruneTickBaselinePlayer(roomId, subject.address);
  mergeTickBaselinePlayer(roomId, player);
}

/**
 * Apply or clear Admin Freeze on a target in this room. Returns false when policy denies.
 * Usable while the actor is Admin Invisible; stream cinema cannot Freeze.
 */
function setConnFrozen(
  roomId: string,
  actor: ClientConn,
  target: ClientConn,
  enabled: boolean
): boolean {
  if (enabled) {
    if (
      !mayFreezeTarget({
        actorIsGameAdmin: isAdmin(actor.address),
        actorAddress: actor.address,
        targetAddress: target.address,
        targetIsGameAdmin: isAdmin(target.address),
      })
    ) {
      return false;
    }
  } else if (!isAdmin(actor.address)) {
    return false;
  }
  const was = Boolean(target.frozen);
  if (was === enabled) return true;
  target.frozen = enabled;
  console.log(
    `[rooms] freeze ${enabled ? "on" : "off"} target=${target.address.slice(0, 12)}… by=${actor.address.slice(0, 12)}… room=${roomId}`
  );
  if (enabled) {
    clearConnPathQueue(roomId, target.address, target);
    pendingTickStateBroadcast.add(roomId);
  }
  broadcastFrozenStateDelta(roomId, target);
  return true;
}

function clearConnFrozenOnLeave(roomId: string, conn: ClientConn): void {
  if (!conn.frozen) return;
  conn.frozen = false;
  console.log(
    `[rooms] freeze cleared (leave) ${conn.address.slice(0, 12)}… room=${roomId}`
  );
}

function sendMovementWatch(roomId: string, msg: MovementWatchOutMsg): void {
  const recipients = filterMovementWatchRecipients(roomOf(roomId).values());
  if (recipients.length === 0) return;
  const payload = JSON.stringify(msg);
  recordGameWsOutbound(
    msg.type,
    Buffer.byteLength(payload, "utf8"),
    recipients.length
  );
  for (const c of recipients) {
    if (c.ws.readyState === 1) c.ws.send(payload);
  }
}

function emitMovementWatchClear(roomId: string, address: string): void {
  if (!roomHasMovementWatchSubscribers(roomId)) return;
  sendMovementWatch(roomId, buildMovementWatchClear(address));
}

function emitMovementWatchAccepted(
  roomId: string,
  address: string,
  conn: ClientConn,
  args: {
    x: number;
    z: number;
    layer: 0 | 1;
    startAtMs: number;
  }
): void {
  if (!roomHasMovementWatchSubscribers(roomId)) return;
  const destKey = movementWatchDestKey(args.x, args.z, args.layer, "accept");
  const showMarker = shouldShowMovementWatchMarker({
    throttle: conn.movementWatchThrottle,
    destKey,
    nowMs: args.startAtMs,
  });
  if (showMarker) {
    noteMovementWatchMarkerShown(
      conn.movementWatchThrottle,
      destKey,
      args.startAtMs
    );
  }
  sendMovementWatch(
    roomId,
    buildMovementWatchAcceptedClick({
      address,
      displayName: conn.displayName,
      x: args.x,
      z: args.z,
      layer: args.layer,
      showMarker,
      pathQueue: conn.pathQueue,
      startX: conn.player.x,
      startZ: conn.player.z,
      startAtMs: args.startAtMs,
      clickIntervalSec: takeRoomClickInterval(
        roomId,
        address,
        args.startAtMs,
        showMarker
      ),
    })
  );
}

function emitMovementWatchRejected(
  roomId: string,
  address: string,
  conn: ClientConn,
  args: {
    x: number;
    z: number;
    layer: 0 | 1;
    reason: MovementWatchRejectReason;
    nowMs: number;
  }
): void {
  if (!roomHasMovementWatchSubscribers(roomId)) return;
  const destKey = movementWatchDestKey(
    args.x,
    args.z,
    args.layer,
    args.reason
  );
  const showMarker = shouldShowMovementWatchMarker({
    throttle: conn.movementWatchThrottle,
    destKey,
    nowMs: args.nowMs,
  });
  if (!showMarker) return;
  noteMovementWatchMarkerShown(
    conn.movementWatchThrottle,
    destKey,
    args.nowMs
  );
  sendMovementWatch(
    roomId,
    buildMovementWatchRejectedClick({
      address,
      displayName: conn.displayName,
      x: args.x,
      z: args.z,
      layer: args.layer,
      reason: args.reason,
      showMarker: true,
      clickIntervalSec: takeRoomClickInterval(
        roomId,
        address,
        args.nowMs,
        true
      ),
    })
  );
}

function sendMovementWatchSnapshotToConn(
  roomId: string,
  subscriber: ClientConn
): void {
  const nowMs = Date.now();
  const walks = [];
  for (const [addr, c] of roomOf(roomId)) {
    const walk = buildMovementWatchWalkFromConn({
      address: addr,
      displayName: c.displayName,
      player: c.player,
      pathQueue: c.pathQueue,
      pathMoveStartAtMs: c.pathMove?.startAtMs ?? null,
      nowMs,
    });
    if (walk) walks.push(walk);
  }
  wsSafeSend(subscriber.ws, buildMovementWatchSnapshot({ walks }));
}

function clearConnPathQueue(
  roomId: string,
  address: string,
  conn: ClientConn
): void {
  const hadPathQueue = conn.pathQueue.length > 0;
  maybeBroadcastMoveAbort(roomId, address, conn, { hadPathQueue });
  if (hadPathQueue) {
    const at = playerPoseNow(conn, Date.now(), roomId, placedMap(roomId));
    logGameplayEvent(conn.sessionId, address, roomId, REPLAY_EVENT_KINDS.stop, {
      x: Math.round(at.x * 100) / 100,
      z: Math.round(at.z * 100) / 100,
    });
  }
  haltConnPath(conn);
  if (hadPathQueue) emitMovementWatchClear(roomId, address);
}

function advanceAlongPathHuman(
  roomId: string,
  p: PlayerState,
  pathQueue: { x: number; z: number; layer: 0 | 1 }[],
  dt: number,
  placed: ReadonlyMap<string, PlacedProps>
): { changed: boolean; arrivedTiles: Array<{ x: number; z: number }> } {
  return stepHumanAlongPath({
    pose: p,
    pathQueue,
    dt,
    speed: MOVE_SPEED,
    bounds: worldcupMoveClampBounds(roomId),
    waypointY: (layer, gx, gz) => waypointY(layer, gx, gz, placed),
    arriveEps: ARRIVE_EPS,
  });
}

function applyCosmeticLoadoutToPlayer(player: PlayerState): void {
  const loadout = getPublicLoadoutForWallet(player.address);
  player.cosmeticAura = loadout.presetIds.aura ?? null;
  player.cosmeticNameplate = loadout.presetIds.nameplate ?? null;
  player.cosmeticChatBubble = loadout.presetIds.chatBubble ?? null;
  player.cosmeticTrail = loadout.presetIds.trail ?? null;
}

function refreshPlayerLevelOnPlayer(player: PlayerState): void {
  if (!isAchievementEligibleWallet(player.address)) {
    delete player.playerLevel;
    return;
  }
  player.playerLevel = playerLevelFromPoints(
    totalPointsForWallet(player.address)
  );
}

function playerToOutState(conn: ClientConn, roomId: string): PlayerState {
  const base = conn.nimSendIntent
    ? { ...conn.player, nimSendAway: true }
    : { ...conn.player };
  applyCosmeticLoadoutToPlayer(base);
  refreshPlayerLevelOnPlayer(base);
  const membership = membershipLevelOf(conn.address);
  if (membership) base.membership = membership;
  if (conn.chatTyping) base.chatTyping = true;
  if (conn.challengeOpen) base.challengeOpen = true;
  if (conn.adminInvisible) base.adminInvisible = true;
  if (conn.frozen) base.frozen = true;
  if (WORLDCUP_ENABLED) {
    const country = worldcupGetPlayerCountry(conn.address);
    if (country) base.worldcupCountry = country;
  }
  return overlayGameplayPose(
    base,
    playerPoseNow(conn, Date.now(), roomId, placedMap(roomId))
  );
}

function buildPlayerSnapshot(roomId: string): PlayerState[] {
  const humans = [...roomOf(roomId).values()]
    .filter((c) => !c.streamObserver)
    .map((c) => playerToOutState(c, roomId));
  const group = wanderers.get(roomId);
  if (group) for (const { player } of group.bots) humans.push({ ...player });
  return humans;
}
const snapshotPlayers = observed("player snapshot", buildPlayerSnapshot);
const pathfindTerrain = observed("path search", pathfindTerrainUntimed);

/** Canvas room timer state */
let canvasTimerEndTime = 0;
let canvasTimerActive = false;
/** Canvas room cooldown state */
let canvasCooldownEndTime = 0;
let canvasCooldownActive = false;
let canvasCountdownEndTime = 0;
let canvasCountdownActive = false;
let canvasCountdownLastSecond = -1;
let canvasRoundEnding = false;
/** Track steps taken by each player in canvas room */
const canvasPlayerSteps = new Map<string, number>();
/** Track players who have finished the maze, in order */
const canvasFinishers: Array<{ address: string; displayName: string; timestamp: number }> = [];

function mazePortalBlockedSeconds(): number | null {
  if (canvasCooldownActive) {
    return Math.max(1, Math.ceil((canvasCooldownEndTime - Date.now()) / 1000));
  }
  if (canvasTimerActive) {
    return Math.max(1, Math.ceil((canvasTimerEndTime - Date.now()) / 1000));
  }
  /** Evacuating canvas → hub after round end; block entry until cooldown applies. */
  if (canvasRoundEnding) {
    if (canvasCooldownActive) {
      return Math.max(1, Math.ceil((canvasCooldownEndTime - Date.now()) / 1000));
    }
    return 1;
  }
  return null;
}

function sendMazePortalBlockedBubble(conn: ClientConn): void {
  const sec = mazePortalBlockedSeconds();
  if (sec === null) return;
  wsSafeSend(conn.ws, {
    type: "chat",
    from: "Maze",
    fromAddress: conn.address,
    text: `Portal to maze opens in ${sec} seconds`,
    at: Date.now(),
    bubbleOnly: true,
  });
}

function isExitPortalTile(tileProps: PlacedProps | undefined): boolean {
  return Boolean(
    tileProps &&
      tileProps.passable &&
      tileProps.quarter &&
      tileProps.hex &&
      resolveBlockColorRgb(tileProps) === BLOCK_COLOR_EXIT_PORTAL_RGB &&
      tileProps.locked &&
      !tileProps.teleporter
  );
}

const TELEPORTER_VISUAL: PlacedProps = {
  passable: true,
  quarter: true,
  hex: true,
  pyramid: false,
  pyramidBaseScale: 1,
  hexRadiusScale: 1,
  sphere: false,
  sphereRadiusScale: 1,
  half: false,
  ramp: false,
  rampDir: 0,
  colorRgb: TELEPORTER_DEFAULT_PILLAR_COLOR_RGB,
  locked: true,
};

function teleporterPlacedProps(
  teleporter: NonNullable<PlacedProps["teleporter"]>,
  colorRgb?: number
): PlacedProps {
  return {
    ...TELEPORTER_VISUAL,
    colorRgb:
      colorRgb !== undefined
        ? clampColorRgb(colorRgb)
        : TELEPORTER_DEFAULT_PILLAR_COLOR_RGB,
    teleporter,
  };
}

/**
 * Local dev only (not production, Wilds on): a teleporter beside the spawn in the starting
 * room that goes straight to the Wilds for anyone. Marked `devSeed`, so it is rebuilt on each
 * start and never saved with the world.
 */
const DEV_WILDS_TELEPORTER_TILES: ReadonlyArray<readonly [number, number]> = [
  [-3, -2],
  [-3, 2],
  [-2, -3],
  [-2, 3],
];
function seedDevWildsTeleporter(): void {
  if (process.env.NODE_ENV === "production" || !WILDS_ENABLED) return;
  const placed = placedMap(CHAMBER_ROOM_ID);
  for (const [k, v] of placed) if (v.devSeed) placed.delete(k);
  for (const [x, z] of DEV_WILDS_TELEPORTER_TILES) {
    if (getTopPlacedAtTile(placed, x, z)) continue;
    const spawn = wildsSpawnFor(WILDS_ROOM_ID);
    placed.set(blockKey(x, z, 0), {
      ...teleporterPlacedProps(
        { targetRoomId: WILDS_ROOM_ID, targetX: spawn.x, targetZ: spawn.z, targetRoomDisplayName: "The Wilds (dev)" },
        0x21bca5
      ),
      devSeed: true,
    });
    console.log(`[wilds] dev teleporter to the Wilds at ${CHAMBER_ROOM_ID} (${x}, ${z})`);
    return;
  }
}
seedDevWildsTeleporter();

function placePendingTeleporterAt(
  conn: ClientConn,
  roomId: string,
  x: number,
  z: number,
  colorRgb?: number
): boolean {
  const address = conn.address;
  if (isInviteLobbyRoomId(normalizeRoomId(roomId))) return false;
  if (!canPlaceBlocksInRoom(roomId, address)) return false;
  if (normalizeRoomId(roomId) === CANVAS_ROOM_ID) return false;
  if (!hasRoom(roomId)) return false;

  const placed = placedMap(roomId);
  const extra = extraFloorMap(roomId);
  const br = baseRemovedReadonly(roomId);
  const nw = noWalkReadonly(roomId);
  const yLevel = nextOpenStackLevel(placed, x, z);
  if (yLevel === null) return false;
  if (
    !canPlaceTeleporterAt(roomId, x, z, yLevel, placed, extra, br, nw)
  ) {
    return false;
  }
  const k = blockKey(x, z, yLevel);
  if (normalizeRoomId(roomId) === HUB_ROOM_ID && isHubSpawnSafeZone(x, z)) return false;
  if (yLevel === 0 && getSignboardAt(roomId, x, z)) return false;
  for (const [rid, r] of rooms) {
    for (const c of r.values()) {
      const st = snapToTile(c.player.x, c.player.z);
      if (yLevel === 0 && normalizeRoomId(rid) === normalizeRoomId(roomId) && st.x === x && st.z === z) {
        return false;
      }
    }
  }

  const pillarColor = clampColorRgb(
    colorRgb !== undefined && Number.isFinite(colorRgb)
      ? Number(colorRgb)
      : TELEPORTER_DEFAULT_PILLAR_COLOR_RGB
  );
  placed.set(k, teleporterPlacedProps({ pending: true }, pillarColor));
  const nRoom = normalizeRoomId(roomId);
  const d = obstacleTileFromPlaced(nRoom, k);
  if (d) {
    broadcast(nRoom, {
      type: "obstaclesDelta",
      roomId: nRoom,
      add: [d],
      remove: [],
    });
  }
  scheduleRoomSave(roomId, "teleporter");
  logGameplayEvent(conn.sessionId, address, nRoom, "place_pending_teleporter", { x, z, y: yLevel });
  return true;
}

function roomCatalogDisplayNameForTeleporter(roomId: string): string {
  const id = normalizeRoomId(roomId);
  const def = listRoomDefinitions().find((d) => normalizeRoomId(d.id) === id);
  const n = def?.displayName?.trim();
  return n && n.length > 0 ? n : id;
}

/** Keys to remove from `obstaclesDelta.remove` for a stored placed key (handles legacy vs blockKey). */
function obstacleRemovalKeysForPlacedKey(storageKey: string): string[] {
  const parts = storageKey.split(",").map(Number);
  const x = parts[0]!;
  const z = parts[1]!;
  const yRaw = parts[2];
  const ty = Number.isFinite(yRaw) ? Math.max(0, Math.min(2, Math.floor(yRaw))) : 0;
  const clientKey = blockKey(x, z, ty);
  return storageKey !== clientKey ? [storageKey, clientKey] : [clientKey];
}

function deleteTeleporterPeerIfLinked(
  placed: Map<string, PlacedProps>,
  tp: NonNullable<TerrainProps["teleporter"]>
): string[] {
  if (!("pairedPeerKey" in tp) || typeof tp.pairedPeerKey !== "string" || !tp.pairedPeerKey) {
    return [];
  }
  const pk = tp.pairedPeerKey;
  if (!placed.has(pk)) return [];
  const rem = obstacleRemovalKeysForPlacedKey(pk);
  placed.delete(pk);
  return rem;
}

type StoredBlock = { key: string; x: number; z: number; y: number; props: PlacedProps };

/** The block stored under `key`; ground blocks may use the old `x,z` form. */
function storedBlock(roomId: string, key: string): StoredBlock | null {
  const props = placedMap(roomId).get(key);
  if (!props) return null;
  const [x, z, y = 0] = key.split(",").map(Number);
  return { key, x: x!, z: z!, y, props };
}

/** Why this player may not take out a block, or null. The same for single blocks and prefabs. */
function blockRemovalProblem(
  roomId: string,
  address: string,
  { x, z, y, props }: StoredBlock
): "object_locked" | "billboard_forbidden" | null {
  // Locked objects are admin-only to remove, except teleporters (room editors may delete them).
  if (props.locked && !isAdmin(address) && !props.teleporter) return "object_locked";
  const billboard = y === 0 ? getBillboardAtTile(roomId, x, z) : null;
  return billboard && !canModifyOwnBillboard(billboard, address) ? "billboard_forbidden" : null;
}

type TakenOut = { keys: string[]; billboardId: string | null; signboard: boolean };

/**
 * Takes a block out with everything that belongs to it: the whole billboard, the sign, the other
 * end of a teleporter, the sale display, the grants of an unlock pad.
 */
function takeOutBlock(roomId: string, { key, x, z, y, props }: StoredBlock): TakenOut {
  const placed = placedMap(roomId);
  const billboard = y === 0 ? getBillboardAtTile(roomId, x, z) : null;
  if (billboard) {
    const keys: string[] = [];
    for (const t of footprintTileCoords(billboard)) {
      const slab = getFloorLevelPlacedKey(placed, t.x, t.z);
      if (!slab) continue;
      placed.delete(slab);
      keys.push(...obstacleRemovalKeysForPlacedKey(slab));
    }
    deleteBillboard(billboard.id);
    return { keys: [...new Set(keys)], billboardId: billboard.id, signboard: false };
  }
  const signboard = y === 0 ? getSignboardAt(roomId, x, z) : null;
  if (signboard) deleteSignboard(signboard.id);
  const keys = obstacleRemovalKeysForPlacedKey(key);
  const tp = props.teleporter;
  if (tp) {
    if (!("pending" in tp && tp.pending)) keys.push(...deleteTeleporterPeerIfLinked(placed, tp));
    placed.delete(key);
    return { keys: [...new Set(keys)], billboardId: null, signboard: signboard !== null };
  }
  forgetUnlockPadInstance(roomId, props);
  placed.delete(key);
  const saleDisplayId = typeof props.saleDisplayId === "string" ? props.saleDisplayId.trim() : "";
  if (saleDisplayId && getSaleDisplayById(saleDisplayId)?.roomId === roomId) {
    deleteSaleDisplay(saleDisplayId);
    flushSaleDisplaysSync();
    broadcastSaleDisplays(roomId);
  }
  return { keys, billboardId: null, signboard: signboard !== null };
}

/** Tells the room which billboards and signs are left after `takeOutBlock`. */
function broadcastAfterTakeOut(roomId: string, taken: readonly TakenOut[]): void {
  if (taken.some((t) => t.billboardId !== null)) {
    broadcast(roomId, {
      type: "billboards",
      roomId,
      billboards: getBillboardsForRoom(roomId).map(billboardToWire),
    });
    communityGames.bannersChanged(roomId);
  }
  if (taken.some((t) => t.signboard)) {
    broadcast(roomId, {
      type: "signboards",
      roomId,
      signboards: getSignboardsForRoom(roomId).map((s) => ({
        id: s.id,
        x: s.x,
        z: s.z,
        message: s.message,
        createdBy: s.createdBy,
        createdAt: s.createdAt,
      })),
    });
  }
}

/** Undo: a block that is only a block. Everything else is never taken back or brought back. */
function isPlainBlock(p: PlacedProps): boolean {
  return !(
    p.locked ||
    p.claimable ||
    p.tutorialMineSlot ||
    p.teleporter ||
    p.gate ||
    p.gateOpen ||
    p.unlockPad ||
    p.saleDisplayId ||
    p.die
  );
}

const UNDO_LEVELS = [0, 1, 2] as const;

function levelsAt(roomId: string, x: number, z: number): Levels {
  const placed = placedMap(roomId);
  return UNDO_LEVELS.map((y) => getPlacedAtLevel(placed, x, z, y)?.props ?? null);
}

/** A sign or a billboard belongs to the block on the ground. */
function groundBlockCarriesText(roomId: string, x: number, z: number): boolean {
  return Boolean(getSignboardAt(roomId, x, z) || getBillboardAtTile(roomId, x, z));
}

/** Players see no difference between these two. */
function sameBlocksShown(a: Levels, b: Levels): boolean {
  const look = (p: PlacedProps | null): string =>
    p ? JSON.stringify(obstacleTileFromEntry("0,0,0", p, new Map())) : "";
  return UNDO_LEVELS.every((y) => a[y] === b[y] || look(a[y]!) === look(b[y]!));
}

/** Makes one tile what it was. Returns what to tell the room. */
function putLevels(
  roomId: string,
  { x, z }: { x: number; z: number },
  levels: Levels
): { add: ObstacleTile[]; remove: string[] } {
  const placed = placedMap(roomId);
  const add: ObstacleTile[] = [];
  const remove: string[] = [];
  for (const y of UNDO_LEVELS) {
    const now = getPlacedAtLevel(placed, x, z, y);
    const then = levels[y]!;
    if ((now?.props ?? null) === then) continue;
    const key = blockKey(x, z, y);
    if (now) {
      placed.delete(now.key);
      remove.push(...obstacleRemovalKeysForPlacedKey(now.key).filter((k) => !then || k !== key));
    }
    if (!then) continue;
    placed.set(key, then);
    const tile = obstacleTileFromPlaced(roomId, key);
    if (tile) add.push(tile);
  }
  return { add, remove };
}

type UndoWatch = (kind: UndoKind, o?: { credit?: PlacedCredit; goesOn?: boolean }) => void;

/**
 * Undo: how these tiles are before an edit. Call the result once the edit is done to write the
 * step down. Null while undo is off for this player: then nothing is kept.
 */
function watchForUndo(
  conn: ClientConn,
  roomId: string,
  at: readonly { x: number; z: number }[]
): UndoWatch | null {
  const address = conn.address;
  if (!buildUndoOpenTo(address)) return null;
  const here = normalizeRoomId(roomId);
  const tiles = [...new Map(at.map((t) => [tileKey(t.x, t.z), t])).values()].map(({ x, z }) => {
    const before = levelsAt(roomId, x, z);
    const text = groundBlockCarriesText(roomId, x, z);
    const special = before.map((p, y) => (p ? !isPlainBlock(p) : false) || (y === 0 && text));
    return { x, z, before, special };
  });
  return (kind, { credit, goesOn } = {}) => {
    const changed: UndoTile[] = [];
    let leftOut = 0;
    for (const { x, z, before, special } of tiles) {
      const after = levelsAt(roomId, x, z);
      const levels = UNDO_LEVELS.filter((y) => after[y] !== before[y]);
      if (levels.length === 0) continue;
      if (levels.some((y) => special[y] || (after[y] && !isPlainBlock(after[y])))) leftOut += 1;
      else changed.push({ x, z, before, after });
    }
    if (changed.length === 0 || (kind === "move" && leftOut > 0)) {
      if (credit) keepPlacedCredit(address, here, credit);
      conn.undoStep = leftOut > 0 ? 0 : null;
      return;
    }
    if (kind === "restyle") {
      const [tile] = changed;
      // The next colour of the same drag belongs to the step the drag began.
      const begun = !goesOn
        ? undefined
        : undoSteps(address, here).find(
            (s) =>
              s.kind === "restyle" &&
              s.tiles[0]!.x === tile!.x &&
              s.tiles[0]!.z === tile!.z &&
              UNDO_LEVELS.every((y) => s.tiles[0]!.after[y] === tile!.before[y])
          );
      const before = begun?.tiles[0]!.before ?? tile!.before;
      if (sameBlocksShown(before, tile!.after)) {
        // Back to how it was. With the block itself put back, older steps know it again.
        putLevels(roomId, tile!, before);
        if (begun) endUndoStep(address, begun, true);
        conn.undoStep = null;
        return;
      }
      if (begun) {
        begun.tiles = [{ ...tile!, before }];
        conn.undoStep = begun.id;
        return;
      }
    }
    conn.undoStep = addUndoStep(address, here, { kind, tiles: changed, leftOut, credit });
  };
}

/** The steps this player can still take back in the room they arrive in; nothing while undo is off. */
function undoWelcomeExtras(address: string, roomId: string): { undoSteps?: number[] } {
  if (!buildUndoOpenTo(address)) return {};
  return { undoSteps: undoStepsOnArrival(address, normalizeRoomId(roomId)) };
}

/**
 * Takes one of the player's own steps back. Only tiles that are still exactly as the player left
 * them change; rights, land and floor count as they are now. Blocks do not count as placed again.
 */
function undoBuildStep(
  conn: ClientConn,
  room: ReadonlyMap<string, ClientConn>,
  roomId: string,
  id: number
): void {
  const address = conn.address;
  const answer = (o: { ok: boolean; restored?: number; skipped?: number; kept?: true; code?: string }): void =>
    wsSafeSend(conn.ws, { type: "undoResult", step: id, restored: 0, skipped: 0, ...o } satisfies OutMsg);
  const step = undoSteps(address, normalizeRoomId(roomId)).find((s) => s.id === id);
  if (!step) return answer({ ok: false, code: "undo_gone" });
  const all = step.tiles.length + step.leftOut;
  const drop = (code: string): void => {
    endUndoStep(address, step, false);
    answer({ ok: false, skipped: all, code });
  };
  if (!canPlaceBlocksInRoom(roomId, address)) return drop("undo_no_right");
  let why = "undo_changed";
  const back = step.tiles.filter(({ x, z, before, after }) => {
    const now = levelsAt(roomId, x, z);
    if (UNDO_LEVELS.some((y) => now[y] !== after[y])) return false;
    if (before[0] !== after[0] && groundBlockCarriesText(roomId, x, z)) return false;
    if (isLandRoomId(roomId) && landWorld(roomId)?.editProblem(address, x, z)) {
      why = "undo_not_here";
      return false;
    }
    if (UNDO_LEVELS.some((y) => before[y] && !after[y]) && !isWalkableForRoom(roomId, x, z)) {
      why = "undo_no_floor";
      return false;
    }
    return true;
  });
  // Half a move would lose the block or make two of it.
  if (back.length === 0 || (step.kind === "move" && back.length < step.tiles.length)) return drop(why);
  const solid = (p: PlacedProps | null | undefined): boolean => Boolean(p && !p.passable);
  for (const tile of back) {
    if (!UNDO_LEVELS.some((y) => solid(tile.before[y]) && !solid(tile.after[y]))) continue;
    const taken = playerInTheWay(room, conn, tile);
    if (taken) return answer({ ok: false, kept: true, code: taken });
  }
  const news = back.map((tile) => putLevels(roomId, tile, tile.before));
  broadcast(roomId, {
    type: "obstaclesDelta",
    roomId,
    add: news.flatMap((n) => n.add),
    remove: news.flatMap((n) => n.remove),
  });
  const credit = endUndoStep(address, step, true);
  if (credit) uncountPlacedBlock(address, roomId, credit);
  scheduleRoomSave(roomId, "undoBuild");
  const done = { restored: back.length, skipped: all - back.length };
  logGameplayEvent(conn.sessionId, address, roomId, "undo_build", { step: step.kind, ...done });
  answer({ ok: true, ...done });
}

function teleporterMoveTargetValid(
  roomId: string,
  room: Map<string, ClientConn>,
  toX: number,
  toZ: number,
  toY: number,
  vacatingKeys: ReadonlySet<string>
): boolean {
  const placed = placedMap(roomId);
  const atDest = getPlacedAtLevel(placed, toX, toZ, toY);
  if (atDest && !vacatingKeys.has(atDest.key)) return false;
  if (toY > 1) return false;
  for (let y = 0; y <= STACK_MAX_LEVEL; y++) {
    const key = blockKey(toX, toZ, y);
    if (!vacatingKeys.has(key) && placed.get(key)?.teleporter) return false;
  }
  if (toY === 1) {
    const belowKey = blockKey(toX, toZ, 0);
    const below = placed.get(belowKey);
    if (!below || (below.teleporter && !vacatingKeys.has(belowKey))) return false;
  } else if (toY !== 0) {
    return false;
  }
  if (!isWalkableForRoom(roomId, toX, toZ)) return false;
  if (
    normalizeRoomId(roomId) === HUB_ROOM_ID &&
    isHubSpawnSafeZone(toX, toZ)
  ) {
    return false;
  }
  for (const c of room.values()) {
    const st = snapToTile(c.player.x, c.player.z);
    if (st.x === toX && st.z === toZ) return false;
  }
  return true;
}

/** Move one end of a linked same-room teleporter pair; the peer tile stays put. */
function movePairedTeleporterEndpointAt(
  conn: ClientConn,
  roomId: string,
  room: Map<string, ClientConn>,
  fromX: number,
  fromZ: number,
  fromY: number,
  toX: number,
  toZ: number,
  toY: number,
  fk: string,
  fromClientKey: string,
  props: PlacedProps
): boolean {
  const tp = props.teleporter;
  if (
    !tp ||
    !("pairedPeerKey" in tp) ||
    typeof tp.pairedPeerKey !== "string" ||
    !tp.pairedPeerKey
  ) {
    return false;
  }
  const placed = placedMap(roomId);
  const peerKey = tp.pairedPeerKey;
  const peerProps = placed.get(peerKey);
  if (!peerProps?.teleporter) return false;

  const peerCoords = parsePlacedKey(peerKey);
  if (!peerCoords) return false;

  const destKey = blockKey(toX, toZ, toY);
  if (destKey === fk || destKey === fromClientKey) return false;

  const ignoreKeys = new Set([fk, fromClientKey]);
  if (
    !teleporterMoveTargetValid(roomId, room, toX, toZ, toY, ignoreKeys)
  ) {
    return false;
  }

  const nRoom = normalizeRoomId(roomId);
  const roomDisplay = roomCatalogDisplayNameForTeleporter(roomId);

  placed.delete(fk);
  if (fromClientKey !== fk) placed.delete(fromClientKey);

  placed.set(
    destKey,
    teleporterPlacedProps(
      {
        targetRoomId: nRoom,
        targetX: peerCoords.x,
        targetZ: peerCoords.z,
        targetRoomDisplayName: roomDisplay,
        pairedPeerKey: peerKey,
      },
      resolveBlockColorRgb(props)
    )
  );
  placed.set(
    peerKey,
    teleporterPlacedProps(
      {
        targetRoomId: nRoom,
        targetX: toX,
        targetZ: toZ,
        targetRoomDisplayName: roomDisplay,
        pairedPeerKey: destKey,
      },
      resolveBlockColorRgb(peerProps)
    )
  );

  const add: ObstacleTile[] = [];
  const dSrc = obstacleTileFromPlaced(roomId, destKey);
  const dPeer = obstacleTileFromPlaced(roomId, peerKey);
  if (dSrc) add.push(dSrc);
  if (dPeer) add.push(dPeer);
  const remove = [
    ...new Set([
      ...obstacleRemovalKeysForPlacedKey(fk),
      ...(fromClientKey !== fk
        ? obstacleRemovalKeysForPlacedKey(fromClientKey)
        : []),
    ]),
  ];
  broadcast(roomId, {
    type: "obstaclesDelta",
    roomId: normalizeRoomId(roomId),
    add,
    remove,
  });
  scheduleRoomSave(roomId, "teleporter");
  logGameplayEvent(conn.sessionId, conn.address, roomId, "move_obstacle", {
    fromX,
    fromZ,
    fromY,
    toX,
    toZ,
    toY,
    pairedEndpointMove: true,
    peerKey,
    peerX: peerCoords.x,
    peerZ: peerCoords.z,
  });
  return true;
}

/** One-way teleporter: only the source tile is placed; destination is where the player warps. */
function configureTeleporterDestination(
  conn: ClientConn,
  srcRoomId: string,
  srcX: number,
  srcZ: number,
  srcY: number,
  destRoomId: string,
  destX: number,
  destZ: number
): boolean {
  const address = conn.address;
  if (!canPlaceBlocksInRoom(srcRoomId, address)) return false;
  if (!canTeleporterDestinationRoom(destRoomId, address)) return false;
  if (
    normalizeRoomId(srcRoomId) === CANVAS_ROOM_ID ||
    normalizeRoomId(destRoomId) === CANVAS_ROOM_ID ||
    isPixelRoom(srcRoomId) ||
    isPixelRoom(destRoomId)
  ) {
    return false;
  }
  if (!hasRoom(destRoomId)) return false;

  const srcPlaced = placedMap(srcRoomId);

  const srcResolved = getPlacedAtLevel(srcPlaced, srcX, srcZ, srcY);
  if (!srcResolved?.props.teleporter) return false;
  const canonicalSrc = blockKey(srcX, srcZ, srcY);
  if (srcResolved.key !== canonicalSrc) {
    srcPlaced.delete(srcResolved.key);
  }

  const nDest = normalizeRoomId(destRoomId);
  const nSrc = normalizeRoomId(srcRoomId);

  const oldTp = srcResolved.props.teleporter;
  if (
    oldTp &&
    !("pending" in oldTp && oldTp.pending) &&
    "pairedPeerKey" in oldTp &&
    oldTp.pairedPeerKey
  ) {
    const peerRem = deleteTeleporterPeerIfLinked(srcPlaced, oldTp);
    if (peerRem.length > 0) {
      broadcast(nSrc, {
        type: "obstaclesDelta",
        roomId: nSrc,
        add: [],
        remove: peerRem,
      });
    }
  }

  let warpX = destX;
  let warpZ = destZ;
  if (nDest === HUB_ROOM_ID) {
    warpX = 0;
    warpZ = 0;
  }

  /* Hub destination is always (0,0); landing hint must be in bounds and walkable. */
  if (nDest !== HUB_ROOM_ID) {
    if (
      !isValidTeleporterLandingHint(
        destRoomId,
        warpX,
        warpZ,
        teleporterLandingContext()
      )
    ) {
      return false;
    }
  }

  if (normalizeRoomId(srcRoomId) === HUB_ROOM_ID && isHubSpawnSafeZone(srcX, srcZ)) return false;

  if (nSrc === nDest && srcX === warpX && srcZ === warpZ) {
    return false;
  }

  for (const [rid, r] of rooms) {
    for (const c of r.values()) {
      if (c.address === address) continue;
      const st = snapToTile(c.player.x, c.player.z);
      if (normalizeRoomId(rid) === normalizeRoomId(srcRoomId) && st.x === srcX && st.z === srcZ) {
        return false;
      }
    }
  }

  srcPlaced.set(
    canonicalSrc,
    teleporterPlacedProps(
      {
        targetRoomId: nDest,
        targetX: warpX,
        targetZ: warpZ,
        targetRoomDisplayName: roomCatalogDisplayNameForTeleporter(nDest),
      },
      resolveBlockColorRgb(srcResolved.props)
    )
  );

  const d1 = obstacleTileFromPlaced(nSrc, canonicalSrc);
  if (d1) {
    broadcast(nSrc, {
      type: "obstaclesDelta",
      roomId: nSrc,
      add: [d1],
      remove: [],
    });
  }
  scheduleRoomSave(srcRoomId, "teleporter");
  logGameplayEvent(conn.sessionId, address, nSrc, "configure_teleporter", {
    srcX,
    srcZ,
    srcY,
    destRoomId: nDest,
    destX: warpX,
    destZ: warpZ,
  });
  return true;
}

/** Same-room bidirectional pair: place/update exit tile and link both teleporters. */
function placeBidirectionalTeleporterPairAt(
  conn: ClientConn,
  roomId: string,
  srcX: number,
  srcZ: number,
  srcY: number,
  destX: number,
  destZ: number
): boolean {
  const address = conn.address;
  if (!canPlaceBlocksInRoom(roomId, address)) return false;
  if (normalizeRoomId(roomId) === CANVAS_ROOM_ID) return false;
  if (!hasRoom(roomId)) return false;

  const placed = placedMap(roomId);
  const extra = extraFloorMap(roomId);
  const br = baseRemovedReadonly(roomId);
  const nw = noWalkReadonly(roomId);
  const nRoom = normalizeRoomId(roomId);

  const srcResolved = getPlacedAtLevel(placed, srcX, srcZ, srcY);
  if (!srcResolved?.props.teleporter) return false;
  const canonicalSrc = blockKey(srcX, srcZ, srcY);
  if (srcResolved.key !== canonicalSrc) {
    placed.delete(srcResolved.key);
  }

  const oldTp = srcResolved.props.teleporter;
  if (
    oldTp &&
    !("pending" in oldTp && oldTp.pending) &&
    "pairedPeerKey" in oldTp &&
    oldTp.pairedPeerKey
  ) {
    const peerRem = deleteTeleporterPeerIfLinked(placed, oldTp);
    if (peerRem.length > 0) {
      broadcast(nRoom, {
        type: "obstaclesDelta",
        roomId: nRoom,
        add: [],
        remove: peerRem,
      });
    }
  }

  const st = snapToTile(srcX, srcZ);
  const dt = snapToTile(destX, destZ);
  const destY = nextOpenStackLevel(placed, dt.x, dt.z);
  if (destY === null) return false;
  if (!canPlaceTeleporterAt(roomId, dt.x, dt.z, destY, placed, extra, br, nw)) {
    return false;
  }
  if (normalizeRoomId(roomId) === HUB_ROOM_ID && isHubSpawnSafeZone(dt.x, dt.z)) return false;
  if (normalizeRoomId(roomId) === HUB_ROOM_ID && isHubSpawnSafeZone(st.x, st.z)) return false;

  const destKey = blockKey(dt.x, dt.z, destY);
  if (destKey === canonicalSrc) return false;

  if (getSignboardAt(roomId, dt.x, dt.z)) return false;
  if (getSignboardAt(roomId, st.x, st.z)) return false;

  for (const [rid, r] of rooms) {
    for (const c of r.values()) {
      if (c.address === address) continue;
      const snap = snapToTile(c.player.x, c.player.z);
      if (normalizeRoomId(rid) === nRoom && snap.x === st.x && snap.z === st.z) {
        return false;
      }
      if (normalizeRoomId(rid) === nRoom && snap.x === dt.x && snap.z === dt.z) {
        return false;
      }
    }
  }

  const srcColor = resolveBlockColorRgb(srcResolved.props);
  placed.set(
    destKey,
    teleporterPlacedProps(
      {
        targetRoomId: nRoom,
        targetX: st.x,
        targetZ: st.z,
        targetRoomDisplayName: roomCatalogDisplayNameForTeleporter(nRoom),
        pairedPeerKey: canonicalSrc,
      },
      srcColor
    )
  );

  placed.set(
    canonicalSrc,
    teleporterPlacedProps(
      {
        targetRoomId: nRoom,
        targetX: dt.x,
        targetZ: dt.z,
        targetRoomDisplayName: roomCatalogDisplayNameForTeleporter(nRoom),
        pairedPeerKey: destKey,
      },
      srcColor
    )
  );

  const dSrc = obstacleTileFromPlaced(nRoom, canonicalSrc);
  const dDest = obstacleTileFromPlaced(nRoom, destKey);
  const add: ObstacleTile[] = [];
  if (dSrc) add.push(dSrc);
  if (dDest) add.push(dDest);
  if (add.length > 0) {
    broadcast(nRoom, {
      type: "obstaclesDelta",
      roomId: nRoom,
      add,
      remove: [],
    });
  }
  scheduleRoomSave(roomId, "teleporter");
  logGameplayEvent(conn.sessionId, address, nRoom, "place_teleporter_pair", {
    srcX: st.x,
    srcZ: st.z,
    srcY,
    destX: dt.x,
    destZ: dt.z,
    destY,
  });
  return true;
}

/**
 * True if some human occupies `(tx,tz)` in `roomId`, excluding `ignoreCompact` (empty = exclude nobody).
 * Used so the editor can stand on the exit or front tile while rotating a gate.
 */
function roomTileOccupiedByPlayerOtherThan(
  roomId: string,
  tx: number,
  tz: number,
  ignoreCompact: string | null
): boolean {
  for (const [rid, r] of rooms) {
    if (normalizeRoomId(rid) !== normalizeRoomId(roomId)) continue;
    for (const cl of r.values()) {
      const st = snapToTile(cl.player.x, cl.player.z);
      if (st.x !== tx || st.z !== tz) continue;
      if (ignoreCompact && compactAddress(cl.address) === ignoreCompact) continue;
      return true;
    }
  }
  return false;
}

/**
 * Shared rules for gate exit + front neighbors for **placement / exit edits** (not walkability).
 * Exit/front may be unwalkable by design; `openGate` still validates walking with `gateWalkBlocked` UX.
 */
function gateExitNeighborLayoutValid(
  roomId: string,
  gx: number,
  gz: number,
  ex: number,
  ez: number,
  /** Placer / editor may stand on exit or front while aiming the opening; they do not block those tiles. */
  neighborsIgnoreOccupantCompact: string | null
): boolean {
  if (!inTileBounds(ex, ez)) return false;
  if (Math.abs(ex - gx) + Math.abs(ez - gz) !== 1) return false;
  const frontX = gx * 2 - ex;
  const frontZ = gz * 2 - ez;
  if (Math.abs(frontX - gx) + Math.abs(frontZ - gz) !== 1) return false;
  if (!inTileBounds(frontX, frontZ)) return false;
  if (normalizeRoomId(roomId) === HUB_ROOM_ID && isHubSpawnSafeZone(gx, gz)) return false;
  if (normalizeRoomId(roomId) === HUB_ROOM_ID && isHubSpawnSafeZone(ex, ez)) return false;
  if (normalizeRoomId(roomId) === HUB_ROOM_ID && isHubSpawnSafeZone(frontX, frontZ))
    return false;
  if (getSignboardAt(roomId, gx, gz)) return false;
  if (roomTileOccupiedByPlayerOtherThan(roomId, gx, gz, null)) return false;
  if (roomTileOccupiedByPlayerOtherThan(roomId, ex, ez, neighborsIgnoreOccupantCompact))
    return false;
  if (
    roomTileOccupiedByPlayerOtherThan(
      roomId,
      frontX,
      frontZ,
      neighborsIgnoreOccupantCompact
    )
  ) {
    return false;
  }
  return true;
}

function placePendingGateAt(
  conn: ClientConn,
  roomId: string,
  x: number,
  z: number,
  exitDir: number,
  colorRgb: number
): boolean {
  const address = conn.address;
  if (isInviteLobbyRoomId(normalizeRoomId(roomId))) return false;
  if (!canPlaceBlocksInRoom(roomId, address)) return false;
  if (normalizeRoomId(roomId) === CANVAS_ROOM_ID) return false;
  if (!hasRoom(roomId)) return false;

  const placed = placedMap(roomId);
  const extra = extraFloorMap(roomId);
  const br = baseRemovedReadonly(roomId);
  const nw = noWalkReadonly(roomId);

  const yLevel = nextOpenStackLevel(placed, x, z);
  if (yLevel !== 0) return false;

  if (!canPlaceTeleporterFoot(roomId, x, z, placed, extra, br, nw)) return false;

  const dirIdx = Math.max(0, Math.min(3, Math.floor(exitDir)));
  /** Swing variant removed from UX; hinge direction is derived from exit side on the client. */
  const faceIdx = 0;
  const [dx, dz] = CARDINAL_DIRS[dirIdx]!;
  const ex = x + dx;
  const ez = z + dz;
  if (
    !gateExitNeighborLayoutValid(
      roomId,
      x,
      z,
      ex,
      ez,
      compactAddress(address)
    )
  ) {
    return false;
  }

  const k = blockKey(x, z, 0);
  const who = compactAddress(address);
  placed.set(k, {
    passable: false,
    half: false,
    quarter: false,
    hex: false,
    pyramid: false,
    pyramidBaseScale: 1,
    hexRadiusScale: 1,
    sphere: false,
    sphereRadiusScale: 1,
    ramp: false,
    rampDir: faceIdx,
    colorRgb: clampColorRgb(colorRgb),
    locked: false,
    gate: {
      adminAddress: who,
      authorizedAddresses: [who],
      exitX: ex,
      exitZ: ez,
    },
  });
  const nRoom = normalizeRoomId(roomId);
  const dTile = obstacleTileFromPlaced(nRoom, k);
  if (dTile) {
    broadcast(nRoom, {
      type: "obstaclesDelta",
      roomId: nRoom,
      add: [dTile],
      remove: [],
    });
  }
  scheduleRoomSave(roomId, "gate");
  logGameplayEvent(conn.sessionId, address, nRoom, "place_gate", {
    x,
    z,
    exitX: ex,
    exitZ: ez,
    exitDir: dirIdx,
    faceDir: faceIdx,
    colorRgb: clampColorRgb(colorRgb),
  });
  return true;
}

function placeUnlockPadAt(
  conn: ClientConn,
  roomId: string,
  x: number,
  z: number,
  colorRgb: number,
  configOverrides?: Partial<UnlockPadConfig>
): boolean {
  const address = conn.address;
  if (!isAdmin(address)) return false;
  if (isInviteLobbyRoomId(normalizeRoomId(roomId))) return false;
  if (!canPlaceBlocksInRoom(roomId, address)) return false;
  if (normalizeRoomId(roomId) === CANVAS_ROOM_ID) return false;
  if (!hasRoom(roomId)) return false;

  const placed = placedMap(roomId);
  const extra = extraFloorMap(roomId);
  const br = baseRemovedReadonly(roomId);
  const nw = noWalkReadonly(roomId);

  const yLevel = nextOpenStackLevel(placed, x, z);
  if (yLevel !== 0) return false;
  if (!canPlaceTeleporterFoot(roomId, x, z, placed, extra, br, nw)) return false;

  for (const c of rooms.get(normalizeRoomId(roomId))?.values() ?? []) {
    const st = snapToTile(c.player.x, c.player.z);
    if (st.x === x && st.z === z) return false;
  }

  const unlockPad = defaultUnlockPadConfig({
    ...configOverrides,
    proofMode: isTutorialRuntimeRoomId(roomId)
      ? "optimistic"
      : (configOverrides?.proofMode ?? "payment_intent"),
  });
  const normalized = normalizeUnlockPadConfig(unlockPad);
  if (!normalized) return false;

  const k = blockKey(x, z, 0);
  placed.set(k, {
    passable: false,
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
    colorRgb: clampColorRgb(colorRgb),
    locked: false,
    unlockPad: normalized,
  });
  const nRoom = normalizeRoomId(roomId);
  const dTile = obstacleTileFromPlaced(nRoom, k);
  if (dTile) {
    broadcast(nRoom, {
      type: "obstaclesDelta",
      roomId: nRoom,
      add: [dTile],
      remove: [],
    });
  }
  scheduleRoomSave(roomId, "unlockPad");
  logGameplayEvent(conn.sessionId, address, nRoom, "place_unlock_pad", {
    x,
    z,
    instanceId: normalized.instanceId,
    proofMode: normalized.proofMode,
    amountLuna: normalized.amountLuna,
  });
  return true;
}

/** Last roll of each die, by its block. Every roll writes a new block, so an entry never outlives its roll. */
const dieRolls = new WeakMap<PlacedProps, DieRoll>();

/** Who rolled it and how long it stays that way: for players in the room, not in saves or room previews. */
function withDieRoll(tile: ObstacleTile, props: PlacedProps): ObstacleTile {
  const roll = tile.die && rollWire(dieRolls.get(props), Date.now());
  return roll ? { ...tile, die: { ...tile.die!, roll } } : tile;
}

/** Floor a die may lie on or roll over. Not `stackEntriesAt`: that walks every block in the room. */
function isFreeForDie(roomId: string, placed: ReadonlyMap<string, PlacedProps>, x: number, z: number): boolean {
  if (!isWalkableForRoom(roomId, x, z)) return false;
  if (placed.has(tileKey(x, z)) || getSignboardAt(roomId, x, z)) return false;
  for (let y = 0; y <= STACK_MAX_LEVEL; y++) if (placed.has(blockKey(x, z, y))) return false;
  if (normalizeRoomId(roomId) === HUB_ROOM_ID && isHubSpawnSafeZone(x, z)) return false;
  return !getDoorsForRoom(roomId).some((d) => d.x === x && d.z === z);
}

/** On the map every plot is somebody's own ground; elsewhere the room is one ground. */
function onSameGround(roomId: string, a: { x: number; z: number }, b: { x: number; z: number }): boolean {
  const world = landWorld(roomId);
  return !world || world.zoneAt(a.x, a.z)?.id === world.zoneAt(b.x, b.z)?.id;
}

function placeDieAt(conn: ClientConn, roomId: string, address: string, x: number, z: number): "ok" | "blocked" | "limit" {
  const placed = placedMap(roomId);
  if (!isFreeForDie(roomId, placed, x, z)) return "blocked";
  for (const c of roomOf(roomId).values()) {
    const st = snapToTile(c.player.x, c.player.z);
    if (st.x === x && st.z === z) return "blocked";
  }
  let dice = 0;
  for (const [k, props] of placed) {
    if (!props.die) continue;
    const [dx, dz] = k.split(",").map(Number);
    if (onSameGround(roomId, { x: dx!, z: dz! }, { x, z })) dice++;
  }
  if (dice >= MAX_DICE) return "limit";
  const k = blockKey(x, z, 0);
  placed.set(k, {
    passable: true,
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
    colorRgb: 0xffffff,
    die: newDie(x, z),
  });
  const tile = obstacleTileFromPlaced(roomId, k);
  if (tile) broadcast(roomId, { type: "obstaclesDelta", roomId, add: [tile], remove: [] });
  scheduleRoomSave(roomId, "placeBlock");
  logGameplayEvent(conn.sessionId, address, roomId, "place_die", { x, z });
  return "ok";
}

/** A player walking on the floor sets the die in front of them rolling. */
function tickDieContact(roomId: string, conn: ClientConn, placed: Map<string, PlacedProps>, now: number): void {
  if (conn.streamObserver || conn.adminInvisible || conn.spectatingMatchId) return;
  const pose = playerPoseNow(conn, now, roomId, placed);
  const from = pose.y < 0.2 ? tileAhead(pose) : null;
  if (!from || !isWalkingTo(pose, from)) return;
  const fromKey = blockKey(from.x, from.z, 0);
  const props = placed.get(fromKey);
  if (!props?.die || now < (dieRolls.get(props)?.until ?? 0)) return;

  // Not onto anybody, nor to where this player is still going: they would walk through it.
  const taken = new Set(conn.pathQueue.map((t) => tileKey(t.x, t.z)));
  for (const c of roomOf(roomId).values()) {
    const st = snapToTile(c.player.x, c.player.z);
    taken.add(tileKey(st.x, st.z));
  }
  const to = rollTo({
    from,
    push: pose,
    home: { x: props.die.homeX, z: props.die.homeZ },
    mayEnter: (x, z) => isFreeForDie(roomId, placed, x, z) && onSameGround(roomId, from, { x, z }),
    taken: (x, z) => taken.has(tileKey(x, z)),
  });
  const ms = rollMs(from, to);
  const rolled: PlacedProps = { ...props, die: { ...props.die, face: rollFace() } };
  const roll: DieRoll = {
    address: conn.player.address,
    displayName: conn.player.displayName,
    until: now + ms + DIE_REST_MS,
  };
  dieRolls.set(rolled, roll);
  const toKey = blockKey(to.x, to.z, 0);
  placed.delete(fromKey);
  placed.set(toKey, rolled);
  const tile = obstacleTileFromPlaced(roomId, toKey);
  if (!tile) return;
  // No save of its own: a walk through a room would write the whole room every second. Where
  // the die lies goes along with the next save, and with the one at shutdown.
  broadcast(roomId, {
    type: "obstaclesDelta",
    roomId,
    add: [{ ...tile, die: { ...tile.die!, roll: { ...rollWire(roll, now)!, from: { ...from, ms } } } }],
    remove: toKey === fromKey ? [] : [fromKey],
  });
}

const SALE_DISPLAY_FOOT_COLOR_RGB = 0x3a4554;

function findSaleDisplayFootKey(
  placed: ReadonlyMap<string, PlacedProps>,
  saleDisplayId: string
): string | null {
  for (const [k, props] of placed) {
    if (props.saleDisplayId === saleDisplayId) return k;
  }
  return null;
}

/** True when the column can host a new Sale Display foot (exclusive passable slab). */
function canClaimSaleDisplayFoot(
  roomId: string,
  x: number,
  z: number,
  placed: Map<string, PlacedProps>
): boolean {
  if (nextOpenStackLevel(placed, x, z) !== 0) return false;
  const extra = extraFloorMap(roomId);
  const br = baseRemovedReadonly(roomId);
  const nw = noWalkReadonly(roomId);
  if (!canPlaceTeleporterFoot(roomId, x, z, placed, extra, br, nw)) return false;
  for (const c of rooms.get(normalizeRoomId(roomId))?.values() ?? []) {
    const st = snapToTile(c.player.x, c.player.z);
    if (st.x === x && st.z === z) return false;
  }
  return true;
}

function writeSaleDisplayFoot(
  roomId: string,
  x: number,
  z: number,
  saleDisplayId: string
): ObstacleTile | null {
  const placed = placedMap(roomId);
  const k = blockKey(x, z, 0);
  placed.set(k, {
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
    colorRgb: SALE_DISPLAY_FOOT_COLOR_RGB,
    locked: true,
    saleDisplayId,
  });
  scheduleRoomSave(roomId, "saleDisplay");
  return obstacleTileFromPlaced(normalizeRoomId(roomId), k);
}

function removeSaleDisplayFootById(
  roomId: string,
  saleDisplayId: string
): string[] {
  const placed = placedMap(roomId);
  const k = findSaleDisplayFootKey(placed, saleDisplayId);
  if (!k) return [];
  placed.delete(k);
  scheduleRoomSave(roomId, "saleDisplay");
  return [k];
}

function tickExpiredGatesForRoom(roomId: string, now: number): boolean {
  const placed = roomPlaced.get(roomId);
  if (!placed) return false;
  const addTiles: ObstacleTile[] = [];
  for (const k of timedBlockKeys(placed)) {
    const v = placed.get(k);
    if (!v?.gateOpen || now < v.gateOpen.untilMs) continue;
    const { gateOpen: _go, ...rest } = v;
    placed.set(k, rest as PlacedProps);
    const d = obstacleTileFromPlaced(roomId, k);
    if (d) addTiles.push(d);
  }
  if (addTiles.length === 0) return false;
  broadcast(roomId, {
    type: "obstaclesDelta",
    roomId,
    add: addTiles,
    remove: [],
  });
  scheduleRoomSave(roomId, "gateExpiry");
  return true;
}

/** Set `gateOpen`, broadcast obstacle delta, persist - shared by successful opens and blocked swing UX. */
function applyGateOpenForTile(
  roomId: string,
  tileKey: string,
  base: PlacedProps,
  openerCompact: string,
  now: number
): void {
  const placed = placedMap(roomId);
  placed.set(tileKey, {
    ...base,
    gateOpen: {
      openedBy: openerCompact,
      untilMs: now + GATE_OPEN_PASS_MS,
    },
  });
  const dTile = obstacleTileFromPlaced(roomId, tileKey);
  if (dTile) {
    broadcast(roomId, {
      type: "obstaclesDelta",
      roomId,
      add: [dTile],
      remove: [],
    });
  }
  scheduleRoomSave(roomId, "gate");
}

function handleCanvasPortalEntry(conn: ClientConn, room: Map<string, ClientConn>): void {
  const alreadyFinished = canvasFinishers.some((f) => f.address === conn.address);
  if (alreadyFinished) return;
  const position = canvasFinishers.length + 1;
  const displayName = conn.displayName || walletDisplayName(conn.address);
  canvasFinishers.push({
    address: conn.address,
    displayName,
    timestamp: Date.now(),
  });
  logDeed({ address: conn.address, kind: "maze_finished", payload: { position } });
  const roundStartedAt = canvasTimerEndTime - CANVAS_TIMER_DURATION_MS;
  if (canvasTimerActive && Number.isFinite(roundStartedAt) && roundStartedAt > 0) {
    const elapsedMs = Math.max(1, Date.now() - roundStartedAt);
    const rec = recordMazeCompletion(conn.address, elapsedMs);
    if (rec.improved) {
      const sec = (rec.record.bestMs / 1000).toFixed(2);
      wsSafeSend(conn.ws, {
        type: "chat",
        from: "System",
        fromAddress: "",
        text: `New personal best in The Maze: ${sec}s`,
        at: Date.now(),
      });
    }
  }

  const suffix =
    position === 1 ? "st" : position === 2 ? "nd" : position === 3 ? "rd" : "th";

  broadcast(CANVAS_ROOM_ID, {
    type: "chat",
    from: "System",
    fromAddress: "",
    text: `${displayName} finished The Maze in ${position}${suffix} place!`,
    at: Date.now(),
  });

  let mazePaidLuna: bigint | null = null;
  if (position === 1) {
    const mazeRewardClaimId = `maze-first-${canvasTimerEndTime}-${conn.address}`;
    const earn = enqueueGameplayPayIntent(
      {
        claimId: mazeRewardClaimId,
        recipientAddress: conn.address,
        amountLuna: LUNA_PER_NIM,
        roomId: CANVAS_ROOM_ID,
        tileKey: "maze-first-place",
        txMessage: "You won The Maze on Nimiq.Space!",
      },
      totalPointsForWallet(conn.address)
    );
    mazePaidLuna = earn.payLuna;
    if (earn.payLuna > 0n) {
      logGameplayEvent(conn.sessionId, conn.address, CANVAS_ROOM_ID, "gameplay_nim_earned", {
        claimId: mazeRewardClaimId,
        amountLuna: earn.payLuna.toString(),
        source: "maze",
      });
      const nim = (Number(earn.payLuna) / Number(LUNA_PER_NIM)).toFixed(4);
      wsSafeSend(conn.ws, {
        type: "chat",
        from: "System",
        fromAddress: "",
        text: earn.allowanceBound
          ? `You earned ${nim} NIM (daily earn allowance) - "Reward for 1st place in The Maze Nimiq.Space"`
          : `You earned ${nim} NIM - "Reward for 1st place in The Maze Nimiq.Space"`,
        at: Date.now(),
      });
    } else {
      wsSafeSend(conn.ws, {
        type: "chat",
        from: "System",
        fromAddress: "",
        text: "Daily earn allowance reached - no NIM for this Maze win today.",
        at: Date.now(),
      });
    }
  }

  console.log(`[canvas] Player ${displayName} finished in position ${position}`);

  setTimeout(() => {
    const current = room.get(conn.address);
    if (current) {
      teleportPlayer(current, HUB_ROOM_ID, 0, 0);
      if (position === 1 && mazePaidLuna !== null && mazePaidLuna > 0n) {
        const nim = (Number(mazePaidLuna) / Number(LUNA_PER_NIM)).toFixed(4);
        broadcast(HUB_ROOM_ID, {
          type: "chat",
          from: displayName,
          fromAddress: conn.address,
          text: `Just won ${nim} NIM from The Maze!`,
          at: Date.now(),
        });
      }
    }
  }, 1500);
}

/** Whose socket it is, for what is only known by the answer that is sent. */
const connOfSocket = new WeakMap<WebSocket, ClientConn>();

/** Event Log: the server told this player no. */
function logRefusal(ws: WebSocket, refusal: Refusal): void {
  const conn = connOfSocket.get(ws);
  const roomId = conn && findPlayerRoom(conn.address);
  if (!conn || !roomId || conn.streamObserver) return;
  const { log, skipped } = noteRefusal(conn.refusalLog, refusal, Date.now());
  if (!log) return;
  logGameplayEvent(conn.sessionId, conn.address, roomId, REPLAY_EVENT_KINDS.refused, {
    ...refusal,
    ...(skipped > 0 ? { skipped } : {}),
  });
}

/** Event Log: something a player did, wherever they are now. */
function logDeed({ address, kind, payload }: Deed): void {
  const c = findConnByWallet(address);
  const roomId = c && findPlayerRoom(c.address);
  if (c && roomId && !c.streamObserver) logGameplayEvent(c.sessionId, c.address, roomId, kind, payload);
}

function wsSafeSend(ws: WebSocket, msg: OutMsg): void {
  if (ws.readyState !== 1) return;
  const refusal = refusalOf(msg);
  if (refusal) logRefusal(ws, refusal);
  const to = connOfSocket.get(ws)?.address;
  const deed = to && deedOf(msg, to);
  if (deed) logDeed(deed);
  sendPayload(ws, msg.type, JSON.stringify(msg));
}

/** Takes over 2 s at 100 kbit/s, or much less where it is compressed. */
const BIG_MESSAGE_CHARS = 32 * 1024;

function sendPayload(ws: WebSocket, type: OutMsg["type"], payload: string): void {
  // Every `welcome`, so that a client knows from the start that this server announces them.
  if (type === "welcome" || payload.length >= BIG_MESSAGE_CHARS) {
    wsSafeSend(ws, { type: "bigMessageNext", chars: payload.length });
  }
  recordGameWsOutbound(type, Buffer.byteLength(payload, "utf8"), 1);
  ws.send(payload);
}

type WelcomeMsg = Extract<OutMsg, { type: "welcome" }>;
type WelcomeTileLists = ReturnType<typeof welcomeSpatialLists>;

type CachedJson = { key: string | number; json: string };
/**
 * JSON of the big tile lists in a room's welcome, which are the same for every joiner. Reused
 * while the maps they come from keep their `version`; dropped once the room is empty.
 */
const welcomeTilesJson = new Map<string, Record<"blocks" | "floor" | "colors", CachedJson>>();

function reuseJson(hit: CachedJson | undefined, key: string | number, build: () => unknown): CachedJson {
  return hit?.key === key ? hit : { key, json: JSON.stringify(build()) };
}

function mapVersion(m: Map<string, unknown> | undefined): number {
  if (!m) return 0;
  // Only ChunkIndexedMap tracks edits; any other Map gets a new number, so it is never reused.
  return m instanceof ChunkIndexedMap ? m.version : -Math.random();
}

/** `spatial`: the joiner's own chunks in a very big room, otherwise null for the whole room. */
function sendWelcome(
  ws: WebSocket,
  roomId: string,
  spatial: WelcomeTileLists | null,
  msg: Omit<WelcomeMsg, keyof WelcomeTileLists>
): void {
  if (spatial) return wsSafeSend(ws, { ...msg, ...spatial });
  if (ws.readyState !== 1) return;
  const hit = welcomeTilesJson.get(roomId);
  const privateTargets = privateTargetsIn(roomId);
  const tiles = {
    // Blocks also carry the id of a signpost on their tile, which lives in another store. They
    // look different while a gold room is on, and when a room they lead to is private, without the
    // saved ones changing.
    blocks: reuseJson(
      hit?.blocks,
      JSON.stringify([
        mapVersion(roomPlaced.get(roomId)),
        goldRooms?.look(roomId) ?? "",
        privateTargets,
        ...getSignboardsForRoom(roomId).map((s) => [s.id, s.x, s.z]),
      ]),
      () => obstaclesToList(roomId)
    ),
    floor: reuseJson(hit?.floor, mapVersion(roomExtraFloor.get(roomId)), () => extraFloorToList(roomId)),
    colors: reuseJson(hit?.colors, mapVersion(roomBaseFloorColors.get(roomId)), () =>
      baseFloorColorToList(roomId)
    ),
  };
  welcomeTilesJson.set(roomId, tiles);
  const knows = knowsPrivateRoom(connOfSocket.get(ws)?.address ?? "");
  const blocks = privateTargets.some(knows)
    ? JSON.stringify(withPrivateTargets(roomId, obstaclesToList(roomId), knows))
    : tiles.blocks.json;
  const rest = JSON.stringify({
    ...msg,
    removedBaseFloorTiles: removedBaseFloorToList(roomId),
    noWalkFloorTiles: listRoomNoWalkFloor(roomId),
  });
  sendPayload(
    ws,
    msg.type,
    `${rest.slice(0, -1)},"obstacles":${blocks},"extraFloorTiles":${tiles.floor.json},"baseFloorColorTiles":${tiles.colors.json}}`
  );
  // Not in the list above: that is kept, and the time a result still stands runs on.
  const rolls: ObstacleTile[] = [];
  for (const [k, v] of roomPlaced.get(roomId) ?? []) {
    const tile = v.die && dieRolls.has(v) ? obstacleTileFromPlaced(roomId, k) : null;
    const told = tile && withDieRoll(tile, v);
    if (told?.die?.roll) rolls.push(told);
  }
  if (rolls.length > 0) wsSafeSend(ws, { type: "obstaclesDelta", roomId, add: rolls, remove: [] });
}

function dropWelcomeTilesOfEmptyRooms(): void {
  for (const roomId of welcomeTilesJson.keys()) {
    if (!rooms.get(roomId)?.size) welcomeTilesJson.delete(roomId);
  }
}

function startCanvasTimer(): void {
  canvasTimerEndTime = Date.now() + CANVAS_TIMER_DURATION_MS;
  canvasTimerActive = true;
  canvasCountdownActive = false;
  canvasCooldownActive = false; // Clear any cooldown when round starts
  canvasPlayerSteps.clear();
  canvasFinishers.length = 0; // Clear finishers for new round
  console.log(`[canvas] Timer started, ends at ${new Date(canvasTimerEndTime).toISOString()}`);
  
  // Announce round start to all players in canvas room
  broadcast(CANVAS_ROOM_ID, {
    type: "chat",
    from: "System",
    fromAddress: "",
    text: `🏁 Maze round started! 1 minute on the clock - find the blue portal!`,
    at: Date.now(),
  });
  
  // Broadcast timer start to all players in canvas room
  broadcast(CANVAS_ROOM_ID, {
    type: "canvasTimer",
    timeRemaining: CANVAS_TIMER_DURATION_MS,
  });
}

function startCanvasCountdown(): void {
  if (canvasTimerActive || canvasCooldownActive || canvasCountdownActive) return;
  canvasCountdownEndTime = Date.now() + CANVAS_COUNTDOWN_MS;
  canvasCountdownActive = true;
  canvasCountdownLastSecond = Math.ceil(CANVAS_COUNTDOWN_MS / 1000);
  broadcast(CANVAS_ROOM_ID, {
    type: "canvasCountdown",
    text: String(canvasCountdownLastSecond),
    msRemaining: CANVAS_COUNTDOWN_MS,
  });
}

function startCanvasCooldown(): void {
  canvasCooldownEndTime = Date.now() + CANVAS_COOLDOWN_MS;
  canvasCooldownActive = true;
  console.log(`[canvas] Cooldown started, ends at ${new Date(canvasCooldownEndTime).toISOString()}`);
  
  // Broadcast cooldown to hub/lobby
  broadcast(HUB_ROOM_ID, {
    type: "chat",
    from: "System",
    fromAddress: "",
    text: `The Maze on cooldown for ${CANVAS_COOLDOWN_MS / 1000} seconds...`,
    at: Date.now(),
  });
}

function checkCanvasTimer(): void {
  if (!canvasTimerActive) return;
  
  const now = Date.now();
  const timeRemaining = canvasTimerEndTime - now;
  
  if (timeRemaining <= 0) {
    // Timer expired - end the round
    endCanvasRound();
  }
}

function checkCanvasCountdown(): void {
  if (!canvasCountdownActive) return;
  const now = Date.now();
  const msRemaining = Math.max(0, canvasCountdownEndTime - now);
  if (msRemaining <= 0) {
    canvasCountdownActive = false;
    canvasCountdownLastSecond = -1;
    broadcast(CANVAS_ROOM_ID, {
      type: "canvasCountdown",
      text: "GO!",
      msRemaining: 0,
    });
    startCanvasTimer();
    return;
  }
  const sec = Math.ceil(msRemaining / 1000);
  if (sec === canvasCountdownLastSecond) return;
  canvasCountdownLastSecond = sec;
  const text = String(sec);
  broadcast(CANVAS_ROOM_ID, {
    type: "canvasCountdown",
    text,
    msRemaining,
  });
}

function checkCanvasCooldown(): void {
  if (!canvasCooldownActive) return;
  
  const now = Date.now();
  if (now >= canvasCooldownEndTime) {
    canvasCooldownActive = false;
    console.log(`[canvas] Cooldown ended, clearing old claims and generating new maze`);
    
    // Clear all canvas claims before opening the maze for the new round
    clearAllClaims();
    
    // Broadcast the cleared canvas to all players
    broadcast(CANVAS_ROOM_ID, {
      type: "canvasClaim",
      x: -1,
      z: -1,
      address: "",
    });
    broadcast(HUB_ROOM_ID, {
      type: "canvasClaim",
      x: -1,
      z: -1,
      address: "",
    });
    
    // Generate a new maze for the next round
    generateCanvasMaze();
    
    // Announce canvas is ready
    broadcast(HUB_ROOM_ID, {
      type: "chat",
      from: "System",
      fromAddress: "",
      text: `The Maze is now open! 🎮`,
      at: Date.now(),
    });
  }
}

function endCanvasRound(): void {
  canvasTimerActive = false;
  canvasRoundEnding = true;
  console.log(`[canvas] Round ended`);

  const canvasRoom = rooms.get(CANVAS_ROOM_ID);
  if (!canvasRoom) {
    canvasRoundEnding = false;
    return;
  }

  /** Start cooldown immediately so hub players cannot enter during the evacuation delay. */
  startCanvasCooldown();
  
  // If there are finishers, announce the winner (first to finish)
  if (canvasFinishers.length > 0) {
    const winner = canvasFinishers[0];
    if (winner) {
      const message = `Time's up! ${winner.displayName} won by finishing first! Returning to the Commons...`;
      
      // Broadcast to canvas room
      broadcast(CANVAS_ROOM_ID, {
        type: "chat",
        from: "System",
        fromAddress: "",
        text: message,
        at: Date.now(),
      });
      
      // Announce overall winner in hub
      broadcast(HUB_ROOM_ID, {
        type: "chat",
        from: winner.displayName,
        fromAddress: winner.address,
        text: `won The Maze challenge! 🏆`,
        at: Date.now(),
      });
    }
  } else {
    // No one finished, announce player with most steps
    let topPlayer = "";
    let maxSteps = 0;
    for (const [address, steps] of canvasPlayerSteps) {
      if (steps > maxSteps) {
        maxSteps = steps;
        topPlayer = address;
      }
    }
    
    if (topPlayer) {
      const playerName = canvasRoom.get(topPlayer)?.player.displayName || walletDisplayName(topPlayer);
      const message = `Time's up! ${playerName} explored the most with ${maxSteps} steps! Returning to the Commons...`;
      
      broadcast(CANVAS_ROOM_ID, {
        type: "chat",
        from: "System",
        fromAddress: "",
        text: message,
        at: Date.now(),
      });
    } else {
      broadcast(CANVAS_ROOM_ID, {
        type: "chat",
        from: "System",
        fromAddress: "",
        text: "Time's up! Returning to the Commons...",
        at: Date.now(),
      });
    }
  }
  
  // Teleport all remaining players to hub after short delay
  setTimeout(() => {
    const playersToTeleport = Array.from(canvasRoom.values());
    for (const conn of playersToTeleport) {
      teleportPlayer(conn, HUB_ROOM_ID, 0, 0);
    }
    
    // Reset for next round
    canvasPlayerSteps.clear();
    canvasFinishers.length = 0;

    canvasRoundEnding = false;
  }, 2000);
}

function teleportAllInRoomToHub(roomIdRaw: string): void {
  const roomId = normalizeRoomId(roomIdRaw);
  const room = rooms.get(roomId);
  if (!room || room.size === 0) return;
  const occupants = [...room.values()];
  for (const conn of occupants) {
    teleportPlayer(conn, HUB_ROOM_ID, 0, 0);
  }
}

let publicDirectoryLayoutSig = "";
/** Room tick is 50ms; refresh occupancy about once every 5 seconds. */
let directoryHotSyncTicks = 0;
const DIRECTORY_HOT_SYNC_EVERY_TICKS = 100;
/** Which rooms stand on the podium, and when likes were last re-ranked. */
let directoryPodiumHold: {
  assignedAtMs: number;
  roomIds: string[];
} | null = null;

function directoryRankingWire(now = Date.now()) {
  return directoryRankingSchedule(
    now,
    directoryHotSyncTicks,
    TICK_MS,
    DIRECTORY_HOT_SYNC_EVERY_TICKS
  );
}

/** Tell people in the hall when the next popularity rebind is. */
function broadcastDirectoryRanking(now = Date.now()): void {
  const occupants = rooms.get(PUBLIC_DIRECTORY_ROOM_ID);
  if (!occupants || occupants.size === 0) return;
  const schedule = directoryRankingWire(now);
  broadcast(PUBLIC_DIRECTORY_ROOM_ID, {
    type: "directoryRanking",
    nextAtMs: schedule.nextAtMs,
    serverNowMs: schedule.serverNowMs,
    intervalMs: schedule.intervalMs,
  });
}

/**
 * Paint the podium pad. Tiles an admin has removed stay removed. Returns the
 * tiles whose color changed so the hall can be told without a full floor sync.
 */
function syncDirectoryPodiumFloor(): { x: number; z: number; colorRgb: number }[] {
  const colors = baseFloorColorMap(PUBLIC_DIRECTORY_ROOM_ID);
  const removed = baseRemovedReadonly(PUBLIC_DIRECTORY_ROOM_ID);
  const add: { x: number; z: number; colorRgb: number }[] = [];
  for (const tile of directoryPodiumFloorTiles()) {
    if (!isBaseTile(tile.x, tile.z, PUBLIC_DIRECTORY_ROOM_ID)) continue;
    const key = tileKey(tile.x, tile.z);
    if (removed?.has(key)) continue;
    if (colors.get(key) === DIRECTORY_PODIUM_FLOOR_RGB) continue;
    colors.set(key, DIRECTORY_PODIUM_FLOOR_RGB);
    add.push({ x: tile.x, z: tile.z, colorRgb: DIRECTORY_PODIUM_FLOOR_RGB });
  }
  return add;
}

/**
 * Rebind Public Directory teleporters onto the tiles already in the hall.
 * Admin moves behind the podium stay. Tiles in the podium precinct are cleared
 * so the top five stand alone. People in the hall get an obstacle delta (and
 * the grown bounds) when the binding or the slot set changes.
 */
function syncPublicDirectoryRoom(): void {
  const listings = [];
  for (const room of listDynamicRooms()) {
    if (!room.isPublic) continue;
    const custom = getDynamicRoomJoinSpawn(room.id);
    const cx =
      custom?.x ?? Math.floor((room.bounds.minX + room.bounds.maxX) / 2);
    const cz =
      custom?.z ?? Math.floor((room.bounds.minZ + room.bounds.maxZ) / 2);
    listings.push({
      id: room.id,
      displayName: room.displayName.trim() || room.id,
      thumbsUpCount: getRoomThumbsUpCount(room.id),
      playerCount: countRealPlayersInRoom(room.id),
      spawnX: cx,
      spawnZ: cz,
      ownerAddress: room.ownerAddress,
    });
  }
  const placed = placedMap(PUBLIC_DIRECTORY_ROOM_ID);
  const existing: { x: number; z: number }[] = [];
  const occupied = new Set<string>();
  for (const [key, props] of placed) {
    const coords = parsePlacedKey(key);
    if (!coords || coords.y !== 0) continue;
    if (props.teleporter) existing.push({ x: coords.x, z: coords.z });
    else occupied.add(`${coords.x},${coords.z}`);
  }
  const podium = nextDirectoryPodium(listings, directoryPodiumHold, Date.now());
  directoryPodiumHold = podium.hold;
  const layout = reconcilePublicDirectory(
    listings,
    existing,
    occupied,
    podium.podium
  );
  const podiumFloor = syncDirectoryPodiumFloor();
  const b = layout.bounds;
  const sig = `${b.minX},${b.maxX},${b.minZ},${b.maxZ}|${podium.hold.roomIds.join(",")}|${layout.teleporters
    .map(
      (t) =>
        `${t.x},${t.z},${t.targetRoomId},${t.targetRoomDisplayName},${t.targetRoomOwnerAddress ?? ""},${directoryShownPlayerCount(
          t.targetRoomId,
          t.playerCount,
          process.env.NODE_ENV !== "production"
        )},${t.playerCount > 0 ? 1 : 0},${t.targetX},${t.targetZ}`
    )
    .join(";")}`;
  if (podiumFloor.length > 0) {
    scheduleRoomSave(PUBLIC_DIRECTORY_ROOM_ID, "directory");
    const occupants = rooms.get(PUBLIC_DIRECTORY_ROOM_ID);
    if (occupants && occupants.size > 0) {
      broadcast(PUBLIC_DIRECTORY_ROOM_ID, {
        type: "baseFloorColorDelta",
        roomId: PUBLIC_DIRECTORY_ROOM_ID,
        add: podiumFloor,
        remove: [],
      });
    }
  }
  if (sig === publicDirectoryLayoutSig) return;

  const desired = new Set(
    layout.teleporters.map((slot) => blockKey(slot.x, slot.z, 0))
  );
  const remove: string[] = [];
  for (const [key, props] of placed) {
    if (!props.teleporter || desired.has(key)) continue;
    placed.delete(key);
    remove.push(...obstacleRemovalKeysForPlacedKey(key));
  }
  const add = [];
  for (const slot of layout.teleporters) {
    const key = blockKey(slot.x, slot.z, 0);
    const prev = placed.get(key);
    placed.set(
      key,
      teleporterPlacedProps(
        {
          targetRoomId: slot.targetRoomId,
          targetX: slot.targetX,
          targetZ: slot.targetZ,
          targetRoomDisplayName: slot.targetRoomDisplayName,
          ...(slot.targetRoomOwnerAddress
            ? { targetRoomOwnerAddress: slot.targetRoomOwnerAddress }
            : {}),
          targetRoomPlayerCount: directoryShownPlayerCount(
            slot.targetRoomId,
            slot.playerCount,
            process.env.NODE_ENV !== "production"
          ),
          targetRoomOccupied: slot.playerCount > 0,
        },
        prev ? resolveBlockColorRgb(prev) : undefined
      )
    );
    const tile = obstacleTileFromPlaced(PUBLIC_DIRECTORY_ROOM_ID, key);
    if (tile) add.push(tile);
  }
  publicDirectoryLayoutSig = sig;
  scheduleRoomSave(PUBLIC_DIRECTORY_ROOM_ID, "directory");
  const occupants = rooms.get(PUBLIC_DIRECTORY_ROOM_ID);
  if (!occupants || occupants.size === 0) return;
  broadcast(PUBLIC_DIRECTORY_ROOM_ID, {
    type: "obstaclesDelta",
    roomId: PUBLIC_DIRECTORY_ROOM_ID,
    add,
    remove,
    roomBounds: b,
  });
}

// ---------------------------------------------------------------------------
// wilds: dev gathering / building / PvE room runtime glue (engine lives in ./wilds)
// ---------------------------------------------------------------------------

let wildsWorldInst: WildsWorld | null = null;
let wildsLastTickAt = 0;

/**
 * The Shaper's Atelier is code-defined: re-apply its floor tint + furniture No-Walk before each
 * welcome (cheap, ~400 tiles) so a persisted room snapshot can never drift from the layout.
 */
function ensureShaperAtelierLayout(roomId: string): void {
  if (!isCosmeticGalleryRoom(roomId)) return;
  const colors = baseFloorColorMap(roomId);
  colors.clear();
  for (const t of atelierFloorColors()) colors.set(tileKey(t.x, t.z), t.colorRgb);
  replaceRoomNoWalkFloor(roomId, atelierBlockedTiles());
}

/** Seed a zone's code-defined map (floor tint + water / wall / node / gate No-Walk) per boot. */
function seedWildsRoomLayout(zone: WildsZoneDef): void {
  const colors = baseFloorColorMap(zone.roomId);
  colors.clear();
  for (const t of wildsFloorColors(zone)) colors.set(tileKey(t.x, t.z), t.colorRgb);
  replaceRoomNoWalkFloor(zone.roomId, wildsStaticBlockedTiles(zone));
}

/** Pale stone, in case a client paints no look of its own over it. */
const OVERSPACE_FLOOR_RGB = 0xb9c3d3;

/** The Overspace island: round, plain ground (each look paints its own) and scenery to walk around. */
function seedOverspaceLayout(): void {
  const base = baseFloorColorMap(OVERSPACE_ROOM_ID);
  base.clear();
  for (let x = OVERSPACE_BOUNDS.minX; x <= OVERSPACE_BOUNDS.maxX; x++) {
    for (let z = OVERSPACE_BOUNDS.minZ; z <= OVERSPACE_BOUNDS.maxZ; z++) base.set(tileKey(x, z), OVERSPACE_FLOOR_RGB);
  }
  const extra = extraFloorMap(OVERSPACE_ROOM_ID);
  extra.clear();
  for (const t of overspaceExtraFloor()) extra.set(tileKey(t.x, t.z), OVERSPACE_FLOOR_RGB);
  replaceRoomNoWalkFloor(OVERSPACE_ROOM_ID, OVERSPACE_SCENERY);
}

/**
 * What is left to walk of a route that starts on the player's own tile. When that tile is the whole
 * route (a click on the tile being crossed), it is the way to its middle, or nothing from there.
 */
function walkAlongRoute(
  p: Pick<PlayerState, "x" | "z">,
  route: { x: number; z: number; layer: 0 | 1 }[]
): { x: number; z: number; layer: 0 | 1 }[] {
  if (route.length > 1) return route.slice(1);
  return route.filter((t) => Math.hypot(t.x - p.x, t.z - p.z) > ARRIVE_EPS);
}

/**
 * Start a server-side grid walk (same pathfinding as `moveTo`, without the client-intent
 * bookkeeping). Used by Wilds to walk players into range of what they tapped.
 */
function startServerWalk(
  conn: ClientConn,
  roomId: string,
  address: string,
  x: number,
  z: number
): boolean {
  if (conn.frozen) return false;
  const now = Date.now();
  copyAnalyticPoseOntoConn(conn, now, roomId, placedMap(roomId));
  const placed = placedMap(roomId);
  const moverCtx: PathfindMoverContext = { address: compactAddress(address), nowMs: now };
  const startNode = resolvePathfindStartNode(roomId, conn.player, placed, moverCtx);
  if (!startNode) return false;
  const dest = snapToTile(x, z);
  const full = pathfindTerrain(
    startNode.x,
    startNode.z,
    startNode.layer,
    dest.x,
    dest.z,
    0,
    placed,
    extraFloorMap(roomId),
    roomId,
    baseRemovedReadonly(roomId),
    moverCtx,
    noWalkReadonly(roomId)
  );
  if (!full || full.length === 0) return false;
  const walk = walkAlongRoute(conn.player, full);
  if (walk.length === 0) {
    clearConnPathQueue(roomId, address, conn);
    return true;
  }
  conn.pathQueue = walk;
  beginConnPathMove(conn, now, connPathSpeedForRoom(roomId, address, now));
  logAutoWalk(roomId, conn);
  maybeBroadcastMoveOrder(roomId, address, conn);
  return true;
}

/** wilds: who is up in the Overspace, and who is on their way out of it. Null when the Wilds are off. */
const wildsOverspace = WILDS_ENABLED
  ? new Overspace({
      now: () => Date.now(),
      beginLaunch: (address, ms) => {
        const c = roomOf(OVERSPACE_ROOM_ID).get(address);
        if (!c) return;
        // Onto the middle of the portal's tile, and no further until it lets go (see `moveTo`).
        teleportPlayer(c, OVERSPACE_ROOM_ID, OVERSPACE_PORTAL.x, OVERSPACE_PORTAL.z);
        broadcast(OVERSPACE_ROOM_ID, { type: "wildsAscend", address, ms });
      },
      leave: (address) => {
        const c = roomOf(OVERSPACE_ROOM_ID).get(address);
        const start = wildsSpawnFor(WILDS_ROOM_ID);
        if (c) teleportPlayer(c, WILDS_ROOM_ID, start.x, start.z);
      },
    })
  : null;
if (wildsOverspace) seedOverspaceLayout();

function wildsHostFor(zone: WildsZoneDef): WildsHost {
  const roomId = zone.roomId;
  const connOf = (address: string): ClientConn | undefined => roomOf(roomId).get(address);
  const told = new WildsTold();
  let bagsSaid = "";
  const record = (address: string, msg: WildsOutMsg): void => {
    if (!roomRecorder.isRecording(roomId)) return;
    if (msg.type === "wildsBags") {
      // Said to each player in turn; once is enough.
      const bags = wildsWorldInst?.engine(roomId)?.recordedBags() ?? [];
      const sig = bags.map((b) => `${b.id}:${b.count}`).join();
      if (sig !== bagsSaid) roomRecorder.message(roomId, { type: "wildsBags", bags });
      bagsSaid = sig;
      return;
    }
    const line = told.take(address, msg, Date.now());
    if (line) roomRecorder.message(roomId, line);
  };
  return {
    now: () => Date.now(),
    rng: Math.random,
    players: (nowMs) => {
      const placed = placedMap(roomId);
      const out = [];
      for (const c of roomOf(roomId).values()) {
        if (c.streamObserver || c.adminInvisible) continue;
        const pose = playerPoseNow(c, nowMs, roomId, placed);
        out.push({
          address: c.player.address,
          x: pose.x,
          z: pose.z,
          moving: Math.hypot(pose.vx, pose.vz) > 1e-3,
        });
      }
      return out;
    },
    isFloorWalkable: (x, z) => isWalkableForRoom(roomId, x, z),
    hasBlock: (x, z) => tileHasPlacedBlocks(placedMap(roomId), x, z),
    topBlockKey: (x, z) => getTopPlacedAtTile(placedMap(roomId), x, z)?.key ?? null,
    send: (address, msg) => {
      const c = connOf(address);
      if (c) wsSafeSend(c.ws, msg);
      record(address, msg);
    },
    broadcast: (msg) => broadcast(roomId, msg),
    walkTo: (address, x, z) => {
      const c = connOf(address);
      return c ? startServerWalk(c, roomId, address, x, z) : false;
    },
    teleportInRoom: (address, x, z) => {
      const c = connOf(address);
      if (c) teleportPlayer(c, roomId, x, z);
    },
    sendToOverspace: (address) => {
      const c = connOf(address);
      if (!c) return;
      c.lastTeleporterOrigin = undefined;
      wildsOverspace?.admit(address);
      const taken = roomOf(OVERSPACE_ROOM_ID);
      const spot = OVERSPACE_SPAWNS.find((t) => !anyPlayerOnTile(taken, t)) ?? OVERSPACE_SPAWNS[0]!;
      teleportPlayer(c, OVERSPACE_ROOM_ID, spot.x, spot.z);
    },
    travelToZone: (address, targetRoomId, x, z) => {
      const c = connOf(address);
      if (!c) return;
      c.lastTeleporterOrigin = undefined;
      teleportPlayer(c, targetRoomId, x, z);
    },
    placeBlock: (x, z, colorRgb) => {
      const placed = placedMap(roomId);
      const y = nextOpenStackLevel(placed, x, z);
      if (y === null) return null;
      const k = blockKey(x, z, y);
      const prism = normalizeBlockPrismParts({});
      placed.set(k, {
        passable: false,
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
        ...cubeRotationForPlainCube(prism, {}),
        colorRgb,
        locked: false,
      });
      const deltaTile = obstacleTileFromPlaced(roomId, k);
      if (deltaTile) {
        broadcast(roomId, { type: "obstaclesDelta", roomId, add: [deltaTile], remove: [] });
      }
      scheduleRoomSave(roomId, "wildsAdd");
      return k;
    },
    removeBlock: (key) => {
      const placed = placedMap(roomId);
      if (!placed.delete(key)) return false;
      broadcast(roomId, { type: "obstaclesDelta", roomId, add: [], remove: [key] });
      scheduleRoomSave(roomId, "wildsRemove");
      return true;
    },
    displayName: (address) => getEffectivePlayerDisplayName(compactAddress(address)),
    creditNim: (address, luna, reason) => {
      // Seam only: Wilds pays no NIM today. Wire to the payout outbox before enabling a scale.
      console.log(`[wilds] NIM reward not paid (disabled): ${luna} luna ${reason} ${address.slice(0, 9)}…`);
    },
    persist: () => {
      if (wildsWorldInst) scheduleWildsPersist(() => wildsWorldInst!.snapshot());
    },
  };
}

function wildsWorld(): WildsWorld | null {
  if (!WILDS_ENABLED) return null;
  if (wildsWorldInst) return wildsWorldInst;
  for (const zone of WILDS_ZONES) seedWildsRoomLayout(zone);
  wildsWorldInst = new WildsWorld(wildsHostFor, loadWildsSnapshot(), WILDS_NIM_REWARD_SCALE, {
    // A ranked result can land after the player left the Wilds (leaving ends the run).
    notify: (address, msg) => {
      const c = findConnByWallet(address);
      if (c) wsSafeSend(c.ws, msg);
    },
    progress: (address, ev) => {
      if (ev.type === "kill") logDeed(wildsKill(address, ev));
      else if (ev.type === "barrier") logDeed({ address, kind: "wilds_gate_opened", payload: {} });
      recordWildsProgress(address, ev, achievementUnlockHandlerForAddress(address));
    },
  });
  return wildsWorldInst;
}

function wildsEngineFor(roomId: string | null | undefined): WildsEngine | null {
  if (!roomId || !isWildsRoomId(roomId)) return null;
  return wildsWorld()?.engine(normalizeRoomId(roomId)) ?? null;
}

/** Zone spawn for a Wilds room (every zone shares the skeleton's spawn tile). */
function wildsSpawnFor(_roomId: string): { x: number; z: number } {
  return { x: WILDS_SPAWN.x, z: WILDS_SPAWN.z };
}

function tickWildsRoom(now: number): void {
  if (!WILDS_ENABLED) return;
  if (now - wildsLastTickAt < WILDS_TICK_MS) return;
  wildsLastTickAt = now;
  const world = wildsWorld();
  if (!world) return;
  wildsOverspace?.tick();
  for (const engine of world.allEngines()) {
    // Empty zones still tick so respawns, bag expiry and leftover telegraphs resolve.
    engine.tick();
  }
  if (world.sweepRanked(now)) scheduleWildsPersist(() => world.snapshot());
}

/** Public ranked board (today + all time) for `/api/wilds/leaderboard`; null when disabled. */
export function getWildsLeaderboardJson(): WildsBoardWire | null {
  const world = wildsWorld();
  if (!world) return null;
  const now = Date.now();
  const day = wildsUtcDay(now);
  const row = (r: { address: string; depth: number; cleared: boolean; timeMs: number; day: string }, i: number) => ({
    rank: i + 1,
    name: getEffectivePlayerDisplayName(compactAddress(r.address)),
    depth: r.depth,
    zoneName: WILDS_ZONES.find((z) => z.index === r.depth)?.name ?? `Zone ${r.depth}`,
    cleared: r.cleared,
    timeMs: r.timeMs,
    me: false,
    day: r.day,
  });
  return {
    day,
    today: world.board.day(day, 10).map(row),
    allTime: world.board.allTime(10).map(row),
    myToday: null,
    myBest: null,
  };
}

// ---------------------------------------------------------------------------
// land: shared map of player-owned zones (rules live in ./land)
// ---------------------------------------------------------------------------

const RATE_LAND_MS = 400;
const RATE_GOLD_MS = 150;
const landStarting = new Set<string>();
let landPaymentsInst: LandPayments | null = null;

/** Null for a room without land, and while its map is being laid. */
function landWorld(roomIdRaw: string): LandWorld | null {
  const roomId = normalizeRoomId(roomIdRaw);
  const running = landWorlds.get(roomId);
  if (running || !isLandRoomId(roomId) || landStarting.has(roomId)) return running ?? null;
  landStarting.add(roomId);
  try {
    if (roomId === LAND_ROOM_ID) {
      const colors = baseFloorColorMap(roomId);
      colors.clear();
      for (const t of plazaFloor()) colors.set(tileKey(t.x, t.z), t.colorRgb);
    }
    landPaymentsInst ??= landPayments();
    const world = new LandWorld(
      landHostFor(roomId),
      new LandStore(LandStore.pathFor(roomId)),
      landPaymentsInst,
      getDynamicRoomLand(roomId) !== "closed"
    );
    landWorlds.set(roomId, world);
    return world;
  } finally {
    landStarting.delete(roomId);
  }
}

function startLandWorlds(): void {
  for (const roomId of [LAND_ROOM_ID, ...listDynamicLandRoomIds()]) landWorld(roomId);
}

/** land: price settings for the admin page; null for a room without land. */
export function getLandPricing(roomId: string): LandPricingView | null {
  return landWorld(roomId)?.pricingView() ?? null;
}

/** land: what is wrong with these price settings, or null; saves nothing. */
export function checkLandPricing(roomId: string, raw: unknown): string | null {
  return landWorld(roomId)?.checkPricing(raw) ?? null;
}

/** land: returns what is wrong, or null once saved. */
export function setLandPricing(roomId: string, raw: unknown, by: string): string | null {
  return landWorld(roomId)?.setPricing(raw, by) ?? null;
}

/** land: every room with land, for `/admin/land`, and the official rooms that could sell theirs. */
export function getLandAdminRooms(): {
  rooms: Array<LandAdminView & { id: string; name: string; isPublic: boolean; online: number; canStop: boolean }>;
  addable: Array<{ id: string; name: string }>;
} {
  const defs = listRoomDefinitions();
  return {
    rooms: defs.flatMap((d) => {
      const world = landWorld(d.id);
      if (!world) return [];
      const online = [...roomOf(d.id).values()].filter((c) => !c.streamObserver).length;
      return [{ id: d.id, name: d.displayName, isPublic: d.isPublic, online, canStop: d.id !== LAND_ROOM_ID, ...world.adminView() }];
    }),
    addable: defs.filter((d) => d.isOfficial && !isLandRoomId(d.id)).map((d) => ({ id: d.id, name: d.displayName })),
  };
}

/** land: tell every room that follows the default price. */
export function applyLandDefaults(): void {
  for (const world of landWorlds.values()) world.defaultPricingChanged();
}

/** land: returns what is wrong, or null once saved. */
export function renameLandZone(roomId: string, zoneId: number, name: string): string | null {
  const world = landWorld(roomId);
  return world ? world.adminRename(zoneId, name) : "This room has no land.";
}

const LAND_IS_OFF = "Land is off. Set it to Admin only or On in Settings first.";

/**
 * land: let an official room sell the land around it, or stop. Returns what is wrong, or null.
 * Stopping leaves sold land as it is; with nothing sold the room goes back to what it was.
 */
export function setRoomLand(roomIdRaw: string, on: boolean): string | null {
  const roomId = normalizeRoomId(roomIdRaw);
  if (!isPlayerCreatedRoom(roomId) || !getDynamicRoomListingMeta(roomId)?.isOfficial) {
    return "Only official rooms can sell land.";
  }
  const now = getDynamicRoomLand(roomId);
  if (on) {
    if (now === "selling") return null;
    if (landMode() === "off") return LAND_IS_OFF;
    if (!now) {
      if ([...extraFloorMap(roomId).keys()].some((k) => !isBaseTile(...(k.split(",").map(Number) as [number, number]), roomId))) {
        return "This room has floor outside its original walls, where land would go. Remove that floor first, or create a new room.";
      }
      // Everyone inside has the room loaded as an ordinary one.
      teleportAllInRoomToHub(roomId);
    }
    setDynamicRoomLand(roomId, "selling");
    landWorld(roomId)?.setSelling(true);
    return null;
  }
  if (!now) return null;
  const world = landWorld(roomId);
  if (world && !world.isEmpty()) {
    setDynamicRoomLand(roomId, "closed");
    world.setSelling(false);
    return null;
  }
  teleportAllInRoomToHub(roomId);
  world?.dismantle();
  landWorlds.delete(roomId);
  setDynamicRoomLand(roomId, null);
  return null;
}

/** World-changing messages that alter no building on the map. Every other one is refused there. */
const LAND_HARMLESS_MSG_TYPES: ReadonlySet<string> = new Set([
  "setChallenge",
  "acceptChallenge",
  "mosquitoTag",
  "addonCall",
  "cancelDirectInvite",
  "requestSpectate",
  "campaignLinkClick",
  "achievementSignal",
  "deleteDesign",
  "updateDesignVisibility",
  // Checked tile by tile while the stamp is planned or the step taken back.
  "placeDesignInRoom",
  "undoBuild",
  "openGate",
  "updateRoom",
  // Only go on with a claim that `beginBlockClaim` let through.
  "blockClaimTick",
  "completeBlockClaim",
]);

/**
 * The one gate every edit on the map passes. Null means carry on: the message is no edit, or
 * all the tiles it touches are the sender's to build on.
 */
function landEditProblem(roomId: string, address: string, msg: Record<string, unknown>): LandEditProblem | "notHere" | null {
  const type = String(msg.type);
  const world = landWorld(roomId);
  if (!world) return null;
  const at = (x: unknown, z: unknown): Array<{ x: number; z: number }> => [snapToTile(Number(x), Number(z))];
  let tiles: Array<{ x: number; z: number }>;
  switch (type) {
    case "placeBlock":
    case "setObstacleProps":
    case "removeObstacle":
    case "placeSignboard":
    case "placeDie":
      tiles = at(msg.x, msg.z);
      break;
    case "placePendingTeleporter":
      tiles = at(msg.x, msg.z);
      break;
    case "beginBlockClaim": {
      // goldRoom: the only blocks to mine on land.
      const [tile] = at(msg.x, msg.z);
      const found = getPlacedAtLevel(placedMap(roomId), tile!.x, tile!.z, 0);
      return found && goldRooms?.claim(roomId, found.key, address, null).gold ? null : "notHere";
    }
    case "placeTeleporterBidirectionalPair":
      tiles = [...at(msg.x, msg.z), ...at(msg.destX, msg.destZ)];
      break;
    case "configureTeleporter": {
      tiles = at(msg.x, msg.z);
      // To another spot on the map: a path or your own land, never into someone else's.
      const [to] = at(msg.destX, msg.destZ);
      if (normalizeRoomId(String(msg.destRoomId ?? "")) === roomId && world.editProblem(address, to!.x, to!.z) === "notYours") {
        return "notYours";
      }
      break;
    }
    case "moveObstacle":
      tiles = [...at(msg.fromX, msg.fromZ), ...at(msg.toX, msg.toZ)];
      break;
    case "placeExtraFloor":
    case "paintNoWalkFloor":
    case "clearNoWalkFloor": {
      const [anchor] = at(msg.x, msg.z);
      const brush = parseFloorBrushSize(msg.brushSize);
      tiles = brush === 1 ? [anchor!] : floorBrushTiles(anchor!.x, anchor!.z, brush);
      break;
    }
    case "updateSignboard":
    case "removeSignboard": {
      const sign = getSignboardById(String(msg.signboardId ?? ""));
      if (!sign || sign.roomId !== roomId) return null;
      tiles = [sign];
      break;
    }
    case "publishDesign": {
      // Copying is for your own building only.
      const area = { minX: Number(msg.minX), minZ: Number(msg.minZ), maxX: Number(msg.maxX), maxZ: Number(msg.maxZ) };
      return world.ownsAll(address, area) ? null : "notYours";
    }
    default:
      return (WORLD_MUTATION_BLOCKED_MSG_TYPES.has(type) || type === "moveAttentionMarker") &&
        !LAND_HARMLESS_MSG_TYPES.has(type)
        ? "notHere"
        : null;
  }
  for (const t of tiles) {
    const problem = world.editProblem(address, t.x, t.z);
    if (problem) return problem;
  }
  return null;
}

function landConn(roomId: string, address: string): ClientConn | null {
  const c = roomOf(roomId).get(address);
  return c && !c.streamObserver ? c : null;
}

const landHostFor = (landRoomId: string): LandHost => ({
  roomId: landRoomId,
  plaza: { ...getRoomBaseBounds(landRoomId) },
  // Admins and the room's builders shape an official room as before. The first map's plaza stays bare.
  mayBuildOnPlaza: (address) =>
    landRoomId !== LAND_ROOM_ID && (isAdmin(address) || isDynamicRoomBuilder(landRoomId, address)),
  defaultPricing: getLandDefaults,
  memberPercent: (address) => memberDiscountPct(address),
  blocks: () => placedMap(landRoomId),
  floor: () => extraFloorMap(landRoomId),
  noWalk: () => noWalkReadonly(landRoomId) ?? new Set<string>(),
  apply: (e) => {
    const roomId = landRoomId;
    const placed = placedMap(roomId);
    const floor = extraFloorMap(roomId);
    for (const k of e.removeBlocks) placed.delete(k);
    for (const [k, props] of e.setBlocks) placed.set(k, props);
    for (const k of e.removeFloor) floor.delete(k);
    for (const [k, rgb] of e.setFloor) floor.set(k, rgb);
    const tile = (k: string): { x: number; z: number } => {
      const [x, z] = k.split(",").map(Number);
      return { x: x!, z: z! };
    };
    for (const k of e.addNoWalk) addRoomNoWalkFloor(roomId, tile(k).x, tile(k).z);
    for (const k of e.removeNoWalk) removeRoomNoWalkFloor(roomId, tile(k).x, tile(k).z);
    // Floor first, so nothing is ever shown standing on nothing.
    if (e.setFloor.length || e.removeFloor.length) {
      const add = e.setFloor.map(([k, colorRgb]) => ({ ...tile(k), colorRgb }));
      broadcast(roomId, { type: "extraFloorDelta", roomId, add, remove: e.removeFloor });
    }
    if (e.addNoWalk.length || e.removeNoWalk.length) {
      broadcast(roomId, { type: "noWalkFloorDelta", roomId, add: e.addNoWalk, remove: e.removeNoWalk });
    }
    if (e.setBlocks.length || e.removeBlocks.length) {
      const add = e.setBlocks
        .map(([k]) => obstacleTileFromPlaced(roomId, k))
        .filter((t): t is ObstacleTile => t !== null);
      broadcast(roomId, { type: "obstaclesDelta", roomId, add, remove: e.removeBlocks });
    }
    scheduleRoomSave(roomId, "land");
  },
  signs: (area) =>
    getSignboardsForRoom(landRoomId)
      .filter((s) => rectHas(area, s.x, s.z))
      .map(({ roomId: _roomId, ...s }) => s),
  replaceSigns: (area, signs) => {
    if (!replaceSignboardsInArea(landRoomId, area, signs)) return;
    broadcast(landRoomId, {
      type: "signboards",
      roomId: landRoomId,
      signboards: getSignboardsForRoom(landRoomId).map(({ id, x, z, message, createdBy, createdAt }) => ({
        id,
        x,
        z,
        message,
        createdBy,
        createdAt,
      })),
    });
  },
  room: (roomId) => {
    if (!isPlayerCreatedRoom(roomId)) return null;
    return {
      owner: getDynamicRoomOwnerAddress(roomId),
      contents: () => ({
        bounds: getRoomBaseBounds(roomId),
        placed: placedMap(roomId),
        floorColors: baseFloorColorMap(roomId),
        removedFloor: baseRemovedReadonly(roomId) ?? new Set<string>(),
        noWalk: noWalkReadonly(roomId) ?? new Set<string>(),
        signs: getSignboardsForRoom(roomId),
        billboardTiles: new Set(
          getBillboardsForRoom(roomId).flatMap((b) => footprintTileCoords(b).map((t) => tileKey(t.x, t.z)))
        ),
      }),
    };
  },
  roomsOwnedBy: (owner) =>
    listRoomDefinitions()
      .filter((d) => !d.isBuiltin && !d.isDeleted && !d.isOfficial && d.ownerAddress === owner)
      .map((d) => ({
        id: d.id,
        name: d.displayName,
        w: d.bounds.maxX - d.bounds.minX + 1,
        h: d.bounds.maxZ - d.bounds.minZ + 1,
      })),
  mayExposeRoom: (roomId) => listRoomDefinitions().some((d) => d.id === normalizeRoomId(roomId) && d.isPublic),
  displayName: (owner) => getEffectivePlayerDisplayName(owner),
  viewers: () => [...roomOf(landRoomId).keys()],
  record: (msg) => roomRecorder.message(landRoomId, msg),
  send: (address, msg) => {
    const room = roomOf(landRoomId);
    // Zones and orders name their owner in compact form.
    const c = room.get(address) ?? [...room.values()].find((o) => compactAddress(o.address) === address);
    if (!c) return;
    const own = msg.type === "landChat" ? { ...msg, lines: msg.lines.filter((l) => hears(c, l.fromAddress)) } : msg;
    wsSafeSend(c.ws, own satisfies OutMsg);
  },
  chatShown: (address, lines) => {
    const c = landConn(landRoomId, address);
    if (c) logChatBacklogDelivered(c.sessionId, address, landRoomId, lines.filter((l) => hears(c, l.fromAddress)));
  },
  isAdmin,
  position: (address) => {
    const c = landConn(landRoomId, address);
    return c ? snapToTile(c.player.x, c.player.z) : null;
  },
  moveTo: (address, x, z) => {
    const c = landConn(landRoomId, address);
    if (!c || movementBlockedByFreeze(Boolean(c.frozen))) return;
    if (mosquitoTagBlocksRoomChange(landRoomId, address)) return;
    teleportPlayer(c, landRoomId, x, z);
  },
  rescueStuck: (area, to) => {
    const placed = placedMap(landRoomId);
    const nowMs = Date.now();
    let safe: { x: number; z: number } | null = null;
    for (const c of roomOf(landRoomId).values()) {
      if (c.streamObserver) continue;
      const t = snapToTile(c.player.x, c.player.z);
      if (!rectHas(area, t.x, t.z)) continue;
      const stand = resolvePathfindStartNode(landRoomId, c.player, placed, {
        address: compactAddress(c.address),
        nowMs,
      });
      if (stand && stand.x === t.x && stand.z === t.z) continue;
      safe ??= to();
      teleportPlayer(c, landRoomId, safe.x, safe.z);
    }
  },
  frozen: (x, z) => goldRooms?.frozen(landRoomId, x, z) ?? false,
  progress: recordLandProgress,
});

// ---------------------------------------------------------------------------
// goldRoom: a gifted Space turns gold for a while (rules live in ./goldRoom)
// ---------------------------------------------------------------------------

function goldConns(): ClientConn[] {
  return [...rooms.values()].flatMap((room) => [...room.values()]);
}

/** The room whose recording was last told about gold. */
let goldRecordedIn = "";

const goldHost: GoldHost = {
  open: () => landMode() !== "off",
  rooms: () => {
    const names = new Map(listRoomDefinitions().map((d) => [d.id, d.displayName]));
    return [...landWorlds.keys()].map((id) => ({ id, name: names.get(id) ?? id, plaza: { ...getRoomBaseBounds(id) } }));
  },
  spaces: () =>
    [...landWorlds].flatMap(([roomId, world]) =>
      world.allZones().map((z) => ({
        roomId,
        zoneId: z.id,
        owner: z.owner,
        ownerName: getEffectivePlayerDisplayName(z.owner),
        name: z.name,
        parts: z.parts,
      }))
    ),
  zoneAt: (roomId, x, z) => landWorlds.get(roomId)?.zoneAt(x, z)?.id ?? 0,
  map: (roomId) => {
    const placed = placedMap(roomId);
    const floor = extraFloorMap(roomId);
    const removed = baseRemovedReadonly(roomId);
    const noWalk = noWalkReadonly(roomId);
    const clear = new Set([
      ...getSignboardsForRoom(roomId).map((s) => tileKey(s.x, s.z)),
      ...getBillboardsForRoom(roomId).flatMap((b) => footprintTileCoords(b).map((t) => tileKey(t.x, t.z))),
      ...getDoorsForRoom(roomId).map((d) => tileKey(d.x, d.z)),
      tileKey(LAND_SPAWN.x, LAND_SPAWN.z),
    ]);
    return {
      blocks: placed,
      walkable: (x, z) => floorWalkableTerrain(x, z, placed, floor, roomId, removed, noWalk),
      path: (x, z) =>
        !landWorlds.get(roomId)?.zoneAt(x, z) && floorWalkableTerrain(x, z, placed, floor, roomId, removed, noWalk),
      keepClear: (x, z) => clear.has(tileKey(x, z)),
    };
  },
  playersIn: (roomId, parts) =>
    [...(rooms.get(roomId)?.values() ?? [])]
      .filter((c) => !c.streamObserver && !c.adminInvisible)
      .map((c) => ({ address: c.address, ...snapToTile(c.player.x, c.player.z) }))
      .filter((p) => parts.some((r) => rectHas(r, p.x, p.z))),
  putExtra: (roomId, blocks) => {
    const placed = placedMap(roomId);
    for (const [k, props] of blocks) placed.set(k, props);
    scheduleRoomSave(roomId, "land");
  },
  removeExtra: (roomId, keys) => {
    const placed = placedMap(roomId);
    for (const k of keys) placed.delete(k);
    broadcast(roomId, { type: "obstaclesDelta", roomId, add: [], remove: keys });
    scheduleRoomSave(roomId, "land");
  },
  redraw: (roomId, keys) => {
    const add = keys.map((k) => obstacleTileFromPlaced(roomId, k)).filter((t): t is ObstacleTile => t !== null);
    if (add.length > 0) broadcast(roomId, { type: "obstaclesDelta", roomId, add, remove: [] });
  },
  usdRate: () => getNimUsdRate()?.usd ?? null,
  displayName: (address) => getEffectivePlayerDisplayName(address),
  isAdmin,
  mayEnter: (address) => canEnterLand(address),
  everyone: () => goldConns().map((c) => c.address),
  record: (now) => {
    // Where it was hears that it is over.
    if (goldRecordedIn && goldRecordedIn !== now?.roomId) roomRecorder.message(goldRecordedIn, { type: "goldRoom" });
    goldRecordedIn = now?.roomId ?? "";
    if (now) roomRecorder.message(now.roomId, { type: "goldRoom", now });
  },
  send: (address, msg) => {
    for (const c of goldConns()) if (c.address === address) wsSafeSend(c.ws, msg satisfies OutMsg);
  },
  bring: (address, roomId, zoneId) => {
    const c = goldConns().find((o) => o.address === address);
    if (c) bringToGoldRoom(c, roomId, zoneId);
  },
  freeLuna: async () => {
    // Asked again rather than remembered: a top-up should be seen soon.
    const [balance, pending] = await Promise.all([getPayoutWalletBalanceLuna(), getPendingQueueTotals()]);
    return balance - BigInt(pending.totalLuna);
  },
  tellAdmins: (text) => {
    console.warn(`[gold-room] ${text}`);
    if (isTelegramConfigured()) void sendTelegramPlainText(text, "gold-room");
  },
  limitConnections: process.env.NODE_ENV === "production",
};

/** The "Go" button. Whatever keeps a player from changing rooms keeps them here too. */
function bringToGoldRoom(conn: ClientConn, roomId: string, zoneId: number): void {
  const address = conn.address;
  const from = findPlayerRoom(address);
  if (!from || conn.streamObserver || movementBlockedByFreeze(Boolean(conn.frozen))) return;
  const elsewhere = normalizeRoomId(from) !== roomId;
  if (elsewhere) {
    if (isTutorialRuntimeRoomId(from) || isTutorialStagingRoomId(from)) return;
    if (isWildsRoomId(from) && wildsEngineFor(from)?.inCombat(address)) {
      wsSafeSend(conn.ws, { type: "wildsNotice", text: "You can't leave in the middle of a fight.", tone: "warn" } satisfies OutMsg);
      return;
    }
    if (conn.matchId || conn.pendingMatchId) {
      wsSafeSend(conn.ws, { type: "goldNotice", key: "inMatch", tone: "warn" } satisfies OutMsg);
      return;
    }
  }
  if (mosquitoTagBlocksRoomChange(from, address)) {
    if (elsewhere) sendTagRoomLockedNotice(conn.ws);
    return;
  }
  const plaza = getRoomBaseBounds(roomId);
  const middle =
    roomId === LAND_ROOM_ID
      ? LAND_SPAWN
      : { x: Math.floor((plaza.minX + plaza.maxX) / 2), z: Math.floor((plaza.minZ + plaza.maxZ) / 2) };
  const to = (zoneId && landWorlds.get(roomId)?.doorOf(zoneId)) || middle;
  teleportPlayer(conn, roomId, to.x, to.z);
}

function startGoldRooms(): void {
  goldRooms ??= new GoldRooms(goldHost, new GoldRoomStore(), goldPayments());
}

/** goldRoom: for `/admin/land`. */
export function getGoldRoomAdmin(): GoldAdminView | null {
  return goldRooms?.adminView() ?? null;
}

export function setGoldRoomMode(mode: GoldRoomMode): void {
  goldRooms?.setMode(mode);
}

/** False when they make no sense. */
export function setGoldSubSettings(raw: { on?: unknown; usd?: unknown; dailyUsd?: unknown }): boolean {
  return Boolean(goldRooms?.setSubSettings(raw));
}

/** goldRoom: somebody subscribed on Twitch. */
export function goldRoomForSub(key: string, name: string): GoldSubResult {
  return goldRooms?.sub(key, name) ?? { ok: false, error: "off" };
}

export function moveGoldToPlaza(): boolean {
  return goldRooms?.moveToPlaza() ?? false;
}

export function setGoldSpaceBlocked(roomId: string, zoneId: number, on: boolean): void {
  goldRooms?.setBlocked(roomId, zoneId, on);
}

/** goldRoom: for the Resident and the stream, with the tile to walk to. */
export function getGoldRoomForIntegrations(): Record<string, unknown> | null {
  const now = goldRooms?.publicView();
  if (!now) return null;
  return { ...now, door: now.zoneId ? (landWorlds.get(now.roomId)?.doorOf(now.zoneId) ?? null) : LAND_SPAWN };
}

/** goldRoom: take temporary blocks off the map before the rooms are saved for the last time. */
export function closeGoldRooms(): void {
  goldRooms?.close();
  goldRooms = null;
}

function recordLandProgress(owner: string, what: LandProgress): void {
  const onUnlock = achievementUnlockHandlerForAddress(owner);
  switch (what.type) {
    case "owner":
      return fireAchievementEvent(owner, "land_owner", onUnlock);
    case "roomPlaced":
      return fireAchievementEvent(owner, "land_room_placed", onUnlock);
    case "named":
      return fireAchievementEvent(owner, "land_named", onUnlock);
    case "visitor":
      return recordLandVisitor(owner, what.visitor, onUnlock);
  }
}

/** `y`: how high they stood there. Without it they stand on the floor. */
function teleportPlayer(conn: ClientConn, targetRoomId: string, x: number, z: number, y?: number): void {
  const address = conn.player.address;
  // guests: wherever something would take them, whoever has no account stays in the Arcade and its games.
  if (isArcadeGuest(address) && !guestMayBeIn(normalizeRoomId(targetRoomId))) {
    targetRoomId = arcadeWithRoom();
    ensureHallLayout(targetRoomId);
    ({ x, z } = arrivalSpot(targetRoomId, address, resolveStandardJoinSpawn(targetRoomId)));
    y = undefined;
  }
  // Every return path, including a match or Play Space ending, respects the current door.
  if (!homes.mayEnter(normalizeRoomId(targetRoomId), address)) {
    targetRoomId = CHAMBER_ROOM_ID;
    ({ x, z } = CHAMBER_DEFAULT_SPAWN);
  }
  // Backstop for every path in (doors, teleporters, return-to): The Shaper admits only
  // wallets `canEnterShaper` allows (players are kept out while it is admin-only or closed).
  if (
    (isCosmeticGalleryRoom(normalizeRoomId(targetRoomId)) && !canEnterShaper(address)) ||
    isClosedRoom(targetRoomId, address)
  ) {
    wsSafeSend(conn.ws, {
      type: "joinRoomFailed",
      roomId: normalizeRoomId(targetRoomId),
      reason: "not_found",
    } satisfies OutMsg);
    return;
  }
  if (normalizeRoomId(targetRoomId) === PUBLIC_DIRECTORY_ROOM_ID) {
    syncPublicDirectoryRoom();
  }

  let currentRoomId: string | null = null;
  for (const [roomId, room] of rooms) {
    if (room.has(address)) {
      currentRoomId = roomId;
      break;
    }
  }
  const fromRoomId = currentRoomId;

  const nTarget = normalizeRoomId(targetRoomId);
  if (
    isCosmeticGalleryRoom(nTarget) &&
    currentRoomId !== null &&
    !isCosmeticGalleryRoom(normalizeRoomId(currentRoomId))
  ) {
    rememberShaperReturnOrigin(address, currentRoomId, conn.player.x, conn.player.z);
  }
  if (isInviteLobbyRoomId(nTarget)) {
    ensurePlaySpaceLayout(nTarget);
  }
  ensureHallLayout(nTarget);
  const enteringCanvas =
    nTarget === CANVAS_ROOM_ID &&
    (currentRoomId === null ||
      normalizeRoomId(currentRoomId) !== CANVAS_ROOM_ID);
  if (enteringCanvas && mazePortalBlockedSeconds() !== null) {
    sendMazePortalBlockedBubble(conn);
    return;
  }

  if (nTarget === CANVAS_ROOM_ID) ({ x, z } = MAZE_START);
  if (
    nTarget === PIXEL_ROOM_ID &&
    (x !== PIXEL_HUB_TELEPORTER.x || z !== PIXEL_HUB_TELEPORTER.z)
  ) {
    const t = snapToTile(PIXEL_DEFAULT_SPAWN.x, PIXEL_DEFAULT_SPAWN.z);
    x = t.x;
    z = t.z;
  }

  if (conn.pendingBlockClaimId) {
    releaseBlockClaimSession(conn.pendingBlockClaimId);
  }

  if (
    currentRoomId !== null &&
    normalizeRoomId(currentRoomId) === nTarget
  ) {
    const hadPathQueue = conn.pathQueue.length > 0;
    conn.player.x = x;
    conn.player.z = z;
    conn.player.y = 0;
    haltConnPath(conn);
    logArrival(currentRoomId, conn, null);
    maybeBroadcastMoveAbort(currentRoomId, address, conn, {
      hadPathQueue,
      poseCorrection: true,
    });
    if (hadPathQueue) emitMovementWatchClear(currentRoomId, address);
    broadcastRoomStateFull(currentRoomId);
    if (isInviteLobbyRoomId(nTarget)) {
      directInviteOnLobbyConnect(conn, nTarget, address);
    }
    return;
  }

  if (currentRoomId !== null) {
    const room = rooms.get(currentRoomId);
    if (room) {
      const hadPathQueue = conn.pathQueue.length > 0;
      maybeBroadcastMoveAbort(currentRoomId, address, conn, {
        hadPathQueue,
        poseCorrection: true,
      });
      // Clear Watch Path / markers for this wallet in the old room.
      emitMovementWatchClear(currentRoomId, address);
      clearRoomClickInterval(currentRoomId, address);
      const wasWatching = Boolean(conn.movementWatch);
      clearConnFrozenOnLeave(currentRoomId, conn);
      mosquitoTagOnPlayerLeave(currentRoomId, address);
      if (currentRoomId !== targetRoomId) {
        goingElsewhere.add(address);
        try {
          communityGames.depart(address, targetRoomId);
        } finally {
          goingElsewhere.delete(address);
        }
        courses.depart(address);
      }
      if (isWildsRoomId(currentRoomId)) {
        wildsEngineFor(currentRoomId)?.onLeave(address);
        // Leaving the Wilds for any other room ends the run (abilities, barrier unlocks).
        if (!isWildsRoomId(targetRoomId)) wildsWorld()?.endRun(address, "left", Date.now());
      }
      if (isOverspaceRoomId(currentRoomId)) wildsOverspace?.onLeave(address);
      room.delete(address);
      if (!room.size && currentRoomId !== targetRoomId) clearWanderers(currentRoomId);
      if (wasWatching) broadcastMovementWatchActive(currentRoomId);
      broadcast(
        currentRoomId,
        {
          type: "playerLeft",
          address,
          ...(conn.adminInvisible ? { adminInvisible: true } : {}),
        },
        address
      );
      roomRecorder.occupancyChanged(currentRoomId, hasPlayer(currentRoomId));
    }
  }

  // worldcup: a Challenge is room-scoped (accepted in the same room it was raised in), so a
  // real room change clears it - otherwise the flag follows the player and shows a stale
  // "Accept 1v1" option in a room (e.g. a field) where no Challenge actually exists.
  if (conn.challengeOpen) {
    conn.challengeOpen = false;
    conn.challengeRaisedAtMs = 0;
  }
  // worldcup: watching a Match ends with leaving its pitch, and not before.
  if (conn.spectatingMatchId !== nTarget) conn.spectatingMatchId = null;

  conn.player.x = x;
  conn.player.z = z;
  conn.player.y = y ?? 0;
  if (y !== undefined) reconcileSpawnY(conn.player, targetRoomId);
  haltConnPath(conn);
  logArrival(targetRoomId, conn, fromRoomId);
  // The leave-room moveAbort above queued a duplicate carrying the *old* room's pose; it
  // must not be re-broadcast into the new room (it snapped the avatar back to stale coords).
  conn.moveAbortDup = null;
  initClientViewInterest(conn, x, z);

  let targetRoom = rooms.get(targetRoomId);
  if (!targetRoom) {
    targetRoom = new Map();
    rooms.set(targetRoomId, targetRoom);
  }
  syncWanderers(targetRoomId, Date.now());
  targetRoom.set(address, conn);
  roomRecorder.occupancyChanged(targetRoomId, hasPlayer(targetRoomId));
  
  // Send welcome message for new room
  const welcomeStarted = performance.now();
  const others = presenceBetweenBlocked(playersVisibleToViewer(
    { isGameAdmin: isAdmin(address) },
    snapshotPlayers(targetRoomId).filter(p => p.address !== address)
  ).map((p) => (isAdmin(address) ? p : stripAdminOnlyPresenceCues(p))), conn);
  ensureShaperAtelierLayout(targetRoomId);
  const rb = getRoomBaseBounds(targetRoomId);
  const doors = welcomeDoorsForRoom(targetRoomId, address);
  
  const signboards = getSignboardsForRoom(targetRoomId).map((s) => ({
    id: s.id,
    x: s.x,
    z: s.z,
    message: s.message,
    createdBy: s.createdBy,
    createdAt: s.createdAt,
  }));
  const billboardsWire = getBillboardsForRoom(targetRoomId).map(billboardToWire);
  
  const isCanvas = normalizeRoomId(targetRoomId) === CANVAS_ROOM_ID;
  const allowPlaceBlocks = canPlaceBlocksInRoom(targetRoomId, address);
  const allowFloorRecolor = canRecolorFloorInRoom(targetRoomId, address);
  const nWelcomeRoom = normalizeRoomId(targetRoomId);
  const welcomeBgState = backgroundOf(nWelcomeRoom);
  const allowRoomBackgroundHueEdit = allowWelcomeRoomBackgroundHueEdit(
    nWelcomeRoom,
    conn.address
  );

  const allowPublishDesign = canPublishDesign(targetRoomId, address);
  const teleportSpatialWelcome = roomUsesSpatialInterest(rb)
    ? welcomeSpatialLists(targetRoomId, conn)
    : null;
  const chatBacklog = chatBacklogSnapshotForWelcome(targetRoomId, conn, Date.now());
  const tutorialWelcome = tutorialWelcomeForAddress(
    address,
    targetRoomId,
    conn.sessionNimiqPay === true,
    conn.tutorialViaTeleporter === true
  );
  conn.tutorialSuppressSocial = tutorialLessonSuppressesChat(
    targetRoomId,
    tutorialWelcome
  );

  sendWelcome(conn.ws, targetRoomId, teleportSpatialWelcome, {
      type: "welcome",
      self: playerToOutState(conn, targetRoomId),
      others,
      moveAck: MOVE_ORDER_BROADCAST || undefined,
      moveOrders: collectInFlightMoveOrders(targetRoomId, address),
      roomId: targetRoomId,
      canReturnToLastRoom: canReturnToLastTeleporterRoom(conn, targetRoomId),
      ...(isLandRoomId(targetRoomId) ? { land: true as const } : {}),
      roomBounds: rb,
      doors,
      placeRadiusBlocks: PLACE_RADIUS_BLOCKS,
      canvasClaims: isCanvas ? getClaimsInBounds(rb.minX, rb.maxX, rb.minZ, rb.maxZ) : undefined,
      signboards,
      attentionMarkers: listRoomAttentionMarkers(targetRoomId),
      billboards: billboardsWire,
      voxelTexts: getVoxelTextsForRoom(targetRoomId),
      managesVoxelText: managesVoxelTextInRoom(targetRoomId, address),
      voxelTextOwnLimit: voxelTextOwnLimit(voxelTextActorFor(conn, targetRoomId)),
      onlinePlayerCount: countOnlineRealPlayers(),
      ...(normalizeRoomId(targetRoomId) === PUBLIC_DIRECTORY_ROOM_ID
        ? { directoryRanking: directoryRankingWire() }
        : {}),
      allowPlaceBlocks,
      allowPublishDesign,
      allowExtraFloor: allowFloorRecolor,
      allowRoomBackgroundHueEdit,
      roomBackgroundHueDeg: welcomeBgState.hueDeg,
      roomBackgroundNeutral: welcomeBgState.neutral,
      holiday: holidayStateForRoom(targetRoomId),
      dayNight: dayNightStateForRoom(targetRoomId),
      ...joinSpawnWelcomeExtras(targetRoomId, address),
      allowNoWalkFloorPaint: canPaintNoWalkFloorInRoom(targetRoomId, address),
      saleDisplays: listSaleDisplaysWire(targetRoomId, {
        isAdmin: isAdmin(address),
      }),
      ...miningClaimWelcomeExtras(address),
      answersEdits: true,
      ...undoWelcomeExtras(address, targetRoomId),
      ...(isPlayTraceEnabled() ? { playTrace: true as const } : {}),
      chatBacklog,
      lastChatSeq: lastChatSeqByAddress.get(address) ?? 0,
      // worldcup: include any balls in this room
      balls:
        WORLDCUP_ENABLED && worldcupRoomHasBalls(targetRoomId)
          ? worldcupBallsToWire(targetRoomId)
          : undefined,
      ...worldcupWelcomeExtras(targetRoomId, address),
      ...mosquitoTagWelcomeExtras(targetRoomId, conn),
      addons: communityGames.arrive(address, targetRoomId),
      worldcupPortals: WORLDCUP_ENABLED
        ? worldcupPortalsForRoom(targetRoomId)
        : undefined,
      ...cosmeticGalleryWelcomeExtras(targetRoomId, dailyShaperDealFeatured()),
      unlockedPadInstanceIds: listUnlockPadInstanceIdsForWallet(
        address,
        targetRoomId
      ),
      tutorialEnabled: isTutorialFeatureEnabled(),
      ...shopAccessWire(address),
      ...(tutorialWelcome ? { tutorial: tutorialWelcome } : {}),
    });
  observeWork("welcome", performance.now() - welcomeStarted);
  logChatBacklogDelivered(conn.sessionId, address, targetRoomId, chatBacklog);
  communityGames.resume(address);
  courses.arrive(address, targetRoomId);
  hall.arrive(address, targetRoomId);
  worldcupSendGoalieStateToConn(conn, targetRoomId);
  if (conn.movementWatch) {
    broadcastMovementWatchActive(targetRoomId);
    sendMovementWatchSnapshotToConn(targetRoomId, conn);
  } else {
    wsSafeSend(
      conn.ws,
      buildMovementWatchActive(roomHasMovementWatchSubscribers(targetRoomId))
    );
  }
  sendRoomCatalog(conn.ws, address);
  onPlayerEnteredRoom(conn, targetRoomId, {
    isRoomChange: true,
    backFromGame: fromRoomId !== null && isGameWorldRoomId(fromRoomId),
    spawnHint: { x, z },
    // Everyone starts the maze on its door tile, so being there does not mean they used the door.
    doorSpawn: nTarget !== CANVAS_ROOM_ID,
  });

  // Notify others in new room
  broadcast(targetRoomId, { type: "playerJoined", player: playerToOutState(conn, targetRoomId) }, address);

  if (isInviteLobbyRoomId(nTarget)) {
    directInviteOnLobbyConnect(conn, nTarget, address);
  }

  tutorialMaybeCompleteOnHubEntry({
    fromRoomId,
    toRoomId: targetRoomId,
    wallet: address,
    onUnlock: achievementUnlockHandler(conn.ws),
  });
}

// worldcup: who may drop a kickable ball in a room (builders; never the pitch/canvas/pixel).
function canPlaceBallInRoom(roomId: string, address: string): boolean {
  const id = normalizeRoomId(roomId);
  if (isCosmeticGalleryRoom(id)) return false;
  if (isInviteLobbyRoomId(id)) return false;
  if (worldcupIsFieldLikeRoom(roomId)) return false; // pitch has its own ball
  if (id === CANVAS_ROOM_ID || id === PIXEL_ROOM_ID) return false;
  return canEditRoomContent(roomId, address);
}

// worldcup: welcome extras for the field room (self country + scoreboard snapshot).
function worldcupWelcomeExtras(
  roomId: string,
  address: string
): {
  worldcupSelfCountry?: string | null;
  worldcupTopCountries?: Array<{ code: string; goals: number }>;
  worldcupPrevWinnerCountry?: string | null;
} {
  // The self country backs the profile flag + Flag Emote in every room, so it is always
  // sent. The seasonal scoreboard extras stay gated to the field room while in-season.
  const selfCountry = worldcupGetPlayerCountry(address);
  if (!WORLDCUP_ENABLED || normalizeRoomId(roomId) !== WORLDCUP_FIELD_ROOM_ID) {
    return { worldcupSelfCountry: selfCountry };
  }
  return {
    worldcupSelfCountry: selfCountry,
    worldcupTopCountries: worldcupGetTopCountries(8),
    worldcupPrevWinnerCountry: worldcupGetPreviousDayWinner()?.country ?? null,
  };
}

/**
 * worldcup: live Goalie state per room, one keeper per goal. Created lazily and stepped each
 * tick from the room's primary ball z. The field room is persistent so no teardown is needed.
 */
const worldcupGoalies = new Map<
  string,
  Map<WorldcupGoalZone["id"], WorldcupGoalieState>
>();
/** Throttle Goalie position broadcasts (slow movers - skip when idle). */
const worldcupGoalieBroadcastAt = new Map<string, number>();
const worldcupGoalieLastWire = new Map<string, WorldcupGoalieWire[]>();

function worldcupGoalieWireSnapshot(
  roomId: string,
  goals: readonly WorldcupGoalZone[]
): WorldcupGoalieWire[] {
  const states = worldcupGoalieMapForRoom(roomId);
  const wire: WorldcupGoalieWire[] = [];
  for (const goal of goals) {
    const state = states.get(goal.id) ?? worldcupInitGoalieState(goal);
    wire.push({
      id: goal.id,
      x: worldcupGoalieLineX(goal),
      z: Math.round(state.z * 1000) / 1000,
    });
  }
  return wire;
}

function worldcupGoalieWireChanged(
  prev: WorldcupGoalieWire[] | undefined,
  next: WorldcupGoalieWire[]
): boolean {
  if (!prev || prev.length !== next.length) return true;
  for (let i = 0; i < next.length; i++) {
    const p = prev[i]!;
    const n = next[i]!;
    if (p.id !== n.id || Math.abs(p.z - n.z) > 1e-4) return true;
  }
  return false;
}

function worldcupSendGoalieStateToConn(
  conn: ClientConn,
  roomId: string
): void {
  if (!WORLDCUP_ENABLED || !worldcupIsFieldLikeRoom(roomId)) return;
  const goalies = worldcupGoalieWireSnapshot(roomId, WORLDCUP_FIELD_GOALS);
  wsSafeSend(conn.ws, {
    type: "goalieState",
    roomId,
    goalies,
  } satisfies OutMsg);
}

function worldcupMaybeBroadcastGoalieState(
  roomId: string,
  wire: WorldcupGoalieWire[],
  now: number
): void {
  const nRoom = normalizeRoomId(roomId);
  const prev = worldcupGoalieLastWire.get(nRoom);
  if (!worldcupGoalieWireChanged(prev, wire)) return;
  const last = worldcupGoalieBroadcastAt.get(nRoom) ?? 0;
  if (now - last < WORLDCUP_GOALIE_STATE_BROADCAST_MIN_MS) return;
  broadcast(roomId, { type: "goalieState", roomId, goalies: wire });
  worldcupGoalieBroadcastAt.set(nRoom, now);
  worldcupGoalieLastWire.set(nRoom, wire.map((g) => ({ ...g })));
}

/** worldcup: lightweight Goalie position for the client (alongside the ball-state stream). */
type WorldcupGoalieWire = { id: WorldcupGoalZone["id"]; x: number; z: number };

function worldcupGoalieMapForRoom(
  roomId: string
): Map<WorldcupGoalZone["id"], WorldcupGoalieState> {
  const id = normalizeRoomId(roomId);
  let m = worldcupGoalies.get(id);
  if (!m) {
    m = new Map();
    worldcupGoalies.set(id, m);
  }
  return m;
}

/**
 * Step each goal's keeper toward the room's primary ball and return their wire positions
 * plus (mode-dependent) the kicker pseudo-players / blocker colliders to feed the ball tick.
 */
function worldcupStepGoaliesForRoom(
  roomId: string,
  goals: readonly WorldcupGoalZone[]
): {
  wire: WorldcupGoalieWire[];
  kickers: Array<{
    x: number;
    z: number;
    vx: number;
    vz: number;
    address: string;
    kickReach: number;
  }>;
  colliders: Array<{ x: number; z: number; radius: number }>;
} {
  const balls = worldcupGetBalls(roomId);
  const primary = balls.find((b) => b.id === "field") ?? balls[0];
  const ballZ = primary ? primary.z : 0;
  const states = worldcupGoalieMapForRoom(roomId);
  const dtSec = TICK_MS / 1000;
  const wire: WorldcupGoalieWire[] = [];
  const kickers: Array<{
    x: number;
    z: number;
    vx: number;
    vz: number;
    address: string;
    kickReach: number;
  }> = [];
  const colliders: Array<{ x: number; z: number; radius: number }> = [];

  for (const goal of goals) {
    const prev = states.get(goal.id) ?? worldcupInitGoalieState(goal);
    const next = worldcupStepGoalie(prev, ballZ, TICK_MS, goal, WORLDCUP_GOALIE);
    states.set(goal.id, next);
    const lineX = worldcupGoalieLineX(goal);
    if (WORLDCUP_GOALIE_MODE === "kicker") {
      kickers.push({
        x: lineX,
        z: next.z,
        vx: 0,
        vz: dtSec > 0 ? (next.z - prev.z) / dtSec : 0,
        address: WORLDCUP_GOALIE_SENTINEL,
        kickReach: WORLDCUP_GOALIE.kickReach,
      });
    } else {
      colliders.push(worldcupGoalieCollider(goal, next, WORLDCUP_GOALIE.radius));
    }
    wire.push({ id: goal.id, x: lineX, z: Math.round(next.z * 1000) / 1000 });
  }
  return { wire, kickers, colliders };
}

/** Distinct real (non-observer) players currently in a room - Solo vs Contested rate input. */
function worldcupDistinctPlayersInRoom(roomId: string): number {
  const seen = new Set<string>();
  for (const c of roomOf(roomId).values()) {
    if (c.streamObserver) continue;
    seen.add(compactAddress(c.address));
  }
  return seen.size;
}

/**
 * worldcup: a Free Play Field goal queues a small NIM payout to the credited scorer,
 * wrapped in env-tunable guards (see worldcup/adr/0002). Matches never call this. Goals
 * that fail a guard still count for the leaderboard - only the payout stops.
 */
function maybeQueueGoalReward(
  roomId: string,
  goalId: string,
  scorerAddress: string | null
): GoalRewardDecision | null {
  if (normalizeRoomId(roomId) !== WORLDCUP_FIELD_ROOM_ID) return null;
  let maxPayLuna: bigint | null | undefined;
  if (!scorerAddress) {
    maxPayLuna = undefined;
  } else if (!isAchievementEligibleWallet(scorerAddress)) {
    maxPayLuna = 0n;
  } else {
    maxPayLuna = peekDailyEarnRemaining({
      wallet: scorerAddress,
      achievementPoints: totalPointsForWallet(scorerAddress),
    }).remainingLuna;
  }
  if (maxPayLuna !== undefined && maxPayLuna !== null && maxPayLuna <= 0n) {
    return { pay: false, reason: "wallet_cap" };
  }
  const decision = worldcupDecideGoalReward(
    {
      scorerWallet: scorerAddress,
      distinctPlayersInField: worldcupDistinctPlayersInRoom(roomId),
      maxPayLuna: maxPayLuna ?? null,
    },
    {
      minRewardLuna: WORLDCUP_GOAL_REWARD.minRewardLuna,
      maxRewardLuna: WORLDCUP_GOAL_REWARD.maxRewardLuna,
      dailyCapPerWallet: WORLDCUP_GOAL_REWARD.dailyCapPerWallet,
      dailyBudgetLuna: WORLDCUP_GOAL_REWARD.dailyBudgetLuna,
      minPlayers: WORLDCUP_GOAL_REWARD.minPlayers,
    }
  );
  if (
    !decision.pay ||
    !decision.claimId ||
    !decision.recipientWallet ||
    decision.amountLuna === undefined
  ) {
    return decision;
  }
  // Precedence: treasury balance peek runs before claim finalize; Daily Earn Allowance
  // clamps before WC commit (maxPayLuna) and is recorded here before enqueue.
  const earn = decideAndCommitGameplayEarn({
    wallet: decision.recipientWallet,
    proposedLuna: decision.amountLuna,
    achievementPoints: totalPointsForWallet(decision.recipientWallet),
  });
  if (earn.payLuna <= 0n) {
    return { pay: false, reason: "wallet_cap" };
  }
  enqueuePayIntent({
    claimId: decision.claimId,
    recipientAddress: decision.recipientWallet,
    amountLuna: earn.payLuna,
    roomId,
    tileKey: `wc-goal-${goalId}`,
    txMessage: "Scored a goal on Nimiq Space!",
  });
  logGameplayEvent(
    "gameplay-earn",
    decision.recipientWallet,
    roomId,
    "gameplay_nim_earned",
    {
      claimId: decision.claimId,
      amountLuna: earn.payLuna.toString(),
      source: "goal",
    }
  );
  return {
    ...decision,
    amountLuna: earn.payLuna,
  };
}

/** Minimum payout that unlocks the "98% is good enough" badge: 0.98 NIM. */
const PAID_IN_FULL_MIN_LUNA = (LUNA_PER_NIM * 98n) / 100n;

/** Format a luna reward as a compact NIM string (e.g. 25000 → "0.25", 100000 → "1"). */
function formatGoalRewardNim(luna: bigint): string {
  const nim = Number(luna) / Number(LUNA_PER_NIM);
  return nim.toFixed(2).replace(/\.?0+$/, "");
}

/**
 * worldcup: tell the scorer (and only the scorer) how their Free Play goal was rewarded -
 * either the NIM they earned, or that they've hit their personal daily cap / the pool is
 * spent. Other reasons (no credited kicker) stay silent.
 */
function sendGoalRewardOutcomeToScorer(
  roomId: string,
  scorerAddress: string,
  decision: GoalRewardDecision
): void {
  let payload: Extract<OutMsg, { type: "goalRewardOutcome" }> | null = null;
  if (decision.pay && decision.amountLuna !== undefined) {
    payload = {
      type: "goalRewardOutcome",
      roomId,
      reason: "ok",
      amountNim: formatGoalRewardNim(decision.amountLuna),
    };
    // "98% is good enough": only unlock when the payout is at least 0.98 NIM.
    if (decision.amountLuna >= PAID_IN_FULL_MIN_LUNA) {
      recordFieldGoalPayout(
        scorerAddress,
        achievementUnlockHandlerForAddress(scorerAddress)
      );
    }
  } else if (decision.reason === "wallet_cap") {
    payload = { type: "goalRewardOutcome", roomId, reason: "wallet_cap" };
  } else if (decision.reason === "budget_exhausted") {
    payload = { type: "goalRewardOutcome", roomId, reason: "budget_exhausted" };
  }
  if (!payload) return;
  const want = compactAddress(scorerAddress);
  for (const c of roomOf(roomId).values()) {
    if (compactAddress(c.address) === want) {
      wsSafeSend(c.ws, payload);
    }
  }
}

// worldcup: credit a goal to the last kicker's country + broadcast the celebration.
function handleWorldcupGoal(
  roomId: string,
  goalId: string,
  scorerAddress: string | null
): void {
  let country: string | null = null;
  let scorerName: string | null = null;
  const topBeforeGoal =
    scorerAddress && normalizeRoomId(roomId) === WORLDCUP_FIELD_ROOM_ID
      ? worldcupGetTopCountries(8)
      : [];
  if (scorerAddress) {
    const compact = compactAddress(scorerAddress);
    scorerName = getEffectivePlayerDisplayName(compact);
    const res = worldcupRecordGoal(scorerAddress, scorerName ?? undefined);
    country = res.country;
  }
  // Free Play Field only: queue the NIM reward (guards enforced inside).
  const rewardDecision = maybeQueueGoalReward(roomId, goalId, scorerAddress);
  broadcast(roomId, {
    type: "goalScored",
    roomId,
    goalId,
    scorerAddress: scorerAddress ?? null,
    scorerName,
    country,
    topCountries: worldcupGetTopCountries(8),
  });
  // Personal reward feedback to the scorer only (earned NIM / cap reached).
  if (scorerAddress && rewardDecision) {
    sendGoalRewardOutcomeToScorer(roomId, scorerAddress, rewardDecision);
  }
  if (
    scorerAddress &&
    normalizeRoomId(roomId) === WORLDCUP_FIELD_ROOM_ID
  ) {
    const distinct = worldcupDistinctPlayersInRoom(roomId);
    const contested = distinct >= WORLDCUP_GOAL_REWARD.minPlayers;
    recordFieldGoalScored(
      scorerAddress,
      {
        contested,
        solo: distinct === 1,
        rushHour: contested && isRushHourFieldGoal(distinct),
        underdog: isUnderdogCountryAtGoalTime(country, topBeforeGoal),
      },
      achievementUnlockHandlerForAddress(scorerAddress)
    );
  }
}

// ---------------------------------------------------------------------------
// worldcup: 1v1 Matches (ephemeral Match Pitches; see worldcup/adr/0001)
// ---------------------------------------------------------------------------

/** worldcup: a 1v1 spectate portal in a room - "{identicon} vs {identicon}", click to watch. */
interface WorldcupPortalWire {
  /** Spectate key = the pitch room id to drop into. */
  matchId: string;
  x: number;
  z: number;
  aAddress: string;
  bAddress: string;
  aCountry: string | null;
  bCountry: string | null;
  /** True once the Spectator soft-cap is reached (portal shows "full"). */
  full: boolean;
}

interface WorldcupMatchRuntime {
  id: string;
  /** Normalized pitch room id (`wc-match-<id>`). */
  pitchRoomId: string;
  /** Compact wallet of side a (challenger) and side b (accepter). */
  a: string;
  b: string;
  state: WorldcupMatchState;
  /** Where each entrant came from, to return them when the Match ends. */
  origins: Map<string, { roomId: string; x: number; z: number; y: number }>;
  /** Room the Match was started from (where its spectate portal lives). */
  originRoomId: string;
  /** Spectate portal position in the origin room (a walkable tile near the challenger). */
  portalX: number;
  portalZ: number;
  lastTickMs: number;
  /** Set once the Match reaches `ended`; entrants are returned after the result linger. */
  endedAtMs: number | null;
  /** Throttle live `matchState` broadcasts. */
  lastBroadcastMs: number;
  /** True when the Match ended because of a goal during Golden Goal. */
  endedByGoldenGoal?: boolean;
  /** Elapsed golden-phase ms when a golden goal ended the Match. */
  goldenElapsedMsAtWin?: number;
  /** True once regulation ended tied and golden phase began. */
  enteredGoldenPhase?: boolean;
  /** Largest goal deficit faced by each side during the Match. */
  maxDeficitA?: number;
  maxDeficitB?: number;
  /** True when a side scored at least one own goal. */
  ownGoalByA?: boolean;
  ownGoalByB?: boolean;
  /**
   * While > now, the Match is in a post-goal kickoff freeze: both players are reset to their
   * spawns, movement is rejected, and the Match clock is paused. 0 = live play.
   */
  kickoffUntilMs: number;
}

/** key: normalized pitch room id */
const worldcupMatches = new Map<string, WorldcupMatchRuntime>();
const WORLDCUP_MATCH_CFG: WorldcupMatchConfig = {
  durationMs: WORLDCUP_MATCH.durationMs,
  goldenGoalCapMs: WORLDCUP_MATCH.goldenGoalCapMs,
};
const WORLDCUP_MATCH_STATE_BROADCAST_MIN_MS = 250;
let worldcupMatchSeq = 0;

/** True for the Free Play Field or any ephemeral Match Pitch (field-like physics/goals). */
function worldcupIsFieldLikeRoom(roomId: string): boolean {
  if (!WORLDCUP_ENABLED) return false;
  const id = normalizeRoomId(roomId);
  return id === WORLDCUP_FIELD_ROOM_ID || worldcupIsMatchPitch(id);
}

function broadcastWorldcupMatchState(
  m: WorldcupMatchRuntime,
  force: boolean,
  now: number
): void {
  if (!force && now - m.lastBroadcastMs < WORLDCUP_MATCH_STATE_BROADCAST_MIN_MS) {
    return;
  }
  m.lastBroadcastMs = now;
  broadcast(m.pitchRoomId, worldcupMatchStateMsg(m, now));
}

function worldcupMatchStateMsg(m: WorldcupMatchRuntime, now: number): Extract<OutMsg, { type: "matchState" }> {
  const kickoffRemainingMs =
    m.kickoffUntilMs > now ? Math.max(0, m.kickoffUntilMs - now) : 0;
  return {
    type: "matchState",
    roomId: m.pitchRoomId,
    matchId: m.id,
    scoreA: m.state.scoreA,
    scoreB: m.state.scoreB,
    phase: m.state.phase,
    remainingMs: worldcupMatchTimeRemainingMs(m.state, WORLDCUP_MATCH_CFG),
    kickoffRemainingMs,
    aAddress: m.a,
    bAddress: m.b,
    aCountry: worldcupGetPlayerCountry(m.a),
    bCountry: worldcupGetPlayerCountry(m.b),
  };
}

function worldcupSideForWallet(
  m: WorldcupMatchRuntime,
  wallet: string
): WorldcupMatchSide | null {
  const compact = compactAddress(wallet);
  if (compact === m.a) return "a";
  if (compact === m.b) return "b";
  return null;
}

function worldcupOwnGoalSideForGoal(
  m: WorldcupMatchRuntime,
  scoringSide: WorldcupMatchSide,
  lastKickerAddress: string | null
): WorldcupMatchSide | null {
  if (!lastKickerAddress) return null;
  const kickerSide = worldcupSideForWallet(m, lastKickerAddress);
  if (!kickerSide || kickerSide === scoringSide) return null;
  return kickerSide;
}

function worldcupUpdateMatchTracking(
  m: WorldcupMatchRuntime,
  ownGoalSide: WorldcupMatchSide | null
): void {
  if (m.state.phase === "golden" || (m.state.goldenElapsedMs ?? 0) > 0) {
    m.enteredGoldenPhase = true;
  }
  m.maxDeficitA = Math.max(
    m.maxDeficitA ?? 0,
    Math.max(0, m.state.scoreB - m.state.scoreA)
  );
  m.maxDeficitB = Math.max(
    m.maxDeficitB ?? 0,
    Math.max(0, m.state.scoreA - m.state.scoreB)
  );
  if (ownGoalSide === "a") m.ownGoalByA = true;
  if (ownGoalSide === "b") m.ownGoalByB = true;
}

function worldcupMatchEndParticipantInput(
  m: WorldcupMatchRuntime,
  side: WorldcupMatchSide
): MatchEndParticipantInput {
  const wallet = side === "a" ? m.a : m.b;
  const goalsScored = side === "a" ? m.state.scoreA : m.state.scoreB;
  const goalsConceded = side === "a" ? m.state.scoreB : m.state.scoreA;
  const priorWinStreak = getAchievementCounterValue(wallet, "match_win_streak");
  const maxTrailingDeficit =
    side === "a" ? (m.maxDeficitA ?? 0) : (m.maxDeficitB ?? 0);
  const scoredOwnGoal =
    side === "a" ? Boolean(m.ownGoalByA) : Boolean(m.ownGoalByB);
  const outcome = m.state.outcome;
  const shared = {
    wallet,
    goalsScored,
    goalsConceded,
    maxTrailingDeficit,
    priorWinStreak,
    enteredGoldenPhase: Boolean(m.enteredGoldenPhase),
    scoredOwnGoal,
    goldenElapsedMsAtWin:
      m.endedByGoldenGoal &&
      outcome?.result === "win" &&
      outcome.winner === side
        ? m.goldenElapsedMsAtWin
        : undefined,
  };
  if (!outcome || outcome.result === "draw") {
    return {
      ...shared,
      result: "draw",
      opponentWallet: side === "a" ? m.b : m.a,
    };
  }
  if (outcome.winner === side) {
    return {
      ...shared,
      result: "win",
      winReason: outcome.reason,
      goldenGoalWin: Boolean(m.endedByGoldenGoal && outcome.reason === "score"),
      opponentWallet: side === "a" ? m.b : m.a,
    };
  }
  return {
    ...shared,
    result: "loss",
    winReason:
      outcome.reason === "opponent_left" ? "opponent_left" : undefined,
    opponentWallet: side === "a" ? m.b : m.a,
  };
}

function worldcupRecordMatchAchievements(m: WorldcupMatchRuntime): void {
  if (!WORLDCUP_ENABLED || m.state.outcome == null) return;
  recordMatchEnd(
    worldcupMatchEndParticipantInput(m, "a"),
    worldcupMatchEndParticipantInput(m, "b"),
    (wallet, unlocks) => achievementUnlockHandlerForAddress(wallet)(unlocks)
  );
}

function worldcupOnMatchEnded(m: WorldcupMatchRuntime, now: number): void {
  if (m.endedAtMs !== null) return;
  m.endedAtMs = now;
  worldcupRecordMatchAchievements(m);
  // Freeze participants on the pitch until teardown (same gate as post-goal kickoff freeze).
  m.kickoffUntilMs = now + WORLDCUP_MATCH.resultLingerMs;
  // Pull the spectate portal immediately so onlookers can't drop into a finished Match.
  worldcupRemovePortal(m);
  broadcast(m.pitchRoomId, {
    type: "matchEnded",
    roomId: m.pitchRoomId,
    matchId: m.id,
    outcome: m.state.outcome,
    scoreA: m.state.scoreA,
    scoreB: m.state.scoreB,
    aAddress: m.a,
    bAddress: m.b,
    aCountry: worldcupGetPlayerCountry(m.a),
    bCountry: worldcupGetPlayerCountry(m.b),
    resultLingerMs: WORLDCUP_MATCH.resultLingerMs,
  });
}

// ---------------------------------------------------------------------------
// worldcup: Spectating - a "{identicon} vs {identicon}" portal in the origin room that
// onlookers click to drop into the stands and watch (PRD spectating; issue 80).
// ---------------------------------------------------------------------------

/** Count the Spectators currently in a Match's stands. */
function worldcupSpectatorCount(m: WorldcupMatchRuntime): number {
  let n = 0;
  for (const c of roomOf(m.pitchRoomId).values()) {
    if (c.spectatingMatchId === m.pitchRoomId) n += 1;
  }
  return n;
}

/** Wire form of a Match's spectate portal (full state computed live). */
function worldcupPortalWire(m: WorldcupMatchRuntime): WorldcupPortalWire {
  return {
    matchId: m.pitchRoomId,
    x: m.portalX,
    z: m.portalZ,
    aAddress: m.a,
    bAddress: m.b,
    aCountry: worldcupGetPlayerCountry(m.a),
    bCountry: worldcupGetPlayerCountry(m.b),
    full: worldcupSpectatorCount(m) >= WORLDCUP_MATCH.spectatorCap,
  };
}

/** All live spectate portals anchored in `roomId` (for the welcome payload). */
function worldcupPortalsForRoom(roomId: string): WorldcupPortalWire[] {
  if (!WORLDCUP_ENABLED) return [];
  const norm = normalizeRoomId(roomId);
  const out: WorldcupPortalWire[] = [];
  for (const m of worldcupMatches.values()) {
    if (m.state.phase === "ended") continue;
    if (normalizeRoomId(m.originRoomId) === norm) out.push(worldcupPortalWire(m));
  }
  return out;
}

/** (Re)broadcast a Match's spectate portal to its origin room (spawn / full-state refresh). */
function worldcupBroadcastPortal(m: WorldcupMatchRuntime): void {
  if (m.endedAtMs !== null) return;
  broadcast(m.originRoomId, {
    type: "matchPortalSpawn",
    roomId: m.originRoomId,
    ...worldcupPortalWire(m),
  });
}

/** Remove a Match's spectate portal from its origin room. */
function worldcupRemovePortal(m: WorldcupMatchRuntime): void {
  broadcast(m.originRoomId, {
    type: "matchPortalRemove",
    roomId: m.originRoomId,
    matchId: m.pitchRoomId,
  });
}

/**
 * A fixed stand seat (world units, outside the pitch) for the `index`-th Spectator. Seats
 * alternate between the north and south stands and spread along the touchline.
 */
function worldcupSpectatorSeat(index: number): { x: number; z: number } {
  const b = WORLDCUP_FIELD_BOUNDS;
  const perSide = Math.max(1, Math.ceil(WORLDCUP_MATCH.spectatorCap / 2));
  const south = index % 2 === 0;
  const i = Math.floor(index / 2);
  const z = south ? b.maxZ + 2 : b.minZ - 2;
  const span = b.maxX - b.minX;
  const x = b.minX + ((i + 0.5) / perSide) * span;
  return { x, z };
}

/** A goal in a Match Pitch: which net was scored decides the side (own goals count). */
function worldcupHandleMatchGoal(
  pitchRoomId: string,
  goalId: string,
  lastKickerAddress: string | null = null
): void {
  const m = worldcupMatches.get(normalizeRoomId(pitchRoomId));
  if (!m || m.state.phase === "ended") return;
  // Ignore goals during the post-goal kickoff freeze (players are frozen, ball just reset).
  if (m.kickoffUntilMs > Date.now()) return;
  if (goalId !== "west" && goalId !== "east") return;
  const wasGolden = m.state.phase === "golden";
  const side = worldcupScoringSideForGoal(goalId);
  const ownGoalSide = worldcupOwnGoalSideForGoal(m, side, lastKickerAddress);
  m.state = worldcupReduceMatch(m.state, { type: "goal", side }, WORLDCUP_MATCH_CFG);
  worldcupUpdateMatchTracking(m, ownGoalSide);
  const now = Date.now();
  broadcastWorldcupMatchState(m, true, now);
  const matchEnded = m.state.phase === "ended";
  if (matchEnded && wasGolden && m.state.outcome?.result === "win") {
    m.endedByGoldenGoal = true;
    m.goldenElapsedMsAtWin = m.state.goldenElapsedMs;
  }
  // If this goal didn't end the Match, reset both players to their kickoff spots and freeze
  // them for a short countdown before play resumes.
  const kickoffMs = matchEnded ? 0 : WORLDCUP_MATCH.goalResetMs;
  if (!matchEnded && kickoffMs > 0) worldcupKickoffReset(m, now);
  // Announce the goal so the client can flash "GOAL!" + erupt the crowd (+ run the countdown).
  broadcast(m.pitchRoomId, {
    type: "matchGoal",
    roomId: m.pitchRoomId,
    matchId: m.id,
    side,
    scoreA: m.state.scoreA,
    scoreB: m.state.scoreB,
    country: worldcupGetPlayerCountry(side === "a" ? m.a : m.b),
    kickoffMs,
  });
  const [scored, against] = side === "a" ? [m.state.scoreA, m.state.scoreB] : [m.state.scoreB, m.state.scoreA];
  logDeed({ address: side === "a" ? m.a : m.b, kind: "match_goal", payload: { scored, against } });
  if (matchEnded) worldcupOnMatchEnded(m, now);
}

/**
 * Post-goal kickoff reset: snap both participants back to their kickoff spawns, re-centre the
 * ball + keepers, and freeze movement for `MATCH.goalResetMs` while the client runs a countdown.
 */
function worldcupKickoffReset(m: WorldcupMatchRuntime, now: number): void {
  m.kickoffUntilMs = now + WORLDCUP_MATCH.goalResetMs;
  for (const conn of roomOf(m.pitchRoomId).values()) {
    if (conn.matchId !== m.pitchRoomId || conn.spectatingMatchId) continue;
    const compact = compactAddress(conn.address);
    const side: WorldcupMatchSide = compact === m.a ? "a" : "b";
    const spawn = worldcupMatchSpawn(side);
    conn.player.x = spawn.x;
    conn.player.z = spawn.z;
    conn.player.y = 0;
    const hadPathQueue = conn.pathQueue.length > 0;
    haltConnPath(conn);
    logArrival(m.pitchRoomId, conn, null);
    maybeBroadcastMoveAbort(m.pitchRoomId, conn.address, conn, {
      hadPathQueue,
      poseCorrection: true,
    });
    if (hadPathQueue) emitMovementWatchClear(m.pitchRoomId, conn.address);
  }
  // Fresh centre ball + recentred keepers for the restart.
  worldcupSpawnMatchBall(m.pitchRoomId);
  worldcupGoalies.delete(m.pitchRoomId);
  worldcupGoalieLastWire.delete(m.pitchRoomId);
  broadcastRoomStateFull(m.pitchRoomId);
}

// worldcup: pre-teleport handshake countdown. A Match starts a few seconds after a Challenge
// is accepted so both players see a 🤝 handshake and a "Match starting in 3…2…1" overlay in
// the origin room before the pitch loads. A disconnect/leave during the countdown aborts it.
interface WorldcupPendingMatch {
  id: string;
  /** Compact wallets of the challenger (side a) and accepter (side b). */
  a: string;
  b: string;
  /** Room where both players wait during the pre-teleport countdown. */
  originRoomId: string;
  /** Social room for the spectate portal (Direct Invite: host's room before the lobby). */
  spectateOriginRoomId?: string;
  /** When to teleport both into the freshly created Match Pitch (ms epoch). */
  startAtMs: number;
}
/** key: pending id */
const worldcupPending = new Map<string, WorldcupPendingMatch>();

/** Show a one-off 🤝 handshake bubble above a player to everyone in their room. */
function worldcupSendHandshake(conn: ClientConn, roomId: string): void {
  broadcast(roomId, {
    type: "chat",
    from: conn.displayName,
    fromAddress: conn.address,
    text: "🤝",
    at: Date.now(),
    bubbleOnly: true,
  });
}

/** Challenge accepted: lock both players, show the handshake + countdown, schedule the teleport. */
function worldcupBeginMatch(
  challenger: ClientConn,
  accepter: ClientConn,
  originRoomId: string,
  spectateOriginRoomId?: string
): void {
  // Both leave any open Challenge immediately so the bubble clears and they can't be re-grabbed.
  for (const c of [challenger, accepter]) {
    c.challengeOpen = false;
    c.challengeRaisedAtMs = 0;
  }
  const countdownMs = WORLDCUP_MATCH.countdownMs;
  if (countdownMs <= 0) {
    broadcastRoomStateFull(originRoomId);
    worldcupStartMatch(challenger, accepter, originRoomId);
    return;
  }
  worldcupMatchSeq += 1;
  const id = `pend_${Date.now().toString(36)}_${worldcupMatchSeq.toString(36)}`;
  challenger.pendingMatchId = id;
  accepter.pendingMatchId = id;
  worldcupPending.set(id, {
    id,
    a: compactAddress(challenger.address),
    b: compactAddress(accepter.address),
    originRoomId,
    ...(spectateOriginRoomId ? { spectateOriginRoomId } : {}),
    startAtMs: Date.now() + countdownMs,
  });
  // Re-render the origin room so the (now accepted) Challenge bubble disappears for onlookers.
  broadcastRoomStateFull(originRoomId);
  worldcupSendHandshake(challenger, originRoomId);
  worldcupSendHandshake(accepter, originRoomId);
  const aCountry = worldcupGetPlayerCountry(challenger.address);
  const bCountry = worldcupGetPlayerCountry(accepter.address);
  wsSafeSend(challenger.ws, {
    type: "matchCountdown",
    roomId: originRoomId,
    durationMs: countdownMs,
    opponentAddress: accepter.address,
    opponentCountry: bCountry,
    selfCountry: aCountry,
  } satisfies OutMsg);
  wsSafeSend(accepter.ws, {
    type: "matchCountdown",
    roomId: originRoomId,
    durationMs: countdownMs,
    opponentAddress: challenger.address,
    opponentCountry: aCountry,
    selfCountry: bCountry,
  } satisfies OutMsg);
}

/** Abort any pending Match a wallet is part of (it disconnected/left during the countdown). */
function worldcupAbortPending(address: string): void {
  const compact = compactAddress(address);
  for (const [id, p] of [...worldcupPending]) {
    if (p.a !== compact && p.b !== compact) continue;
    worldcupPending.delete(id);
    for (const r of rooms.values()) {
      for (const c of r.values()) {
        if (c.pendingMatchId === id) c.pendingMatchId = null;
      }
    }
  }
}

/** Resolve both still-connected, still-pending participants of a pending Match (null if broken). */
function worldcupResolvePending(
  p: WorldcupPendingMatch
): { challenger: ClientConn; accepter: ClientConn } | null {
  const room = rooms.get(p.originRoomId);
  if (!room) return null;
  let challenger: ClientConn | null = null;
  let accepter: ClientConn | null = null;
  for (const c of room.values()) {
    const k = compactAddress(c.address);
    if (k === p.a) challenger = c;
    else if (k === p.b) accepter = c;
  }
  if (!challenger || !accepter) return null;
  if (challenger.pendingMatchId !== p.id || accepter.pendingMatchId !== p.id) {
    return null;
  }
  return { challenger, accepter };
}

/** Per-interval: fire pending Matches whose countdown elapsed; drop ones that fell apart. */
function worldcupTickPending(now: number): void {
  if (worldcupPending.size === 0) return;
  for (const [id, p] of [...worldcupPending]) {
    if (now < p.startAtMs) continue;
    worldcupPending.delete(id);
    const pair = worldcupResolvePending(p);
    if (!pair) {
      worldcupAbortPending(p.a);
      worldcupAbortPending(p.b);
      continue;
    }
    pair.challenger.pendingMatchId = null;
    pair.accepter.pendingMatchId = null;
    worldcupStartMatch(
      pair.challenger,
      pair.accepter,
      p.originRoomId,
      p.spectateOriginRoomId
    );
  }
}

/** Start a 1v1: snapshot origins, spin up the pitch, teleport both in, clear challenges. */
function worldcupStartMatch(
  challenger: ClientConn,
  accepter: ClientConn,
  countdownRoomId: string,
  spectateOriginRoomId?: string
): void {
  worldcupMatchSeq += 1;
  const id = `${Date.now().toString(36)}_${worldcupMatchSeq.toString(36)}`;
  const pitchRoomId = normalizeRoomId(worldcupMakeMatchPitchRoomId(id));
  const now = Date.now();
  const portalRoomId = spectateOriginRoomId ?? countdownRoomId;

  const origins = new Map<string, { roomId: string; x: number; z: number; y: number }>();
  for (const c of [challenger, accepter]) {
    // Play Space guests must return to the space they came from, not the public chamber.
    const saved = spawnMap(portalRoomId).get(c.address);
    if (saved) {
      origins.set(compactAddress(c.address), {
        roomId: portalRoomId,
        x: saved.x,
        z: saved.z,
        y: typeof saved.y === "number" ? saved.y : 0,
      });
    } else {
      origins.set(compactAddress(c.address), {
        roomId: countdownRoomId,
        x: c.player.x,
        z: c.player.z,
        y: c.player.y,
      });
    }
  }

  // The spectate portal sits where the challenger was standing (snapped to a tile).
  let portalX = challenger.player.x;
  let portalZ = challenger.player.z;
  if (spectateOriginRoomId) {
    const saved = spawnMap(spectateOriginRoomId).get(challenger.address);
    if (saved) {
      const t = snapToTile(saved.x, saved.z);
      portalX = t.x;
      portalZ = t.z;
    }
  }
  const portalTile = snapToTile(portalX, portalZ);
  const runtime: WorldcupMatchRuntime = {
    id,
    pitchRoomId,
    a: compactAddress(challenger.address),
    b: compactAddress(accepter.address),
    state: worldcupInitMatchState(),
    origins,
    originRoomId: portalRoomId,
    portalX: portalTile.x,
    portalZ: portalTile.z,
    lastTickMs: now,
    endedAtMs: null,
    lastBroadcastMs: 0,
    kickoffUntilMs: 0,
  };
  worldcupMatches.set(pitchRoomId, runtime);

  // Fresh kickoff ball + clean keeper state for the new pitch.
  worldcupSpawnMatchBall(pitchRoomId);
  worldcupGoalies.delete(pitchRoomId);
  worldcupGoalieLastWire.delete(pitchRoomId);

  // Both leave any open Challenge and are flagged as in-Match.
  for (const c of [challenger, accepter]) {
    c.challengeOpen = false;
    c.challengeRaisedAtMs = 0;
    c.matchId = pitchRoomId;
  }

  const spawnA = worldcupMatchSpawn("a");
  const spawnB = worldcupMatchSpawn("b");
  teleportPlayer(challenger, pitchRoomId, spawnA.x, spawnA.z);
  teleportPlayer(accepter, pitchRoomId, spawnB.x, spawnB.z);

  // The countdown room should re-render so the (now cleared) Challenge bubble disappears.
  broadcastRoomStateFull(countdownRoomId);
  // Spawn the "{identicon} vs {identicon}" spectate portal where the match was started from.
  worldcupBroadcastPortal(runtime);
  broadcastWorldcupMatchState(runtime, true, now);
  recordMatchChallengeStarted(
    challenger.address,
    accepter.address,
    (wallet, unlocks) => achievementUnlockHandlerForAddress(wallet)(unlocks)
  );
}

/** Find the live (non-ended) Match a wallet is playing in, if any. */
function worldcupActiveMatchForWallet(address: string): WorldcupMatchRuntime | null {
  const compact = compactAddress(address);
  for (const m of worldcupMatches.values()) {
    if (m.state.phase === "ended") continue;
    if (m.a === compact || m.b === compact) return m;
  }
  return null;
}

/** A Match player left (disconnect / leaveMatch): the opponent wins immediately. */
function worldcupHandlePlayerDeparture(address: string): void {
  const m = worldcupActiveMatchForWallet(address);
  if (!m) return;
  const compact = compactAddress(address);
  const side: WorldcupMatchSide = m.a === compact ? "a" : "b";
  m.state = worldcupReduceMatch(
    m.state,
    { type: "playerLeft", side },
    WORLDCUP_MATCH_CFG
  );
  const now = Date.now();
  broadcastWorldcupMatchState(m, true, now);
  if (m.state.phase === "ended") worldcupOnMatchEnded(m, now);
}

/** Open Play Space lobbies are ephemeral - not in `hasRoom` / the dynamic registry. */
function directInviteLobbyIsLive(inv: DirectInviteRecord): boolean {
  return inv.phase === "open";
}

/** There is such a room now. Match Pitches never count: only the server brings players there. */
function isEnterableRoom(roomId: string): boolean {
  if (hasRoom(roomId)) return true;
  if (!isInviteLobbyRoomId(roomId)) return false;
  const slug = roomId.slice("invite-lobby-".length);
  const inv = getInviteBySlug(slug);
  return inv?.phase === "open" && inv.lobbyRoomId === roomId;
}

function playSpaceMayEnter(
  inv: DirectInviteRecord,
  targetRoomId: string,
  address: string
): boolean {
  if (inv.phase !== "open" || inv.lobbyRoomId !== targetRoomId) return false;
  if (inv.hostWallet === address) return true;
  if (address.startsWith("guest:")) {
    return !!getParticipant(inv, address.slice("guest:".length));
  }
  return !!getParticipantByWallet(inv, address);
}

/** Return one entrant to where they came from (if still connected) and clear their Match flag. */
function worldcupReturnEntrant(m: WorldcupMatchRuntime, compact: string): void {
  for (const conn of roomOf(m.pitchRoomId).values()) {
    if (compactAddress(conn.address) !== compact) continue;
    conn.matchId = null;
    conn.spectatingMatchId = null;
    // Play Space members (players AND spectators) always return to their space - this keeps
    // guests confined and re-registers them so the roster overlay refreshes.
    if (conn.directInviteSlug) {
      const inv = getInviteBySlug(conn.directInviteSlug);
      if (inv && directInviteLobbyIsLive(inv)) {
        teleportPlayer(conn, inv.lobbyRoomId, conn.player.x, conn.player.z);
        directInviteOnLobbyConnect(conn, inv.lobbyRoomId, conn.address);
        return;
      }
    }
    const origin = m.origins.get(compact);
    if (origin && isEnterableRoom(origin.roomId)) {
      teleportPlayer(conn, origin.roomId, origin.x, origin.z);
      if (isInviteLobbyRoomId(origin.roomId)) {
        directInviteOnLobbyConnect(conn, origin.roomId, conn.address);
      }
    } else if (conn.address.startsWith("guest:")) {
      const g = snapToTile(CHAMBER_DEFAULT_SPAWN.x, CHAMBER_DEFAULT_SPAWN.z);
      teleportPlayer(conn, CHAMBER_ROOM_ID, g.x, g.z);
    } else {
      teleportPlayer(conn, HUB_ROOM_ID, HUB_MAZE_EXIT_SPAWN.x, HUB_MAZE_EXIT_SPAWN.z);
    }
    return;
  }
}

/** Tear down a finished Match: return everyone still in the pitch, drop the room + ball + keepers. */
function worldcupTeardownMatch(m: WorldcupMatchRuntime): void {
  // Snapshot occupants before teleporting (teleport mutates the room map).
  const occupants = [...roomOf(m.pitchRoomId).values()].map((c) =>
    compactAddress(c.address)
  );
  for (const compact of occupants) {
    worldcupReturnEntrant(m, compact);
  }
  // Any flagged-but-absent players (already disconnected) lose their stale flag.
  for (const compact of [m.a, m.b]) {
    const conn = [...rooms.values()]
      .flatMap((r) => [...r.values()])
      .find((c) => compactAddress(c.address) === compact && c.matchId === m.pitchRoomId);
    if (conn) conn.matchId = null;
  }
  worldcupClearRoomBalls(m.pitchRoomId);
  worldcupForgetRoomBallBroadcast(m.pitchRoomId);
  worldcupGoalies.delete(m.pitchRoomId);
  worldcupGoalieBroadcastAt.delete(m.pitchRoomId);
  worldcupGoalieLastWire.delete(m.pitchRoomId);
  worldcupMatches.delete(m.pitchRoomId);
  const room = rooms.get(m.pitchRoomId);
  if (room && room.size === 0) rooms.delete(m.pitchRoomId);
  lastSpawnByRoom.delete(m.pitchRoomId);
}

/** Per-interval: advance live Match clocks, end them on time, and reclaim finished pitches. */
function worldcupTickMatches(now: number): void {
  if (worldcupMatches.size === 0) return;
  for (const m of [...worldcupMatches.values()]) {
    if (m.state.phase !== "ended") {
      // Post-goal kickoff freeze: clock paused; just keep lastTickMs current so it resumes
      // cleanly (no accumulated dt jump) when the countdown ends.
      if (m.kickoffUntilMs > now) {
        m.lastTickMs = now;
        broadcastWorldcupMatchState(m, false, now);
        continue;
      }
      if (m.kickoffUntilMs !== 0) m.kickoffUntilMs = 0;
      const dtMs = Math.max(0, now - m.lastTickMs);
      m.lastTickMs = now;
      m.state = worldcupReduceMatch(m.state, { type: "tick", dtMs }, WORLDCUP_MATCH_CFG);
      if (m.state.phase === "golden") m.enteredGoldenPhase = true;
      broadcastWorldcupMatchState(m, false, now);
      if (m.state.phase === "ended") worldcupOnMatchEnded(m, now);
    } else if (
      m.endedAtMs !== null &&
      now - m.endedAtMs >= WORLDCUP_MATCH.resultLingerMs
    ) {
      worldcupTeardownMatch(m);
    }
  }
}

/** Auto-clear stale open Challenges (no one accepted within the timeout). */
function worldcupSweepStaleChallenges(now: number): void {
  if (!WORLDCUP_ENABLED) return;
  const timeout = WORLDCUP_MATCH.challengeTimeoutMs;
  if (timeout <= 0) return;
  for (const [roomId, room] of rooms) {
    const expired: ClientConn[] = [];
    for (const conn of room.values()) {
      if (!conn.challengeOpen) continue;
      if (now - conn.challengeRaisedAtMs >= timeout) {
        conn.challengeOpen = false;
        conn.challengeRaisedAtMs = 0;
        expired.push(conn);
      }
    }
    if (expired.length > 0) broadcastPresenceStateDelta(roomId, expired);
  }
}

// ---------------------------------------------------------------------------
// directInvite: virtual lobby + Match handoff (feature-flagged; grep "directInvite")
// ---------------------------------------------------------------------------

let directInvitePublicBaseUrl = "https://nimiq.space";

export function setDirectInvitePublicBaseUrl(url: string): void {
  directInvitePublicBaseUrl = url.replace(/\/$/, "") || "https://nimiq.space";
}

export function getWalletCurrentRoomId(wallet: string): string | null {
  return findPlayerRoom(wallet);
}

function findConnByWallet(wallet: string): ClientConn | null {
  // Fast path: callers that pass the stored connection key (the user-friendly JWT `sub`,
  // spaces included) match a room key directly.
  const roomId = findPlayerRoom(wallet);
  if (roomId) return rooms.get(roomId)?.get(wallet) ?? null;
  // Fallback: some callers resolve targets into the compact form (no spaces, uppercase) -
  // e.g. whisper targets via `compactAddress`, `findWalletByCustomUsername`, or a stored
  // `lastWhisperPartner`. Connections are keyed by the spaced address, so match on the
  // compacted form to bridge the two normalizations instead of failing to find an online player.
  const target = compactAddress(wallet);
  for (const room of rooms.values()) {
    for (const conn of room.values()) {
      if (compactAddress(conn.address) === target) return conn;
    }
  }
  return null;
}

function directInviteShareUrl(slug: string): string {
  return `${directInvitePublicBaseUrl}/join/${slug}`;
}

function broadcastDirectInviteState(invite: DirectInviteRecord): void {
  const room = rooms.get(invite.lobbyRoomId);
  if (!room) return;
  const hostName = getEffectivePlayerDisplayName(compactAddress(invite.hostWallet));
  const shareUrl = directInviteShareUrl(invite.slug);
  // Everyone in a Play Space room is a participant, so the roster goes to all of them.
  for (const c of room.values()) {
    if (c.streamObserver) continue;
    const viewerKey = c.address.startsWith("guest:")
      ? c.address.slice("guest:".length)
      : c.address;
    const wire = buildInviteStateWire(invite, viewerKey, hostName, shareUrl);
    wsSafeSend(c.ws, { type: "directInviteState", ...wire } satisfies OutMsg);
  }
}

/** Count still-connected members of a Play Space (incl. those away at a Match Pitch). */
function directInviteConnectedCount(slug: string): number {
  let n = 0;
  for (const room of rooms.values()) {
    for (const c of room.values()) {
      if (c.directInviteSlug === slug) n += 1;
    }
  }
  return n;
}

/** Tear down a Play Space once nobody carries its slug anymore. */
function directInviteMaybeTeardown(slug: string): void {
  if (directInviteConnectedCount(slug) > 0) return;
  const invite = getInviteBySlug(slug);
  if (!invite) return;
  closeInvite(slug);
  clearPlaySpaceLayout(invite.lobbyRoomId);
  clearVoxelTextsForRoom(invite.lobbyRoomId);
  rooms.delete(invite.lobbyRoomId);
}

/** Detach a member from the Play Space store (host left / guest removed) + clear their flag. */
function directInviteUnregister(conn: ClientConn, slug: string): void {
  const invite = getInviteBySlug(slug);
  conn.directInviteSlug = null;
  if (!invite) return;
  if (conn.address === invite.hostWallet) {
    markHostLeftLobby(slug);
  } else if (conn.address.startsWith("guest:")) {
    removeInviteParticipant(slug, conn.address.slice("guest:".length));
  }
}

function directInviteReturnParticipant(
  conn: ClientConn,
  invite: DirectInviteRecord
): void {
  conn.directInviteSlug = null;
  const isHost = conn.address === invite.hostWallet;
  if (isHost && isEnterableRoom(invite.hostOriginRoomId)) {
    const saved = spawnMap(invite.hostOriginRoomId).get(conn.address);
    if (saved) {
      teleportPlayer(conn, invite.hostOriginRoomId, saved.x, saved.z);
      return;
    }
    const def = resolveDefaultSpawnForPlayerRoom(invite.hostOriginRoomId);
    if (def) {
      teleportPlayer(conn, invite.hostOriginRoomId, def.x, def.z);
      return;
    }
    teleportPlayer(conn, invite.hostOriginRoomId, 0, 0);
    return;
  }
  const guestSpawn = snapToTile(CHAMBER_DEFAULT_SPAWN.x, CHAMBER_DEFAULT_SPAWN.z);
  teleportPlayer(conn, CHAMBER_ROOM_ID, guestSpawn.x, guestSpawn.z);
}

export function directInviteOnCreated(invite: DirectInviteRecord): void {
  if (!DIRECT_INVITE_ENABLED) return;
  const host = findConnByWallet(invite.hostWallet);
  if (!host) return;
  if (host.challengeOpen) {
    host.challengeOpen = false;
    host.challengeRaisedAtMs = 0;
  }
  // Snapshot where the host stood so leave/expiry can return them precisely. The client
  // joins the lobby over the existing WebSocket (`joinRoom`) - do not teleport here or a
  // follow-up `connectToRoom` disconnect would tear the space down before they land.
  spawnMap(invite.hostOriginRoomId).set(invite.hostWallet, {
    x: host.player.x,
    z: host.player.z,
    y: host.player.y,
  });
  schedulePersistWorldState({ roomId: invite.hostOriginRoomId, kind: "spawns", reason: "invite" });
  fireAchievementEvent(
    invite.hostWallet,
    "private_room",
    achievementUnlockHandler(host.ws)
  );
}

function directInviteOnLobbyConnect(
  conn: ClientConn,
  roomId: string,
  address: string
): void {
  if (!DIRECT_INVITE_ENABLED || !isInviteLobbyRoomId(roomId)) return;
  const slug = roomId.replace("invite-lobby-", "");
  const invite = getInviteBySlug(slug);
  // The space is gone (expired / torn down): don't strand the visitor here.
  if (!invite || invite.lobbyRoomId !== roomId || invite.phase !== "open") {
    conn.directInviteSlug = null;
    wsSafeSend(conn.ws, {
      type: "directInviteError",
      code: "expired",
      message: "This play space has closed.",
    } satisfies OutMsg);
    return;
  }
  if (address === invite.hostWallet) {
    conn.directInviteSlug = slug;
    markHostJoinedLobby(slug);
  } else if (address.startsWith("guest:")) {
    const gid = address.slice("guest:".length);
    if (!getParticipant(invite, gid)) {
      // Not an authorized member (e.g. the space filled up): bounce them.
      conn.directInviteSlug = null;
      wsSafeSend(conn.ws, {
        type: "directInviteError",
        code: "full",
        message: "This play space is full.",
      } satisfies OutMsg);
      return;
    }
    const alreadyJoined = getParticipant(invite, gid)?.joinedLobby === true;
    conn.directInviteSlug = slug;
    markGuestJoinedLobby(slug, gid);
    if (
      isComeOnInHostEligible({
        hostWallet: invite.hostWallet,
        guestAddress: address,
        guestAlreadyJoinedLobby: alreadyJoined,
      })
    ) {
      fireAchievementEvent(
        invite.hostWallet,
        "come_on_in",
        (unlocks) => deliverAchievementUnlocksForWallet(invite.hostWallet, unlocks)
      );
    }
  } else {
    const participant = getParticipantByWallet(invite, address);
    if (!participant) {
      conn.directInviteSlug = null;
      wsSafeSend(conn.ws, {
        type: "directInviteError",
        code: "full",
        message: "This play space is full.",
      } satisfies OutMsg);
      return;
    }
    conn.directInviteSlug = slug;
    markGuestJoinedLobby(slug, participant.guestId);
  }
  const updated = getInviteBySlug(slug);
  if (updated) broadcastDirectInviteState(updated);
}

function directInviteSweepExpired(now: number): void {
  if (!DIRECT_INVITE_ENABLED) return;
  for (const invite of listOpenInvites()) {
    if (now < invite.expiresAtMs) continue;
    // Active spaces keep their join code until close/teardown - not the creation TTL.
    if (invite.participants.length > 0) continue;
    if (directInviteConnectedCount(invite.slug) > 0) continue;
    if (rooms.has(invite.lobbyRoomId)) continue;
    // Abandoned create (never claimed, never joined): reclaim after TTL.
    expireInvitePastTtl(invite.slug);
    const expired = getInviteBySlug(invite.slug);
    if (!expired) continue;
    const room = rooms.get(expired.lobbyRoomId);
    if (room) {
      for (const c of [...room.values()]) {
        wsSafeSend(c.ws, {
          type: "directInviteError",
          code: "expired",
          message: "Play space expired",
        } satisfies OutMsg);
        directInviteReturnParticipant(c, expired);
      }
    }
    rooms.delete(expired.lobbyRoomId);
    clearPlaySpaceLayout(expired.lobbyRoomId);
  }
}

/** A member explicitly leaves the Play Space (host's Leave button, or a guest bailing out). */
function directInviteHandleLeave(conn: ClientConn): void {
  const slug = conn.directInviteSlug;
  if (!slug) return;
  const invite = getInviteBySlug(slug);
  const isHost = !!invite && conn.address === invite.hostWallet;
  directInviteUnregister(conn, slug);
  if (isHost && isEnterableRoom(invite.hostOriginRoomId)) {
    const saved = spawnMap(invite.hostOriginRoomId).get(conn.address);
    if (saved) {
      teleportPlayer(conn, invite.hostOriginRoomId, saved.x, saved.z);
    } else {
      const def = resolveDefaultSpawnForPlayerRoom(invite.hostOriginRoomId);
      teleportPlayer(conn, invite.hostOriginRoomId, def?.x ?? 0, def?.z ?? 0);
    }
  } else {
    const g = snapToTile(CHAMBER_DEFAULT_SPAWN.x, CHAMBER_DEFAULT_SPAWN.z);
    teleportPlayer(conn, CHAMBER_ROOM_ID, g.x, g.z);
  }
  const updated = getInviteBySlug(slug);
  if (updated) broadcastDirectInviteState(updated);
  directInviteMaybeTeardown(slug);
}

/** A member's socket closed: detach them and tear the space down if it is now empty. */
function directInviteOnDisconnect(conn: ClientConn): void {
  const slug = conn.directInviteSlug;
  if (!slug) return;
  directInviteUnregister(conn, slug);
  const updated = getInviteBySlug(slug);
  if (updated) broadcastDirectInviteState(updated);
  directInviteMaybeTeardown(slug);
}

/** worldcup: what the crowd and the scoreboard show, without the one player it is sent to. */
function worldcupLeaderboardForRecording(roomId: string): RecordedMsg {
  return {
    type: "worldcupLeaderboard",
    roomId,
    topCountries: worldcupGetTopCountries(8),
    prevWinnerCountry: worldcupGetPreviousDayWinner()?.country ?? null,
  };
}

// worldcup: at UTC midnight the daily tally resets - push the cleared scoreboard and the
// new champion flag to everyone on the pitch so the crowd starts celebrating yesterday's
// winner. Cheap to call every tick; only does work at the day boundary.
function worldcupCheckDailyReset(nowMs: number): void {
  if (!WORLDCUP_ENABLED) return;
  if (!worldcupRolloverIfNeeded(nowMs)) return;
  const topCountries = worldcupGetTopCountries(8);
  const prevWinnerCountry = worldcupGetPreviousDayWinner()?.country ?? null;
  for (const [roomId, room] of rooms) {
    if (normalizeRoomId(roomId) !== WORLDCUP_FIELD_ROOM_ID) continue;
    roomRecorder.message(roomId, worldcupLeaderboardForRecording(roomId));
    for (const c of room.values()) {
      if (c.ws.readyState !== 1) continue;
      wsSafeSend(c.ws, {
        type: "worldcupLeaderboard",
        roomId,
        selfCountry: worldcupGetPlayerCountry(c.address),
        topCountries,
        prevWinnerCountry,
        dailyReset: true,
      } satisfies OutMsg);
    }
  }
}

export function startRoomTick(): void {
  roomRecorder.start();
  loadCanvasClaims();
  loadSignboards();
  loadBillboards();
  loadSaleDisplays();
  loadDesigns();
  loadVoxelTexts();
  loadMazeRecords();
  loadRoomThumbsUp();
  loadPublicDemotionNoticesStore();
  const demoted = runRoomPublicBuildGateMigration(
    listRoomDefinitions()
      .filter((d) => !d.isBuiltin && !!d.ownerAddress)
      .map((d) => ({
        id: d.id,
        displayName: d.displayName,
        ownerAddress: d.ownerAddress!,
        isOfficial: Boolean(d.isOfficial),
        isPublic: d.isPublic,
      })),
    getRoomBuildScore,
    forceDynamicRoomPrivate
  );
  if (demoted > 0) {
    broadcastRoomCatalogRefresh();
  }
  syncPublicDirectoryRoom();
  // worldcup: restore player-placed balls + the season tally + goal-reward counters
  if (WORLDCUP_ENABLED) {
    loadWorldcupBalls();
    loadWorldcupScores();
    loadWorldcupGoalRewards();
  }
  loadDailyEarnAllowance();
  tickClaimableBlockReactivations(Date.now());
  // wilds: seed the zone maps before anyone can receive a welcome
  wildsWorld();
  // land: lay the paths and refresh linked rooms, likewise
  startLandWorlds();
  startGoldRooms();
  setInterval(sweepEndedMemberships, MEMBERSHIP_SWEEP_MS);
  // For a crash or a hard kill, which cannot save anything on the way out.
  setInterval(rememberEveryPlace, PLACES_SAVE_MS);
  setInterval(() => {
    const tickStart = performance.now();
    const now = Date.now();

    tickClaimableBlockReactivations(now);
    tickSeasonalPresence(now);

    // worldcup: daily UTC scoreboard reset (broadcasts cleared tally + new champion flag)
    worldcupCheckDailyReset(now);

    tickExplorationDailyRollover(
      now,
      () => {
        const explorationOnline: Array<{ wallet: string; roomId: string }> =
          [];
        for (const [roomId, room] of rooms) {
          for (const c of room.values()) {
            if (c.streamObserver) continue;
            explorationOnline.push({ wallet: c.address, roomId });
          }
        }
        return explorationOnline;
      },
      (wallet, unlocks) => {
        achievementUnlockHandlerForAddress(wallet)(unlocks);
      }
    );

    // Check canvas timer
    checkCanvasTimer();
    
    // Check canvas cooldown
    checkCanvasCooldown();
    checkCanvasCountdown();

    directoryHotSyncTicks += 1;
    if (directoryHotSyncTicks >= DIRECTORY_HOT_SYNC_EVERY_TICKS) {
      directoryHotSyncTicks = 0;
      const directoryStart = performance.now();
      syncPublicDirectoryRoom();
      broadcastDirectoryRanking(now);
      reportSlowWork("directory refresh (inside game tick)", directoryStart);
    }

    const roomsStart = performance.now();
    for (const [roomId, room] of rooms) {
      const dt = TICK_MS / 1000;
      let changed = false;
      const placed = placedMap(roomId);
      if (tickExpiredGatesForRoom(roomId, now)) changed = true;
      tickBillboardAudienceDwell(roomId, room, TICK_MS);
      const isCanvas = normalizeRoomId(roomId) === CANVAS_ROOM_ID;
      for (const c of room.values()) {
        const isFieldFreeMove = worldcupIsFieldLikeRoom(roomId);
        const hadPathBeforeTick = c.pathQueue.length > 0;
        const skipStepping =
          ANALYTIC_PATH_SKIP_STEPPING &&
          c.pathQueue.length > 0 &&
          c.pathMove &&
          !isFieldFreeMove;
        let result: {
          changed: boolean;
          arrivedTiles: Array<{ x: number; z: number }>;
        };
        if (skipStepping) {
          const tickResult = tickAnalyticPathHuman({
            player: c.player,
            pathQueue: c.pathQueue,
            pathMove: c.pathMove!,
            nowMs: now,
            bounds: worldcupMoveClampBounds(roomId),
            waypointY: (layer, gx, gz) => waypointY(layer, gx, gz, placed),
          });
          if (c.pathQueue.length === 0) {
            clearConnPathMove(c);
          }
          result = {
            changed: tickResult.changed,
            arrivedTiles: tickResult.newArrivedTiles,
          };
        } else {
          result = advanceAlongPathHuman(
            roomId,
            c.player,
            c.pathQueue,
            dt,
            placed
          );
          if (c.pathQueue.length === 0) {
            clearConnPathMove(c);
          }
        }
        if (hadPathBeforeTick && c.pathQueue.length === 0) {
          c.pathDrainedAtMs = now;
          c.moveOrderDupPending = false;
          emitMovementWatchClear(roomId, c.address);
        }
        if (c.pathQueue.length > 0) tickDieContact(roomId, c, placed, now);
        if (result.changed) changed = true;
        courses.walked(c.address, result.arrivedTiles);
        hall.walked(c.address, result.arrivedTiles);
        if (result.arrivedTiles.length > 0) {
          queueDistinctTilesWalked(
            c.address,
            roomId,
            result.arrivedTiles,
            achievementUnlockHandlerForAddress(c.address)
          );
          if (normalizeRoomId(roomId) === WORLDCUP_FIELD_ROOM_ID) {
            recordOutfieldTilesWalked(
              c.address,
              roomId,
              result.arrivedTiles,
              achievementUnlockHandlerForAddress(c.address)
            );
          }
        }
        if (DEBUG_MOVEMENT && result.arrivedTiles.length > 0) {
          const next = c.pathQueue[0];
          logMovementDebug("tick:tileCrossing", {
            address: c.address.slice(0, 14),
            roomId,
            enteredTiles: result.arrivedTiles,
            pos: {
              x: c.player.x,
              y: c.player.y,
              z: c.player.z,
            },
            nextGoal: next
              ? {
                  x: next.x,
                  z: next.z,
                  layer: next.layer,
                  y: waypointY(next.layer, next.x, next.z, placed),
                }
              : null,
            queueLen: c.pathQueue.length,
          });
        }
        // worldcup: on the pitch (field or Match Pitch), free movement rests at the exact
        // float point - skip the grid drift-snap that would pull players to a tile center.
        // hall: whoever falls with their tile stays where it was, also when the one next to it holds.
        if (c.pathQueue.length === 0 && !isFieldFreeMove && !hall.holds(c.address)) {
          const moverCtx: PathfindMoverContext = {
            address: compactAddress(c.address),
            nowMs: now,
          };
          const drift = resolveNearestTerrainNode(
            roomId,
            c.player.x,
            c.player.y,
            c.player.z,
            placed,
            moverCtx
          );
          if (drift) {
            const wy = waypointY(
              drift.layer,
              drift.x,
              drift.z,
              placed
            );
            const d = Math.hypot(
              c.player.x - drift.x,
              c.player.y - wy,
              c.player.z - drift.z
            );
            if (d > STANCE_SNAP_DRIFT_EPS) {
              snapPlayerToTerrainGrid(c.player, placed, roomId, moverCtx);
              changed = true;
            }
          }
        }

        // Canvas room: claim tiles as player moves
        if (isCanvas && result.arrivedTiles && result.arrivedTiles.length > 0) {
          for (const tile of result.arrivedTiles) {
            // Check if player reached the exit portal (blue hexagonal quarter block)
            const tileKey_str = tileKey(tile.x, tile.z);
            const tileProps = placed.get(tileKey_str);
            const isExitPortal = isExitPortalTile(tileProps);
            
            if (isExitPortal) {
              handleCanvasPortalEntry(c, room);
              continue;
            }
            
            // Track steps for tiles that aren't the exit portal
            const currentSteps = canvasPlayerSteps.get(c.address) || 0;
            canvasPlayerSteps.set(c.address, currentSteps + 1);
            
            console.log(`[canvas] Player ${c.address.slice(0, 8)}... claimed tile (${tile.x}, ${tile.z}), total steps: ${currentSteps + 1}`);
            const result = claimTile(tile.x, tile.z, c.address);
            
            // Broadcast the new claim
            broadcast(roomId, {
              type: "canvasClaim",
              x: tile.x,
              z: tile.z,
              address: c.address,
            });
            
            // If an old tile was removed due to 10-tile limit, broadcast its removal
            if (result.removedTile) {
              console.log(`[canvas] Broadcasting removal of oldest tile (${result.removedTile.x}, ${result.removedTile.z})`);
              broadcast(roomId, {
                type: "canvasClaim",
                x: result.removedTile.x,
                z: result.removedTile.z,
                address: "", // Empty address means unclaim
              });
            }
          }
        }
      }
      if (room.size && tickWanderers(roomId, now, dt)) changed = true;
      maybeDuplicatePendingMoveOrders(roomId, room, now);
      maybeBroadcastPoseHeartbeat(roomId, room, now, placed);
      broadcastTickStateIfAllowed(roomId, room, now, changed);

      // worldcup: simulate any balls in this room (single isolated hook)
      if (WORLDCUP_ENABLED && worldcupRoomHasBalls(roomId)) {
        const ballPlayers = [];
        for (const c of room.values()) {
          if (c.streamObserver) continue;
          if (c.spectatingMatchId) continue; // worldcup: Spectators can't touch the ball
          const pose = playerPoseNow(c, now, roomId, placed);
          ballPlayers.push({
            x: pose.x,
            z: pose.z,
            vx: pose.vx,
            vz: pose.vz,
            address: c.address,
          });
        }
        const nRoom = normalizeRoomId(roomId);
        const isFieldRoom = nRoom === WORLDCUP_FIELD_ROOM_ID;
        const isMatchPitch = worldcupIsMatchPitch(nRoom);
        // The Free Play Field and every ephemeral Match Pitch share the same open pitch:
        // fixed field bounds (+ goal openings), Goalies on each goal, and goal scoring.
        const isFieldLike = isFieldRoom || isMatchPitch;
        // Non-field-like rooms: bounce balls off solid blocks and off the edge of the
        // walkable floor, so a ball rolls across extra-floor tiles that extend the room
        // past its base bounds instead of stopping at the original wall.
        // Built lazily on the first solid-tile check, not every tick for every room with a ball.
        let ballBlocked: Set<string> | null = null;
        // worldcup: Goalies defend every goal. Step them, then either inject them as
        // kicker pseudo-players (clear the ball) or as blocker colliders.
        let goalieColliders: Array<{ x: number; z: number; radius: number }> | undefined;
        if (isFieldLike) {
          const g = worldcupStepGoaliesForRoom(roomId, WORLDCUP_FIELD_GOALS);
          if (g.kickers.length > 0) ballPlayers.push(...g.kickers);
          if (g.colliders.length > 0) goalieColliders = g.colliders;
          worldcupMaybeBroadcastGoalieState(roomId, g.wire, now);
        }
        worldcupTickRoomBalls({
          roomId,
          bounds: isFieldLike ? getRoomBaseBounds(roomId) : walkBounds(roomId),
          players: ballPlayers,
          now,
          dt,
          isSolidTile: isFieldLike
            ? undefined
            : (tx, tz) =>
                (ballBlocked ??= blockingKeys(roomId)).has(tileKey(tx, tz)) ||
                !isWalkableForRoom(roomId, tx, tz),
          // goal scoring on the field (rewards + leaderboard) and in Match Pitches (score only)
          goals: isFieldLike ? WORLDCUP_FIELD_GOALS : undefined,
          onGoal: isFieldRoom
            ? (_ball, goalId, scorer) => handleWorldcupGoal(roomId, goalId, scorer)
            : isMatchPitch
              ? (ball, goalId) =>
                  worldcupHandleMatchGoal(nRoom, goalId, ball.lastKickerAddress)
              : undefined,
          colliders: goalieColliders,
          broadcastBallState: (balls) =>
            broadcast(roomId, { type: "ballState", roomId, balls }),
        });
      }

      // Send canvas timer updates every second
      if (isCanvas && canvasTimerActive && now % 1000 < TICK_MS) {
        const timeRemaining = Math.max(0, canvasTimerEndTime - now);
        broadcast(roomId, {
          type: "canvasTimer",
          timeRemaining,
        });
      }
    }

    const gamesStart = performance.now();
    observeWork("tick: rooms", gamesStart - roomsStart);

    // worldcup: advance live 1v1 Match clocks / reclaim finished pitches + expire stale challenges
    if (WORLDCUP_ENABLED) {
      worldcupTickPending(now);
      worldcupTickMatches(now);
      worldcupSweepStaleChallenges(now);
    }
    tickMosquitoTagRooms(now);
    communityGames.tick();
    courses.tick(now);
    hall.tick(now);
    tickWildsRoom(now);
    for (const world of landWorlds.values()) world.tick(now);
    goldRooms?.tick(now);
    if (DIRECT_INVITE_ENABLED) {
      directInviteSweepExpired(now);
    }
    dropWelcomeTilesOfEmptyRooms();
    observeWork("tick: matches, tag, wilds, land", performance.now() - gamesStart);
    reportSlowWork("game tick", tickStart);
  }, TICK_MS);
}

export function walletHasOpenChallenge(wallet: string): boolean {
  const c = findConnByWallet(wallet);
  return c?.challengeOpen === true;
}

export function getHostDisplayNameForInvite(wallet: string): string {
  return getEffectivePlayerDisplayName(compactAddress(wallet));
}

/** Where this player comes back to, see {@link resolveResumeLogin}. */
function rememberPlace(conn: ClientConn, roomId: string): void {
  if (conn.streamObserver) return;
  const at = isGameWorldRoomId(roomId) ? gameWorldOrigins.get(conn.address) : { ...conn.player, roomId };
  if (!at) return;
  const { x, y, z } = at;
  setPlayerLastSession(compactAddress(conn.address), { roomId: at.roomId, x, z, y, disconnectedAt: Date.now() });
}

/** Before a restart, which ends the process without anybody leaving first. */
export function rememberEveryPlace(): void {
  for (const [roomId, room] of rooms) {
    for (const conn of room.values()) rememberPlace(conn, roomId);
  }
}

/** Where the player last was, while that still counts as coming back. */
function recentPlace(address: string): PlayerLastSession | null {
  const last = getPlayerLastSession(compactAddress(address));
  return last && Date.now() - last.disconnectedAt <= PLAYER_RECONNECT_GRACE_MS ? last : null;
}

/**
 * guests: whoever signs in over the game goes on where they stood without an account, in the Arcade or in the lobby of
 * a game. `account`: who they are now, once they have shown that they were this guest. They take over the place in a
 * game that has not begun.
 */
export function placeOfGuest(guest: string, account: string | null = null): { roomId: string; spawn?: { x: number; z: number } } {
  if (account !== null) {
    hall.handOver(guest, account);
    const lobby = hall.lobbyRoom(account);
    if (lobby) return { roomId: lobby };
  }
  const here = findPlayerRoom(guest);
  const conn = here ? rooms.get(here)?.get(guest) : undefined;
  const at = here && conn ? { roomId: here, x: conn.player.x, z: conn.player.z } : isArcadeGuest(guest) ? recentPlace(guest) : null;
  return at && isArcadeRoomId(at.roomId) ? { roomId: at.roomId, spawn: { x: at.x, z: at.z } } : { roomId: arcadeWithRoom() };
}

/** Tiles between a door and where the player stands here: they may still be a second of walking apart. */
const DOOR_REACH_TILES = MOVE_SPEED;

/**
 * True when `tile` is where a door leads that the player went through: a door to `roomId` in the
 * room they were just in, close to where they stood. Call after {@link claimAccountForWindow}.
 */
export function arrivesThroughDoor(
  address: string,
  roomId: string,
  tile: { x: number; z: number }
): boolean {
  const last = recentPlace(address);
  if (!last) return false;
  return welcomeDoorsForRoom(last.roomId, address).some(
    (d) =>
      d.targetRoomId === normalizeRoomId(roomId) &&
      d.spawnX === tile.x &&
      d.spawnZ === tile.z &&
      Math.max(Math.abs(d.x - last.x), Math.abs(d.z - last.z)) <= DOOR_REACH_TILES
  );
}

/** Login / reconnect placement when client sends `resume=1` (within grace window). */
export function resolveResumeLogin(address: string): {
  roomId: string;
  spawn: { x: number; z: number; y?: number };
  /** No last place: they arrive in the Hub like everybody else. */
  fresh?: boolean;
} {
  const fallback = {
    roomId: CHAMBER_ROOM_ID,
    fresh: true,
    spawn: {
      x: CHAMBER_DEFAULT_SPAWN.x,
      z: CHAMBER_DEFAULT_SPAWN.z,
    },
  };
  const last = recentPlace(address);
  // Their game goes on without them: back into it.
  const world = communityGames.worldOf(address);
  if (world) {
    if (last && !gameWorldOrigins.has(address)) gameWorldOrigins.set(address, { ...last, worldId: world });
    return { roomId: world, spawn: { x: 0, z: 0 } };
  }
  if (!last) return fallback;
  let roomId = normalizeRoomId(last.roomId);
  // hall: into the run they were in, or back to where they came from.
  const hallSpot = hall.comeBack(address, roomId);
  if (hallSpot && isHallRunRoomId(hallSpot.roomId)) return { roomId: hallSpot.roomId, spawn: { x: hallSpot.x, z: hallSpot.z } };
  if (hallSpot) ({ roomId } = hallSpot);
  if (!hasRoom(roomId)) return fallback;
  if (isCosmeticGalleryRoom(roomId) && !canEnterShaper(address)) return fallback;
  if (isClosedRoom(roomId, address)) return fallback;
  // The maze is a race: whoever dropped out of it is outside again, at its door.
  if (roomId === CANVAS_ROOM_ID) return { roomId: HUB_ROOM_ID, spawn: { ...HUB_MAZE_EXIT_SPAWN } };
  const t = hallSpot ?? snapToTile(last.x, last.z);
  if (!isWalkableForRoom(roomId, t.x, t.z)) {
    return { roomId, spawn: resolveStandardJoinSpawn(roomId) };
  }
  return {
    roomId,
    spawn: {
      x: t.x,
      z: t.z,
      ...(typeof last.y === "number" && Number.isFinite(last.y) ? { y: last.y } : {}),
    },
  };
}

/**
 * What they chose on the login card (`start=arcade` or `hub`), and `last`, where they were a moment ago. A game that
 * still goes on comes first. Null: `last` it is.
 */
export function startRoom(start: string | null, last: string, address: string): string | null {
  const room = normalizeRoomId(last);
  if (isGameWorldRoomId(room) || isHallRunRoomId(room)) return null;
  if (start === "arcade" && !isArcadeRoomId(room) && !isClosedArcade(ARCADE_ROOM_ID, address)) return ARCADE_ROOM_ID;
  return start === "hub" && isArcadeRoomId(room) ? HUB_ROOM_ID : null;
}

/** Close code: the account was opened in another window, which plays on. */
export const WS_OPENED_ELSEWHERE = 4010;

/**
 * One window per account. Players are kept by address, so two windows would steer one player,
 * and closing either would take it away from the other. Call before {@link addClient}, and
 * before working out where to resume: the old window's player leaves here, so the new one
 * starts from its spot.
 *
 * @returns false when this window should go to the login screen instead: it only reconnects by
 * itself (e.g. a laptop waking up) while the player has moved on to another one. Also false for
 * an attempt the window has given up on, which a bad connection delivered after a newer one.
 */
export function claimAccountForWindow(
  address: string,
  o: { windowId: string | null; attempt?: number; autoReconnect: boolean; streamObserver: boolean; roomId: string }
): boolean {
  const key = compactAddress(address);
  const others: ClientConn[] = [];
  for (const room of rooms.values()) {
    for (const conn of room.values()) {
      // Watching a stream and playing are separate, also with one account.
      if (compactAddress(conn.address) === key && Boolean(conn.streamObserver) === o.streamObserver) {
        others.push(conn);
      }
    }
  }
  if (
    o.autoReconnect &&
    others.some((c) => c.windowId !== o.windowId && c.ws.readyState === 1)
  ) {
    return false;
  }
  if (others.some((c) => c.windowId === o.windowId && c.attempt > (o.attempt ?? 0))) {
    return false;
  }
  for (const c of others) {
    const slug = c.directInviteSlug;
    c.leave({
      // Going back into the same Play Space: leaving it first could close it or end a guest's stay.
      keepPlaySpace:
        address.startsWith("guest:") ||
        (!!slug && `invite-lobby-${slug}` === normalizeRoomId(o.roomId)),
    });
    // Tabs from before this existed would reconnect at once and push the new window out again.
    // They reload on 4001.
    c.ws.close(c.windowId === null ? 4001 : WS_OPENED_ELSEWHERE, "opened_elsewhere");
  }
  return true;
}

export function addClient(
  roomIdRaw: string,
  ws: WebSocket,
  address: string,
  /** A tile the server chose. Without one: where they just were in this room, else the room's start. */
  spawnHint?: { x: number; z: number },
  sessionFlags?: {
    nimiqPay?: boolean;
    streamObserver?: boolean;
    guestDisplayName?: string;
    guestId?: string;
    /** The version of the terms a guest agreed to. */
    guestTerms?: string;
    /** Credit Door Crasher when spawn came from explicit door URL params. */
    explorationDoorSpawn?: boolean;
    /** Address reported by the trusted reverse proxy. */
    clientIp?: string | null;
    /** Admin Invisibility requested at connect (admin + query only). */
    adminInvisible?: boolean;
    windowId?: string | null;
    /** Coarse device type, for the Event Log. */
    device?: SessionDevice;
    attempt?: number;
  }
): void {
  const streamObserver = sessionFlags?.streamObserver === true;
  const requestedRoomId = normalizeRoomId(roomIdRaw);
  let roomId = requestedRoomId;
  let canvasGateRedirect = false;

  if (
    address.startsWith("guest:") &&
    isInviteLobbyRoomId(normalizeRoomId(roomId))
  ) {
    const slug = roomId.slice("invite-lobby-".length);
    const invite = getInviteBySlug(slug);
    const guestId = address.slice("guest:".length);
    let denied: { code: "expired" | "full" | "closed"; message: string } | null =
      null;
    if (!invite || invite.lobbyRoomId !== roomId || invite.phase !== "open") {
      denied = {
        code: invite?.phase === "expired" ? "expired" : "closed",
        message: "This play space has closed.",
      };
    } else if (!getParticipant(invite, guestId)) {
      denied = { code: "closed", message: "This play space has closed." };
    }
    if (denied) {
      wsSafeSend(ws, {
        type: "directInviteError",
        code: denied.code,
        message: denied.message,
      } satisfies OutMsg);
      ws.close(4004, "play_space_unavailable");
      return;
    }
  }

  // hall: into the run they were in, or back to where they came from.
  const hallSpot = streamObserver ? null : hall.comeBack(address, roomId);
  if (hallSpot) {
    ({ roomId } = hallSpot);
    spawnHint = hallSpot;
  }
  const ownRun = hallSpot !== null && isHallRunRoomId(roomId);
  const ownGameWorld = isGameWorldRoomId(roomId) && communityGames.worldOf(address) === roomId;
  const roomRefused = !ownRun && !ownGameWorld && !isEnterableRoom(roomId);
  if (roomRefused) roomId = HUB_ROOM_ID;
  if (isClosedHall(roomId, address) || isClosedArcade(roomId, address)) roomId = CHAMBER_ROOM_ID;
  if (isArcadeGuest(address) && !guestMayBeIn(roomId)) {
    roomId = arcadeWithRoom();
    spawnHint = undefined;
  }

  if (requestedRoomId === CANVAS_ROOM_ID) {
    if (canvasCooldownActive || canvasTimerActive || canvasRoundEnding) {
      canvasGateRedirect = true;
      roomId = HUB_ROOM_ID;
    }
  }

  // wilds: teleporter-only. A reconnect resumes a run in progress (later zones need the run
  // that reached them, else zone 1); anyone else lands in the Hub. Admins may join directly.
  let wildsRedirect = false;
  if (isWildsRoomId(roomId) && !isAdmin(address) && !wildsWorld()?.hasActiveRun(address)) {
    roomId = HUB_ROOM_ID;
    wildsRedirect = true;
  } else if (isWildsRoomId(roomId) && !wildsWorld()?.canEnter(address, normalizeRoomId(roomId))) {
    roomId = WILDS_ROOM_ID;
    wildsRedirect = true;
  }
  // wilds: only a knockout leads to the Overspace; a lost connection finds its way back there.
  if (isOverspaceRoomId(roomId) && !wildsOverspace?.mayEnter(address)) {
    roomId = HUB_ROOM_ID;
    wildsRedirect = true;
  }

  // homes: nobody but its people gets in by the address of a private home alone.
  const homeRedirect = !homes.mayEnter(roomId, address);
  if (homeRedirect) roomId = CHAMBER_ROOM_ID;

  const spawnHintForPlacement = wildsRedirect || roomRefused || homeRedirect ? undefined : canvasGateRedirect
    ? { x: HUB_MAZE_EXIT_SPAWN.x, z: HUB_MAZE_EXIT_SPAWN.z }
    : spawnHint;
  
  if (isInviteLobbyRoomId(normalizeRoomId(roomId))) {
    ensurePlaySpaceLayout(roomId);
  }
  if (isTutorialRuntimeRoomId(roomId) || isTutorialStagingRoomId(roomId)) {
    ensureTutorialRoomLayout(roomId);
  }
  ensureHallLayout(roomId);
  if (normalizeRoomId(roomId) === PUBLIC_DIRECTORY_ROOM_ID) {
    syncPublicDirectoryRoom();
  }
  const room = roomOf(roomId);
  const compactSelf = compactAddress(address);
  const displayName =
    sessionFlags?.guestDisplayName?.trim() ||
    getEffectivePlayerDisplayName(compactSelf);
  const recentAliases = getRecentAliases(compactSelf);

  const player: PlayerState = {
    address,
    displayName,
    recentAliases,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vz: 0,
    ...(sessionFlags?.nimiqPay ? { nimiqPay: true } : {}),
  };

  let placedSpawn = false;
  let resolvedSpawnTile = false;
  /** Their own last place, or a tile the way in points to: they stand exactly there. */
  let ownSpawnTile = false;
  const isCanvasRoom = normalizeRoomId(roomId) === CANVAS_ROOM_ID;
  const isChamberRoom = normalizeRoomId(roomId) === CHAMBER_ROOM_ID;
  const isPixelRoomConnect = normalizeRoomId(roomId) === PIXEL_ROOM_ID;
  const isGalleryRoomConnect = isCosmeticGalleryRoom(roomId);

  const applySpawnHint = (): boolean => {
    if (
      !spawnHintForPlacement ||
      !Number.isFinite(spawnHintForPlacement.x) ||
      !Number.isFinite(spawnHintForPlacement.z)
    ) {
      return false;
    }
    const t = snapToTile(spawnHintForPlacement.x, spawnHintForPlacement.z);
    if (!isWalkableForRoom(roomId, t.x, t.z)) return false;
    player.x = t.x;
    player.z = t.z;
    placedSpawn = true;
    resolvedSpawnTile = true;
    ownSpawnTile = true;
    return true;
  };

  if (isCanvasRoom) {
    ({ x: player.x, z: player.z } = MAZE_START);
    placedSpawn = true;
    resolvedSpawnTile = true;
  } else if (isPixelRoomConnect) {
    if (!applySpawnHint()) {
      const t = snapToTile(PIXEL_DEFAULT_SPAWN.x, PIXEL_DEFAULT_SPAWN.z);
      if (isWalkableForRoom(roomId, t.x, t.z)) {
        player.x = t.x;
        player.z = t.z;
        player.y = 0;
        placedSpawn = true;
        resolvedSpawnTile = true;
      }
    }
  } else if (isChamberRoom) {
    if (!applySpawnHint()) {
      const t = snapToTile(CHAMBER_DEFAULT_SPAWN.x, CHAMBER_DEFAULT_SPAWN.z);
      if (isWalkableForRoom(roomId, t.x, t.z)) {
        player.x = t.x;
        player.z = t.z;
        placedSpawn = true;
        resolvedSpawnTile = true;
      }
    }
  } else if (isGalleryRoomConnect) {
    if (!applySpawnHint()) {
      const t = snapToTile(
        COSMETIC_GALLERY_DEFAULT_SPAWN.x,
        COSMETIC_GALLERY_DEFAULT_SPAWN.z
      );
      if (isWalkableForRoom(roomId, t.x, t.z)) {
        player.x = t.x;
        player.z = t.z;
        player.y = 0;
        placedSpawn = true;
        resolvedSpawnTile = true;
      }
    }
  } else if (isInviteLobbyRoomId(normalizeRoomId(roomId))) {
    if (!applySpawnHint()) {
      const ps = playSpaceJoinSpawn(roomId);
      const t = snapToTile(ps.x, ps.z);
      if (isWalkableForRoom(roomId, t.x, t.z)) {
        player.x = t.x;
        player.z = t.z;
        placedSpawn = true;
        resolvedSpawnTile = true;
      }
    }
  } else if (
    isTutorialRuntimeRoomId(roomId) ||
    isTutorialStagingRoomId(roomId)
  ) {
    if (!applySpawnHint()) {
      const ps = getPlaySpaceRoomRuntime(roomId)?.joinSpawn;
      if (ps) {
        const t = snapToTile(ps.x, ps.z);
        if (isWalkableForRoom(roomId, t.x, t.z)) {
          player.x = t.x;
          player.z = t.z;
          placedSpawn = true;
          resolvedSpawnTile = true;
        }
      }
    }
  } else if (normalizeRoomId(roomId) === PUBLIC_DIRECTORY_ROOM_ID) {
    if (!applySpawnHint()) {
      const t = snapToTile(PUBLIC_DIRECTORY_SPAWN.x, PUBLIC_DIRECTORY_SPAWN.z);
      player.x = t.x;
      player.z = t.z;
      player.y = 0;
      placedSpawn = true;
      resolvedSpawnTile = true;
    }
  } else if (applySpawnHint()) {
    /* explicit spawn hint for this room */
  }
  if (!placedSpawn && normalizeRoomId(recentPlace(address)?.roomId ?? "") === normalizeRoomId(roomId)) {
    const saved = spawnMap(roomId).get(address);
    if (saved) {
      const t = snapToTile(saved.x, saved.z);
      if (isWalkableForRoom(roomId, t.x, t.z)) {
        player.x = t.x;
        player.z = t.z;
        if (typeof saved.y === "number" && Number.isFinite(saved.y)) {
          player.y = saved.y;
        }
        resolvedSpawnTile = true;
        ownSpawnTile = true;
      }
    }
  }
  if (!resolvedSpawnTile && isArcadeRoomId(roomId)) {
    Object.assign(player, arcadeSpawn(roomId));
    resolvedSpawnTile = true;
  }
  if (!resolvedSpawnTile && isWildsRoomId(roomId)) {
    const sp = wildsSpawnFor(roomId);
    player.x = sp.x;
    player.z = sp.z;
    resolvedSpawnTile = true;
  }
  if (!resolvedSpawnTile && hallLayout(roomId)) {
    ({ x: player.x, z: player.z } = hallLayout(roomId)!.spawn);
    resolvedSpawnTile = true;
  }
  if (!resolvedSpawnTile && isOverspaceRoomId(roomId)) {
    ({ x: player.x, z: player.z } = OVERSPACE_SPAWNS[0]!);
    resolvedSpawnTile = true;
  }
  if (!resolvedSpawnTile) {
    const def = resolveDefaultSpawnForPlayerRoom(roomId);
    if (def) {
      player.x = def.x;
      player.z = def.z;
      resolvedSpawnTile = true;
    }
  }

  if (!ownSpawnTile) {
    ({ x: player.x, z: player.z } = arrivalSpot(roomId, address, player));
  }
  if (resolvedSpawnTile) {
    reconcileSpawnY(player, roomId);
  }

  const { sessionId, startedAt: sessionStartedAt } = beginSession(
    address,
    roomId,
    {
      nimiqPay: sessionFlags?.nimiqPay === true,
      spawn: { x: player.x, z: player.z },
      device: sessionFlags?.device,
      streamObserver,
      terms: sessionFlags?.guestTerms,
    }
  );
  const conn: ClientConn = {
    ws,
    windowId: sessionFlags?.windowId ?? null,
    attempt: sessionFlags?.attempt ?? 0,
    leave: (o) => onClose(o),
    address,
    displayName,
    sessionId,
    sessionStartedAt,
    lastMoveToAt: 0,
    moveToBudget: { tokens: MOVE_TO_BURST, at: Date.now() },
    blocked: null,
    editTooSoon: false,
    voxelTextBudget: { tokens: VOXEL_TEXT_COMMAND_BURST, at: Date.now() },
    ...takePaceBack(address),
    player,
    pathQueue: [],
    pathMove: null,
    walkId: 0,
    pathDrainedAtMs: null,
    moveOrderDupPending: false,
    moveAbortDup: null,
    lastPoseHeartbeatAtMs: null,
    pendingBlockClaimId: null,
    clientIp: sessionFlags?.clientIp ?? null,
    lastBlockClaimBeginAt: 0,
    lastBlockClaimTickAt: 0,
    lastBlockClaimCompleteAttemptAt: 0,
    nimSendIntent: false,
    chatTyping: false,
    challengeOpen: false,
    challengeRaisedAtMs: 0,
    matchId: null,
    pendingMatchId: null,
    spectatingMatchId: null,
    directInviteSlug: null,
    viewInterest: {
      centerX: player.x,
      centerZ: player.z,
      halfW: DEFAULT_INTEREST_HALF_TILES,
      halfH: DEFAULT_INTEREST_HALF_TILES,
    },
    subscribedChunks: new Set<string>(),
    movementWatchThrottle: { lastMarkerKey: null, lastMarkerAtMs: 0 },
    blockedClickLog: { key: "", at: 0, skipped: 0 },
    refusalLog: { key: "", at: 0, skipped: 0 },
    traceThrottle: { at: 0 },
    mosquitoTagStungUntilMs: 0,
    ...(streamObserver ? { streamObserver: true } : {}),
    ...(sessionFlags?.nimiqPay ? { sessionNimiqPay: true } : {}),
    ...(sessionFlags?.adminInvisible && isAdmin(address)
      ? { adminInvisible: true }
      : {}),
  };
  initClientViewInterest(conn, player.x, player.z);
  giveBlockList(conn);

  syncWanderers(roomId, Date.now());
  room.set(address, conn);
  connOfSocket.set(ws, conn);
  roomRecorder.occupancyChanged(roomId, hasPlayer(roomId));
  console.log(
    `[rooms] connect ${address.slice(0, 12)}… room=${roomId} name="${displayName}"${streamObserver ? " streamObserver" : ""}`
  );

  const welcomeStarted = performance.now();
  const others = presenceBetweenBlocked(playersVisibleToViewer(
    { isGameAdmin: isAdmin(address) },
    snapshotPlayers(roomId).filter((p) => p.address !== address)
  ).map((p) => (isAdmin(address) ? p : stripAdminOnlyPresenceCues(p))), conn);
  const selfOut = playerToOutState(conn, roomId);

  ensureShaperAtelierLayout(roomId);
  const rb = getRoomBaseBounds(roomId);
  const doors = welcomeDoorsForRoom(roomId, address);

  const isCanvas = normalizeRoomId(roomId) === CANVAS_ROOM_ID;
  const allowPlaceBlocks =
    !streamObserver && canPlaceBlocksInRoom(roomId, address);
  const allowFloorRecolor =
    !streamObserver && canRecolorFloorInRoom(roomId, address);
  const nJoinRoom = normalizeRoomId(roomId);
  const joinWelcomeBgState = backgroundOf(nJoinRoom);
  const joinAllowRoomBackgroundHueEdit = allowWelcomeRoomBackgroundHueEdit(
    nJoinRoom,
    address
  );

  // Always send a canvas timer snapshot on join:
  // - active round: real remaining time
  // - pre-round countdown: full round duration (1:00)
  if (isCanvas) {
    const timeRemaining = canvasTimerActive
      ? Math.max(0, canvasTimerEndTime - Date.now())
      : CANVAS_TIMER_DURATION_MS;
    setTimeout(() => {
      wsSafeSend(ws, {
          type: "canvasTimer",
          timeRemaining,
        } satisfies OutMsg);
    }, 100);
  }
  if (isCanvas && canvasCountdownActive) {
    const msRemaining = Math.max(0, canvasCountdownEndTime - Date.now());
    const text =
      msRemaining <= 0 ? "GO!" : String(Math.max(1, Math.ceil(msRemaining / 1000)));
    setTimeout(() => {
      wsSafeSend(ws, {
          type: "canvasCountdown",
          text,
          msRemaining,
        } satisfies OutMsg);
    }, 100);
  }

  const signboards = getSignboardsForRoom(roomId).map((s) => ({
    id: s.id,
    x: s.x,
    z: s.z,
    message: s.message,
    createdBy: s.createdBy,
    createdAt: s.createdAt,
  }));
  const joinBillboardsWire = getBillboardsForRoom(roomId).map(billboardToWire);
  const spatialWelcome = roomUsesSpatialInterest(rb)
    ? welcomeSpatialLists(roomId, conn)
    : null;
  const chatBacklog = chatBacklogSnapshotForWelcome(roomId, conn, Date.now());
  const tutorialWelcome = tutorialWelcomeForAddress(
    address,
    roomId,
    sessionFlags?.nimiqPay === true,
    conn.tutorialViaTeleporter === true
  );
  conn.tutorialSuppressSocial = tutorialLessonSuppressesChat(roomId, tutorialWelcome);

  sendWelcome(ws, roomId, spatialWelcome, {
      type: "welcome",
      self: selfOut,
      others,
      moveAck: MOVE_ORDER_BROADCAST || undefined,
      moveOrders: collectInFlightMoveOrders(roomId, address),
      roomId,
      canReturnToLastRoom: canReturnToLastTeleporterRoom(conn, roomId),
      ...(isLandRoomId(roomId) ? { land: true as const } : {}),
      roomBounds: rb,
      doors,
      placeRadiusBlocks: PLACE_RADIUS_BLOCKS,
      canvasClaims: isCanvas ? getClaimsInBounds(rb.minX, rb.maxX, rb.minZ, rb.maxZ) : undefined,
      signboards,
      attentionMarkers: listRoomAttentionMarkers(roomId),
      billboards: joinBillboardsWire,
      voxelTexts: getVoxelTextsForRoom(roomId),
      managesVoxelText: managesVoxelTextInRoom(roomId, address),
      voxelTextOwnLimit: voxelTextOwnLimit(voxelTextActorFor(conn, roomId)),
      onlinePlayerCount: countOnlineRealPlayers(),
      ...(normalizeRoomId(roomId) === PUBLIC_DIRECTORY_ROOM_ID
        ? { directoryRanking: directoryRankingWire() }
        : {}),
      allowPlaceBlocks,
      allowPublishDesign: canPublishDesign(roomId, address),
      allowExtraFloor: allowFloorRecolor,
      allowRoomBackgroundHueEdit: joinAllowRoomBackgroundHueEdit,
      streamObserver: streamObserver || undefined,
      roomBackgroundHueDeg: joinWelcomeBgState.hueDeg,
      roomBackgroundNeutral: joinWelcomeBgState.neutral,
      holiday: holidayStateForRoom(roomId),
      dayNight: dayNightStateForRoom(roomId),
      ...joinSpawnWelcomeExtras(roomId, address),
      allowNoWalkFloorPaint: canPaintNoWalkFloorInRoom(roomId, address),
      saleDisplays: listSaleDisplaysWire(roomId, {
        isAdmin: isAdmin(address),
      }),
      ...miningClaimWelcomeExtras(address),
      answersEdits: true,
      ...(streamObserver ? {} : undoWelcomeExtras(address, roomId)),
      ...(isPlayTraceEnabled() ? { playTrace: true as const } : {}),
      chatBacklog,
      lastChatSeq: lastChatSeqByAddress.get(address) ?? 0,
      // worldcup: include any balls in this room
      balls:
        WORLDCUP_ENABLED && worldcupRoomHasBalls(roomId)
          ? worldcupBallsToWire(roomId)
          : undefined,
      ...worldcupWelcomeExtras(roomId, address),
      ...mosquitoTagWelcomeExtras(roomId, conn),
      addons: communityGames.arrive(address, roomId),
      worldcupPortals: WORLDCUP_ENABLED
        ? worldcupPortalsForRoom(roomId)
        : undefined,
      ...cosmeticGalleryWelcomeExtras(roomId, dailyShaperDealFeatured()),
      tutorialEnabled: isTutorialFeatureEnabled(),
      ...shopAccessWire(address),
      ...(tutorialWelcome ? { tutorial: tutorialWelcome } : {}),
      unlockedPadInstanceIds: listUnlockPadInstanceIdsForWallet(address, roomId),
    });
  observeWork("welcome", performance.now() - welcomeStarted);
  logChatBacklogDelivered(conn.sessionId, address, roomId, chatBacklog);
  if (conn.blocked) sendBlockedPeople(conn);
  communityGames.resume(address);
  if (!streamObserver) wsSafeSend(ws, featuresFor(address));
  courses.arrive(address, roomId);
  if (!streamObserver) hall.arrive(address, roomId);
  worldcupSendGoalieStateToConn(conn, roomId);
  wsSafeSend(ws, buildMovementWatchActive(roomHasMovementWatchSubscribers(roomId)));
  sendRoomCatalog(ws, address);
  onPlayerEnteredRoom(conn, roomId, {
    spawnHint: spawnHintForPlacement,
    doorSpawn: sessionFlags?.explorationDoorSpawn === true,
  });
  ensureOnboardingCompleteAchievements(
    address,
    achievementUnlockHandler(conn.ws)
  );

  if (!streamObserver) {
    broadcast(
      roomId,
      { type: "playerJoined", player: playerToOutState(conn, roomId) },
      address
    );
    broadcastOnlineCount();
    friends.connected(address);
  }

  if (
    roomId === CANVAS_ROOM_ID &&
    !canvasTimerActive &&
    !canvasCountdownActive &&
    !canvasCooldownActive &&
    !canvasRoundEnding
  ) {
    startCanvasCountdown();
  }
  if (canvasGateRedirect) {
    sendMazePortalBlockedBubble(conn);
  }

  // Says so when the Play Space they came for has closed.
  directInviteOnLobbyConnect(conn, roomRefused ? requestedRoomId : roomId, address);
  // They came by the link of a private home, or a server restart ended their visit: show the front door.
  if (homeRedirect && !streamObserver) homes.refused(requestedRoomId, address);

  /**
   * The last line may have gone out on a connection that was lost since. So the first one on this
   * connection is not dropped when it comes too soon: it waits for its turn.
   */
  let mayWait = true;
  const sayLater = (raw: RawData, waitMs: number, roomId: string): void => {
    if (!mayWait) return;
    mayWait = false;
    // A little more than the wait: a timer can be a millisecond early.
    setTimeout(() => {
      if (findPlayerRoom(address) === roomId) ws.emit("message", raw);
    }, waitMs + 10);
  };

  /** Names slow work by message type. Types come from the client, so only plain words are used. */
  let messageLabel = "WS message";
  let toldToSignInAt = 0;
  /** Set while an edit is handled that its editor already sees. */
  let editSeqToAnswer: number | null = null;
  /** Set while a line of chat is handled that its writer already sees. */
  let chatToAnswer: { seq: number; said: boolean; waitMs?: number } | null = null;
  const onMessage = async (raw: RawData): Promise<void> => {
    // Everything below finds the player by address: that is another window's by now.
    if (left) return;
    const rawInBytes = utf8ByteLengthOfWsData(raw);
    let data: unknown;
    try {
      data = JSON.parse(String(raw));
    } catch {
      recordGameWsInbound("json_parse_error", rawInBytes);
      return;
    }
    if (!data || typeof data !== "object") {
      recordGameWsInbound("invalid_shape", rawInBytes);
      return;
    }
    const msg = data as Record<string, unknown>;
    const inType = typeof msg.type === "string" ? msg.type : "unknown";
    recordGameWsInbound(inType, rawInBytes);
    if (/^[A-Za-z]{1,40}$/.test(inType)) messageLabel = "WS " + inType;
    if (typeof msg.chatSeq === "number") chatToAnswer = { seq: msg.chatSeq, said: false };

    if (msg.type === "clientPing") {
      const id = Number((msg as { id?: unknown }).id);
      if (Number.isFinite(id)) {
        wsSafeSend(ws, { type: "clientPong", id } satisfies OutMsg);
      }
      return;
    }

    if (msg.type === "playTrace") {
      const currentRoomIdEarly = findPlayerRoom(address);
      if (!currentRoomIdEarly || conn.streamObserver || !isPlayTraceEnabled()) return;
      traceWriter.add(conn.traceThrottle, conn.sessionId, currentRoomIdEarly, msg);
      return;
    }

    if (msg.type === "movementWatch") {
      const currentRoomIdEarly = findPlayerRoom(address);
      if (!currentRoomIdEarly) return;
      const watchConn = roomOf(currentRoomIdEarly).get(address);
      if (!watchConn) return;
      if (!canSubscribeMovementWatch(isAdmin(address))) {
        wsSafeSend(ws, {
          type: "error",
          code: "admin_required",
        } satisfies OutMsg);
        return;
      }
      const enabled = (msg as { enabled?: unknown }).enabled === true;
      setConnMovementWatch(currentRoomIdEarly, watchConn, enabled);
      return;
    }

    if (msg.type === "adminInvisible") {
      const currentRoomIdEarly = findPlayerRoom(address);
      if (!currentRoomIdEarly) return;
      const invConn = roomOf(currentRoomIdEarly).get(address);
      if (!invConn) return;
      if (!canToggleAdminInvisible(isAdmin(address))) {
        wsSafeSend(ws, {
          type: "error",
          code: "admin_required",
        } satisfies OutMsg);
        return;
      }
      const enabled = (msg as { enabled?: unknown }).enabled === true;
      setConnAdminInvisible(currentRoomIdEarly, invConn, enabled);
      return;
    }

    if (msg.type === "adminBots") {
      const roomId = findPlayerRoom(address);
      if (!roomId) return;
      if (!isAdmin(address)) {
        wsSafeSend(ws, { type: "error", code: "admin_required" } satisfies OutMsg);
        return;
      }
      const count = (msg as { count?: unknown }).count;
      if (typeof count === "number" && Number.isFinite(count)) {
        limitBots(roomId, count, roomBotTotal(roomId));
        console.log(`[rooms] bots limited to ${count} room=${roomId}`);
      }
      wsSafeSend(ws, roomBotsMsg(roomId));
      return;
    }

    if (msg.type === "adminFreeze") {
      const currentRoomIdEarly = findPlayerRoom(address);
      if (!currentRoomIdEarly) return;
      const actorConn = roomOf(currentRoomIdEarly).get(address);
      if (!actorConn || actorConn.streamObserver) return;
      if (!isAdmin(address)) {
        wsSafeSend(ws, {
          type: "error",
          code: "admin_required",
        } satisfies OutMsg);
        return;
      }
      const targetRaw = String(
        (msg as { address?: unknown }).address ?? ""
      ).trim();
      if (!targetRaw) return;
      const targetConn = findConnByWallet(targetRaw);
      if (!targetConn || targetConn.streamObserver) return;
      if (findPlayerRoom(targetConn.address) !== currentRoomIdEarly) return;
      const enabled = (msg as { enabled?: unknown }).enabled === true;
      setConnFrozen(currentRoomIdEarly, actorConn, targetConn, enabled);
      return;
    }

    if (msg.type === "movementWatchClickIntent") {
      const currentRoomIdEarly = findPlayerRoom(address);
      if (!currentRoomIdEarly) return;
      const intentConn = roomOf(currentRoomIdEarly).get(address);
      if (!intentConn) return;
      if (intentConn.streamObserver) return;
      const reason = parseMovementWatchClientIntentReason(
        (msg as { reason?: unknown }).reason
      );
      if (!reason) return;
      const tx = Number((msg as { x?: unknown }).x);
      const tz = Number((msg as { z?: unknown }).z);
      if (!Number.isFinite(tx) || !Number.isFinite(tz)) return;
      const gl = (msg as { layer?: unknown }).layer;
      const layer: 0 | 1 = gl === 1 || gl === "1" ? 1 : 0;
      const fieldFreeMove = worldcupIsFieldLikeRoom(currentRoomIdEarly);
      const destX = fieldFreeMove ? tx : snapToTile(tx, tz).x;
      const destZ = fieldFreeMove ? tz : snapToTile(tx, tz).z;
      // Session replay: these clicks end on the client, so this is the only sign of them.
      if (reason !== "mine" && isPlausibleClick(destX, destZ)) {
        logBlockedClick(
          currentRoomIdEarly,
          intentConn,
          { x: destX, z: destZ, layer },
          Date.now(),
          { why: reason === "mine_empty" ? "empty" : "blocked" }
        );
      }
      if (!roomHasMovementWatchSubscribers(currentRoomIdEarly)) return;
      emitMovementWatchRejected(currentRoomIdEarly, address, intentConn, {
        x: destX,
        z: destZ,
        layer,
        reason,
        nowMs: Date.now(),
      });
      return;
    }

    if (msg.type === "setViewInterest") {
      const centerX = Number((msg as { centerX?: unknown }).centerX);
      const centerZ = Number((msg as { centerZ?: unknown }).centerZ);
      const halfW = Number((msg as { halfW?: unknown }).halfW);
      const halfH = Number((msg as { halfH?: unknown }).halfH);
      if (
        !Number.isFinite(centerX) ||
        !Number.isFinite(centerZ) ||
        !Number.isFinite(halfW) ||
        !Number.isFinite(halfH)
      ) {
        return;
      }
      const currentRoomId = findPlayerRoom(address);
      if (!currentRoomId) return;
      const conn = roomOf(currentRoomId).get(address);
      if (!conn) return;
      if (!roomUsesSpatialInterest(getRoomBaseBounds(currentRoomId))) return;
      const retainLoaded =
        (msg as { retainLoaded?: unknown }).retainLoaded === true &&
        conn.streamObserver === true;
      const maxHalf = conn.streamObserver
        ? 400
        : isAdmin(address)
          ? 400
          : TELESCOPE_MAX_INTEREST_HALF_TILES;
      updateClientViewInterest(conn, currentRoomId, {
        centerX,
        centerZ,
        halfW: Math.max(8, Math.min(maxHalf, halfW)),
        halfH: Math.max(8, Math.min(maxHalf, halfH)),
      }, retainLoaded);
      return;
    }

    // guests: nothing else gets through, whatever is added below.
    if (isArcadeGuest(address)) {
      const may = guestMay(msg, communityGames.isPlaying(address));
      if (may === "signIn" && Date.now() - toldToSignInAt > 1_000) {
        toldToSignInAt = Date.now();
        wsSafeSend(ws, { type: "error", code: "guest_sign_in" } satisfies OutMsg);
      }
      if (may !== "yes") return;
    }

    // Dynamically look up which room the player is currently in
    const currentRoomId = findPlayerRoom(address);
    if (!currentRoomId) {
      console.log(`[rooms] Player ${address} not in any room, ignoring message`);
      return;
    }
    // Occupants of the room they are in *now*. The connect-time `room` map stays
    // Hub/Chamber after a later join, which made Pixel Collaborator (and tile
    // occupancy) miss everyone standing in Pixel.
    const room = roomOf(currentRoomId);
    if (typeof msg.editSeq === "number") {
      editSeqToAnswer = msg.editSeq;
      conn.editTooSoon = false;
      conn.undoStep = undefined;
      // On its way while the player changed rooms: it was meant for the room they saw.
      if (normalizeRoomId(String(msg.editRoom)) !== normalizeRoomId(currentRoomId)) return;
    }
    // Stream cinema is observation-only. Admin Invisibility does not block world-mutating intents.
    if (
      connBlocksWorldEdit(conn) &&
      WORLD_MUTATION_BLOCKED_MSG_TYPES.has(String(msg.type))
    ) {
      return;
    }
    if (String(msg.type).startsWith("gold")) {
      const goldNow = Date.now();
      if (conn.streamObserver || goldNow - (conn.lastGoldActionAt ?? 0) < RATE_GOLD_MS) return;
      conn.lastGoldActionAt = goldNow;
      goldRooms?.handleMessage(address, msg);
      return;
    }
    if (msg.type === "blockPlayer") return changeBlock(conn, msg);
    if (String(msg.type).startsWith("atlas")) {
      if (!conn.streamObserver) atlas().handle(address, msg);
      return;
    }
    if (isLandRoomId(currentRoomId)) {
      const problem = landEditProblem(normalizeRoomId(currentRoomId), address, msg);
      if (problem) {
        wsSafeSend(ws, { type: "landNotice", key: problem, tone: "warn" } satisfies OutMsg);
        return;
      }
      if (String(msg.type).startsWith("land")) {
        const landNow = Date.now();
        if (conn.streamObserver || landNow - (conn.lastLandActionAt ?? 0) < RATE_LAND_MS) return;
        conn.lastLandActionAt = landNow;
        landWorld(currentRoomId)?.handleMessage(address, msg);
        return;
      }
    }
    if (msg.type === "listOnlinePlayers") {
      if (conn.streamObserver) return;
      const left = visitsLeft(address);
      wsSafeSend(ws, {
        type: "onlinePlayers",
        players: friends.screenOnline(
          address,
          listOnlinePlayersFor(
            address,
            currentRoomId,
            listOnlineRealPlayers(),
            (roomId) => onlineRoomAccess(roomId, address),
            (other) => keptApart(address, other)
          )
        ),
        ...(left === null ? {} : { visitsLeft: left }),
      } satisfies OutMsg);
      return;
    }

    if (msg.type !== "friendsTravel" && String(msg.type).startsWith("friends")) {
      if (!conn.streamObserver) friends.handle(address, msg);
      return;
    }

    if (msg.type === "listRooms") {
      sendRoomCatalog(ws, address);
      return;
    }

    if (msg.type === "thumbRoom") {
      const roomId = normalizeJoinRoomId(String(msg.roomId ?? ""));
      const def = listRoomDefinitions().find((d) => d.id === roomId);
      if (!def) {
        wsSafeSend(ws, {
          type: "roomThumbsUpResult",
          roomId,
          ok: false,
          reason: "Room not found.",
        } satisfies OutMsg);
        return;
      }
      if (!def.isPublic) {
        wsSafeSend(ws, {
          type: "roomThumbsUpResult",
          roomId,
          ok: false,
          reason: "Only public rooms can be thumbs up'd.",
        } satisfies OutMsg);
        return;
      }
      const ownerC = def.ownerAddress
        ? compactAddress(def.ownerAddress)
        : null;
      const toggled = toggleRoomThumbsUp(roomId, address, ownerC);
      if (!toggled.ok) {
        wsSafeSend(ws, {
          type: "roomThumbsUpResult",
          roomId,
          ok: false,
          reason: toggled.reason,
        } satisfies OutMsg);
        return;
      }
      wsSafeSend(ws, {
        type: "roomThumbsUpResult",
        roomId,
        ok: true,
        thumbsUpCount: toggled.thumbsUpCount,
        viewerThumbedUp: toggled.viewerThumbedUp,
      } satisfies OutMsg);
      broadcastRoomCatalogSoon();
      if (toggled.viewerThumbedUp) showRoomLike(roomId, compactAddress(address));
      return;
    }

    if (msg.type === "roomLikesSeen") {
      const looks = (Array.isArray(msg.rooms) ? msg.rooms.slice(0, 256) : [])
        .map((r: { roomId?: unknown; count?: unknown } | null) => ({
          roomId: normalizeJoinRoomId(String(r?.roomId ?? "")),
          count: Number(r?.count),
        }))
        .filter((r) => isWalletOwnedRoomOwner(r.roomId, address));
      if (noteLikesSeen(looks)) sendRoomCatalog(ws, address);
      return;
    }

    if (msg.type === "nimSendIntent") {
      const next = Boolean(msg.active);
      if (conn.nimSendIntent === next) return;
      conn.nimSendIntent = next;
      broadcastPresenceStateDelta(currentRoomId, [conn]);
      return;
    }

    if (msg.type === "chatTyping") {
      const next = Boolean((msg as { active?: boolean }).active);
      if (conn.chatTyping === next) return;
      conn.chatTyping = next;
      broadcastPresenceStateDelta(currentRoomId, [conn]);
      return;
    }

    // worldcup: raise / cancel an open 1v1 Challenge (the donut "Open to 1v1" toggle).
    if (msg.type === "setChallenge") {
      if (!WORLDCUP_ENABLED) return;
      if (connBlocksWorldEdit(conn)) return;
      const active = Boolean((msg as { active?: unknown }).active);
      if (active) {
        // Not inside a live Match, a Match Pitch, or a pending match. Challenges ARE allowed
        // inside a Play Space (members start their own 1v1s there).
        if (worldcupIsMatchPitch(currentRoomId)) return;
        if (conn.matchId || conn.pendingMatchId) return;
        if (MOSQUITO_TAG_ENABLED && isPlayerInTag(getMosquitoTag(currentRoomId), address)) {
          return;
        }
        if (communityGames.isPlaying(address) || courses.isPlaying(address)) return;
        if (conn.challengeOpen) return;
        conn.challengeOpen = true;
        conn.challengeRaisedAtMs = Date.now();
        fireAchievementEvent(
          address,
          "challenge_raised",
          achievementUnlockHandler(ws)
        );
      } else {
        if (!conn.challengeOpen) return;
        conn.challengeOpen = false;
        conn.challengeRaisedAtMs = 0;
      }
      broadcastPresenceStateDelta(currentRoomId, [conn]);
      return;
    }

    // worldcup: accept another player's open Challenge (first-accept-wins -> start the Match).
    if (msg.type === "acceptChallenge") {
      if (!WORLDCUP_ENABLED) return;
      if (connBlocksWorldEdit(conn)) return;
      if (conn.matchId || conn.pendingMatchId) return;
      if (MOSQUITO_TAG_ENABLED && isPlayerInTag(getMosquitoTag(currentRoomId), address)) {
        return;
      }
      if (communityGames.isPlaying(address) || courses.isPlaying(address)) return;
      const targetAddress = String(
        (msg as { targetAddress?: unknown }).targetAddress ?? ""
      ).trim();
      if (!targetAddress) return;
      const targetCompact = compactAddress(targetAddress);
      if (targetCompact === compactAddress(address)) return;
      let challenger: ClientConn | null = null;
      for (const c of room.values()) {
        if (compactAddress(c.address) === targetCompact) {
          challenger = c;
          break;
        }
      }
      if (!challenger) return;
      if (!challenger.challengeOpen || challenger.matchId || challenger.pendingMatchId) {
        return;
      }
      if (keptApart(address, challenger.address)) return;
      worldcupBeginMatch(challenger, conn, currentRoomId);
      fireAchievementEvent(
        address,
        "challenge_accepted",
        achievementUnlockHandler(ws)
      );
      return;
    }

    if (WILDS_INBOUND_TYPES.has(String(msg.type))) {
      if (conn.streamObserver || conn.adminInvisible) return;
      wildsEngineFor(currentRoomId)?.handleMessage(address, msg);
      return;
    }
    if (msg.type === "homes") {
      if (!conn.streamObserver) homes.handle(address, msg);
      return;
    }
    if (msg.type === "addonCall") {
      if (rawInBytes <= ADDON_CALL_MAX_BYTES) communityGames.call(address, currentRoomId, msg);
      return;
    }
    if (msg.type === "courses") {
      // Delayed editor saves may arrive after travel. Never edit the next room with the previous draft.
      if (msg.roomId !== undefined && msg.roomId !== currentRoomId) return;
      if (rawInBytes <= COURSES_MESSAGE_MAX_BYTES && !conn.streamObserver && !conn.adminInvisible) {
        courses.message(address, currentRoomId, msg);
      }
      return;
    }
    if (msg.type === "hall") {
      if (rawInBytes <= HALL_MESSAGE_MAX_BYTES && !conn.streamObserver && !conn.adminInvisible) hall.message(address, msg);
      return;
    }
    if (msg.type === "mosquitoTag") {
      if (!MOSQUITO_TAG_ENABLED) return;
      if (connBlocksWorldEdit(conn)) return;
      if (conn.adminInvisible) return;
      if (conn.matchId || conn.pendingMatchId || conn.challengeOpen) return;
      if (communityGames.isPlaying(address) || courses.isPlaying(address)) return;
      if (!mosquitoTagAllowedInRoom(currentRoomId)) return;
      const action = String(
        (msg as { action?: unknown }).action ?? ""
      ).trim();
      if (!MOSQUITO_TAG_ACTIONS.has(action)) return;
      const nowMs = Date.now();
      let event: TagEvent | null = null;
      if (action === "raise") {
        const { phase, callerId } = getMosquitoTag(currentRoomId);
        if (phase === "calling" && callerId && hasBlocked(address, callerId)) {
          // They don't see the call that is in the way.
          wsSafeSend(ws, { type: "error", code: "tag_call_taken" } satisfies OutMsg);
          return;
        }
        event = { type: "raise", playerId: address };
      } else if (action === "cancel") {
        event = { type: "cancel", playerId: address };
      } else if (action === "join") {
        event = { type: "join", playerId: address };
      } else if (action === "leave") {
        if (participantRoomLocked(getMosquitoTag(currentRoomId), address)) {
          return;
        }
        event = { type: "leave", playerId: address, nowMs, rng: Math.random };
      } else if (action === "start") {
        event = { type: "start", playerId: address, nowMs };
      }
      if (!event) return;
      commitMosquitoTag(currentRoomId, event);
      return;
    }

    // A Play Space member explicitly leaving (host's Leave button). Guests are confined, so
    // this is the host path in practice; either way the sender departs their space.
    if (msg.type === "cancelDirectInvite") {
      if (!DIRECT_INVITE_ENABLED) return;
      if (connBlocksWorldEdit(conn)) return;
      directInviteHandleLeave(conn);
      return;
    }

    // worldcup: leave the current 1v1 (forfeits to the opponent, returns the leaver home).
    // For a Spectator this just stops watching and returns them home (no forfeit).
    if (msg.type === "leaveMatch") {
      if (!WORLDCUP_ENABLED) return;
      if (conn.spectatingMatchId) {
        const sm = worldcupMatches.get(conn.spectatingMatchId);
        if (sm) {
          worldcupReturnEntrant(sm, compactAddress(address));
          worldcupBroadcastPortal(sm);
        } else {
          conn.spectatingMatchId = null;
        }
        return;
      }
      const m = conn.matchId ? worldcupMatches.get(conn.matchId) : null;
      worldcupHandlePlayerDeparture(address);
      if (m) worldcupReturnEntrant(m, compactAddress(address));
      return;
    }

    // worldcup: drop into a live Match's stands to watch it (Spectator).
    if (msg.type === "requestSpectate") {
      if (!WORLDCUP_ENABLED) return;
      if (connBlocksWorldEdit(conn)) return;
      if (conn.matchId || conn.pendingMatchId || conn.spectatingMatchId) return;
      const matchId = normalizeRoomId(
        String((msg as { matchId?: unknown }).matchId ?? "").trim()
      );
      if (!matchId) return;
      const m = worldcupMatches.get(matchId);
      if (!m || m.state.phase === "ended") return;
      if (worldcupSpectatorCount(m) >= WORLDCUP_MATCH.spectatorCap) {
        // Portal is full - tell this onlooker (and refresh the portal's full state).
        wsSafeSend(ws, { type: "error", code: "spectate_full" } satisfies OutMsg);
        worldcupBroadcastPortal(m);
        return;
      }
      // Snapshot where they came from so they're returned when the Match ends.
      m.origins.set(compactAddress(address), {
        roomId: currentRoomId,
        x: conn.player.x,
        z: conn.player.z,
        y: conn.player.y,
      });
      conn.spectatingMatchId = matchId;
      const seat = worldcupSpectatorSeat(worldcupSpectatorCount(m));
      teleportPlayer(conn, matchId, seat.x, seat.z);
      worldcupBroadcastPortal(m);
      broadcastWorldcupMatchState(m, true, Date.now());
      return;
    }

    // Player picks/changes their country. This is the single per-player country: it both
    // credits World Cup goals (in-season) AND backs the profile flag + Flag Emote, so it is
    // accepted regardless of WORLDCUP_ENABLED. Only the seasonal leaderboard/crowd extras
    // are gated behind the season flag.
    if (msg.type === "setCountry") {
      const code = String((msg as { code?: unknown }).code ?? "")
        .trim()
        .toUpperCase();
      if (!worldcupIsValidCountryCode(code)) return;
      const hadCountry = worldcupGetPlayerCountry(address) != null;
      worldcupSetCountry(address, code, conn.player.displayName);
      if (!hadCountry) {
        fireAchievementEvent(
          address,
          "country_picked",
          achievementUnlockHandler(ws)
        );
      }
      wsSafeSend(ws, {
        type: "worldcupLeaderboard",
        roomId: currentRoomId,
        selfCountry: code,
        topCountries: WORLDCUP_ENABLED ? worldcupGetTopCountries(8) : [],
        prevWinnerCountry: WORLDCUP_ENABLED
          ? worldcupGetPreviousDayWinner()?.country ?? null
          : null,
      } satisfies OutMsg);
      // Re-broadcast so others (and the field crowd) pick up this player's new flag.
      if (WORLDCUP_ENABLED && worldcupIsFieldLikeRoom(currentRoomId))
        broadcastPresenceStateDelta(currentRoomId, [conn]);
      return;
    }

    // worldcup: place a kickable ball in the current room (builders only)
    if (msg.type === "placeBall") {
      if (!WORLDCUP_ENABLED) return;
      if (connBlocksWorldEdit(conn)) return;
      if (!canPlaceBallInRoom(currentRoomId, address)) {
        wsSafeSend(ws, { type: "error", code: "ball_place_forbidden" } satisfies OutMsg);
        return;
      }
      const tx = Number((msg as { x?: unknown }).x);
      const tz = Number((msg as { z?: unknown }).z);
      if (!Number.isFinite(tx) || !Number.isFinite(tz)) return;
      const t = snapToTile(tx, tz);
      if (!isWalkableForRoom(currentRoomId, t.x, t.z)) {
        refuseBuild(ws, conn, currentRoomId, "ball_place_blocked", t);
        return;
      }
      const ball = worldcupAddPlacedBall(currentRoomId, t.x, t.z, address);
      if (!ball) {
        refuseBuild(ws, conn, currentRoomId, "ball_limit_reached", t);
        return;
      }
      broadcast(currentRoomId, {
        type: "ballState",
        roomId: currentRoomId,
        balls: worldcupBallsToWire(currentRoomId),
      } satisfies OutMsg);
      return;
    }

    // worldcup: remove a player-placed ball (builders only)
    if (msg.type === "removeBall") {
      if (!WORLDCUP_ENABLED) return;
      if (connBlocksWorldEdit(conn)) return;
      if (!canPlaceBallInRoom(currentRoomId, address)) return;
      const ballId = String((msg as { ballId?: unknown }).ballId ?? "").trim();
      if (!ballId) return;
      if (worldcupRemoveBall(currentRoomId, ballId)) {
        broadcast(currentRoomId, {
          type: "ballState",
          roomId: currentRoomId,
          balls: worldcupBallsToWire(currentRoomId),
        } satisfies OutMsg);
      }
      return;
    }

    if (msg.type === "campaignImpression") {
      if (conn.streamObserver || conn.nimSendIntent) return;
      const rawItems = (msg as { items?: unknown }).items;
      if (!Array.isArray(rawItems)) return;
      const items: Array<{ campaignId: string; visibleMs: number }> = [];
      for (const raw of rawItems.slice(0, CAMPAIGN_IMPRESSION_BATCH_MAX)) {
        if (!raw || typeof raw !== "object") continue;
        const o = raw as Record<string, unknown>;
        const campaignId = String(o.campaignId ?? "").trim();
        const visibleMs = Number(o.visibleMs);
        if (!campaignId || !Number.isFinite(visibleMs) || visibleMs < 1) continue;
        items.push({ campaignId, visibleMs });
      }
      if (items.length === 0) return;
      recordCampaignImpressions({ wallet: address, items });
      return;
    }

    if (msg.type === "campaignLinkClick") {
      if (connBlocksWorldEdit(conn)) return;
      const campaignId = String(
        (msg as { campaignId?: unknown }).campaignId ?? ""
      ).trim();
      if (!campaignId) return;
      recordCampaignLinkClick({ wallet: address, campaignId });
      return;
    }

    if (msg.type === "achievementSignal") {
      if (connBlocksWorldEdit(conn)) return;
      const kind = String((msg as { kind?: unknown }).kind ?? "").trim();
      const onUnlock = achievementUnlockHandler(ws);
      if (kind === "open_profile") {
        fireAchievementEvent(address, "open_profile", onUnlock);
      } else if (kind === "view_other_profile") {
        const profileAddress = String(
          (msg as { profileAddress?: unknown }).profileAddress ?? ""
        ).trim();
        if (
          isTakeALookEligibleProfileView({
            viewerAddress: address,
            profileAddress,
          })
        ) {
          fireAchievementEvent(address, "take_a_look", onUnlock);
        }
      } else if (kind === "open_shop") {
        fireAchievementEvent(address, "window_shopper", onUnlock);
      } else if (kind === "try_sale_display") {
        fireAchievementEvent(address, "try_before_you_buy", onUnlock);
      } else if (kind === "open_wardrobe") {
        fireAchievementEvent(address, "open_wardrobe", onUnlock);
      } else if (kind === "send_emote") {
        fireAchievementEvent(address, "send_emote", onUnlock);
      } else if (kind === "flag_emote") {
        fireAchievementEvent(address, "flag_emote_sent", onUnlock);
      } else if (kind === "open_signboard") {
        const signboardId = String(
          (msg as { signboardId?: unknown }).signboardId ?? ""
        ).trim();
        const authorAddress = String(
          (msg as { authorAddress?: unknown }).authorAddress ?? ""
        ).trim();
        if (!signboardId || !authorAddress) return;
        const signboard = getSignboardById(signboardId);
        if (!signboard) return;
        if (compactAddress(signboard.createdBy) !== compactAddress(authorAddress)) {
          return;
        }
        recordSignboardOpened(
          address,
          signboard.id,
          signboard.createdBy,
          onUnlock
        );
      } else if (kind === "mine_cooldown_attempt") {
        recordMineCooldownAttempt(address, onUnlock);
      }
      return;
    }

    if (msg.type === "createRoom") {
      const widthTiles = Number(msg.widthTiles);
      const heightTiles = Number(msg.heightTiles);
      const displayName = String(msg.displayName ?? "").trim();
      if (!displayName) {
        wsSafeSend(ws, {
            type: "chat",
            from: "System",
            fromAddress: "SYSTEM",
            text: "Choose a room name before creating a room.",
            at: Date.now(),
          } satisfies OutMsg);
        return;
      }
      let isPublic = msg.isPublic === true;
      if (isPublic) {
        wsSafeSend(ws, {
          type: "chat",
          from: "System",
          fromAddress: "SYSTEM",
          text: publicBuildGateCreateMessage(),
          at: Date.now(),
        } satisfies OutMsg);
        isPublic = false;
      }
      const created = createRoomWithSize(
        widthTiles,
        heightTiles,
        address,
        ownedRoomLimit(address),
        displayName,
        isPublic
      );
      if (!created.ok) {
        wsSafeSend(ws, {
            type: "chat",
            from: "System",
            fromAddress: "SYSTEM",
            text:
              created.reason +
              (created.full && membershipOpenTo(address) && roomLimitFor(address, 0) < MEMBERSHIP_PERKS.patron.rooms
                ? " Members can have more: see Membership in the player menu."
                : ""),
            at: Date.now(),
          } satisfies OutMsg);
        return;
      }
      broadcastRoomCatalogToAll();
      const spawnX = Math.floor((created.bounds.minX + created.bounds.maxX) / 2);
      const spawnZ = Math.floor((created.bounds.minZ + created.bounds.maxZ) / 2);
      fireAchievementEvent(
        address,
        "create_room",
        achievementUnlockHandler(ws)
      );
      recordRoomCreatedForDeluxe(
        address,
        created.id,
        achievementUnlockHandler(ws)
      );
      evaluateOwnedRoomStateAchievements(
        address,
        achievementUnlockHandler(ws)
      );
      teleportPlayer(conn, created.id, spawnX, spawnZ);
      return;
    }

    if (msg.type === "createOfficialRoom") {
      if (!isAdmin(address)) {
        wsSafeSend(ws, {
            type: "chat",
            from: "System",
            fromAddress: "SYSTEM",
            text: "Only admins can create official rooms.",
            at: Date.now(),
          } satisfies OutMsg);
        return;
      }
      const widthTiles = Number(
        (msg as { widthTiles?: unknown }).widthTiles
      );
      const heightTiles = Number(
        (msg as { heightTiles?: unknown }).heightTiles
      );
      const rawName = String((msg as { displayName?: unknown }).displayName ?? "").trim();
      if (!rawName) {
        wsSafeSend(ws, {
            type: "chat",
            from: "System",
            fromAddress: "SYSTEM",
            text: "Official rooms require a display name.",
            at: Date.now(),
          } satisfies OutMsg);
        return;
      }
      const isPublic =
        (msg as { isPublic?: unknown }).isPublic === false ? false : true;
      const withLand = (msg as { land?: unknown }).land === true;
      if (withLand && landMode() === "off") {
        wsSafeSend(ws, {
          type: "chat",
          from: "System",
          fromAddress: "SYSTEM",
          text: LAND_IS_OFF,
          at: Date.now(),
        } satisfies OutMsg);
        return;
      }
      const created = createOfficialRoomWithSize(
        widthTiles,
        heightTiles,
        rawName,
        isPublic
      );
      if (!created.ok) {
        wsSafeSend(ws, {
            type: "chat",
            from: "System",
            fromAddress: "SYSTEM",
            text: created.reason,
            at: Date.now(),
          } satisfies OutMsg);
        return;
      }
      if (withLand) setRoomLand(created.id, true);
      broadcastRoomCatalogToAll();
      const spawnX = Math.floor((created.bounds.minX + created.bounds.maxX) / 2);
      const spawnZ = Math.floor((created.bounds.minZ + created.bounds.maxZ) / 2);
      teleportPlayer(conn, created.id, spawnX, spawnZ);
      return;
    }

    if (msg.type === "updateRoom") {
      const roomId = normalizeJoinRoomId(String(msg.roomId ?? ""));
      const rawJoinSpawnEarly = (msg as { joinSpawn?: unknown }).joinSpawn;
      const hasTutorialBgPatch =
        msg.backgroundHueDeg !== undefined ||
        msg.backgroundNeutral !== undefined;
      if (
        (isTutorialRuntimeRoomId(roomId) || isTutorialStagingRoomId(roomId)) &&
        (rawJoinSpawnEarly !== undefined || hasTutorialBgPatch)
      ) {
        if (!canEditTutorialRoomContent(address, roomId)) {
          wsSafeSend(ws, {
            type: "chat",
            from: "System",
            fromAddress: "SYSTEM",
            text: "You cannot edit Tutorial Room settings.",
            at: Date.now(),
          } satisfies OutMsg);
          return;
        }
        ensureTutorialRoomLayout(roomId);

        if (rawJoinSpawnEarly !== undefined) {
          let nextJoin: { x: number; z: number } | null;
          if (rawJoinSpawnEarly === null) {
            nextJoin = null;
          } else if (rawJoinSpawnEarly && typeof rawJoinSpawnEarly === "object") {
            const ox = Number((rawJoinSpawnEarly as { x?: unknown }).x);
            const oz = Number((rawJoinSpawnEarly as { z?: unknown }).z);
            if (!Number.isFinite(ox) || !Number.isFinite(oz)) {
              wsSafeSend(ws, {
                type: "chat",
                from: "System",
                fromAddress: "SYSTEM",
                text: "Entry spawn needs numeric x and z.",
                at: Date.now(),
              } satisfies OutMsg);
              return;
            }
            const st = snapToTile(ox, oz);
            if (!isWalkableForRoom(roomId, st.x, st.z)) {
              wsSafeSend(ws, {
                type: "chat",
                from: "System",
                fromAddress: "SYSTEM",
                text: "Entry spawn must be a walkable floor tile.",
                at: Date.now(),
              } satisfies OutMsg);
              return;
            }
            nextJoin = { x: st.x, z: st.z };
          } else {
            wsSafeSend(ws, {
              type: "chat",
              from: "System",
              fromAddress: "SYSTEM",
              text: "joinSpawn must be null or { x, z }.",
              at: Date.now(),
            } satisfies OutMsg);
            return;
          }
          if (!setPlaySpaceJoinSpawn(roomId, nextJoin)) {
            wsSafeSend(ws, {
              type: "chat",
              from: "System",
              fromAddress: "SYSTEM",
              text: "Tutorial Room Join Spawn is not ready yet.",
              at: Date.now(),
            } satisfies OutMsg);
            return;
          }
          if (isTutorialRuntimeRoomId(roomId)) {
            patchDefaultTutorialTemplateJoinSpawn(nextJoin);
          }
          const p = joinSpawnBroadcastPayload(roomId);
          broadcast(roomId, {
            type: "roomJoinSpawn",
            roomId,
            x: p.x,
            z: p.z,
            customized: p.customized,
          });
        }

        if (hasTutorialBgPatch) {
          const bgPatch: {
            hueDeg?: number | null;
            neutral?: RoomBackgroundNeutral | null;
          } = {};
          if (msg.backgroundHueDeg !== undefined) {
            const norm = normalizeBackgroundHuePatch(
              (msg as { backgroundHueDeg?: unknown }).backgroundHueDeg
            );
            if (!norm.ok) {
              wsSafeSend(ws, {
                type: "chat",
                from: "System",
                fromAddress: "SYSTEM",
                text: norm.reason,
                at: Date.now(),
              } satisfies OutMsg);
              return;
            }
            bgPatch.hueDeg = norm.hue;
          }
          if (msg.backgroundNeutral !== undefined) {
            const nn = normalizeBackgroundNeutralPatch(
              (msg as { backgroundNeutral?: unknown }).backgroundNeutral
            );
            if (!nn.ok) {
              wsSafeSend(ws, {
                type: "chat",
                from: "System",
                fromAddress: "SYSTEM",
                text: nn.reason,
                at: Date.now(),
              } satisfies OutMsg);
              return;
            }
            bgPatch.neutral = nn.neutral;
          }
          if (!setPlaySpaceBackground(roomId, bgPatch)) {
            wsSafeSend(ws, {
              type: "chat",
              from: "System",
              fromAddress: "SYSTEM",
              text: "Tutorial Room background is not ready yet.",
              at: Date.now(),
            } satisfies OutMsg);
            return;
          }
          if (isTutorialRuntimeRoomId(roomId)) {
            patchDefaultTutorialTemplateBackground(bgPatch);
          }
          const st = playSpaceBackgroundState(roomId);
          broadcast(roomId, {
            type: "roomBackgroundHue",
            roomId,
            hueDeg: st.hueDeg,
            neutral: st.neutral,
          });
        }
        return;
      }
      if (isBuiltinRoomId(roomId)) {
        if (!isAdmin(address)) {
          wsSafeSend(ws, {
              type: "chat",
              from: "System",
              fromAddress: "SYSTEM",
              text: "Only admins can edit official rooms.",
              at: Date.now(),
            } satisfies OutMsg);
          return;
        }
        const patch: {
          displayName?: string;
          isPublic?: boolean;
          backgroundHueDeg?: number | null;
          backgroundNeutral?: RoomBackgroundNeutral | null;
        } = {};
        if (msg.displayName !== undefined) {
          patch.displayName = String(msg.displayName);
        }
        if (msg.isPublic !== undefined) {
          patch.isPublic = Boolean(msg.isPublic);
        }
        if (msg.backgroundHueDeg !== undefined) {
          const norm = normalizeBackgroundHuePatch(
            (msg as { backgroundHueDeg?: unknown }).backgroundHueDeg
          );
          if (!norm.ok) {
            wsSafeSend(ws, {
                type: "chat",
                from: "System",
                fromAddress: "SYSTEM",
                text: norm.reason,
                at: Date.now(),
              } satisfies OutMsg);
            return;
          }
          patch.backgroundHueDeg = norm.hue;
        }
        if (msg.backgroundNeutral !== undefined) {
          const nn = normalizeBackgroundNeutralPatch(
            (msg as { backgroundNeutral?: unknown }).backgroundNeutral
          );
          if (!nn.ok) {
            wsSafeSend(ws, {
                type: "chat",
                from: "System",
                fromAddress: "SYSTEM",
                text: nn.reason,
                at: Date.now(),
              } satisfies OutMsg);
            return;
          }
          patch.backgroundNeutral = nn.neutral;
        }
        if (
          patch.displayName === undefined &&
          patch.isPublic === undefined &&
          patch.backgroundHueDeg === undefined &&
          patch.backgroundNeutral === undefined
        ) {
          wsSafeSend(ws, {
              type: "chat",
              from: "System",
              fromAddress: "SYSTEM",
              text: "Send a display name, public/private setting, and/or background options.",
              at: Date.now(),
            } satisfies OutMsg);
          return;
        }
        const updated = patchBuiltinRoomSettings(roomId, patch);
        if (!updated.ok) {
          wsSafeSend(ws, {
              type: "chat",
              from: "System",
              fromAddress: "SYSTEM",
              text: updated.reason,
              at: Date.now(),
            } satisfies OutMsg);
          return;
        }
        broadcastRoomCatalogToAll();
        if (
          patch.backgroundHueDeg !== undefined ||
          patch.backgroundNeutral !== undefined
        ) {
          const nR = normalizeRoomId(roomId);
          const st = getBuiltinRoomBackgroundState(nR);
          broadcast(nR, {
            type: "roomBackgroundHue",
            roomId: nR,
            hueDeg: st.hueDeg,
            neutral: st.neutral,
          });
        }
        return;
      }
      const patch: {
        displayName?: string;
        isPublic?: boolean;
        backgroundHueDeg?: number | null;
        backgroundNeutral?: RoomBackgroundNeutral | null;
        joinSpawn?: { x: number; z: number } | null;
        deployablesAllowed?: boolean;
      } = {};
      if (msg.displayName !== undefined) {
        patch.displayName = String(msg.displayName);
      }
      if (msg.isPublic !== undefined) {
        patch.isPublic = Boolean(msg.isPublic);
      }
      if (patch.isPublic === true) {
        const gate = rejectPublicVisibilityIfBelowGate(roomId, true);
        if (!gate.ok) {
          wsSafeSend(ws, {
            type: "chat",
            from: "System",
            fromAddress: "SYSTEM",
            text: gate.reason,
            at: Date.now(),
          } satisfies OutMsg);
          return;
        }
      }
      if (msg.backgroundHueDeg !== undefined) {
        const norm = normalizeBackgroundHuePatch(
          (msg as { backgroundHueDeg?: unknown }).backgroundHueDeg
        );
        if (!norm.ok) {
          wsSafeSend(ws, {
              type: "chat",
              from: "System",
              fromAddress: "SYSTEM",
              text: norm.reason,
              at: Date.now(),
            } satisfies OutMsg);
          return;
        }
        patch.backgroundHueDeg = norm.hue;
      }
      if (msg.backgroundNeutral !== undefined) {
        const nn = normalizeBackgroundNeutralPatch(
          (msg as { backgroundNeutral?: unknown }).backgroundNeutral
        );
        if (!nn.ok) {
          wsSafeSend(ws, {
              type: "chat",
              from: "System",
              fromAddress: "SYSTEM",
              text: nn.reason,
              at: Date.now(),
            } satisfies OutMsg);
          return;
        }
        patch.backgroundNeutral = nn.neutral;
      }
      const rawJoinSpawn = (msg as { joinSpawn?: unknown }).joinSpawn;
      if (rawJoinSpawn !== undefined) {
        if (rawJoinSpawn === null) {
          patch.joinSpawn = null;
        } else if (rawJoinSpawn && typeof rawJoinSpawn === "object") {
          const ox = Number((rawJoinSpawn as { x?: unknown }).x);
          const oz = Number((rawJoinSpawn as { z?: unknown }).z);
          if (!Number.isFinite(ox) || !Number.isFinite(oz)) {
            wsSafeSend(ws, {
                type: "chat",
                from: "System",
                fromAddress: "SYSTEM",
                text: "Entry spawn needs numeric x and z.",
                at: Date.now(),
              } satisfies OutMsg);
            return;
          }
          const st = snapToTile(ox, oz);
          if (!isWalkableForRoom(roomId, st.x, st.z)) {
            wsSafeSend(ws, {
                type: "chat",
                from: "System",
                fromAddress: "SYSTEM",
                text: "Entry spawn must be a walkable floor tile.",
                at: Date.now(),
              } satisfies OutMsg);
            return;
          }
          patch.joinSpawn = { x: st.x, z: st.z };
        } else {
          wsSafeSend(ws, {
              type: "chat",
              from: "System",
              fromAddress: "SYSTEM",
              text: "joinSpawn must be null or { x, z }.",
              at: Date.now(),
            } satisfies OutMsg);
          return;
        }
      }
      if ((msg as { deployablesAllowed?: unknown }).deployablesAllowed !== undefined) {
        patch.deployablesAllowed = Boolean(
          (msg as { deployablesAllowed?: unknown }).deployablesAllowed
        );
      }
      if (
        patch.displayName === undefined &&
        patch.isPublic === undefined &&
        patch.backgroundHueDeg === undefined &&
        patch.backgroundNeutral === undefined &&
        patch.joinSpawn === undefined &&
        patch.deployablesAllowed === undefined
      ) {
        wsSafeSend(ws, {
            type: "chat",
            from: "System",
            fromAddress: "SYSTEM",
            text: "Send a room field to update (name, visibility, background, entry spawn, or deployables).",
            at: Date.now(),
          } satisfies OutMsg);
        return;
      }
      const updated = updateDynamicRoomMetadata(
        roomId,
        patch,
        compactAddress(address),
        isAdmin(address)
      );
      if (!updated.ok) {
        wsSafeSend(ws, {
            type: "chat",
            from: "System",
            fromAddress: "SYSTEM",
            text: updated.reason,
            at: Date.now(),
          } satisfies OutMsg);
        return;
      }
      broadcastRoomCatalogToAll();
      const nR = normalizeRoomId(roomId);
      if (patch.isPublic !== undefined) {
        evaluateOwnedRoomStateAchievements(
          address,
          achievementUnlockHandler(ws)
        );
      }
      if (
        patch.backgroundHueDeg !== undefined ||
        patch.backgroundNeutral !== undefined
      ) {
        const st = getDynamicRoomBackgroundState(nR);
        broadcast(nR, {
          type: "roomBackgroundHue",
          roomId: nR,
          hueDeg: st.hueDeg,
          neutral: st.neutral,
        });
      }
      if (patch.joinSpawn !== undefined) {
        const p = joinSpawnBroadcastPayload(nR);
        broadcast(nR, {
          type: "roomJoinSpawn",
          roomId: nR,
          x: p.x,
          z: p.z,
          customized: p.customized,
        });
        if (patch.joinSpawn !== null && isWalletOwnedRoomOwner(nR, address)) {
          recordRoomJoinSpawnForDeluxe(
            address,
            nR,
            achievementUnlockHandler(ws)
          );
        }
      }
      if (patch.deployablesAllowed !== undefined) {
        broadcast(nR, {
          type: "roomDeployablesAllowed",
          roomId: nR,
          allowed: getDynamicRoomDeployablesAllowed(nR),
        });
      }
      return;
    }

    if (msg.type === "deployCosmetic") {
      const deployRoomId = normalizeRoomId(roomId);
      const cosmeticSku = String(
        (msg as { cosmeticSku?: string }).cosmeticSku ?? ""
      ).trim();
      if (!cosmeticSku) return;
      const deployNow = Date.now();
      const deployPose = playerPoseNow(
        conn,
        deployNow,
        deployRoomId,
        placedMap(deployRoomId)
      );
      const playerTile = snapToTile(deployPose.x, deployPose.z);
      // Usables play centred on the player (they stand inside the effect, like the Wilds
      // level-up), from the server's pose; the x / z the client sends are ignored.
      const tx = playerTile.x;
      const tz = playerTile.z;
      const validated = validateCosmeticDeploy({
        wallet: address,
        roomId: deployRoomId,
        cosmeticSku,
        playerX: playerTile.x,
        playerZ: playerTile.z,
        tileX: tx,
        tileZ: tz,
        deployablesAllowed: getDynamicRoomDeployablesAllowed(deployRoomId),
        // The player is standing on it.
        isWalkable: () => true,
      });
      if (!validated.ok) {
        wsSafeSend(ws, {
          type: "chat",
          from: "System",
          fromAddress: "SYSTEM",
          text: deployRejectMessage(validated.reason),
          at: Date.now(),
        } satisfies OutMsg);
        return;
      }
      recordCosmeticDeploy({
        roomId: deployRoomId,
        wallet: address,
        cosmeticSku,
        presetId: validated.presetId,
        x: tx,
        z: tz,
        expiresAtMs: validated.expiresAtMs,
        now: deployNow,
      });
      broadcast(deployRoomId, {
        type: "cosmeticDeployed",
        cosmeticSku,
        presetId: validated.presetId,
        x: tx,
        z: tz,
        by: address,
        expiresAt: validated.expiresAtMs,
        cooldownEndsAt:
          deployNow + getDeployCooldownRemainingMs(address, cosmeticSku, deployNow),
      } satisfies OutMsg);
      recordBagItemUsed(
        address,
        countRealPlayersInRoom(deployRoomId) - (conn.adminInvisible ? 0 : 1),
        achievementUnlockHandler(ws)
      );
      return;
    }

    if (msg.type === "deleteRoom") {
      const roomId = normalizeJoinRoomId(String(msg.roomId ?? ""));
      const land = landWorld(roomId);
      const result = land && !land.isEmpty()
        ? ({ ok: false, reason: "Players own land in this room, so it can't be deleted. Stop its sales in /admin/rooms instead." } as const)
        : softDeleteDynamicRoom(roomId, compactAddress(address), isAdmin(address));
      if (!result.ok) {
        wsSafeSend(ws, {
            type: "roomActionResult",
            action: "deleteRoom",
            ok: false,
            roomId,
            reason: result.reason,
          } satisfies OutMsg);
        return;
      }
      teleportAllInRoomToHub(roomId);
      if (landWorlds.delete(roomId)) land?.close();
      wsSafeSend(ws, {
          type: "roomActionResult",
          action: "deleteRoom",
          ok: true,
          roomId,
        } satisfies OutMsg);
      broadcastRoomCatalogToAll();
      return;
    }

    if (msg.type === "restoreRoom") {
      const roomId = normalizeJoinRoomId(String(msg.roomId ?? ""));
      const result = restoreDynamicRoom(roomId, isAdmin(address));
      if (!result.ok) {
        wsSafeSend(ws, {
            type: "roomActionResult",
            action: "restoreRoom",
            ok: false,
            roomId,
            reason: result.reason,
          } satisfies OutMsg);
        return;
      }
      wsSafeSend(ws, {
          type: "roomActionResult",
          action: "restoreRoom",
          ok: true,
          roomId,
        } satisfies OutMsg);
      broadcastRoomCatalogToAll();
      return;
    }

    if (msg.type === "joinRoom" || msg.type === "joinPlayer" || msg.type === "friendsTravel") {
      if (conn.streamObserver) return;
      // Online menu: go to where a player is now, under the menu's own rules.
      let followRoomId: string | null = null;
      let followAddress = "";
      if (msg.type === "joinPlayer") {
        const wanted = compactAddress(String(msg.address ?? ""));
        const target = wanted
          ? listOnlineRealPlayers().find((p) => compactAddress(p.address) === wanted)
          : undefined;
        // friends: they decide who may come to them.
        const closed = target ? friends.visitProblem(target.address, address) : null;
        const here = !!target && normalizeRoomId(target.roomId) === normalizeRoomId(currentRoomId);
        // Blocked: the answer for a private room. In one room they see each other, and Go moves nobody.
        if (
          !target ||
          closed ||
          !onlineRoomAccess(target.roomId, address).canJoin ||
          (!here && keptApart(address, target.address))
        ) {
          wsSafeSend(ws, {
            type: "joinRoomFailed",
            roomId: "",
            reason: target && closed !== "hidden" ? "forbidden" : "not_found",
          } satisfies OutMsg);
          return;
        }
        followRoomId = normalizeRoomId(target.roomId);
        followAddress = target.address;
        if (followRoomId !== normalizeRoomId(currentRoomId) && visitsLeft(address) === 0) {
          wsSafeSend(ws, { type: "joinRoomFailed", roomId: "", reason: "visit_limit" } satisfies OutMsg);
          return;
        }
      }
      // friends: a party member said yes to going to their leader. Free, all other rules below apply.
      if (msg.type === "friendsTravel") {
        const leader = friends.travel(address, msg.place, msg.destination);
        const leaderRoom = leader && findPlayerRoom(leader);
        if (!leader || !leaderRoom) {
          wsSafeSend(ws, { type: "joinRoomFailed", roomId: "", reason: "forbidden" } satisfies OutMsg);
          return;
        }
        followRoomId = normalizeRoomId(leaderRoom);
        followAddress = leader;
      }
      // Guests are confined to their Play Space; they cannot navigate to other rooms.
      if (address.startsWith("guest:")) {
        wsSafeSend(ws, {
          type: "joinRoomFailed",
          roomId: String(msg.roomId ?? ""),
          reason: "not_found",
        } satisfies OutMsg);
        return;
      }
      let targetRoomId =
        followRoomId ?? resolveJoinRoomTarget(String(msg.roomId ?? ""), address);
      if (!followRoomId && targetRoomId === ARCADE_ROOM_ID && !isArcadeRoomId(currentRoomId)) targetRoomId = arcadeWithRoom();
      // The Shaper: closed rooms look missing; admin-only mode (`SHAPER_ENABLED=admin`) lets admins in.
      if (
        (isCosmeticGalleryRoom(targetRoomId) && !canEnterShaper(address)) ||
        isClosedRoom(targetRoomId, address) ||
        isOverspaceRoomId(targetRoomId)
      ) {
        wsSafeSend(ws, {
          type: "joinRoomFailed",
          roomId: targetRoomId,
          reason: "not_found",
        } satisfies OutMsg);
        return;
      }
      // wilds: reached through an admin-placed teleporter (players) and later zones through
      // their waystone; admins may still join zone 1 directly for testing, and anyone may follow
      // a player into zone 1 (`onlineRoomAccess`).
      if (
        isWildsRoomId(targetRoomId) &&
        !followRoomId &&
        (!isAdmin(address) || !wildsWorld()?.canEnter(address, normalizeRoomId(targetRoomId)))
      ) {
        wsSafeSend(ws, {
          type: "joinRoomFailed",
          roomId: targetRoomId,
          reason: "forbidden",
        } satisfies OutMsg);
        return;
      }
      // wilds: no warping out of a fight (dying is the cost; walking out the door still works)
      if (
        isWildsRoomId(currentRoomId) &&
        normalizeRoomId(targetRoomId) !== normalizeRoomId(currentRoomId) &&
        wildsEngineFor(currentRoomId)?.inCombat(address)
      ) {
        wsSafeSend(ws, {
          type: "wildsNotice",
          text: "You can't leave in the middle of a fight.",
          tone: "warn",
        } satisfies OutMsg);
        wsSafeSend(ws, {
          type: "joinRoomFailed",
          roomId: targetRoomId,
          reason: "forbidden",
        } satisfies OutMsg);
        return;
      }
      if (
        currentRoomId &&
        mosquitoTagBlocksRoomChange(currentRoomId, address) &&
        normalizeRoomId(targetRoomId) !== normalizeRoomId(currentRoomId)
      ) {
        sendTagRoomLockedNotice(ws);
        wsSafeSend(ws, {
          type: "joinRoomFailed",
          roomId: targetRoomId,
          reason: "tag_round",
        } satisfies OutMsg);
        return;
      }
      ensureTutorialRoomLayout(targetRoomId);
      {
        const tutorialJoin = tutorialJoinRoomAllowed({
          targetRoomId,
          wallet: address,
          sessionNimiqPay: conn.sessionNimiqPay === true,
          isAdminOrBuilder:
            isAdmin(address) || isTutorialBuilderWallet(address),
          viaTeleporter: conn.tutorialViaTeleporter === true,
        });
        if (!tutorialJoin.ok) {
          wsSafeSend(ws, {
            type: "joinRoomFailed",
            roomId: targetRoomId,
            reason:
              tutorialJoin.reason === "tutorial_complete_use_teleporter"
                ? "forbidden"
                : "not_found",
          } satisfies OutMsg);
          return;
        }
      }
      // worldcup: Match Pitches are server-managed and never directly joinable.
      if (worldcupIsMatchPitch(normalizeRoomId(targetRoomId)) || isGameWorldRoomId(normalizeRoomId(targetRoomId))) return;
      const inviteLobby = isInviteLobbyRoomId(targetRoomId);
      if (inviteLobby) {
        const slug = targetRoomId.slice("invite-lobby-".length);
        let inv = getInviteBySlug(slug);
        if (!inv || inv.phase !== "open" || inv.lobbyRoomId !== targetRoomId) {
          wsSafeSend(ws, {
            type: "joinRoomFailed",
            roomId: targetRoomId,
            reason: "not_found",
          } satisfies OutMsg);
          return;
        }
        if (!playSpaceMayEnter(inv, targetRoomId, address)) {
          const joined = joinInviteAsWallet(
            slug,
            generateGuestId(),
            address,
            getEffectivePlayerDisplayName(compactAddress(address))
          );
          if (!joined.ok) {
            wsSafeSend(ws, {
              type: "joinRoomFailed",
              roomId: targetRoomId,
              reason: "not_found",
            } satisfies OutMsg);
            return;
          }
          inv = joined.invite;
          broadcastDirectInviteState(inv);
        }
      } else if (!hasRoom(targetRoomId)) {
        wsSafeSend(ws, {
            type: "joinRoomFailed",
            roomId: targetRoomId,
            reason: "not_found",
          } satisfies OutMsg);
        return;
      }
      // Already here: nobody is moved. This ends the room change of a client that follows a player
      // who came here meanwhile, and registers a Play Space member whose state went missing.
      if (normalizeRoomId(targetRoomId) === normalizeRoomId(currentRoomId)) {
        directInviteOnLobbyConnect(conn, targetRoomId, address);
        wsSafeSend(ws, {
          type: "joinRoomFailed",
          roomId: followRoomId ? "" : targetRoomId,
          reason: "same_room",
        } satisfies OutMsg);
        return;
      }
      if (!homes.mayEnter(targetRoomId, address)) {
        wsSafeSend(ws, {
          type: "joinRoomFailed",
          roomId: followRoomId ? "" : targetRoomId,
          reason: "forbidden",
        } satisfies OutMsg);
        homes.refused(targetRoomId, address);
        return;
      }
      // Seed Play Space geometry before Join Spawn resolution. teleportPlayer also
      // calls this; doing it first avoids landing at lounge center (0,0) while the
      // template teleporter / Join Spawn is still unregistered.
      if (inviteLobby) {
        ensurePlaySpaceLayout(targetRoomId);
      }
      const followed = followRoomId ? rooms.get(followRoomId)?.get(followAddress) : undefined;
      const spawn = followed
        ? followSpawn(
            targetRoomId,
            address,
            playerPoseNow(followed, Date.now(), targetRoomId, placedMap(targetRoomId))
          )
        : arrivalSpot(targetRoomId, address, resolveStandardJoinSpawn(targetRoomId));
      conn.lastTeleporterOrigin = undefined;
      if (msg.type === "joinPlayer") noteVisit(address);
      // worldcup: navigating to another room mid-Match forfeits to the opponent (same as
      // pressing Leave), then proceeds to the requested room - e.g. leaving a 1v1 to go
      // straight to the Free Play Field. A Spectator simply stops watching (`teleportPlayer`).
      if (conn.matchId) {
        worldcupHandlePlayerDeparture(address);
        conn.matchId = null;
      }
      teleportPlayer(conn, targetRoomId, spawn.x, spawn.z);
      return;
    }

    if (msg.type === "returnFromShaper") {
      if (conn.streamObserver) return;
      if (address.startsWith("guest:")) return;
      if (mosquitoTagBlocksRoomChange(currentRoomId, address)) {
        sendTagRoomLockedNotice(ws);
        return;
      }
      // Constrained leave path: only while inside The Shaper, and only to the room/tile the
      // server recorded when they entered (not client-supplied coordinates - those would be a
      // generic teleport API). Hub fallback when origin is missing, expired, or no longer valid.
      if (!isCosmeticGalleryRoom(currentRoomId)) {
        wsSafeSend(conn.ws, { type: "shaperReturnFailed", reason: "not_in_shaper" });
        return;
      }
      if (conn.matchId) {
        worldcupHandlePlayerDeparture(address);
        conn.matchId = null;
      }
      conn.spectatingMatchId = null;
      sendOutOfShaper(conn);
      return;
    }

    if (msg.type === "returnToLastRoom") {
      if (conn.streamObserver) return;
      if (address.startsWith("guest:")) return;
      if (mosquitoTagBlocksRoomChange(currentRoomId, address)) {
        sendTagRoomLockedNotice(ws);
        return;
      }
      const origin = conn.lastTeleporterOrigin;
      conn.lastTeleporterOrigin = undefined;
      if (
        !origin ||
        normalizeRoomId(origin.roomId) === normalizeRoomId(currentRoomId)
      ) {
        return;
      }
      if (!hasRoom(origin.roomId) || !homes.mayEnter(normalizeRoomId(origin.roomId), address)) {
        if (normalizeRoomId(currentRoomId) !== CHAMBER_ROOM_ID) {
          teleportPlayer(
            conn,
            CHAMBER_ROOM_ID,
            CHAMBER_DEFAULT_SPAWN.x,
            CHAMBER_DEFAULT_SPAWN.z
          );
        }
        return;
      }
      const originId = normalizeRoomId(origin.roomId);
      const tile = snapToTile(origin.x, origin.z);
      const backOnTeleporter =
        teleporterStillOnTile(originId, tile.x, tile.z) &&
        isWalkableForRoom(originId, tile.x, tile.z);
      const spawn = backOnTeleporter
        ? { x: tile.x, z: tile.z }
        : originId === CHAMBER_ROOM_ID
          ? { x: CHAMBER_DEFAULT_SPAWN.x, z: CHAMBER_DEFAULT_SPAWN.z }
          : resolveStandardJoinSpawn(originId);
      teleportPlayer(conn, originId, spawn.x, spawn.z);
      return;
    }

    if (msg.type === "moveTo") {
      const seq = msg.seq;
      if (typeof seq === "number") {
        // Sent when this message is dealt with, so after the `moveOrder` of the walk it started.
        const before = conn.walkId;
        queueMicrotask(() => {
          const walkId = conn.walkId === before ? undefined : conn.walkId;
          wsSafeSend(ws, { type: "moveAck", seq, walkId } satisfies OutMsg);
        });
      }
      if (conn.streamObserver) return;
      if (conn.spectatingMatchId) return; // worldcup: Spectators are fixed in the stands
      // Admin Freeze: silent locomotion reject (no error payload / toast).
      if (movementBlockedByFreeze(Boolean(conn.frozen))) return;
      // wilds: stuck in the portal on the way out of the Overspace.
      if (wildsOverspace?.isLaunching(address)) return;
      // courses: counting down, or being carried by a platform.
      if (courses.holds(address)) return;
      // hall: the floor falls, or not everybody is there yet.
      if (hall.holds(address)) return;
      // wilds: a manual walk cancels gathering / fighting / pending builds.
      wildsEngineFor(currentRoomId)?.onManualMove(address);
      // worldcup: during the post-goal kickoff freeze, both players are locked in place until
      // the countdown ends (the server already snapped them to their kickoff spots).
      if (conn.matchId) {
        const m = worldcupMatches.get(normalizeRoomId(conn.matchId));
        if (m && m.kickoffUntilMs > Date.now()) return;
      }
      // A "stop" intent (e.g. releasing the touch joystick) clears the path immediately and is
      // never rate-limited, so the player halts the instant the finger lifts instead of gliding
      // on toward the last (far) joystick target - which the 120ms move rate limit would drop.
      if (msg.stop === true) {
        if (conn.pathQueue.length > 0) {
          clearConnPathQueue(currentRoomId, address, conn);
          pendingTickStateBroadcast.add(currentRoomId);
        }
        return;
      }
      if (
        normalizeRoomId(currentRoomId) === CANVAS_ROOM_ID &&
        (!canvasTimerActive || canvasCountdownActive)
      ) {
        if (
          !canvasCountdownActive &&
          !canvasCooldownActive &&
          !canvasRoundEnding
        ) {
          startCanvasCountdown();
        }
        return;
      }
      const now = Date.now();
      const tx = Number(msg.x);
      const tz = Number(msg.z);
      if (!Number.isFinite(tx) || !Number.isFinite(tz)) return;
      const fieldFreeMove = worldcupIsFieldLikeRoom(currentRoomId);
      const glEarly = msg.layer;
      const goalLayerEarly: 0 | 1 =
        glEarly === 1 || glEarly === "1" ? 1 : 0;
      const tooSoon = fieldFreeMove
        ? now - conn.lastMoveToAt < RATE_MOVE_TO_FIELD_MS
        : !takeMoveToToken(conn, now);
      if (tooSoon) {
        emitMovementWatchRejected(currentRoomId, address, conn, {
          x: fieldFreeMove ? tx : snapToTile(tx, tz).x,
          z: fieldFreeMove ? tz : snapToTile(tx, tz).z,
          layer: goalLayerEarly,
          reason: "rate_limited",
          nowMs: now,
        });
        return;
      }
      conn.lastMoveToAt = now;
      copyAnalyticPoseOntoConn(
        conn,
        now,
        currentRoomId,
        placedMap(currentRoomId)
      );
      // worldcup: the soccer pitch uses free (any-direction) movement - go in a straight
      // line to the exact clicked float point (no tile snap, no grid pathfinding) so the
      // ball can be kicked at any angle. The pitch is an open rectangle with no obstacles,
      // so a clamped straight line is always safe; walls clamp in advanceAlongPathHuman.
      if (fieldFreeMove) {
        const wb = worldcupMoveClampBounds(currentRoomId);
        const fx = clamp(tx, wb.minX, wb.maxX);
        const fz = clamp(tz, wb.minZ, wb.maxZ);
        const from = { x: conn.player.x, z: conn.player.z };
        conn.player.y = 0;
        conn.pathQueue = [{ x: fx, z: fz, layer: 0 }];
        beginConnPathMove(conn, now, connPathSpeedForRoom(currentRoomId, address, now));
        logGameplayEvent(conn.sessionId, address, currentRoomId, "move_to", {
          fromX: from.x,
          fromZ: from.z,
          toX: fx,
          toZ: fz,
          goalLayer: 0,
          free: true,
          ...walkPayloadForLog(conn.pathMove),
        });
        maybeBroadcastMoveOrder(currentRoomId, address, conn);
        emitMovementWatchAccepted(currentRoomId, address, conn, {
          x: fx,
          z: fz,
          layer: 0,
          startAtMs: now,
        });
        return;
      }
      let dest = snapToTile(tx, tz);
      const p = conn.player;
      const placed = placedMap(currentRoomId);
      const extra = extraFloorMap(currentRoomId);
      const moverCtx: PathfindMoverContext = {
        address: compactAddress(address),
        nowMs: now,
      };
      const startNode = resolvePathfindStartNode(
        currentRoomId,
        p,
        placed,
        moverCtx
      );
        if (!startNode) {
        snapPlayerToTerrainGrid(p, placed, currentRoomId, moverCtx);
        const hadPathQueue = conn.pathQueue.length > 0;
        haltConnPath(conn);
        maybeBroadcastMoveAbort(currentRoomId, address, conn, {
          hadPathQueue,
          poseCorrection: true,
        });
        if (hadPathQueue) emitMovementWatchClear(currentRoomId, address);
        emitMovementWatchRejected(currentRoomId, address, conn, {
          x: dest.x,
          z: dest.z,
          layer: goalLayerEarly,
          reason: "no_path",
          nowMs: now,
        });
        logBlockedClick(currentRoomId, conn, { x: dest.x, z: dest.z, layer: goalLayerEarly }, now, { stopped: true });
        pendingTickStateBroadcast.add(currentRoomId);
        return;
      }
      // Minimap clicks point at a rough spot: walk as close to it as possible.
      const nearest = msg.nearest === true;
      const goalLayer = nearest ? 0 : goalLayerEarly;
      const removed = baseRemovedReadonly(currentRoomId);
      const inCourse = courses.blocked(address);
      const roomNoWalk = noWalkReadonly(currentRoomId);
      const noWalk = inCourse ? new Set([...(roomNoWalk ?? []), ...inCourse.walls]) : roomNoWalk;
      const routeTo = (x: number, z: number) => {
        const find = (closed: ReadonlySet<string> | null) => {
          const path = pathfindTerrain(
            startNode.x,
            startNode.z,
            startNode.layer,
            x,
            z,
            goalLayer,
            placed,
            extra,
            currentRoomId,
            removed,
            moverCtx,
            closed
          );
          return path && path.length > 0 ? path : null;
        };
        // Around the gates that are shut. With no way around, up to the gate, which then says that it is shut.
        const shut = inCourse?.gates.filter((k) => k !== `${x},${z}`) ?? [];
        return (shut.length ? find(new Set([...(noWalk ?? []), ...shut])) : null) ?? find(noWalk);
      };
      const hadPathQueue = conn.pathQueue.length > 0;
      let full: ReturnType<typeof routeTo>;
      if (nearest) {
        const found = findMapWalk(
          dest.x,
          dest.z,
          (x, z) =>
            inTileBounds(x, z) &&
            floorWalkableTerrainForMover(
              x,
              z,
              placed,
              extra,
              currentRoomId,
              removed,
              moverCtx.address,
              moverCtx.nowMs,
              noWalk
            ),
          routeTo
        );
        if (found) dest = { x: found.x, z: found.z };
        full = found?.route ?? null;
      } else {
        full = routeTo(dest.x, dest.z);
      }
      if (!full || full.length === 0) {
        const prevWorld = { x: p.x, y: p.y, z: p.z };
        const recovered = inCourse ? null : findRecoveryTerrainPath(
          currentRoomId,
          p,
          dest,
          goalLayer,
          placed,
          extra,
          startNode.layer,
          moverCtx
        );
        if (!recovered) {
          logMovementDebug("moveTo:noPath", {
            address: address.slice(0, 14),
            roomId: currentRoomId,
            world: prevWorld,
            snapStart: { x: startNode.x, z: startNode.z },
            startLayer: startNode.layer,
            dest,
            goalLayer,
          });
          snapPlayerToTerrainGrid(p, placed, currentRoomId, moverCtx);
          haltConnPath(conn);
          maybeBroadcastMoveAbort(currentRoomId, address, conn, {
            hadPathQueue,
            poseCorrection: true,
          });
          if (hadPathQueue) emitMovementWatchClear(currentRoomId, address);
          emitMovementWatchRejected(currentRoomId, address, conn, {
            x: dest.x,
            z: dest.z,
            layer: goalLayer,
            reason: "no_path",
            nowMs: now,
          });
          logBlockedClick(currentRoomId, conn, { x: dest.x, z: dest.z, layer: goalLayer }, now, { stopped: true });
          pendingTickStateBroadcast.add(currentRoomId);
          return;
        }
        logMovementDebug("moveTo:recoveryPath", {
          address: address.slice(0, 14),
          roomId: currentRoomId,
          worldBefore: prevWorld,
          snapStart: { x: startNode.x, z: startNode.z },
          startLayer: startNode.layer,
          recoveryStart: recovered.start,
          recoveryStartLayer: recovered.start.layer,
          dest,
          goalLayer,
          fullPath: recovered.full.map(formatTerrainPathWaypoint),
          queueRemaining: recovered.full.length - 1,
        });
        // Snap to a nearby valid terrain node when seam rounding picked a bad start.
        p.x = recovered.start.x;
        p.z = recovered.start.z;
        p.y = waypointY(recovered.start.layer, recovered.start.x, recovered.start.z, placed);
        conn.pathQueue = recovered.full.slice(1);
      } else {
        logMovementDebug("moveTo:path", {
          address: address.slice(0, 14),
          roomId: currentRoomId,
          world: { x: p.x, y: p.y, z: p.z },
          snapStart: { x: startNode.x, z: startNode.z },
          startLayer: startNode.layer,
          dest,
          goalLayer,
          fullPath: full.map(formatTerrainPathWaypoint),
          queueRemaining: full.length - 1,
        });
        conn.pathQueue = walkAlongRoute(p, full);
      }
      if (conn.pathQueue.length > 0) {
        beginConnPathMove(conn, now, connPathSpeedForRoom(currentRoomId, address, now));
      } else {
        // In the middle of that tile already: the walk ends here, and everybody hears it.
        haltConnPath(conn);
        maybeBroadcastMoveAbort(currentRoomId, address, conn, { hadPathQueue });
      }
      if (nearest) fireAchievementEvent(address, "minimap_walk", achievementUnlockHandler(ws));
      logGameplayEvent(conn.sessionId, address, currentRoomId, "move_to", {
        fromX: startNode.x,
        fromZ: startNode.z,
        toX: dest.x,
        toZ: dest.z,
        goalLayer,
        ...walkPayloadForLog(conn.pathMove),
      });
      maybeBroadcastMoveOrder(currentRoomId, address, conn);
      emitMovementWatchAccepted(currentRoomId, address, conn, {
        x: dest.x,
        z: dest.z,
        layer: goalLayer,
        startAtMs: now,
      });
      return;
    }

    if (msg.type === "enterPortal") {
      // Guests are confined to their Play Space; teleporters are off-limits to them.
      if (address.startsWith("guest:")) return;
      if (mosquitoTagBlocksRoomChange(currentRoomId, address)) {
        sendTagRoomLockedNotice(ws);
        return;
      }
      const portalNow = Date.now();
      const portalPlaced = placedMap(currentRoomId);
      const portalPose = playerPoseNow(conn, portalNow, currentRoomId, portalPlaced);
      const here = snapToTile(portalPose.x, portalPose.z);
      // wilds: the portal takes its time (`Overspace.tick` sends them on to zone 1).
      if (isOverspaceRoomId(currentRoomId)) {
        wildsOverspace?.launch(address, here);
        return;
      }
      const tileProps = getTopPlacedAtTile(portalPlaced, here.x, here.z)?.props;
      if (tileProps?.teleporter) {
        const t = tileProps.teleporter;
        if ("pending" in t && t.pending) {
          wsSafeSend(ws, {
              type: "chat",
              from: "System",
              fromAddress: "",
              text: "This teleporter has no destination yet. Select it in build mode to set where it goes.",
              at: Date.now(),
            } satisfies OutMsg);
          return;
        }
        if ("targetRoomId" in t) {
          const destinationRoomId = normalizeRoomId(t.targetRoomId);
          if (!isEnterableRoom(destinationRoomId)) {
            wsSafeSend(ws, {
              type: "joinRoomFailed",
              roomId: "",
              reason: "not_found",
            } satisfies OutMsg);
            wsSafeSend(ws, {
              type: "chat",
              from: "System",
              fromAddress: "",
              text: "The room this teleporter leads to is gone.",
              at: Date.now(),
            } satisfies OutMsg);
            return;
          }
          if (!homes.mayEnter(destinationRoomId, address)) {
            // The id of a private room is its join code, so it is not named here.
            wsSafeSend(ws, { type: "joinRoomFailed", roomId: "", reason: "forbidden" } satisfies OutMsg);
            homes.refused(destinationRoomId, address);
            return;
          }
          if (destinationRoomId !== normalizeRoomId(currentRoomId)) {
            conn.lastTeleporterOrigin = {
              roomId: normalizeRoomId(currentRoomId),
              x: here.x,
              z: here.z,
            };
          }
          recordTeleporterWarp(
            address,
            currentRoomId,
            here.x,
            here.z,
            destinationRoomId,
            achievementUnlockHandler(ws)
          );
          const landing = arrivalTile(
            currentRoomId,
            here,
            destinationRoomId,
            resolveTeleporterLandingInRoom(destinationRoomId, t.targetX, t.targetZ)
          );
          conn.tutorialViaTeleporter = isTutorialRuntimeRoomId(
            normalizeRoomId(t.targetRoomId)
          );
          // wilds: always arrive at the zone's start so a landing tile can't skip the barriers;
          // zone 1's west door is the way back here, so arrive on that
          const wildsLanding = !isWildsRoomId(destinationRoomId)
            ? null
            : destinationRoomId === WILDS_ROOM_ID
              ? { x: WILDS_HUB_DOOR.x, z: WILDS_HUB_DOOR.z }
              : wildsSpawnFor(destinationRoomId);
          // wilds: remember this teleporter so the zone 1 door brings you back onto it
          if (wildsLanding && !isWildsRoomId(currentRoomId)) {
            wildsEntryOrigin.set(address, { roomId: normalizeRoomId(currentRoomId), x: here.x, z: here.z });
          }
          teleportPlayer(
            conn,
            normalizeRoomId(t.targetRoomId),
            wildsLanding?.x ?? landing.x,
            wildsLanding?.z ?? landing.z
          );
        }
        return;
      }
      if (normalizeRoomId(currentRoomId) !== CANVAS_ROOM_ID) return;
      if (!isExitPortalTile(tileProps)) return;
      console.log(
        `[canvas] Player ${address.slice(0, 8)}... entered portal from (${here.x}, ${here.z})`
      );
      handleCanvasPortalEntry(conn, room);
      return;
    }

    if (msg.type === "placeBlock") {
      if (connBlocksWorldEdit(conn)) return;
      if (!canPlaceBlocksInRoom(currentRoomId, address)) {
        return;
      }
      
      const now = Date.now();
      const tx = Number(msg.x);
      const tz = Number(msg.z);
      if (!Number.isFinite(tx) || !Number.isFinite(tz)) return;
      const tile = snapToTile(tx, tz);
      const refuse = (code: string): void => refuseBuild(ws, conn, currentRoomId, code, tile);
      if (!takeEditTurn(conn, now)) {
        // A numbered edit gets `tooSoon` and comes again.
        if (editSeqToAnswer === null) refuse("place_too_fast");
        return;
      }
      if (!withinBlockActionRangeNow(conn, currentRoomId, tile.x, tile.z)) {
        return refuse("place_too_far");
      }
      if (!isWalkableForRoom(currentRoomId, tile.x, tile.z)) return refuse("place_blocked");
      const placed = placedMap(currentRoomId);
      const yLevel = nextOpenStackLevel(placed, tile.x, tile.z);
      if (yLevel === null) return refuse("place_blocked");
      const k = blockKey(tile.x, tile.z, yLevel);
      const taken = playerInTheWay(room, conn, tile);
      if (taken) return refuse(taken);
      const quarter = Boolean(msg.quarter);
      let half = Boolean(msg.half);
      if (quarter) half = false;
      const ramp = Boolean(msg.ramp);
      const rampDir = Math.max(0, Math.min(3, Math.floor(Number(msg.rampDir ?? 0))));
      const prism = normalizeBlockPrismParts({
        hex: Boolean(msg.hex),
        pyramid: Boolean(msg.pyramid),
        sphere: Boolean(msg.sphere),
        ramp,
      });
      const pyramidBaseScale = prism.pyramid
        ? clampPyramidBaseScale(Number(msg.pyramidBaseScale ?? 1))
        : 1;
      const hexRadiusScale = prism.hex
        ? clampHexRadiusScale(
            Number(
              msg.hexRadiusScale ??
                (msg as { hexHeightScale?: number }).hexHeightScale ??
                1
            )
          )
        : 1;
      const sphereRadiusScale = prism.sphere
        ? clampSphereRadiusScale(Number(msg.sphereRadiusScale ?? 1))
        : 1;
      const cubeRot = cubeRotationForPlainCube(prism, msg as TerrainProps);
      const colorRgb = colorRgbFromWire(msg);
      const requestedClaimable = Boolean(msg.claimable);
      const claimable =
        requestedClaimable && canPlaceMineableBlocks(address);
      if (requestedClaimable && !claimable) {
        wsSafeSend(ws, {
            type: "chat",
            from: "System",
            fromAddress: "SYSTEM",
            text: "Only admins or the authorized reward wallet can place mineable blocks.",
            at: now,
          } satisfies OutMsg);
      }
      const undo = watchForUndo(conn, currentRoomId, [tile]);
      placed.set(k, {
        passable: false,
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
        locked: false,
        // Experimental: claimable blocks
        claimable: claimable || undefined,
        active: claimable ? true : undefined, // Start active
        cooldownMs: claimable ? 60000 : undefined, // 60 second cooldown
        lastClaimedAt: undefined,
        claimedBy: undefined,
      });
      const deltaTile = obstacleTileFromPlaced(currentRoomId, k);
      if (deltaTile) {
        broadcast(currentRoomId, {
          type: "obstaclesDelta",
          roomId: currentRoomId,
          add: [deltaTile],
          remove: [],
        });
      }
      scheduleRoomSave(currentRoomId, "placeBlock");
      logGameplayEvent(conn.sessionId, address, currentRoomId, "place_block", {
        x: tile.x,
        z: tile.z,
        y: yLevel,
        half,
        quarter,
        hex: prism.hex,
        pyramid: prism.pyramid,
        sphere: prism.sphere,
        ramp: prism.ramp,
        rampDir: prism.ramp ? rampDir : 0,
        colorRgb,
      });
      const firstOfShape = recordTerrainShapePlaced(
        address,
        prism,
        achievementUnlockHandler(ws)
      );
      recordBlockPlaced(
        address,
        currentRoomId,
        achievementUnlockHandler(ws)
      );
      const inOwnRoom = isWalletOwnedRoomOwner(currentRoomId, address);
      const firstOfHue =
        inOwnRoom &&
        recordOwnedRoomBlockPlaced(
          address,
          currentRoomId,
          colorRgb,
          achievementUnlockHandler(ws)
        );
      undo?.("place", {
        credit: {
          inOwnRoom,
          shape: { key: terrainShapeKindFromPrism(prism), first: firstOfShape },
          hue: { key: hueBucketFromColorRgb(colorRgb), first: firstOfHue },
        },
      });
      return;
    }


    if (msg.type === "publishDesign") {
      if (!canPlaceBlocksInRoom(currentRoomId, address)) return;
      if (!canPublishDesign(currentRoomId, address)) {
        wsSafeSend(ws, { type: "error", code: "publish_design_forbidden" } satisfies OutMsg);
        return;
      }
      const now = Date.now();
      if (now - (conn.lastPublishDesignAt ?? 0) < RATE_PUBLISH_DESIGN_MS) return;
      conn.lastPublishDesignAt = now;
      const kindRaw = String(msg.kind ?? "object");
      const kind: DesignKind = kindRaw === "room" ? "room" : "object";
      const minX = Number(msg.minX);
      const maxX = Number(msg.maxX);
      const minZ = Number(msg.minZ);
      const maxZ = Number(msg.maxZ);
      if (![minX, maxX, minZ, maxZ].every(Number.isFinite)) return;
      let priceLuna = 0n;
      if (msg.priceLuna !== undefined && msg.priceLuna !== null) {
        try {
          priceLuna = BigInt(String(msg.priceLuna));
          if (priceLuna < 0n) priceLuna = 0n;
        } catch {
          wsSafeSend(ws, { type: "error", code: "invalid_price" } satisfies OutMsg);
          return;
        }
      }
      const visibilityRaw = String(msg.visibility ?? "private");
      const visibility = visibilityRaw === "public" ? "public" : "private";
      const placed = placedMap(currentRoomId);
      const result = publishDesign({
        kind,
        creatorWallet: address,
        sourceRoomId: currentRoomId,
        minX,
        maxX,
        minZ,
        maxZ,
        name: String(msg.name ?? ""),
        description: String(msg.description ?? ""),
        tags: Array.isArray(msg.tags) ? (msg.tags as unknown[]).map((x) => String(x)) : [],
        visibility,
        priceLuna,
        hubStampAllowed: Boolean(msg.hubStampAllowed),
        placed,
        extraFloor: extraFloorMap(currentRoomId),
        baseFloorColors: baseFloorColorMap(currentRoomId),
      });
      if (!result.ok) {
        wsSafeSend(ws, { type: "error", code: result.code } satisfies OutMsg);
        return;
      }
      logGameplayEvent(conn.sessionId, address, currentRoomId, "design_published", {
        designId: result.design.id,
        kind: result.design.kind,
        footprintW: result.design.footprintW,
        footprintD: result.design.footprintD,
      });
      recordPrefabPublished(
        address,
        result.design.visibility,
        result.design.kind,
        achievementUnlockHandler(ws)
      );
      wsSafeSend(ws, {
        type: "designPublished",
        design: designToWire(result.design),
      } satisfies OutMsg);
      return;
    }

    if (msg.type === "deleteDesign") {
      const now = Date.now();
      if (now - (conn.lastPublishDesignAt ?? 0) < RATE_PUBLISH_DESIGN_MS) return;
      conn.lastPublishDesignAt = now;
      const designId = String(msg.designId ?? "").trim();
      if (!designId) return;
      const result = deleteDesign(address, designId);
      if (!result.ok) {
        wsSafeSend(ws, {
          type: "error",
          code:
            result.code === "forbidden"
              ? "design_delete_forbidden"
              : result.code === "not_found"
                ? "design_not_found"
                : result.code,
        } satisfies OutMsg);
        return;
      }
      logGameplayEvent(conn.sessionId, address, currentRoomId, "design_deleted", {
        designId,
      });
      wsSafeSend(ws, { type: "designDeleted", designId } satisfies OutMsg);
      return;
    }

    if (msg.type === "updateDesignVisibility") {
      const now = Date.now();
      if (now - (conn.lastPublishDesignAt ?? 0) < RATE_PUBLISH_DESIGN_MS) return;
      conn.lastPublishDesignAt = now;
      const designId = String(msg.designId ?? "").trim();
      const visibilityRaw = String(msg.visibility ?? "private");
      const visibility = visibilityRaw === "public" ? "public" : "private";
      if (!designId) return;
      const result = updateDesignVisibility(address, designId, visibility);
      if (!result.ok) {
        wsSafeSend(ws, {
          type: "error",
          code:
            result.code === "forbidden"
              ? "design_visibility_forbidden"
              : result.code === "not_found"
                ? "design_not_found"
                : result.code,
        } satisfies OutMsg);
        return;
      }
      logGameplayEvent(
        conn.sessionId,
        address,
        currentRoomId,
        "design_visibility_updated",
        { designId, visibility: result.design.visibility }
      );
      wsSafeSend(ws, {
        type: "designUpdated",
        design: designToWire(result.design),
      } satisfies OutMsg);
      return;
    }

    if (msg.type === "placeDesignInRoom") {
      if (!canPlaceBlocksInRoom(currentRoomId, address)) return;
      const now = Date.now();
      if (now - (conn.lastDesignStampAt ?? 0) < RATE_DESIGN_STAMP_MS) return;
      conn.lastDesignStampAt = now;
      const designId = String(msg.designId ?? "");
      const anchorX = Number(msg.anchorX);
      const anchorZ = Number(msg.anchorZ);
      const yawSteps = Math.floor(Number(msg.yawSteps ?? 0));
      if (!designId || !Number.isFinite(anchorX) || !Number.isFinite(anchorZ)) return;
      if (!withinBlockActionRangeNow(conn, currentRoomId, anchorX, anchorZ)) {
        wsSafeSend(ws, {
          type: "designStampResult",
          ok: false,
          code: "out_of_range",
        } satisfies OutMsg);
        return;
      }
      const placed = placedMap(currentRoomId);
      const plan = planDesignStampInRoom({
        designId,
        wallet: address,
        roomId: currentRoomId,
        bounds: walkBounds(currentRoomId),
        anchorX,
        anchorZ,
        yawSteps,
        placed,
        isWalkable: (x, z) =>
          isWalkableForRoom(currentRoomId, x, z) &&
          !(isLandRoomId(currentRoomId) && landWorld(currentRoomId)?.editProblem(address, x, z)),
        playerOnTile: (x, z) => {
          for (const c of room.values()) {
            if (standsOrWalksTo(c, { x, z })) return true;
          }
          return false;
        },
        mayRemove: (key) => {
          const block = storedBlock(currentRoomId, key);
          return !block || blockRemovalProblem(currentRoomId, address, block) === null;
        },
        mayLock: isAdmin(address),
      });
      if (!plan.ok) {
        wsSafeSend(ws, {
          type: "designStampResult",
          ok: false,
          code: plan.code,
        } satisfies OutMsg);
        return;
      }
      const undo = watchForUndo(conn, currentRoomId, [
        ...plan.placements,
        ...plan.removals.flatMap((key) => storedBlock(currentRoomId, key) ?? []),
      ]);
      const taken: TakenOut[] = [];
      for (const key of plan.removals) {
        const block = storedBlock(currentRoomId, key);
        // Already gone with another block, such as the rest of a billboard.
        if (block) taken.push(takeOutBlock(currentRoomId, block));
      }
      const remove = [...new Set(taken.flatMap((t) => t.keys))];
      const add: ObstacleTile[] = [];
      for (const p of plan.placements) {
        placed.set(p.key, p.props);
        const deltaTile = obstacleTileFromPlaced(currentRoomId, p.key);
        if (deltaTile) add.push(deltaTile);
      }
      if (remove.length > 0 || add.length > 0) {
        broadcast(currentRoomId, {
          type: "obstaclesDelta",
          roomId: currentRoomId,
          add,
          remove,
        });
      }
      broadcastAfterTakeOut(currentRoomId, taken);
      undo?.("prefab");
      scheduleRoomSave(currentRoomId, "design");
      logGameplayEvent(conn.sessionId, address, currentRoomId, "design_stamped", {
        designId: plan.design.id,
        kind: plan.design.kind,
        anchorX,
        anchorZ,
        obstacleCount: add.length,
      });
      recordPrefabStampedByOther(
        plan.design.creatorWallet,
        address,
        plan.design.id,
        plan.design.visibility,
        (wallet, unlocks) => {
          achievementUnlockHandlerForAddress(wallet)(unlocks);
        }
      );
      wsSafeSend(ws, {
        type: "designStampResult",
        ok: true,
        obstacleCount: add.length,
      } satisfies OutMsg);
      return;
    }


    if (msg.type === "placePendingTeleporter") {
      if (!canPlaceBlocksInRoom(currentRoomId, address)) {
        return;
      }
      const now = Date.now();
      if (!takeEditTurn(conn, now)) return;
      const tx = Number(msg.x);
      const tz = Number(msg.z);
      if (!Number.isFinite(tx) || !Number.isFinite(tz)) return;
      const tile = snapToTile(tx, tz);
      if (!withinBlockActionRangeNow(conn, currentRoomId, tile.x, tile.z)) return;
      const ok = placePendingTeleporterAt(
        conn,
        currentRoomId,
        tile.x,
        tile.z,
        colorRgbFromWire(msg)
      );
      if (!ok) {
        wsSafeSend(ws, {
            type: "chat",
            from: "System",
            fromAddress: "",
            text: "Could not place teleporter. Use an empty walkable floor tile or one block up (not two), within build range, and not on another teleporter.",
            at: now,
          } satisfies OutMsg);
      }
      return;
    }

    if (msg.type === "placePendingGate") {
      if (!canPlaceBlocksInRoom(currentRoomId, address)) {
        return;
      }
      const now = Date.now();
      if (!takeEditTurn(conn, now)) return;
      const tx = Number(msg.x);
      const tz = Number(msg.z);
      const exitDir = Number(msg.exitDir ?? 0);
      const gateColorRgb = colorRgbFromWire({
        colorRgb: msg.colorRgb,
        colorId: msg.colorId ?? 7,
      });
      if (!Number.isFinite(tx) || !Number.isFinite(tz)) return;
      const tile = snapToTile(tx, tz);
      if (!withinBlockActionRangeNow(conn, currentRoomId, tile.x, tile.z)) return;
      const ok = placePendingGateAt(
        conn,
        currentRoomId,
        tile.x,
        tile.z,
        exitDir,
        gateColorRgb === DEFAULT_BLOCK_COLOR_RGB
          ? DEFAULT_GATE_BLOCK_COLOR_RGB
          : gateColorRgb
      );
      if (!ok) {
        wsSafeSend(ws, {
          type: "chat",
          from: "System",
          fromAddress: "",
          text: "Could not place gate. Use an empty floor tile on layer 0 within build rules (not canvas); avoid hub spawn tiles, signposts on the gate tile, or other players on the gate or its two neighbor tiles.",
          at: now,
        } satisfies OutMsg);
      }
      return;
    }

    if (msg.type === "placeUnlockPad") {
      if (!isAdmin(address) || !canPlaceBlocksInRoom(currentRoomId, address)) {
        return;
      }
      const now = Date.now();
      if (!takeEditTurn(conn, now)) return;
      const tx = Number(msg.x);
      const tz = Number(msg.z);
      if (!Number.isFinite(tx) || !Number.isFinite(tz)) return;
      const tile = snapToTile(tx, tz);
      if (!withinBlockActionRangeNow(conn, currentRoomId, tile.x, tile.z)) return;
      const padColor = colorRgbFromWire({
        colorRgb: msg.colorRgb,
        colorId: msg.colorId ?? 7,
      });
      const overrides: Partial<UnlockPadConfig> = {};
      if (msg.amountLuna !== undefined) {
        overrides.amountLuna = String(msg.amountLuna);
      }
      if (msg.recipient !== undefined) {
        overrides.recipient = String(msg.recipient);
      }
      if (msg.buttonLabel !== undefined) {
        overrides.buttonLabel = String(msg.buttonLabel);
      }
      if (
        msg.proofMode === "optimistic" ||
        msg.proofMode === "payment_intent"
      ) {
        overrides.proofMode = msg.proofMode;
      }
      const ok = placeUnlockPadAt(
        conn,
        currentRoomId,
        tile.x,
        tile.z,
        padColor,
        overrides
      );
      if (!ok) {
        wsSafeSend(ws, {
          type: "chat",
          from: "System",
          fromAddress: "",
          text: "Could not place Unlock Pad. Admins only; use an empty floor tile on layer 0 within build range.",
          at: now,
        } satisfies OutMsg);
      } else if (isTutorialStagingRoomId(currentRoomId)) {
        wsSafeSend(ws, {
          type: "chat",
          from: "System",
          fromAddress: "",
          text: "Placed in Tutorial Staging. Learners in the Tutorial Room will not see this until you sync the Tutorial Template and reload runtime (/api/admin/tutorial/reload-runtime).",
          at: now,
        } satisfies OutMsg);
      }
      return;
    }

    if (msg.type === "placeAttentionMarker") {
      if (!isAdmin(address) || !canPlaceBlocksInRoom(currentRoomId, address)) {
        return;
      }
      const now = Date.now();
      if (!takeEditTurn(conn, now)) return;
      const tx = Number(msg.x);
      const tz = Number(msg.z);
      if (!Number.isFinite(tx) || !Number.isFinite(tz)) return;
      const tile = snapToTile(tx, tz);
      if (!withinBlockActionRangeNow(conn, currentRoomId, tile.x, tile.z)) return;
      if (isInviteLobbyRoomId(normalizeRoomId(currentRoomId))) return;
      if (normalizeRoomId(currentRoomId) === CANVAS_ROOM_ID) return;
      const colorRgb =
        msg.colorRgb !== undefined || msg.colorId !== undefined
          ? colorRgbFromWire({
              colorRgb: msg.colorRgb,
              colorId: msg.colorId ?? 7,
            })
          : 0xffffff;
      const marker = upsertRoomAttentionMarker(currentRoomId, {
        x: tile.x,
        z: tile.z,
        hoverHeight: msg.hoverHeight,
        sizePercent: msg.sizePercent,
        colorRgb,
      });
      if (!marker) return;
      scheduleRoomSave(currentRoomId, "marker");
      broadcastAttentionMarkers(currentRoomId);
      return;
    }

    if (msg.type === "placeSaleDisplay") {
      const allowed = canPlaceSaleDisplay({
        isAdmin: isAdmin(address),
        isCosmeticGallery: isCosmeticGalleryRoom(currentRoomId),
        canPlaceBlocks: canPlaceBlocksInRoom(currentRoomId, address),
      });
      if (!allowed) {
        wsSafeSend(ws, { type: "error", code: "sale_display_forbidden" });
        return;
      }
      const now = Date.now();
      if (!takeEditTurn(conn, now)) return;
      const tx = Number(msg.x);
      const tz = Number(msg.z);
      if (!Number.isFinite(tx) || !Number.isFinite(tz)) return;
      const tile = snapToTile(tx, tz);
      const placed = placedMap(currentRoomId);
      if (!canClaimSaleDisplayFoot(currentRoomId, tile.x, tile.z, placed)) {
        wsSafeSend(ws, { type: "error", code: "sale_display_tile_occupied" });
        return;
      }
      const created = createSaleDisplay({
        roomId: currentRoomId,
        x: tile.x,
        z: tile.z,
        createdBy: address,
      });
      const foot = writeSaleDisplayFoot(
        currentRoomId,
        tile.x,
        tile.z,
        created.id
      );
      flushSaleDisplaysSync();
      broadcastSaleDisplays(currentRoomId);
      if (foot) {
        broadcast(currentRoomId, {
          type: "obstaclesDelta",
          roomId: currentRoomId,
          add: [foot],
          remove: [],
        });
      }
      logGameplayEvent(conn.sessionId, address, currentRoomId, "place_sale_display", {
        id: created.id,
        x: tile.x,
        z: tile.z,
      });
      return;
    }

    if (
      msg.type === "bindSaleDisplay" ||
      msg.type === "clearSaleDisplayBind" ||
      msg.type === "moveSaleDisplay" ||
      msg.type === "deleteSaleDisplay" ||
      msg.type === "setSaleDisplayWalk"
    ) {
      const allowed = canPlaceSaleDisplay({
        isAdmin: isAdmin(address),
        isCosmeticGallery: isCosmeticGalleryRoom(currentRoomId),
        canPlaceBlocks: canPlaceBlocksInRoom(currentRoomId, address),
      });
      if (!allowed) {
        wsSafeSend(ws, { type: "error", code: "sale_display_forbidden" });
        return;
      }
      const now = Date.now();
      if (!takeEditTurn(conn, now)) return;
      const id = String(msg.id ?? "").trim();
      if (!id) return;
      const existing = getSaleDisplayById(id);
      if (!existing || existing.roomId !== currentRoomId) {
        wsSafeSend(ws, { type: "error", code: "sale_display_not_found" });
        return;
      }

      if (msg.type === "bindSaleDisplay") {
        const sku = String(msg.cosmeticSku ?? "").trim();
        const result = bindSaleDisplay(id, sku);
        if (!result.ok) {
          wsSafeSend(ws, { type: "error", code: `sale_display_${result.error}` });
          return;
        }
        flushSaleDisplaysSync();
        broadcastSaleDisplays(currentRoomId);
        logGameplayEvent(conn.sessionId, address, currentRoomId, "bind_sale_display", {
          id,
          cosmeticSku: result.display.cosmeticSku,
        });
        return;
      }

      if (msg.type === "clearSaleDisplayBind") {
        clearSaleDisplayBind(id);
        flushSaleDisplaysSync();
        broadcastSaleDisplays(currentRoomId);
        logGameplayEvent(conn.sessionId, address, currentRoomId, "clear_sale_display_bind", {
          id,
        });
        return;
      }

      if (msg.type === "moveSaleDisplay") {
        const tx = Number(msg.x);
        const tz = Number(msg.z);
        if (!Number.isFinite(tx) || !Number.isFinite(tz)) return;
        const tile = snapToTile(tx, tz);
        if (tile.x === existing.x && tile.z === existing.z) return;
        const placed = placedMap(currentRoomId);
        const removedKeys = removeSaleDisplayFootById(currentRoomId, id);
        if (!canClaimSaleDisplayFoot(currentRoomId, tile.x, tile.z, placed)) {
          // Restore old foot on failure.
          const restored = writeSaleDisplayFoot(
            currentRoomId,
            existing.x,
            existing.z,
            id
          );
          if (restored) {
            broadcast(currentRoomId, {
              type: "obstaclesDelta",
              roomId: currentRoomId,
              add: [restored],
              remove: [],
            });
          }
          wsSafeSend(ws, { type: "error", code: "sale_display_tile_occupied" });
          return;
        }
        moveSaleDisplay(id, tile.x, tile.z);
        const foot = writeSaleDisplayFoot(currentRoomId, tile.x, tile.z, id);
        flushSaleDisplaysSync();
        broadcastSaleDisplays(currentRoomId);
        broadcast(currentRoomId, {
          type: "obstaclesDelta",
          roomId: currentRoomId,
          add: foot ? [foot] : [],
          remove: removedKeys,
        });
        logGameplayEvent(conn.sessionId, address, currentRoomId, "move_sale_display", {
          id,
          x: tile.x,
          z: tile.z,
        });
        return;
      }

      if (msg.type === "setSaleDisplayWalk") {
        const updated = setSaleDisplayWalk(id, {
          enabled: msg.enabled === true,
          tiles: msg.tiles,
        });
        if (!updated) {
          wsSafeSend(ws, { type: "error", code: "sale_display_not_found" });
          return;
        }
        flushSaleDisplaysSync();
        broadcastSaleDisplays(currentRoomId);
        logGameplayEvent(conn.sessionId, address, currentRoomId, "set_sale_display_walk", {
          id,
          enabled: updated.walkEnabled,
          tileCount: updated.walkTiles.length,
        });
        return;
      }

      const removedKeys = removeSaleDisplayFootById(currentRoomId, id);
      deleteSaleDisplay(id);
      flushSaleDisplaysSync();
      broadcastSaleDisplays(currentRoomId);
      if (removedKeys.length) {
        broadcast(currentRoomId, {
          type: "obstaclesDelta",
          roomId: currentRoomId,
          add: [],
          remove: removedKeys,
        });
      }
      logGameplayEvent(conn.sessionId, address, currentRoomId, "delete_sale_display", {
        id,
      });
      return;
    }

    if (msg.type === "setAttentionMarkerProps") {
      if (!isAdmin(address) || !canPlaceBlocksInRoom(currentRoomId, address)) {
        return;
      }
      const now = Date.now();
      if (!takeEditTurn(conn, now)) return;
      const tx = Number(msg.x);
      const tz = Number(msg.z);
      if (!Number.isFinite(tx) || !Number.isFinite(tz)) return;
      const tile = snapToTile(tx, tz);
      const existing = listRoomAttentionMarkers(currentRoomId).find(
        (m) => m.x === tile.x && m.z === tile.z
      );
      if (!existing) return;
      const colorRgb =
        msg.colorRgb !== undefined || msg.colorId !== undefined
          ? colorRgbFromWire({
              colorRgb: msg.colorRgb,
              colorId: msg.colorId ?? 7,
            })
          : existing.colorRgb;
      const hoverHeight =
        msg.hoverHeight !== undefined ? msg.hoverHeight : existing.hoverHeight;
      const sizePercent =
        msg.sizePercent !== undefined ? msg.sizePercent : existing.sizePercent;
      const marker = upsertRoomAttentionMarker(currentRoomId, {
        x: tile.x,
        z: tile.z,
        hoverHeight,
        sizePercent,
        colorRgb,
      });
      if (!marker) return;
      scheduleRoomSave(currentRoomId, "marker");
      broadcastAttentionMarkers(currentRoomId);
      return;
    }

    if (msg.type === "moveAttentionMarker") {
      if (!isAdmin(address) || !canPlaceBlocksInRoom(currentRoomId, address)) {
        return;
      }
      const now = Date.now();
      if (!takeEditTurn(conn, now)) return;
      const fx = Number(msg.fromX);
      const fz = Number(msg.fromZ);
      const tx = Number(msg.toX);
      const tz = Number(msg.toZ);
      if (
        !Number.isFinite(fx) ||
        !Number.isFinite(fz) ||
        !Number.isFinite(tx) ||
        !Number.isFinite(tz)
      ) {
        return;
      }
      const from = snapToTile(fx, fz);
      const to = snapToTile(tx, tz);
      if (!withinBlockActionRangeNow(conn, currentRoomId, to.x, to.z)) return;
      const moved = moveRoomAttentionMarker(
        currentRoomId,
        from.x,
        from.z,
        to.x,
        to.z
      );
      if (!moved) return;
      scheduleRoomSave(currentRoomId, "marker");
      broadcastAttentionMarkers(currentRoomId);
      return;
    }

    if (msg.type === "removeAttentionMarker") {
      if (!isAdmin(address) || !canPlaceBlocksInRoom(currentRoomId, address)) {
        return;
      }
      const now = Date.now();
      if (!takeEditTurn(conn, now)) return;
      const tx = Number(msg.x);
      const tz = Number(msg.z);
      if (!Number.isFinite(tx) || !Number.isFinite(tz)) return;
      const tile = snapToTile(tx, tz);
      if (!removeRoomAttentionMarker(currentRoomId, tile.x, tile.z)) return;
      scheduleRoomSave(currentRoomId, "marker");
      broadcastAttentionMarkers(currentRoomId);
      return;
    }

    if (msg.type === "setUnlockPadConfig") {
      if (!isAdmin(address) || !canPlaceBlocksInRoom(currentRoomId, address)) {
        return;
      }
      const now = Date.now();
      if (!takeEditTurn(conn, now)) return;
      const tx = Number(msg.x);
      const tz = Number(msg.z);
      const ty = Math.max(0, Math.min(2, Math.floor(Number(msg.y ?? 0))));
      if (!Number.isFinite(tx) || !Number.isFinite(tz)) return;
      const tile = snapToTile(tx, tz);
      if (!withinBlockActionRangeNow(conn, currentRoomId, tile.x, tile.z)) return;
      const placed = placedMap(currentRoomId);
      const entry = getPlacedAtLevel(placed, tile.x, tile.z, ty);
      if (!entry?.props.unlockPad) return;
      const prev = normalizeUnlockPadConfig(entry.props.unlockPad);
      if (!prev) return;
      const nextRaw = {
        amountLuna:
          msg.amountLuna !== undefined ? String(msg.amountLuna) : prev.amountLuna,
        recipient:
          msg.recipient !== undefined ? String(msg.recipient) : prev.recipient,
        buttonLabel:
          msg.buttonLabel !== undefined
            ? String(msg.buttonLabel)
            : prev.buttonLabel,
        proofMode:
          msg.proofMode === "optimistic" || msg.proofMode === "payment_intent"
            ? msg.proofMode
            : prev.proofMode,
        instanceId: prev.instanceId,
      };
      if (isTutorialRuntimeRoomId(currentRoomId)) {
        nextRaw.proofMode = "optimistic";
      } else {
        nextRaw.proofMode = "payment_intent";
      }
      const next = normalizeUnlockPadConfig(nextRaw);
      if (!next) {
        wsSafeSend(ws, {
          type: "chat",
          from: "System",
          fromAddress: "",
          text: "Invalid Unlock Pad settings (amount, recipient, label, or proof mode).",
          at: now,
        } satisfies OutMsg);
        return;
      }
      placed.set(entry.key, { ...entry.props, unlockPad: next });
      const deltaTile = obstacleTileFromPlaced(currentRoomId, entry.key);
      if (deltaTile) {
        broadcast(currentRoomId, {
          type: "obstaclesDelta",
          roomId: currentRoomId,
          add: [deltaTile],
          remove: [],
        });
      }
      scheduleRoomSave(currentRoomId, "unlockPad");
      logGameplayEvent(conn.sessionId, address, currentRoomId, "set_unlock_pad", {
        x: tile.x,
        z: tile.z,
        y: ty,
        instanceId: next.instanceId,
        proofMode: next.proofMode,
        amountLuna: next.amountLuna,
      });
      return;
    }

    if (msg.type === "openGate") {
      const now = Date.now();
      const gx = Math.round(Number(msg.x));
      const gz = Math.round(Number(msg.z));
      const gy = Math.max(0, Math.min(2, Math.floor(Number(msg.y ?? 0))));
      if (!Number.isFinite(gx) || !Number.isFinite(gz)) return;
      if (!withinBlockActionRangeNow(conn, currentRoomId, gx, gz, now)) return;
      if (!isOrthogonallyAdjacentToTileNow(conn, currentRoomId, gx, gz, now)) {
        wsSafeSend(ws, {
          type: "chat",
          from: "System",
          fromAddress: "",
          text: "Stand next to the gate to open it.",
          at: now,
        } satisfies OutMsg);
        return;
      }
      const placed = placedMap(currentRoomId);
      const k = blockKey(gx, gz, gy);
      const v = placed.get(k);
      if (!v?.gate) return;
      const gNorm = normalizeGateConfig(v.gate);
      if (!gNorm) return;
      const whoC = compactAddress(address);
      const inHub = normalizeRoomId(currentRoomId) === HUB_ROOM_ID;
      const inTutorial = isTutorialRuntimeRoomId(currentRoomId);
      const authOk =
        (inTutorial && tutorialGateMayOpen(address)) ||
        inHub ||
        isAdmin(address) ||
        gNorm.authorizedAddresses.some((a) => compactAddress(a) === whoC);
      if (!authOk) {
        wsSafeSend(ws, {
          type: "chat",
          from: "System",
          fromAddress: "",
          text: "You are not allowed to open this gate.",
          at: now,
        } satisfies OutMsg);
        return;
      }
      if (v.gateOpen && now < v.gateOpen.untilMs) return;

      const ex = v.gate.exitX;
      const ez = v.gate.exitZ;
      if (Math.abs(ex - gx) + Math.abs(ez - gz) !== 1) return;
      const frontX = gx * 2 - ex;
      const frontZ = gz * 2 - ez;
      if (Math.abs(frontX - gx) + Math.abs(frontZ - gz) !== 1) return;
      const extra = extraFloorMap(currentRoomId);
      const br = baseRemovedReadonly(currentRoomId);
      const nw = noWalkReadonly(currentRoomId);
      const exitWalkable = floorWalkableTerrain(ex, ez, placed, extra, currentRoomId, br, nw);
      const frontWalkable = floorWalkableTerrain(frontX, frontZ, placed, extra, currentRoomId, br, nw);
      const who = compactAddress(address);

      if (!exitWalkable || !frontWalkable) {
        applyGateOpenForTile(currentRoomId, k, v, who, now);
        recordGatekeeperOpen(
          address,
          gNorm.adminAddress,
          inHub,
          achievementUnlockHandler(ws)
        );
        clearConnPathQueue(currentRoomId, address, conn);
        wsSafeSend(ws, {
          type: "gateWalkBlocked",
          x: gx,
          z: gz,
          y: gy,
        } satisfies OutMsg);
        pendingTickStateBroadcast.add(currentRoomId);
        return;
      }

      applyGateOpenForTile(currentRoomId, k, v, who, now);

      recordGatekeeperOpen(
        address,
        gNorm.adminAddress,
        inHub,
        achievementUnlockHandler(ws)
      );

      const p = conn.player;
      const gatePose = playerPoseNow(conn, now, currentRoomId, placed);
      applyPoseToPlayer(p, gatePose);
      const moverCtx: PathfindMoverContext = { address: who, nowMs: now };
      const startNode = resolvePathfindStartNode(
        currentRoomId,
        { ...p, x: gatePose.x, y: gatePose.y, z: gatePose.z },
        placed,
        moverCtx
      );
      if (!startNode) {
        const cur = placed.get(k);
        if (cur) {
          const { gateOpen: _go, ...rest } = cur;
          placed.set(k, rest as PlacedProps);
          const rb = obstacleTileFromPlaced(currentRoomId, k);
          if (rb) {
            broadcast(currentRoomId, {
              type: "obstaclesDelta",
              roomId: currentRoomId,
              add: [rb],
              remove: [],
            });
          }
          scheduleRoomSave(currentRoomId, "gate");
        }
        return;
      }
      const ps = snapToTile(gatePose.x, gatePose.z);
      const onBack = ps.x === ex && ps.z === ez;
      const onFront = ps.x === frontX && ps.z === frontZ;
      const goalX = onBack && !onFront ? frontX : ex;
      const goalZ = onBack && !onFront ? frontZ : ez;

      const full = pathfindTerrain(
        startNode.x,
        startNode.z,
        startNode.layer,
        goalX,
        goalZ,
        0,
        placed,
        extra,
        currentRoomId,
        br,
        moverCtx,
        nw
      );
      if (!full || full.length < 1) {
        clearConnPathQueue(currentRoomId, address, conn);
        wsSafeSend(ws, {
          type: "gateWalkBlocked",
          x: gx,
          z: gz,
          y: gy,
        } satisfies OutMsg);
        pendingTickStateBroadcast.add(currentRoomId);
        return;
      }
      if (full.length < 2) {
        clearConnPathQueue(currentRoomId, address, conn);
      } else {
        conn.pathQueue = full.slice(1);
        beginConnPathMove(conn, now, connPathSpeedForRoom(currentRoomId, address, now));
        logAutoWalk(currentRoomId, conn);
        const onAcl = gNorm.authorizedAddresses.some(
          (a) => compactAddress(a) === whoC
        );
        recordTrustCircleWalk(
          address,
          gNorm.adminAddress,
          onAcl,
          inHub,
          achievementUnlockHandler(ws)
        );
        maybeBroadcastMoveOrder(currentRoomId, address, conn);
      }
      pendingTickStateBroadcast.add(currentRoomId);
      logGameplayEvent(conn.sessionId, address, currentRoomId, "open_gate", {
        gx,
        gz,
        gy,
        exitX: ex,
        exitZ: ez,
        goalX,
        goalZ,
      });
      return;
    }

    if (msg.type === "setGateAuthorizedAddresses") {
      if (!canPlaceBlocksInRoom(currentRoomId, address)) return;
      const now = Date.now();
      if (!takeEditTurn(conn, now)) return;
      const tx = Number(msg.x);
      const tz = Number(msg.z);
      const ty = Math.max(0, Math.min(2, Math.floor(Number(msg.y ?? 0))));
      if (!Number.isFinite(tx) || !Number.isFinite(tz)) return;
      const tile = snapToTile(tx, tz);
      if (!withinBlockActionRangeNow(conn, currentRoomId, tile.x, tile.z)) return;
      const placed = placedMap(currentRoomId);
      const entry = getPlacedAtLevel(placed, tile.x, tile.z, ty);
      if (!entry?.props.gate) return;
      const existing = entry.props;
      if (existing.locked && !isAdmin(address)) {
        refuseBuild(ws, conn, currentRoomId, "object_locked", tile);
        return;
      }
      const gateRaw = existing.gate;
      if (!gateRaw) return;
      const gPrev = normalizeGateConfig(gateRaw);
      if (!gPrev) return;
      const requesterC = compactAddress(address);
      const canEditAcl =
        isAdmin(address) || requesterC === gPrev.adminAddress;
      if (!canEditAcl) {
        wsSafeSend(ws, {
          type: "chat",
          from: "System",
          fromAddress: "",
          text: "Only the gate owner or a server admin can change who may open this gate.",
          at: now,
        } satisfies OutMsg);
        return;
      }
      const raw = msg.addresses;
      if (!Array.isArray(raw) || raw.length === 0) {
        wsSafeSend(ws, {
          type: "chat",
          from: "System",
          fromAddress: "",
          text: "Provide at least one wallet allowed to open the gate.",
          at: now,
        } satisfies OutMsg);
        return;
      }
      let next: string[] = [];
      for (const a of raw) {
        const c = compactAddress(String(a));
        if (c) next.push(c);
      }
      next = [...new Set(next)].slice(0, GATE_AUTH_MAX);
      if (next.length === 0) return;
      if (!next.includes(gPrev.adminAddress)) {
        wsSafeSend(ws, {
          type: "chat",
          from: "System",
          fromAddress: "",
          text: "The gate owner must stay on the access list.",
          at: now,
        } satisfies OutMsg);
        return;
      }
      const inRoom = humanCompactAddressesInRoom(currentRoomId);
      const prevSet = new Set(gPrev.authorizedAddresses);
      const strictRoom = !isAdmin(address);
      for (const a of next) {
        if (prevSet.has(a)) continue;
        if (strictRoom && !inRoom.has(a)) {
          wsSafeSend(ws, {
            type: "chat",
            from: "System",
            fromAddress: "",
            text: "You can only add players who are currently in this room.",
            at: now,
          } satisfies OutMsg);
          return;
        }
      }
      const { key: storageKey } = entry;
      const canonicalKey = blockKey(tile.x, tile.z, ty);
      if (storageKey !== canonicalKey) {
        placed.delete(storageKey);
      }
      const nextProps: PlacedProps = {
        ...existing,
        gate: {
          adminAddress: gPrev.adminAddress,
          authorizedAddresses: next,
          exitX: gPrev.exitX,
          exitZ: gPrev.exitZ,
        },
      };
      placed.set(canonicalKey, nextProps);
      const deltaGate = obstacleTileFromPlaced(currentRoomId, canonicalKey);
      if (deltaGate) {
        broadcast(currentRoomId, {
          type: "obstaclesDelta",
          roomId: currentRoomId,
          add: [deltaGate],
          remove: storageKey !== canonicalKey ? [storageKey] : [],
        });
      }
      scheduleRoomSave(currentRoomId, "gate");
      logGameplayEvent(conn.sessionId, address, currentRoomId, "set_gate_acl", {
        x: tile.x,
        z: tile.z,
        y: ty,
        count: next.length,
      });
      return;
    }

    if (msg.type === "configureTeleporter") {
      if (!canPlaceBlocksInRoom(currentRoomId, address)) {
        return;
      }
      const now = Date.now();
      if (!takeEditTurn(conn, now)) return;
      const tx = Number(msg.x);
      const tz = Number(msg.z);
      const ty = Math.max(0, Math.min(2, Math.floor(Number(msg.y ?? 0))));
      const destRoomId = normalizeRoomId(String(msg.destRoomId ?? ""));
      let destX = Number(msg.destX);
      let destZ = Number(msg.destZ);
      if (destRoomId === HUB_ROOM_ID) {
        destX = 0;
        destZ = 0;
      } else if (!Number.isFinite(destX) || !Number.isFinite(destZ)) {
        return;
      }
      if (!Number.isFinite(tx) || !Number.isFinite(tz)) {
        return;
      }
      const tile = snapToTile(tx, tz);
      const dt = snapToTile(destX, destZ);
      if (!withinBlockActionRangeNow(conn, currentRoomId, tile.x, tile.z)) return;
      const placed = placedMap(currentRoomId);
      const srcEntry = getPlacedAtLevel(placed, tile.x, tile.z, ty);
      if (!srcEntry?.props.teleporter) return;

      const ok = configureTeleporterDestination(
        conn,
        currentRoomId,
        tile.x,
        tile.z,
        ty,
        destRoomId,
        dt.x,
        dt.z
      );
      if (!ok) {
        wsSafeSend(ws, {
            type: "chat",
            from: "System",
            fromAddress: "",
            text: "Could not set teleporter destination. Check room id, walkable tile in bounds, and that you can edit that room.",
            at: now,
          } satisfies OutMsg);
      } else {
        recordTeleporterActivated(address, achievementUnlockHandler(ws));
        recordRoomToRoom(
          address,
          currentRoomId,
          destRoomId,
          achievementUnlockHandler(ws)
        );
      }
      return;
    }

    if (msg.type === "placeTeleporterBidirectionalPair") {
      if (!canPlaceBlocksInRoom(currentRoomId, address)) {
        return;
      }
      const now = Date.now();
      if (!takeEditTurn(conn, now)) return;
      const tx = Number(msg.x);
      const tz = Number(msg.z);
      const ty = Math.max(0, Math.min(2, Math.floor(Number(msg.y ?? 0))));
      let destX = Number(msg.destX);
      let destZ = Number(msg.destZ);
      if (!Number.isFinite(tx) || !Number.isFinite(tz)) return;
      if (!Number.isFinite(destX) || !Number.isFinite(destZ)) return;
      const tile = snapToTile(tx, tz);
      const dt = snapToTile(destX, destZ);
      if (!withinBlockActionRangeNow(conn, currentRoomId, tile.x, tile.z)) return;
      if (!withinBlockActionRangeNow(conn, currentRoomId, dt.x, dt.z)) return;
      const ok = placeBidirectionalTeleporterPairAt(
        conn,
        currentRoomId,
        tile.x,
        tile.z,
        ty,
        dt.x,
        dt.z
      );
      if (!ok) {
        wsSafeSend(ws, {
          type: "chat",
          from: "System",
          fromAddress: "",
          text: "Could not place linked teleporter. Use a different empty walkable floor tile in this room (not on a player).",
          at: now,
        } satisfies OutMsg);
      } else {
        recordTeleporterActivated(address, achievementUnlockHandler(ws));
      }
      return;
    }

    if (msg.type === "setObstacleProps") {
      if (!canPlaceBlocksInRoom(currentRoomId, address)) {
        return;
      }
      
      const now = Date.now();
      if (!takeEditTurn(conn, now)) return;
      const tx = Number(msg.x);
      const tz = Number(msg.z);
      const ty = Math.max(0, Math.min(2, Math.floor(Number(msg.y ?? 0))));
      const passable = Boolean(msg.passable);
      const quarter = Boolean(msg.quarter);
      let half = Boolean(msg.half);
      if (quarter) half = false;
      const ramp = Boolean(msg.ramp);
      const rampDir = Math.max(0, Math.min(3, Math.floor(Number(msg.rampDir ?? 0))));
      const prism = normalizeBlockPrismParts({
        hex: Boolean(msg.hex),
        pyramid: Boolean(msg.pyramid),
        sphere: Boolean(msg.sphere),
        ramp,
      });
      const colorRgb = colorRgbFromWire(msg);
      const locked = Boolean(msg.locked);
      
      if (!Number.isFinite(tx) || !Number.isFinite(tz)) return;
      const tile = snapToTile(tx, tz);
      if (!withinBlockActionRangeNow(conn, currentRoomId, tile.x, tile.z)) return;
      const placed = placedMap(currentRoomId);
      const entry = getPlacedAtLevel(placed, tile.x, tile.z, ty);
      if (!entry) return;
      const { key: storageKey, props: existing } = entry;
      if (existing.die) return;
      const pyramidBaseScale = prism.pyramid
        ? clampPyramidBaseScale(
            Number(msg.pyramidBaseScale ?? existing.pyramidBaseScale ?? 1)
          )
        : 1;
      const hexRadiusScale = prism.hex
        ? clampHexRadiusScale(
            Number(
              msg.hexRadiusScale ??
                (msg as { hexHeightScale?: number }).hexHeightScale ??
                existing.hexRadiusScale ??
                (existing as { hexHeightScale?: number }).hexHeightScale ??
                1
            )
          )
        : 1;
      const sphereRadiusScale = prism.sphere
        ? clampSphereRadiusScale(
            Number(msg.sphereRadiusScale ?? existing.sphereRadiusScale ?? 1)
          )
        : 1;
      const cubeRot = cubeRotationForPlainCube(prism, {
        ...existing,
        ...(msg as TerrainProps),
      });
      const canonicalKey = blockKey(tile.x, tile.z, ty);
      const undo = watchForUndo(conn, currentRoomId, [tile]);
      if (storageKey !== canonicalKey) {
        // Old saves name a block on the ground by its tile only. It stays, also when the change is refused.
        placed.delete(storageKey);
        placed.set(canonicalKey, existing);
      }
      
      // Check if object is locked and user is not admin
      if (existing.locked && !isAdmin(address)) {
        if (existing.teleporter) {
          const nextColor = colorRgbFromWire(msg);
          if (nextColor === resolveTeleporterPillarColorRgb(existing)) return;
          placed.set(canonicalKey, { ...existing, colorRgb: nextColor });
          const deltaTile = obstacleTileFromPlaced(currentRoomId, canonicalKey);
          if (deltaTile) {
            broadcast(currentRoomId, {
              type: "obstaclesDelta",
              roomId: currentRoomId,
              add: [deltaTile],
              remove: storageKey !== canonicalKey ? [storageKey] : [],
            });
          }
          undo?.("restyle");
          scheduleRoomSave(currentRoomId, "blockProps");
          logGameplayEvent(
            conn.sessionId,
            address,
            currentRoomId,
            "set_teleporter_color",
            { x: tile.x, z: tile.z, y: ty, colorRgb: nextColor }
          );
          return;
        }
        refuseBuild(ws, conn, currentRoomId, "object_locked", tile);
        return;
      }
      
      // Only admins can change lock status
      const finalLocked = isAdmin(address) ? locked : (existing.locked || false);

      if (existing.gate && ty === 0) {
        const gx = tile.x;
        const gz = tile.z;
        const rawExit = Number(msg.gateExitDir);
        let exitIdx = 0;
        if (Number.isFinite(rawExit)) {
          exitIdx = Math.max(0, Math.min(3, Math.floor(rawExit)));
        } else {
          const g = existing.gate;
          const edx = g.exitX - gx;
          const edz = g.exitZ - gz;
          for (let i = 0; i < 4; i++) {
            const d = CARDINAL_DIRS[i]!;
            if (d[0] === edx && d[1] === edz) {
              exitIdx = i;
              break;
            }
          }
        }
        const [gdx, gdz] = CARDINAL_DIRS[exitIdx]!;
        const ex = gx + gdx;
        const ez = gz + gdz;
        if (
          !gateExitNeighborLayoutValid(
            currentRoomId,
            gx,
            gz,
            ex,
            ez,
            compactAddress(address)
          )
        ) {
          wsSafeSend(ws, {
            type: "chat",
            from: "System",
            fromAddress: "",
            text: "Could not update gate. Keep a cardinal opening direction; avoid hub spawn tiles, a signpost on the gate tile, or other players on the gate or its exit/front tiles.",
            at: now,
          } satisfies OutMsg);
          return;
        }
        const swingDir = Math.max(
          0,
          Math.min(3, Math.floor(Number(msg.rampDir ?? existing.rampDir ?? 0)))
        );
        const nextColor = colorRgbFromWire({
          colorRgb: msg.colorRgb,
          colorId:
            msg.colorId !== undefined
              ? msg.colorId
              : existing.colorId,
        });
        const gNorm = normalizeGateConfig(existing.gate);
        if (!gNorm) return;
        const nextProps: PlacedProps = {
          passable: false,
          half: false,
          quarter: false,
          hex: false,
          pyramid: false,
          pyramidBaseScale: 1,
          hexRadiusScale: 1,
          sphere: false,
          sphereRadiusScale: 1,
          ramp: false,
          rampDir: swingDir,
          colorRgb: nextColor,
          locked: finalLocked,
          gate: {
            adminAddress: gNorm.adminAddress,
            authorizedAddresses: [...gNorm.authorizedAddresses],
            exitX: ex,
            exitZ: ez,
          },
          ...(existing.claimable !== undefined ? { claimable: existing.claimable } : {}),
          ...(existing.active !== undefined ? { active: existing.active } : {}),
          ...(existing.cooldownMs !== undefined ? { cooldownMs: existing.cooldownMs } : {}),
          ...(existing.lastClaimedAt !== undefined ? { lastClaimedAt: existing.lastClaimedAt } : {}),
          ...(existing.claimReactivateAtMs !== undefined
            ? { claimReactivateAtMs: existing.claimReactivateAtMs }
            : {}),
          ...(existing.claimedBy !== undefined ? { claimedBy: existing.claimedBy } : {}),
        };
        placed.set(canonicalKey, nextProps);
        const deltaGate = obstacleTileFromPlaced(currentRoomId, canonicalKey);
        if (deltaGate) {
          broadcast(currentRoomId, {
            type: "obstaclesDelta",
            roomId: currentRoomId,
            add: [deltaGate],
            remove: storageKey !== canonicalKey ? [storageKey] : [],
          });
        }
        undo?.("restyle");
        scheduleRoomSave(currentRoomId, "blockProps");
        logGameplayEvent(conn.sessionId, address, currentRoomId, "set_gate_props", {
          x: tile.x,
          z: tile.z,
          y: ty,
          exitX: ex,
          exitZ: ez,
          swingDir,
          colorRgb: nextColor,
        });
        return;
      }

      // Claimable (gold / mineable) edit. By default preserve the block's claim
      // state so unrelated edits (color, shape, collision) don't disturb it.
      // Turning it on or off is gated like placement (admins / reward wallet).
      const preserveClaim: Partial<PlacedProps> = {
        ...(existing.claimable !== undefined ? { claimable: existing.claimable } : {}),
        ...(existing.active !== undefined ? { active: existing.active } : {}),
        ...(existing.cooldownMs !== undefined ? { cooldownMs: existing.cooldownMs } : {}),
        ...(existing.lastClaimedAt !== undefined ? { lastClaimedAt: existing.lastClaimedAt } : {}),
        ...(existing.claimReactivateAtMs !== undefined
          ? { claimReactivateAtMs: existing.claimReactivateAtMs }
          : {}),
        ...(existing.claimedBy !== undefined ? { claimedBy: existing.claimedBy } : {}),
      };
      let claimFields: Partial<PlacedProps> = preserveClaim;
      let finalPassable = passable;
      if (msg.claimable === true && !existing.claimable) {
        if (canPlaceMineableBlocks(address)) {
          claimFields = { claimable: true, active: true, cooldownMs: 60000 };
        } else {
          wsSafeSend(ws, {
            type: "chat",
            from: "System",
            fromAddress: "SYSTEM",
            text: "Only admins or the authorized reward wallet can place mineable blocks.",
            at: now,
          } satisfies OutMsg);
        }
      } else if (msg.claimable === false && existing.claimable) {
        // Only authorized wallets may strip a block's gold/mineable state.
        if (canPlaceMineableBlocks(address)) {
          claimFields = {};
        }
      }
      // Mineable blocks must stay solid so they can be mined.
      if (claimFields.claimable) finalPassable = false;

      placed.set(canonicalKey, {
        passable: finalPassable,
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
        locked: finalLocked,
        ...(existing.teleporter ? { teleporter: existing.teleporter } : {}),
        ...claimFields,
        ...(existing.gate ? { gate: existing.gate } : {}),
        ...(existing.gateOpen ? { gateOpen: existing.gateOpen } : {}),
        ...(existing.unlockPad ? { unlockPad: existing.unlockPad } : {}),
        ...(existing.saleDisplayId
          ? { saleDisplayId: existing.saleDisplayId }
          : {}),
      });
      const deltaTile = obstacleTileFromPlaced(currentRoomId, canonicalKey);
      if (deltaTile) {
        broadcast(currentRoomId, {
          type: "obstaclesDelta",
          roomId: currentRoomId,
          add: [deltaTile],
          remove: storageKey !== canonicalKey ? [storageKey] : [],
        });
      }
      undo?.("restyle", { goesOn: msg.sameStep === true });
      scheduleRoomSave(currentRoomId, "blockProps");
      logGameplayEvent(conn.sessionId, address, currentRoomId, "set_obstacle_props", {
        x: tile.x,
        z: tile.z,
        y: ty,
        passable,
        half,
        quarter,
        hex: prism.hex,
        pyramid: prism.pyramid,
        sphere: prism.sphere,
        ramp: prism.ramp,
        rampDir: prism.ramp ? rampDir : 0,
        colorRgb,
      });
      return;
    }

    if (msg.type === "removeObstacle") {
      if (!canPlaceBlocksInRoom(currentRoomId, address)) {
        return;
      }
      
      const now = Date.now();
      if (!takeEditTurn(conn, now)) return;
      const tx = Number(msg.x);
      const tz = Number(msg.z);
      const ty = Math.max(0, Math.min(2, Math.floor(Number(msg.y ?? 0))));
      if (!Number.isFinite(tx) || !Number.isFinite(tz)) return;
      const tile = snapToTile(tx, tz);
      if (!withinBlockActionRangeNow(conn, currentRoomId, tile.x, tile.z)) return;
      const placed = placedMap(currentRoomId);
      const entry = getPlacedAtLevel(placed, tile.x, tile.z, ty);
      if (!entry) return;
      const block = { ...entry, x: tile.x, z: tile.z, y: ty };
      const problem = blockRemovalProblem(currentRoomId, address, block);
      if (problem) {
        refuseBuild(ws, conn, currentRoomId, problem, tile);
        return;
      }
      const undo = watchForUndo(conn, currentRoomId, [tile]);
      const taken = takeOutBlock(currentRoomId, block);
      broadcast(currentRoomId, {
        type: "obstaclesDelta",
        roomId: currentRoomId,
        add: [],
        remove: taken.keys,
      });
      broadcastAfterTakeOut(currentRoomId, [taken]);
      undo?.("remove");
      scheduleRoomSave(currentRoomId, "removeObstacle");
      if (taken.billboardId !== null) {
        logGameplayEvent(conn.sessionId, address, currentRoomId, "remove_billboard", {
          billboardId: taken.billboardId,
        });
        return;
      }
      /* Replay log: we only record tile coords. For richer replay / inference (e.g. undo,
         material audits), consider logging the obstacle props that existed immediately before
         delete (passable, half, quarter, hex, ramp, rampDir, colorId). */
      logGameplayEvent(
        conn.sessionId,
        address,
        currentRoomId,
        block.props.teleporter ? "remove_teleporter" : "remove_obstacle",
        { x: tile.x, z: tile.z, y: ty }
      );
      return;
    }

    if (msg.type === "moveObstacle") {
      if (!canPlaceBlocksInRoom(currentRoomId, address)) {
        return;
      }

      const now = Date.now();
      if (!takeEditTurn(conn, now)) return;
      const fx = Number(msg.fromX);
      const fz = Number(msg.fromZ);
      const fy = Math.max(0, Math.min(2, Math.floor(Number(msg.fromY ?? 0))));
      const tx = Number(msg.toX);
      const tz = Number(msg.toZ);
      const ty = Math.max(0, Math.min(2, Math.floor(Number(msg.toY ?? 0))));
      if (
        !Number.isFinite(fx) ||
        !Number.isFinite(fz) ||
        !Number.isFinite(tx) ||
        !Number.isFinite(tz)
      ) {
        return;
      }
      const from = snapToTile(fx, fz);
      const to = snapToTile(tx, tz);
      const destKey = blockKey(to.x, to.z, ty);
      const fromClientKey = blockKey(from.x, from.z, fy);
      const placed = placedMap(currentRoomId);
      const bbAtFrom =
        fy === 0 ? getBillboardAtTile(currentRoomId, from.x, from.z) : null;

      if (fromClientKey === destKey) {
        if (
          bbAtFrom &&
          fy === 0 &&
          ty === 0 &&
          msg.yawSteps !== undefined &&
          msg.yawSteps !== null
        ) {
          if (!canModifyOwnBillboard(bbAtFrom, address)) {
            wsSafeSend(ws, { type: "error", code: "billboard_forbidden" });
            return;
          }
          if (!withinBlockActionRangeNow(conn, currentRoomId, from.x, from.z)) return;
          const newYaw = Math.max(
            0,
            Math.min(3, Math.floor(Number(msg.yawSteps)))
          );
          if (newYaw === bbAtFrom.yawSteps) return;

          const oldTiles = footprintTileCoords(bbAtFrom);
          const yawProbe: Billboard = { ...bbAtFrom, yawSteps: newYaw };
          const newTiles = footprintTileCoords(yawProbe);
          const oldK = new Set(oldTiles.map((t) => `${t.x},${t.z}`));
          const newK = new Set(newTiles.map((t) => `${t.x},${t.z}`));
          const sameFootprint =
            oldK.size === newK.size && [...oldK].every((k) => newK.has(k));

          if (sameFootprint) {
            patchBillboardRecord(bbAtFrom.id, { yawSteps: newYaw });
            broadcast(currentRoomId, {
              type: "billboards",
              roomId: currentRoomId,
              billboards: getBillboardsForRoom(currentRoomId).map(billboardToWire),
            });
            scheduleRoomSave(currentRoomId, "moveObstacle");
            logGameplayEvent(conn.sessionId, address, currentRoomId, "rotate_billboard", {
              billboardId: bbAtFrom.id,
              yawSteps: newYaw,
            });
            return;
          }

          if (
            normalizeRoomId(currentRoomId) === HUB_ROOM_ID &&
            newTiles.some((t) => isHubSpawnSafeZone(t.x, t.z))
          ) {
            return;
          }
          for (const { x: px, z: pz } of newTiles) {
            if (!withinBlockActionRangeNow(conn, currentRoomId, px, pz)) {
              wsSafeSend(ws, {
                type: "chat",
                from: "System",
                fromAddress: "",
                text: "Too far! Rotate billboards within your build range.",
                at: Date.now(),
              });
              return;
            }
            if (!isWalkableForRoom(currentRoomId, px, pz)) return;
            const occ = getPlacedAtLevel(placed, px, pz, 0);
            if (occ && !oldK.has(`${px},${pz}`)) return;
            if (getSignboardAt(currentRoomId, px, pz)) return;
            const otherBb = getBillboardAtTile(
              currentRoomId,
              px,
              pz,
              bbAtFrom.id
            );
            if (otherBb) return;
          }
          if (
            hasBillboardFootprintConflict(
              currentRoomId,
              bbAtFrom.anchorX,
              bbAtFrom.anchorZ,
              bbAtFrom.orientation,
              bbAtFrom.id,
              newYaw
            )
          ) {
            return;
          }
          for (const c of room.values()) {
            if (newTiles.some((t) => standsOrWalksTo(c, t))) return;
          }

          const removeKeys: string[] = [];
          for (const { x: ox, z: oz } of oldTiles) {
            const fk0 = getFloorLevelPlacedKey(placed, ox, oz);
            if (fk0) {
              placed.delete(fk0);
              removeKeys.push(fk0);
              const bc = blockKey(ox, oz, 0);
              if (bc !== fk0) removeKeys.push(bc);
            }
          }
          patchBillboardRecord(bbAtFrom.id, { yawSteps: newYaw });
          const addTiles: ObstacleTile[] = [];
          for (const { x: fx, z: fz } of newTiles) {
            const k = blockKey(fx, fz, 0);
            placed.set(k, {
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
              colorRgb: BLOCK_COLOR_BILLBOARD_SLAB_RGB,
            });
            const deltaTile = obstacleTileFromPlaced(currentRoomId, k);
            if (deltaTile) addTiles.push(deltaTile);
          }
          broadcast(currentRoomId, {
            type: "billboards",
            roomId: currentRoomId,
            billboards: getBillboardsForRoom(currentRoomId).map(billboardToWire),
          });
          broadcast(currentRoomId, {
            type: "obstaclesDelta",
            roomId: currentRoomId,
            add: addTiles,
            remove: [...new Set(removeKeys)],
          });
          scheduleRoomSave(currentRoomId, "moveObstacle");
          logGameplayEvent(conn.sessionId, address, currentRoomId, "rotate_billboard", {
            billboardId: bbAtFrom.id,
            yawSteps: newYaw,
          });
          return;
        }
        return;
      }
      if (
        !withinBlockActionRangeNow(conn, currentRoomId, from.x, from.z) ||
        !withinBlockActionRangeNow(conn, currentRoomId, to.x, to.z)
      ) {
        return;
      }
      const fromEntry = getPlacedAtLevel(placed, from.x, from.z, fy);
      if (!fromEntry) return;
      const fk = fromEntry.key;
      const props = fromEntry.props;

      if (bbAtFrom && fy === 0) {
        if (!canModifyOwnBillboard(bbAtFrom, address)) {
          wsSafeSend(ws, { type: "error", code: "billboard_forbidden" });
          return;
        }
        if (ty !== 0) return;
        const yawNext =
          msg.yawSteps !== undefined && msg.yawSteps !== null
            ? Math.max(0, Math.min(3, Math.floor(Number(msg.yawSteps))))
            : bbAtFrom.yawSteps;
        const dx = to.x - from.x;
        const dz = to.z - from.z;
        const newAx = bbAtFrom.anchorX + dx;
        const newAz = bbAtFrom.anchorZ + dz;
        if (
          newAx === bbAtFrom.anchorX &&
          newAz === bbAtFrom.anchorZ &&
          yawNext === bbAtFrom.yawSteps
        ) {
          return;
        }

        const orient = bbAtFrom.orientation;
        const movedProbe: Billboard = {
          ...bbAtFrom,
          anchorX: newAx,
          anchorZ: newAz,
          yawSteps: yawNext,
        };
        const newFootTiles = footprintTileCoords(movedProbe);

        if (
          normalizeRoomId(currentRoomId) === HUB_ROOM_ID &&
          newFootTiles.some((t) => isHubSpawnSafeZone(t.x, t.z))
        ) {
          return;
        }

        const oldFootKeys = new Set(
          footprintTileCoords(bbAtFrom).map((t) => `${t.x},${t.z}`)
        );

        for (const { x: px, z: pz } of newFootTiles) {
          if (!withinBlockActionRangeNow(conn, currentRoomId, px, pz)) {
            wsSafeSend(ws, {
              type: "chat",
              from: "System",
              fromAddress: "",
              text: "Too far! Move billboards within your build range.",
              at: Date.now(),
            });
            return;
          }
          if (!isWalkableForRoom(currentRoomId, px, pz)) return;
          const occ = getPlacedAtLevel(placed, px, pz, 0);
          if (occ && !oldFootKeys.has(`${px},${pz}`)) return;
          if (getSignboardAt(currentRoomId, px, pz)) return;
          const otherBb = getBillboardAtTile(
            currentRoomId,
            px,
            pz,
            bbAtFrom.id
          );
          if (otherBb) return;
        }

        if (
          hasBillboardFootprintConflict(
            currentRoomId,
            newAx,
            newAz,
            orient,
            bbAtFrom.id,
            yawNext
          )
        ) {
          return;
        }

        for (const c of room.values()) {
          if (newFootTiles.some((t) => standsOrWalksTo(c, t))) return;
        }

        const removeKeys: string[] = [];
        for (const { x: ox, z: oz } of footprintTileCoords(bbAtFrom)) {
          const fk0 = getFloorLevelPlacedKey(placed, ox, oz);
          if (fk0) {
            placed.delete(fk0);
            removeKeys.push(fk0);
            const bc = blockKey(ox, oz, 0);
            if (bc !== fk0) removeKeys.push(bc);
          }
        }

        patchBillboardRecord(bbAtFrom.id, {
          anchorX: newAx,
          anchorZ: newAz,
          yawSteps: yawNext,
        });

        const addTiles: ObstacleTile[] = [];
        for (const { x: fx, z: fz } of newFootTiles) {
          const k = blockKey(fx, fz, 0);
          placed.set(k, {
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
            colorRgb: BLOCK_COLOR_BILLBOARD_SLAB_RGB,
          });
          const deltaTile = obstacleTileFromPlaced(currentRoomId, k);
          if (deltaTile) addTiles.push(deltaTile);
        }

        const uniqRemove = [...new Set(removeKeys)];
        broadcast(currentRoomId, {
          type: "billboards",
          roomId: currentRoomId,
          billboards: getBillboardsForRoom(currentRoomId).map(billboardToWire),
        });
        broadcast(currentRoomId, {
          type: "obstaclesDelta",
          roomId: currentRoomId,
          add: addTiles,
          remove: uniqRemove,
        });
        scheduleRoomSave(currentRoomId, "moveObstacle");
        logGameplayEvent(conn.sessionId, address, currentRoomId, "move_billboard", {
          billboardId: bbAtFrom.id,
          anchorX: newAx,
          anchorZ: newAz,
          yawSteps: yawNext,
        });
        return;
      }

      // Locked objects are admin-only to move, except teleporters (room editors may reposition).
      if (props.locked && !isAdmin(address) && !props.teleporter) {
        refuseBuild(ws, conn, currentRoomId, "object_locked", from);
        return;
      }

      if (props.teleporter) {
        const tp = props.teleporter;
        if (
          tp &&
          "pairedPeerKey" in tp &&
          typeof tp.pairedPeerKey === "string" &&
          tp.pairedPeerKey
        ) {
          const movedEndpoint = movePairedTeleporterEndpointAt(
            conn,
            currentRoomId,
            room,
            from.x,
            from.z,
            fy,
            to.x,
            to.z,
            ty,
            fk,
            fromClientKey,
            props
          );
          if (movedEndpoint) return;
          return;
        }
      }

      if (props.die && (ty !== 0 || !isFreeForDie(currentRoomId, placed, to.x, to.z))) return;
      if (isOccupiedAtLevel(placed, to.x, to.z, ty)) return;
      if (ty !== 0) {
        const below = getPlacedAtLevel(placed, to.x, to.z, ty - 1);
        if (!below || below.props.die) return;
      }
      if (!isWalkableForRoom(currentRoomId, to.x, to.z)) return;
      if (
        normalizeRoomId(currentRoomId) === HUB_ROOM_ID &&
        isHubSpawnSafeZone(to.x, to.z)
      ) {
        return;
      }
      const taken = playerInTheWay(room, conn, to);
      if (taken) return refuseBuild(ws, conn, currentRoomId, taken, to);
      const undo = watchForUndo(conn, currentRoomId, [from, to]);
      placed.delete(fk);
      let movedProps: PlacedProps = { ...props };
      if (movedProps.gate) {
        const dx = to.x - from.x;
        const dz = to.z - from.z;
        movedProps = {
          ...movedProps,
          gate: {
            ...movedProps.gate,
            exitX: movedProps.gate.exitX + dx,
            exitZ: movedProps.gate.exitZ + dz,
          },
        };
        const { gateOpen: _gone, ...noOpen } = movedProps;
        movedProps = noOpen;
      }
      if (movedProps.die) {
        movedProps = { ...movedProps, die: { ...movedProps.die, homeX: to.x, homeZ: to.z } };
        const roll = dieRolls.get(props);
        if (roll) dieRolls.set(movedProps, roll);
      }
      placed.set(destKey, movedProps);

      // If there's a signboard at the old location, move it to the new location
      const signboard = fy === 0 ? getSignboardAt(currentRoomId, from.x, from.z) : null;
      if (signboard) {
        // Update signboard position
        updateSignboardPosition(signboard.id, to.x, to.z);
        // Broadcast updated signboards
        broadcast(currentRoomId, {
          type: "signboards",
          roomId: currentRoomId,
          signboards: getSignboardsForRoom(currentRoomId).map((s) => ({
            id: s.id,
            x: s.x,
            z: s.z,
            message: s.message,
            createdBy: s.createdBy,
            createdAt: s.createdAt,
          })),
        });
      }

      const movedSaleDisplayId =
        typeof movedProps.saleDisplayId === "string"
          ? movedProps.saleDisplayId.trim()
          : "";
      if (movedSaleDisplayId) {
        const sd = getSaleDisplayById(movedSaleDisplayId);
        if (sd && sd.roomId === currentRoomId) {
          moveSaleDisplay(movedSaleDisplayId, to.x, to.z);
          flushSaleDisplaysSync();
          broadcastSaleDisplays(currentRoomId);
        }
      }

      const deltaTile = obstacleTileFromPlaced(currentRoomId, destKey);
      broadcast(currentRoomId, {
        type: "obstaclesDelta",
        roomId: currentRoomId,
        add: deltaTile ? [withDieRoll(deltaTile, movedProps)] : [],
        remove: fk !== fromClientKey ? [fk, fromClientKey] : [fromClientKey],
      });
      undo?.("move");
      scheduleRoomSave(currentRoomId, "moveObstacle");
      logGameplayEvent(conn.sessionId, address, currentRoomId, "move_obstacle", {
        fromX: from.x,
        fromZ: from.z,
        fromY: fy,
        toX: to.x,
        toZ: to.z,
        toY: ty,
      });
      if (
        normalizeRoomId(currentRoomId) === PUBLIC_DIRECTORY_ROOM_ID &&
        movedProps.teleporter
      ) {
        syncPublicDirectoryRoom();
      }
      return;
    }

    if (msg.type === "undoBuild") {
      if (!buildUndoOpenTo(address) || !takeEditTurn(conn, Date.now())) return;
      undoBuildStep(conn, room, currentRoomId, Number(msg.step));
      return;
    }

    if (msg.type === "placeExtraFloor") {
      if (connBlocksWorldEdit(conn)) return;
      if (!canRecolorFloorInRoom(currentRoomId, address)) {
        return;
      }

      const now = Date.now();
      if (!takeEditTurn(conn, now)) return;
      const tx = Number(msg.x);
      const tz = Number(msg.z);
      if (!Number.isFinite(tx) || !Number.isFinite(tz)) return;
      const anchor = snapToTile(tx, tz);
      const colorRgb = resolveExtraFloorColorRgb(
        (msg as { colorRgb?: unknown }).colorRgb
      );
      const brushSize = parseFloorBrushSize(
        (msg as { brushSize?: unknown }).brushSize
      );
      const tiles =
        brushSize === 1
          ? [anchor]
          : floorBrushTiles(anchor.x, anchor.z, brushSize);

      const extraAdds: { x: number; z: number; colorRgb: number }[] = [];
      const baseAdds: { x: number; z: number; colorRgb: number }[] = [];
      const restoredBase: string[] = [];
      let pixelsPainted = 0;
      const floorPlaced: Array<{ x: number; z: number }> = [];

      for (const tile of tiles) {
        if (!withinFloorActionRangeNow(conn, currentRoomId, tile.x, tile.z)) continue;
        const outcome = applyPlaceExtraFloorAtTile(
          currentRoomId,
          room,
          address,
          tile,
          colorRgb
        );
        switch (outcome.kind) {
          case "none":
            break;
          case "restore_base":
            restoredBase.push(outcome.key);
            logGameplayEvent(
              conn.sessionId,
              address,
              currentRoomId,
              "restore_base_floor",
              { x: outcome.x, z: outcome.z }
            );
            break;
          case "recolor_extra":
            extraAdds.push({
              x: outcome.x,
              z: outcome.z,
              colorRgb: outcome.colorRgb,
            });
            logGameplayEvent(
              conn.sessionId,
              address,
              currentRoomId,
              "recolor_extra_floor",
              { x: outcome.x, z: outcome.z }
            );
            trackFloorRecolorAchievement(
              address,
              currentRoomId,
              outcome.x,
              outcome.z,
              outcome.colorRgb,
              ws
            );
            break;
          case "recolor_base":
            baseAdds.push({
              x: outcome.x,
              z: outcome.z,
              colorRgb: outcome.colorRgb,
            });
            logGameplayEvent(
              conn.sessionId,
              address,
              currentRoomId,
              "recolor_base_floor",
              { x: outcome.x, z: outcome.z, colorRgb: outcome.colorRgb }
            );
            if (isPixelRoom(currentRoomId)) {
              const painters = pixelTilePainterMap(currentRoomId);
              recordPixelPaintAchievements(
                address,
                outcome.x,
                outcome.z,
                outcome.colorRgb,
                painters,
                otherPresentWalletsInRoom(room, address),
                achievementUnlockHandler(ws)
              );
              painters.set(tileKey(outcome.x, outcome.z), compactAddress(address));
              logPixelPaint(outcome.x, outcome.z, outcome.colorRgb, address);
              invalidatePixelBoardPngCache();
              pixelsPainted += 1;
            } else {
              trackFloorRecolorAchievement(
                address,
                currentRoomId,
                outcome.x,
                outcome.z,
                outcome.colorRgb,
                ws
              );
            }
            break;
          case "place_extra":
            floorPlaced.push({ x: outcome.x, z: outcome.z });
            extraAdds.push({
              x: outcome.x,
              z: outcome.z,
              colorRgb: outcome.colorRgb,
            });
            logGameplayEvent(
              conn.sessionId,
              address,
              currentRoomId,
              "place_extra_floor",
              { x: outcome.x, z: outcome.z }
            );
            trackFloorRecolorAchievement(
              address,
              currentRoomId,
              outcome.x,
              outcome.z,
              outcome.colorRgb,
              ws
            );
            break;
        }
      }

      const changed =
        extraAdds.length > 0 ||
        baseAdds.length > 0 ||
        restoredBase.length > 0;
      if (!changed) return;

      if (pixelsPainted > 0) {
        recordPixelPainted(
          address,
          pixelsPainted,
          achievementUnlockHandler(ws)
        );
      }
      if (
        floorPlaced.length > 0 &&
        isWalletOwnedRoomOwner(currentRoomId, address) &&
        !getDynamicRoomListingMeta(currentRoomId)?.isOfficial
      ) {
        queueOwnedFloorAdded(address, currentRoomId, floorPlaced, achievementUnlockHandlerForAddress(address));
      }

      if (restoredBase.length > 0) {
        broadcast(currentRoomId, {
          type: "removedBaseFloorDelta",
          roomId: currentRoomId,
          add: [],
          remove: restoredBase,
        });
      }
      if (extraAdds.length > 0) {
        broadcast(currentRoomId, {
          type: "extraFloorDelta",
          roomId: currentRoomId,
          add: extraAdds,
          remove: [],
        });
      }
      if (baseAdds.length > 0) {
        broadcast(currentRoomId, {
          type: "baseFloorColorDelta",
          roomId: currentRoomId,
          add: baseAdds,
          remove: [],
        });
      }
      scheduleRoomSave(currentRoomId, "floor");
      return;
    }

    if (msg.type === "removeExtraFloor") {
      if (connBlocksWorldEdit(conn)) return;
      if (isPixelRoom(currentRoomId)) return;
      if (!canRecolorFloorInRoom(currentRoomId, address)) {
        return;
      }
      const now = Date.now();
      if (!takeEditTurn(conn, now)) return;
      const tx = Number(msg.x);
      const tz = Number(msg.z);
      if (!Number.isFinite(tx) || !Number.isFinite(tz)) return;
      const tile = snapToTile(tx, tz);
      if (!withinFloorActionRangeNow(conn, currentRoomId, tile.x, tile.z)) return;
      const k = tileKey(tile.x, tile.z);
      const ex = extraFloorMap(currentRoomId);
      if (ex.has(k)) {
        if (isBaseTile(tile.x, tile.z, currentRoomId)) return;
        const placed = placedMap(currentRoomId);
        if (placed.has(k)) return;
        for (const c of room.values()) {
          if (standsOrWalksTo(c, tile)) return;
        }
        ex.delete(k);
        const clearedNoWalk = removeRoomNoWalkFloor(currentRoomId, tile.x, tile.z);
        broadcast(currentRoomId, {
          type: "extraFloorDelta",
          roomId: currentRoomId,
          add: [],
          remove: [k],
        });
        if (clearedNoWalk) {
          broadcast(currentRoomId, {
            type: "noWalkFloorDelta",
            roomId: currentRoomId,
            add: [],
            remove: [k],
          });
        }
        scheduleRoomSave(currentRoomId, "floor");
        logGameplayEvent(conn.sessionId, address, currentRoomId, "remove_extra_floor", {
          x: tile.x,
          z: tile.z,
        });
        return;
      }
      if (
        isPlayerCreatedRoom(currentRoomId) &&
        isBaseTile(tile.x, tile.z, currentRoomId)
      ) {
        const rm = baseFloorRemovedEnsure(currentRoomId);
        if (rm.has(k)) return;
        const placedB = placedMap(currentRoomId);
        if (placedB.has(k)) return;
        for (const c of room.values()) {
          if (standsOrWalksTo(c, tile)) return;
        }
        rm.add(k);
        baseFloorColorMap(currentRoomId).delete(k);
        const clearedNoWalk = removeRoomNoWalkFloor(currentRoomId, tile.x, tile.z);
        broadcast(currentRoomId, {
          type: "removedBaseFloorDelta",
          roomId: currentRoomId,
          add: [k],
          remove: [],
        });
        if (clearedNoWalk) {
          broadcast(currentRoomId, {
            type: "noWalkFloorDelta",
            roomId: currentRoomId,
            add: [],
            remove: [k],
          });
        }
        scheduleRoomSave(currentRoomId, "floor");
        logGameplayEvent(conn.sessionId, address, currentRoomId, "remove_base_floor", {
          x: tile.x,
          z: tile.z,
        });
        return;
      }
      return;
    }

    if (msg.type === "paintNoWalkFloor" || msg.type === "clearNoWalkFloor") {
      if (!canPaintNoWalkFloorInRoom(currentRoomId, address)) {
        return;
      }
      const now = Date.now();
      if (!takeEditTurn(conn, now)) return;
      const tx = Number(msg.x);
      const tz = Number(msg.z);
      if (!Number.isFinite(tx) || !Number.isFinite(tz)) return;
      const anchor = snapToTile(tx, tz);
      const brushSize = parseFloorBrushSize(
        (msg as { brushSize?: unknown }).brushSize
      );
      const tiles =
        brushSize === 1
          ? [anchor]
          : floorBrushTiles(anchor.x, anchor.z, brushSize);
      const paint = msg.type === "paintNoWalkFloor";
      const add: string[] = [];
      const remove: string[] = [];
      for (const tile of tiles) {
        if (!withinFloorActionRangeNow(conn, currentRoomId, tile.x, tile.z)) continue;
        if (!tileHasFloorMesh(currentRoomId, tile.x, tile.z)) continue;
        if (paint) {
          if (addRoomNoWalkFloor(currentRoomId, tile.x, tile.z)) {
            add.push(tileKey(tile.x, tile.z));
          }
        } else if (removeRoomNoWalkFloor(currentRoomId, tile.x, tile.z)) {
          remove.push(tileKey(tile.x, tile.z));
        }
      }
      if (add.length === 0 && remove.length === 0) return;
      broadcast(currentRoomId, {
        type: "noWalkFloorDelta",
        roomId: currentRoomId,
        add,
        remove,
      });
      scheduleRoomSave(currentRoomId, "floor");
      logGameplayEvent(
        conn.sessionId,
        address,
        currentRoomId,
        paint ? "paint_no_walk_floor" : "clear_no_walk_floor",
        { addCount: add.length, removeCount: remove.length }
      );
      return;
    }

    if (msg.type === "chat") {
      if (msg.bubbleOnly) return;
      // On its way while the player changed rooms: it was meant for the room they saw.
      if (chatToAnswer && normalizeRoomId(String(msg.chatRoom)) !== normalizeRoomId(currentRoomId)) return;
      if (conn.tutorialSuppressSocial) return;
      const now = Date.now();
      const waitMs = takeChatTurn(address, now);
      if (waitMs > 0) {
        if (!chatToAnswer) return sayLater(raw, waitMs, currentRoomId);
        chatToAnswer.waitMs = waitMs;
        return;
      }
      mayWait = false;
      if (isChannelMuted(compactAddress(address))) {
        wsSafeSend(ws, { type: "error", code: "channel_muted" } satisfies OutMsg);
        return;
      }
      let text = String(msg.text ?? "").slice(0, CHAT_MAX);
      text = text.replace(/[\u0000-\u001F\u007F]/g, "").trim();
      if (!text) return;
      const substituted = applyStoredChatSubstitution(text);
      const typedOriginal = substituted.substitutedFrom;
      text = substituted.text;
      const censored = censorChat(text);
      if (isEmptyAfterCensor(censored.censored)) {
        wsSafeSend(ws, { type: "error", code: "chat_blocked_profanity" } satisfies OutMsg);
        return;
      }
      text = censored.censored;
      const hadTyping = conn.chatTyping;
      conn.chatTyping = false;
      let audienceLive = liveChatAudienceInRoom(currentRoomId, address);
      const suppressBubble = shouldSuppressChatBubble(
        Boolean(conn.adminInvisible)
      );
      const said = {
        type: "chat",
        from: conn.displayName,
        fromAddress: address,
        text,
        at: now,
        ...(suppressBubble ? { suppressBubble: true } : {}),
        // guests: an emoji over their head, and nothing in the chat.
        ...(isArcadeGuest(address) ? { bubbleOnly: true } : {}),
      } as const;
      // land: said inside a zone, so only the players in it get it
      const landZoneId = isLandRoomId(currentRoomId) && msg.landZoneId !== undefined ? Number(msg.landZoneId) : 0;
      if (landZoneId) {
        const inZone = landWorld(currentRoomId)?.say(address, landZoneId, said) ?? "leftSpace";
        if (typeof inZone === "string") {
          wsSafeSend(ws, { type: "landNotice", key: inZone, tone: "warn" } satisfies OutMsg);
          return;
        }
        const heardBy = inZone.flatMap((who) => room.get(who) ?? []).filter((c) => hears(c, address));
        for (const c of heardBy) wsSafeSend(c.ws, { ...said, landZoneId } satisfies OutMsg);
        audienceLive = heardBy.map((c) => compactAddress(c.address)).sort();
      } else broadcast(currentRoomId, said);
      if (chatToAnswer) chatToAnswer.said = true;
      hall.stirred(address);
      if (hadTyping) {
        broadcastPresenceStateDelta(currentRoomId, [conn]);
      }
      logGameplayEvent(conn.sessionId, address, currentRoomId, ANALYTICS_EVENT_KINDS.chat, {
        text,
        at: now,
        displayName: conn.displayName,
        audienceLive,
        ...(landZoneId ? { landZoneId } : {}),
        ...(typedOriginal
          ? { textOriginal: typedOriginal }
          : censored.wasFiltered && censored.original
            ? { textOriginal: censored.original }
            : {}),
      });
      recordChatMessageSent(address, achievementUnlockHandler(ws));
      return;
    }

    if (msg.type === "wave") {
      if (conn.tutorialSuppressSocial || conn.adminInvisible) return;
      const me = compactAddress(address);
      const them = compactAddress(String(msg.toAddress ?? ""));
      const to = [...roomOf(currentRoomId).values()].find((c) => compactAddress(c.address) === them);
      if (!to || to === conn || to.streamObserver || to.adminInvisible || to.tutorialSuppressSocial) return;
      if (hasBlocked(address, to.address)) return;
      const now = Date.now();
      if (msg.noMore === true) return waves.noMore(me, them, now);
      if (isChannelMuted(me)) {
        wsSafeSend(ws, { type: "error", code: "channel_muted" } satisfies OutMsg);
        return;
      }
      if (isWildsRoomId(currentRoomId) || isOverspaceRoomId(currentRoomId)) return;
      const how = waves.wave(me, them, now);
      if (how === "soon") {
        wsSafeSend(ws, { type: "error", code: "wave_soon" } satisfies OutMsg);
        return;
      }
      broadcast(currentRoomId, {
        type: "wave",
        fromAddress: address,
        ...(how !== "aside" && { toAddress: to.address }),
        back: how === "back",
      });
      logGameplayEvent(conn.sessionId, address, currentRoomId, "wave", { toAddress: them, back: how === "back" });
      return;
    }

    if (msg.type === "whisper") {
      const now = Date.now();
      // Whispers share the public-chat rate limit so they cannot be used to bypass it.
      const waitMs = takeChatTurn(address, now);
      if (waitMs > 0) {
        if (!chatToAnswer) return sayLater(raw, waitMs, currentRoomId);
        chatToAnswer.waitMs = waitMs;
        return;
      }
      mayWait = false;
      // Guests have no durable wallet identity, so they cannot whisper or be whispered.
      if (address.startsWith("guest:")) {
        wsSafeSend(ws, { type: "error", code: "whisper_guest" } satisfies OutMsg);
        return;
      }
      if (isChannelMuted(compactAddress(address))) {
        wsSafeSend(ws, { type: "error", code: "channel_muted" } satisfies OutMsg);
        return;
      }
      let text = String(msg.text ?? "").slice(0, CHAT_MAX);
      text = text.replace(/[\u0000-\u001F\u007F]/g, "").trim();
      if (!text) return;

      // Resolve the target wallet: explicit reply target, explicit address (right-click),
      // or a custom username (`/w name` only resolves globally-unique custom usernames).
      let targetAddress: string | null = null;
      const wReply = (msg as { reply?: unknown }).reply === true;
      const wToAddress = (msg as { toAddress?: unknown }).toAddress;
      const wToName = (msg as { toName?: unknown }).toName;
      if (wReply) {
        targetAddress = conn.lastWhisperPartner ?? null;
        if (!targetAddress) {
          wsSafeSend(ws, {
            type: "error",
            code: "whisper_no_reply_target",
          } satisfies OutMsg);
          return;
        }
      } else if (typeof wToAddress === "string" && wToAddress.trim()) {
        targetAddress = compactAddress(wToAddress);
      } else if (typeof wToName === "string" && wToName.trim()) {
        targetAddress = findWalletByCustomUsername(wToName);
        if (!targetAddress) {
          wsSafeSend(ws, {
            type: "error",
            code: "whisper_no_target",
          } satisfies OutMsg);
          return;
        }
      }
      if (!targetAddress) return;

      if (targetAddress === compactAddress(address)) {
        wsSafeSend(ws, { type: "error", code: "whisper_self" } satisfies OutMsg);
        return;
      }
      // Online-only, wallet players only: the target must be currently connected.
      const targetConn = targetAddress.startsWith("guest:")
        ? null
        : findConnByWallet(targetAddress);
      if (!targetConn) {
        wsSafeSend(ws, { type: "error", code: "whisper_offline" } satisfies OutMsg);
        return;
      }
      // Their answer would never arrive, and that would tell them.
      if (hasBlocked(address, targetConn.address)) {
        wsSafeSend(ws, { type: "error", code: "whisper_blocked" } satisfies OutMsg);
        return;
      }

      const censored = censorChat(text);
      if (isEmptyAfterCensor(censored.censored)) {
        wsSafeSend(ws, {
          type: "error",
          code: "chat_blocked_profanity",
        } satisfies OutMsg);
        return;
      }
      text = censored.censored;

      const senderAddress = compactAddress(address);
      const senderName = conn.displayName;
      const recipientName = targetConn.displayName;

      // Track partners on both sides so `/r` can reply in either direction.
      conn.lastWhisperPartner = targetAddress;
      // Somebody who blocked the sender gets nothing. For the sender it is as if they did not react.
      if (!hasBlocked(targetConn.address, address)) {
        targetConn.lastWhisperPartner = senderAddress;
        // Recipient sees an incoming whisper (partner = sender).
        wsSafeSend(targetConn.ws, {
          type: "whisper",
          direction: "in",
          partnerAddress: senderAddress,
          partnerName: senderName,
          text,
          at: now,
        } satisfies OutMsg);
      }
      // Sender sees an echo of what they sent (partner = recipient).
      wsSafeSend(ws, {
        type: "whisper",
        direction: "out",
        partnerAddress: targetAddress,
        partnerName: recipientName,
        text,
        at: now,
      } satisfies OutMsg);
      if (chatToAnswer) chatToAnswer.said = true;

      logGameplayEvent(
        conn.sessionId,
        senderAddress,
        currentRoomId,
        ANALYTICS_EVENT_KINDS.whisper,
        {
          text,
          at: now,
          fromName: senderName,
          toAddress: targetAddress,
          toName: recipientName,
          ...(censored.wasFiltered && censored.original
            ? { textOriginal: censored.original }
            : {}),
        }
      );
      if (
        isBetweenUsEligibleWhisper({
          senderAddress: senderAddress,
          targetAddress,
        })
      ) {
        fireAchievementEvent(
          address,
          "between_us",
          achievementUnlockHandler(ws)
        );
      }
      return;
    }

    if (
      msg.type === "miningChallengeSelfOpen" ||
      msg.type === "miningChallengeSelfClear"
    ) {
      const action = msg.type === "miningChallengeSelfOpen" ? "open" : "clear";
      const result =
        action === "open"
          ? openMiningChallengeForSelf({ actor: address })
          : clearMiningChallengeForSelf({ actor: address });
      wsSafeSend(ws, {
        type: "miningChallengeSelfResult",
        ok: result.ok,
        action,
        ...(!result.ok ? { reason: result.error } : {}),
      } satisfies OutMsg);
      return;
    }

    if (msg.type === "miningChallengeVerify") {
      const token = String((msg as { token?: unknown }).token ?? "");
      const result = await passMiningChallenge({
        wallet: address,
        token,
        ip: conn.clientIp ?? null,
      });
      wsSafeSend(ws, {
        type: "miningChallengeResult",
        ok: result.ok,
        ...(!result.ok ? { reason: result.error } : {}),
      } satisfies OutMsg);
      return;
    }

    if (msg.type === "claimBlock") {
      wsSafeSend(ws, {
          type: "blockClaimResult",
          ok: false,
          reason: "Claim protocol updated. Please refresh the page.",
        } satisfies OutMsg);
      return;
    }

    if (msg.type === "beginBlockClaim") {
      const now = Date.now();
      trimSpentBlockClaimIds(now);

      const claimDenied = blockClaimAccessDeniedReason(address);
      if (claimDenied) {
        wsSafeSend(ws, {
            type: "blockClaimResult",
            ok: false,
            recoverable: claimDenied !== BLOCK_CLAIM_MSG_GUEST,
            reason: claimDenied,
          } satisfies OutMsg);
        return;
      }

      if (now - conn.lastBlockClaimBeginAt < RATE_BEGIN_BLOCK_CLAIM_MS) {
        wsSafeSend(ws, {
            type: "blockClaimResult",
            ok: false,
            recoverable: true,
            reason: "Wait a moment before starting another claim.",
          } satisfies OutMsg);
        return;
      }

      const tx = Number(msg.x);
      const tz = Number(msg.z);
      if (!Number.isFinite(tx) || !Number.isFinite(tz)) {
        wsSafeSend(ws, {
            type: "blockClaimResult",
            ok: false,
            reason: "Invalid block coordinates.",
          } satisfies OutMsg);
        return;
      }

      const tile = snapToTile(tx, tz);

      if (
        !isOrthogonallyAdjacentToTileNow(
          conn,
          currentRoomId,
          tile.x,
          tile.z,
          now
        )
      ) {
        wsSafeSend(ws, {
            type: "blockClaimResult",
            ok: false,
            reason:
              "Stand on a tile directly beside the block (edge, not diagonal) to start a claim.",
          } satisfies OutMsg);
        return;
      }

      const placed = placedMap(currentRoomId);
      const tyRaw = Number((msg as { y?: unknown }).y);
      const tileY = Number.isFinite(tyRaw)
        ? Math.max(0, Math.min(STACK_MAX_LEVEL, Math.floor(tyRaw)))
        : 0;
      const atLevel = getPlacedAtLevel(placed, tile.x, tile.z, tileY);
      if (!atLevel) {
        wsSafeSend(ws, {
            type: "blockClaimResult",
            ok: false,
            reason: "This block cannot be claimed.",
          } satisfies OutMsg);
        return;
      }
      const { props } = atLevel;
      const gold = goldRooms?.claim(normalizeRoomId(currentRoomId), atLevel.key, address, conn.clientIp ?? null);
      if (gold?.gold && "no" in gold) {
        wsSafeSend(ws, { type: "blockClaimResult", ok: false, reason: gold.no } satisfies OutMsg);
        return;
      }
      if (!gold?.gold && !props.claimable) {
        wsSafeSend(ws, {
            type: "blockClaimResult",
            ok: false,
            reason: "This block cannot be claimed.",
          } satisfies OutMsg);
        return;
      }
      if (!gold?.gold && !props.active) {
        recordMineCooldownAttempt(address, achievementUnlockHandler(ws));
        wsSafeSend(ws, {
            type: "blockClaimResult",
            ok: false,
            reason: "This block is on cooldown.",
          } satisfies OutMsg);
        return;
      }

      // Gold rooms are paid for by the one who gifts them, not out of the daily allowance.
      if (!gold?.gold && isDailyEarnGatedBlockClaimRoom(currentRoomId)) {
        const earnPeek = peekDailyEarnRemaining({
          wallet: address,
          achievementPoints: totalPointsForWallet(address),
          nowMs: now,
        });
        if (!canBeginClaimableBlockEarn(earnPeek.remainingLuna)) {
          sendDailyEarnAllowanceExhausted(ws, { x: tile.x, z: tile.z });
          return;
        }
      }

      const rk = blockClaimResKey(currentRoomId, tile.x, tile.z, tileY);
      const res = blockClaimReservation.get(rk);
      if (res && res.until > now && res.address !== address) {
        wsSafeSend(ws, {
            type: "blockClaimResult",
            ok: false,
            reason: "Another player is already claiming this block.",
          } satisfies OutMsg);
        return;
      }

      if (conn.pendingBlockClaimId) {
        releaseBlockClaimSession(conn.pendingBlockClaimId);
      }

      const tutorialMine =
        isTutorialRuntimeRoomId(currentRoomId) ||
        isTutorialStagingRoomId(currentRoomId);
      const beginGate = considerGameplayBegin({
        wallet: address,
        ip: conn.clientIp ?? null,
        now,
        tutorial: tutorialMine,
      });
      if (!beginGate.accepted) {
        wsSafeSend(ws, {
          type: "blockClaimResult",
          ok: false,
          recoverable: true,
          reason: beginGate.denial,
        } satisfies OutMsg);
        return;
      }

      conn.lastBlockClaimBeginAt = now;

      const claimId = newBlockClaimId();
      const completeBy = now + BLOCK_CLAIM_SESSION_MS;

      const rawCi = (msg as { claimIntent?: unknown }).claimIntent;
      let claimIntent: string | undefined;
      if (typeof rawCi === "string") {
        const t = rawCi
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9_]/g, "")
          .slice(0, 48);
        if (t) claimIntent = t;
      }

      const holdMs =
        claimIntent && BLOCK_CLAIM_CONTEXT_MENU_MINE_INTENTS.has(claimIntent)
          ? Math.round(BLOCK_CLAIM_HOLD_MS * 1.5)
          : BLOCK_CLAIM_HOLD_MS;

      blockClaimSessions.set(claimId, {
        address,
        roomId: currentRoomId,
        tileX: tile.x,
        tileZ: tile.z,
        tileY,
        startedAt: now,
        completeBy,
        holdMsRequired: holdMs,
        accumAdjacentMs: 0,
        lastSampleAt: 0,
        ...(claimIntent ? { claimIntent } : {}),
      });
      blockClaimReservation.set(rk, {
        claimId,
        address,
        until: completeBy,
      });
      conn.pendingBlockClaimId = claimId;

      logGameplayEvent(
        conn.sessionId,
        address,
        currentRoomId,
        ANALYTICS_EVENT_KINDS.beginBlockClaim,
        {
          x: tile.x,
          z: tile.z,
          y: tileY,
          claimId,
          ...(claimIntent ? { claimIntent } : {}),
        }
      );

      wsSafeSend(ws, {
        type: "blockClaimOffered",
        claimId,
        x: tile.x,
        z: tile.z,
        ...(tileY !== 0 ? { y: tileY } : {}),
        holdMs,
        completeBy,
      } satisfies OutMsg);
      return;
    }

    if (msg.type === "blockClaimTick") {
      const now = Date.now();
      if (now - conn.lastBlockClaimTickAt < RATE_BLOCK_CLAIM_TICK_MS) {
        return;
      }
      conn.lastBlockClaimTickAt = now;

      const claimId = String(msg.claimId ?? "");
      if (!claimId) return;

      const s = blockClaimSessions.get(claimId);
      if (
        !s ||
        s.address !== address ||
        s.roomId !== currentRoomId ||
        now > s.completeBy
      ) {
        return;
      }

      const adjacent = isOrthogonallyAdjacentToTileNow(
        conn,
        currentRoomId,
        s.tileX,
        s.tileZ,
        now
      );
      if (!adjacent) {
        s.accumAdjacentMs = 0;
        s.lastSampleAt = now;
        return;
      }

      if (s.lastSampleAt === 0) {
        s.lastSampleAt = now;
        return;
      }

      const dt = now - s.lastSampleAt;
      if (dt > CLAIM_ACCUM_GAP_BREAK_MS) {
        s.accumAdjacentMs = 0;
      } else {
        const add = Math.min(dt, CLAIM_ACCUM_DT_CAP_MS);
        s.accumAdjacentMs += add;
      }
      s.lastSampleAt = now;
      return;
    }

    if (msg.type === "completeBlockClaim") {
      const claimId = String(msg.claimId ?? "");
      const now = Date.now();

      const claimDenied = blockClaimAccessDeniedReason(address);
      if (claimDenied) {
        if (
          claimDenied === BLOCK_CLAIM_MSG_MINING_CHALLENGE &&
          conn.pendingBlockClaimId
        ) {
          releaseBlockClaimSession(conn.pendingBlockClaimId);
          conn.pendingBlockClaimId = null;
        }
        wsSafeSend(ws, {
            type: "blockClaimResult",
            ok: false,
            recoverable: claimDenied !== BLOCK_CLAIM_MSG_GUEST,
            reason: claimDenied,
          } satisfies OutMsg);
        return;
      }

      if (now - conn.lastBlockClaimCompleteAttemptAt < RATE_COMPLETE_BLOCK_CLAIM_MS) {
        wsSafeSend(ws, {
            type: "blockClaimResult",
            ok: false,
            recoverable: true,
            reason: "Wait a moment before completing the claim.",
          } satisfies OutMsg);
        return;
      }

      if (!claimId) {
        wsSafeSend(ws, {
            type: "blockClaimResult",
            ok: false,
            reason: "Missing claim id.",
          } satisfies OutMsg);
        return;
      }

      conn.lastBlockClaimCompleteAttemptAt = now;

      if (spentBlockClaimIds.has(claimId)) {
        wsSafeSend(ws, {
            type: "blockClaimResult",
            ok: false,
            reason: "This claim was already used.",
          } satisfies OutMsg);
        return;
      }

      const s = blockClaimSessions.get(claimId);
      if (!s || s.address !== address || s.roomId !== currentRoomId) {
        wsSafeSend(ws, {
            type: "blockClaimResult",
            ok: false,
            reason: "Unknown or expired claim.",
          } satisfies OutMsg);
        return;
      }

      if (now > s.completeBy) {
        releaseBlockClaimSession(claimId);
        wsSafeSend(ws, {
            type: "blockClaimResult",
            ok: false,
            reason: "Claim session expired. Try again.",
          } satisfies OutMsg);
        return;
      }

      if (s.accumAdjacentMs < s.holdMsRequired) {
        wsSafeSend(ws, {
            type: "blockClaimResult",
            ok: false,
            recoverable: true,
            reason: "Keep standing beside the block until the bar is full.",
          } satisfies OutMsg);
        return;
      }

      if (
        !isOrthogonallyAdjacentToTileNow(
          conn,
          currentRoomId,
          s.tileX,
          s.tileZ,
          now
        )
      ) {
        wsSafeSend(ws, {
            type: "blockClaimResult",
            ok: false,
            recoverable: true,
            reason:
              "You must still be directly beside the block when completing the claim.",
          } satisfies OutMsg);
        return;
      }

      const placed = placedMap(currentRoomId);
      const atComplete = getPlacedAtLevel(placed, s.tileX, s.tileZ, s.tileY);
      if (!atComplete) {
        releaseBlockClaimSession(claimId);
        wsSafeSend(ws, {
            type: "blockClaimResult",
            ok: false,
            reason: "This block is no longer available.",
          } satisfies OutMsg);
        return;
      }
      const k = atComplete.key;
      const props = atComplete.props;
      const goldRoomId = normalizeRoomId(currentRoomId);
      if (goldRooms?.claim(goldRoomId, k, address, conn.clientIp ?? null).gold) {
        await completeGoldClaim(ws, conn, currentRoomId, claimId, k, s);
        return;
      }
      if (!props.claimable || !props.active) {
        releaseBlockClaimSession(claimId);
        wsSafeSend(ws, {
            type: "blockClaimResult",
            ok: false,
            reason: "This block is no longer available.",
          } satisfies OutMsg);
        return;
      }

      const rk = blockClaimResKey(currentRoomId, s.tileX, s.tileZ, s.tileY);
      const res = blockClaimReservation.get(rk);
      if (!res || res.claimId !== claimId || res.address !== address) {
        releaseBlockClaimSession(claimId);
        wsSafeSend(ws, {
            type: "blockClaimResult",
            ok: false,
            reason: "Claim reservation no longer matches this block.",
          } satisfies OutMsg);
        return;
      }

      let payoutHasFunds = false;
      const tutorialMine =
        (isTutorialRuntimeRoomId(currentRoomId) ||
          isTutorialStagingRoomId(currentRoomId));
      if (tutorialMine) {
        const tw = tutorialWelcomeForAddress(
          address,
          currentRoomId,
          conn.sessionNimiqPay === true,
          conn.tutorialViaTeleporter
        );
        const tutorialClaim = tutorialTryFinalizeMineClaim({
          roomId: currentRoomId,
          wallet: address,
          tileKey: k,
          props,
          sandboxMode: tw?.mode === "sandbox",
          listMineSlots: () => listTutorialMineSlotTileKeys(currentRoomId),
        });
        if (!tutorialClaim.ok) {
          releaseBlockClaimSession(claimId);
          const reason =
            tutorialClaim.reason === "wrong_slot"
              ? "Click and hold your glowing block."
              : tutorialClaim.reason === "already_claimed"
                ? "You already mined your tutorial block."
                : tutorialClaim.reason === "sandbox"
                  ? "This block is not available."
                  : "This block is not available.";
          wsSafeSend(ws, {
            type: "blockClaimResult",
            ok: false,
            reason,
            x: s.tileX,
            z: s.tileZ,
          } satisfies OutMsg);
          return;
        }
        noteSpentBlockClaimId(tutorialClaim.claimId, now);
        releaseBlockClaimSession(claimId);
        updatePlacedProps(currentRoomId, k, props, {
          active: false,
          lastClaimedAt: now,
          claimedBy: address,
        });
        const tile = obstacleTileFromPlaced(currentRoomId, k);
        if (tile) {
          broadcast(currentRoomId, {
            type: "obstaclesDelta",
            roomId: currentRoomId,
            add: [tile],
            remove: [],
          });
        }
        logGameplayEvent(conn.sessionId, address, currentRoomId, "claim_block", {
          x: s.tileX,
          z: s.tileZ,
          y: s.tileY,
          claimId: tutorialClaim.claimId,
          amountLuna: tutorialClaim.rewardLuna.toString(),
          tutorial: true,
        });
        if (tutorialClaim.rewardLuna > 0n) {
          enqueueBlockClaimPayIntent({
            claimId: tutorialClaim.claimId,
            recipientAddress: address,
            amountLuna: tutorialClaim.rewardLuna,
            roomId: currentRoomId,
            tileKey: k,
            priority: true,
          });
        }
        wsSafeSend(ws, {
          type: "blockClaimResult",
          ok: true,
          x: s.tileX,
          z: s.tileZ,
          y: s.tileY,
          amountNim: (Number(tutorialClaim.rewardLuna) / 100_000).toFixed(4),
          tutorialMineComplete: true,
        } satisfies OutMsg);
        scheduleRoomSave(currentRoomId, "tutorialClaim");
        return;
      }
      if (isPayoutSenderConfigured()) {
        try {
          const peek = peekPayoutBalanceCacheLuna();
          if (NIM_CLAIM_BALANCE_PEEK_MAX_MS > 0 && peek !== null) {
            payoutHasFunds = peek.luna >= CLAIM_REWARD_MIN_LUNA;
          } else {
            const payoutBalanceLuna = await getPayoutWalletBalanceLuna();
            payoutHasFunds = payoutBalanceLuna >= CLAIM_REWARD_MIN_LUNA;
          }
        } catch (err) {
          console.error("[claimBlock] Failed to check payout wallet balance:", err);
        }
      }
      if (!payoutHasFunds && tutorialBypassBalancePeek(currentRoomId, address)) {
        payoutHasFunds = true;
      }
      if (!payoutHasFunds) {
        releaseBlockClaimSession(claimId);
        wsSafeSend(ws, {
            type: "blockClaimResult",
            ok: false,
            reason: "Nothing here :(",
            x: s.tileX,
            z: s.tileZ,
          } satisfies OutMsg);
        return;
      }

      if (isDailyEarnGatedBlockClaimRoom(currentRoomId)) {
        const earnPeek = peekDailyEarnRemaining({
          wallet: address,
          achievementPoints: totalPointsForWallet(address),
          nowMs: now,
        });
        if (!canBeginClaimableBlockEarn(earnPeek.remainingLuna)) {
          releaseBlockClaimSession(claimId);
          sendDailyEarnAllowanceExhausted(ws, { x: s.tileX, z: s.tileZ });
          return;
        }
      }

      noteSpentBlockClaimId(claimId, now);
      releaseBlockClaimSession(claimId);

      const claim = finalizeClaimableBlockReward(
        currentRoomId,
        k,
        props,
        address,
        now,
        conn.sessionId,
        claimId
      );
      const earnExtras: {
        dailyEarnAllowanceBound?: boolean;
        dailyEarnAllowanceExhausted?: boolean;
        dailyEarnRemainingNim?: string;
        dailyEarnCeilingNim?: string;
      } = {};
      if (claim.allowanceBound) {
        earnExtras.dailyEarnAllowanceBound = true;
      }
      if (
        claim.ceilingLuna !== null &&
        claim.remainingAfterLuna !== null
      ) {
        if (claim.remainingAfterLuna <= 0n) earnExtras.dailyEarnAllowanceExhausted = true;
        earnExtras.dailyEarnRemainingNim = formatDailyEarnNimLabel(
          claim.remainingAfterLuna
        );
        earnExtras.dailyEarnCeilingNim = formatDailyEarnNimLabel(
          claim.ceilingLuna
        );
      }
      wsSafeSend(ws, {
          type: "blockClaimResult",
          ok: true,
          x: s.tileX,
          z: s.tileZ,
          y: s.tileY,
          amountNim: (Number(claim.rewardLuna) / 100_000).toFixed(4),
          ...earnExtras,
        } satisfies OutMsg);
      if (!conn.adminInvisible) {
        broadcast(
          currentRoomId,
          { type: "mineBurst", x: s.tileX, z: s.tileZ, y: s.tileY, minerAddress: address },
          address
        );
      }
      recordBlockMined(address, achievementUnlockHandler(ws));
      if (isJackpot(claim.rewardLuna)) {
        // An invisible admin mines unseen: nobody watched that.
        const witnesses = conn.adminInvisible
          ? []
          : [...(rooms.get(currentRoomId)?.values() ?? [])]
              .filter((c) => !c.streamObserver && !c.adminInvisible)
              .map((c) => c.address);
        recordJackpot(address, witnesses, deliverAchievementUnlocksForWallet);
      }
      if (s.claimIntent === "direct_adjacent_click") {
        recordImpatientMiner(address, achievementUnlockHandler(ws));
      }
      scheduleRoomSave(currentRoomId, "claim");
      return;
    }

    if (msg.type === "placeDie") {
      if (!canPlaceBlocksInRoom(currentRoomId, address)) return;
      if (!takeEditTurn(conn, Date.now())) return;
      const tile = snapToTile(Number(msg.x), Number(msg.z));
      if (!Number.isFinite(tile.x) || !Number.isFinite(tile.z)) return;
      if (!withinBlockActionRangeNow(conn, currentRoomId, tile.x, tile.z)) return;
      if (placeDieAt(conn, currentRoomId, address, tile.x, tile.z) === "limit") {
        wsSafeSend(ws, { type: "error", code: "dice_limit" });
      }
      return;
    }

    if (msg.type === "placeSignboard") {
      if (!canPlaceBlocksInRoom(currentRoomId, address)) {
        return;
      }
      // Anyone can place a signboard/signpost
      const now = Date.now();
      if (!takeEditTurn(conn, now)) return;
      const tx = Number(msg.x);
      const tz = Number(msg.z);
      const message = String(msg.message ?? "").trim();
      if (!Number.isFinite(tx) || !Number.isFinite(tz)) return;
      if (!message || message.length > SIGNBOARD_MESSAGE_MAX_LEN) {
        wsSafeSend(ws, { type: "error", code: "invalid_message" });
        return;
      }
      const tile = snapToTile(tx, tz);
      const k = tileKey(tile.x, tile.z);
      
      // Check if within build range
      if (!withinBlockActionRangeNow(conn, currentRoomId, tile.x, tile.z)) {
        wsSafeSend(ws, {
          type: "chat",
          from: "System",
          fromAddress: "",
          text: "Too far! You can only place signboards within your build range.",
          at: Date.now(),
        });
        return;
      }
      
      if (!isWalkableForRoom(currentRoomId, tile.x, tile.z)) return;
      const placed = placedMap(currentRoomId);
      if (placed.has(k) || getPlacedAtLevel(placed, tile.x, tile.z, 0)?.props.die) return;
      
      // Check if signboard already exists at this location
      const existing = getSignboardAt(currentRoomId, tile.x, tile.z);
      if (existing) {
        wsSafeSend(ws, { type: "error", code: "signboard_exists" });
        return;
      }
      
      // Create the signboard
      const signboard = createSignboard(currentRoomId, tile.x, tile.z, message, address);
      recordSignpostPlaced(address, message, achievementUnlockHandler(ws));
      
      // Place a passable half-height block as the signboard visual
      placed.set(k, {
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
        colorRgb: BLOCK_COLOR_SIGNPOST_RGB,
      });
      const deltaTile = obstacleTileFromPlaced(currentRoomId, k);
      broadcast(currentRoomId, {
        type: "obstaclesDelta",
        roomId: currentRoomId,
        add: deltaTile ? [deltaTile] : [],
        remove: [],
      });
      broadcast(currentRoomId, {
        type: "signboards",
        roomId: currentRoomId,
        signboards: getSignboardsForRoom(currentRoomId).map((s) => ({
          id: s.id,
          x: s.x,
          z: s.z,
          message: s.message,
          createdBy: s.createdBy,
          createdAt: s.createdAt,
        })),
      });
      scheduleRoomSave(currentRoomId, "signboard");
      logGameplayEvent(conn.sessionId, address, currentRoomId, "place_signboard", {
        x: tile.x,
        z: tile.z,
        signboardId: signboard.id,
      });
      return;
    }

    if (msg.type === "placeBillboard") {
      if (!canPlaceBlocksInRoom(currentRoomId, address)) {
        return;
      }
      if (!isAdmin(address)) {
        wsSafeSend(ws, { type: "error", code: "billboard_admin_only" });
        return;
      }
      const now = Date.now();
      if (!takeEditTurn(conn, now)) return;
      const tx = Number(msg.x);
      const tz = Number(msg.z);
      if (!Number.isFinite(tx) || !Number.isFinite(tz)) return;
      const tile = snapToTile(tx, tz);
      const orientRaw = String(msg.orientation ?? "horizontal").toLowerCase();
      const orientation: BillboardOrientation =
        orientRaw === "vertical" ? "vertical" : "horizontal";
      if (
        BILLBOARD_VERTICAL_PLACEMENT_TEMP_DISABLED &&
        orientation === "vertical"
      ) {
        wsSafeSend(ws, { type: "error", code: "billboard_vertical_disabled" });
        return;
      }
      /** Placement UI no longer sends yaw; keep 0 for a predictable default footprint axis. */
      const yawSteps = 0;
      const rawMsg = msg as Record<string, unknown>;
      const liveChart = parseBillboardLiveChartFromMessage(rawMsg);
      const rotationSetId = String(rawMsg.rotationSetId ?? "").trim();
      const patronsBoard = rawMsg.kind === "patrons";
      const gameId = rawMsg.kind === "game" ? String(rawMsg.gameId ?? "") : null;
      if (gameId !== null && !communityGames.behindBanner(gameId)) return;
      let advertIds: string[] = [];
      let slides: string[] = [];
      let intervalMs: number;
      let visitName: string;
      let visitUrl: string;
      let miniappTargetUrl: string | undefined;
      let rotationMeta:
        | {
            rotationSetId: string;
            rotationRevision: number;
            slideDurationsMs: number[];
            slideVisitNames: string[];
            slideVisitUrls: string[];
            slideMiniappTargetUrls: string[];
            slideCampaignIds: string[];
            advertIds: string[];
            billboardKind: "rotation_set";
          }
        | undefined;

      if (patronsBoard) {
        slides = [PATRONS_BOARD_SLIDE];
        intervalMs = 60_000;
        visitName = "";
        visitUrl = "";
      } else if (gameId !== null) {
        slides = [GAME_BANNER_SLIDE];
        intervalMs = 60_000;
        visitName = "";
        visitUrl = "";
      } else if (rotationSetId) {
        if (!getRotationSetById(rotationSetId)) {
          wsSafeSend(ws, { type: "error", code: "invalid_rotation_set" });
          return;
        }
        const compiled = compileRotationSet(rotationSetId);
        if (!compiled) {
          wsSafeSend(ws, { type: "error", code: "invalid_rotation_set" });
          return;
        }
        slides = compiled.slides;
        advertIds = compiled.advertIds;
        intervalMs = compiled.intervalMs;
        visitName = compiled.visitName;
        visitUrl = compiled.visitUrl;
        miniappTargetUrl = compiled.miniappTargetUrl;
        rotationMeta = {
          rotationSetId: compiled.setId,
          rotationRevision: compiled.revision,
          slideDurationsMs: compiled.slideDurationsMs,
          slideVisitNames: compiled.slideVisitNames,
          slideVisitUrls: compiled.slideVisitUrls,
          slideMiniappTargetUrls: compiled.slideMiniappTargetUrls,
          slideCampaignIds: compiled.slideCampaignIds,
          advertIds: compiled.advertIds,
          billboardKind: "rotation_set",
        };
      } else if (liveChart) {
        slides = [BILLBOARD_LIVE_CHART_PLACEHOLDER_SLIDE];
        intervalMs = 60_000;
        visitName = "NIM (CoinGecko)";
        visitUrl = "https://www.coingecko.com/en/coins/nimiq-2";
      } else {
        const parsed = parseBillboardAdvertIdsFromMessage(rawMsg);
        if (!parsed) {
          wsSafeSend(ws, { type: "error", code: "invalid_billboard_advert" });
          return;
        }
        advertIds = parsed;
        if (!validateAdvertRotationVisitHttps(advertIds)) {
          wsSafeSend(ws, { type: "error", code: "invalid_billboard_visit_url" });
          return;
        }
        const built = buildBillboardSlidesFromAdvertIds(advertIds);
        if (!built || built.length === 0) {
          wsSafeSend(ws, { type: "error", code: "invalid_billboard_url" });
          return;
        }
        slides = built;
        let intervalFrom = Math.floor(Number(rawMsg.intervalMs));
        if (!Number.isFinite(intervalFrom)) intervalFrom = 8000;
        intervalMs = Math.max(1000, Math.min(300_000, intervalFrom));
        const first = getBillboardAdvertById(advertIds[0]!);
        visitName = String(first?.name ?? "").trim() || "Advertiser";
        visitUrl = String(first?.visitUrl ?? "").trim();
        miniappTargetUrl =
          String(first?.miniappTargetUrl ?? "").trim() || undefined;
      }

      const footprintProbe: Billboard = {
        id: "_place_probe",
        roomId: currentRoomId,
        anchorX: tile.x,
        anchorZ: tile.z,
        orientation,
        yawSteps,
        slides: ["/"],
        intervalMs: 8000,
        visitName: "",
        visitUrl: "",
        createdBy: "",
        createdAt: 0,
        updatedAt: 0,
      };
      const footTiles = footprintTileCoords(footprintProbe);
      if (
        normalizeRoomId(currentRoomId) === HUB_ROOM_ID &&
        footTiles.some((t) => isHubSpawnSafeZone(t.x, t.z))
      ) {
        return;
      }
      const placed = placedMap(currentRoomId);
      for (const { x: fx, z: fz } of footTiles) {
        if (!withinBlockActionRangeNow(conn, currentRoomId, fx, fz)) {
          wsSafeSend(ws, {
            type: "chat",
            from: "System",
            fromAddress: "",
            text: "Too far! Place billboards within your build range.",
            at: Date.now(),
          });
          return;
        }
        if (!isWalkableForRoom(currentRoomId, fx, fz)) return;
        if (getPlacedAtLevel(placed, fx, fz, 0)) return;
        if (getSignboardAt(currentRoomId, fx, fz)) return;
        if (getBillboardAtTile(currentRoomId, fx, fz)) return;
      }
      if (
        hasBillboardFootprintConflict(
          currentRoomId,
          tile.x,
          tile.z,
          orientation,
          undefined,
          yawSteps
        )
      ) {
        wsSafeSend(ws, { type: "error", code: "billboard_footprint_blocked" });
        return;
      }
      for (const c of room.values()) {
        if (footTiles.some((t) => standsOrWalksTo(c, t))) return;
      }

      const billboard = createBillboard(
        currentRoomId,
        tile.x,
        tile.z,
        orientation,
        yawSteps,
        slides,
        intervalMs,
        address,
        rotationMeta
          ? {
              advertId: rotationMeta.advertIds[0],
              advertIds: rotationMeta.advertIds,
              visitName,
              visitUrl,
              miniappTargetUrl,
              slideshowEpochMs: now,
              rotationSetId: rotationMeta.rotationSetId,
              rotationRevision: rotationMeta.rotationRevision,
              slideDurationsMs: rotationMeta.slideDurationsMs,
              slideVisitNames: rotationMeta.slideVisitNames,
              slideVisitUrls: rotationMeta.slideVisitUrls,
              slideMiniappTargetUrls: rotationMeta.slideMiniappTargetUrls,
              slideCampaignIds: rotationMeta.slideCampaignIds,
              billboardKind: rotationMeta.billboardKind,
            }
          : liveChart
          ? {
              visitName,
              visitUrl,
              slideshowEpochMs: now,
              liveChart,
            }
          : patronsBoard
          ? { visitName, visitUrl, slideshowEpochMs: now, billboardKind: "patrons" }
          : gameId !== null
          ? { visitName, visitUrl, slideshowEpochMs: now, billboardKind: "game", gameId }
          : {
              advertId: advertIds[0],
              advertIds,
              visitName,
              visitUrl,
              miniappTargetUrl,
              slideshowEpochMs: now,
            }
      );
      const addTiles: ObstacleTile[] = [];
      for (const { x: fx, z: fz } of footTiles) {
        const k = blockKey(fx, fz, 0);
        placed.set(k, {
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
          colorRgb: BLOCK_COLOR_BILLBOARD_SLAB_RGB,
        });
        const deltaTile = obstacleTileFromPlaced(currentRoomId, k);
        if (deltaTile) addTiles.push(deltaTile);
      }
      broadcast(currentRoomId, {
        type: "billboards",
        roomId: currentRoomId,
        billboards: getBillboardsForRoom(currentRoomId).map(billboardToWire),
      });
      broadcast(currentRoomId, {
        type: "obstaclesDelta",
        roomId: currentRoomId,
        add: addTiles,
        remove: [],
      });
      scheduleRoomSave(currentRoomId, "billboard");
      if (gameId !== null) communityGames.bannersChanged(currentRoomId);
      logGameplayEvent(conn.sessionId, address, currentRoomId, "place_billboard", {
        anchorX: tile.x,
        anchorZ: tile.z,
        orientation,
        billboardId: billboard.id,
      });
      return;
    }

    if (msg.type === "updateBillboard") {
      if (!canPlaceBlocksInRoom(currentRoomId, address)) {
        return;
      }
      const now = Date.now();
      if (!takeEditTurn(conn, now)) return;
      const billboardId = String(msg.billboardId ?? "").trim();
      if (!billboardId) return;
      const bb = getBillboardById(billboardId);
      if (!bb || normalizeRoomId(bb.roomId) !== normalizeRoomId(currentRoomId)) {
        return;
      }
      if (!canModifyOwnBillboard(bb, address)) {
        wsSafeSend(ws, { type: "error", code: "billboard_forbidden" });
        return;
      }
      if (bb.billboardKind === "patrons") return; // Nothing on it to edit.
      if (bb.billboardKind === "game") {
        const gameId = String(msg.gameId ?? "");
        if (!communityGames.behindBanner(gameId) || !setBannerGame(bb.id, gameId)) return;
        broadcast(currentRoomId, { type: "billboards", roomId: currentRoomId, billboards: getBillboardsForRoom(currentRoomId).map(billboardToWire) });
        communityGames.bannersChanged(currentRoomId);
        return;
      }
      const orientRaw = String(msg.orientation ?? bb.orientation).toLowerCase();
      const orientation: BillboardOrientation =
        orientRaw === "vertical" ? "vertical" : "horizontal";
      if (
        BILLBOARD_VERTICAL_PLACEMENT_TEMP_DISABLED &&
        orientation === "vertical" &&
        bb.orientation !== "vertical"
      ) {
        wsSafeSend(ws, { type: "error", code: "billboard_vertical_disabled" });
        return;
      }
      const yawSteps = Math.max(
        0,
        Math.min(3, Math.floor(Number(msg.yawSteps ?? bb.yawSteps)))
      );
      const rawMsg = msg as Record<string, unknown>;
      const liveChart = parseBillboardLiveChartFromMessage(rawMsg);
      let advertIds: string[] = [];
      let slides: string[] = [];
      let intervalMs: number;
      let visitName: string;
      let visitUrl: string;
      let miniappTargetUrl: string | undefined;

      if (liveChart) {
        slides = [BILLBOARD_LIVE_CHART_PLACEHOLDER_SLIDE];
        intervalMs = 60_000;
        visitName = "NIM (CoinGecko)";
        visitUrl = "https://www.coingecko.com/en/coins/nimiq-2";
      } else {
        const parsed = parseBillboardAdvertIdsFromMessage(rawMsg);
        if (!parsed) {
          wsSafeSend(ws, { type: "error", code: "invalid_billboard_advert" });
          return;
        }
        advertIds = parsed;
        if (!validateAdvertRotationVisitHttps(advertIds)) {
          wsSafeSend(ws, { type: "error", code: "invalid_billboard_visit_url" });
          return;
        }
        const built = buildBillboardSlidesFromAdvertIds(advertIds);
        if (!built || built.length === 0) {
          wsSafeSend(ws, { type: "error", code: "invalid_billboard_url" });
          return;
        }
        slides = built;
        let intervalFrom = Math.floor(Number(rawMsg.intervalMs));
        if (!Number.isFinite(intervalFrom)) intervalFrom = bb.intervalMs;
        intervalMs = Math.max(1000, Math.min(300_000, intervalFrom));
        const first = getBillboardAdvertById(advertIds[0]!);
        visitName = String(first?.name ?? "").trim() || "Advertiser";
        visitUrl = String(first?.visitUrl ?? "").trim();
        miniappTargetUrl =
          String(first?.miniappTargetUrl ?? "").trim() || undefined;
      }

      const liveChartRing = (
        lc: {
          range: string;
          rangeCycle?: boolean;
          cycleIntervalSec?: number;
        }
      ): string =>
        lc.rangeCycle
          ? `live:cycle:${lc.cycleIntervalSec ?? 20}`
          : `live:${lc.range}`;
      const prevRing = bb.liveChart
        ? liveChartRing(bb.liveChart)
        : bb.advertIds?.length
          ? bb.advertIds.join("\0")
          : bb.advertId
            ? bb.advertId
            : "";
      const nextRing = liveChart
        ? liveChartRing(liveChart)
        : advertIds.join("\0");
      const slideshowTicks =
        nextRing !== prevRing ||
        intervalMs !== bb.intervalMs ||
        Boolean(bb.liveChart) !== Boolean(liveChart) ||
        slides.join("\0") !== bb.slides.join("\0");
      const slideshowEpochMs = slideshowTicks
        ? now
        : (bb.slideshowEpochMs ?? bb.createdAt);

      const nextProbe: Billboard = {
        ...bb,
        orientation,
        yawSteps,
        slides: ["/"],
        intervalMs: 8000,
      };
      const oldTiles = footprintTileCoords(bb);
      const newTiles = footprintTileCoords(nextProbe);
      const oldK = new Set(oldTiles.map((t) => `${t.x},${t.z}`));
      const newK = new Set(newTiles.map((t) => `${t.x},${t.z}`));
      const sameFootprint =
        oldK.size === newK.size && [...oldK].every((k) => newK.has(k));

      const placed = placedMap(currentRoomId);

      const footprintOkForPlayers = (tiles: { x: number; z: number }[]): boolean => {
        for (const c of room.values()) {
          if (tiles.some((t) => standsOrWalksTo(c, t))) return false;
        }
        return true;
      };

      if (sameFootprint) {
        for (const { x: px, z: pz } of newTiles) {
          if (!withinBlockActionRangeNow(conn, currentRoomId, px, pz)) {
            wsSafeSend(ws, {
              type: "chat",
              from: "System",
              fromAddress: "",
              text: "Too far! Edit billboards within your build range.",
              at: Date.now(),
            });
            return;
          }
        }
        if (
          hasBillboardFootprintConflict(
            currentRoomId,
            bb.anchorX,
            bb.anchorZ,
            orientation,
            bb.id,
            yawSteps
          )
        ) {
          wsSafeSend(ws, { type: "error", code: "billboard_footprint_blocked" });
          return;
        }
        if (!footprintOkForPlayers(newTiles)) return;
        setBillboardContent(
          billboardId,
          liveChart
            ? {
                orientation,
                yawSteps,
                slides,
                intervalMs,
                slideshowEpochMs,
                visitName,
                visitUrl,
                liveChart,
              }
            : {
                orientation,
                yawSteps,
                slides,
                intervalMs,
                advertId: advertIds[0],
                advertIds,
                slideshowEpochMs,
                visitName,
                visitUrl,
                miniappTargetUrl,
              }
        );
        broadcast(currentRoomId, {
          type: "billboards",
          roomId: currentRoomId,
          billboards: getBillboardsForRoom(currentRoomId).map(billboardToWire),
        });
        scheduleRoomSave(currentRoomId, "billboard");
        logGameplayEvent(conn.sessionId, address, currentRoomId, "update_billboard", {
          billboardId,
          orientation,
          yawSteps,
        });
        return;
      }

      if (
        normalizeRoomId(currentRoomId) === HUB_ROOM_ID &&
        newTiles.some((t) => isHubSpawnSafeZone(t.x, t.z))
      ) {
        return;
      }
      for (const { x: px, z: pz } of newTiles) {
        if (!withinBlockActionRangeNow(conn, currentRoomId, px, pz)) {
          wsSafeSend(ws, {
            type: "chat",
            from: "System",
            fromAddress: "",
            text: "Too far! Edit billboards within your build range.",
            at: Date.now(),
          });
          return;
        }
        if (!isWalkableForRoom(currentRoomId, px, pz)) return;
        if (getSignboardAt(currentRoomId, px, pz)) return;
        const occ = getPlacedAtLevel(placed, px, pz, 0);
        if (occ && !oldK.has(`${px},${pz}`)) return;
        const otherBb = getBillboardAtTile(currentRoomId, px, pz, bb.id);
        if (otherBb) return;
      }
      if (
        hasBillboardFootprintConflict(
          currentRoomId,
          bb.anchorX,
          bb.anchorZ,
          orientation,
          bb.id,
          yawSteps
        )
      ) {
        wsSafeSend(ws, { type: "error", code: "billboard_footprint_blocked" });
        return;
      }
      if (!footprintOkForPlayers(newTiles)) return;

      const removeKeys: string[] = [];
      for (const { x: ox, z: oz } of oldTiles) {
        if (newK.has(`${ox},${oz}`)) continue;
        const fk0 = getFloorLevelPlacedKey(placed, ox, oz);
        if (fk0) {
          placed.delete(fk0);
          removeKeys.push(fk0);
          const bc = blockKey(ox, oz, 0);
          if (bc !== fk0) removeKeys.push(bc);
        }
      }
      const addTiles: ObstacleTile[] = [];
      for (const { x: fx, z: fz } of newTiles) {
        if (oldK.has(`${fx},${fz}`)) continue;
        const k = blockKey(fx, fz, 0);
        placed.set(k, {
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
          colorRgb: BLOCK_COLOR_BILLBOARD_SLAB_RGB,
        });
        const deltaTile = obstacleTileFromPlaced(currentRoomId, k);
        if (deltaTile) addTiles.push(deltaTile);
      }
      setBillboardContent(
        billboardId,
        liveChart
          ? {
              orientation,
              yawSteps,
              slides,
              intervalMs,
              slideshowEpochMs,
              visitName,
              visitUrl,
              liveChart,
            }
          : {
              orientation,
              yawSteps,
              slides,
              intervalMs,
              advertId: advertIds[0],
              advertIds,
              slideshowEpochMs,
              visitName,
              visitUrl,
              miniappTargetUrl,
            }
      );
      const uniqRemove = [...new Set(removeKeys)];
      broadcast(currentRoomId, {
        type: "billboards",
        roomId: currentRoomId,
        billboards: getBillboardsForRoom(currentRoomId).map(billboardToWire),
      });
      broadcast(currentRoomId, {
        type: "obstaclesDelta",
        roomId: currentRoomId,
        add: addTiles,
        remove: uniqRemove,
      });
      scheduleRoomSave(currentRoomId, "billboard");
      logGameplayEvent(conn.sessionId, address, currentRoomId, "update_billboard", {
        billboardId,
        orientation,
        yawSteps,
        footprintChanged: true,
      });
      return;
    }

    if (msg.type === "updateSignboard") {
      const signboardId = String(msg.signboardId ?? "");
      const message = String(msg.message ?? "").trim();
      if (!signboardId || !message || message.length > SIGNBOARD_MESSAGE_MAX_LEN) {
        wsSafeSend(ws, { type: "error", code: "invalid_message" });
        return;
      }
      const sb = getSignboardById(signboardId);
      if (!sb || sb.roomId !== currentRoomId) {
        wsSafeSend(ws, { type: "error", code: "signboard_not_found" });
        return;
      }
      const ownerKey = compactAddress(sb.createdBy);
      const signerKey = compactAddress(address);
      if (!isAdmin(address) && ownerKey !== signerKey) {
        wsSafeSend(ws, { type: "error", code: "not_signboard_owner" });
        return;
      }
      if (!updateSignboard(signboardId, message)) {
        wsSafeSend(ws, { type: "error", code: "signboard_not_found" });
        return;
      }
      broadcast(currentRoomId, {
        type: "signboards",
        roomId: currentRoomId,
        signboards: getSignboardsForRoom(currentRoomId).map((s) => ({
          id: s.id,
          x: s.x,
          z: s.z,
          message: s.message,
          createdBy: s.createdBy,
          createdAt: s.createdAt,
        })),
      });
      logGameplayEvent(conn.sessionId, address, currentRoomId, "update_signboard", {
        signboardId,
      });
      return;
    }

    if (
      msg.type === "placeVoxelText" ||
      msg.type === "updateVoxelText" ||
      msg.type === "removeVoxelText"
    ) {
      const ref = Math.floor(Number(msg.ref)) || 0;
      const id = String(msg.id ?? "");
      const fields = (msg.fields && typeof msg.fields === "object" ? msg.fields : {}) as Record<
        string,
        unknown
      >;
      const actor = voxelTextActorFor(conn, currentRoomId);
      const result: VoxelTextResult = !takeVoxelTextCommandToken(conn)
        ? { ok: false, code: "rate_limited" }
        : msg.type === "placeVoxelText"
          ? placeVoxelText(actor, fields)
          : msg.type === "updateVoxelText"
            ? updateVoxelText(actor, id, fields)
            : deleteVoxelText(actor, id);
      wsSafeSend(ws, {
        type: "voxelTextResult",
        ref,
        ok: result.ok,
        ...(result.ok ? { spec: result.spec } : { code: result.code }),
      } satisfies OutMsg);
      if (!result.ok) {
        if (result.blockedText !== undefined) {
          logGameplayEvent(conn.sessionId, address, currentRoomId, "voxel_text_blocked", {
            text: result.blockedText,
          });
        }
        return;
      }
      const spec = result.spec;
      const removed = msg.type === "removeVoxelText";
      broadcast(currentRoomId, {
        type: "voxelTextDelta",
        roomId: spec.roomId,
        ...(removed ? { remove: [spec.id] } : { upsert: [spec] }),
      });
      if (
        !removed &&
        spec.ownerAddress === compactAddress(address) &&
        (msg.type === "placeVoxelText" || fields.motion !== undefined || fields.fill !== undefined)
      ) {
        recordVoxelText(
          address,
          { placed: msg.type === "placeVoxelText", motion: spec.motion, rainbow: spec.fill === "rainbow" },
          achievementUnlockHandler(ws)
        );
      }
      // Live edits arrive many times a second: log only what changes the words.
      if (msg.type !== "updateVoxelText" || fields.text !== undefined) {
        logGameplayEvent(
          conn.sessionId,
          address,
          currentRoomId,
          removed
            ? "remove_voxel_text"
            : msg.type === "placeVoxelText"
              ? "place_voxel_text"
              : "update_voxel_text",
          {
            voxelTextId: spec.id,
            text: spec.text,
            x: Math.round(spec.x),
            z: Math.round(spec.z),
            ownerAddress: spec.ownerAddress,
          }
        );
      }
      return;
    }

    if (msg.type === "removeSignboard") {
      if (!canPlaceBlocksInRoom(currentRoomId, address)) {
        wsSafeSend(ws, { type: "error", code: "admin_required" });
        return;
      }
      // Admin-only: remove a signboard
      if (!isAdmin(address)) {
        wsSafeSend(ws, { type: "error", code: "admin_required" });
        return;
      }
      const now = Date.now();
      if (!takeEditTurn(conn, now)) return;
      const signboardId = String(msg.signboardId ?? "");
      if (!signboardId) return;
      
      // Find the signboard to get its position
      const signboards = getSignboardsForRoom(currentRoomId);
      const signboard = signboards.find((s) => s.id === signboardId);
      if (!signboard) {
        wsSafeSend(ws, { type: "error", code: "signboard_not_found" });
        return;
      }
      
      // Remove the signboard data
      if (!deleteSignboard(signboardId)) return;
      
      // Remove the obstacle block
      const k = tileKey(signboard.x, signboard.z);
      const placed = placedMap(currentRoomId);
      placed.delete(k);
      broadcast(currentRoomId, {
        type: "obstaclesDelta",
        roomId: currentRoomId,
        add: [],
        remove: [k],
      });
      broadcast(currentRoomId, {
        type: "signboards",
        roomId: currentRoomId,
        signboards: getSignboardsForRoom(currentRoomId).map((s) => ({
          id: s.id,
          x: s.x,
          z: s.z,
          message: s.message,
          createdBy: s.createdBy,
          createdAt: s.createdAt,
        })),
      });
      scheduleRoomSave(currentRoomId, "signboard");
      logGameplayEvent(conn.sessionId, address, currentRoomId, "remove_signboard", {
        signboardId,
      });
      return;
    }
  };
  ws.on("message", (raw) => {
    const started = performance.now();
    messageLabel = "WS message";
    onMessage(raw).catch((err) => console.error(`[rooms] ${messageLabel} failed:`, err));
    if (editSeqToAnswer !== null) {
      wsSafeSend(ws, {
        type: "editDone",
        editSeq: editSeqToAnswer,
        ...(conn.editTooSoon ? { tooSoon: true } : {}),
        ...(conn.undoStep === undefined ? {} : { undoStep: conn.undoStep }),
      });
      editSeqToAnswer = null;
    }
    if (chatToAnswer) {
      const { seq, said, waitMs } = chatToAnswer;
      chatToAnswer = null;
      if (said) lastChatSeqByAddress.set(address, seq);
      wsSafeSend(ws, { type: "chatDone", chatSeq: seq, said, waitMs });
    }
    reportSlowWork(messageLabel, started);
  });

  let left = false;
  const onClose = (o?: { keepPlaySpace?: boolean }): void => {
    if (left) return;
    left = true;
    keepPace(conn, Date.now());
    if (conn.pendingBlockClaimId) {
      releaseBlockClaimSession(conn.pendingBlockClaimId);
    }
    // worldcup: leaving mid-Match forfeits to the opponent (declared the winner immediately).
    if (WORLDCUP_ENABLED && conn.matchId) {
      worldcupHandlePlayerDeparture(address);
      conn.matchId = null;
    }
    // worldcup: leaving during the pre-teleport countdown aborts the pending Match.
    if (WORLDCUP_ENABLED && conn.pendingMatchId) {
      worldcupAbortPending(address);
    }
    // worldcup: a Spectator disconnecting frees a stand slot - refresh the portal's full state.
    if (WORLDCUP_ENABLED && conn.spectatingMatchId) {
      const sm = worldcupMatches.get(conn.spectatingMatchId);
      conn.spectatingMatchId = null;
      if (sm) worldcupBroadcastPortal(sm);
    }
    // Find which room the player is currently in
    const playerCurrentRoom = findClientConnByWs(ws)?.roomId;
    if (playerCurrentRoom) {
      // Before the place is remembered: a platform may have left them where there is no way back.
      courses.disconnect(address);
      if (!conn.streamObserver) hall.disconnect(address);
      endSession(conn.sessionId, address, playerCurrentRoom, conn.sessionStartedAt);
      rememberPlace(conn, playerCurrentRoom);
      if (!conn.streamObserver) undoStepsOnDisconnect(address);
      if (!conn.streamObserver && normalizeRoomId(playerCurrentRoom) !== CHAMBER_ROOM_ID && !isArcadeRoomId(playerCurrentRoom) && !isGameWorldRoomId(playerCurrentRoom) && !isHallRunRoomId(playerCurrentRoom)) {
        const { x, y, z } = conn.player;
        spawnMap(playerCurrentRoom).set(address, { x, z, y });
        schedulePersistWorldState({ roomId: playerCurrentRoom, kind: "spawns", reason: "disconnect" });
      }
      const room = roomOf(playerCurrentRoom);
      const wasWatching = Boolean(conn.movementWatch);
      const wasInvisible = Boolean(conn.adminInvisible);
      conn.movementWatch = false;
      clearConnFrozenOnLeave(playerCurrentRoom, conn);
      mosquitoTagOnPlayerLeave(playerCurrentRoom, address);
      communityGames.disconnect(address);
      wildsEngineFor(playerCurrentRoom)?.onLeave(address);
      if (isOverspaceRoomId(playerCurrentRoom)) wildsOverspace?.onDisconnect(address);
      room.delete(address);
      // A guest who goes on in another window is still on the same visit.
      if (!o?.keepPlaySpace || !address.startsWith("guest:")) leaveBlockLists(conn);
      clearRoomClickInterval(playerCurrentRoom, address);
      console.log(
        `[rooms] disconnect ${address.slice(0, 12)}… room=${playerCurrentRoom}${conn.streamObserver ? " streamObserver" : ""}`
      );
      if (wasWatching) broadcastMovementWatchActive(playerCurrentRoom);
      if (!conn.streamObserver) {
        broadcast(playerCurrentRoom, {
          type: "playerLeft",
          address,
          ...(wasInvisible ? { adminInvisible: true } : {}),
        });
        broadcastOnlineCount();
        friends.disconnected(address);
      }
      roomRecorder.occupancyChanged(playerCurrentRoom, hasPlayer(playerCurrentRoom));
      if (room.size === 0) clearWanderers(playerCurrentRoom);
      if (!conn.streamObserver) homes.left(address);
    }
    // directInvite: detach from any Play Space (after the room delete above, so the empty
    // check sees this socket as gone) and tear the space down once it is empty.
    if (DIRECT_INVITE_ENABLED && conn.directInviteSlug && !o?.keepPlaySpace) {
      directInviteOnDisconnect(conn);
    }
  };
  ws.on("close", () => {
    const started = performance.now();
    onClose();
    reportSlowWork("client leave", started);
  });
}

/** Apply profile store display name + alias list to any live connection for this wallet. */
export function syncPlayerProfileDisplayNameForWallet(walletRaw: string): void {
  const key = compactAddress(walletRaw);
  if (!key) return;
  const name = getEffectivePlayerDisplayName(key);
  const aliases = getRecentAliases(key);
  for (const [roomId, room] of rooms) {
    for (const [addr, conn] of room) {
      if (compactAddress(addr) !== key) continue;
      conn.displayName = name;
      conn.player.displayName = name;
      conn.player.recentAliases = aliases;
      broadcastPresenceStateDelta(roomId, [conn]);
      return;
    }
  }
}
