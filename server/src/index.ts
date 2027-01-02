import "./storeGuardStart.js"; // first: before any store loads
import { closeConnectedDb, connectedDb } from "./connected/database.js";
import { checkStoreFiles, refuseIfDamaged } from "./storeGuard.js";
import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import fs from "node:fs";
import { createServer, type IncomingMessage } from "node:http";
import { networkInterfaces } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocketServer, type WebSocket } from "ws";
import dotenv from "dotenv";
import { createHash, timingSafeEqual } from "node:crypto";
import { gzip } from "node:zlib";
import { createNonce, consumeNonce, verifySession, isGuestSession } from "./auth.js";
import { answerAsyncErrors } from "./asyncRoutes.js";
import { gameSocketLogin, pickGameProtocol } from "./gameSocketLogin.js";
import { registerQrPayLoginRoutes } from "./qrPayLoginRoutes.js";
import { buildQrPayLoginDeepLink } from "./qrPayLogin.js";
import { resolvePublicBaseUrl } from "./publicBaseUrl.js";
import { headerAnnouncements } from "./headerAnnouncements.js";
import { registerAddonRoutes, startAddons } from "./addons/index.js";
import { registerDocsRoutes } from "./docsPages.js";
import {
  INTEGRATION_HEADER_KEY,
  INTEGRATION_HEADER_SIGNATURE,
  INTEGRATION_HEADER_TIMESTAMP,
  parseIntegrationKeys,
  verifyIntegrationRequest,
} from "./integrations/signature.js";
import {
  createIntegrationEventHandler,
  parseIntegrationEvent,
  scopeForEventType,
} from "./integrations/events.js";
import { issueWalletSessionFromSignedLogin } from "./walletLoginSession.js";
import {
  getAdminChatMessageDetail,
  queryAdminChatMessages,
  warmAdminChatIndex,
  type AdminChatMessageRow,
} from "./adminChatLog.js";
import {
  addChatSubstitution,
  listChatSubstitutions,
  patchChatSubstitution,
  removeChatSubstitution,
} from "./chatSubstitutionStore.js";
import { registerDirectInviteRoutes } from "./directInvite/httpHandlers.js";
import { registerPlaySpaceTemplateAdminRoutes } from "./playSpaceTemplate/routes.js";
import { registerTutorialTemplateAdminRoutes } from "./tutorialTemplate/routes.js";
import { registerTutorialRoutes } from "./tutorial/routes.js";
import { isTutorialEnvEnabled, TUTORIAL_ROOM_ID } from "./tutorial/config.js";
import { initTutorialTemplateStore } from "./tutorialTemplate/store.js";
import { resolveInitialRoomForPaySession } from "./tutorial/roomsIntegration.js";
import {
  isInviteLobbyRoomId,
  makeInviteLobbyRoomId,
} from "./directInvite/config.js";
import {
  flushPlayerLastSessionSync,
  listRecentSessionAddresses,
} from "./playerLastSessionStore.js";
import { flushLoginStreaksSync, getVisitDaysForWallet } from "./loginStreakStore.js";
import {
  addClient,
  claimAccountForWindow,
  WS_OPENED_ELSEWHERE,
  broadcastRestartPendingNotice,
  broadcastForumActivity,
  broadcastHeaderAnnouncement,
  broadcastRoomCatalogRefresh,
  broadcastShopAccessState,
  evictShaperVisitorsWithoutAccess,
  applyPublicRoomsHallSetting,
  syncDayNightState,
  syncHolidayState,
  deliverAchievementUnlocksForWallet,
  ownedRoomLimit,
  notifyCosmeticUnlockGranted,
  notifyMembershipChanged,
  canTeleporterDestinationRoom,
  clearSpentTutorialMineClaimsForWallet,
  directInviteOnCreated,
  getHostDisplayNameForInvite,
  getLiveRealPlayerCountInRoom,
  getRoomFloorColorMapForThumbnail,
  setLandPricing,
  checkLandPricing,
  getLandPricing,
  closeGoldRooms,
  getGoldRoomAdmin,
  getGoldRoomForIntegrations,
  moveGoldToPlaza,
  setGoldRoomMode,
  setGoldSubSettings,
  goldRoomForSub,
  setGoldSpaceBlocked,
  getLandAdminRooms,
  applyLandDefaults,
  renameLandZone,
  setRoomLand,
  applyLandMode,
  connectedFeaturesChanged,
  applyPlayerBlocksSetting,
  getLandLateOrders,
  arcadeHasGames,
  firstGuestGames,
  dayNightStateForRoom,
  gamesIn,
  guestCounts,
  sharedHallReplay,
  isClosedArcade,
  isClosedHall,
  isClosedLand,
  markLandOrderRefunded,
  getRoomLayoutSnapshot,
  listOnlineRealPlayers,
  getWildsLeaderboardJson,
  arrivesThroughDoor,
  connectedSessionIds,
  getWalletCurrentRoomId,
  canPreviewRoomLayout,
  rememberEveryPlace,
  placeOfGuest,
  resolveResumeLogin,
  startRoom,
  setDirectInvitePublicBaseUrl,
  liveRoomIds,
  snapshotChatHistoryForWallet,
  startRoomTick,
  syncPlayerProfileDisplayNameForWallet,
  walletHasOpenChallenge,
  roomRecorder,
  traceWriter,
} from "./rooms.js";
import { startGameWsMetricsFlushTimer } from "./gameWsMetrics.js";
import { flushPersistWorldStateSync } from "./worldPersistence.js";
import { flushWildsPersistNow } from "./wilds/store.js";
import { flushEventLogSync } from "./eventLog.js";
import {
  buildAmbientCastSnapshot,
  utcDayKey,
} from "./ambientCast/snapshot.js";
import { ambientCastJoinsForDay } from "./ambientCast/dayJoins.js";
import {
  fetchAnalyticsStatsV2,
  fetchEventLogAnalyticsSnapshot,
  fetchPlayerActivity,
  fetchPlayerLifespan,
  isAnalyticsServiceClientConfigured,
  type AnalyticsTimeWindow,
} from "./analyticsServiceClient.js";
import { startHourlyActivityScheduler, buildHourlyActivityReport, sendHourlyActivityReport } from "./hourlyActivityReport.js";
import {
  startDailyStatsScheduler,
  buildDailyStatsReport,
  sendDailyStatsReport,
  buildRolling24hReport,
  sendRolling24hReport,
  parseUtcDayStartMs,
  previousUtcDayStartMs,
} from "./dailyStatsReport.js";
import { flushCanvasClaimsSync } from "./canvasCanvas.js";
import { flushSignboardsSync } from "./signboards.js";
import { flushRoomThumbsUpSync } from "./roomThumbsUp.js";
import { flushPublicDemotionNoticesSync } from "./roomPublicDemotion.js";
import {
  designsAvailable,
  designToWire,
  flushDesignsSync,
  getDesignSnapshotForWallet,
  listPlaceableDesigns,
  listPublicDesigns,
} from "./designs.js";
import { flushBillboardsSync, hasPatronsBoard } from "./billboards.js";
import { flushSaleDisplaysSync } from "./saleDisplays.js";
import { flushVoxelTextsSync } from "./voxelTexts.js";
import { getTopMazeRecords } from "./mazeRecords.js";
// worldcup: seasonal soccer leaderboard API (feature-flagged, deletable)
import { WORLDCUP_ENABLED } from "./worldcup/config.js";
import {
  getLeaderboard as getWorldcupLeaderboard,
  getPlayerCountry as getWorldcupPlayerCountry,
} from "./worldcup/scoreStore.js";
import { installSwarmErrorForwarder } from "./swarmLogForwarder.js";
import {
  CHAMBER_ROOM_ID,
  isLandRoomId,
  isBuiltinRoomId,
  listDeletedRoomDefinitions,
  listRoomDefinitions,
  normalizeRoomId,
  PIXEL_ROOM_ID,
  isClosedPublicRoomsHall,
  HUB_ROOM_ID,
} from "./roomLayouts.js";
import {
  getDynamicRoomBuilderAddresses,
  getDynamicRoomOwnerAddress,
  normalizeBackgroundHuePatch,
  normalizeBackgroundNeutralPatch,
  normalizeBuilderAddressesPatch,
  normalizeOwnerAddressPatch,
  type RoomBackgroundNeutral,
  getDynamicRoomLand,
  updateDynamicRoomMetadata,
} from "./roomRegistry.js";
import {
  getBuiltinRoomBuilderAddresses,
  patchBuiltinRoomSettings,
} from "./builtinRoomNames.js";
import { buildRoomPreviewLayout } from "./roomPreviewLayout.js";
import { publicRoomScene } from "./loginScene.js";
import { currentHolidayState } from "./holidayCalendar.js";
import { renderRoomThumbnailPng } from "./roomThumbnailImage.js";
import { adminRoomsPageHtml } from "./adminRoomsPage.js";
import {
  getPendingSnapshotForWallet,
  getPublicPendingAdminPanelSnapshot,
  getPublicPendingSnapshot,
  getPublicPendingSummary,
  triggerManualBulkPayout,
  enqueuePayIntent,
  LUNA_PER_NIM,
} from "./payoutGateway.js";
import { resolvePayoutBalanceApi } from "./payoutBalanceApi.js";
import { startPayoutOutboxDeliveryLoop } from "./payoutOutbox.js";
import { startPayoutBalancePullLoop } from "./payoutBalancePull.js";
import {
  handlePayoutAnalyticsEventPost,
  initPayoutAnalyticsBridgeForRuntime,
  requirePayoutServiceBearer,
  startPayoutAnalyticsBackfillSync,
} from "./payoutAnalyticsBridge.js";
import { playerStatsPageHtml } from "./playerStatsPage.js";
import { getPlayerStats } from "./playerStats.js";
import { requestTranslator } from "./i18n/requestLocale.js";
import { analyticsPublicPageHtml } from "./analyticsPublicPage.js";
import { analyticsV2PageHtml } from "./analyticsV2Page.js";
import { analyticsAdminPageHtml } from "./analyticsAdminPage.js";
import { adminSystemPageHtml } from "./adminSystemPage.js";
import { adminSettingsPageHtml } from "./adminSettingsPage.js";
import { adminLandPageHtml } from "./adminLandPage.js";
import { registerAdminReplayRoutes } from "./adminReplayRoutes.js";
import { registerAiRoutes } from "./ai/aiRoutes.js";
import { isAiKeyConfigured } from "./ai/claude.js";
import { playerChoices, setPlayerChoices } from "./playerChoices.js";
import { registerMomentRoutes } from "./replay/momentRoutes.js";
import { startRetention } from "./replay/retention.js";
import { registerReviewRoutes } from "./replay/reviewRoutes.js";
import { deviceFromUserAgent } from "./replayCapture.js";
import { reportBotScript } from "./roomBots.js";
import { buildUndoMode, forgetAllUndoSteps } from "./buildUndo.js";
import { LAND_ROOM_ID, changePricing, landMode, landModeFromEnv, type LandMode } from "./land/index.js";
import { adminHeaderPageHtml } from "./adminHeaderPage.js";
import { adminFeedbackPageHtml } from "./adminFeedbackPage.js";
import { adminGamesPageHtml } from "./adminGamesPage.js";
import { adminSoundPageHtml } from "./adminSoundPage.js";
import { communityGameIsOn, communityGameStates, flushPlaceStore, registerCommunityGameRoutes, serveAddonFiles } from "./communityGames/index.js";
import { SoundFeedbackStore } from "./sound/feedbackStore.js";
import { registerSoundFeedbackRoutes } from "./sound/routes.js";
import { registerForumRoutes } from "./forum/forumRoutes.js";
import { readReleases, syncReleaseTopics } from "./forum/forumReleases.js";
import { initForumStore } from "./forum/forumStore.js";
import { adminChatPageHtml } from "./adminChatPage.js";
import { adminModerationPageHtml } from "./adminModerationPage.js";
import { adminUserPageHtml } from "./adminUserPage.js";
import { adminCampaignPageHtml } from "./adminCampaignPage.js";
import { adminCosmeticsPageHtml } from "./adminCosmeticsPage.js";
import { adminPricingPageHtml } from "./adminPricingPage.js";
import { advertisePageHtml } from "./advertisePage.js";
import { advertiseGuidePageHtml } from "./advertiseGuidePage.js";
import {
  campaignUploadsDir,
  CAMPAIGN_IMAGE_UPLOAD_MAX_BYTES,
  ensureCampaignUploadsDir,
  isCampaignCreativeUploadUrl,
  isCampaignImageUploadContentType,
  parseCampaignImageBuffer,
  saveCampaignImageUpload,
  takeCampaignImageUploadTurn,
} from "./campaignImageUpload.js";
import {
  billboardSlotDurationMs,
  ADVERTISE_FUND_RECIPIENT_ADDRESS,
  billboardSlotPriceLuna,
  campaignMinimumFundLuna,
  campaignPlacementModesForApi,
  campaignSlideDwellTiersForApi,
  campaignVisibilityEconomicsForApi,
  estimateCampaignDurationForApi,
  formatLunaAsNimLabel,
  isCampaignSlideDwellSec,
  nimAmountToLuna,
  nimFor24hVisibility,
  campaignPrepaidDisplayForApi,
  type CampaignPrepaidDisplay,
} from "./advertiseConfig.js";
import { billboardImageSpecForApi } from "./billboardImageSpec.js";
import {
  createCampaign,
  getCampaignForOwner,
  initCampaignStore,
  listCampaignsForOwner,
  listCampaignsPendingApproval,
  listApprovedCampaigns,
  listExpiredCampaigns,
  listUnfundedCampaigns,
  updateCampaignDraft,
  updateCampaignDisplayInterval,
  listCampaignTransactions,
  getCampaignById,
  repairInflatedCampaignBalances,
  sumCampaignFundingLuna,
  validateCampaignInput,
  type CampaignPublic,
} from "./campaignStore.js";
import {
  getCampaignAnalyticsSummary,
  initCampaignAnalyticsStore,
  type CampaignAnalyticsSummary,
} from "./campaignAnalyticsStore.js";
import {
  approveCampaignForInGame,
  adminUpdateCampaignDetailsForInGame,
  createCampaignPaymentIntent,
  grantCampaignAdminCreditForInGame,
  rejectCampaignForInGame,
  syncCampaignPaymentStatus,
  syncOwnerCampaignsPaymentStatus,
  tickExpiredCampaignBillboards,
} from "./campaignFulfill.js";
import {
  initRotationSetStore,
  createRotationSet,
  deleteRotationSet,
  getRotationSetById,
  listRotationSets,
  listRotationSetSummaries,
  replaceRotationSetItems,
  updateRotationSetMeta,
  campaignIdsInRotationSets,
  listRotationSetIdsContainingCampaign,
} from "./rotationSetStore.js";
import { rebuildBillboardsForRotationSet } from "./rotationSetSync.js";
import { getPaymentIntent, getPaymentRecipients, isPaymentIntentClientConfigured } from "./paymentIntentClient.js";
import { getPayoutWalletAddress, isPayoutServiceClientConfigured } from "./payoutServiceClient.js";
import { residentWallet } from "./goldRoom/config.js";
import {
  initCosmeticStore,
  listCosmeticPresets,
  listAdminCatalog,
  getCatalogEntry,
  getCatalogChangelog,
  createCatalogEntry,
  updateCatalogEntry,
  publishCatalogEntry,
  archiveCatalogEntry,
  grantEntitlement,
  listPublishedShop,
  listWardrobeShop,
  listDailyFeaturedShop,
  listEntitlements,
  getLoadout,
  setLoadoutSlot,
  getPublicLoadoutForWallet,
  listOwnedDeployables,
  ensureDevWalletAllCosmeticEntitlements,
  seedShaperCatalog,
  setUsdPricingSettings,
  usdPricingOverview,
  dailyShaperDealSku,
} from "./cosmeticStore.js";
import { getUnlockIntent } from "./cosmeticUnlockIntents.js";
import { getNimUsdRate, nimUsdRateLastError, refreshNimUsdRate, startNimUsdRateRefresher } from "./nimUsdRate.js";
import { isShopEnvEnabled, isShopPubliclyOpen } from "./shopAccess.js";
import type { PassiveSlot } from "./cosmeticPresets.js";
import {
  createCosmeticUnlockPaymentIntent,
  confirmCosmeticUnlockPaymentForSku,
  resumeCosmeticUnlockWatchers,
  confirmRecordedCosmeticUnlock,
  getCosmeticUnlockPayInfo,
  setCosmeticUnlockGrantedHandler,
} from "./cosmeticFulfill.js";
import {
  paymentMonitorSnapshot,
  registerPaymentFulfilment,
  sendPaymentMonitorTestAlert,
  startPaymentMonitor,
  paymentTxHash,
} from "./paymentMonitor.js";
import {
  confirmMembershipOrder,
  MEMBERSHIP_KIND,
  resumeMembershipOrders,
  setMembershipGrantedHandler,
} from "./membership/payments.js";
import { registerMembershipDebugRoutes } from "./membership/debug.js";
import { registerMembershipRoutes } from "./membership/routes.js";
import { freeItemsOf } from "./membership/store.js";
import { buildNimiqPaymentLink, devShopPriceLuna } from "./cosmeticDevPrice.js";
import {
  confirmUnlockPadPayment,
  createUnlockPadPaymentIntent,
} from "./unlockPad/fulfill.js";
import {
  ensureAchievementRewardEntitlements,
  evaluateOwnedRoomStateAchievements,
  fireAchievementEvent,
  getAchievementsForWallet,
  getPublicAchievementSummary,
  initAchievementStore,
  recordFramedOrCaptionFromLoadout,
  recordPaidInStyle,
  recordTollCrossed,
  flushPendingProgress,
  evaluateCosmeticsCatchUpAchievements,
  evaluateForumAchievements,
} from "./achievementStore.js";
import { playerLevelFromPoints } from "./playerLevel.js";
import { peekDailyEarnRemaining } from "./dailyEarnAllowance.js";
import { BILLBOARD_ADVERTS_CATALOG } from "./billboardAdvertsCatalog.js";
import { isTelegramConfigured, sendTelegramPlainText } from "./telegramNotify.js";
import {
  addAdminFeedbackMessage,
  addPlayerFeedbackMessage,
  composeReportTicketMessage,
  createFeedbackTicket,
  FEEDBACK_COOLDOWN_MS,
  FEEDBACK_MAX_CHARS,
  FEEDBACK_REPORT_REASON_MAX,
  FEEDBACK_REWARD_MAX_LUNA,
  FEEDBACK_REWARD_MIN_LUNA,
  getFeedbackTicketAdmin,
  feedbackTicketHasAdminReply,
  getFeedbackTicketForWallet,
  listFeedbackTicketsAdmin,
  listFeedbackTicketsForWallet,
  markFeedbackTicketRewarded,
  parseFeedbackKindInput,
  parseFeedbackReportInput,
  patchFeedbackTicketStatus,
  ticketToAdminDetail,
  ticketToPlayerDetail,
  ticketToPlayerSummary,
  type FeedbackKind,
  type FeedbackReportContext,
  type FeedbackStatus,
} from "./feedbackTicketStore.js";
import {
  getAdminRuntimeSettings,
  parseDayNightModeSetting,
  parseHolidayModeSetting,
  type DayNightModeSetting,
  type HolidayModeSetting,
  patchAdminRuntimeSettings,
  parseLandModeSetting,
  getLandDefaults,
  parseShaperModeSetting,
  type LandModeSetting,
  type BuildUndoModeSetting,
  type ShaperModeSetting,
  getMembershipModeSetting,
  CONNECTED_MODES,
  type ConnectedModeKey,
  PLAIN_SWITCHES,
} from "./adminRuntimeSettingsStore.js";
import {
  canEnterShaper,
  isCosmeticGalleryRoom,
  isShaperReachable,
  shaperMode,
  shaperModeFromEnv,
  type ShaperMode,
} from "./cosmeticGallery.js";
import {
  getHeaderMarqueeSettings,
  patchHeaderMarqueeSettings,
  headerMarqueePublicVisible,
  sanitizeNewsMessagesList,
  type HeaderMarqueeSettings,
} from "./headerMarqueeSettingsStore.js";
import { getMarqueeLeaderboard } from "./headerMarqueeLeaderboard.js";
import {
  getAdminSystemSnapshot,
  reportSlowWork,
  startAdminSystemMonitor,
  trackOpenRequest,
} from "./adminSystemMonitor.js";
import { cpuRecordingState, startCpuRecording } from "./stallProfiler.js";
import { featureSetup, type SetupRow } from "./featureSetup.js";
import { serviceRows, startServiceHealth, type ServiceRow } from "./serviceHealth.js";
import { probePaymentIntentService } from "./paymentIntentProbe.js";
import { probePayoutService } from "./payoutServiceProbe.js";
import { probeAnalyticsService } from "./analyticsServiceProbe.js";
import { getDeployRestartHookSecret, isAdmin, isStreamObserver, streamObserverAllowlistConfigured, streamObserverEnvConfigured } from "./config.js";
import { normalizeStreamObserverAddressesField } from "./walletAddresses.js";
import { getPixelBoardPngCached } from "./pixelBoardImage.js";
import {
  type AnalyticsPageViewAnonReason,
  getAnalyticsPageViewsByDay,
  getRecentAnalyticsPageViews,
  recordAnalyticsPageViewEvent,
} from "./analyticsPageViews.js";
import {
  loadAnalyticsAllowlistFromDisk,
  saveAnalyticsAllowlistToDisk,
} from "./analyticsAllowlistStore.js";
import {
  adminClearPlayerUsername,
  adminSetUsernameOnTarget,
  findWalletByCustomUsername,
  getEffectivePlayerDisplayName,
  getPlayerProfilePublicJson,
  getUsernamePromptStatus,
  listKnownPlayerUsernames,
  playerHasCustomUsername,
  recordUsernamePromptDeferral,
  walletRequiresUsername,
  setPlayerProfileMessage,
  trySetPlayerUsername,
} from "./playerProfileStore.js";
import {
  isChannelMuted,
  isMiningBanned,
  isUsernameSetBanned,
  listModerationSnapshot,
  setChannelMuted,
  setMiningBanned,
  setUsernameSetBanned,
} from "./moderationStore.js";
import { listMiningPayoutHeldWalletKeys } from "./payoutMiningGate.js";
import { clientIpFromProxyRequest } from "./miningChallenge.js";
import { arcadeForAnybody, arcadeOpen, hallGameInArcade } from "./connected/access.js";
import { registerPostRoutes } from "./hall/postPages.js";
import { ARCADE_ROOM_ID } from "./guests/arcadeRoom.js";
import { isArcadeGuest } from "./guests/ids.js";
import { forgetGuestLogin, GUESTS_MAX, GUESTS_PER_IP, registerGuestRoutes } from "./guests/sessions.js";
import {
  listChallengeGrants,
  listOpenMiningChallengeWallets,
  openMiningChallengeByPerson,
  setChallengeGrant,
  viewerMayOfferMiningChallenge,
} from "./miningChallenge.js";
import {
  adminPlayerIdentity,
  adminResetPlayerTutorial,
  lookupAdminPlayer,
  resolveAdminPlayerTarget,
} from "./adminPlayerOps.js";
import { listRoomsOwnedBy } from "./roomRegistry.js";
import { nimiqIdenticonDataUrl } from "./nimiqIdenticonServer.js";
import { DATA_FOLDER } from "./dataFolder.js";

function analyticsDayStartUtcMs(dayStr: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayStr.trim());
  if (!m) return null;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

/** `ym` is `YYYY-MM` (UTC calendar month). */
function utcMonthBoundsMs(ym: string): { fromTs: number; toTs: number } | null {
  const m = /^(\d{4})-(\d{2})$/.exec(ym.trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  if (!Number.isFinite(y) || mo < 1 || mo > 12) return null;
  const fromTs = Date.UTC(y, mo - 1, 1);
  const toTs = Date.UTC(y, mo, 0, 23, 59, 59, 999);
  return { fromTs, toTs };
}

function parseAnalyticsTimeWindowFromQuery(q: { [key: string]: unknown }):
  | { ok: true; range?: AnalyticsTimeWindow }
  | { ok: false; error: string } {
  const monthStr = String(q.month ?? "").trim();
  const dayStr = String(q.day ?? "").trim();
  if (monthStr) {
    const b = utcMonthBoundsMs(monthStr);
    if (!b) return { ok: false, error: "bad_month" };
    return { ok: true, range: { fromTs: b.fromTs, toTs: b.toTs } };
  }
  if (dayStr) {
    const start = analyticsDayStartUtcMs(dayStr);
    if (start == null) return { ok: false, error: "bad_day" };
    const toTs = start + 86_400_000 - 1;
    return { ok: true, range: { fromTs: start, toTs } };
  }
  return { ok: true, range: undefined };
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRootEnv = path.join(__dirname, "../../.env");
const serverEnv = path.join(__dirname, "../.env");
dotenv.config({ path: repoRootEnv });
dotenv.config({ path: serverEnv });
checkStoreFiles(); // files that .env moved
refuseIfDamaged("rooms.json", "unlock-pad-grants.json");
connectedDb(); // Not earlier, because .env can move it. A file that cannot be used stops the start here.
const SWARM_ERROR_LOG_PATH =
  process.env.SWARM_ERROR_LOG_PATH ??
  path.join(DATA_FOLDER, "swarm-errors.log");
installSwarmErrorForwarder(SWARM_ERROR_LOG_PATH);

const PORT = process.env.PORT === "0" ? 0 : Number(process.env.PORT) || 3001;
/** Bind address: `0.0.0.0` accepts connections on all interfaces (LAN + localhost). Use `127.0.0.1` for local-only. */
const HOST = process.env.HOST ?? "0.0.0.0";
let JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET || JWT_SECRET === "dev-insecure-change-me") {
  if (process.env.NODE_ENV === "production") {
    console.error(
      "[FATAL] JWT_SECRET must be a strong random secret in production (not empty, not dev-insecure-change-me).\n" +
        "If you copied server/.env.example, replace JWT_SECRET=dev-insecure-change-me with a new value, e.g.:\n" +
        "  openssl rand -base64 32\n" +
        "Docker Compose loads server/.env via env_file - fix that file on the host, then recreate the container.\n" +
        "Check logs: docker logs --tail 80 <container_name>"
    );
    process.exit(1);
  } else if (!JWT_SECRET) {
    console.error(
      "[FATAL] JWT_SECRET environment variable is required.\n" +
      "For development, copy server/.env.example to server/.env (includes JWT_SECRET), then npm run dev -w server"
    );
    process.exit(1);
  }
}
// TypeScript now knows JWT_SECRET is a string (not undefined) after the checks above
const jwtSecret: string = JWT_SECRET;
const NODE_ENV = process.env.NODE_ENV || "development";
const DEV_AUTH_BYPASS =
  NODE_ENV === "development" && process.env.DEV_AUTH_BYPASS === "1";

const app = express();
answerAsyncErrors(app);
app.use(cors({ origin: true, credentials: true }));
const jsonBody = express.json({ limit: "64kb" });
/** Binary image upload - skip JSON parser (base64 JSON was slow/hung on large bodies). */
const campaignImageUploadRaw = express.raw({
  limit: CAMPAIGN_IMAGE_UPLOAD_MAX_BYTES,
  type: (req) => isCampaignImageUploadContentType(String(req.headers["content-type"] ?? "")),
});
// guests: before anything reads who is signed in.
app.use((req, _res, next) => {
  forgetGuestLogin(req);
  next();
});
app.use((req, res, next) => {
  if (
    req.method === "POST" &&
    req.path === "/api/advertise/campaigns/upload-image"
  ) {
    return next();
  }
  /** Integration routes verify an HMAC over the raw body, so they parse it themselves. */
  if (req.path.startsWith("/api/integrations/")) {
    return next();
  }
  return jsonBody(req, res, next);
});

// Measure synchronous dispatch only. Express route templates exclude URLs,
// wallet values and query strings. For work after an await, stall lines name the open requests.
app.use((req, res, next) => {
  const route = (): string => {
    const path = req.route?.path;
    return typeof path === "string" ? path : "middleware";
  };
  const started = performance.now();
  res.once("close", trackOpenRequest(route));
  try {
    next();
  } finally {
    reportSlowWork("HTTP " + route(), started);
  }
});

/** Trim and strip a single pair of surrounding quotes (common .env typo). */
function telegramEnvTrim(key: string): string {
  let v = String(process.env[key] ?? "").trim();
  if (
    (v.startsWith('"') && v.endsWith('"')) ||
    (v.startsWith("'") && v.endsWith("'"))
  ) {
    v = v.slice(1, -1).trim();
  }
  return v;
}

const TELEGRAM_BOT_TOKEN = telegramEnvTrim("TELEGRAM_BOT_TOKEN");
const TELEGRAM_CHAT_ID = telegramEnvTrim("TELEGRAM_CHAT_ID");
const feedbackLastByAddress = new Map<string, number>();

function feedbackRateLimit(address: string, res: Response): boolean {
  const now = Date.now();
  const lastAt = feedbackLastByAddress.get(address) ?? 0;
  const retryAfterMs = FEEDBACK_COOLDOWN_MS - (now - lastAt);
  if (retryAfterMs > 0) {
    res.status(429).json({ error: "rate_limited", retryAfterMs });
    return true;
  }
  feedbackLastByAddress.set(address, now);
  return false;
}

function parseFeedbackStatusInput(raw: unknown): FeedbackStatus | null {
  const s = String(raw ?? "").trim();
  if (s === "open" || s === "answered" || s === "integrated" || s === "closed") return s;
  return null;
}
const DEFAULT_ANALYTICS_AUTHORIZED_WALLET =
  "NQ97 4M1T 4TGD VC7F LHLQ Y2DY 425N 5CVH M02Y";

function parseAuthorizedWallets(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of String(raw || "").split(/[,\n;]+/)) {
    const cleaned = String(part || "").trim().replace(/^['"]|['"]$/g, "");
    const normalized = normalizeWalletId(cleaned);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    out.push(normalized);
  }
  return out;
}

const analyticsAuthorizedWalletsRaw = String(
  process.env.ANALYTICS_AUTHORIZED_WALLETS ??
    process.env.ANALYTICS_AUTHORIZED_WALLET ??
    DEFAULT_ANALYTICS_AUTHORIZED_WALLET
).trim();
const analyticsManagerWalletsRaw = String(
  process.env.ANALYTICS_MANAGER_WALLETS ??
    analyticsAuthorizedWalletsRaw
).trim();
const envAnalyticsAuthorizedWallets = new Set(
  parseAuthorizedWallets(analyticsAuthorizedWalletsRaw)
);
const envAnalyticsManagerWallets = new Set(
  parseAuthorizedWallets(analyticsManagerWalletsRaw)
);
const persistedAnalyticsAllowlist = loadAnalyticsAllowlistFromDisk();
const analyticsAuthorizedWallets =
  persistedAnalyticsAllowlist?.wallets ?? envAnalyticsAuthorizedWallets;
const analyticsManagerWallets =
  persistedAnalyticsAllowlist?.managerWallets ?? envAnalyticsManagerWallets;
if (persistedAnalyticsAllowlist) {
  console.info(
    `[analytics] loaded persisted allowlist (${analyticsAuthorizedWallets.size} authorized, ${analyticsManagerWallets.size} managers)`
  );
}

function maskSecret(v: string, head = 4, tail = 3): string {
  if (!v) return "(empty)";
  if (v.length <= head + tail) return "*".repeat(v.length);
  return `${v.slice(0, head)}...${v.slice(-tail)}`;
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.get("/api/ambient-cast", async (_req, res) => {
  try {
    const day = utcDayKey();
    const records = await ambientCastJoinsForDay(day);
    const snapshot = buildAmbientCastSnapshot({ day, records });
    res.setHeader("Cache-Control", "public, max-age=60");
    res.json(snapshot);
  } catch (err) {
    console.error("[ambient-cast]", err);
    res.status(500).json({ error: "internal" });
  }
});

/** Everyone who opens the page asks for this, so one answer is shared for a few seconds. */
const LOGIN_SCENE_TTL_MS = 10_000;
const loginScenes = new Map<string, { until: number; json: string; gzip: Promise<Buffer | null> }>();

registerGuestRoutes(app, {
  jwtSecret,
  counts: guestCounts,
  hasGames: arcadeHasGames,
  firstGames: () => [...(communityGameIsOn("big-bounce") ? ["big-bounce"] : []), ...firstGuestGames()],
});

/** How a game of the Experience Hall went, for whoever has the link to it, also without an account. */
app.get("/api/hall/replays/:code", (req, res) => {
  const replay = sharedHallReplay(req.params.code, jwtAddressFromReq(req) ?? "");
  if (!replay) return void res.status(404).json({ error: "not_found" });
  // The names in it are those of now.
  res.setHeader("Cache-Control", "private, max-age=60");
  res.json(replay);
});

/** The room behind the card as it is now: the Hub, or the Arcade for whoever has no account. Public: see `loginScene.ts` for what may go out. */
app.get("/api/login-scene", async (req, res) => {
  const roomId = req.query.room === ARCADE_ROOM_ID && arcadeHasGames() ? ARCADE_ROOM_ID : CHAMBER_ROOM_ID;
  let body = loginScenes.get(roomId);
  if (!body || body.until <= Date.now()) {
    const snapshot = getRoomLayoutSnapshot(roomId);
    if (!snapshot) {
      res.status(404).json({ error: "room_not_found" });
      return;
    }
    const json = JSON.stringify({
      // The Hub is on this page itself, so a door to it may show, also when it is not in the list of public rooms.
      room: publicRoomScene(snapshot, (id) => normalizeRoomId(id) === CHAMBER_ROOM_ID || canPreviewRoomLayout(id, "")),
      games: gamesIn(roomId),
      dayNight: dayNightStateForRoom(roomId) ?? null,
      holiday: roomId === CHAMBER_ROOM_ID ? currentHolidayState() : null,
    });
    body = {
      until: Date.now() + LOGIN_SCENE_TTL_MS,
      json,
      gzip: new Promise((resolve) => gzip(json, { level: 5 }, (err, zipped) => resolve(err ? null : zipped))),
    };
    loginScenes.set(roomId, body);
  }
  // The time of day is in it: never from a cache.
  res.setHeader("Cache-Control", "no-store");
  res.vary("Accept-Encoding");
  res.type("application/json");
  const zipped = req.acceptsEncodings("gzip") === "gzip" ? await body.gzip : null;
  if (zipped) res.setHeader("Content-Encoding", "gzip");
  res.send(zipped ?? body.json);
});

app.get("/api/identicon/:wallet", async (req, res) => {
  const wallet = String(req.params.wallet || "").trim();
  if (!wallet) {
    res.status(400).json({ error: "missing_wallet" });
    return;
  }
  try {
    const identicon = await nimiqIdenticonDataUrl(wallet);
    res.json({ wallet, identicon });
  } catch (err) {
    console.error("[identicon]", err);
    res.status(500).json({ error: "internal" });
  }
});

function bearerToken(req: Request): string | null {
  const h = req.headers.authorization;
  if (!h || typeof h !== "string") return null;
  const m = h.match(/^Bearer\s+(.+)$/i);
  return m?.[1]?.trim() || null;
}

function requireJwt(req: Request, res: Response, next: NextFunction): void {
  const t = bearerToken(req);
  if (!t) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  try {
    verifySession(t, jwtSecret);
    next();
  } catch {
    res.status(401).json({ error: "unauthorized" });
  }
}

function jwtAddressFromReq(req: Request): string | null {
  const t = bearerToken(req);
  if (!t) return null;
  try {
    return verifySession(t, jwtSecret).sub;
  } catch {
    return null;
  }
}

/** Must register before `GET /api/player-profile/:address` (otherwise `:address` captures `username-prompt`). */
app.get("/api/player-profile/username-prompt", requireJwt, (req, res) => {
  try {
    const sub = jwtAddressFromReq(req);
    const signer = normalizeWalletId(sub ?? "");
    if (!signer) {
      res.status(401).json({ error: "unauthorized" });
      return;
    }
    res.json(getUsernamePromptStatus(signer));
  } catch (err) {
    console.error("[player-profile/username-prompt]", err);
    res.status(500).json({ error: "internal" });
  }
});

app.post("/api/player-profile/username/defer", requireJwt, (req, res) => {
  const sub = jwtAddressFromReq(req);
  const signer = normalizeWalletId(sub ?? "");
  if (!signer) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  const result = recordUsernamePromptDeferral(signer);
  if (!result.ok) {
    const status = result.error === "username_prompt_required" ? 403 : 400;
    res.status(status).json({ error: result.error });
    return;
  }
  res.json({ ok: true, deferralsRemaining: result.deferralsRemaining });
});

/** Public read: profile message, display name, aliases (normalized `NQ…` in path). */
app.get("/api/player-profile/:address", (req, res) => {
  try {
    const decoded = decodeURIComponent(String(req.params.address ?? "").trim());
    const addr = normalizeWalletId(decoded);
    if (!addr || addr.length < 4) {
      res.status(400).json({ error: "invalid_address" });
      return;
    }
    const pub = getPlayerProfilePublicJson(addr) as Record<string, unknown>;
    pub.usernameSelfServiceEnabled =
      getAdminRuntimeSettings().playerUsernameSelfServiceEnabled;
    // Chosen country flag (reused from the World Cup country); shown on the profile card
    // and used for the player's own Flag Emote. Available regardless of the season gate.
    pub.country = getWorldcupPlayerCountry(addr);
    let canSeePrivateRooms = false;
    let isSelfProfile = false;
    const t = bearerToken(req);
    if (t) {
      try {
        const sub = normalizeWalletId(verifySession(t, jwtSecret).sub);
        if (sub === addr) {
          isSelfProfile = true;
          pub.usernameSetBanned = isUsernameSetBanned(addr);
          pub.channelMuted = isChannelMuted(addr);
          pub.miningBanned = isMiningBanned(addr);
          canSeePrivateRooms = true;
        } else if (isAdmin(sub) || viewerMayOfferMiningChallenge(sub, addr)) {
          if (isAdmin(sub)) {
            pub.subjectUsernameBanned = isUsernameSetBanned(addr);
            pub.subjectChannelMuted = isChannelMuted(addr);
            pub.subjectMiningBanned = isMiningBanned(addr);
            canSeePrivateRooms = true;
          }
          pub.viewerCanOpenMiningChallenge = viewerMayOfferMiningChallenge(sub, addr);
        }
      } catch {
        /* ignore invalid bearer on public read */
      }
    }
    const ownedRooms = listRoomsOwnedBy(addr).filter(
      (room) => canSeePrivateRooms || room.isPublic === true
    );
    pub.rooms = ownedRooms
      .map((room) => ({
        ...room,
        playerCount: getLiveRealPlayerCountInRoom(room.id),
      }))
      .sort(
        (a, b) =>
          b.playerCount - a.playerCount ||
          a.displayName.localeCompare(b.displayName) ||
          a.id.localeCompare(b.id)
      )
      .slice(0, 10);
    const loadout = getPublicLoadoutForWallet(addr);
    pub.cosmeticLoadout = {
      aura: loadout.presetIds.aura ?? null,
      nameplate: loadout.presetIds.nameplate ?? null,
      chatBubble: loadout.presetIds.chatBubble ?? null,
      trail: loadout.presetIds.trail ?? null,
    };
    pub.cosmeticDeployables = listOwnedDeployables(addr).map((d) => ({
      presetId: d.presetId,
      displayName: d.displayName,
    }));
    const achievementSummary = getPublicAchievementSummary(addr, 3);
    pub.achievementPoints = achievementSummary.totalPoints;
    pub.playerLevel = playerLevelFromPoints(achievementSummary.totalPoints);
    pub.achievementHighlights = achievementSummary.recentHighlights;
    // Daily Earn Allowance remaining and the visits are private to the subject wallet only.
    if (isSelfProfile) {
      pub.visits = getVisitDaysForWallet(addr);
      const earn = peekDailyEarnRemaining({
        wallet: addr,
        achievementPoints: achievementSummary.totalPoints,
      });
      if (earn.ceilingLuna === null || earn.remainingLuna === null) {
        pub.dailyEarnAllowance = { uncapped: true };
      } else {
        const fmt = (luna: bigint): string => {
          const nim = Number(luna) / Number(LUNA_PER_NIM);
          return nim.toFixed(2).replace(/\.?0+$/, "") || "0";
        };
        pub.dailyEarnAllowance = {
          uncapped: false,
          remainingNim: fmt(earn.remainingLuna),
          ceilingNim: fmt(earn.ceilingLuna),
        };
      }
    }
    res.json(pub);
  } catch (err) {
    console.error("[player-profile/get]", err);
    res.status(500).json({ error: "internal" });
  }
});

/** In-game profile description - max length matches client two-line sample string. */
const PROFILE_MESSAGE_MAX_LEN =
  "THISISONETHISITHISISONETHISITHISISONETHISITHISISONETHISITHISISO".length;

function sanitizeProfileMessageBody(raw: unknown): string {
  if (typeof raw !== "string") return "";
  let t = raw.replace(/\r\n|\r|\n/g, " ").replace(/\s+/g, " ").trim();
  if (t.length > PROFILE_MESSAGE_MAX_LEN) t = t.slice(0, PROFILE_MESSAGE_MAX_LEN);
  return t;
}

function normalizeWalletId(v: string): string {
  return String(v || "").replace(/\s+/g, "").toUpperCase();
}

function analyticsAuthStatus(req: Request): {
  authenticated: boolean;
  analyticsAuthorized: boolean;
  analyticsManager: boolean;
  systemAdmin: boolean;
} {
  const t = bearerToken(req);
  if (!t) {
    return {
      authenticated: false,
      analyticsAuthorized: false,
      analyticsManager: false,
      systemAdmin: false,
    };
  }
  try {
    const payload = verifySession(t, jwtSecret);
    const signer = normalizeWalletId(payload.sub);
    return {
      authenticated: true,
      analyticsAuthorized: analyticsAuthorizedWallets.has(signer),
      analyticsManager: analyticsManagerWallets.has(signer),
      systemAdmin: isAdmin(payload.sub),
    };
  } catch {
    return {
      authenticated: false,
      analyticsAuthorized: false,
      analyticsManager: false,
      systemAdmin: false,
    };
  }
}

function requireAnalyticsWallet(req: Request, res: Response, next: NextFunction): void {
  const t = bearerToken(req);
  if (!t) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  try {
    const payload = verifySession(t, jwtSecret);
    const signer = normalizeWalletId(payload.sub);
    if (analyticsAuthorizedWallets.size === 0 || !analyticsAuthorizedWallets.has(signer)) {
      res.status(403).json({ error: "not_authorized_for_activity" });
      return;
    }
    next();
  } catch {
    res.status(401).json({ error: "unauthorized" });
  }
}

function requireAnalyticsWalletAdmin(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const t = bearerToken(req);
  if (!t) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  try {
    const payload = verifySession(t, jwtSecret);
    const signer = normalizeWalletId(payload.sub);
    if (analyticsManagerWallets.size === 0 || !analyticsManagerWallets.has(signer)) {
      res.status(403).json({ error: "not_authorized_for_activity" });
      return;
    }
  } catch {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  next();
}

/** Game / ops admin (`ADMIN_ADDRESSES` in `config.ts`), not analytics managers. */
function requireSystemAdminWallet(req: Request, res: Response, next: NextFunction): void {
  const t = bearerToken(req);
  if (!t) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  try {
    const payload = verifySession(t, jwtSecret);
    if (!isAdmin(payload.sub)) {
      res.status(403).json({ error: "forbidden" });
      return;
    }
    next();
  } catch {
    res.status(401).json({ error: "unauthorized" });
  }
}

async function sendTelegramFeedback(text: string): Promise<boolean> {
  if (!TELEGRAM_BOT_TOKEN || !TELEGRAM_CHAT_ID) {
    console.warn(
      "[feedback] Telegram env missing:",
      JSON.stringify({
        hasToken: Boolean(TELEGRAM_BOT_TOKEN),
        hasChatId: Boolean(TELEGRAM_CHAT_ID),
      })
    );
    return false;
  }
  // Token must stay literal (colon between id and secret); encoding breaks Telegram paths.
  const url = `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`;
  console.log(
    "[feedback] Telegram request:",
    JSON.stringify({
      urlHost: "api.telegram.org",
      chatIdMasked: maskSecret(TELEGRAM_CHAT_ID),
      textLength: text.length,
    })
  );
  try {
    const chatIdPayload =
      /^-?\d+$/.test(TELEGRAM_CHAT_ID) ? Number(TELEGRAM_CHAT_ID) : TELEGRAM_CHAT_ID;
    const resp = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        chat_id: chatIdPayload,
        text,
        disable_web_page_preview: true,
      }),
    });
    const bodyText = await resp.text();
    console.log(
      "[feedback] Telegram response:",
      JSON.stringify({
        ok: resp.ok,
        status: resp.status,
        statusText: resp.statusText,
        body: bodyText.slice(0, 400),
      })
    );
    return resp.ok;
  } catch (err) {
    console.error("[feedback] Telegram fetch error:", err);
    return false;
  }
}

function notifyUsernameSet(wallet: string, username: string): void {
  void sendTelegramPlainText(`Name Update:\n${wallet} -> ${username}`, "username");
}

app.get("/api/canvas/leaderboard", (_req, res) => {
  try {
    const top = getTopMazeRecords(10);
    res.json({ leaderboard: top });
  } catch (err) {
    console.error("[canvas/leaderboard]", err);
    res.status(500).json({ error: "internal" });
  }
});

// wilds: public ranked board (today + all time) for the site and stream overlay (404 when off)
app.get("/api/wilds/leaderboard", (_req, res) => {
  try {
    const board = getWildsLeaderboardJson();
    if (!board) {
      res.status(404).json({ error: "wilds_disabled" });
      return;
    }
    res.set("Cache-Control", "public, max-age=10");
    res.json(board);
  } catch (err) {
    console.error("[wilds/leaderboard]", err);
    res.status(500).json({ error: "internal" });
  }
});

// worldcup: public read of the seasonal soccer tally (404 when disabled)
app.get("/api/worldcup/leaderboard", (_req, res) => {
  if (!WORLDCUP_ENABLED) {
    res.status(404).json({ error: "worldcup_disabled" });
    return;
  }
  try {
    res.json(getWorldcupLeaderboard());
  } catch (err) {
    console.error("[worldcup/leaderboard]", err);
    res.status(500).json({ error: "internal" });
  }
});

/** Live 1000×1000 PNG of the Pixel room floor (2 px per tile). Public read-only. */
app.get("/pixels.png", async (req, res) => {
  try {
    const { body, etag } = await getPixelBoardPngCached();
    if (req.headers["if-none-match"] === etag) {
      res.status(304).end();
      return;
    }
    res.set("Content-Type", "image/png");
    res.set("Cache-Control", "public, max-age=5");
    res.set("ETag", etag);
    res.send(body);
  } catch (err) {
    console.error("[pixels.png]", err);
    res.status(500).end();
  }
});

app.get("/api/nim/payout-balance", async (_req, res) => {
  const result = await resolvePayoutBalanceApi();
  res.status(result.status).json(result.body);
});

/** Payout-service → event log bridge for `/analytics` (bearer: `PAYOUT_SERVICE_API_SECRET`). */
app.post(
  "/internal/v1/payout-analytics-events",
  requirePayoutServiceBearer,
  handlePayoutAnalyticsEventPost
);

/** Payout-service sync: wallets with an active mining restriction (block-claim payouts held). */
app.get(
  "/internal/v1/mining-banned-wallets",
  requirePayoutServiceBearer,
  (_req, res) => {
    res.json({ wallets: listMiningPayoutHeldWalletKeys() });
  }
);

/**
 * Pending payout data.
 * Without `Authorization: Bearer <jwt>`: aggregate summary only (no per-wallet rows).
 * With valid session: analytics manager wallets get the global queue + history
 * (`mode: "admin"`, capped at 10 pending + 5 completed rows). Use `?adminPanel=1` with
 * a manager JWT for a fast embed (totals, per-recipient pending summary, recent history text only, no identicons).
 * Other wallets get only jobs for `sub`, capped the same way.
 */
app.get("/api/nim/payouts", async (req, res) => {
  try {
    const t = bearerToken(req);
    if (req.headers.authorization) {
      if (!t) {
        res.status(401).json({ error: "unauthorized" });
        return;
      }
      try {
        const payload = verifySession(t, jwtSecret);
        const addr = normalizeWalletId(String(payload.sub || "").trim());
        if (!addr) {
          res.status(401).json({ error: "unauthorized" });
          return;
        }
        if (analyticsManagerWallets.has(addr)) {
          const rawPanel = req.query["adminPanel"];
          const adminPanelLite =
            typeof rawPanel === "string" &&
            (rawPanel === "1" || rawPanel.toLowerCase() === "true");
          const snap = adminPanelLite
            ? await getPublicPendingAdminPanelSnapshot()
            : await getPublicPendingSnapshot();
          res.json({ mode: "admin" as const, ...snap });
        } else {
          res.json(await getPendingSnapshotForWallet(addr));
        }
      } catch {
        res.status(401).json({ error: "unauthorized" });
      }
      return;
    }
    res.json(await getPublicPendingSummary());
  } catch (err) {
    console.error("[nim/payouts]", err);
    res.status(500).json({ error: "internal" });
  }
});

/** @deprecated Use `GET /api/nim/payouts`. */
app.get("/api/nim/pending-payouts", (req, res) => {
  const i = req.originalUrl.indexOf("?");
  const q = i >= 0 ? req.originalUrl.slice(i) : "";
  res.redirect(301, `/api/nim/payouts${q}`);
});

app.post(
  "/api/nim/manual-bulk-payout",
  requireAnalyticsWalletAdmin,
  async (req, res) => {
    try {
      const body = req.body as { recipient?: string };
      const recipient = String(body?.recipient || "").trim();
      if (!recipient) {
        res.status(400).json({ error: "missing_recipient" });
        return;
      }
      const out = await triggerManualBulkPayout(recipient);
      res.json(out);
    } catch (err) {
      const code = err instanceof Error ? err.message : "internal";
      if (code === "no_pending_jobs") {
        res.status(400).json({ error: code });
        return;
      }
      if (code === "wallet_payout_race_retry") {
        res.status(409).json({ error: code });
        return;
      }
      if (code === "invalid_recipient" || code === "nim_payout_not_configured") {
        res.status(400).json({ error: code });
        return;
      }
      console.error("[nim/manual-bulk-payout]", err);
      res.status(503).json({ error: "payout_failed", detail: code });
    }
  }
);

/**
 * The signed-in player's own stats (earnings, activity, achievements, share card).
 * Built from existing stores; cached per wallet (see `playerStats.ts`).
 */
app.get("/api/me/stats", requireJwt, async (req, res) => {
  const wallet = jwtAddressFromReq(req);
  if (!wallet) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  try {
    res.set("Cache-Control", "private, max-age=30");
    fireAchievementEvent(wallet, "stats_opened", (unlocks) => deliverAchievementUnlocksForWallet(wallet, unlocks));
    res.json(await getPlayerStats(wallet));
  } catch (err) {
    console.error("[me/stats]", err);
    res.status(500).json({ error: "internal" });
  }
});

/** Player stats page; data from `GET /api/me/stats` (signed out: queue summary from `/api/nim/payouts`). */
app.get("/stats", (req, res) => {
  res.type("html").send(playerStatsPageHtml(requestTranslator(req)));
});

/** @deprecated Renamed to `GET /stats` (was the pending-payouts table). */
app.get(["/payouts", "/pending-payouts"], (_req, res) => {
  res.redirect(301, "/stats");
});

/**
 * Dashboard-ready analytics from event logs.
 * Query: days (1–30), sessions (1–1000), payouts (1–1000).
 * Optional whole-period UTC filters: `day=YYYY-MM-DD`, `month=YYYY-MM` (mutually exclusive; month wins if both).
 * Extra query keys (e.g. `view`) are ignored.
 */
app.get("/api/analytics/overview", requireAnalyticsWallet, async (req, res) => {
  const maxDays = Math.min(30, Math.max(1, Number(req.query.days) || 7));
  const sessionLimit = Math.min(1000, Math.max(1, Number(req.query.sessions) || 300));
  const payoutLimit = Math.min(1000, Math.max(1, Number(req.query.payouts) || 300));
  const tw = parseAnalyticsTimeWindowFromQuery(req.query);
  if (!tw.ok) {
    res.status(400).json({ error: tw.error });
    return;
  }
  try {
    if (!isAnalyticsServiceClientConfigured()) {
      res.status(503).json({ error: "analytics_service_unavailable" });
      return;
    }
    const analytics = await fetchEventLogAnalyticsSnapshot(
      maxDays,
      sessionLimit,
      payoutLimit,
      tw.range
    );
    if (!analytics.ok) {
      console.error("[analytics/overview]", analytics.error);
      res.status(503).json({ error: "analytics_service_unavailable" });
      return;
    }
    res.json(analytics.value);
  } catch (err) {
    console.error("[analytics/overview]", err);
    res.status(500).json({ error: "internal" });
  }
});

/**
 * Build (and optionally send) the end-of-day Telegram stats report on demand, for verifying
 * the report without waiting for the scheduled 00:00 UTC run.
 * Query: `day=YYYY-MM-DD` (UTC; defaults to the previous UTC day), `send=1` to actually push to Telegram.
 */
app.post("/api/admin/daily-stats/send", requireAnalyticsWalletAdmin, async (req, res) => {
  const dayParam = typeof req.query.day === "string" ? req.query.day : "";
  let dayStartMs: number;
  if (dayParam) {
    const parsed = parseUtcDayStartMs(dayParam);
    if (parsed == null) {
      res.status(400).json({ error: "invalid day (expected YYYY-MM-DD)" });
      return;
    }
    dayStartMs = parsed;
  } else {
    dayStartMs = previousUtcDayStartMs(Date.now());
  }
  const doSend = req.query.send === "1" || req.query.send === "true";
  try {
    const report = doSend
      ? await sendDailyStatsReport(dayStartMs)
      : await buildDailyStatsReport(dayStartMs);
    res.json({
      sent: doSend,
      aggregate: report.aggregate,
      message: report.message,
      worldcupMessage: report.worldcupMessage,
    });
  } catch (err) {
    console.error("[daily-stats] manual report", err);
    res.status(500).json({ error: "internal" });
  }
});

app.get("/api/analytics/auth-status", (req: Request, res: Response) => {
  res.json(analyticsAuthStatus(req));
});

app.get("/api/analytics/authorized-wallets", requireAnalyticsWalletAdmin, (_req, res) => {
  res.json({
    wallets: Array.from(analyticsAuthorizedWallets.values()),
    managerWallets: Array.from(analyticsManagerWallets.values()),
  });
});

app.post("/api/analytics/authorized-wallets", requireAnalyticsWalletAdmin, (req, res) => {
  const wallet = normalizeWalletId(String((req.body as Record<string, unknown>)?.wallet ?? ""));
  if (!wallet) {
    res.status(400).json({ error: "missing_wallet" });
    return;
  }
  analyticsAuthorizedWallets.add(wallet);
  try {
    saveAnalyticsAllowlistToDisk(analyticsAuthorizedWallets, analyticsManagerWallets);
  } catch (err) {
    analyticsAuthorizedWallets.delete(wallet);
    console.error("[analytics/authorized-wallets] persist failed", err);
    res.status(500).json({ error: "persist_failed" });
    return;
  }
  res.json({ ok: true, wallets: Array.from(analyticsAuthorizedWallets.values()) });
});

app.delete(
  "/api/analytics/authorized-wallets",
  requireAnalyticsWalletAdmin,
  (req, res) => {
    const wallet = normalizeWalletId(
      String((req.body as Record<string, unknown>)?.wallet ?? "")
    );
    if (!wallet) {
      res.status(400).json({ error: "missing_wallet" });
      return;
    }
    const removed = analyticsAuthorizedWallets.delete(wallet);
    if (removed) {
      try {
        saveAnalyticsAllowlistToDisk(analyticsAuthorizedWallets, analyticsManagerWallets);
      } catch (err) {
        analyticsAuthorizedWallets.add(wallet);
        console.error("[analytics/authorized-wallets] persist failed", err);
        res.status(500).json({ error: "persist_failed" });
        return;
      }
    }
    res.json({ ok: true, removed, wallets: Array.from(analyticsAuthorizedWallets.values()) });
  }
);

/**
 * Daily counts + recent `/analytics` SPA beacons (`POST /api/analytics/page-view`), UTC days / newest first.
 * Manager wallets only. `recent` = max rows (1–500, default 120). Recent rows include `identicon` when `wallet` is set;
 * anonymous rows include `anonReason` (`no_token` | `invalid_session` | `not_on_allowlist` | `legacy`).
 */
app.get("/api/analytics/page-views", requireAnalyticsWalletAdmin, async (req, res) => {
  const days = Math.min(90, Math.max(1, Number(req.query.days) || 14));
  const recentRaw = req.query.recent;
  const recentParsed = Number(recentRaw);
  const recentLimit =
    recentRaw === undefined || recentRaw === "" || Number.isNaN(recentParsed)
      ? 120
      : Math.min(500, Math.max(0, Math.floor(recentParsed)));
  try {
    const byDay = getAnalyticsPageViewsByDay(days);
    if (recentLimit <= 0) {
      res.json({ byDay });
      return;
    }
    const rawRecent = getRecentAnalyticsPageViews(recentLimit);
    const iconCache = new Map<string, string>();
    for (const row of rawRecent) {
      if (!row.wallet || iconCache.has(row.wallet)) continue;
      try {
        iconCache.set(row.wallet, await nimiqIdenticonDataUrl(row.wallet));
      } catch {
        iconCache.set(row.wallet, "");
      }
    }
    const recent = rawRecent.map((row) => {
      const identity = row.wallet ? adminPlayerIdentity(row.wallet) : null;
      return {
        t: row.t,
        wallet: row.wallet,
        identicon: row.wallet ? (iconCache.get(row.wallet) ?? "") : "",
        anonReason: row.wallet ? null : row.anonReason,
        ...(identity
          ? {
              username: identity.username,
              displayName: identity.displayName,
              profilePath: identity.profilePath,
            }
          : {}),
      };
    });
    res.json({ byDay, recent });
  } catch (err) {
    console.error("[analytics/page-views]", err);
    res.status(500).json({ error: "internal" });
  }
});

/** Beacon from `/analytics` client: records time; wallet when Bearer is analytics-authorized. */
app.post("/api/analytics/page-view", (req, res) => {
  let wallet: string | null = null;
  let anonymousReason: AnalyticsPageViewAnonReason | null = null;
  const t = bearerToken(req);
  const tokenStr = t && String(t).trim() ? String(t).trim() : "";
  if (!tokenStr) {
    anonymousReason = "no_token";
  } else {
    try {
      const payload = verifySession(tokenStr, jwtSecret);
      const signer = normalizeWalletId(String(payload.sub || ""));
      if (!signer) {
        anonymousReason = "invalid_session";
      } else if (
        analyticsAuthorizedWallets.size > 0 &&
        analyticsAuthorizedWallets.has(signer)
      ) {
        wallet = signer;
      } else {
        anonymousReason = "not_on_allowlist";
      }
    } catch {
      anonymousReason = "invalid_session";
    }
  }
  recordAnalyticsPageViewEvent(wallet, wallet ? null : anonymousReason);
  res.json({ ok: true });
});

/** Analytics 2.0: range stats from the Analytics Service, with display names. */
app.get("/api/analytics/v2/stats", requireAnalyticsWallet, async (req, res) => {
  const from = String(req.query.from ?? "");
  const to = String(req.query.to ?? "");
  const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);
  if (!isDay(from) || !isDay(to) || from > to) {
    res.status(400).json({ error: "from and to must be YYYY-MM-DD, from <= to" });
    return;
  }
  if (!isAnalyticsServiceClientConfigured()) {
    res.status(503).json({ error: "analytics_service_unavailable" });
    return;
  }
  const r = await fetchAnalyticsStatsV2(from, to);
  if (!r.ok) {
    console.error("[analytics/v2/stats]", r.error);
    res.status(r.status === 400 ? 400 : 503).json({ error: r.status === 400 ? "bad_range" : "analytics_service_unavailable" });
    return;
  }
  res.json(r.value);
});

app.get("/analytics/v2", (_req, res) => {
  res.type("html").send(analyticsV2PageHtml());
});

/** Visual analytics page (supply `?token=...`). */
app.get("/analytics", (_req, res) => {
  res.type("html").send(analyticsPublicPageHtml());
});

/** Visual admin page for analytics wallet permissions. */
app.get("/admin", (_req, res) => {
  res.type("html").send(analyticsAdminPageHtml());
});

/** Server diagnostics (event loop, memory, in-process log ring); JWT must be `ADMIN_ADDRESSES`. */
app.get("/admin/system", (_req, res) => {
  res.type("html").send(adminSystemPageHtml());
});

app.get("/admin/settings", (_req, res) => {
  res.type("html").send(adminSettingsPageHtml());
});

app.get("/admin/header", (_req, res) => {
  res.type("html").send(adminHeaderPageHtml());
});

app.get("/admin/feedback", (_req, res) => {
  res.type("html").send(adminFeedbackPageHtml());
});

app.get("/admin/games", (_req, res) => {
  res.type("html").send(adminGamesPageHtml());
});

app.get("/admin/sound", (_req, res) => {
  res.type("html").send(adminSoundPageHtml());
});

app.get("/admin/campaign", (_req, res) => {
  res.type("html").send(adminCampaignPageHtml());
});

app.get("/admin/cosmetics", (_req, res) => {
  res.type("html").send(adminCosmeticsPageHtml());
});

app.get("/admin/pricing", (_req, res) => {
  res.type("html").send(adminPricingPageHtml());
});

app.get("/admin/rooms", (_req, res) => {
  res.type("html").send(adminRoomsPageHtml());
});

app.get("/admin/land", (_req, res) => {
  res.type("html").send(adminLandPageHtml());
});

app.get("/admin/chat", (_req, res) => {
  res.type("html").send(adminChatPageHtml());
});

app.get("/admin/moderation", (_req, res) => {
  res.type("html").send(adminModerationPageHtml());
});

app.get("/admin/user/:profile", (_req, res) => {
  res.type("html").send(adminUserPageHtml());
});

function parseAdminChatTs(raw: unknown): number | undefined {
  if (raw == null || raw === "") return undefined;
  const s = String(raw).trim();
  if (/^\d+$/.test(s)) {
    const n = Number(s);
    return Number.isFinite(n) ? n : undefined;
  }
  const d = Date.parse(s);
  return Number.isFinite(d) ? d : undefined;
}

type AdminChatPerson = {
  name: string;
  username: string | null;
  profilePath: string;
  muted: boolean;
  mutedAt: number | null;
};

/**
 * Names, profile links and mute state for every wallet a chat view shows, so
 * the page never has to download the full user list to render a sender.
 */
function adminChatPeople(wallets: Iterable<string>): Record<string, AdminChatPerson> {
  const mutedAt = new Map(
    listModerationSnapshot().channelMutes.map((m) => [m.address.toUpperCase(), m.at])
  );
  const out: Record<string, AdminChatPerson> = {};
  for (const raw of wallets) {
    const w = String(raw ?? "").trim();
    if (!w || out[w]) continue;
    const id = adminPlayerIdentity(w);
    const at = mutedAt.get(w.toUpperCase());
    out[w] = {
      name: id.displayName,
      username: id.username,
      profilePath: id.profilePath,
      muted: at != null,
      mutedAt: at ?? null,
    };
  }
  return out;
}

function adminChatRowWallets(rows: AdminChatMessageRow[]): string[] {
  const out: string[] = [];
  for (const r of rows) {
    out.push(r.fromAddress);
    if (r.toAddress) out.push(r.toAddress);
  }
  return out;
}

function adminRoomNames(): Record<string, string> {
  const names: Record<string, string> = {};
  for (const d of listDeletedRoomDefinitions()) names[d.id] = d.displayName || d.id;
  for (const d of listRoomDefinitions()) names[d.id] = d.displayName || d.id;
  return names;
}

/**
 * One call renders the whole `/admin/chat` view: a page of lines, room and
 * sender facets with counts, and names + mute state for everyone shown.
 * `user` accepts a wallet or a custom username.
 */
app.get("/api/admin/chat", requireSystemAdminWallet, async (req, res) => {
  const fromTs = parseAdminChatTs(req.query.from);
  const toTs = parseAdminChatTs(req.query.to);
  const roomId = String(req.query.roomId ?? "").trim() || undefined;
  const cursor = String(req.query.cursor ?? "").trim() || undefined;
  const q = String(req.query.q ?? "").trim().slice(0, 200) || undefined;
  const kindRaw = String(req.query.kind ?? "").trim();
  const kind = kindRaw === "whisper" || kindRaw === "all" ? kindRaw : "chat";
  const filteredOnly = req.query.filtered === "1" || req.query.filtered === "true";
  const limit = Number(req.query.limit);
  const userRaw = String(req.query.user ?? req.query.wallet ?? "").trim();
  let wallet: string | undefined;
  if (userRaw) {
    const resolved = resolveAdminPlayerTarget(userRaw);
    if (!resolved.ok) {
      res.status(400).json({ error: "user_not_found" });
      return;
    }
    wallet = resolved.wallet;
  }
  try {
    const out = await queryAdminChatMessages({
      fromTs,
      toTs,
      roomId,
      wallet,
      q,
      kind,
      filteredOnly,
      cursor,
      limit: Number.isFinite(limit) ? limit : undefined,
    });
    const people = adminChatPeople([
      ...adminChatRowWallets(out.messages),
      ...out.facets.senders.map((s) => s.wallet),
      ...(wallet ? [wallet] : []),
    ]);
    res.json({ ...out, wallet: wallet ?? null, people, roomNames: adminRoomNames() });
  } catch (e) {
    console.error("[api/admin/chat]", e);
    res.status(500).json({ error: "internal" });
  }
});

app.get("/api/admin/chat/substitutions", requireSystemAdminWallet, (_req, res) => {
  res.json({ substitutions: listChatSubstitutions() });
});

app.post("/api/admin/chat/substitutions", requireSystemAdminWallet, (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const result = addChatSubstitution({
    trigger: String(body.trigger ?? ""),
    replacement: String(body.replacement ?? ""),
    enabled: body.enabled === undefined ? undefined : Boolean(body.enabled),
  });
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.status(201).json({ substitution: result.value });
});

app.put("/api/admin/chat/substitutions/:id", requireSystemAdminWallet, (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const patch: { trigger?: string; replacement?: string; enabled?: boolean } = {};
  if (body.trigger !== undefined) patch.trigger = String(body.trigger);
  if (body.replacement !== undefined) patch.replacement = String(body.replacement);
  if (body.enabled !== undefined) patch.enabled = Boolean(body.enabled);
  const result = patchChatSubstitution(String(req.params.id ?? ""), patch);
  if (!result.ok) {
    res.status(result.error === "not_found" ? 404 : 400).json({ error: result.error });
    return;
  }
  res.json({ substitution: result.value });
});

app.delete("/api/admin/chat/substitutions/:id", requireSystemAdminWallet, (req, res) => {
  const result = removeChatSubstitution(String(req.params.id ?? ""));
  if (!result.ok) {
    res.status(result.error === "not_found" ? 404 : 400).json({ error: result.error });
    return;
  }
  res.json({ ok: true });
});

app.get("/api/admin/chat/message", requireSystemAdminWallet, async (req, res) => {
  const roomId = String(req.query.roomId ?? "").trim();
  const fromAddress = String(req.query.fromAddress ?? "").trim();
  const at = Number(req.query.at);
  const kindRaw = String(req.query.kind ?? "").trim();
  if (!roomId || !fromAddress || !Number.isFinite(at)) {
    res.status(400).json({ error: "invalid_query" });
    return;
  }
  try {
    const message = await getAdminChatMessageDetail({
      roomId,
      fromAddress,
      at,
      kind: kindRaw === "whisper" || kindRaw === "chat" ? kindRaw : undefined,
    });
    if (!message) {
      res.status(404).json({ error: "not_found" });
      return;
    }
    const people = adminChatPeople([
      ...adminChatRowWallets([message, ...message.context]),
      ...message.audienceLive,
      ...message.audienceBacklog,
    ]);
    res.json({ message, people });
  } catch (e) {
    console.error("[api/admin/chat/message]", e);
    res.status(500).json({ error: "internal" });
  }
});

app.get("/advertise", (_req, res) => {
  res.type("html").send(advertisePageHtml());
});

registerDocsRoutes(app);
// In a post on X: whatever everybody can play in the Arcade, and the Arcade.
registerPostRoutes(app, resolvePublicBaseUrl(NODE_ENV), (place) => arcadeForAnybody() && (place === "arcade" ? arcadeHasGames() : place === "big-bounce" ? communityGameIsOn(place) : hallGameInArcade(place)));

app.get("/advertise/how-it-works", (_req, res) => {
  res.type("html").send(advertiseGuidePageHtml());
});

ensureCampaignUploadsDir();
app.use(
  "/advertise/uploads",
  express.static(campaignUploadsDir(), {
    maxAge: "7d",
    immutable: true,
    fallthrough: false,
  })
);

/** Who asks, and how often, is settled before the picture is read. Advertising needs a wallet, so guests are refused. */
function mayUploadCampaignImage(req: Request, res: Response, next: NextFunction): void {
  const address = jwtAddressFromReq(req);
  if (!address || address.startsWith("guest:")) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  const retryAfterMs = takeCampaignImageUploadTurn(normalizeWalletId(address), Date.now());
  if (retryAfterMs > 0) {
    res.status(429).json({ error: "rate_limited", retryAfterMs });
    return;
  }
  next();
}

app.post(
  "/api/advertise/campaigns/upload-image",
  mayUploadCampaignImage,
  campaignImageUploadRaw,
  (req, res) => {
  const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  const parsed = parseCampaignImageBuffer(buffer);
  if ("error" in parsed) {
    res.status(400).json({ error: parsed.error });
    return;
  }
  try {
    const imageUrl = saveCampaignImageUpload(parsed.buffer, parsed.format);
    res.status(201).json({ imageUrl });
  } catch (e) {
    console.error("[api/advertise/upload-image]", e);
    res.status(500).json({ error: "upload_failed" });
  }
  }
);

app.get("/api/advertise/meta", (_req, res) => {
  const luna = billboardSlotPriceLuna();
  const nimWhole = luna / 100_000n;
  const nimFrac = Number(luna % 100_000n) / 100_000;
  const priceNimLabel =
    nimFrac > 0 ? `${nimWhole}.${String(nimFrac).slice(2, 7)}` : String(nimWhole);
  const minFundLuna = campaignMinimumFundLuna();
  const minFundWhole = minFundLuna / 100_000n;
  const minFundFrac = Number(minFundLuna % 100_000n) / 100_000;
  const minFundNimLabel =
    minFundFrac > 0
      ? `${minFundWhole}.${String(minFundFrac).slice(2, 7)}`
      : String(minFundWhole);
  const exampleFundNim = nimFor24hVisibility();
  res.json({
    priceLuna: luna.toString(),
    priceNimLabel,
    durationDays: Math.round(billboardSlotDurationMs() / (24 * 60 * 60 * 1000)),
    extendSlotPriceNimLabel: priceNimLabel,
    billboard: billboardImageSpecForApi(),
    fundRecipientAddress: ADVERTISE_FUND_RECIPIENT_ADDRESS,
    placementModes: campaignPlacementModesForApi(),
    slideDwellTiers: campaignSlideDwellTiersForApi(),
    visibilityEconomics: campaignVisibilityEconomicsForApi(),
    minimumFundNimLabel: minFundNimLabel,
    noMinimumFund: minFundLuna <= 1n,
    exampleFundNim24h: exampleFundNim,
    fundEstimateExample: estimateCampaignDurationForApi(
      exampleFundNim,
      10
    ),
    paymentIntentConfigured: Boolean(
      process.env.PAYMENT_INTENT_SERVICE_URL?.trim() &&
        process.env.PAYMENT_INTENT_API_SECRET?.trim()
    ),
  });
});

app.get("/api/advertise/estimate", (req, res) => {
  const fundRaw = String(req.query.fundNim ?? "").trim();
  const dwellQ = req.query.dwellSec;
  if (!/^\d+(\.\d+)?$/.test(fundRaw)) {
    res.status(400).json({ error: "invalid_fund_nim" });
    return;
  }
  let dwellSec: number | undefined;
  if (dwellQ !== undefined && dwellQ !== "") {
    const dwellRaw = Number(dwellQ);
    if (!isCampaignSlideDwellSec(dwellRaw)) {
      res.status(400).json({ error: "invalid_dwell_sec" });
      return;
    }
    dwellSec = Math.floor(dwellRaw);
  }
  res.json(estimateCampaignDurationForApi(Number(fundRaw), dwellSec));
});

type CampaignAdvertisePortal = CampaignPublic & {
  inRotationSet: boolean;
  analytics: CampaignAnalyticsSummary;
  prepaid: CampaignPrepaidDisplay;
};

function campaignTotalFundedLuna(campaignId: string): bigint {
  return sumCampaignFundingLuna(campaignId);
}

function enrichCampaignPrepaid(campaign: CampaignPublic): CampaignPrepaidDisplay {
  const totalFundedLuna = campaignTotalFundedLuna(campaign.id);
  return campaignPrepaidDisplayForApi({
    balanceLuna: campaign.balanceLuna,
    totalFundedLuna: totalFundedLuna > 0n ? totalFundedLuna : null,
    status: campaign.status,
    formatNim: formatLunaAsNimLabel,
  });
}

function enrichCampaignForAdvertisePortal(
  campaign: CampaignPublic,
  liveCampaignIds?: Set<string>
): CampaignAdvertisePortal {
  const inRotationSet =
    campaign.status === "approved" &&
    (liveCampaignIds
      ? liveCampaignIds.has(campaign.id)
      : listRotationSetIdsContainingCampaign(campaign.id).length > 0);
  return {
    ...campaign,
    inRotationSet,
    analytics: getCampaignAnalyticsSummary(campaign.id),
    prepaid: enrichCampaignPrepaid(campaign),
  };
}

app.get("/api/advertise/campaigns", requireJwt, async (req, res) => {
  const sub = jwtAddressFromReq(req);
  const signer = normalizeWalletId(sub ?? "");
  if (!signer) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  try {
    await syncOwnerCampaignsPaymentStatus(signer);
    const liveIds = campaignIdsInRotationSets();
    res.json({
      campaigns: listCampaignsForOwner(signer).map((c) =>
        enrichCampaignForAdvertisePortal(c, liveIds)
      ),
    });
  } catch (e) {
    console.error("[api/advertise/campaigns]", e);
    res.status(500).json({ error: "internal" });
  }
});

app.post("/api/advertise/campaigns", requireJwt, (req, res) => {
  const sub = jwtAddressFromReq(req);
  const signer = normalizeWalletId(sub ?? "");
  if (!signer) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  const body = req.body as Record<string, unknown> | null;
  const input = {
    projectName: String(body?.projectName ?? ""),
    miniappTargetUrl: String(body?.miniappTargetUrl ?? ""),
    imageUrl: String(body?.imageUrl ?? ""),
    displayIntervalSec: Number(body?.displayIntervalSec ?? 10),
  };
  const valid = validateCampaignInput(input);
  if (!valid.ok) {
    res.status(400).json({ error: valid.error });
    return;
  }
  const created = createCampaign(signer, input);
  if (!created) {
    res.status(400).json({ error: "invalid_campaign" });
    return;
  }
  res.status(201).json({ campaign: enrichCampaignForAdvertisePortal(created) });
});

app.get("/api/advertise/campaigns/:id/transactions", requireJwt, (req, res) => {
  const sub = jwtAddressFromReq(req);
  const signer = normalizeWalletId(sub ?? "");
  if (!signer) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  const campaignId = String(req.params.id ?? "");
  const campaign = getCampaignForOwner(campaignId, signer);
  if (!campaign) {
    res.status(404).json({ error: "not_found" });
    return;
  }
  res.json({ transactions: listCampaignTransactions(campaignId) });
});

app.get("/api/advertise/campaigns/:id", requireJwt, (req, res) => {
  const sub = jwtAddressFromReq(req);
  const signer = normalizeWalletId(sub ?? "");
  if (!signer) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  const campaign = getCampaignForOwner(String(req.params.id ?? ""), signer);
  if (!campaign) {
    res.status(404).json({ error: "not_found" });
    return;
  }
  res.json({ campaign: enrichCampaignForAdvertisePortal(campaign) });
});

app.put("/api/advertise/campaigns/:id", requireJwt, (req, res) => {
  const sub = jwtAddressFromReq(req);
  const signer = normalizeWalletId(sub ?? "");
  if (!signer) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  const body = req.body as Record<string, unknown> | null;
  const campaignId = String(req.params.id ?? "");
  if (body && Object.prototype.hasOwnProperty.call(body, "imageUrl")) {
    if (!isCampaignCreativeUploadUrl(String(body.imageUrl ?? ""))) {
      res.status(400).json({ error: "invalid_image_url" });
      return;
    }
  }
  const displayIntervalSec =
    body && body.displayIntervalSec !== undefined
      ? Number(body.displayIntervalSec)
      : undefined;
  let updated = updateCampaignDraft(campaignId, signer, {
    projectName:
      body && Object.prototype.hasOwnProperty.call(body, "projectName")
        ? String(body.projectName ?? "")
        : undefined,
    miniappTargetUrl:
      body && Object.prototype.hasOwnProperty.call(body, "miniappTargetUrl")
        ? String(body.miniappTargetUrl ?? "")
        : undefined,
    imageUrl:
      body && Object.prototype.hasOwnProperty.call(body, "imageUrl")
        ? String(body.imageUrl ?? "")
        : undefined,
    displayIntervalSec,
  });
  if (!updated && displayIntervalSec !== undefined) {
    updated = updateCampaignDisplayInterval(campaignId, signer, displayIntervalSec);
  }
  if (!updated) {
    res.status(400).json({ error: "update_failed" });
    return;
  }
  res.json({ campaign: enrichCampaignForAdvertisePortal(updated) });
});

app.post("/api/advertise/campaigns/:id/intent", requireJwt, async (req, res) => {
  const sub = jwtAddressFromReq(req);
  const signer = normalizeWalletId(sub ?? "");
  if (!signer) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  try {
    const body = (req.body ?? {}) as { amountNim?: string | number };
    let amountLuna: bigint | undefined;
    if (
      body.amountNim === undefined ||
      body.amountNim === null ||
      String(body.amountNim).trim() === ""
    ) {
      res.status(400).json({ error: "amount_required" });
      return;
    }
    const parsed = nimAmountToLuna(String(body.amountNim));
    if (!parsed) {
      res.status(400).json({ error: "invalid_amount" });
      return;
    }
    amountLuna = parsed;
    const result = await createCampaignPaymentIntent(
      String(req.params.id ?? ""),
      signer,
      amountLuna
    );
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    const luna = /^\d+$/.test(result.intent.amountLuna)
      ? BigInt(result.intent.amountLuna)
      : amountLuna!;
    const amountNimLabel = formatLunaAsNimLabel(luna);
    res.json({
      campaign: enrichCampaignForAdvertisePortal(result.campaign),
      intent: {
        ...result.intent,
        amountLuna: luna.toString(),
        amountNimLabel,
      },
    });
  } catch (e) {
    console.error("[api/advertise/intent]", e);
    res.status(500).json({ error: "internal" });
  }
});

app.get("/api/advertise/campaigns/:id/intent", requireJwt, async (req, res) => {
  const sub = jwtAddressFromReq(req);
  const signer = normalizeWalletId(sub ?? "");
  if (!signer) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  try {
    const campaign = getCampaignForOwner(String(req.params.id ?? ""), signer);
    if (!campaign) {
      res.status(404).json({ error: "not_found" });
      return;
    }
    if (!campaign.intentId) {
      res.status(404).json({ error: "no_intent" });
      return;
    }
    const pi = await getPaymentIntent(campaign.intentId);
    if (!pi.ok) {
      const status = pi.status === 404 ? 404 : 400;
      res.status(status).json({ error: pi.error });
      return;
    }
    const amountNimLabel = formatLunaAsNimLabel(pi.intent.amountLuna);
    res.json({
      campaign: enrichCampaignForAdvertisePortal(campaign),
      intent: {
        ...pi.intent,
        amountLuna: pi.intent.amountLuna,
        amountNimLabel,
      },
    });
  } catch (e) {
    console.error("[api/advertise/intent GET]", e);
    res.status(500).json({ error: "internal" });
  }
});

app.post("/api/advertise/campaigns/:id/sync", requireJwt, async (req, res) => {
  const sub = jwtAddressFromReq(req);
  const signer = normalizeWalletId(sub ?? "");
  if (!signer) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  try {
    const result = await syncCampaignPaymentStatus(
      String(req.params.id ?? ""),
      signer
    );
    if (!result.ok) {
      res.status(result.paymentPending ? 202 : 400).json({
        error: result.error,
        paymentPending: result.paymentPending ?? false,
        intentExpired: result.intentExpired ?? false,
        campaign: (() => {
          const c = getCampaignForOwner(String(req.params.id ?? ""), signer);
          return c ? enrichCampaignForAdvertisePortal(c) : null;
        })(),
      });
      return;
    }
    res.json({
      campaign: enrichCampaignForAdvertisePortal(result.campaign),
      paymentPending: result.paymentPending ?? false,
      topUpApplied: result.topUpApplied ?? false,
    });
  } catch (e) {
    console.error("[api/advertise/sync]", e);
    res.status(500).json({ error: "internal" });
  }
});

app.get(
  "/api/admin/advertise/campaigns/pending",
  requireSystemAdminWallet,
  (_req, res) => {
    res.json({ campaigns: listCampaignsPendingApproval() });
  }
);

app.get(
  "/api/admin/advertise/campaigns/:id/transactions",
  requireSystemAdminWallet,
  (req, res) => {
    const campaignId = String(req.params.id ?? "");
    if (!getCampaignById(campaignId)) {
      res.status(404).json({ error: "not_found" });
      return;
    }
    res.json({ transactions: listCampaignTransactions(campaignId) });
  }
);

app.post(
  "/api/admin/advertise/campaigns/:id/approve",
  requireSystemAdminWallet,
  async (req, res) => {
    try {
      const result = await approveCampaignForInGame(String(req.params.id ?? ""));
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.json({ campaign: result.campaign });
    } catch (e) {
      console.error("[api/admin/advertise/approve]", e);
      res.status(500).json({ error: "internal" });
    }
  }
);

app.post(
  "/api/admin/advertise/campaigns/:id/reject",
  requireSystemAdminWallet,
  async (req, res) => {
    try {
      const note =
        req.body && typeof req.body.note === "string" ? req.body.note : undefined;
      const result = await rejectCampaignForInGame(
        String(req.params.id ?? ""),
        note
      );
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.json({ campaign: result.campaign });
    } catch (e) {
      console.error("[api/admin/advertise/reject]", e);
      res.status(500).json({ error: "internal" });
    }
  }
);

app.patch(
  "/api/admin/advertise/campaigns/:id",
  requireSystemAdminWallet,
  async (req, res) => {
    try {
      const body = (req.body ?? {}) as {
        projectName?: string;
        miniappTargetUrl?: string;
        imageUrl?: string;
      };
      const patch: {
        projectName?: string;
        miniappTargetUrl?: string;
        imageUrl?: string;
      } = {};
      if (typeof body.projectName === "string") patch.projectName = body.projectName;
      if (typeof body.miniappTargetUrl === "string") {
        patch.miniappTargetUrl = body.miniappTargetUrl;
      }
      if (typeof body.imageUrl === "string") patch.imageUrl = body.imageUrl;
      const result = await adminUpdateCampaignDetailsForInGame(
        String(req.params.id ?? ""),
        patch
      );
      if (!result.ok) {
        const status =
          result.error === "campaign_not_found" ? 404 : 400;
        res.status(status).json({ error: result.error });
        return;
      }
      res.json({ campaign: result.campaign });
    } catch (e) {
      console.error("[api/admin/advertise/patch]", e);
      res.status(500).json({ error: "internal" });
    }
  }
);

app.post(
  "/api/admin/advertise/campaigns/:id/credit",
  requireSystemAdminWallet,
  async (req, res) => {
    try {
      const body = (req.body ?? {}) as { amountNim?: string | number };
      if (
        body.amountNim === undefined ||
        body.amountNim === null ||
        String(body.amountNim).trim() === ""
      ) {
        res.status(400).json({ error: "amount_required" });
        return;
      }
      const luna = nimAmountToLuna(String(body.amountNim));
      if (luna === null || luna < 1n) {
        res.status(400).json({ error: "invalid_amount" });
        return;
      }
      const result = await grantCampaignAdminCreditForInGame(
        String(req.params.id ?? ""),
        luna
      );
      if (!result.ok) {
        const status =
          result.error === "campaign_not_found" ? 404 : 400;
        res.status(status).json({ error: result.error });
        return;
      }
      res.json({ campaign: result.campaign });
    } catch (e) {
      console.error("[api/admin/advertise/credit]", e);
      res.status(500).json({ error: "internal" });
    }
  }
);

app.get("/api/admin/cosmetics/presets", requireSystemAdminWallet, (_req, res) => {
  res.json({ presets: listCosmeticPresets() });
});

app.get("/api/admin/cosmetics/catalog", requireSystemAdminWallet, (_req, res) => {
  res.json({ entries: listAdminCatalog() });
});

app.post("/api/admin/cosmetics/catalog", requireSystemAdminWallet, (req, res) => {
  const actor = jwtAddressFromReq(req);
  if (!actor) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  const body = (req.body ?? {}) as Record<string, unknown>;
  let priceLuna: bigint;
  try {
    priceLuna = BigInt(String(body.priceLuna ?? "0"));
  } catch {
    res.status(400).json({ error: "invalid_price" });
    return;
  }
  const result = createCatalogEntry(
    {
      cosmeticSku: String(body.cosmeticSku ?? ""),
      presetId: String(body.presetId ?? ""),
      displayName: String(body.displayName ?? ""),
      description: String(body.description ?? ""),
      collection: String(body.collection ?? ""),
      sortOrder: Number(body.sortOrder) || 0,
      priceLuna,
      cooldownSec:
        body.cooldownSec != null ? Number(body.cooldownSec) : undefined,
      durationSec:
        body.durationSec != null ? Number(body.durationSec) : undefined,
      roomCap: body.roomCap != null ? Number(body.roomCap) : undefined,
      deployRange:
        body.deployRange != null ? Number(body.deployRange) : undefined,
    },
    actor
  );
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.status(201).json({ entry: result.entry });
});

app.get("/api/admin/cosmetics/catalog/:sku", requireSystemAdminWallet, (req, res) => {
  const entry = getCatalogEntry(String(req.params.sku ?? ""));
  if (!entry) {
    res.status(404).json({ error: "not_found" });
    return;
  }
  res.json({ entry, changelog: getCatalogChangelog(entry.cosmeticSku) });
});

function sendPricingOverview(res: Response): void {
  res.json({ ...usdPricingOverview(), rateError: nimUsdRateLastError() });
}

app.get("/api/admin/cosmetics/pricing", requireSystemAdminWallet, (_req, res) => {
  sendPricingOverview(res);
});

app.put("/api/admin/cosmetics/pricing", requireSystemAdminWallet, (req, res) => {
  const actor = jwtAddressFromReq(req);
  if (!actor) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  const body = (req.body ?? {}) as Record<string, unknown>;
  const result = setUsdPricingSettings(actor, {
    enabled: body.enabled,
    usdByRarity: body.usdByRarity,
  });
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  sendPricingOverview(res);
});

app.post("/api/admin/cosmetics/pricing/refresh-rate", requireSystemAdminWallet, async (_req, res) => {
  await refreshNimUsdRate();
  sendPricingOverview(res);
});

app.put("/api/admin/cosmetics/catalog/:sku", requireSystemAdminWallet, (req, res) => {
  const actor = jwtAddressFromReq(req);
  if (!actor) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  const body = (req.body ?? {}) as Record<string, unknown>;
  const patch: Parameters<typeof updateCatalogEntry>[1] = {};
  if (body.displayName !== undefined) patch.displayName = String(body.displayName);
  if (body.description !== undefined) patch.description = String(body.description);
  if (body.collection !== undefined) patch.collection = String(body.collection);
  if (body.sortOrder !== undefined) patch.sortOrder = Number(body.sortOrder) || 0;
  if (body.priceLuna !== undefined) {
    try {
      patch.priceLuna = BigInt(String(body.priceLuna));
    } catch {
      res.status(400).json({ error: "invalid_price" });
      return;
    }
  }
  if (body.cooldownSec !== undefined) {
    patch.cooldownSec =
      body.cooldownSec === null ? null : Number(body.cooldownSec);
  }
  if (body.durationSec !== undefined) {
    patch.durationSec =
      body.durationSec === null ? null : Number(body.durationSec);
  }
  if (body.roomCap !== undefined) {
    patch.roomCap = body.roomCap === null ? null : Number(body.roomCap);
  }
  if (body.deployRange !== undefined) {
    patch.deployRange =
      body.deployRange === null ? null : Number(body.deployRange);
  }
  const result = updateCatalogEntry(String(req.params.sku ?? ""), patch, actor);
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.json({ entry: result.entry });
});

/**
 * Publish or archive many entries at once (`/admin/cosmetics` bulk bar). Same rules as the
 * single routes: publish takes drafts, archive takes published entries; anything else is
 * reported back in `skipped` instead of failing the batch.
 */
app.post("/api/admin/cosmetics/catalog/bulk", requireSystemAdminWallet, (req, res) => {
  const actor = jwtAddressFromReq(req);
  if (!actor) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  const body = (req.body ?? {}) as { action?: unknown; skus?: unknown };
  const action = body.action;
  if (action !== "publish" && action !== "archive") {
    res.status(400).json({ error: "invalid_action" });
    return;
  }
  if (!Array.isArray(body.skus) || body.skus.length === 0 || body.skus.length > 500) {
    res.status(400).json({ error: "invalid_skus" });
    return;
  }
  const done: string[] = [];
  const skipped: Array<{ sku: string; error: string }> = [];
  for (const raw of body.skus) {
    const sku = String(raw ?? "");
    const r = action === "publish" ? publishCatalogEntry(sku, actor) : archiveCatalogEntry(sku, actor);
    if (r.ok) done.push(r.entry.cosmeticSku);
    else skipped.push({ sku, error: r.error });
  }
  res.json({ action, done, skipped });
});

app.post(
  "/api/admin/cosmetics/catalog/:sku/publish",
  requireSystemAdminWallet,
  (req, res) => {
    const actor = jwtAddressFromReq(req);
    if (!actor) {
      res.status(401).json({ error: "unauthorized" });
      return;
    }
    const result = publishCatalogEntry(String(req.params.sku ?? ""), actor);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({ entry: result.entry });
  }
);

app.post(
  "/api/admin/cosmetics/catalog/:sku/archive",
  requireSystemAdminWallet,
  (req, res) => {
    const actor = jwtAddressFromReq(req);
    if (!actor) {
      res.status(401).json({ error: "unauthorized" });
      return;
    }
    const result = archiveCatalogEntry(String(req.params.sku ?? ""), actor);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({ entry: result.entry });
  }
);

app.post(
  "/api/admin/cosmetics/catalog/:sku/grant",
  requireSystemAdminWallet,
  (req, res) => {
    const actor = jwtAddressFromReq(req);
    if (!actor) {
      res.status(401).json({ error: "unauthorized" });
      return;
    }
    const wallet = String((req.body as { wallet?: string })?.wallet ?? "");
    const result = grantEntitlement(wallet, String(req.params.sku ?? ""), actor, "grant");
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({ ok: true, created: result.created });
  }
);

app.get("/api/cosmetics/shop", (_req, res) => {
  const entries = listPublishedShop();
  const byCollection = new Map<string, typeof entries>();
  for (const e of entries) {
    const key = e.collection.trim() || "General";
    const list = byCollection.get(key) ?? [];
    list.push(e);
    byCollection.set(key, list);
  }
  const collections = [...byCollection.entries()]
    .sort(([a], [b]) => a.localeCompare(b, undefined, { sensitivity: "base" }))
    .map(([name, items]) => ({ name, items }));
  res.json({ collections });
});

app.get("/api/cosmetics/wardrobe", requireJwt, (req, res) => {
  const wallet = jwtAddressFromReq(req);
  if (!wallet) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  ensureAchievementRewardEntitlements(wallet);
  ensureDevWalletAllCosmeticEntitlements(wallet);
  res.json({
    entitlements: listEntitlements(wallet),
    loadout: getLoadout(wallet),
    shop: listWardrobeShop(wallet),
    featured: isShopPubliclyOpen() ? listDailyFeaturedShop(wallet) : [],
    freeItems: freeItemsOf(wallet),
  });
});

app.put("/api/cosmetics/loadout", requireJwt, (req, res) => {
  const wallet = jwtAddressFromReq(req);
  if (!wallet) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  const body = (req.body ?? {}) as { slot?: string; cosmeticSku?: string | null };
  const slot = String(body.slot ?? "") as PassiveSlot;
  const validSlots: PassiveSlot[] = ["aura", "nameplate", "chatBubble", "trail"];
  if (!validSlots.includes(slot)) {
    res.status(400).json({ error: "invalid_slot" });
    return;
  }
  const sku =
    body.cosmeticSku === null || body.cosmeticSku === undefined
      ? null
      : String(body.cosmeticSku);
  const result = setLoadoutSlot(wallet, slot, sku);
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  if (sku) {
    fireAchievementEvent(wallet, "equip_cosmetic");
    if (slot === "nameplate" || slot === "chatBubble") {
      recordFramedOrCaptionFromLoadout(wallet, slot, (unlocks) =>
        deliverAchievementUnlocksForWallet(wallet, unlocks)
      );
    }
    evaluateCosmeticsCatchUpAchievements(wallet, (unlocks) =>
      deliverAchievementUnlocksForWallet(wallet, unlocks)
    );
  }
  res.json({ loadout: getLoadout(wallet) });
});

app.get("/api/achievements/me", requireJwt, (req, res) => {
  const wallet = jwtAddressFromReq(req);
  if (!wallet) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  res.json(getAchievementsForWallet(wallet));
});

app.post("/api/cosmetics/unlock-intent", requireJwt, async (req, res) => {
  const wallet = jwtAddressFromReq(req);
  if (!wallet) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  const cosmeticSku = String((req.body as { cosmeticSku?: string })?.cosmeticSku ?? "");
  try {
    const result = await createCosmeticUnlockPaymentIntent(wallet, cosmeticSku);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    const luna = BigInt(result.intent.amountLuna);
    // Phone checkout: the QR opens this page inside Nimiq Pay, which sends the payment.
    const spaUrl = `${PUBLIC_BASE_URL.replace(/\/$/, "")}/pay/shaper/${encodeURIComponent(result.intent.intentId)}`;
    res.json({
      entry: result.entry,
      intent: {
        ...result.intent,
        amountNimLabel: formatLunaAsNimLabel(luna),
      },
      phonePay: {
        spaUrl,
        payDeepLink: buildQrPayLoginDeepLink(spaUrl),
        // What the checkout QR encodes: Nimiq Pay's scanner only reads payment links.
        requestLink: buildNimiqPaymentLink(result.intent.recipient, luna, result.intent.memo),
      },
    });
  } catch (e) {
    console.error("[api/cosmetics/unlock-intent]", e);
    res.status(500).json({ error: "internal" });
  }
});

/**
 * Phone checkout page (no sign-in): what to pay for one Cosmetic Unlock intent. Only intents
 * this server created. Any wallet may pay; the item unlocks for the wallet that opened checkout.
 */
app.get("/api/cosmetics/unlock-intent/:intentId/pay", async (req, res) => {
  try {
    const info = await getCosmeticUnlockPayInfo(String(req.params.intentId ?? ""));
    if (!info.ok) {
      res.status(info.error === "unknown_intent" ? 404 : 502).json({ error: info.error });
      return;
    }
    res.json({ ...info.pay, amountNimLabel: formatLunaAsNimLabel(BigInt(info.pay.amountLuna)) });
  } catch (e) {
    console.error("[api/cosmetics/unlock-intent/pay]", e);
    res.status(500).json({ error: "internal" });
  }
});

app.post("/api/cosmetics/unlock-sync", requireJwt, async (req, res) => {
  const wallet = jwtAddressFromReq(req);
  if (!wallet) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  const body = (req.body ?? {}) as { intentId?: string; cosmeticSku?: string };
  try {
    const result = await confirmCosmeticUnlockPaymentForSku(
      wallet,
      String(body.intentId ?? ""),
      String(body.cosmeticSku ?? "")
    );
    if (!result.ok) {
      const status = result.pending ? 202 : 400;
      res.status(status).json({ error: result.error, pending: result.pending });
      return;
    }
    // Paid In Style + the in-game unlock message run in the granted handler (shared with the
    // server-side watcher), so they fire once whichever path confirmed first.
    res.json(result);
  } catch (e) {
    console.error("[api/cosmetics/unlock-sync]", e);
    res.status(500).json({ error: "internal" });
  }
});

registerMembershipRoutes(app, {
  requireJwt,
  walletOf: jwtAddressFromReq,
  ownedRoomLimit,
  publicBaseUrl: () => PUBLIC_BASE_URL,
});
registerMembershipDebugRoutes(app, {
  requireJwt,
  walletOf: jwtAddressFromReq,
  onChanged: notifyMembershipChanged,
});

app.post("/api/unlock-pad/intent", requireJwt, async (req, res) => {
  const wallet = jwtAddressFromReq(req);
  if (!wallet) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  const body = (req.body ?? {}) as { roomId?: string; instanceId?: string };
  try {
    const result = await createUnlockPadPaymentIntent(
      wallet,
      String(body.roomId ?? ""),
      String(body.instanceId ?? "")
    );
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    const luna = BigInt(result.intent.amountLuna);
    res.json({
      config: result.config,
      intent: {
        ...result.intent,
        amountNimLabel: formatLunaAsNimLabel(luna),
      },
    });
  } catch (e) {
    console.error("[api/unlock-pad/intent]", e);
    res.status(500).json({ error: "internal" });
  }
});

app.post("/api/unlock-pad/sync", requireJwt, async (req, res) => {
  const wallet = jwtAddressFromReq(req);
  if (!wallet) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  const body = (req.body ?? {}) as {
    intentId?: string;
    roomId?: string;
    instanceId?: string;
  };
  try {
    const result = await confirmUnlockPadPayment(
      wallet,
      String(body.intentId ?? ""),
      String(body.roomId ?? ""),
      String(body.instanceId ?? "")
    );
    if (!result.ok) {
      const status = result.pending ? 202 : 400;
      res.status(status).json({ error: result.error, pending: result.pending });
      return;
    }
    if (result.granted) {
      recordTollCrossed(wallet, String(body.roomId ?? ""), (unlocks) =>
        deliverAchievementUnlocksForWallet(wallet, unlocks)
      );
    }
    res.json(result);
  } catch (e) {
    console.error("[api/unlock-pad/sync]", e);
    res.status(500).json({ error: "internal" });
  }
});

app.get("/api/admin/campaign/overview", requireSystemAdminWallet, (_req, res) => {
  const liveIds = campaignIdsInRotationSets();
  const enrich = (c: ReturnType<typeof listCampaignsPendingApproval>[number]) => {
    const txs = listCampaignTransactions(c.id);
    let totalFundedLuna = 0n;
    for (const t of txs) {
      try {
        totalFundedLuna += BigInt(t.amountLuna);
      } catch {
        /* ignore bad row */
      }
    }
    let remainingLuna = 0n;
    try {
      if (c.balanceLuna) remainingLuna = BigInt(c.balanceLuna);
    } catch {
      /* ignore */
    }
    const usedLuna =
      totalFundedLuna > remainingLuna ? totalFundedLuna - remainingLuna : 0n;
    const ownerId = adminPlayerIdentity(c.ownerWallet);
    return {
      ...c,
      ownerDisplayName: ownerId.displayName,
      ownerUsername: ownerId.username,
      ownerProfilePath: ownerId.profilePath,
      inRotationSet: liveIds.has(c.id),
      totalFundedLuna: totalFundedLuna.toString(),
      usedLuna: usedLuna.toString(),
      remainingLuna: remainingLuna.toString(),
      totalFundedNimLabel: formatLunaAsNimLabel(totalFundedLuna),
      usedNimLabel: formatLunaAsNimLabel(usedLuna),
      remainingNimLabel: formatLunaAsNimLabel(remainingLuna),
      analytics: getCampaignAnalyticsSummary(c.id),
      prepaid: enrichCampaignPrepaid(c),
    };
  };
  res.json({
    pendingCampaigns: listCampaignsPendingApproval().map(enrich),
    approvedCampaigns: listApprovedCampaigns().map(enrich),
    expiredCampaigns: listExpiredCampaigns().map(enrich),
    unfundedCampaigns: listUnfundedCampaigns().map(enrich),
    rotationSets: listRotationSets(),
    placeholders: BILLBOARD_ADVERTS_CATALOG.map((a) => ({
      id: a.id,
      name: a.name,
      imageUrl: a.slides[0] ?? "",
      visitUrl: a.visitUrl || a.miniappTargetUrl || "",
    })),
    audienceStatsAvailable: true,
  });
});

app.get(
  "/api/admin/campaign/rotation-sets/summary",
  requireSystemAdminWallet,
  (_req, res) => {
    res.json({ rotationSets: listRotationSetSummaries() });
  }
);

app.post("/api/admin/campaign/rotation-sets", requireSystemAdminWallet, (req, res) => {
  const body = req.body ?? {};
  const created = createRotationSet({
    name: String(body.name ?? ""),
    placeholderDwellSec:
      body.placeholderDwellSec !== undefined
        ? Number(body.placeholderDwellSec)
        : undefined,
    items: Array.isArray(body.items) ? body.items : undefined,
  });
  if (!created) {
    res.status(400).json({ error: "invalid_rotation_set" });
    return;
  }
  res.status(201).json({ rotationSet: created });
});

app.put(
  "/api/admin/campaign/rotation-sets/:id",
  requireSystemAdminWallet,
  (req, res) => {
    const id = String(req.params.id ?? "").trim();
    const body = req.body ?? {};
    let updated = updateRotationSetMeta(id, {
      name: body.name !== undefined ? String(body.name) : undefined,
      placeholderDwellSec:
        body.placeholderDwellSec !== undefined
          ? Number(body.placeholderDwellSec)
          : undefined,
    });
    if (!updated) {
      res.status(404).json({ error: "rotation_set_not_found" });
      return;
    }
    if (Array.isArray(body.items)) {
      updated = replaceRotationSetItems(id, body.items) ?? updated;
    }
    rebuildBillboardsForRotationSet(id);
    res.json({ rotationSet: getRotationSetById(id) });
  }
);

app.delete(
  "/api/admin/campaign/rotation-sets/:id",
  requireSystemAdminWallet,
  (req, res) => {
    const id = String(req.params.id ?? "").trim();
    if (!deleteRotationSet(id)) {
      res.status(404).json({ error: "rotation_set_not_found" });
      return;
    }
    res.json({ ok: true });
  }
);

app.get("/api/admin/payments/monitor", requireSystemAdminWallet, (_req, res) => {
  res.json(paymentMonitorSnapshot());
});

app.post("/api/admin/payments/monitor/test-alert", requireSystemAdminWallet, (_req, res) => {
  res.json({ queued: sendPaymentMonitorTestAlert() });
});

async function setupRows(services: ServiceRow[]): Promise<SetupRow[]> {
  const [recipients, payoutWallet] = await Promise.all([
    isPaymentIntentClientConfigured() ? getPaymentRecipients() : null,
    isPayoutServiceClientConfigured() ? getPayoutWalletAddress() : null,
  ]);
  const gold = getGoldRoomAdmin();
  return featureSetup({
    services,
    recipients,
    payoutWallet,
    usdRateKnown: getNimUsdRate() !== null,
    membership: getMembershipModeSetting(),
    patronsBoard: hasPatronsBoard(),
    goldRooms: gold?.mode ?? "off",
    goldSubs: gold?.subs.on ?? false,
    residentSet: residentWallet() !== null,
    landOpen: landMode() !== "off",
    integrationScopes: new Set([...integrationKeyConfig.keys.values()].flatMap((k) => [...k.scopes])),
    games: communityGameStates(),
    telegram: isTelegramConfigured(),
    restartHook: getDeployRestartHookSecret() !== null,
  });
}

app.get("/api/admin/system/snapshot", requireSystemAdminWallet, async (_req, res) => {
  try {
    const snapshot = getAdminSystemSnapshot();
    const [paymentIntent, payoutService, analyticsService, services] = await Promise.all([
      probePaymentIntentService(),
      probePayoutService(),
      probeAnalyticsService(),
      serviceRows(),
    ]);
    const setup = await setupRows(services);
    res.json({ ...snapshot, paymentIntent, payoutService, analyticsService, services, setup });
  } catch (e) {
    console.error("[api/admin/system/snapshot]", e);
    res.status(500).json({ error: "internal" });
  }
});

/** Record a minute of CPU samples to name the code behind stalls. Starting it briefly blocks the loop. */
app.post("/api/admin/system/cpu-recording", requireSystemAdminWallet, async (_req, res) => {
  const started = await startCpuRecording();
  res.status(started ? 202 : 409).json(cpuRecordingState());
});

/**
 * Send the stats report for the rolling last 24 hours to Telegram, on demand from `/admin/system`.
 * `preview=1` returns the built report without sending.
 */
/**
 * Send the hourly activity digest (rolling last 24h leaderboard) to Telegram.
 * `preview=1` returns the message without sending.
 */
app.post("/api/admin/system/hourly-activity/send", requireSystemAdminWallet, async (req, res) => {
  const preview = req.query.preview === "1" || req.query.preview === "true";
  try {
    if (preview) {
      const report = await buildHourlyActivityReport();
      res.json({ sent: false, message: report.message });
      return;
    }
    const report = await sendHourlyActivityReport();
    res.json({ sent: report.sent, message: report.message });
  } catch (e) {
    console.error("[api/admin/system/hourly-activity/send]", e);
    res.status(503).json({ error: "digest_unavailable" });
  }
});

app.post("/api/admin/system/daily-stats/send", requireSystemAdminWallet, async (req, res) => {
  const preview = req.query.preview === "1" || req.query.preview === "true";
  try {
    const report = preview
      ? await buildRolling24hReport()
      : await sendRolling24hReport();
    res.json({ sent: !preview, aggregate: report.aggregate, message: report.message });
  } catch (e) {
    console.error("[api/admin/system/daily-stats/send]", e);
    res.status(500).json({ error: "internal" });
  }
});

/** The Shaper's live state for `/admin/settings`: effective mode, env default, Shop gate. */
function shaperSettingsWire(): {
  shaperModeEffective: ShaperMode;
  shaperModeEnv: ShaperMode;
  shaperPublicReachable: boolean;
} {
  return {
    shaperModeEffective: shaperMode(),
    shaperModeEnv: shaperModeFromEnv(),
    shaperPublicReachable: isShaperReachable(),
  };
}

/** land: who can enter now, and what the deploy env would say, for `/admin/settings`. */
function landSettingsWire(): { landModeEffective: LandMode; landModeEnv: LandMode } {
  return { landModeEffective: landMode(), landModeEnv: landModeFromEnv() };
}

/** land: everything `/admin/land` shows. Names, prices and sales are saved through `PUT /api/admin/rooms/:id`. */
app.get("/api/admin/land", requireSystemAdminWallet, (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json({ mode: landMode(), defaults: getLandDefaults(), ...getLandAdminRooms() });
});

/** land: the price for every room that has none of its own. */
app.put("/api/admin/land/defaults", requireSystemAdminWallet, (req, res) => {
  const next = changePricing(getLandDefaults(), req.body, Date.now());
  if ("error" in next) {
    res.status(400).json(next);
    return;
  }
  patchAdminRuntimeSettings({ landDefaults: next });
  applyLandDefaults();
  res.json({ ok: true });
});

app.put("/api/admin/land/:roomId/zones/:zoneId", requireSystemAdminWallet, (req, res) => {
  const name = (req.body as { name?: unknown } | null)?.name;
  const problem =
    typeof name === "string"
      ? renameLandZone(String(req.params.roomId), Number(req.params.zoneId), name)
      : "Send a name.";
  if (problem) {
    res.status(400).json({ error: problem });
    return;
  }
  res.json({ ok: true });
});

/** goldRoom: who can gift, what is gold now, and what is waiting. */
app.get("/api/admin/gold-rooms", requireSystemAdminWallet, (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json(getGoldRoomAdmin());
});

app.put("/api/admin/gold-rooms", requireSystemAdminWallet, (req, res) => {
  const body = (req.body ?? {}) as { mode?: unknown; toPlaza?: unknown; subs?: { on?: unknown; usd?: unknown; dailyUsd?: unknown }; block?: { roomId?: unknown; zoneId?: unknown; on?: unknown } };
  if (body.mode === "public" || body.mode === "admin" || body.mode === "off") setGoldRoomMode(body.mode);
  else if (body.subs) {
    if (!setGoldSubSettings(body.subs)) {
      res.status(400).json({ error: "Each sub needs at least $0.01, and the daily limit must cover one sub." });
      return;
    }
  } else if (body.toPlaza === true) {
    if (!moveGoldToPlaza()) {
      res.status(400).json({ error: "Nothing to move: no gold room is on, or it is already in the public middle." });
      return;
    }
  } else if (body.block && Number.isInteger(body.block.zoneId) && Number(body.block.zoneId) > 0) {
    setGoldSpaceBlocked(String(body.block.roomId ?? ""), Number(body.block.zoneId), body.block.on === true);
  } else {
    res.status(400).json({ error: "Nothing to change." });
    return;
  }
  res.json({ ok: true });
});

/** land: payments that arrived after the land had gone to someone else. */
app.get("/api/admin/land/late", requireSystemAdminWallet, (_req, res) => {
  res.json({
    orders: getLandLateOrders().map(({ intentId, ...o }) => ({ ...o, txHash: intentId && paymentTxHash(intentId) })),
  });
});

app.post("/api/admin/land/late/:id/refunded", requireSystemAdminWallet, (req, res) => {
  const by = normalizeWalletId(jwtAddressFromReq(req) ?? "");
  if (!markLandOrderRefunded(String(req.params.id), by)) {
    res.status(404).json({ error: "not_found" });
    return;
  }
  res.json({ ok: true });
});

app.get("/api/admin/settings", requireSystemAdminWallet, (_req, res) => {
  res.json({
    ...getAdminRuntimeSettings(),
    ...shaperSettingsWire(),
    ...landSettingsWire(),
    buildUndoModeEffective: buildUndoMode(),
    streamObserverEnvConfigured: streamObserverEnvConfigured(),
    streamObserverAllowlistConfigured: streamObserverAllowlistConfigured(),
    tutorialEnvEnabled: isTutorialEnvEnabled(),
    shopEnvEnabled: isShopEnvEnabled(),
    aiKeyConfigured: isAiKeyConfigured(),
  });
});

app.put("/api/admin/settings", requireSystemAdminWallet, (req, res) => {
  const body = req.body as Record<string, unknown> | null;
  const patch: {
    playerUsernameSelfServiceEnabled?: boolean;
    streamObserverAddresses?: string;
    tutorialEnabled?: boolean;
    shopEnabled?: boolean;
    miningChallengeEnabled?: boolean;
    miningChallengeAdminSelfCheck?: boolean;
    shaperMode?: ShaperModeSetting | null;
    landMode?: LandModeSetting;
    membershipMode?: ShaperModeSetting;
    buildUndoMode?: BuildUndoModeSetting;
    publicRoomsHallEnabled?: boolean;
    holidayMode?: HolidayModeSetting;
    dayNightMode?: DayNightModeSetting;
    roomRecordingEnabled?: boolean;
    playTraceEnabled?: boolean;
    aiReviewEnabled?: boolean;
    playerBlocksEnabled?: boolean;
  } & Partial<Record<ConnectedModeKey, ShaperModeSetting>> = {};
  for (const key of PLAIN_SWITCHES) {
    if (body && Object.prototype.hasOwnProperty.call(body, key)) patch[key] = body[key] === true;
  }
  if (
    body &&
    Object.prototype.hasOwnProperty.call(body, "playerUsernameSelfServiceEnabled")
  ) {
    patch.playerUsernameSelfServiceEnabled =
      body.playerUsernameSelfServiceEnabled === true;
  }
  if (body && Object.prototype.hasOwnProperty.call(body, "streamObserverAddresses")) {
    try {
      patch.streamObserverAddresses = normalizeStreamObserverAddressesField(
        String(body.streamObserverAddresses ?? "")
      );
    } catch {
      res.status(400).json({ error: "invalid_stream_observer_address" });
      return;
    }
  }
  if (body && Object.prototype.hasOwnProperty.call(body, "tutorialEnabled")) {
    patch.tutorialEnabled = body.tutorialEnabled === true;
  }
  if (body && Object.prototype.hasOwnProperty.call(body, "shopEnabled")) {
    patch.shopEnabled = body.shopEnabled === true;
  }
  if (body && Object.prototype.hasOwnProperty.call(body, "publicRoomsHallEnabled")) {
    patch.publicRoomsHallEnabled = body.publicRoomsHallEnabled === true;
  }
  if (body && Object.prototype.hasOwnProperty.call(body, "miningChallengeEnabled")) {
    patch.miningChallengeEnabled = body.miningChallengeEnabled === true;
  }
  if (
    body &&
    Object.prototype.hasOwnProperty.call(body, "miningChallengeAdminSelfCheck")
  ) {
    patch.miningChallengeAdminSelfCheck = body.miningChallengeAdminSelfCheck === true;
  }
  if (body && Object.prototype.hasOwnProperty.call(body, "shaperMode")) {
    const mode = parseShaperModeSetting(body.shaperMode);
    if (!mode) {
      res.status(400).json({ error: "invalid_shaper_mode" });
      return;
    }
    patch.shaperMode = mode;
  }
  if (body && Object.prototype.hasOwnProperty.call(body, "landMode")) {
    const mode = parseLandModeSetting(body.landMode);
    if (!mode) {
      res.status(400).json({ error: "invalid_land_mode" });
      return;
    }
    patch.landMode = mode;
  }
  if (body && Object.prototype.hasOwnProperty.call(body, "membershipMode")) {
    const mode = parseShaperModeSetting(body.membershipMode);
    if (!mode) {
      res.status(400).json({ error: "invalid_membership_mode" });
      return;
    }
    patch.membershipMode = mode;
  }
  for (const key of CONNECTED_MODES) {
    if (!body || !Object.prototype.hasOwnProperty.call(body, key)) continue;
    const mode = parseShaperModeSetting(body[key]);
    if (!mode) {
      res.status(400).json({ error: "invalid_mode", key });
      return;
    }
    patch[key] = mode;
  }
  if (body && Object.prototype.hasOwnProperty.call(body, "buildUndoMode")) {
    const mode = parseShaperModeSetting(body.buildUndoMode);
    if (!mode) {
      res.status(400).json({ error: "invalid_build_undo_mode" });
      return;
    }
    patch.buildUndoMode = mode;
  }
  if (body && Object.prototype.hasOwnProperty.call(body, "holidayMode")) {
    const mode = parseHolidayModeSetting(body.holidayMode);
    if (!mode) {
      res.status(400).json({ error: "invalid_holiday_mode" });
      return;
    }
    patch.holidayMode = mode;
  }
  if (body && Object.prototype.hasOwnProperty.call(body, "dayNightMode")) {
    const mode = parseDayNightModeSetting(body.dayNightMode);
    if (!mode) {
      res.status(400).json({ error: "invalid_day_night_mode" });
      return;
    }
    patch.dayNightMode = mode;
  }
  const next =
    Object.keys(patch).length > 0
      ? patchAdminRuntimeSettings(patch)
      : getAdminRuntimeSettings();
  if (patch.publicRoomsHallEnabled !== undefined) applyPublicRoomsHallSetting();
  if (patch.landMode !== undefined) applyLandMode();
  if (CONNECTED_MODES.some((key) => patch[key] !== undefined)) connectedFeaturesChanged();
  if (patch.buildUndoMode !== undefined) forgetAllUndoSteps();
  if (patch.playerBlocksEnabled !== undefined) applyPlayerBlocksSetting();
  if (patch.holidayMode !== undefined) syncHolidayState();
  if (patch.dayNightMode !== undefined) syncDayNightState();
  let shaperMoved = 0;
  if (
    Object.prototype.hasOwnProperty.call(patch, "shopEnabled") ||
    Object.prototype.hasOwnProperty.call(patch, "shaperMode")
  ) {
    shaperMoved = evictShaperVisitorsWithoutAccess();
    broadcastShopAccessState();
  }
  res.json({
    ...next,
    ...shaperSettingsWire(),
    ...landSettingsWire(),
    buildUndoModeEffective: buildUndoMode(),
    shaperMoved,
    streamObserverEnvConfigured: streamObserverEnvConfigured(),
    streamObserverAllowlistConfigured: streamObserverAllowlistConfigured(),
    tutorialEnvEnabled: isTutorialEnvEnabled(),
    shopEnvEnabled: isShopEnvEnabled(),
    aiKeyConfigured: isAiKeyConfigured(),
  });
});

app.get("/api/admin/header-marquee", requireSystemAdminWallet, (_req, res) => {
  res.json(getHeaderMarqueeSettings());
});

app.put("/api/admin/header-marquee", requireSystemAdminWallet, (req, res) => {
  const body = req.body as Record<string, unknown> | null;
  if (!body || typeof body !== "object") {
    res.status(400).json({ error: "bad_body" });
    return;
  }
  const patch: Partial<HeaderMarqueeSettings> = {};
  if (Object.prototype.hasOwnProperty.call(body, "bannerEnabled")) {
    patch.bannerEnabled = body.bannerEnabled === true;
  }
  if (Object.prototype.hasOwnProperty.call(body, "loginStreakLeaderboardEnabled")) {
    patch.loginStreakLeaderboardEnabled =
      body.loginStreakLeaderboardEnabled === true;
  }
  if (Object.prototype.hasOwnProperty.call(body, "newsMessageEnabled")) {
    patch.newsMessageEnabled = body.newsMessageEnabled === true;
  }
  if (Object.prototype.hasOwnProperty.call(body, "newsMessages")) {
    patch.newsMessages = sanitizeNewsMessagesList(body.newsMessages);
  } else if (Object.prototype.hasOwnProperty.call(body, "newsMessage")) {
    patch.newsMessages = sanitizeNewsMessagesList([String(body.newsMessage ?? "")]);
  }
  if (Object.prototype.hasOwnProperty.call(body, "marqueeStreakSeconds")) {
    patch.marqueeStreakSeconds = Number(body.marqueeStreakSeconds);
  }
  if (Object.prototype.hasOwnProperty.call(body, "marqueeMessageSeconds")) {
    patch.marqueeMessageSeconds = Number(body.marqueeMessageSeconds);
  }
  res.json(patchHeaderMarqueeSettings(patch));
});

app.get("/api/header-marquee", async (_req, res) => {
  try {
    const settings = getHeaderMarqueeSettings();
    const leaderboard =
      settings.bannerEnabled && settings.loginStreakLeaderboardEnabled
        ? await getMarqueeLeaderboard()
        : [];
    const newsMessages = settings.newsMessageEnabled
      ? sanitizeNewsMessagesList(settings.newsMessages)
      : [];
    const visible = headerMarqueePublicVisible(
      settings,
      leaderboard.length > 0,
      newsMessages
    );
    res.json({
      visible,
      bannerEnabled: settings.bannerEnabled,
      loginStreakLeaderboardEnabled: settings.loginStreakLeaderboardEnabled,
      newsMessageEnabled: settings.newsMessageEnabled,
      newsMessages,
      marqueeStreakSeconds: settings.marqueeStreakSeconds,
      marqueeMessageSeconds: settings.marqueeMessageSeconds,
      leaderboard,
      announcements: headerAnnouncements.active(),
    });
  } catch (e) {
    console.error("[api/header-marquee]", e);
    res.status(500).json({ error: "internal" });
  }
});

/**
 * Integration Events (Nimiq Live, Resident): signed, scoped, idempotent requests for a
 * catalogued effect. See docs/integrations.md. Returns 404 when no Integration Key is set.
 */
const integrationKeyConfig = parseIntegrationKeys(process.env.NSPACE_INTEGRATION_KEYS);
if (integrationKeyConfig.rejected.length > 0) {
  console.warn(
    `[integrations] ignored NSPACE_INTEGRATION_KEYS entries (bad id or secret under 32 chars): ${integrationKeyConfig.rejected.join(", ")}`
  );
}
const handleIntegrationEvent = createIntegrationEventHandler({
  nowMs: () => Date.now(),
  showBanner: (a) => {
    headerAnnouncements.add(a);
    broadcastHeaderAnnouncement(a);
  },
  goldForSub: goldRoomForSub,
});
const integrationRawBody = express.raw({ type: () => true, limit: "16kb" });

app.post("/api/integrations/v1/events", integrationRawBody, (req, res) => {
  if (integrationKeyConfig.keys.size === 0) {
    res.status(404).json({ error: "not_configured" });
    return;
  }
  const raw: Buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  let body: unknown;
  try {
    body = JSON.parse(raw.toString("utf8"));
  } catch {
    res.status(400).json({ error: "bad_json" });
    return;
  }
  const parsed = parseIntegrationEvent(body);
  if (!parsed.ok) {
    res.status(400).json({ error: parsed.error });
    return;
  }
  const auth = verifyIntegrationRequest({
    keys: integrationKeyConfig.keys,
    keyId: req.get(INTEGRATION_HEADER_KEY),
    timestamp: req.get(INTEGRATION_HEADER_TIMESTAMP),
    signature: req.get(INTEGRATION_HEADER_SIGNATURE),
    method: req.method,
    path: "/api/integrations/v1/events",
    body: raw,
    nowMs: Date.now(),
    requiredScope: scopeForEventType(parsed.event.type),
  });
  if (!auth.ok) {
    res.status(auth.status).json({ error: auth.error });
    return;
  }
  const outcome = handleIntegrationEvent(auth.key.keyId, parsed.event);
  console.info(
    `[integrations] ${auth.key.keyId} ${parsed.event.type} ${parsed.event.idempotencyKey} -> ${outcome.status}${outcome.body.duplicate ? " (duplicate)" : ""}`
  );
  res.status(outcome.status).json(outcome.body);
});

/** goldRoom: where the Resident should be now, for the Resident and the stream. */
app.get("/api/integrations/v1/gold-room", (req, res) => {
  if (integrationKeyConfig.keys.size === 0) {
    res.status(404).json({ error: "not_configured" });
    return;
  }
  const auth = verifyIntegrationRequest({
    keys: integrationKeyConfig.keys,
    keyId: req.get(INTEGRATION_HEADER_KEY),
    timestamp: req.get(INTEGRATION_HEADER_TIMESTAMP),
    signature: req.get(INTEGRATION_HEADER_SIGNATURE),
    method: req.method,
    path: "/api/integrations/v1/gold-room",
    body: Buffer.alloc(0),
    nowMs: Date.now(),
    requiredScope: "gold-room.read",
  });
  if (!auth.ok) {
    res.status(auth.status).json({ error: auth.error });
    return;
  }
  res.setHeader("Cache-Control", "no-store");
  res.json({ now: getGoldRoomForIntegrations() });
});

/** Backward-compat redirect. */
app.get("/analytics/admin", (_req, res) => {
  res.redirect(302, "/admin");
});

/**
 * Known users for the builder-allowlist picker: recent players, anyone with a
 * custom username, room owners, and existing builders. Labels reuse the in-game
 * display-name resolution (custom username, else `NQAB…WXYZ` shorthand).
 */
app.get("/api/admin/users", requireSystemAdminWallet, (_req, res) => {
  const wallets = new Set<string>();
  const addWallet = (raw: string | null | undefined): void => {
    const w = String(raw ?? "")
      .replace(/\s+/g, "")
      .toUpperCase();
    if (/^NQ[0-9A-Z]{34}$/.test(w)) wallets.add(w);
  };
  // Not from the event logs: reading 30 days of them blocks the game loop for seconds.
  for (const addr of listRecentSessionAddresses(30 * 24 * 60 * 60 * 1000)) addWallet(addr);
  for (const p of listOnlineRealPlayers()) addWallet(p.address);
  for (const { wallet } of listKnownPlayerUsernames()) addWallet(wallet);
  for (const d of listRoomDefinitions()) {
    addWallet(d.ownerAddress);
    const builders = d.isBuiltin
      ? getBuiltinRoomBuilderAddresses(d.id)
      : getDynamicRoomBuilderAddresses(d.id);
    for (const b of builders) addWallet(b);
  }
  for (const d of listDeletedRoomDefinitions()) {
    addWallet(d.ownerAddress);
    for (const b of getDynamicRoomBuilderAddresses(d.id)) addWallet(b);
  }
  const users = [...wallets]
    .map((wallet) => {
      const id = adminPlayerIdentity(wallet);
      return {
        wallet,
        username: id.username,
        label: id.displayName,
        profilePath: id.profilePath,
      };
    })
    .sort((a, b) => a.label.localeCompare(b.label))
    .slice(0, 2000);
  res.json({ users });
});

app.get("/api/admin/rooms", requireSystemAdminWallet, (_req, res) => {
  const ownerName = (wallet: string | null): string | null =>
    wallet ? adminPlayerIdentity(wallet).displayName : null;
  const active = listRoomDefinitions().map((d) => {
    const category: "builtin" | "official" | "player" = d.isBuiltin
      ? "builtin"
      : d.isOfficial
        ? "official"
        : "player";
    return {
      id: d.id,
      displayName: d.displayName,
      ownerAddress: d.ownerAddress,
      ownerName: ownerName(d.ownerAddress),
      category,
      isBuiltin: d.isBuiltin,
      isOfficial: Boolean(d.isOfficial),
      isPublic: d.isPublic,
      isDeleted: false,
      playerCount: getLiveRealPlayerCountInRoom(d.id),
      backgroundHueDeg: d.backgroundHueDeg ?? null,
      backgroundNeutral: d.backgroundNeutral ?? null,
      builderAddresses: d.isBuiltin
        ? getBuiltinRoomBuilderAddresses(d.id)
        : getDynamicRoomBuilderAddresses(d.id),
      // land: only zone owners build on the first map, so a builder list would do nothing there
      builderEditable: d.id !== LAND_ROOM_ID,
      // land: whether an official room sells the land around it; null for rooms that can't
      landSales: d.isOfficial ? getDynamicRoomLand(d.id) === "selling" : null,
      // land: price per tile and optional discount, for rooms with land
      landPricing: isLandRoomId(d.id) ? getLandPricing(d.id) : null,
    };
  });
  const deleted = listDeletedRoomDefinitions().map((d) => ({
    id: d.id,
    displayName: d.displayName,
    ownerAddress: d.ownerAddress,
    ownerName: ownerName(d.ownerAddress),
    category: (d.isOfficial ? "official" : "player") as "official" | "player",
    isBuiltin: false,
    isOfficial: Boolean(d.isOfficial),
    isPublic: d.isPublic,
    isDeleted: true,
    playerCount: 0,
    backgroundHueDeg: d.backgroundHueDeg ?? null,
    backgroundNeutral: d.backgroundNeutral ?? null,
    builderAddresses: getDynamicRoomBuilderAddresses(d.id),
    builderEditable: true,
  }));
  res.json({ rooms: [...active, ...deleted] });
});

/** Room layout for editors (teleporter destination preview, etc.). */
app.get("/api/rooms/:id/layout", (req, res) => {
  const t = bearerToken(req);
  if (!t) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  let address: string;
  try {
    address = verifySession(t, jwtSecret).sub;
  } catch {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  const roomId = normalizeRoomId(String(req.params.id ?? ""));
  const snapshot = getRoomLayoutSnapshot(roomId);
  if (!snapshot) {
    res.status(404).json({ error: "room_not_found" });
    return;
  }
  if (!canTeleporterDestinationRoom(roomId, address)) {
    res.status(403).json({ error: "forbidden" });
    return;
  }
  res.json(snapshot);
});

type RoomPreviewBody = { json: string; etag: string; gzip: Buffer | null; until: number };

/**
 * Finished preview bodies of oversized rooms. Listing the Commons takes long enough to
 * be felt by the game loop, so it happens at most once per window however many players
 * browse. Ordinary rooms are cheap and always built fresh.
 */
const bigRoomPreviews = new Map<string, RoomPreviewBody>();
const BIG_ROOM_PREVIEW_TTL_MS = 10_000;

/** Read-only room layout for the Rooms browser preview (public or owner/admin). */
app.get("/api/rooms/:id/preview", (req, res) => {
  const t = bearerToken(req);
  if (!t) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  let address: string;
  try {
    address = verifySession(t, jwtSecret).sub;
  } catch {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  const roomId = normalizeRoomId(String(req.params.id ?? ""));
  const allowed = canPreviewRoomLayout(roomId, address);
  let body = bigRoomPreviews.get(roomId);
  if (!allowed || !body || body.until <= Date.now()) {
    const snapshot = getRoomLayoutSnapshot(roomId);
    if (!snapshot) {
      bigRoomPreviews.delete(roomId);
      res.status(404).json({ error: "room_not_found" });
      return;
    }
    if (!allowed) {
      res.status(403).json({ error: "forbidden" });
      return;
    }
    const layout = buildRoomPreviewLayout({
      ...snapshot,
      doors: snapshot.doors.filter(d => canPreviewRoomLayout(d.targetRoomId, "")),
    });
    const json = JSON.stringify(layout);
    body = {
      json,
      etag: `"${createHash("sha1").update(json).digest("base64url")}"`,
      gzip: null,
      until: Date.now() + BIG_ROOM_PREVIEW_TTL_MS,
    };
    if (layout.previewWindow.capped) bigRoomPreviews.set(roomId, body);
  }

  // `no-cache` = revalidate every time: an unchanged room costs the client a 304.
  res.setHeader("ETag", body.etag);
  res.setHeader("Cache-Control", "private, no-cache");
  res.vary("Authorization");
  res.vary("Accept-Encoding");
  res.type("application/json");
  if (req.fresh) {
    res.status(304).end();
    return;
  }
  if (req.acceptsEncodings("gzip") !== "gzip") {
    res.send(body.json);
    return;
  }
  const sendGzip = (zipped: Buffer): void => {
    res.setHeader("Content-Encoding", "gzip");
    res.send(zipped);
  };
  if (body.gzip) {
    sendGzip(body.gzip);
    return;
  }
  const pending = body;
  gzip(pending.json, { level: 5 }, (err, zipped) => {
    if (err) {
      res.send(pending.json);
      return;
    }
    pending.gzip = zipped;
    sendGzip(zipped);
  });
});

/** Full layout snapshot for the interactive 3D preview. */
app.get("/api/admin/rooms/:id/layout", requireSystemAdminWallet, (req, res) => {
  const snapshot = getRoomLayoutSnapshot(String(req.params.id ?? ""));
  if (!snapshot) {
    res.status(404).json({ error: "room_not_found" });
    return;
  }
  res.json(snapshot);
});

/** Drawn thumbnails, so opening the Rooms page does not redraw every room on the game thread. */
const roomThumbnails = new Map<string, { body: Buffer; until: number }>();
const ROOM_THUMBNAIL_TTL_MS = 5 * 60_000;
const ROOM_THUMBNAIL_MAX = 500;

/**
 * 2D top-down thumbnail PNG. Authenticated via `?token=` query (so an `<img>`
 * tag can load it) restricted to system admins.
 */
app.get("/api/admin/rooms/:id/thumbnail.png", async (req, res) => {
  const token =
    bearerToken(req) || String((req.query.token as string | undefined) ?? "");
  let authorized = false;
  try {
    if (token) authorized = isAdmin(verifySession(token, jwtSecret).sub);
  } catch {
    authorized = false;
  }
  if (!authorized) {
    res.status(401).type("text/plain").send("unauthorized");
    return;
  }
  const roomId = normalizeRoomId(String(req.params.id ?? ""));
  const sendPng = (png: Buffer): void => {
    res.setHeader("Cache-Control", `private, max-age=${ROOM_THUMBNAIL_TTL_MS / 1000}`);
    res.type("image/png").send(png);
  };
  const cached = roomThumbnails.get(roomId);
  if (cached && cached.until > Date.now()) {
    sendPng(cached.body);
    return;
  }
  const snapshot = getRoomLayoutSnapshot(roomId);
  if (!snapshot) {
    roomThumbnails.delete(roomId);
    res.status(404).type("text/plain").send("room not found");
    return;
  }
  let body: Buffer;
  if (snapshot.spatial && roomId === PIXEL_ROOM_ID) {
    try {
      body = (await getPixelBoardPngCached()).body;
    } catch (err) {
      console.error("[pixel thumbnail]", err);
      res.status(500).end();
      return;
    }
  } else {
    const floor = getRoomFloorColorMapForThumbnail(roomId);
    if (!floor) {
      res.status(404).type("text/plain").send("room not found");
      return;
    }
    body = renderRoomThumbnailPng({
      bounds: floor.bounds,
      colorAt: floor.colorAt,
      obstacles: snapshot.obstacles.map((o) => ({
        x: o.x,
        z: o.z,
        y: o.y,
        colorRgb: o.colorRgb,
      })),
    });
  }
  roomThumbnails.delete(roomId);
  roomThumbnails.set(roomId, { body, until: Date.now() + ROOM_THUMBNAIL_TTL_MS });
  if (roomThumbnails.size > ROOM_THUMBNAIL_MAX) roomThumbnails.delete(roomThumbnails.keys().next().value!);
  sendPng(body);
});

/** Patch room properties (and, for dynamic rooms, the builder allowlist). */
app.put("/api/admin/rooms/:id", requireSystemAdminWallet, (req, res) => {
  const roomId = normalizeRoomId(String(req.params.id ?? ""));
  const adminAddr = jwtAddressFromReq(req) ?? "";
  const adminCompact = normalizeWalletId(adminAddr);
  const body = (req.body ?? {}) as Record<string, unknown>;

  const patch: {
    displayName?: string;
    isPublic?: boolean;
    backgroundHueDeg?: number | null;
    backgroundNeutral?: RoomBackgroundNeutral | null;
    joinSpawn?: { x: number; z: number } | null;
    builderAddresses?: string[];
    ownerAddress?: string;
  } = {};

  if (body.displayName !== undefined) {
    patch.displayName = String(body.displayName);
  }
  if (body.isPublic !== undefined) {
    patch.isPublic = Boolean(body.isPublic);
  }
  if (body.backgroundHueDeg !== undefined) {
    const hue = normalizeBackgroundHuePatch(body.backgroundHueDeg);
    if (!hue.ok) {
      res.status(400).json({ error: hue.reason });
      return;
    }
    patch.backgroundHueDeg = hue.hue;
  }
  if (body.backgroundNeutral !== undefined) {
    const neutral = normalizeBackgroundNeutralPatch(body.backgroundNeutral);
    if (!neutral.ok) {
      res.status(400).json({ error: neutral.reason });
      return;
    }
    patch.backgroundNeutral = neutral.neutral;
  }
  if (body.joinSpawn !== undefined) {
    if (body.joinSpawn === null) {
      patch.joinSpawn = null;
    } else {
      const js = body.joinSpawn as { x?: unknown; z?: unknown };
      const x = Number(js?.x);
      const z = Number(js?.z);
      if (!Number.isFinite(x) || !Number.isFinite(z)) {
        res.status(400).json({ error: "Invalid join spawn tile." });
        return;
      }
      patch.joinSpawn = { x, z };
    }
  }
  if (body.builderAddresses !== undefined) {
    const builders = normalizeBuilderAddressesPatch(body.builderAddresses);
    if (!builders.ok) {
      res.status(400).json({ error: builders.reason });
      return;
    }
    patch.builderAddresses = builders.builders;
  }
  if (body.ownerAddress !== undefined) {
    const owner = normalizeOwnerAddressPatch(body.ownerAddress);
    if (!owner.ok) {
      res.status(400).json({ error: owner.reason });
      return;
    }
    patch.ownerAddress = owner.owner;
  }
  // land: checked first and saved last, so an error on the card changes nothing.
  const landPricing = isLandRoomId(roomId) ? body.landPricing : undefined;
  if (landPricing !== undefined) {
    const problem = checkLandPricing(roomId, landPricing);
    if (problem) {
      res.status(400).json({ error: problem });
      return;
    }
  }

  if (body.landSales !== undefined) {
    const problem = setRoomLand(roomId, body.landSales === true);
    if (problem) {
      res.status(400).json({ error: problem });
      return;
    }
  }

  if ((landPricing !== undefined || body.landSales !== undefined) && Object.keys(patch).length === 0) {
    // only land settings changed
  } else if (isBuiltinRoomId(roomId)) {
    if (patch.joinSpawn !== undefined) {
      res
        .status(400)
        .json({ error: "Built-in rooms do not support a custom join spawn." });
      return;
    }
    if (patch.ownerAddress !== undefined) {
      res
        .status(400)
        .json({ error: "Built-in rooms cannot have an owner." });
      return;
    }
    const out = patchBuiltinRoomSettings(roomId, {
      displayName: patch.displayName,
      isPublic: patch.isPublic,
      backgroundHueDeg: patch.backgroundHueDeg,
      backgroundNeutral: patch.backgroundNeutral,
      builderAddresses: patch.builderAddresses,
    });
    if (!out.ok) {
      res.status(400).json({ error: out.reason });
      return;
    }
  } else {
    const out = updateDynamicRoomMetadata(roomId, patch, adminCompact, true);
    if (!out.ok) {
      res.status(400).json({ error: out.reason });
      return;
    }
    const owner = getDynamicRoomOwnerAddress(roomId);
    if (
      owner &&
      (patch.builderAddresses !== undefined ||
        patch.isPublic !== undefined ||
        patch.ownerAddress !== undefined)
    ) {
      evaluateOwnedRoomStateAchievements(owner, (unlocks) =>
        deliverAchievementUnlocksForWallet(owner, unlocks)
      );
    }
  }
  if (landPricing !== undefined) setLandPricing(roomId, landPricing, adminCompact);

  broadcastRoomCatalogRefresh();
  res.json({ ok: true });
});

app.post("/api/feedback", requireJwt, async (req, res) => {
  const address = jwtAddressFromReq(req);
  if (!address) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  const body = req.body as Record<string, unknown> | null;
  const raw = body?.message;
  const message = typeof raw === "string" ? raw.trim() : "";
  const sourceRaw = String(body?.source ?? "").trim();
  const source = sourceRaw === "report" ? "report" : "player";
  const kind = parseFeedbackKindInput(
    body?.kind,
    source === "report" ? "bug" : "suggestion"
  );
  if (!message) {
    res.status(400).json({ error: "missing_message" });
    return;
  }
  if (feedbackRateLimit(normalizeWalletId(address), res)) return;

  let ticketMessage = message;
  let reportContext: FeedbackReportContext | undefined;
  if (source === "report") {
    if (message.length > FEEDBACK_REPORT_REASON_MAX) {
      res.status(400).json({ error: "message_too_long" });
      return;
    }
    const parsed = parseFeedbackReportInput(body?.report);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    const chatHistory = snapshotChatHistoryForWallet(
      parsed.ctx.reportedWallet,
      parsed.ctx.roomId
    );
    reportContext = {
      ...parsed.ctx,
      reportedUserChatHistory: chatHistory,
    };
    ticketMessage = composeReportTicketMessage(reportContext, message);
    if (ticketMessage.length > FEEDBACK_MAX_CHARS) {
      res.status(400).json({ error: "message_too_long" });
      return;
    }
  } else if (message.length > FEEDBACK_MAX_CHARS) {
    res.status(400).json({ error: "message_too_long" });
    return;
  }

  const created = createFeedbackTicket({
    wallet: address,
    kind,
    message: ticketMessage,
    source,
    reportContext,
  });
  if (!created.ok) {
    const err = created.error;
    if (err === "daily_ticket_limit") {
      res.status(429).json({ error: err });
      return;
    }
    res.status(400).json({ error: err });
    return;
  }

  const ticket = created.ticket;
  void sendTelegramFeedback(
    `NSpace feedback [${ticket.kind}] #${ticket.id.slice(0, 8)}\nWallet: ${address}\nStatus: ${ticket.status}\n\n${ticketMessage}`
  );
  console.log(
    "[feedback] ticket created",
    JSON.stringify({ address, ticketId: ticket.id, kind: ticket.kind })
  );
  if (source !== "report") {
    fireAchievementEvent(address, "feedback_submitted");
  }
  res.json({ ok: true, ticketId: ticket.id, ticket: ticketToPlayerSummary(ticket) });
});

app.get("/api/feedback/mine", requireJwt, (req, res) => {
  const address = jwtAddressFromReq(req);
  if (!address) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  const rows = listFeedbackTicketsForWallet(address);
  const tickets = rows.map(ticketToPlayerSummary);
  res.json({
    tickets,
    unreadCount: rows.filter((t) => ticketToPlayerSummary(t).unread).length,
  });
});

app.get("/api/feedback/:id", requireJwt, (req, res) => {
  const address = jwtAddressFromReq(req);
  if (!address) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  const ticketId = String(req.params.id ?? "");
  const beforeRead = getFeedbackTicketForWallet(address, ticketId);
  const ticket = getFeedbackTicketForWallet(address, ticketId, {
    markRead: true,
  });
  if (!ticket) {
    res.status(404).json({ error: "not_found" });
    return;
  }
  if (beforeRead && feedbackTicketHasAdminReply(beforeRead)) {
    fireAchievementEvent(address, "feedback_reply_seen");
  }
  res.json({ ticket: ticketToPlayerDetail(ticket) });
});

app.post("/api/feedback/:id/messages", requireJwt, (req, res) => {
  const address = jwtAddressFromReq(req);
  if (!address) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  const raw = (req.body as Record<string, unknown> | null)?.message;
  const message = typeof raw === "string" ? raw.trim() : "";
  if (!message) {
    res.status(400).json({ error: "missing_message" });
    return;
  }
  if (feedbackRateLimit(normalizeWalletId(address), res)) return;

  const out = addPlayerFeedbackMessage({
    wallet: address,
    ticketId: String(req.params.id ?? ""),
    body: message,
  });
  if (!out.ok) {
    const status =
      out.error === "forbidden" ? 403 : out.error === "not_found" ? 404 : 400;
    res.status(status).json({ error: out.error });
    return;
  }
  res.json({ ok: true, ticket: ticketToPlayerDetail(out.ticket) });
});

app.get("/api/admin/feedback", requireSystemAdminWallet, (req, res) => {
  const status = parseFeedbackStatusInput(req.query.status);
  const kindRaw = String(req.query.kind ?? "").trim();
  const kind: FeedbackKind | undefined =
    kindRaw === "bug" || kindRaw === "feature" || kindRaw === "suggestion"
      ? kindRaw
      : undefined;
  // A wallet or a username.
  const player = String(req.query.wallet ?? "").trim();
  const resolved = player ? resolveAdminPlayerTarget(player) : null;
  const wallet = resolved?.ok ? resolved.wallet : player || undefined;
  const limit = Number(req.query.limit);
  const offset = Number(req.query.offset);
  const out = listFeedbackTicketsAdmin({
    status: status ?? undefined,
    kind,
    wallet,
    limit: Number.isFinite(limit) ? limit : undefined,
    offset: Number.isFinite(offset) ? offset : undefined,
  });
  res.json({
    total: out.total,
    tickets: out.tickets.map((t) => {
      const summary = ticketToPlayerSummary(t);
      const id = adminPlayerIdentity(summary.wallet);
      return {
        ...summary,
        username: id.username,
        displayName: id.displayName,
        profilePath: id.profilePath,
      };
    }),
  });
});

app.get("/api/admin/feedback/:id", requireSystemAdminWallet, (req, res) => {
  const ticket = getFeedbackTicketAdmin(String(req.params.id ?? ""));
  if (!ticket) {
    res.status(404).json({ error: "not_found" });
    return;
  }
  const detail = ticketToAdminDetail(ticket);
  const reporter = adminPlayerIdentity(detail.wallet);
  const reportCtx = detail.reportContext
    ? (() => {
        const reported = adminPlayerIdentity(
          String(detail.reportContext?.reportedWallet ?? "")
        );
        return {
          ...detail.reportContext,
          reportedUsername: reported.username,
          reportedDisplayName:
            detail.reportContext?.reportedDisplayName || reported.displayName,
          reportedProfilePath: reported.profilePath,
        };
      })()
    : undefined;
  res.json({
    ticket: {
      ...detail,
      username: reporter.username,
      displayName: reporter.displayName,
      profilePath: reporter.profilePath,
      ...(reportCtx ? { reportContext: reportCtx } : {}),
      messages: detail.messages.map((m) => {
        if (m.isAdmin || !m.authorWallet) return m;
        const author = adminPlayerIdentity(m.authorWallet);
        return {
          ...m,
          authorUsername: author.username,
          authorDisplayName: author.displayName,
          authorProfilePath: author.profilePath,
        };
      }),
    },
  });
});

app.post("/api/admin/feedback/:id/messages", requireSystemAdminWallet, (req, res) => {
  const adminWallet = jwtAddressFromReq(req);
  if (!adminWallet) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  const raw = (req.body as Record<string, unknown> | null)?.message;
  const message = typeof raw === "string" ? raw.trim() : "";
  if (!message) {
    res.status(400).json({ error: "missing_message" });
    return;
  }
  const out = addAdminFeedbackMessage({
    adminWallet,
    ticketId: String(req.params.id ?? ""),
    body: message,
  });
  if (!out.ok) {
    res.status(out.error === "not_found" ? 404 : 400).json({ error: out.error });
    return;
  }
  res.json({ ok: true, ticket: ticketToPlayerDetail(out.ticket) });
});

app.patch("/api/admin/feedback/:id", requireSystemAdminWallet, (req, res) => {
  const status = parseFeedbackStatusInput((req.body as Record<string, unknown> | null)?.status);
  if (!status) {
    res.status(400).json({ error: "invalid_status" });
    return;
  }
  const out = patchFeedbackTicketStatus({
    ticketId: String(req.params.id ?? ""),
    status,
  });
  if (!out.ok) {
    res.status(out.error === "not_found" ? 404 : 400).json({ error: out.error });
    return;
  }
  res.json({ ok: true, ticket: ticketToPlayerDetail(out.ticket) });
});

app.post("/api/admin/feedback/:id/reward", requireSystemAdminWallet, (req, res) => {
  const ticketId = String(req.params.id ?? "");
  const ticket = getFeedbackTicketAdmin(ticketId);
  if (!ticket) {
    res.status(404).json({ error: "not_found" });
    return;
  }
  const amountNim = Number((req.body as Record<string, unknown> | null)?.amountNim);
  if (!Number.isFinite(amountNim) || amountNim < 0.1 || amountNim > 2) {
    res.status(400).json({ error: "invalid_reward_amount" });
    return;
  }
  const amountLuna = BigInt(Math.round(amountNim * Number(LUNA_PER_NIM)));
  if (amountLuna < FEEDBACK_REWARD_MIN_LUNA || amountLuna > FEEDBACK_REWARD_MAX_LUNA) {
    res.status(400).json({ error: "invalid_reward_amount" });
    return;
  }
  const claimId = `feedback-${ticketId}`;
  const marked = markFeedbackTicketRewarded({ ticketId, amountLuna, claimId });
  if (!marked.ok) {
    res.status(400).json({ error: marked.error });
    return;
  }
  enqueuePayIntent({
    claimId,
    recipientAddress: ticket.wallet,
    amountLuna,
    roomId: "feedback",
    tileKey: "admin-reward",
    txMessage: "Nimiq Space - thank you for integrated feedback",
  });
  res.json({ ok: true, ticket: ticketToPlayerDetail(marked.ticket) });
});

/** Body: `{ "message": "…" }` - only the JWT wallet (`sub`) may update; max length enforced server-side. */
app.put("/api/player-profile/message", requireJwt, (req, res) => {
  const sub = jwtAddressFromReq(req);
  const signer = normalizeWalletId(sub ?? "");
  if (!signer) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  const message = sanitizeProfileMessageBody(
    (req.body as Record<string, unknown> | null)?.message
  );
  try {
    const out = setPlayerProfileMessage(signer, message);
    res.json({ ok: true, message: out.message, updatedAt: out.updatedAt });
  } catch (err) {
    console.error("[player-profile/message]", err);
    res.status(500).json({ error: "internal" });
  }
});

app.put("/api/player-profile/username", requireJwt, (req, res) => {
  const sub = jwtAddressFromReq(req);
  const signer = normalizeWalletId(sub ?? "");
  if (!signer) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  const selfService = getAdminRuntimeSettings().playerUsernameSelfServiceEnabled;
  const hasCustom = playerHasCustomUsername(signer);
  if (!isAdmin(signer) && !selfService && hasCustom) {
    res.status(403).json({ error: "username_self_service_disabled" });
    return;
  }
  const raw = (req.body as Record<string, unknown> | null)?.username;
  if (typeof raw !== "string") {
    res.status(400).json({ error: "missing_username" });
    return;
  }
  const result = trySetPlayerUsername(signer, raw, {
    skipCooldown: isAdmin(signer) || !hasCustom,
  });
  if (!result.ok) {
    const e = result.error;
    const status =
      e === "username_cooldown"
        ? 429
        : e === "username_taken"
          ? 409
          : 400;
    res.status(status).json({ error: e });
    return;
  }
  syncPlayerProfileDisplayNameForWallet(signer);
  notifyUsernameSet(signer, result.customUsername);
  res.json({
    ok: true,
    customUsername: result.customUsername,
    effectiveDisplayName: result.effectiveDisplayName,
    usernameLockedUntil: result.usernameLockedUntil,
  });
});

app.post("/api/admin/moderation", requireSystemAdminWallet, async (req, res) => {
  try {
    const actor = normalizeWalletId(jwtAddressFromReq(req) ?? "");
    const body = req.body as Record<string, unknown> | null;
    const action = String(body?.action ?? "");
    const resolved = resolveAdminPlayerTarget(String(body?.target ?? ""));
    if (!resolved.ok) {
      res.status(400).json({ error: resolved.error });
      return;
    }
    const target = resolved.wallet;
    if (action === "clear_username") {
      adminClearPlayerUsername(target);
      syncPlayerProfileDisplayNameForWallet(target);
      res.json({
        ok: true,
        wallet: target,
        matchedBy: resolved.matchedBy,
        username: resolved.username,
      });
      return;
    }
    if (action === "username_ban") {
      setUsernameSetBanned(target, body?.banned === true, actor);
      res.json({
        ok: true,
        wallet: target,
        matchedBy: resolved.matchedBy,
        username: resolved.username,
      });
      return;
    }
    if (action === "channel_mute") {
      setChannelMuted(target, body?.muted === true, actor);
      res.json({
        ok: true,
        wallet: target,
        matchedBy: resolved.matchedBy,
        username: resolved.username,
      });
      return;
    }
    if (action === "mining_ban") {
      setMiningBanned(
        target,
        body?.banned === true,
        actor,
        typeof body?.note === "string" ? body.note : undefined
      );
      res.json({
        ok: true,
        wallet: target,
        matchedBy: resolved.matchedBy,
        username: resolved.username,
      });
      return;
    }
    if (action === "challenge_grant") {
      const granted = body?.granted === true;
      if (!setChallengeGrant(target, granted, actor)) {
        res.status(400).json({ error: "Invalid wallet address" });
        return;
      }
      res.json({
        ok: true,
        wallet: target,
        matchedBy: resolved.matchedBy,
        username: resolved.username,
        granted,
      });
      return;
    }
    if (action === "mining_challenge") {
      const opened = openMiningChallengeByPerson({ actor, target });
      if (!opened.ok) {
        const status =
          opened.error === "forbidden" ||
          opened.error === "cannot_target_self" ||
          opened.error === "cannot_target_admin"
            ? 403
            : 409;
        res.status(status).json({ error: opened.error });
        return;
      }
      res.json({
        ok: true,
        wallet: target,
        matchedBy: resolved.matchedBy,
        username: resolved.username,
      });
      return;
    }
    if (action === "set_username") {
      const uname = String(body?.username ?? "");
      const result = adminSetUsernameOnTarget(target, uname);
      if (!result.ok) {
        const e = result.error;
        const status =
          e === "username_cooldown"
            ? 429
            : e === "username_taken"
              ? 409
              : 400;
        res.status(status).json({ error: e });
        return;
      }
      syncPlayerProfileDisplayNameForWallet(target);
      notifyUsernameSet(target, result.customUsername);
      res.json({
        ok: true,
        wallet: target,
        matchedBy: resolved.matchedBy,
        username: resolved.username,
        customUsername: result.customUsername,
        effectiveDisplayName: result.effectiveDisplayName,
        usernameLockedUntil: result.usernameLockedUntil,
      });
      return;
    }
    if (action === "tutorial_reset") {
      const reset = await adminResetPlayerTutorial(
        target,
        {
          currentRoomId: getWalletCurrentRoomId(target),
          roomPlayerCount: (roomId) => getLiveRealPlayerCountInRoom(roomId),
        }
      );
      if (!reset.ok) {
        res.status(400).json({ error: reset.error });
        return;
      }
      clearSpentTutorialMineClaimsForWallet(reset.wallet);
      res.json({
        ok: true,
        wallet: reset.wallet,
        matchedBy: resolved.matchedBy,
        username: resolved.username,
        player: reset.player,
      });
      return;
    }
    res.status(400).json({ error: "unknown_action" });
  } catch (err) {
    console.error("[admin/moderation]", err);
    res.status(500).json({ error: "internal" });
  }
});

function enrichModerationSnapshotWithUsernames() {
  const snap = listModerationSnapshot();
  const withPlayer = <T extends { address: string; by?: string }>(r: T) => {
    const { username, displayName, profilePath } = adminPlayerIdentity(r.address);
    const byName = r.by?.startsWith("NQ") ? adminPlayerIdentity(r.by).displayName : r.by;
    return { ...r, byName, username, displayName, profilePath };
  };
  return {
    usernameBans: snap.usernameBans.map(withPlayer),
    channelMutes: snap.channelMutes.map(withPlayer),
    miningRestrictions: snap.miningRestrictions.map(withPlayer),
    challengeGrants: listChallengeGrants().map((row) => {
      const { username, displayName, profilePath } = adminPlayerIdentity(row.address);
      return { wallet: row.address, grantedAt: row.at, username, displayName, profilePath };
    }),
  };
}

app.get("/api/admin/bans", requireSystemAdminWallet, (_req, res) => {
  res.json(enrichModerationSnapshotWithUsernames());
});

app.get("/api/admin/moderation", requireSystemAdminWallet, (_req, res) => {
  res.json(enrichModerationSnapshotWithUsernames());
});

app.post("/api/mining-challenge/open", requireJwt, (req, res) => {
  const actor = normalizeWalletId(jwtAddressFromReq(req) ?? "");
  const target = normalizeWalletId(String((req.body as { target?: unknown } | null)?.target ?? ""));
  const opened = openMiningChallengeByPerson({ actor, target });
  if (!opened.ok) {
    const status =
      opened.error === "forbidden" ||
      opened.error === "cannot_target_self" ||
      opened.error === "cannot_target_admin"
        ? 403
        : opened.error === "invalid_address"
          ? 400
          : 409;
    res.status(status).json({ error: opened.error });
    return;
  }
  res.json({ ok: true, wallet: target });
});

/**
 * Look up a player by full NQ wallet or custom username.
 * Returns tutorial, sanctions, activity, rooms, and live presence.
 */
app.get("/api/admin/player", requireSystemAdminWallet, async (req, res) => {
  try {
    const q = String(req.query.q ?? req.query.target ?? "").trim();
    const resolved = resolveAdminPlayerTarget(q);
    if (!resolved.ok) {
      res.status(resolved.error === "not_found" ? 404 : 400).json({ error: resolved.error });
      return;
    }
    const out = await lookupAdminPlayer(q, {
      currentRoomId: getWalletCurrentRoomId(resolved.wallet),
      roomPlayerCount: (roomId) => getLiveRealPlayerCountInRoom(roomId),
    });
    if (!out.ok) {
      res.status(out.error === "not_found" ? 404 : 400).json({ error: out.error });
      return;
    }
    res.json({ ok: true, player: out.player });
  } catch (err) {
    console.error("[admin/player]", err);
    res.status(500).json({ error: "internal" });
  }
});

/**
 * Same stats a player sees on `/stats`, for any player (admin player page).
 * Shares the 30 s per-wallet cache with `GET /api/me/stats`.
 */
app.get("/api/admin/player/stats", requireSystemAdminWallet, async (req, res) => {
  const q = String(req.query.q ?? req.query.target ?? "").trim();
  const resolved = resolveAdminPlayerTarget(q);
  if (!resolved.ok) {
    res.status(resolved.error === "not_found" ? 404 : 400).json({ error: resolved.error });
    return;
  }
  try {
    res.set("Cache-Control", "no-store");
    res.json({ ok: true, stats: await getPlayerStats(resolved.wallet) });
  } catch (err) {
    console.error("[admin/player/stats]", err);
    res.status(500).json({ error: "internal" });
  }
});

/** All-time lifespan for one player (days active, time, short-stay score). */
app.get("/api/admin/player/lifespan", requireSystemAdminWallet, async (req, res) => {
  const q = String(req.query.q ?? req.query.target ?? "").trim();
  const resolved = resolveAdminPlayerTarget(q);
  if (!resolved.ok) {
    res.status(resolved.error === "not_found" ? 404 : 400).json({ error: resolved.error });
    return;
  }
  if (!isAnalyticsServiceClientConfigured()) {
    res.status(503).json({ error: "analytics_service_unavailable" });
    return;
  }
  const r = await fetchPlayerLifespan(resolved.wallet);
  if (!r.ok) {
    console.error("[admin/player/lifespan]", r.error);
    res.status(503).json({ error: "analytics_service_unavailable" });
    return;
  }
  res.set("Cache-Control", "no-store");
  res.json({ ok: true, lifespan: r.value });
});

/**
 * Login history for one player: connected vs active spans.
 * Default window is the rolling last 24 hours. `hours=168` is the last 7 days.
 * The scan runs on the Analytics Service.
 */
app.get("/api/admin/player/activity", requireSystemAdminWallet, async (req, res) => {
  const q = String(req.query.q ?? req.query.target ?? "").trim();
  const resolved = resolveAdminPlayerTarget(q);
  if (!resolved.ok) {
    res.status(resolved.error === "not_found" ? 404 : 400).json({ error: resolved.error });
    return;
  }
  const hoursRaw = req.query.hours;
  const hours =
    hoursRaw == null || hoursRaw === "" || String(hoursRaw) === "24"
      ? 24
      : String(hoursRaw) === "168"
        ? 168
        : null;
  if (hours == null) {
    res.status(400).json({ error: "invalid_hours" });
    return;
  }
  const windowEndMs = Date.now();
  const windowStartMs = windowEndMs - hours * 60 * 60 * 1000;
  const online = getWalletCurrentRoomId(resolved.wallet) != null;
  const out = await fetchPlayerActivity({
    address: resolved.wallet,
    windowStartMs,
    windowEndMs,
    online,
  });
  if (!out.ok) {
    console.error("[admin/player/activity]", out.error);
    res.status(503).json({ error: "analytics_unavailable" });
    return;
  }
  res.json({ ok: true, hours, online, activity: out.value });
});

/**
 * Reset another player's tutorial (Mine → Pay → Exit + completion wipe)
 * so the next Nimiq Pay session needs the lesson again.
 * Body: `{ "target": "<NQ wallet or username>" }`.
 */
app.post(
  "/api/admin/player/tutorial-reset",
  requireSystemAdminWallet,
  async (req, res) => {
    try {
      const body = req.body as Record<string, unknown> | null;
      const targetRaw = String(body?.target ?? "");
      const resolved = resolveAdminPlayerTarget(targetRaw);
      const live = resolved.ok
        ? {
            currentRoomId: getWalletCurrentRoomId(resolved.wallet),
            roomPlayerCount: (roomId: string) =>
              getLiveRealPlayerCountInRoom(roomId),
          }
        : undefined;
      const out = await adminResetPlayerTutorial(targetRaw, live);
      if (!out.ok) {
        const status = out.error === "not_found" ? 404 : 400;
        res.status(status).json({ error: out.error });
        return;
      }
      clearSpentTutorialMineClaimsForWallet(out.wallet);
      res.json({ ok: true, wallet: out.wallet, player: out.player });
    } catch (err) {
      console.error("[admin/player/tutorial-reset]", err);
      res.status(500).json({ error: "internal" });
    }
  }
);

/**
 * Schedule a graceful process exit after `etaSeconds` and warn all game WebSockets.
 * Body: `{ "etaSeconds": number, "message"?: string }` - `etaSeconds` in **[5, 7200]**.
 * Re-posting replaces the previous schedule. Used by admin JWT and by the optional deploy hook.
 */
let announceRestartTimer: ReturnType<typeof setTimeout> | null = null;
let announceRestartSeq = 0;

function parseAnnounceRestartBody(
  body: Record<string, unknown> | null | undefined
):
  | { ok: true; eta: number; message: string | undefined }
  | { ok: false; status: number; json: Record<string, unknown> } {
  const eta = Math.floor(Number(body?.etaSeconds));
  if (!Number.isFinite(eta) || eta < 5 || eta > 7200) {
    return {
      ok: false,
      status: 400,
      json: { error: "invalid_eta_seconds", min: 5, max: 7200 },
    };
  }
  let message: string | undefined;
  if (typeof body?.message === "string") {
    const t = body.message.trim();
    if (t.length > 0) message = t.slice(0, 200);
  }
  return { ok: true, eta, message };
}

function bearerMatchesDeployHookSecret(
  token: string | null,
  secret: string
): boolean {
  if (!token) return false;
  const a = Buffer.from(token, "utf8");
  const b = Buffer.from(secret, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function scheduleRestartBroadcastAndExit(
  etaSeconds: number,
  message: string | undefined
): { seq: number; etaSeconds: number } {
  if (announceRestartTimer) {
    clearTimeout(announceRestartTimer);
    announceRestartTimer = null;
  }
  announceRestartSeq += 1;
  broadcastRestartPendingNotice(etaSeconds, message, announceRestartSeq);
  announceRestartTimer = setTimeout(() => {
    announceRestartTimer = null;
    shutdown("ANNOUNCED_RESTART");
  }, etaSeconds * 1000);
  return { seq: announceRestartSeq, etaSeconds: etaSeconds };
}

app.post("/api/admin/announce-restart", requireSystemAdminWallet, (req, res) => {
  const parsed = parseAnnounceRestartBody(
    req.body as Record<string, unknown> | null
  );
  if (!parsed.ok) {
    res.status(parsed.status).json(parsed.json);
    return;
  }
  const out = scheduleRestartBroadcastAndExit(parsed.eta, parsed.message);
  res.json({ ok: true, ...out });
});

/**
 * CI / VPS deploy script: same broadcast + exit schedule as `announce-restart`, but
 * `Authorization: Bearer <DEPLOY_RESTART_HOOK_SECRET>` (no JWT). Returns **404** when unset.
 */
app.post("/api/hooks/pre-deploy-restart", (req, res) => {
  const secret = getDeployRestartHookSecret();
  if (!secret) {
    res.status(404).json({ error: "not_configured" });
    return;
  }
  if (!bearerMatchesDeployHookSecret(bearerToken(req), secret)) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  const parsed = parseAnnounceRestartBody(
    req.body as Record<string, unknown> | null
  );
  if (!parsed.ok) {
    res.status(parsed.status).json(parsed.json);
    return;
  }
  const out = scheduleRestartBroadcastAndExit(parsed.eta, parsed.message);
  res.json({ ok: true, ...out });
});


/* 503 and not an empty list or 404: the prefabs still exist, they just cannot be read. */
app.use("/api/designs", (_req, res, next) => {
  if (designsAvailable()) return next();
  res.status(503).json({ error: "designs_unavailable" });
});

app.get("/api/designs", (req, res) => {
  const kind = req.query.kind === "room" ? "room" : req.query.kind === "object" ? "object" : undefined;
  const rows = listPublicDesigns({ kind, limit: 50 }).map(designToWire);
  res.json({ designs: rows });
});

app.get("/api/designs/placeable", (req, res) => {
  const kind = req.query.kind === "room" ? "room" : req.query.kind === "object" ? "object" : undefined;
  const address = jwtAddressFromReq(req);
  if (!address) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  const rows = listPlaceableDesigns(address, {
    kind: kind ?? "object",
    limit: 80,
  }).map(designToWire);
  res.json({ designs: rows });
});

app.get("/api/designs/:id/snapshot", (req, res) => {
  const address = jwtAddressFromReq(req);
  if (!address) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  const designId = String(req.params.id ?? "").trim();
  if (!designId) {
    res.status(400).json({ error: "invalid_id" });
    return;
  }
  const snapshot = getDesignSnapshotForWallet(address, designId);
  if (!snapshot) {
    res.status(404).json({ error: "not_found" });
    return;
  }
  res.json({ snapshot });
});

app.get("/api/auth/nonce", (_req, res) => {
  const { nonce, expiresAt } = createNonce();
  res.json({ nonce, expiresAt });
});

if (DEV_AUTH_BYPASS) {
  /** Bot scripts on this machine report here and are told how many bots an admin lets stay. */
  app.post("/api/dev/bots", (req, res) => {
    const { roomId, total, here } = (req.body ?? {}) as Record<string, unknown>;
    if (typeof roomId !== "string" || !Number.isInteger(total) || !Number.isInteger(here)) {
      res.status(400).json({ error: "bad_request" });
      return;
    }
    res.json({ count: reportBotScript(roomId, total as number, here as number) });
  });
}

app.post("/api/auth/verify", async (req, res) => {
  const body = req.body as Record<string, unknown>;
  const nonce = String(body.nonce ?? "");
  const message = String(body.message ?? "");
  const signerPublicKey = String(body.signerPublicKey ?? "");
  const signature = String(body.signature ?? "");

  if (!nonce || !message || !signerPublicKey || !signature) {
    res.status(400).json({ error: "missing_fields" });
    return;
  }

  if (!consumeNonce(nonce)) {
    res.status(401).json({ error: "invalid_nonce" });
    return;
  }

  const issued = await issueWalletSessionFromSignedLogin({
    expectedMessage: `Login:v1:${nonce}`,
    body: body as {
      message: string;
      signer?: unknown;
      signerPublicKey: string;
      signature: string;
      nimiqPayClient?: unknown;
      acceptedTermsPrivacyVersion?: unknown;
      acceptedLegalVersion?: unknown;
    },
    jwtSecret,
    devAuthBypass: DEV_AUTH_BYPASS,
  });
  if (!issued.ok) {
    res.status(issued.status).json(issued.body);
    return;
  }
  res.json({
    token: issued.token,
    address: issued.address,
    nimiqPay: issued.nimiqPay,
    usernamePrompt: issued.usernamePrompt,
    tutorial: issued.tutorial,
  });
});

const PUBLIC_BASE_URL = resolvePublicBaseUrl(NODE_ENV);
setDirectInvitePublicBaseUrl(PUBLIC_BASE_URL);
if (NODE_ENV !== "production") {
  console.log(`Play Space share links: ${PUBLIC_BASE_URL}/join/{slug}`);
  console.log(`QR Pay login links: ${PUBLIC_BASE_URL}/auth/qr/{ticket}`);
}

const replayRouteDeps = {
  requireSystemAdminWallet,
  roomNames: adminRoomNames,
  connectedSessionIds,
  actor: (req: Request): string => normalizeWalletId(jwtAddressFromReq(req) ?? ""),
};
registerAdminReplayRoutes(app, replayRouteDeps);
registerReviewRoutes(app, replayRouteDeps);
registerMomentRoutes(app, replayRouteDeps);
registerAiRoutes(app, replayRouteDeps);
startRetention((address) => playerChoices(address).inVideos);

/** What a player lets us do with their name and messages. */
app.get("/api/player/choices", requireJwt, (req, res) => {
  res.set("Cache-Control", "no-store");
  res.json(playerChoices(jwtAddressFromReq(req) ?? "guest:"));
});

app.put("/api/player/choices", requireJwt, (req, res) => {
  const { noAi, inVideos } = (req.body ?? {}) as { noAi?: unknown; inVideos?: unknown };
  const change = {
    ...(typeof noAi === "boolean" ? { noAi } : {}),
    ...(typeof inVideos === "boolean" ? { inVideos } : {}),
  };
  res.json(setPlayerChoices(jwtAddressFromReq(req) ?? "guest:", change));
});

registerQrPayLoginRoutes(app, {
  jwtSecret,
  publicBaseUrl: PUBLIC_BASE_URL,
  devAuthBypass: DEV_AUTH_BYPASS,
});

registerDirectInviteRoutes(app, {
  jwtSecret,
  publicBaseUrl: PUBLIC_BASE_URL,
  getHostDisplayName: getHostDisplayNameForInvite,
  getHostOriginRoomId: getWalletCurrentRoomId,
  hostHasOpenChallenge: walletHasOpenChallenge,
  onInviteCreated: directInviteOnCreated,
});
registerPlaySpaceTemplateAdminRoutes(app, requireSystemAdminWallet);
registerTutorialTemplateAdminRoutes(app, requireSystemAdminWallet);
registerTutorialRoutes(app, requireJwt, jwtAddressFromReq);
registerForumRoutes(app, {
  walletFromReq: (req) => {
    const sub = jwtAddressFromReq(req);
    return sub ? normalizeWalletId(sub) : null;
  },
  isAdmin,
  isMuted: isChannelMuted,
  needsUsername: walletRequiresUsername,
  displayName: getEffectivePlayerDisplayName,
  walletByName: findWalletByCustomUsername,
  identiconDataUrl: nimiqIdenticonDataUrl,
  notify: broadcastForumActivity,
  tellTeam: (text) => void sendTelegramPlainText(text, "forum"),
  onFeedbackThread: (wallet) => fireAchievementEvent(wallet, "feedback_submitted"),
  onProgress: (wallet) => {
    try {
      evaluateForumAchievements(wallet, (unlocks) => deliverAchievementUnlocksForWallet(wallet, unlocks));
    } catch (err) {
      console.error("[forum] achievements", err);
    }
  },
  adminPath: (wallet) => adminPlayerIdentity(wallet).profilePath,
  siteUrl: PUBLIC_BASE_URL.replace(/\/$/, ""),
});
registerSoundFeedbackRoutes(app, {
  store: new SoundFeedbackStore(),
  walletFromReq: (req) => {
    const sub = jwtAddressFromReq(req);
    return sub ? normalizeWalletId(sub) : null;
  },
  requireAdmin: requireSystemAdminWallet,
  identity: adminPlayerIdentity,
});
registerAddonRoutes(app, requireSystemAdminWallet);
registerCommunityGameRoutes(app, requireSystemAdminWallet, liveRoomIds);

const server = createServer(app);

/** Largest game message a client may send, counted after unpacking. The largest the game sends is about 2 kB. */
const MAX_CLIENT_MESSAGE_BYTES = 64 * 1024;

const wss = new WebSocketServer({
  server,
  path: "/ws",
  // Closes that connection with 1009.
  maxPayload: MAX_CLIENT_MESSAGE_BYTES,
  handleProtocols: pickGameProtocol,
  // Only whole-room messages are big enough to compress: the Commons is about 4 MB as JSON, which
  // took seconds to download on a normal connection. zlib runs off the game thread.
  perMessageDeflate: {
    threshold: 64 * 1024,
    serverNoContextTakeover: true,
    zlibDeflateOptions: { level: 3 },
  },
});

initCampaignStore();
initCosmeticStore();
initAchievementStore();
initForumStore();
syncReleaseTopics(readReleases());
seedShaperCatalog();
startNimUsdRateRefresher();
initTutorialTemplateStore();
initCampaignAnalyticsStore();
const repairedCampaignBalances = repairInflatedCampaignBalances();
if (repairedCampaignBalances > 0) {
  console.log(
    `[campaigns] repaired ${repairedCampaignBalances} inflated prepaid balance(s)`
  );
}
initRotationSetStore();
startRoomTick();
setInterval(() => {
  try {
    tickExpiredCampaignBillboards(Date.now());
  } catch (e) {
    console.error("[campaigns] expiry tick", e);
  }
  syncHolidayState();
}, 60_000);
startAdminSystemMonitor();
startServiceHealth();
startAddons();
startGameWsMetricsFlushTimer();
startPayoutOutboxDeliveryLoop();
startPayoutBalancePullLoop();
initPayoutAnalyticsBridgeForRuntime();
startPayoutAnalyticsBackfillSync();
  startDailyStatsScheduler();
  startHourlyActivityScheduler();

function headerValue(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

wss.on("connection", (ws, req) => {
  // Without a listener, data that is not valid WebSocket traffic ends the process. The socket closes itself.
  ws.on("error", (err) => console.warn("[ws] connection error:", err.message));
  const started = performance.now();
  if (isEntrySocket(req)) waitForEnter(ws, req);
  else handleGameConnection(ws, req);
  reportSlowWork("client join", started);
});

// Opened by a player who is about to go in, before their game has started (`waitForEnter`).
const handlesGamePath = wss.shouldHandle.bind(wss);
wss.shouldHandle = (req) => handlesGamePath(req) || isEntrySocket(req);

function isEntrySocket(req: IncomingMessage): boolean {
  return (req.url ?? "").split("?")[0] === "/ws/enter";
}

/** Longer than any start of the game after its files have arrived. */
const ENTER_WAIT_MS = 30_000;
/** Close code: nobody went in through this socket. The client opens an ordinary one instead. */
const WS_NOT_ENTERED = 4011;
/** One for each account, so that nobody can collect them. */
const entrySockets = new Map<string, WebSocket>();

/**
 * Checks the session and then only waits, so that the connection is there by the time the
 * player's game is. The player is nowhere yet: nobody sees them, nothing is counted, and their
 * other window plays on. Going in starts with `enter`, which brings the query that `/ws` takes.
 */
function waitForEnter(ws: WebSocket, req: IncomingMessage): void {
  let account: string;
  try {
    account = verifySession(gameSocketLogin(req), jwtSecret).sub;
  } catch {
    ws.close(4001, "unauthorized");
    return;
  }
  const giveUp = (): void => ws.close(WS_NOT_ENTERED, "not_entered");
  entrySockets.get(account)?.close(WS_NOT_ENTERED, "not_entered");
  entrySockets.set(account, ws);
  const timer = setTimeout(giveUp, ENTER_WAIT_MS);
  const done = (): void => {
    clearTimeout(timer);
    if (entrySockets.get(account) === ws) entrySockets.delete(account);
  };
  ws.once("close", done);
  ws.once("message", (raw) => {
    // Sent before the client heard that this socket was given up: it is opening another one.
    if (ws.readyState !== ws.OPEN) return;
    done();
    let msg: { type?: unknown; query?: unknown } | null = null;
    try {
      msg = JSON.parse(String(raw));
    } catch {
      /* Closed below. */
    }
    if (msg?.type !== "enter" || typeof msg.query !== "string") {
      giveUp();
      return;
    }
    const started = performance.now();
    handleGameConnection(ws, req, `/ws?${msg.query}`);
    reportSlowWork("client join", started);
  });
}

/** Only whoever holds the session of a guest can take over from them. */
function isSessionOf(token: string | null, address: string): boolean {
  if (!token) return false;
  try {
    return verifySession(token, jwtSecret).sub === address;
  } catch {
    return false;
  }
}

function handleGameConnection(ws: WebSocket, req: IncomingMessage, reqUrl = req.url): void {
  const url = new URL(reqUrl || "", "http://localhost");
  let address: string;
  let sessionNimiqPay = false;
  let guestDisplayName: string | undefined;
  let guestId: string | undefined;
  let guestInviteSlug: string | undefined;
  let guestTerms: string | undefined;
  try {
    const payload = verifySession(gameSocketLogin(req), jwtSecret);
    address = payload.sub;
    sessionNimiqPay = payload.nimiqPay === true;
    if (isGuestSession(payload)) {
      guestDisplayName = payload.displayName;
      guestId = payload.guestId;
      guestInviteSlug = payload.inviteSlug;
      guestTerms = payload.terms;
    }
  } catch {
    ws.close(4001, "unauthorized");
    return;
  }

  const clientIp = clientIpFromProxyRequest({
    peer: req.socket.remoteAddress,
    xRealIp: headerValue(req.headers["x-real-ip"]),
    xForwardedFor: headerValue(req.headers["x-forwarded-for"]),
  });
  const roomIdParam = url.searchParams.get("room") || CHAMBER_ROOM_ID;
  const sx = url.searchParams.get("sx");
  const sz = url.searchParams.get("sz");
  const resumeSession = url.searchParams.get("resume") === "1";
  const streamRequested = url.searchParams.get("stream") === "1";
  if (streamRequested && !isStreamObserver(address)) {
    ws.close(4403, "stream_unauthorized");
    return;
  }
  const windowId = url.searchParams.get("win")?.slice(0, 64) || null;
  const attempt = Number(url.searchParams.get("try")) || 0;
  if (
    !claimAccountForWindow(address, {
      windowId,
      attempt,
      autoReconnect: url.searchParams.get("auto") === "1",
      streamObserver: streamRequested,
      roomId: roomIdParam,
    })
  ) {
    ws.close(WS_OPENED_ELSEWHERE, "opened_elsewhere");
    return;
  }
  let roomId = roomIdParam;
  // The tile a client names counts when a door leads there. Anybody else starts where the room starts.
  let spawnHint: { x: number; z: number } | undefined;
  let explorationDoorSpawn = false;
  if (!resumeSession && sx !== null && sz !== null) {
    const tile = { x: Number(sx), z: Number(sz) };
    if (arrivesThroughDoor(address, roomId, tile)) {
      spawnHint = tile;
      explorationDoorSpawn = true;
    }
  }
  // Honor an explicit Play Space target: `resume=1` must not override it back to chamber
  // (a fresh guest has no prior session, so resume would otherwise drop them in the hub).
  const targetIsPlaySpace = isInviteLobbyRoomId(normalizeRoomId(roomIdParam));
  if (resumeSession && !streamRequested && !targetIsPlaySpace) {
    const resolved = resolveResumeLogin(address);
    const chosen = guestId === undefined ? startRoom(url.searchParams.get("start"), resolved.roomId, address) : null;
    roomId = chosen ?? resolved.roomId;
    spawnHint = chosen || resolved.fresh ? undefined : { x: resolved.spawn.x, z: resolved.spawn.z };
    explorationDoorSpawn = false;
  }
  // guests: they have just signed in, and stay in the room.
  const was = url.searchParams.get("was");
  if (was && isArcadeGuest(was) && guestId === undefined && !streamRequested && arcadeOpen(address)) {
    const place = placeOfGuest(was, isSessionOf(url.searchParams.get("wasToken"), was) ? address : null);
    roomId = place.roomId;
    spawnHint = place.spawn;
    explorationDoorSpawn = false;
  }
  // Guest confinement: a guest may only ever connect into their own Play Space. Any other
  // requested/resumed room is forced back to it; a guest with no invite slug is rejected.
  const inArcade = isArcadeGuest(address);
  if (inArcade) {
    // guests: they are only ever in the Arcade and its games. Where exactly is up to `addClient`.
    const counts = guestCounts();
    const full = counts.all >= GUESTS_MAX || (clientIp !== null && counts.fromIp(clientIp) >= GUESTS_PER_IP);
    if (full || !arcadeOpen(address)) {
      ws.close(4012, full ? "guests_full" : "guests_closed");
      return;
    }
    if (!resumeSession) roomId = ARCADE_ROOM_ID;
  } else if (guestId !== undefined) {
    const allowedLobby = guestInviteSlug
      ? normalizeRoomId(makeInviteLobbyRoomId(guestInviteSlug))
      : null;
    if (!allowedLobby) {
      ws.close(4003, "guest_no_invite");
      return;
    }
    if (normalizeRoomId(roomId) !== allowedLobby) {
      roomId = allowedLobby;
      spawnHint = undefined;
    }
  }
  // Incomplete Pay learners: force Tutorial Room (covers cached Enter / resume that skipped client needsTutorial).
  if (
    sessionNimiqPay &&
    !streamRequested &&
    guestId === undefined &&
    !targetIsPlaySpace
  ) {
    const beforeForce = normalizeRoomId(roomId);
    const forced = resolveInitialRoomForPaySession({
      wallet: address,
      sessionNimiqPay: true,
      requestedRoomId: roomId,
    });
    roomId = forced;
    if (
      normalizeRoomId(forced) === TUTORIAL_ROOM_ID &&
      beforeForce !== TUTORIAL_ROOM_ID
    ) {
      spawnHint = undefined;
      explorationDoorSpawn = false;
    }
  }
  if (guestId === undefined && !streamRequested && walletRequiresUsername(address)) {
    ws.close(4009, "username_required");
    return;
  }
  // The Shaper (link or reload into `cosmetic-gallery`): only wallets allowed in right now.
  if (isCosmeticGalleryRoom(normalizeRoomId(roomId)) && !canEnterShaper(address)) {
    roomId = CHAMBER_ROOM_ID;
    spawnHint = undefined;
    explorationDoorSpawn = false;
  }
  if (isClosedPublicRoomsHall(roomId) || isClosedLand(roomId, address) || isClosedHall(roomId, address) || isClosedArcade(roomId, address)) {
    roomId = HUB_ROOM_ID;
    spawnHint = undefined;
    explorationDoorSpawn = false;
  }
  addClient(roomId, ws, address, spawnHint, {
    nimiqPay: sessionNimiqPay,
    streamObserver: streamRequested,
    guestDisplayName,
    guestId,
    guestTerms,
    explorationDoorSpawn,
    windowId,
    device: deviceFromUserAgent(headerValue(req.headers["user-agent"])),
    attempt,
    adminInvisible:
      url.searchParams.get("adminInvisible") === "1" && isAdmin(address),
    clientIp,
  });
}

const clientDist = path.join(__dirname, "../../client/dist");

function sendStaticHtmlPage(res: Response, htmlFileName: string): void {
  const resolved = path.join(clientDist, htmlFileName);
  if (!fs.existsSync(resolved)) {
    res.status(404).type("text/plain").send(`${htmlFileName} not built (missing client/dist asset)`);
    return;
  }
  res.sendFile(resolved);
}

serveAddonFiles(app, path.join(clientDist, "addons"));
if (fs.existsSync(clientDist)) {
  app.get(["/tacs", "/tacs/"], (_req, res) => {
    sendStaticHtmlPage(res, "tacs.html");
  });
  app.get(["/privacy", "/privacy/"], (_req, res) => {
    sendStaticHtmlPage(res, "privacy.html");
  });
  app.get(["/forum", "/forum/*"], (_req, res) => {
    sendStaticHtmlPage(res, "forum.html");
  });
  // Which client build is online: never cached, and never the page itself (see "*" below).
  app.get("/version.json", (_req, res) => {
    const file = path.join(clientDist, "version.json");
    if (!fs.existsSync(file)) {
      res.status(404).json({ error: "not_found" });
      return;
    }
    res.sendFile(file, { cacheControl: false, headers: { "Cache-Control": "no-store" } });
  });
  app.use(express.static(clientDist));
  app.get("*", (req, res) => {
    if (req.path.startsWith("/api")) {
      res.status(404).json({ error: "not_found" });
      return;
    }
    res.sendFile(path.join(clientDist, "index.html"));
  });
}

function logListenUrls(port: number, host: string): void {
  console.log(`nspace server listening on ${host}:${port}`);
  console.log(`  Local:   http://127.0.0.1:${port}/`);
  if (host === "0.0.0.0" || host === "::") {
    for (const nets of Object.values(networkInterfaces())) {
      for (const a of nets ?? []) {
        if (a.family === "IPv4" && !a.internal) {
          console.log(`  Network: http://${a.address}:${port}/`);
        }
      }
    }
  }
}

function shutdown(signal: string): void {
  if (announceRestartTimer) {
    clearTimeout(announceRestartTimer);
    announceRestartTimer = null;
  }
  console.log(`\n${signal} - flushing world state…`);
  closeGoldRooms();
  rememberEveryPlace();
  flushPersistWorldStateSync();
  flushPendingProgress();
  flushWildsPersistNow();
  flushEventLogSync();
  roomRecorder.flushSync();
  traceWriter.flushSync();
  flushCanvasClaimsSync();
  flushSignboardsSync();
  flushDesignsSync();
  flushBillboardsSync();
  flushSaleDisplaysSync();
  flushVoxelTextsSync();
  flushRoomThumbsUpSync();
  flushPublicDemotionNoticesSync();
  flushPlayerLastSessionSync();
  flushPlaceStore();
  flushLoginStreaksSync();
  closeConnectedDb();
  process.exit(0);
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

setCosmeticUnlockGrantedHandler(({ wallet, cosmeticSku, intentId }) => {
  const entry = getCatalogEntry(cosmeticSku);
  notifyCosmeticUnlockGranted(wallet, {
    cosmeticSku,
    presetId: entry?.presetId ?? "",
    displayName: entry?.displayName ?? cosmeticSku,
    intentId,
  });
  recordPaidInStyle(wallet, (unlocks) => deliverAchievementUnlocksForWallet(wallet, unlocks));
  // The price was fixed when the purchase started, so that day's deal is the one that counts.
  const startedAt = getUnlockIntent(intentId)?.createdAtMs;
  if (startedAt && dailyShaperDealSku(utcDayKey(startedAt)) === cosmeticSku) {
    fireAchievementEvent(wallet, "daily_deal", (unlocks) => deliverAchievementUnlocksForWallet(wallet, unlocks));
  }
});

registerPaymentFulfilment("nspace.cosmetic.unlock", (intentId) => confirmRecordedCosmeticUnlock(intentId));

setMembershipGrantedHandler((order) => notifyMembershipChanged(order.wallet));
registerPaymentFulfilment(MEMBERSHIP_KIND, (intentId) => confirmMembershipOrder(intentId));

server.listen(PORT, HOST, () => {
  listOpenMiningChallengeWallets();
  // Index the last week of chat in the background so /admin/chat opens fast.
  setTimeout(() => {
    warmAdminChatIndex().catch((e) => console.warn("[admin-chat] index warm failed", e));
  }, 5_000).unref();
  startPaymentMonitor();
  {
    resumeMembershipOrders();
    const resumed = resumeCosmeticUnlockWatchers();
    if (resumed) console.log(`[cosmetic-unlock] watching ${resumed} pending payment(s)`);
    const dev = devShopPriceLuna();
    if (dev != null) console.warn(`[cosmetic-unlock] COSMETIC_DEV_PRICE_NIM active: shop items cost ${dev} luna`);
  }
  const bound = server.address();
  logListenUrls(bound && typeof bound !== "string" ? bound.port : PORT, HOST);
  console.log(
    "[feedback] Telegram config:",
    JSON.stringify({
      hasToken: Boolean(TELEGRAM_BOT_TOKEN),
      hasChatId: Boolean(TELEGRAM_CHAT_ID),
      tokenMasked: maskSecret(TELEGRAM_BOT_TOKEN),
      chatIdMasked: maskSecret(TELEGRAM_CHAT_ID),
    })
  );
  if (DEV_AUTH_BYPASS) console.warn("DEV_AUTH_BYPASS enabled - not for production");
  if (!streamObserverAllowlistConfigured()) {
    console.warn(
      "[stream] No stream observer wallets configured - set `/admin/settings` or STREAM_OBSERVER_ADDRESSES; ?stream=1 is disabled"
    );
  }
});
