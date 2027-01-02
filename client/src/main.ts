/**
 * The game: everything after the login screen. Loaded behind it by `lobby.ts`; the page itself
 * starts in `boot.ts`.
 */
import { t } from "@nspace/i18n";
import { isPlainBlock, OwnEdits, type OwnEdit } from "./game/ownEdits.js";
import { isTextField } from "./ui/typing.js";
import { forgetAccountMemory } from "./auth/accountMemory.js";
import {
  clearCachedSession,
  isTokenExpired,
  listCachedSessions,
  useSessionInThisTab,
} from "./auth/session.js";
import { CHAMBER_DEFAULT_SPAWN, ROOM_ID } from "./game/constants.js";
import {
  COSMETIC_SHOP_JOIN_CODE,
  SHAPER_ENTRY_ZOOM_FRUSTUM,
  isCosmeticShopRoomId,
} from "./cosmetics/galleryTypes.js";
import { applySessionShopAccess, isShopPubliclyOpen } from "./cosmetics/shopAccess.js";
import { StreamDirector } from "./stream/streamDirector.js";
import { mountStreamPanDebugPanel } from "./stream/streamPanDebug.js";
import {
  type BlockStyleProps,
  BLOCK_COLOR_EXIT_PORTAL_RGB,
  cubeRotationForPlainCube,
  formatColorRgbHex,
  resolveBlockColorRgb,
  resolveTeleporterPillarColorRgb,
} from "./game/blockStyle.js";
import {
  canOpenGateAs,
  isGateAclAdmin,
  normalizeClientGate,
} from "./game/gateAuth.js";
import { markGameReturnResume } from "./game/gameReturnResume.js";
import { REFUSAL_WORDS } from "./game/refusalWords.js";
import { OwnChat } from "./game/ownChat.js";
import { ShownLines } from "./game/shownLines.js";
import {
  peekLastSessionRoomId,
  rememberLastSessionRoomId,
} from "./game/lastSessionRoom.js";
import {
  miniappTargetToHttpsUrl,
  openMiniappTarget,
} from "./net/miniappDeepLink.js";
import {
  CAMPAIGN_VIEWER_AFK_MS,
  visibleCampaignIdsNearPlayer,
} from "./game/campaignBillboardVisibility.js";
import { Game, MAX_BLOCK_STACK_LEVEL, prefersReducedMotion, type SceneView } from "./game/Game.js";
import { BLOCK_SIZE } from "./game/placedBlockInstancing.js";
// worldcup: seasonal soccer scoreboard + country picker (feature-flagged, deletable)
import {
  WORLDCUP_ENABLED as WORLDCUP_ENABLED_CLIENT,
  FIELD_ROOM_ID as WORLDCUP_FIELD_ROOM_ID,
  isFieldLikeRoomId as worldcupIsFieldLikeRoomId,
  isMatchPitchRoomId as worldcupIsMatchPitchRoomId,
} from "./worldcup/config.js";
import { frameOrigins } from "./communityGames/frame.js";
import { mountCommunityGames } from "./communityGames/index.js";
import { isGameWorldRoomId, isGamesMsg } from "./communityGames/types.js";
import { MOSQUITO_TAG_ENABLED as MOSQUITO_TAG_ENABLED_CLIENT } from "./mosquitoTag/config.js";
import { mosquitoTagAllowedInRoom } from "./mosquitoTag/policy.js";
import { listHasTagAddress, sameTagAddress } from "./mosquitoTag/ids.js";
import { participantRoomLocked, payTagTelescopeZoomActive } from "./mosquitoTag/roomLock.js";
import { participantEdgeTargets } from "./mosquitoTag/edgeTargets.js";
import { TagParticipantEdgeMarkers } from "./mosquitoTag/edgeMarkers.js";
import { tagScreenFlash } from "./mosquitoTag/tagFlash.js";
import { MosquitoTagHud } from "./mosquitoTag/tagHud.js";
// wilds: dev gathering / building / PvE room (feature-flagged, deletable - grep "wilds")
// land: shared map of player-owned zones (feature-flagged pilot - grep "land")
import { LandController } from "./land/controller.js";
import { isLandServerMsg, noteLandRoom } from "./land/types.js";
import { WildsController } from "./wilds/controller.js";
import { isOverspaceRoomId } from "./wilds/overspace/layout.js";
import { isWildsRoomId, isWildsServerMsg } from "./wilds/types.js";
import { WorldcupScoreboard } from "./worldcup/scoreboard.js";
import { WorldcupMatchHud } from "./worldcup/matchHud.js";
import { WorldcupMatchCountdown } from "./worldcup/matchCountdown.js";
import { WorldcupJoystick } from "./worldcup/joystick.js";
import {
  WorldcupMovementModeToggle,
  loadPitchMovementMode,
  savePitchMovementMode,
} from "./worldcup/movementModeToggle.js";
import { WorldcupBallEdgeMarker } from "./worldcup/ballEdgeMarker.js";
// Country picker + flag emoji are reused for the profile flag / Flag Emote. They are pure UI
// (no season gate), so they are imported unconditionally even when the World Cup is off.
import { flagEmoji } from "./worldcup/countries.js";
import { soleFlagCode } from "./ui/flags.js";
import { announceInHeaderMarquee } from "./ui/headerMarquee.js";
import { showCountryPickerModal } from "./worldcup/countryPickerModal.js";
import { isOrthogonallyAdjacentToFloorTile, snapFloorTile, blockKey } from "./game/grid.js";
import { remotePlayerIsNpc } from "./remotePlayerNpc.js";
import { mountRoomCreateForm } from "./ui/roomCreateForm.js";
import { createRoomLikeNews } from "./ui/roomLikeNews.js";
import "./ui/rooms.css";
import {
  HUB_ROOM_ID,
  CHAMBER_ROOM_ID,
  CANVAS_ROOM_ID,
  PIXEL_ROOM_ID,
  PUBLIC_DIRECTORY_ROOM_ID,
  PIXEL_DEFAULT_SPAWN,
  normalizeRoomId,
} from "./game/roomLayouts.js";
import {
  TUTORIAL_ROOM_ID,
  TutorialEscapeTimer,
  postTutorialAbandon,
  postTutorialDoorSent,
  postTutorialResetProgress,
  postTutorialUnstick,
  parseTutorialMineTileCoords,
  resolveTutorialAttentionTargets,
  signTutorialDoorUnlock,
  shouldOfferTutorialUnlockGate,
  shouldShowFinishTutorialMenu,
  shouldShowTutorialMineHighlight,
  shouldShowTutorialResetMenu,
  deriveTutorialCoachState,
  withTutorialMineCompleted,
  TUTORIAL_CINEMATIC_TITLES,
  TUTORIAL_DOOR_UNLOCK_MESSAGE,
  TUTORIAL_UNLOCK_GATE_LABEL,
  TUTORIAL_WRONG_SLOT_REASON,
  TUTORIAL_ALREADY_CLAIMED_REASON,
  tutorialSuppressesSocial,
  type TutorialWelcome,
} from "./tutorial/flow.js";
import { apiUrl } from "./net/apiBase.js";
import { refreshMoment, setRefreshPlace } from "./clientRefresh/index.js";
import { addReloadGuard } from "./clientRefresh/safety.js";
import {
  connectGameWs,
  WS_MESSAGE_TOO_BIG,
  WS_OPENED_ELSEWHERE,
  sendChat,
  sendWhisper,
  sendSetCountry,
  sendPlaceBall,
  sendChatTyping,
  sendViewInterest,
  sendClientPing,
  sendPlayTrace,
  sendNimSendIntent,
  sendBeginBlockClaim,
  sendMiningChallengeVerify,
  sendMiningChallengeSelf,
  sendCreateOfficialRoom,
  sendCreateRoom,
  sendAchievementSignal,
  sendBlockClaimTick,
  sendCompleteBlockClaim,
  sendEnterPortal,
  sendDeleteRoom,
  sendJoinRoom,
  sendReturnFromShaper,
  sendReturnToLastRoom,
  sendListRooms,
  sendListOnlinePlayers,
  sendBlockPlayer,
  sendJoinPlayer,
  sendRoomLikesSeen,
  sendThumbRoom,
  sendWave,
  sendUpdateRoom,
  sendMoveObstacle,
  sendMoveNear,
  sendMoveTo,
  sendStopMove,
  sendMovementWatch,
  sendMovementWatchClickIntent,
  sendAdminBots,
  sendAdminInvisible,
  sendAdminFreeze,
  sendDeployCosmetic,
  sendPublishDesign,
  sendDeleteDesign,
  sendUpdateDesignVisibility,
  sendPlaceDesignInRoom,
  placeBlockBody,
  type DesignWire,
  sendPlaceBillboard,
  sendBannerGame,
  sendPlaceGameBanner,
  sendPlacePatronsBoard,
  sendUpdateBillboard,
  sendPlacePendingTeleporter,
  sendPlaceDie,
  sendPlacePendingGate,
  sendPlaceUnlockPad,
  sendSetUnlockPadConfig,
  sendPlaceAttentionMarker,
  sendPlaceSaleDisplay,
  sendBindSaleDisplay,
  sendClearSaleDisplayBind,
  sendMoveSaleDisplay,
  sendDeleteSaleDisplay,
  sendSetSaleDisplayWalk,
  sendSetAttentionMarkerProps,
  sendMoveAttentionMarker,
  sendRemoveAttentionMarker,
  sendOpenGate,
  sendConfigureTeleporter,
  sendPlaceTeleporterBidirectionalPair,
  sendPlaceExtraFloor,
  sendRemoveExtraFloor,
  sendPaintNoWalkFloor,
  sendClearNoWalkFloor,
  sendRemoveObstacleAt,
  sendVoxelTextCommand,
  sendSetGateAuthorizedAddresses,
  obstaclePropsBody,
  sendSetObstacleProps,
  sendCampaignImpressions,
  sendCampaignLinkClick,
  sendSetChallenge,
  sendAcceptChallenge,
  sendAddonCall,
  sendMosquitoTag,
  sendLeaveMatch,
  sendRequestSpectate,
  sendCancelDirectInvite,
  type ObstacleProps,
  type ServerMessage,
  type MosquitoTagWire,
} from "./net/ws.js";
import {
  AUTO_RECONNECT_OPEN_DEADLINE_MS,
  AUTO_RECONNECT_WINDOW_MS,
  QUIET_RETURN_MS,
  autoReconnectWelcomeDeadlineMs,
  nextAutoReconnectDelayMs,
  quietReconnectDelayMs,
} from "./net/reconnectPolicy.js";
import { withJoinedPlayer } from "./net/joinedPlayer.js";
import { withLatestPoses } from "./net/latestPlayerPoses.js";
import {
  bigMessageMs,
  type ConnectionHealth,
  ConnectionWatch,
  PLAYER_ACTIVE_MS,
  serverAnswers,
} from "./net/connectionWatch.js";
import { mergeStateDeltaPlayer } from "./net/mergeStateDeltaPlayer.js";
import { installAdminOverlay } from "./ui/adminOverlay.js";
import { createSaleDisplayPanels } from "./ui/saleDisplayPanels.js";
import { mountDayNight } from "./dayNight/index.js";
import { setSoundFeedbackHost } from "./sound/feedbackApi.js";
import { setPrivacyToken } from "./ui/privacyModal.js";
import { blockedPeopleArrived, blockedPeopleUnknown, blockRefused, hasBlocked, setBlockedHost } from "./ui/blockedPeople.js";
import { mountFeel } from "./feel/index.js";
import { WaveCards } from "./waves.js";
import { WAVE_EMOJI } from "./ui/gameCallCards.js";
import { mountGameSound } from "./sound/index.js";
import { getSoundSettings } from "./sound/settings.js";
import { topWindow, windowClosed, windowOpened } from "./ui/oneWindow.js";
import { paged } from "./ui/pages.js";
import { useBackStack, watchLayer, windowHead } from "./ui/window.js";
import { mountHolidayDressing } from "./holiday/index.js";
import { mountMiningFx } from "./miningFx/index.js";
import { PlayTrace } from "./playTrace.js";
import { createVoxelTextEditor } from "./voxelText/editor.js";
import type { SaleDisplayEditHandlers } from "./ui/saleDisplayPanels.js";
import type { SaleDisplayWire } from "./cosmetics/saleDisplayTypes.js";
import { toggleWalkPathTile } from "./cosmetics/saleDisplayWalkPath.js";
import { nimToLunaString } from "./ui/objectPrefabAuthoring.js";
import { BuildHudWorldSync } from "./ui/buildHudWorldSync.js";
import { createHud } from "./ui/hud.js";
import { createLoadingFeedbackController } from "./ui/loadingFeedback.js";
import { invalidateWardrobeCache } from "./cosmetics/api.js";
import { cosmeticThumbnailDataUrl } from "./cosmetics/cosmeticThumbnail.js";
import { createShaperVendorPanel } from "./cosmetics/shaperVendorPanel.js";
import {
  isShaperCheckoutOpenFor,
  openShaperCheckout,
  type CheckoutPhase,
} from "./cosmetics/shaperCheckout.js";
import {
  COSMETIC_GRANTED_EVENT,
  type CosmeticGrantedDetail,
} from "./cosmetics/unlockCheckout.js";
import { achievementsChanged, fetchMyAchievements } from "./achievements/api.js";
import { withUnlock } from "./achievements/panelData.js";
import { TELESCOPE_ACHIEVEMENT_ID } from "./telescope/constants.js";
import { chatBubbleClassForPreset } from "./cosmetics/loadoutVfx.js";
import {
  enableMobileBrowserPlayLayout,
  shouldUseMobileBrowserPlay,
  syncMobileBrowserImmersiveLayout,
} from "./ui/mobileBrowserPlay.js";
import {
  isMobilePlayHostDocument,
  enableNimiqPayViewportLayout,
  isMobilePortraitDocument,
  isNimiqPayWebViewHost,
  isPseudoFullscreenActive,
  requestMiniAppImmersiveLayout,
  scheduleMobilePlayLayoutResync,
  setPseudoFullscreen,
  tryRequestFullscreen,
  unlockScreenOrientation,
} from "./ui/pseudoFullscreen.js";
import { installInputShell } from "./ui/inputShell.js";
import { trackKeyboardFocus } from "./ui/keyboardFocus.js";
import { defaultForceUnfreezeExtras, syncPayTouchDebug } from "./ui/payTouchDebug.js";
import { showLeaveGameConfirm } from "./ui/leaveGameConfirm.js";
import { DieSigns } from "./dice/signs.js";
import { GoldRoomController } from "./goldRoom/controller.js";
import { goldView } from "./goldRoom/mapView.js";
import type { GoldNow } from "./goldRoom/types.js";
import { isGoldServerMsg } from "./goldRoom/types.js";
import { MembershipController } from "./membership/controller.js";
import { GAME_BANNER_KIND, PATRONS_BOARD_KIND } from "./game/billboardVisual.js";
import { createOverlayBackStack } from "./ui/overlayBackStack.js";
import { walletDisplayName } from "./walletDisplayName.js";
import { runUsernamePromptGate } from "./auth/usernamePromptGate.js";
import { enterGame, openFront, openMainMenu, waitForPaintFrames, type EnterGameOptions } from "./lobby.js";
import { mountCrowdNames } from "./guest/crowd.js";
import { Gateway } from "./guest/gateway.js";
import { drawFaceTurn } from "./guest/faceTurn.js";
import { copyOf, keepRoom } from "./guest/stay.js";
import { mountVisitorHud, type VisitorHud } from "./guest/hud.js";
import { ARCADE_ROOM_ID, forgetGuest, isArcadeGuest, isArcadeRoom, savedGuest } from "./guest/session.js";
import { createSignIn, type Account } from "./guest/signIn.js";
import { inPost, onAway, openSpace } from "./post/inPost.js";
import type { EnterCurtain } from "./ui/enterCurtain.js";
import { rememberAccountName } from "./auth/accountNames.js";
import { viewAcrossWindow, type LoginScene } from "./ui/loginScene.js";
import type { NimiqIconId } from "./ui/nimiqIconIds.js";
import { nimiqIconifyMarkup } from "./ui/nimiqIcons.js";
import { portalLabel } from "./ui/portalLabel.js";
import {
  createDirectInvite,
  isInviteLobbyRoomId,
} from "./invite/api.js";
import { pickPlaySpaceTemplateId } from "./invite/playSpaceTemplatePicker.js";
import {
  createDirectInviteLobbyOverlay,
  type DirectInviteLobbyState,
} from "./invite/lobbyOverlay.js";
import {
  joinCodeMatchesRoom,
  resolveRoomsJoinTarget,
  sanitizeRoomsJoinCodeInput,
} from "./invite/playSpaceLayout.js";
import { mountRoomCatalogPreview } from "./ui/roomCatalogPreview.js";
import { mountConnectedWorld } from "./connected/index.js";
import { isHallRunRoom } from "./connected/hallTypes.js";
import { createRoomMinimap } from "./ui/roomMinimap.js";
import { showGetWalletPrompt } from "./invite/getWalletPrompt.js";
import {
  clearGuestInviteCookie,
  mountGuestPlaySpaceClosedOnboarding,
} from "./invite/walletOnboarding.js";

// For `lobby.ts`, which goes from the login card into the game with them.
export { raiseEnterCurtain } from "./ui/enterCurtain.js";
export { mountLoginScene } from "./ui/loginScene.js";

const GATE_CARDINAL: readonly [number, number][] = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];

function gateExitDirFromNeighbor(
  gx: number,
  gz: number,
  gate: Pick<NonNullable<BlockStyleProps["gate"]>, "exitX" | "exitZ">
): number {
  const dx = gate.exitX - gx;
  const dz = gate.exitZ - gz;
  for (let i = 0; i < 4; i++) {
    const d = GATE_CARDINAL[i]!;
    if (d[0] === dx && d[1] === dz) return i;
  }
  return 0;
}

/** Props for the object panel + selection inspector (includes tile ref for gate preview). */
function placedMetaToPanelObstacleProps(
  x: number,
  z: number,
  y: number,
  m: BlockStyleProps
): ObstacleProps {
  const base: ObstacleProps = {
    passable: m.passable,
    half: m.half,
    quarter: m.quarter,
    hex: m.hex,
    pyramid: m.pyramid,
    pyramidBaseScale: m.pyramidBaseScale ?? 1,
    hexRadiusScale: m.hexRadiusScale ?? 1,
    sphereRadiusScale: m.sphereRadiusScale ?? 1,
    sphere: m.sphere,
    ramp: m.ramp,
    rampDir: m.rampDir,
    ...cubeRotationForPlainCube(
      {
        hex: m.hex,
        pyramid: m.pyramid,
        sphere: m.sphere,
        ramp: m.ramp,
      },
      m
    ),
    colorRgb: m.colorRgb ?? resolveBlockColorRgb(m),
    locked: m.locked || false,
    editorTileX: x,
    editorTileY: y,
    editorTileZ: z,
    ...(m.claimable
      ? { claimable: true, active: m.active !== false }
      : {}),
  };
  if (m.gate) {
    const gw = normalizeClientGate(m.gate);
    return {
      ...base,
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
      rampDir: m.rampDir,
      gate: {
        adminAddress: gw.adminAddress,
        authorizedAddresses: [...gw.authorizedAddresses],
        exitX: gw.exitX,
        exitZ: gw.exitZ,
      },
      gateExitDir: gateExitDirFromNeighbor(x, z, gw),
    };
  }
  if (m.unlockPad) {
    return {
      ...base,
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
      unlockPad: {
        amountLuna: String(m.unlockPad.amountLuna ?? ""),
        recipient: String(m.unlockPad.recipient ?? ""),
        buttonLabel: String(m.unlockPad.buttonLabel ?? "Unlock"),
        proofMode:
          m.unlockPad.proofMode === "optimistic"
            ? ("optimistic" as const)
            : ("payment_intent" as const),
        instanceId: String(m.unlockPad.instanceId ?? ""),
      },
    };
  }
  return base;
}

function teleporterPanelRefreshFromPlaced(
  hud: ReturnType<typeof createHud>,
  x: number,
  z: number,
  y: number,
  m: BlockStyleProps,
  currentRoomId: string
): void {
  const tp = m.teleporter;
  if (!tp) return;
  const pending = "pending" in tp && tp.pending;
  const isBidirectionalPair =
    !pending &&
    "pairedPeerKey" in tp &&
    typeof (tp as { pairedPeerKey?: unknown }).pairedPeerKey === "string" &&
    Boolean((tp as { pairedPeerKey: string }).pairedPeerKey) &&
    "targetRoomId" in tp &&
    normalizeRoomId((tp as { targetRoomId: string }).targetRoomId) ===
      normalizeRoomId(currentRoomId);
  hud.refreshTeleporterObjectSelection({
    pending,
    isBidirectionalPair,
    x,
    z,
    y,
  });
  if (!pending && "targetRoomId" in tp) {
    hud.setTeleporterEditFields({
      destRoomId: isBidirectionalPair
        ? "__THIS_ROOM_PAIR__"
        : tp.targetRoomId,
      destX: tp.targetX,
      destZ: tp.targetZ,
    });
  }
  hud.ackTeleporterDestinationBaseline();
}

/** Inactivity: return to chamber home spawn (not lobby). */
const IDLE_RETURN_HUB_MS = 15 * 60 * 1000;
/** Admin wallet addresses (must match server `config.ADMIN_ADDRESSES`). */
const ADMIN_ADDRESSES = new Set([
  "NQ97 4M1T 4TGD VC7F LHLQ Y2DY 425N 5CVH M02Y",
]);

const ADMIN_COMPACT_KEYS = new Set(
  [...ADMIN_ADDRESSES].map((a) => a.replace(/\s+/g, "").toUpperCase())
);

/** Match server `isAdmin`: JWT `sub` may be grouped or compact. */
function isAdmin(address: string): boolean {
  const c = String(address || "").replace(/\s+/g, "").toUpperCase();
  return ADMIN_COMPACT_KEYS.has(c);
}

function compactWallet(addr: string): string {
  return String(addr).replace(/\s+/g, "").toUpperCase();
}

function canModifyBillboardAsViewer(
  createdBy: string,
  viewerAddress: string
): boolean {
  if (isAdmin(viewerAddress)) return true;
  const owner = String(createdBy ?? "").trim();
  if (!owner) return false;
  return compactWallet(owner) === compactWallet(viewerAddress);
}

/** How long the first room may take to build before it is shown anyway. */
const FIRST_ROOM_BUILD_MS = 3_000;
/** The welcome of a game in a world of its own goes on in the next frame after so long. */
const WELCOME_SLICE_MS = 4;
let selfAddress = "";

function startIdleReturnToHub(ms: number, onIdle: () => void): () => void {
  let deadline = Date.now() + ms;
  let t: ReturnType<typeof setTimeout> | null = null;
  let hiddenAt: number | null = null;

  const clearTimer = (): void => {
    if (t) clearTimeout(t);
    t = null;
  };

  const schedule = (): void => {
    clearTimer();
    if (document.hidden) return;
    const remain = Math.max(0, deadline - Date.now());
    t = setTimeout(() => {
      t = null;
      if (document.hidden) return;
      onIdle();
    }, remain);
  };

  const arm = (): void => {
    deadline = Date.now() + ms;
    schedule();
  };

  const onVisibility = (): void => {
    if (document.hidden) {
      hiddenAt = Date.now();
      clearTimer();
    } else {
      if (hiddenAt !== null) {
        deadline += Date.now() - hiddenAt;
        hiddenAt = null;
      } else {
        deadline = Date.now() + ms;
      }
      schedule();
    }
  };

  arm();
  document.addEventListener("visibilitychange", onVisibility, {
    capture: true,
    passive: true,
  });
  const opts: AddEventListenerOptions = { capture: true, passive: true };
  const ev = [
    "pointerdown",
    "pointermove",
    "keydown",
    "wheel",
    "touchstart",
  ] as const;
  for (const e of ev) {
    document.addEventListener(e, arm, opts);
  }
  return () => {
    clearTimer();
    document.removeEventListener("visibilitychange", onVisibility, opts);
    for (const e of ev) {
      document.removeEventListener(e, arm, opts);
    }
  };
}

/** No welcome after this long: give the player their room back. */
const ROOM_CHANGE_GIVE_UP_MS = 15_000;
/**
 * From pressing Enter to the new room spreading out, at least. Long enough for the room to be
 * fetched and built in most cases, so a slow load looks no different from a fast one.
 * Teleporters skip it: their room spreads out as soon as it is built.
 */
const PORTAL_MIN_MS = 1_000;
/** The new room is taken in this long before it may show: time to build it out of sight. */
const PORTAL_BUILD_MS = 500;

function loadingLabelForTargetRoom(room: string): string {
  const id = normalizeRoomId(room);
  if (id === HUB_ROOM_ID) return "Loading the Commons...";
  if (id === CANVAS_ROOM_ID) return "Loading maze...";
  if (id === CHAMBER_ROOM_ID) return "Loading the Hub...";
  if (id === PIXEL_ROOM_ID) return "Loading pixel board...";
  // worldcup: entering a 1v1 Match Pitch (as a player or a spectator).
  if (worldcupIsMatchPitchRoomId(id)) return "Entering the match...";
  return "Loading room...";
}

function isPixelRoomId(roomId: string): boolean {
  return normalizeRoomId(roomId) === PIXEL_ROOM_ID;
}

/** In a post on X: whoever has not looked at it for so long gives up their place. They are back in it once they look again. */
const POST_AWAY_MS = 45_000;
/** As long as in `style.css` (`letterbox--here`), delay and all. */
const HUD_ARRIVES_MS = 1200;

export function startGame(
  token: string,
  address: string,
  nimiqPay: boolean | undefined,
  opts: EnterGameOptions | undefined,
  curtain: EnterCurtain
): void {
  const app = document.getElementById("app");
  if (!app) return curtain.drop();
  useSessionInThisTab({ token, address, ...(nimiqPay ? { nimiqPay: true } : {}) });
  unlockScreenOrientation();
  enableNimiqPayViewportLayout();
  enableMobileBrowserPlayLayout();
  app.innerHTML = "";
  const hudRoot = document.createElement("div");
  hudRoot.style.height = "100%";
  app.appendChild(hudRoot);

  const inviteLinkSlug = opts?.inviteLinkSlug?.trim() || null;
  selfAddress = address;
  const query = new URLSearchParams(location.search);
  const showDebugHud = query.has("debug");
  const camJitCapture = query.has("camjit");
  const streamMode = query.has("stream");
  const streamFollow = query.has("streamFollow");
  const streamChat = query.has("streamChat");
  const streamDebug = query.has("streamDebug");
  const streamNoScroll = query.has("noScroll");
  const streamGold = query.has("streamGold");

  /** They play without an account: in the Arcade and its games, with next to nothing on screen (`docs/guests.md`). */
  const arcadeGuest = isArcadeGuest(address);
  let ws: WebSocket | null = null;
  /** Admin wants Movement Watch; resent on welcome / reconnect. */
  let movementWatchWanted = false;
  /** Pending Sale Display move: next tile click sends moveSaleDisplay. */
  let saleDisplayMoveId: string | null = null;
  /** Admin walk-path authoring: click tiles to append/undo; Confirm saves, Cancel/Esc discards. */
  let saleDisplayPathPick: {
    id: string;
    enabled: boolean;
    tiles: { x: number; z: number }[];
    initialTiles: { x: number; z: number }[];
    x: number;
    z: number;
  } | null = null;
  /** Admin Invisibility preferred; connect query + resent after welcome. */
  let adminInvisibleWanted = false;
  if (isAdmin(address)) {
    try {
      adminInvisibleWanted = localStorage.getItem("NSPACE_ADMIN_INVISIBLE") === "1";
    } catch {
      adminInvisibleWanted = false;
    }
  }
  /** Server: at least one admin in this room has Movement Watch on. */
  let movementWatchActiveInRoom = false;
  const perfPingSentAt = new Map<number, number>();
  let perfPingSeq = 0;
  let perfPingInterval: ReturnType<typeof setInterval> | null = null;

  /**
   * RTT probes feed both the perf-HUD latency readout (brand-modal easter egg) and the
   * debug-panel latency graph (profile identicon toggle). Either consumer keeps the 1s
   * ping running; the 1s cadence is fine enough to surface periodic stalls (e.g. ~30s
   * payout spikes) in the graph.
   */
  let perfHudPingActive = false;
  let debugPanelPingActive = false;

  function sendPerfPingOnce(): void {
    const s = ws;
    if (!s || s.readyState !== WebSocket.OPEN) return;
    const id = ++perfPingSeq;
    perfPingSentAt.set(id, performance.now());
    sendClientPing(s, id);
    while (perfPingSentAt.size > 8) {
      const k = perfPingSentAt.keys().next().value;
      if (k === undefined) break;
      perfPingSentAt.delete(k);
    }
  }

  function syncPerfPingInterval(): void {
    const want = perfHudPingActive || debugPanelPingActive;
    if (want) {
      if (perfPingInterval !== null) return;
      sendPerfPingOnce();
      perfPingInterval = setInterval(sendPerfPingOnce, 1000);
    } else {
      if (perfPingInterval !== null) {
        clearInterval(perfPingInterval);
        perfPingInterval = null;
      }
      perfPingSentAt.clear();
    }
  }

  /** True after “Send NIM” opened the wallet link until the game tab is focused again. */
  let walletSendNimFlowOpen = false;

  let lastCampaignViewerActivityMs = Date.now();
  const markCampaignViewerActivity = (): void => {
    lastCampaignViewerActivityMs = Date.now();
  };
  const campaignViewerActivityOpts: AddEventListenerOptions = {
    capture: true,
    passive: true,
  };
  const campaignViewerActivityEvents = [
    "pointerdown",
    "pointermove",
    "keydown",
    "wheel",
    "touchstart",
  ] as const;
  for (const ev of campaignViewerActivityEvents) {
    document.addEventListener(ev, markCampaignViewerActivity, campaignViewerActivityOpts);
  }

  let campaignImpressionAccum = new Map<string, number>();
  let lastCampaignImpressionSampleMs = 0;
  const CAMPAIGN_IMPRESSION_SAMPLE_MS = 1000;
  const CAMPAIGN_IMPRESSION_FLUSH_MS = 5000;
  let lastCampaignImpressionFlushMs = 0;

  const campaignViewerCountsAsActive = (): boolean => {
    if (document.hidden || walletSendNimFlowOpen) return false;
    return Date.now() - lastCampaignViewerActivityMs < CAMPAIGN_VIEWER_AFK_MS;
  };

  const flushCampaignImpressions = (nowMs: number): void => {
    if (!ws || ws.readyState !== WebSocket.OPEN || streamMode) return;
    if (campaignImpressionAccum.size === 0) {
      lastCampaignImpressionFlushMs = nowMs;
      return;
    }
    const items = [...campaignImpressionAccum.entries()].map(
      ([campaignId, visibleMs]) => ({
        campaignId,
        visibleMs: Math.min(Math.max(1, Math.floor(visibleMs)), 60_000),
      })
    );
    campaignImpressionAccum.clear();
    lastCampaignImpressionFlushMs = nowMs;
    sendCampaignImpressions(ws, items);
  };

  const sampleCampaignImpressions = (nowMs: number): void => {
    if (!ws || ws.readyState !== WebSocket.OPEN || streamMode) return;
    if (!campaignViewerCountsAsActive()) return;
    const pos = game.getSelfPosition();
    if (!pos) return;
    if (
      lastCampaignImpressionSampleMs > 0 &&
      nowMs - lastCampaignImpressionSampleMs < CAMPAIGN_IMPRESSION_SAMPLE_MS
    ) {
      return;
    }
    const delta =
      lastCampaignImpressionSampleMs > 0
        ? nowMs - lastCampaignImpressionSampleMs
        : CAMPAIGN_IMPRESSION_SAMPLE_MS;
    lastCampaignImpressionSampleMs = nowMs;
    const visible = visibleCampaignIdsNearPlayer(
      game.iterBillboardSpecs(),
      pos.x,
      pos.z,
      nowMs
    );
    for (const campaignId of visible) {
      campaignImpressionAccum.set(
        campaignId,
        (campaignImpressionAccum.get(campaignId) ?? 0) + delta
      );
    }
    if (
      lastCampaignImpressionFlushMs === 0 ||
      nowMs - lastCampaignImpressionFlushMs >= CAMPAIGN_IMPRESSION_FLUSH_MS
    ) {
      flushCampaignImpressions(nowMs);
    }
  };

  function syncAwayPresenceToServer(): void {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    const away = document.hidden || walletSendNimFlowOpen;
    sendNimSendIntent(ws, away);
  }

  const sessionNimiqPay = nimiqPay === true;
  const overlayBack = createOverlayBackStack({
    onEmptyBack: isNimiqPayWebViewHost()
      ? () => showLeaveGameConfirm()
      : undefined,
  });
  useBackStack(overlayBack);
  const hud = createHud(hudRoot, {
    showDebug: showDebugHud,
    overlayBack,
    getGameAuthToken: () => token,
    isGameAdmin: () => isAdmin(address),
    didSessionUseNimiqPay: () => sessionNimiqPay,
    playerUsesNimiqPayInRoom: (compactWalletKey) => {
      const k = compactWalletKey.replace(/\s+/g, "").trim().toUpperCase();
      const p = lastPlayers.find(
        (x) =>
          x.address.replace(/\s+/g, "").trim().toUpperCase() === k
      );
      return p?.nimiqPay === true;
    },
    onNimRecipientDeepLinkOpen: () => {
      walletSendNimFlowOpen = true;
      syncAwayPresenceToServer();
    },
    onNimRecipientDeepLinkPopupBlocked: () => {
      walletSendNimFlowOpen = false;
      syncAwayPresenceToServer();
    },
    onPerfHudEnabledChange: (enabled) => {
      perfHudPingActive = enabled;
      syncPerfPingInterval();
    },
    onDebugPanelVisibleChange: (visible) => {
      debugPanelPingActive = visible;
      syncPerfPingInterval();
    },
    // Render a country code as its flag emoji for the profile card + Flag Emote.
    flagEmojiFor: (code) => flagEmoji(code),
    // Self clicked their profile flag chip → open the country picker.
    onEditOwnCountry: () => openCountryPickerForSelf(),
    onSelfProfileFlags: ({ miningBanned }) => {
      if (miningBanned) {
        selfBlockClaimDeniedReason = NIM_CLAIM_MSG_MINING_RESTRICTED;
      } else if (
        selfBlockClaimDeniedReason === NIM_CLAIM_MSG_MINING_RESTRICTED
      ) {
        selfBlockClaimDeniedReason = null;
      }
    },
    onAchievementUiSignal: (kind, detail) => {
      if (ws?.readyState !== WebSocket.OPEN) return;
      if (kind === "open_signboard") {
        if (detail?.signboardId && detail.authorAddress) {
          sendAchievementSignal(ws, kind, {
            signboardId: detail.signboardId,
            authorAddress: detail.authorAddress,
          });
        }
        return;
      }
      if (kind === "view_other_profile") {
        if (detail?.profileAddress) {
          sendAchievementSignal(ws, kind, {
            profileAddress: detail.profileAddress,
          });
        }
        return;
      }
      sendAchievementSignal(ws, kind);
    },
  });
  const loadingFeedback = createLoadingFeedbackController({
    onRevealSpinner: () => {
      hud.setLoadingVisible(true);
    },
    onRevealReturnToHub: () => {
      hud.setLoadingReturnToHubVisible(true);
    },
    onReset: () => {
      hud.setLoadingReturnToHubVisible(false);
    },
  });
  async function hideLoadingOverlay(opts?: {
    onFadeStart?: () => void;
    glideTo?: () => SceneView | null;
  }): Promise<void> {
    loadingFeedback.stop();
    clearRoomChangeGiveUp();
    game.setRoomChangePending(false);
    if (!curtain.isUp()) return hud.setLoadingVisible(false, opts);
    // First the room, and then what lies over it.
    const frame = hudRoot.querySelector<HTMLElement>(".letterbox");
    frame?.classList.add("letterbox--arriving");
    const onFadeStart = (): void => {
      frame?.classList.add("letterbox--here");
      setTimeout(() => frame?.classList.remove("letterbox--arriving", "letterbox--here"), HUD_ARRIVES_MS);
      opts?.onFadeStart?.();
    };
    await Promise.all([hud.setLoadingVisible(false), curtain.lower({ ...opts, onFadeStart })]);
  }
  /** What hides the game before its first room: the login screen, or a plain sky after that. */
  const firstLoadLook = (): { cover?: boolean; curtain?: boolean; quiet: boolean } =>
    curtain.isUp() ? { curtain: true, quiet: true } : { cover: true, quiet: true };
  const resumeRoomHint = opts?.start === "arcade" ? ARCADE_ROOM_ID : peekLastSessionRoomId();
  hud.setLoadingLabel(
    resumeRoomHint ? loadingLabelForTargetRoom(resumeRoomHint) : "Loading…"
  );
  hud.setLoadingVisible(true, firstLoadLook());
  loadingFeedback.start({
    targetRoomId: resumeRoomHint,
    blackout: true,
  });
  // `?debug` opens the panel at load without firing onDebugPanelVisibleChange; start pings.
  if (hud.isDebugPanelVisible()) {
    debugPanelPingActive = true;
    syncPerfPingInterval();
  }
  // The player's single chosen country (reused from the World Cup). Drives the profile flag
  // chip and the Flag Emote on the player's own Emote Wheel; works regardless of the season.
  let selfCountry: string | null = null;
  function applySelfCountry(code: string | null): void {
    selfCountry = code;
    hud.setSelfCountry(code);
  }
  function openCountryPickerForSelf(): void {
    showCountryPickerModal({
      parent: hudRoot.querySelector<HTMLElement>(".hud") ?? hudRoot,
      currentCode: selfCountry,
      onPick: (code) => {
        if (ws) sendSetCountry(ws, code);
        applySelfCountry(code);
      },
    });
  }
  if (isNimiqPayWebViewHost()) {
    scheduleMobilePlayLayoutResync();
  }
  /**
   * Shaper Return: the room (and approximate tile) the player was in just before entering The
   * Shaper, so "Leave the Shaper" can send them back where they came from. Persisted in
   * sessionStorage (survives reloads within the browser session) and expires after 30 minutes.
   * It is only a UX hint - the server re-validates room access and walkability on use.
   */
  const SHAPER_RETURN_KEY = "nspace.shaperReturn";
  const SHAPER_RETURN_TTL_MS = 30 * 60 * 1000;
  type ShaperReturnTarget = { roomId: string; x: number; z: number; ts: number };

  function readShaperReturnTarget(): ShaperReturnTarget | null {
    try {
      const raw = sessionStorage.getItem(SHAPER_RETURN_KEY);
      if (!raw) return null;
      const t = JSON.parse(raw) as Partial<ShaperReturnTarget>;
      if (
        typeof t.roomId !== "string" ||
        typeof t.x !== "number" ||
        typeof t.z !== "number" ||
        typeof t.ts !== "number"
      ) {
        return null;
      }
      if (Date.now() - t.ts > SHAPER_RETURN_TTL_MS) {
        sessionStorage.removeItem(SHAPER_RETURN_KEY);
        return null;
      }
      return { roomId: t.roomId, x: t.x, z: t.z, ts: t.ts };
    } catch {
      return null;
    }
  }

  function clearShaperReturnTarget(): void {
    try {
      sessionStorage.removeItem(SHAPER_RETURN_KEY);
    } catch {
      /* storage optional */
    }
  }

  /** Snapshot the current room + position as a Shaper return target (skips the Shaper itself). */
  function rememberRoomBeforeShaper(): void {
    const roomId = game.getRoomId();
    if (!roomId || isCosmeticShopRoomId(roomId)) return;
    const pos = game.getSelfPosition();
    if (!pos) return;
    try {
      sessionStorage.setItem(
        SHAPER_RETURN_KEY,
        JSON.stringify({ roomId, x: pos.x, z: pos.z, ts: Date.now() })
      );
    } catch {
      /* storage optional */
    }
  }

  function targetsTheShaper(roomId: string): boolean {
    const n = normalizeRoomId(roomId);
    return (
      isCosmeticShopRoomId(n) ||
      n === normalizeRoomId(COSMETIC_SHOP_JOIN_CODE)
    );
  }

  /** Give up on a room change the server never answered. */
  let roomChangeGiveUpTimer: ReturnType<typeof setTimeout> | null = null;
  function clearRoomChangeGiveUp(): void {
    if (roomChangeGiveUpTimer !== null) clearTimeout(roomChangeGiveUpTimer);
    roomChangeGiveUpTimer = null;
  }
  /** When the portal around the player opened (`performance.now()`). */
  let portalOpenedAt = 0;
  /** This room change came from a teleporter, which has no `PORTAL_MIN_MS`. */
  let portalSkipsMin = false;
  /** Counts welcomes: an older one that is still waiting must not show the newer room. */
  let arrivalSeq = 0;
  /** False until the first welcome. */
  let inRoom = false;
  /**
   * A room change is on its way: the room we are in stays on screen until the next one
   * replaces it block by block, and a portal turns around the player meanwhile (see
   * `PORTAL_MIN_MS`). A small label appears if that takes long.
   */
  function beginRoomTransition(
    roomId: string,
    labelOverride?: string,
    opts?: { skipPortalMin?: boolean }
  ): void {
    portalSkipsMin = opts?.skipPortalMin === true;
    // Capture where we are leaving from whenever we are about to enter The Shaper, so the
    // return target is recorded for *every* navigation path into it (Shop button, room code, …).
    if (targetsTheShaper(roomId)) {
      rememberRoomBeforeShaper();
    }
    hud.setLoadingLabel(labelOverride ?? loadingLabelForTargetRoom(roomId));
    hud.setLoadingVisible(true, curtain.isUp() ? firstLoadLook() : { quiet: true });
    loadingFeedback.start({ targetRoomId: roomId, blackout: true });
    if (!game.isRoomChangePending()) portalOpenedAt = performance.now();
    sound.headingTo(roomId);
    game.setRoomChangePending(true);
    clearRoomChangeGiveUp();
    roomChangeGiveUpTimer = setTimeout(() => {
      roomChangeGiveUpTimer = null;
      // A new connection has its own deadline (see connectToRoom).
      if (ws?.readyState !== WebSocket.OPEN) return;
      void hideLoadingOverlay();
      hud.appendChat("System", "That room did not load. Please try again.");
    }, ROOM_CHANGE_GIVE_UP_MS);
  }
  hud.setBrandLinksPlayerAddress(address);
  const canvasHost = hudRoot.querySelector(".canvas-host") as HTMLElement;
  hud.setMiningChallengeTokenHandler((captchaToken) => {
    if (ws && ws.readyState === WebSocket.OPEN) {
      sendMiningChallengeVerify(ws, captchaToken);
    }
  });

  const game = new Game(canvasHost);
  const playTrace = new PlayTrace({
    game,
    room: game.renderer.domElement,
    send: (batch) => ws && sendPlayTrace(ws, batch),
    ping: sendPerfPingOnce,
  });
  const holiday = mountHolidayDressing(game);
  const dayNight = mountDayNight(game);
  const miningFx = mountMiningFx(game);
  const sound = mountGameSound({ selfPosition: () => game.getSelfPosition(), muted: streamMode });
  const feel = mountFeel(game, sound, () => selfAddress);
  const waveCards = new WaveCards((address) => (hasBlocked(address) ? null : game.playerCardAnchor(address)));
  game.setRoomGrowsInHandler(() => sound.roomGrowsIn());
  setSoundFeedbackHost({
    token: () => ((selfAddress || address).startsWith("guest:") ? "" : token),
    preview: sound.preview,
  });
  setPrivacyToken(() => token);
  setBlockedHost({
    send: (who, on) => ws !== null && sendBlockPlayer(ws, who, on),
    notice: (text) => hud.showBriefToast(text),
    confirm: (request) => hud.showConfirm(request),
    isAdmin,
    selfIsGuest: () => (selfAddress || address).startsWith("guest:"),
  });
  /** Burst and payout text for a block this player mined: the same for every amount. */
  const showOwnMine = (tile: { x: number; z: number; y?: number }, amountNim: string): void => {
    miningFx.play(tile, selfAddress, true);
    game.showSelfPlayerMiningReward(amountNim);
  };
  /** Local look at it on the tile next to you: no block is mined and nothing is paid. */
  const previewMine = (): void => {
    const p = game.getSelfPosition();
    if (p) showOwnMine({ x: Math.round(p.x) - 1, z: Math.round(p.z) }, "1.0000");
  };
  // The Shaper's Atelier: Hexley's vendor menu (opened from Hexley, the mirror and "Details & buy").
  const shaperVendor = createShaperVendorPanel(hudRoot.querySelector<HTMLElement>(".hud") ?? hudRoot, {
    tryOn: (slot, presetId, label) => game.tryOnAtelierPreset(slot, presetId, label),
    isTriedOn: (slot, presetId) => game.isAtelierPresetTriedOn(slot, presetId),
    takeOff: (slot) => game.clearAtelierTryOn(slot),
    npcSay: (text) => game.sayAsAtelierNpc(text),
    npcName: () => game.atelierNpcName(),
    onLoadoutChanged: () => invalidateWardrobeCache(),
  });
  game.setAtelierInteractHandler((tab, presetId) => shaperVendor.open(tab, presetId));

  if (camJitCapture) {
    game.enableCameraJitterCapture(true);
    const downloadDump = (): void => {
      const dump = game.dumpCameraJitterCapture();
      if (!dump) return;
      const blob = new Blob([JSON.stringify(dump, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `nspace-camjit-${dump.capturedAt.replace(/[:.]/g, "-")}.json`;
      a.click();
      URL.revokeObjectURL(url);
    };
    window.__nspaceCamJitDump = () => {
      const dump = game.dumpCameraJitterCapture();
      if (dump) downloadDump();
      return dump ?? { capturedAt: "", sampleCount: 0, eventCount: 0, summary: {}, events: [], tail: [] };
    };
    window.__nspaceCamJitClear = () => game.clearCameraJitterCapture();
    window.addEventListener("keydown", (ev) => {
      if (ev.key === "J" && ev.shiftKey && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
        ev.preventDefault();
        downloadDump();
      }
    });
    // eslint-disable-next-line no-console
    console.info(
      "[DEBUG-camjit] enabled — walk a straight line, then Shift+J (or __nspaceCamJitDump()) to save JSON"
    );
  }

  syncPayTouchDebug({
    getSnapshot: () => ({
      game: game.getTouchDebugState(),
      actionWheelOpen: hud.isActionWheelOpen(),
      route: location.pathname,
      pseudoFs: isPseudoFullscreenActive(),
      payHost: isNimiqPayWebViewHost(),
    }),
    onForceUnfreeze: () => {
      game.forceReleaseAllTouchGestures();
      hud.hideActionWheel();
      defaultForceUnfreezeExtras();
    },
  });
  game.setMapOverviewUnlocked(isAdmin(address));
  hud.onTelescopeHoldStart(() => {
    game.beginTelescopeHold();
  });
  hud.onTelescopeHoldEnd(() => {
    game.endTelescopeHold();
  });
  async function syncTelescopeUnlockFromAchievements(): Promise<void> {
    const payload = await fetchMyAchievements();
    const unlocked = payload?.telescopeUnlocked === true;
    game.setTelescopeUnlocked(unlocked);
    hud.setTelescopeUnlocked(unlocked);
  }
  void syncTelescopeUnlockFromAchievements();
  // Room minimap (all rooms): whole room + current view outline.
  const roomMinimap = createRoomMinimap(
    (canvasHost.parentElement?.querySelector(":scope > .hud > .hud-top") as HTMLElement | null) ??
      hudRoot,
    () => {
      const self = game.getSelfPosition();
      return {
        footprint: game.getGroundViewFootprint(),
        self: self ? { x: self.x, z: self.z } : null,
        goal: game.getWalkGoal(),
      };
    },
    {
      revision: () => game.getMinimapRevision(),
      collect: () => game.collectMinimapTiles(),
      collectEdited: () => game.collectEditedMinimapTiles(),
    },
    (x, z) => {
      if (streamMode || ws?.readyState !== WebSocket.OPEN) return;
      if (game.isRoomChangePending()) return;
      if (game.beginMapWalk(x, z)) sendMoveNear(ws, x, z);
    }
  );
  // worldcup: mount corner-docked worldcup HUD inside the letterbox (the rendered game area)
  // so it stays within game bounds instead of spilling into the black letterbox bars.
  const worldcupHudParent =
    (canvasHost.parentElement as HTMLElement | null) ?? hudRoot;
  // worldcup: seasonal soccer scoreboard (only meaningful in the field room)
  const worldcupScoreboard = WORLDCUP_ENABLED_CLIENT
    ? new WorldcupScoreboard(hudRoot.querySelector<HTMLElement>(".hud-top") ?? worldcupHudParent, {
        windows: hudRoot.querySelector<HTMLElement>(".hud") ?? hudRoot,
      })
    : null;
  if (worldcupScoreboard) {
    worldcupScoreboard.onChangeCountry = (code) => {
      if (ws) sendSetCountry(ws, code);
    };
  }
  let worldcupAutoPromptShown = false;
  // worldcup: 1v1 Match HUD (clock + scores + result) shown only inside a Match Pitch.
  // worldcup: 1v1 Match HUD (clock + scores + result) shown only inside a Match Pitch.
  const worldcupMatchHud = WORLDCUP_ENABLED_CLIENT
    ? new WorldcupMatchHud(worldcupHudParent)
    : null;
  // worldcup: off-screen ball edge chevron for active pitch players.
  const worldcupBallEdgeMarker = WORLDCUP_ENABLED_CLIENT
    ? new WorldcupBallEdgeMarker(worldcupHudParent)
    : null;
  if (worldcupMatchHud) {
    worldcupMatchHud.setSelfAddress(address);
    worldcupMatchHud.onLeave = () => {
      if (ws) sendLeaveMatch(ws);
    };
  }
  const mosquitoTagHud = MOSQUITO_TAG_ENABLED_CLIENT
    ? new MosquitoTagHud()
    : null;
  const mosquitoTagEdgeMarkers = MOSQUITO_TAG_ENABLED_CLIENT
    ? new TagParticipantEdgeMarkers(worldcupHudParent)
    : null;
  /** End post-goal kickoff freeze when HUD countdown or server matchState says play resumes. */
  const finishWorldcupKickoffFreeze = (): void => {
    if (game.isWorldcupMoveLocked()) {
      game.setWorldcupMoveLocked(false);
    }
  };
  // worldcup: pre-teleport handshake countdown overlay (shown in the origin room).
  const worldcupMatchCountdown = WORLDCUP_ENABLED_CLIENT
    ? new WorldcupMatchCountdown()
    : null;
  // worldcup: spectating is no longer a teleport-on-click. You walk onto the portal's
  // footprint tile and press the "Watch" intent pill (see syncPortalEnterButton).
  // worldcup: touch joystick for pitch movement (touch / Nimiq Pay only).
  const worldcupJoystickTouchHost =
    (typeof window !== "undefined" &&
      window.matchMedia?.("(pointer: coarse)").matches) ||
    isNimiqPayWebViewHost();
  const worldcupJoystick =
    WORLDCUP_ENABLED_CLIENT && worldcupJoystickTouchHost
      ? new WorldcupJoystick()
      : null;
  const worldcupMovementModeToggle =
    WORLDCUP_ENABLED_CLIENT && worldcupJoystickTouchHost
      ? new WorldcupMovementModeToggle(worldcupHudParent)
      : null;
  // The floating joystick is a visual the game positions; Game owns the tap-vs-drag gesture and
  // drives showAt/moveThumbTo/hide from its own pitch pointer pipeline.
  game.setWorldcupJoystickView(worldcupJoystick);
  if (worldcupMovementModeToggle) {
    const savedMoveMode = loadPitchMovementMode();
    game.setWorldcupPitchMovementMode(savedMoveMode);
    worldcupMovementModeToggle.setMode(savedMoveMode);
    worldcupMovementModeToggle.onChange = (mode) => {
      savePitchMovementMode(mode);
      game.setWorldcupPitchMovementMode(mode);
    };
  }
  // Releasing the joystick sends an immediate (un-rate-limited) stop so the player halts at once.
  game.setWorldcupStopMoveHandler(() => {
    const s = ws;
    if (s) sendStopMove(s);
  });
  // True while watching a 1v1 from the stands (fixed position; no joystick/tap movement).
  let worldcupSpectating = false;
  // worldcup: which side's default camera orientation we've applied for the current Match, so the
  // 180-degree default for side a is set once on entry and never fights a manual re-orbit.
  let worldcupAppliedMatchSide: "a" | "b" | null = null;
  const updateWorldcupPitchControls = (): void => {
    const onPitch =
      worldcupIsFieldLikeRoomId(worldcupCurrentRoomId) && !worldcupSpectating;
    game.setWorldcupJoystickEnabled(!!worldcupJoystick && onPitch);
    worldcupMovementModeToggle?.setVisible(!!worldcupMovementModeToggle && onPitch);
    const stackBelow =
      onPitch &&
      worldcupIsMatchPitchRoomId(worldcupCurrentRoomId) &&
      worldcupMatchHud?.isBarVisible()
        ? worldcupMatchHud.layoutRoot
        : null;
    worldcupMovementModeToggle?.setStackBelow(stackBelow);
  };
  // worldcup: local mirror of the open-Challenge toggle + current room (for the donut label).
  let worldcupSelfChallengeOpen = false;
  let lastMosquitoTag: MosquitoTagWire | null = null;
  function tagRoomLocked(): boolean {
    return participantRoomLocked(lastMosquitoTag, selfAddress || address);
  }
  function noticeTagRoomLocked(): void {
    hud.setStatus(t("mosquitoTag.roomLocked"));
  }
  /** In a game that fills the screen: nothing of the Space comes in between, and what is their own waits. */
  let elsewhere = false;
  const onReturn: (() => void)[] = [];
  const goneElsewhere = (yes: boolean): void => {
    elsewhere = yes;
    sound.elsewhere(yes);
    hud.setElsewhere(yes);
    if (yes) game.clearAchievementCelebrations();
    else for (const show of onReturn.splice(0)) show();
  };
  const communityGames = mountCommunityGames({
    game,
    parent: worldcupHudParent,
    self: () => selfAddress || address,
    send: (call) => !streamMode && ws !== null && sendAddonCall(ws, call),
    notice: (text) => hud.setStatus(text),
    confirmLeave: () =>
      hud.showConfirm({
        title: t("games.leaveTitle"),
        message: t("games.leaveMessage"),
        confirmLabel: t("games.leave"),
      }),
    volume: () => {
      const { on, volume } = getSoundSettings().effects;
      return on ? volume / 100 : 0;
    },
    needsRoom: (yes) => hud.makeRoomForGame(yes),
    expects: (id) => connected?.expects(id),
    landing: () => connected?.landing(),
    frameOrigins: frameOrigins(),
    sound: {
      countdown: (ms) => sound.countdown("game", ms),
      countdownOff: () => sound.countdownOff("game"),
      move: () => sound.gameMove(),
      win: () => sound.gameWon(),
      rps: (what) => sound.gameShow(what),
      elsewhere: goneElsewhere,
      leapt: (near) => sound.leapt(near),
      splashed: (near, out) => sound.splashed(near, out),
      landed: () => sound.landed(),
    },
  });
  /** True when this player has to stay, and was told or asked. */
  function tagBlocksRoomChange(targetRoomId?: string): boolean {
    const locked = tagRoomLocked();
    if (!locked && !communityGames.playing()) return false;
    if (
      targetRoomId &&
      normalizeRoomId(targetRoomId) === normalizeRoomId(game.getRoomId())
    ) {
      return false;
    }
    if (locked) noticeTagRoomLocked();
    else communityGames.close();
    return true;
  }
  function sendJoinRoomGuarded(socket: WebSocket, roomId: string): void {
    if (tagBlocksRoomChange(roomId)) return;
    sendJoinRoom(socket, roomId);
  }
  if (import.meta.env.DEV) {
    // Dev-only console / headless-playtest hooks (never in production builds).
    (window as unknown as { __nspaceDev?: unknown }).__nspaceDev = {
      joinRoom: (id: string) => ws && sendJoinRoomGuarded(ws, id),
      roomId: () => game.getRoomId(),
      /** Use an owned usable (deploys on your own tile, like the action wheel). */
      useItem: (sku: string) => {
        const p = game.getSelfPosition();
        if (ws && p) sendDeployCosmetic(ws, sku, Math.round(p.x), Math.round(p.z));
      },
      /** Try on a Look as in The Shaper (e.g. tryOn("chatBubble", "bubble-shaper-…")). */
      tryOn: (slot: Parameters<typeof game.tryOnAtelierPreset>[0], presetId: string, label?: string) =>
        game.tryOnAtelierPreset(slot, presetId, label ?? presetId),
      pos: () => game.getSelfPosition(),
      /** Play a mining burst on the tile next to you (nothing is paid): mine(). */
      mine: previewMine,
      /** Hear an effect: sound.try("goal"). What plays now: sound.status(). */
      sound,
      /** The three.js scene, for headless capture scripts (hide a label, inspect objects). */
      scene: () => game.scene,
      moveTo: (x: number, z: number) => ws && sendMoveTo(ws, x, z, 0),
      /** Canvas position of a world point, to aim clicks in capture scripts. */
      screenOf: (x: number, y: number, z: number) => game.getWorldScreenPosition(x, y, z),
      voxelTexts: () => game.voxelTexts.list(),
      openShaper: (tab?: Parameters<typeof shaperVendor.open>[0], presetId?: string) =>
        shaperVendor.open(tab, presetId),
      membershipBanner: () => membership.debug.banner("nudge"),
      /** Screenshot helper: open the checkout on a fake item at a given design + phase. */
      checkoutDemo: (phase: CheckoutPhase, failure?: "cancelled" | "timeout" | "error") => {
        const swatch = (): HTMLElement => {
          const img = document.createElement("img");
          img.src = cosmeticThumbnailDataUrl("aura-shaper-prismatic") ?? "";
          img.alt = "";
          img.className = "shaper-thumb";
          return img;
        };
        const co = openShaperCheckout(
          {
            cosmeticSku: "demo-prismatic",
            presetId: "aura-shaper-prismatic",
            slot: "aura",
            slotLabel: "Aura",
            displayName: "Prismatic",
            rarity: "legendary",
            priceLabel: "0.001",
            thumb: swatch,
            equippable: true,
          },
          {
            parent: hudRoot.querySelector<HTMLElement>(".hud") ?? hudRoot,
            payerLabel: "NQ07 …0001",
            equip: async () => {},
            onUnlocked: () => {},
          }
        );
        co.showPhase(phase, failure);
      },
    };
  }
  // wilds: controller (alpha; reached only through an admin-placed teleporter)
  const wilds = new WildsController({
    game,
    getSocket: () => ws,
    selfAddress: () => selfAddress || address,
    sound,
  });
  const land = new LandController({
    game,
    getSocket: () => ws,
    selfAddress: () => selfAddress || address,
    isAdmin: () => isAdmin(selfAddress || address),
    walkTo: (x, z) => {
      if (ws) sendMoveTo(ws, x, z, 0);
    },
    leaveBuildMode: () => {
      game.setBuildMode(false);
      game.setFloorExpandMode(false);
      syncBuildHud();
    },
    enterBuildMode: () => {
      game.setFloorExpandMode(false);
      game.setBuildMode(true);
      syncBuildHud();
    },
    offerRooms: (open) => hud.setBuildRooms(open && { label: t("land.myRooms"), open }),
    showChat: (title, lines) => {
      hud.setSpaceChat(title, lines !== undefined, t("land.onlyHere"));
      const me = (selfAddress || address).replace(/\s+/g, "").toUpperCase();
      for (const l of lines ?? []) {
        hud.appendChat(l.from, l.text, {
          fromAddress: l.fromAddress,
          profileIsSelf: l.fromAddress === me,
          historical: true,
          skipSystemDedup: true,
          inSpace: true,
        });
      }
    },
  });
  const dieSigns = new DieSigns(game, (rolledBy, name) => hud.openPlayerProfile(rolledBy, name));
  // Beside the canvas, so that it is measured from the same corner and cut off at the same edge.
  game.renderer.domElement.parentElement?.append(dieSigns.root);
  const goldRoom = new GoldRoomController({
    game,
    getSocket: () => ws,
    selfAddress: () => selfAddress || address,
    toast: (text) => hud.showBriefToast(text),
    watchOnly: streamMode,
    windows: hudRoot.querySelector<HTMLElement>(".hud") ?? hudRoot,
    changed: () => land.setGoldGifts(goldRoom.enabled ? (want) => goldRoom.openWindow(want) : null),
    watch: (now) => {
      if (streamMode && streamGold) streamToGoldRoom(now);
    },
  });
  /** land: the space the chat box talks to, if any. */
  const chatSpaceId = (): number => (hud.isSpaceChatChosen() ? land.chatZoneId : 0);
  const ownChat = new OwnChat(() => game.removeOwnChatBubble());
  const shownLines = new ShownLines();
  /** Says it in the room, or to one player. False when it has to wait in the field. */
  const say = (text: string, to: { address: string; name: string } | null = null): boolean => {
    if (to) {
      // Roster picks carry an address; a typed "/w name " with no roster match carries
      // only a name, which the server resolves (custom username / display name).
      const target = to.address ? { toAddress: to.address } : { toName: to.name };
      return ownChat.say({
        room: null,
        send: (seq) => ws !== null && sendWhisper(ws, target, text, seq),
        show: (state) => {
          const line = hud.appendWhisper({
            direction: "out",
            partnerAddress: to.address,
            partnerName: to.name,
            text,
            own: state === "said" ? undefined : state,
          });
          return () => line.remove();
        },
      });
    }
    const space = chatSpaceId();
    const room = normalizeRoomId(game.getRoomId());
    const me = selfPlayerState();
    return ownChat.say({
      room,
      send: (seq) => ws !== null && sendChat(ws, text, space, seq, room),
      show: (state) => {
        const line = hud.appendChat(me?.displayName ?? walletDisplayName(address), text, {
          fromAddress: address,
          profileIsSelf: true,
          cosmeticBubbleClass: chatBubbleClassForPreset(me?.cosmeticChatBubble),
          inSpace: space !== 0,
          own: state === "said" ? undefined : state,
        });
        return () => line?.remove();
      },
      bubble: () => {
        // An invisible admin gets none from the server either.
        if (me?.adminInvisible) return;
        const reacting = game.showChatBubble(selfAddress, text, undefined, true);
        if (reacting) feel.reacted(reacting);
      },
    });
  };
  let canReturnToLastRoom = false;
  const syncReturnHomeButton = (): void => {
    const inHub = normalizeRoomId(game.getRoomId()) === CHAMBER_ROOM_ID;
    const locked = tagRoomLocked();
    const lastRoom = canReturnToLastRoom && !locked;
    // The portal is the way out of the Overspace; a button beside it would be a way to miss it.
    const inOverspace = isOverspaceRoomId(game.getRoomId());
    // A run of the Experience Hall has a button of its own, back to where the player came from.
    const inHallRun = isHallRunRoom(game.getRoomId());
    hud.setReturnHomeVisible((lastRoom || !inHub) && !locked && !inOverspace && !inHallRun, lastRoom);
    hud.setRoomNavLocked(locked);
    if (locked) closeRoomsModal();
  };
  function applyMosquitoTag(snap: MosquitoTagWire | null): void {
    const prevHolder = lastMosquitoTag?.holder ?? null;
    const prevPlaying = lastMosquitoTag?.phase === "playing";
    lastMosquitoTag = snap;
    if (!MOSQUITO_TAG_ENABLED_CLIENT) {
      game.setMosquitoTag(null);
      mosquitoTagHud?.hide();
      mosquitoTagEdgeMarkers?.hide();
      game.setPayTagTelescopeZoom(false);
      syncReturnHomeButton();
      return;
    }
    game.setMosquitoTag(snap);
    const self = selfAddress || address;
    mosquitoTagHud?.sync(snap, self, (id) => {
      const p = lastPlayers.find((pl) => sameTagAddress(pl.address, id));
      const named = p?.displayName?.trim() ?? "";
      return named || walletDisplayName(id);
    });
    if (snap && listHasTagAddress(snap.participants, self)) {
      if (snap.phase === "countdown") sound.countdown("tag", snap.countdownRemainingMs);
      else sound.countdownOff("tag");
      const passed =
        prevPlaying &&
        snap.phase === "playing" &&
        prevHolder &&
        snap.holder &&
        !sameTagAddress(prevHolder, snap.holder);
      if (passed) sound.mosquitoPassed();
      if (snap.phase === "playing") sound.roundEndsIn(snap.roundRemainingMs);
      else sound.roundOver(snap.phase === "result");
    } else {
      sound.countdownOff("tag");
      sound.roundOver(false);
    }
    const flash = tagScreenFlash({
      prevHolder,
      nextHolder: snap?.holder ?? null,
      selfAddress: self,
      prevPlaying,
      nextPlaying: snap?.phase === "playing",
    });
    if (flash === "obtain") mosquitoTagHud?.announceYouAreHolder();
    if (flash === "pass") mosquitoTagHud?.announceYouPassed();
    game.setPayTagTelescopeZoom(
      payTagTelescopeZoomActive(snap, self, isNimiqPayWebViewHost())
    );
    syncReturnHomeButton();
  }
  function sendMosquitoTagAction(
    socket: WebSocket,
    action: "raise" | "cancel" | "join" | "leave" | "start"
  ): void {
    if (streamMode) return;
    if (socket.readyState !== WebSocket.OPEN) return;
    sendMosquitoTag(socket, action);
  }
  let directInviteActive = false;
  // Latest Play Space state, kept so the persistent share button can re-open the panel with
  // the current room code / QR after it's been dismissed.
  let lastDirectInviteState: DirectInviteLobbyState | null = null;
  // The Play Space whose share panel we've already auto-opened once (don't re-pop on updates).
  let directInviteAutoShownSlug: string | null = null;
  const directInviteLobby = createDirectInviteLobbyOverlay(hudRoot.querySelector<HTMLElement>(".hud") ?? hudRoot, {
    onCancel: () => {
      if (ws?.readyState === WebSocket.OPEN) sendCancelDirectInvite(ws);
      directInviteActive = false;
      lastDirectInviteState = null;
      directInviteAutoShownSlug = null;
      hud.setPlaySpaceShareVisible(false);
      directInviteLobby.hide();
    },
  });
  // Re-open the share panel from the persistent HUD button (owner + guests).
  const openDirectInviteSharePanel = (): void => {
    if (lastDirectInviteState) directInviteLobby.show(lastDirectInviteState);
  };
  hud.onPlaySpaceShareOpen(openDirectInviteSharePanel);
  let worldcupCurrentRoomId = "";
  // worldcup: scheduled "Entering the match..." loading screen fired when the pre-teleport
  // countdown reaches zero; cleared if a room welcome (or socket close) preempts it.
  let worldcupMatchEnterTimer: ReturnType<typeof setTimeout> | null = null;
  if (streamMode) {
    game.setStreamObserverMode(true);
    game.setStreamBubblesHidden(!streamChat);
  }

  hud.bindTileInspectorPreviewGame(game);
  game.setViewInterestReporter((rect) => {
    if (ws?.readyState === WebSocket.OPEN) {
      sendViewInterest(ws, rect, {
        retainLoaded: game.isStreamPresentationActive(),
      });
    }
  });

  let streamDirector: StreamDirector | null = null;
  if (streamMode && streamDebug) mountStreamPanDebugPanel(game, hudRoot);

  function resolveInitialRoomId(): string {
    if (opts?.initialRoomId) return normalizeRoomId(opts.initialRoomId);
    const roomParam = query.get("room")?.trim();
    if (roomParam) return normalizeRoomId(roomParam);
    if (streamMode) return PIXEL_ROOM_ID;
    if (sessionNimiqPay && opts?.needsTutorial === true) return TUTORIAL_ROOM_ID;
    if (opts?.start === "arcade") return ARCADE_ROOM_ID;
    return ROOM_ID;
  }

  let tutorialWelcome: TutorialWelcome | undefined;
  let tutorialSocialSuppressed = false;
  let pendingTutorialHubWelcome = false;
  /** One look per login, in the first room the player lands in. Whoever signed in over the game is busy playing: next time. */
  let updateSplashDone = opts?.stay !== undefined;

  /** Mark Hub arrival for the Exit cinematic (door or Exit Teleporter). */
  function maybeArmTutorialHubWelcome(targetRoomId: string): boolean {
    const fromTutorial =
      normalizeRoomId(game.getRoomId()) === TUTORIAL_ROOM_ID &&
      tutorialWelcome?.lessonMode === true &&
      typeof tutorialWelcome.session?.doorPaidAt === "number";
    const toHub = normalizeRoomId(targetRoomId) === CHAMBER_ROOM_ID;
    if (!fromTutorial || !toHub) return false;
    pendingTutorialHubWelcome = true;
    return true;
  }

  function flushTutorialHubWelcomeCinematic(): void {
    if (!pendingTutorialHubWelcome) return;
    pendingTutorialHubWelcome = false;
    hud.showTutorialCinematic(TUTORIAL_CINEMATIC_TITLES.exit);
  }

  function syncTutorialMineHighlight(): void {
    if (!shouldShowTutorialMineHighlight(tutorialWelcome)) {
      game.setTutorialMineHighlight(null);
      return;
    }
    game.setTutorialMineHighlight(
      parseTutorialMineTileCoords(tutorialWelcome?.mineTile)
    );
  }

  function syncTutorialAttentionCue(roomId?: string | null): void {
    const rid = roomId ?? game.getRoomId();
    // Getters: each one searches every block, and only the current tutorial step needs one.
    const targets = resolveTutorialAttentionTargets(tutorialWelcome, rid, {
      get mineTiles() {
        return game.listClaimableGoldTiles();
      },
      get unlockPadTiles() {
        return game.listUnlockPadTiles();
      },
      get exitTile() {
        return game.findTutorialHubExitTile();
      },
    });
    game.setTutorialAttentionCues(targets);
  }

  function syncTutorialStepCoach(roomId?: string | null): void {
    hud.setTutorialStepCoach(
      deriveTutorialCoachState(
        tutorialWelcome,
        roomId ?? game.getRoomId()
      )
    );
  }

  let tutorialFeatureEnabled = false;

  function syncTutorialResetMenu(roomId?: string | null): void {
    const rid = normalizeRoomId(roomId ?? game.getRoomId());
    hud.setResetTutorialVisible(
      shouldShowTutorialResetMenu({
        inTutorialRoom: rid === TUTORIAL_ROOM_ID,
        isAdmin: isAdmin(address),
        tutorialFeatureEnabled,
      })
    );
  }

  const tutorialEscape = new TutorialEscapeTimer({
    onEscapeCountdown: (sec) => {
      hud.setStatus(`Pay is taking a while… ${sec}s`);
    },
    onEscapeFire: () => {
      void (async () => {
        await postTutorialUnstick(token, apiUrl("/api/tutorial/unstick"));
        await postTutorialAbandon(token, apiUrl("/api/tutorial/abandon"));
        hud.setStatus(
          "Tutorial is broken. Bet you have never heard that before :sweatsmile:."
        );
        tutorialWelcome = undefined;
        game.setTutorialAttentionCues([]);
        syncTutorialStepCoach();
        connectToRoom(CHAMBER_ROOM_ID, undefined, { resume: false });
      })();
    },
  });

  let tutorialDoorPayInFlight = false;

  async function runTutorialDoorPayFlow(): Promise<boolean> {
    if (!shouldOfferTutorialUnlockGate(tutorialWelcome)) {
      // Already past Pay (signed/acked, escape, or complete) - treat as success.
      // Still on Mine or no welcome - do not unlock yet.
      return (
        typeof tutorialWelcome?.session?.doorPaidAt === "number" ||
        typeof tutorialWelcome?.session?.gateUnstuckAt === "number" ||
        typeof tutorialWelcome?.completedAt === "number"
      );
    }
    if (tutorialDoorPayInFlight) return false;
    tutorialDoorPayInFlight = true;
    try {
      const confirmed = await hud.showConfirm({
        title: "Unlock this pad?",
        message:
          "In the rest of the game, unlocking costs NIM. This tutorial pad is free - sign a short message to continue.",
        detail: TUTORIAL_DOOR_UNLOCK_MESSAGE,
        confirmLabel: "Sign & unlock",
        cancelLabel: "Not now",
      });
      if (!confirmed) {
        hud.setStatus("Unlock cancelled - tap Unlock when you are ready.");
        return false;
      }
      const signed = await signTutorialDoorUnlock({ escape: tutorialEscape });
      if (!signed.ok) {
        if (!signed.cancelled) {
          hud.setStatus("Sign failed - try Unlock again.");
        }
        return false;
      }
      if (signed.simulated) {
        hud.showBriefToast("Dev: simulated tutorial Unlock sign");
      }
      const sent = await postTutorialDoorSent(token, apiUrl("/api/tutorial/door-sent"));
      if (sent.ok) {
        tutorialWelcome = {
          ...tutorialWelcome,
          session: { ...tutorialWelcome.session, doorPaidAt: Date.now(), lastStep: "exit" },
        };
        const pad = game.getAdjacentLockedUnlockPad();
        if (pad) game.markUnlockPadUnlocked(pad.instanceId);
        // Bootstrap tutorial pad id (also granted server-side).
        game.markUnlockPadUnlocked("tutorial-path-unlock-pad-v1");
        hud.setStatus("Path unlocked - walk north and Enter the Exit Teleporter.");
        syncTutorialStepCoach();
        syncTutorialAttentionCue();
        hud.showTutorialCinematic(TUTORIAL_CINEMATIC_TITLES.pay);
        hud.pulseTutorialStepCoach("pay");
      }
      return sent.ok;
    } finally {
      tutorialDoorPayInFlight = false;
    }
  }

  let unlockPadPayInFlight = false;
  async function runUnlockPadPaymentIntentFlow(instanceId: string): Promise<void> {
    if (unlockPadPayInFlight) return;
    unlockPadPayInFlight = true;
    try {
      const { createUnlockPadIntent, syncUnlockPadPayment } = await import(
        "./unlockPad/api.js"
      );
      const roomId = game.getRoomId();
      hud.setStatus("Creating payment…");
      let created;
      try {
        created = await createUnlockPadIntent(roomId, instanceId);
      } catch (e) {
        const err = String((e as Error)?.message ?? e);
        if (err === "already_unlocked") {
          game.markUnlockPadUnlocked(instanceId);
          hud.setStatus("Already unlocked.");
          return;
        }
        if (err === "payment_intent_not_configured") {
          hud.setStatus("Payment Intent service is not configured on this server.");
          return;
        }
        if (/Unknown featureKind/i.test(err)) {
          hud.setStatus(
            "Could not start unlock payment (Payment Intent service is outdated - rebuild the payment-intent container)."
          );
          return;
        }
        hud.setStatus(`Could not start unlock payment (${err}).`);
        return;
      }
      const { sendUnlockPadPaymentIntent, isUnlockPadPaymentUserCancel } =
        await import("./unlockPad/pay.js");
      try {
        hud.setStatus(
          isNimiqPayWebViewHost()
            ? "Opening wallet…"
            : "Opening Nimiq Hub…"
        );
        await sendUnlockPadPaymentIntent(created.intent);
      } catch (e) {
        if (isUnlockPadPaymentUserCancel(e)) return;
        const err = String((e as Error)?.message ?? e);
        if (err === "missing_memo" || err === "missing_recipient" || err === "invalid_amount") {
          hud.setStatus("Could not open unlock payment (invalid intent).");
          return;
        }
        hud.setStatus("Pay failed - try Unlock again.");
        return;
      }
      hud.setStatus("Confirming payment…", { sticky: true });
      for (let i = 0; i < 24; i++) {
        try {
          const synced = await syncUnlockPadPayment(
            created.intent.intentId,
            roomId,
            instanceId
          );
          if (synced.ok) {
            game.markUnlockPadUnlocked(instanceId);
            hud.setStatus("Path unlocked.");
            return;
          }
        } catch (e) {
          const err = String((e as Error)?.message ?? e);
          if (err === "payment_pending" || err.includes("pending")) {
            await new Promise((r) => setTimeout(r, 1500));
            continue;
          }
          hud.setStatus(`Unlock sync failed (${err}). Tap Unlock to retry.`);
          return;
        }
        await new Promise((r) => setTimeout(r, 1500));
      }
      hud.setStatus("Payment still confirming - tap Unlock to retry.");
    } finally {
      unlockPadPayInFlight = false;
    }
  }

  /** `?streamGold=1`: the stream goes to the gold room and back to its own room afterwards. */
  let streamRoomAskedAt = -Infinity;
  let streamGoldFramed = "";
  function streamToGoldRoom(now: GoldNow | null): void {
    const room = now ? normalizeRoomId(now.roomId) : PIXEL_ROOM_ID;
    if (normalizeRoomId(game.getRoomId()) !== room) {
      // Asked again only if the other room does not load.
      if (performance.now() - streamRoomAskedAt < 30_000) return;
      streamRoomAskedAt = performance.now();
      connectToRoom(room, undefined, { resume: false });
      return;
    }
    streamRoomAskedAt = -Infinity;
    if (now) frameGoldRoom(now);
  }

  /** Hold the camera on the gold instead of panning over the whole room. */
  function frameGoldRoom(now: GoldNow): void {
    const key = `${now.roomId}|${JSON.stringify(now.parts)}`;
    if (streamGoldFramed === key) return;
    streamGoldFramed = key;
    streamDirector?.stop();
    streamDirector = null;
    const view = goldView(now.parts);
    game.setStreamPanEnabled(false);
    game.setStreamCameraMode("detached");
    game.setCameraLookAtTarget(view.x, 0, view.z, { durationMs: 1500 });
    game.animateStreamCameraPoseTo(1, 1500);
    game.animateZoomFrustumTo(view.size, 1500);
  }

  function applyStreamPresentation(): void {
    if (!streamMode) return;
    if (streamGoldFramed) {
      streamGoldFramed = "";
      game.animateStreamCameraPoseTo(0, 0);
    }
    hud.setStreamCinemaMode(true, {
      showChat: streamChat,
      onLayout: () => game.resize(),
    });
    hud.setStreamBroadcastOverlay({
      visible: true,
      subtitle: "Play Nimiq Space at https://nimiq.space",
    });
    game.setStreamPresentationActive(true);
    game.setContinuousRender(true);
    game.setStreamBubblesHidden(!streamChat);
    game.animateZoomFrustumTo(game.getStreamOverviewFrustumSize(), 0);
    const center = game.getRoomLookAtCenter();
    game.setCameraLookAtTarget(center.x, center.y, center.z, { instant: true });
    if (streamFollow) {
      streamDirector?.stop();
      streamDirector = new StreamDirector({
        game,
        selfAddress: address,
        panOverview: !streamNoScroll,
        onFollowBar: (state) => hud.setStreamFollowBar(state),
      });
      streamDirector.start();
    } else if (!streamNoScroll) {
      game.setStreamPanEnabled(true);
    } else {
      game.setStreamPanEnabled(false);
    }
    // Letterbox + room bounds may settle after this tick; refresh stream sizing.
    game.resize();
    requestAnimationFrame(() => {
      game.resize();
    });
  }

  if (streamMode) {
    hud.setStreamCinemaMode(true, { showChat: streamChat });
    hud.setStreamBroadcastOverlay({
      visible: true,
      subtitle: "Play Nimiq Space at https://nimiq.space",
    });
  }
  type KnownRoomRow = {
    id: string;
    displayName: string;
    ownerAddress: string | null;
    playerCount: number;
    isPublic: boolean;
    isBuiltin: boolean;
    isOfficial: boolean;
    canEdit: boolean;
    isDeleted: boolean;
    canDelete: boolean;
    canRestore: boolean;
    buildScore: number;
    thumbsUpCount: number;
    viewerThumbedUp: boolean;
  };
  type TeleporterDestinationRoomRow = {
    id: string;
    displayName: string;
    isPublic: boolean;
    playerCount: number;
    isOfficial: boolean;
    isBuiltin: boolean;
  };
  let knownRooms: KnownRoomRow[] = [];
  let roomsCatalogTab: "official" | "mine" | "public" | "admin" | "deleted" =
    "official";
  let roomsSelectedId: string | null = null;
  const MIN_BUILDS_FOR_PUBLIC = 50;

  function publicBuildGateHint(score: number): string {
    return `Public rooms require ${MIN_BUILDS_FOR_PUBLIC} builds (${Math.max(0, score)}/${MIN_BUILDS_FOR_PUBLIC}).`;
  }

  function roomExemptFromPublicGate(room: KnownRoomRow): boolean {
    return room.isBuiltin || room.isOfficial;
  }

  function canRoomGoPublic(room: KnownRoomRow): boolean {
    return roomExemptFromPublicGate(room) || room.buildScore >= MIN_BUILDS_FOR_PUBLIC;
  }

  function syncRoomsPublicCheckbox(room: KnownRoomRow | undefined): void {
    if (!room) return;
    const exempt = roomExemptFromPublicGate(room);
    roomsEditPublicInput.disabled = exempt;
    const hint = roomsEditPublicGateHint;
    if (exempt) {
      hint.hidden = true;
      hint.textContent = "";
      return;
    }
    hint.hidden = true;
    hint.textContent = publicBuildGateHint(room.buildScore);
  }

  function onEditPublicCheckboxAttempt(): void {
    const room = roomsEditingRoomId
      ? knownRooms.find(
          (x) => normalizeRoomId(x.id) === normalizeRoomId(roomsEditingRoomId!)
        )
      : undefined;
    if (!room || roomExemptFromPublicGate(room)) return;
    if (roomsEditPublicInput.checked && !canRoomGoPublic(room)) {
      roomsEditPublicInput.checked = false;
      roomsEditPublicGateHint.textContent = publicBuildGateHint(room.buildScore);
      roomsEditPublicGateHint.hidden = false;
      return;
    }
    roomsEditPublicGateHint.hidden = true;
  }

  function compactWallet(a: string): string {
    return a.replace(/\s+/g, "").toUpperCase();
  }

  /** Stable sort for room labels; avoids `localeCompare` edge cases with emoji / rare Unicode. */
  function safeRoomNameCompare(a: string, b: string): number {
    const as = typeof a === "string" ? a : "";
    const bs = typeof b === "string" ? b : "";
    let cmp = 0;
    try {
      cmp = as.localeCompare(bs, "en", { sensitivity: "accent", numeric: true });
    } catch {
      if (as < bs) return -1;
      if (as > bs) return 1;
      return 0;
    }
    if (cmp !== 0) return cmp;
    return 0;
  }

  function normalizeRoomCatalogDisplayName(
    raw: string | undefined,
    idFallback: string
  ): string {
    const t = typeof raw === "string" ? raw.trim() : "";
    const base = t.length > 0 ? t : idFallback;
    try {
      return base.normalize("NFC");
    } catch {
      return base;
    }
  }

  function viewerOwnsRoom(r: KnownRoomRow): boolean {
    if (!r.ownerAddress) return false;
    return compactWallet(r.ownerAddress) === compactWallet(address);
  }

  /** Hub + owned rooms for players; full catalog (incl. private) for admins - teleporter room picker. */
  function teleporterDestinationRoomOptions(): TeleporterDestinationRoomRow[] {
    const nHub = normalizeRoomId(HUB_ROOM_ID);
    const rowFromKnown = (r: KnownRoomRow): TeleporterDestinationRoomRow => ({
      id: normalizeRoomId(r.id),
      displayName: normalizeRoomCatalogDisplayName(r.displayName, r.id),
      isPublic: r.isPublic,
      playerCount: r.playerCount,
      isOfficial: r.isOfficial,
      isBuiltin: r.isBuiltin,
    });
    if (isAdmin(address)) {
      const out: TeleporterDestinationRoomRow[] = [];
      for (const r of knownRooms) {
        if (r.isDeleted) continue;
        out.push(rowFromKnown(r));
      }
      if (WORLDCUP_ENABLED_CLIENT) {
        const nField = normalizeRoomId(WORLDCUP_FIELD_ROOM_ID);
        if (!out.some((r) => normalizeRoomId(r.id) === nField)) {
          const fieldRow = knownRooms.find(
            (r) => normalizeRoomId(r.id) === nField
          );
          out.push({
            id: nField,
            displayName: normalizeRoomCatalogDisplayName(
              fieldRow?.displayName,
              "Free Play Field"
            ),
            isPublic: fieldRow?.isPublic ?? true,
            playerCount: fieldRow?.playerCount ?? 0,
            isOfficial: fieldRow?.isOfficial ?? false,
            isBuiltin: fieldRow?.isBuiltin ?? true,
          });
        }
      }
      const nTutorial = normalizeRoomId(TUTORIAL_ROOM_ID);
      if (!out.some((r) => normalizeRoomId(r.id) === nTutorial)) {
        const tutorialRow = knownRooms.find(
          (r) => normalizeRoomId(r.id) === nTutorial
        );
        out.push({
          id: nTutorial,
          displayName: normalizeRoomCatalogDisplayName(
            tutorialRow?.displayName,
            "Tutorial Room"
          ),
          isPublic: tutorialRow?.isPublic ?? false,
          playerCount: tutorialRow?.playerCount ?? 0,
          isOfficial: tutorialRow?.isOfficial ?? false,
          isBuiltin: tutorialRow?.isBuiltin ?? true,
        });
      }
      out.sort((a, b) => {
        if (a.id === nHub) return -1;
        if (b.id === nHub) return 1;
        const c = safeRoomNameCompare(a.displayName, b.displayName);
        if (c !== 0) return c;
        return a.id.localeCompare(b.id);
      });
      return out;
    }
    const hubRow = knownRooms.find((r) => normalizeRoomId(r.id) === nHub);
    const out: TeleporterDestinationRoomRow[] = [
      {
        id: normalizeRoomId(hubRow?.id ?? HUB_ROOM_ID),
        displayName: normalizeRoomCatalogDisplayName(
          hubRow?.displayName,
          "Commons"
        ),
        isPublic: hubRow?.isPublic ?? true,
        playerCount: hubRow?.playerCount ?? 0,
        isOfficial: hubRow?.isOfficial ?? false,
        isBuiltin: hubRow?.isBuiltin ?? true,
      },
    ];
    for (const r of knownRooms) {
      if (r.isDeleted) continue;
      if (normalizeRoomId(r.id) === nHub) continue;
      if (!viewerOwnsRoom(r)) continue;
      out.push(rowFromKnown(r));
    }
    out.sort((a, b) => {
      if (a.id === nHub) return -1;
      if (b.id === nHub) return 1;
      const c = safeRoomNameCompare(a.displayName, b.displayName);
      if (c !== 0) return c;
      return a.id.localeCompare(b.id);
    });
    return out;
  }

  function formatRoomJoinCode(id: string): string {
    return normalizeRoomId(id).toUpperCase();
  }

  const letterboxEl = hudRoot.querySelector(".letterbox") as HTMLElement;
  /**
   * The Rooms window has one step showing at a time, `data-step` names the ones an element is part of.
   * With enough room the list has the chosen room beside it, otherwise a tap on a room leads to it.
   */
  type RoomsStep = "list" | "room" | "join" | "edit" | "delete" | "create";
  const roomsModal = document.createElement("div");
  roomsModal.className = "gw rooms-modal";
  roomsModal.hidden = true;
  roomsModal.innerHTML = `
    <div class="gw__shade" aria-hidden="true"></div>
    <div class="gw__panel rooms-modal__dialog" role="dialog" aria-labelledby="rooms-title">
      <div class="gw__tabs" role="tablist" aria-label="Room categories" data-step="list">
        <button type="button" class="gw__tab" data-rooms-tab="official" role="tab">Official</button>
        <button type="button" class="gw__tab" data-rooms-tab="mine" role="tab">My Rooms</button>
        <button type="button" class="gw__tab" data-rooms-tab="public" role="tab">Public</button>
        <button type="button" class="gw__tab" data-rooms-tab="admin" role="tab" hidden>Hidden</button>
        <button type="button" class="gw__tab" data-rooms-tab="deleted" role="tab" hidden>Deleted</button>
      </div>
      <div class="rooms-modal__main" data-step="list room">
        <div class="gw__body rooms-modal__list-pane" data-step="list">
          <ul class="rooms-modal__list" id="rooms-modal-list" role="listbox"></ul>
        </div>
        <div class="rooms-modal__room-pane" data-step="room">
          <div class="rooms-modal__preview-canvas-wrap">
            <div class="rooms-modal__preview-host" id="rooms-preview-host"></div>
            <p class="rooms-modal__preview-status" id="rooms-preview-status">Select a room to preview.</p>
          </div>
          <div class="rooms-modal__preview-line">
            <h3 class="rooms-modal__preview-title" id="rooms-preview-title">Select a room</h3>
            <p class="rooms-modal__preview-meta" id="rooms-preview-meta" aria-live="polite"></p>
            <button type="button" class="rooms-modal__preview-owner" id="rooms-preview-owner" hidden aria-label="View room owner's profile" title="View room owner's profile">
              <img class="rooms-modal__preview-owner-ident" alt="" width="34" height="34" />
            </button>
          </div>
        </div>
      </div>
      <div class="gw__body rooms-modal__form" data-step="join">
        <input class="gw__input rooms-modal__input--code" id="rooms-join-code" type="text" inputmode="text" maxlength="32" autocomplete="off" placeholder="AB12CD" aria-label="Room code" />
        <p class="rooms-modal__status" id="rooms-join-status" role="status" hidden></p>
      </div>
      <div class="gw__body rooms-modal__form" data-step="edit" id="rooms-view-edit">
        <label class="rooms-modal__label">Name
          <input class="gw__input" id="rooms-edit-name" type="text" maxlength="48" autocomplete="off" />
        </label>
        <label class="rooms-modal__check">
          <input type="checkbox" id="rooms-edit-public" />
          <span>Show in public room list</span>
        </label>
        <p class="rooms-modal__status rooms-modal__status--error" id="rooms-edit-public-gate-hint" hidden></p>
        <p class="rooms-modal__status rooms-modal__status--error" id="rooms-edit-hint" role="status" hidden></p>
      </div>
      <div class="gw__body rooms-modal__form" data-step="delete">
        <p class="rooms-modal__note">Type <strong class="rooms-modal__delete-word">DELETE</strong> to delete this room for good.</p>
        <input class="gw__input rooms-modal__input--code" id="rooms-edit-delete-confirm" type="text" autocomplete="off" spellcheck="false" aria-label="Type DELETE to confirm" />
        <p class="rooms-modal__status rooms-modal__status--error" id="rooms-edit-delete-err" role="status" hidden></p>
      </div>
      <div class="gw__foot">
        <button type="button" class="gw__btn" id="rooms-open-join" data-step="list" aria-label="Join with code">Enter code</button>
        <button type="button" class="gw__btn" id="rooms-open-create" data-step="list" aria-label="Create a room">Create</button>
        <button type="button" class="gw__btn" id="rooms-preview-edit" data-step="room" hidden>Edit</button>
        <button type="button" class="gw__btn gw__btn--primary" id="rooms-preview-join" data-step="room" disabled>Join</button>
        <button type="button" class="gw__btn gw__btn--primary" id="rooms-join-submit" data-step="join">Join</button>
        <button type="button" class="gw__btn gw__btn--danger" id="rooms-edit-delete-open" data-step="edit" hidden>Delete room</button>
        <button type="button" class="gw__btn gw__btn--primary" id="rooms-edit-save" data-step="edit">Save</button>
        <button type="button" class="gw__btn gw__btn--danger" id="rooms-edit-delete" data-step="delete" disabled>Delete</button>
      </div>
    </div>
  `;
  letterboxEl.appendChild(roomsModal);
  const roomsPanel = roomsModal.querySelector(".gw__panel") as HTMLElement;
  const roomsFoot = roomsModal.querySelector(".gw__foot") as HTMLElement;
  const roomsHead = windowHead({ id: "rooms-title", onClose: () => closeRoomsModal(), onBack: () => void roomsBack() });
  roomsPanel.prepend(roomsHead.root);

  const roomCreateForm = mountRoomCreateForm({
    parent: roomsPanel,
    foot: roomsFoot,
    minBuildsForPublic: MIN_BUILDS_FOR_PUBLIC,
    onSubmit: ({ displayName, width, height, official, land }) => {
      if (!ws || ws.readyState !== WebSocket.OPEN) return false;
      pendingCreateRoomAwaiting = true;
      // New rooms start private; the owner lists them from Edit once built up.
      if (official && isAdmin(address)) sendCreateOfficialRoom(ws, width, height, { displayName, isPublic: false, land });
      else sendCreateRoom(ws, width, height, { displayName, isPublic: false });
      return true;
    },
  });

  const roomsEl = <T extends HTMLElement>(id: string): T => roomsModal.querySelector(`#${id}`) as T;
  const roomsModalList = roomsEl<HTMLUListElement>("rooms-modal-list");
  const roomsTabs = [...roomsModal.querySelectorAll<HTMLButtonElement>("[data-rooms-tab]")];
  const roomsPreviewTitle = roomsEl("rooms-preview-title");
  const roomsPreviewMeta = roomsEl("rooms-preview-meta");
  const roomsPreviewOwnerBtn = roomsEl<HTMLButtonElement>("rooms-preview-owner");
  const roomsPreviewOwnerIdent = roomsPreviewOwnerBtn.querySelector("img") as HTMLImageElement;
  const roomsPreviewEditBtn = roomsEl<HTMLButtonElement>("rooms-preview-edit");
  const roomsPreviewJoinBtn = roomsEl<HTMLButtonElement>("rooms-preview-join");
  const roomsPreviewHost = roomsEl("rooms-preview-host");
  const roomsPreviewStatus = roomsEl<HTMLParagraphElement>("rooms-preview-status");
  const roomsJoinCodeInput = roomsEl<HTMLInputElement>("rooms-join-code");
  const roomsJoinSubmitBtn = roomsEl<HTMLButtonElement>("rooms-join-submit");
  const roomsJoinStatus = roomsEl("rooms-join-status");
  const roomsEditNameInput = roomsEl<HTMLInputElement>("rooms-edit-name");
  const roomsEditPublicInput = roomsEl<HTMLInputElement>("rooms-edit-public");
  const roomsEditPublicGateHint = roomsEl("rooms-edit-public-gate-hint");
  const roomsEditSaveBtn = roomsEl<HTMLButtonElement>("rooms-edit-save");
  const roomsEditHint = roomsEl("rooms-edit-hint");
  const roomsEditDeleteOpenBtn = roomsEl<HTMLButtonElement>("rooms-edit-delete-open");
  const roomsEditDeleteBtn = roomsEl<HTMLButtonElement>("rooms-edit-delete");
  const roomsEditDeleteConfirmInput = roomsEl<HTMLInputElement>("rooms-edit-delete-confirm");
  const roomsEditDeleteErr = roomsEl("rooms-edit-delete-err");
  const roomsListPages = paged(roomsModal.querySelector(".rooms-modal__list-pane") as HTMLElement, { slot: roomsFoot });
  paged(roomsEl("rooms-view-edit"), { slot: roomsFoot });

  /** The room you are in: the list leaves it out, so its likes stand in a row above the others. */
  const roomsHere = document.createElement("li");
  roomsHere.className = "rooms-modal__here";
  roomsHere.innerHTML = `
    <span class="rooms-modal__here-name"></span>
    <button type="button" class="rooms-modal__preview-meta-stat rooms-modal__preview-like">
      <span></span>${nimiqIconifyMarkup("thumbs-up", { width: 12, height: 12, class: "rooms-modal__preview-meta-icon" })}
    </button>
    <span class="rooms-modal__like-news"></span>`;
  const roomsHereName = roomsHere.querySelector(".rooms-modal__here-name") as HTMLElement;
  const roomsHereLikeBtn = roomsHere.querySelector("button") as HTMLButtonElement;
  const roomsHereNews = roomsHere.querySelector(".rooms-modal__like-news") as HTMLElement;

  const roomLikeNews = createRoomLikeNews({
    send: (looks) => {
      if (ws) sendRoomLikesSeen(ws, looks);
    },
    onChange: hud.onRoomLikes,
  });
  hud.setRoomLikes({
    rows: () =>
      roomLikeNews.news().map((n) => ({
        ...n,
        name: knownRooms.find((r) => normalizeRoomId(r.id) === n.id)?.displayName ?? formatRoomJoinCode(n.id),
      })),
    watch: roomLikeNews.watch,
    unwatch: roomLikeNews.unwatch,
    closed: roomLikeNews.windowClosed,
    open: (id) => {
      if (tagRoomLocked()) {
        noticeTagRoomLocked();
        return;
      }
      applyRoomsTabUi("mine");
      roomsSelectedId = id;
      openRoomsModal();
      const row = roomsModalList.querySelector(".rooms-modal__pick-row--selected");
      if (row) roomsListPages.show(row);
    },
  });

  let roomsStep: RoomsStep = "list";
  let roomsEditingRoomId: string | null = null;
  let roomsCatalogPreview: ReturnType<typeof mountRoomCatalogPreview> | null = null;
  let roomsCatalogPreviewMount: Promise<void> | null = null;
  let pendingPreviewRoomId: string | null = null;
  /** Set when joining via the code field; cleared on result or modal/ws reset. */
  let pendingModalJoinRoomId: string | null = null;
  /** Set when joining from a player profile room row; cleared on result. */
  let pendingProfileJoinRoomId: string | null = null;
  /** After Create & enter is sent; cleared on welcome, failure chat, or closing the create modal. */
  let pendingCreateRoomAwaiting = false;

  function clearRoomsJoinProgress(): void {
    pendingModalJoinRoomId = null;
    roomsJoinSubmitBtn.disabled = false;
    showRoomsJoinStatus("");
  }

  function showRoomsJoinStatus(text: string, error = true): void {
    roomsJoinStatus.textContent = text;
    roomsJoinStatus.hidden = !text;
    roomsJoinStatus.classList.toggle("rooms-modal__status--error", error);
  }

  /** The chosen room next to the list. Phones show it as a step of its own. */
  const roomsSideBySide = (): boolean => !isMobilePlayHostDocument() && letterboxEl.clientWidth >= 900;

  function showRoomsStep(next: RoomsStep): void {
    const wide = roomsSideBySide();
    if (next === "room" && wide) next = "list";
    const was = roomsStep;
    roomsStep = next;
    roomsModal.classList.toggle("rooms-modal--wide", wide && (next === "list" || next === "create"));
    const room = knownRooms.find((r) => r.id === roomsEditingRoomId);
    for (const el of roomsModal.querySelectorAll<HTMLElement>("[data-step]")) {
      const steps = el.dataset.step!.split(" ");
      // Side by side, what belongs to the chosen room is part of the list.
      const on = steps.includes(next) || (wide && next === "list" && steps.includes("room"));
      el.hidden = !on;
    }
    roomsPreviewEditBtn.hidden ||= !selectedRoom()?.canEdit;
    roomsEditDeleteOpenBtn.hidden ||= !(room?.canDelete && !room.isBuiltin);
    roomsHead.back.hidden = next === "list";
    if (next !== "delete") resetEditDeleteUi();
    if (next !== "join") {
      roomsJoinCodeInput.value = "";
      if (was === "join") clearRoomsJoinProgress();
    }
    if (next === "edit" && was !== "delete") roomsEditHint.hidden = true;
    if (next !== "edit" && next !== "delete") roomsEditingRoomId = null;
    if (next !== "create") pendingCreateRoomAwaiting = false;
    syncRoomsTitle();
  }

  function syncRoomsTitle(): void {
    const editing = knownRooms.find((r) => r.id === roomsEditingRoomId);
    const name = (room: KnownRoomRow | undefined): string => room?.displayName.trim() || "Room";
    roomsHead.title.textContent = {
      list: "Rooms",
      room: name(selectedRoom()),
      join: "Join with code",
      edit: `Edit room · ${editing ? (editing.isBuiltin ? editing.id : formatRoomJoinCode(editing.id)) : ""}`,
      delete: `Delete ${name(editing)}?`,
      create: "Create a room",
    }[roomsStep];
  }

  const selectedRoom = (): KnownRoomRow | undefined =>
    knownRooms.find((r) => roomsSelectedId !== null && normalizeRoomId(r.id) === normalizeRoomId(roomsSelectedId));

  /** One step back; false on the list, where there is none. */
  function roomsBack(): boolean {
    if (roomsStep === "list") return false;
    if (roomsStep === "delete") showRoomsStep("edit");
    else if (roomsStep === "edit" && selectedRoom()) showRoomsStep("room");
    else showRoomsStep("list");
    return true;
  }

  function resetEditDeleteUi(): void {
    roomsEditDeleteConfirmInput.value = "";
    roomsEditDeleteBtn.disabled = true;
    roomsEditDeleteErr.hidden = true;
    roomsEditDeleteErr.textContent = "";
  }

  function closeRoomsCreateModal(): void {
    if (roomsStep === "create") showRoomsStep("list");
  }

  function openRoomsCreateModal(): void {
    showRoomsStep("create");
    roomCreateForm.reset({ canCreateOfficial: isAdmin(address) });
    void import("./game/identiconTexture.js")
      .then(({ identiconDataUrl }) => identiconDataUrl(address))
      .then(roomCreateForm.setAvatar, () => {
        /* the preview keeps its plain marker */
      });
  }

  function ensureRoomsCatalogPreview(): void {
    const flushPendingPreview = (): void => {
      if (!roomsCatalogPreview) return;
      const id = pendingPreviewRoomId ?? roomsSelectedId;
      roomsCatalogPreview.selectRoom(id);
    };

    if (roomsCatalogPreview) {
      flushPendingPreview();
      return;
    }
    if (roomsCatalogPreviewMount) return;
    roomsCatalogPreviewMount = (async (): Promise<void> => {
      const { resolveApiBaseUrl } = await import("./net/apiBase.js");
      roomsCatalogPreview = mountRoomCatalogPreview(
        roomsPreviewHost,
        roomsPreviewStatus,
        { apiBase: resolveApiBaseUrl() || "", token }
      );
      roomsCatalogPreviewMount = null;
      flushPendingPreview();
    })();
  }

  function disposeRoomsCatalogPreview(): void {
    roomsCatalogPreview?.dispose();
    roomsCatalogPreview = null;
    roomsCatalogPreviewMount = null;
    pendingPreviewRoomId = null;
  }

  function setRoomsPreviewOwner(ownerAddress: string | null): void {
    if (!ownerAddress) {
      roomsPreviewOwnerBtn.hidden = true;
      delete roomsPreviewOwnerBtn.dataset.ownerAddress;
      roomsPreviewOwnerIdent.removeAttribute("src");
      delete roomsPreviewOwnerIdent.dataset.address;
      return;
    }
    roomsPreviewOwnerBtn.hidden = false;
    roomsPreviewOwnerBtn.dataset.ownerAddress = ownerAddress;
    roomsPreviewOwnerIdent.dataset.address = ownerAddress;
    roomsPreviewOwnerIdent.removeAttribute("src");
    void import("./game/identiconTexture.js").then(async ({ identiconDataUrl }) => {
      try {
        const url = await identiconDataUrl(ownerAddress);
        if (roomsPreviewOwnerIdent.dataset.address === ownerAddress) {
          roomsPreviewOwnerIdent.src = url;
        }
      } catch {
        /* leave the placeholder circle if the identicon fails to render */
      }
    });
  }

  roomsPreviewOwnerBtn.addEventListener("click", () => {
    const owner = roomsPreviewOwnerBtn.dataset.ownerAddress;
    if (!owner) return;
    hud.openPlayerProfile(owner);
  });

  /** Thumbs that show at the press; the count waits for the server's answers. By room. */
  const openThumbs = new Map<string, { on: boolean; answers: number }>();

  function updateRoomsPreviewPane(room: KnownRoomRow | null): void {
    syncRoomsTitle();
    if (!room) {
      roomsPreviewTitle.textContent = "Select a room";
      roomsPreviewMeta.textContent = "";
      roomsPreviewJoinBtn.disabled = true;
      roomsPreviewEditBtn.hidden = true;
      setRoomsPreviewOwner(null);
      pendingPreviewRoomId = null;
      roomsCatalogPreview?.selectRoom(null);
      return;
    }
    roomsPreviewTitle.textContent = room.displayName;
    setRoomsPreviewOwner(room.ownerAddress);
    const n = Math.max(0, Math.floor(room.playerCount));
    const thumbedUp = openThumbs.get(normalizeRoomId(room.id))?.on ?? room.viewerThumbedUp;
    const statInner = (
      count: number,
      iconId: NimiqIconId,
      iconSize: { width: number; height: number }
    ): string =>
      `${count}${nimiqIconifyMarkup(iconId, {
        class: "rooms-modal__preview-meta-icon",
        ...iconSize,
      })}`;
    const parts: string[] = [
      `<span class="rooms-modal__preview-meta-stat" role="img" aria-label="${n} player${
        n === 1 ? "" : "s"
      }">${statInner(n, "person-1", { width: 11, height: 12 })}</span>`,
    ];
    if (!room.isPublic) parts.unshift("Private");
    if (room.isPublic) {
      const canThumb = !room.isDeleted && !viewerOwnsRoom(room);
      const likeInner = statInner(room.thumbsUpCount, "thumbs-up", {
        width: 12,
        height: 12,
      });
      parts.push(
        canThumb
          ? `<button type="button" class="rooms-modal__preview-meta-stat rooms-modal__preview-like${
              thumbedUp ? " is-active" : ""
            }" data-room-like aria-pressed="${
              thumbedUp ? "true" : "false"
            }" aria-label="${room.thumbsUpCount} thumbs up - toggle yours">${likeInner}</button>`
          : `<span class="rooms-modal__preview-meta-stat" role="img" aria-label="${room.thumbsUpCount} thumbs up">${likeInner}</span>`
      );
    }
    roomsPreviewMeta.innerHTML = parts.join(" · ");
    const currentId = normalizeRoomId(game.getRoomId());
    roomsPreviewJoinBtn.disabled =
      normalizeRoomId(room.id) === currentId || room.isDeleted;
    roomsPreviewEditBtn.hidden = !room.canEdit || !(roomsStep === "room" || (roomsStep === "list" && roomsSideBySide()));
    ensureRoomsCatalogPreview();
    pendingPreviewRoomId = normalizeRoomId(room.id);
    if (roomsCatalogPreview) {
      roomsCatalogPreview.selectRoom(pendingPreviewRoomId);
    }
  }

  function selectRoomsCatalogRow(roomId: string | null): void {
    roomsSelectedId = roomId;
    const room = roomId
      ? knownRooms.find((r) => normalizeRoomId(r.id) === normalizeRoomId(roomId)) ??
        null
      : null;
    renderRoomsModalList();
    if (room) showRoomsStep("room");
    updateRoomsPreviewPane(room);
  }

  let likeBehindList: { x: number; z: number } | null = null;
  function closeRoomsModal(opts?: { keepJoinPending?: boolean }): void {
    if (roomsModal.hidden) return;
    const joining = pendingModalJoinRoomId;
    roomsModal.hidden = true;
    roomLikeNews.windowClosed();
    windowClosed("rooms");
    if (likeBehindList) feel.roomLiked(likeBehindList.x, likeBehindList.z);
    likeBehindList = null;
    showRoomsStep("list");
    roomsSelectedId = null;
    disposeRoomsCatalogPreview();
    clearRoomsJoinProgress();
    if (opts?.keepJoinPending) pendingModalJoinRoomId = joining;
  }

  for (const tab of roomsTabs) {
    if (tab.dataset.roomsTab === "admin" || tab.dataset.roomsTab === "deleted") tab.hidden = !isAdmin(address);
    tab.addEventListener("click", () => setRoomsCatalogTab(tab.dataset.roomsTab as typeof roomsCatalogTab));
  }

  function applyRoomsTabUi(tab: typeof roomsCatalogTab): void {
    if ((tab === "admin" || tab === "deleted") && !isAdmin(address)) tab = "official";
    roomsCatalogTab = tab;
    for (const each of roomsTabs) {
      const on = each.dataset.roomsTab === tab;
      each.setAttribute("aria-selected", String(on));
      if (on) roomsModalList.setAttribute("aria-label", `${each.textContent} rooms`);
    }
  }

  function setRoomsCatalogTab(tab: typeof roomsCatalogTab): void {
    applyRoomsTabUi(tab);
    roomsSelectedId = null;
    renderRoomsModalList();
    roomsListPages.first();
    updateRoomsPreviewPane(null);
  }

  roomsEditDeleteConfirmInput.addEventListener("input", () => {
    let v = roomsEditDeleteConfirmInput.value.toUpperCase().replace(/[^A-Z]/g, "");
    if (v.length > 6) v = v.slice(0, 6);
    roomsEditDeleteConfirmInput.value = v;
    roomsEditDeleteBtn.disabled = v !== "DELETE";
  });

  function openRoomsModal(): void {
    windowOpened("rooms", closeRoomsModal);
    clearRoomsJoinProgress();
    roomsModal.hidden = false;
    showRoomsStep("list");
    applyRoomsTabUi(roomsCatalogTab);
    if (roomsSideBySide()) ensureRoomsCatalogPreview();
    if (ws && ws.readyState === WebSocket.OPEN) {
      sendListRooms(ws);
    }
    renderRoomsModalList();
    roomsListPages.first();
    updateRoomsPreviewPane(selectedRoom() ?? null);
  }
  watchLayer(roomsModal, "rooms", () => roomsBack() || closeRoomsModal());

  function openEditRoom(roomId: string): void {
    const n = normalizeRoomId(roomId);
    const room = knownRooms.find((x) => normalizeRoomId(x.id) === n);
    if (!room || !room.canEdit) return;
    roomsEditingRoomId = room.id;
    roomsEditNameInput.value = room.displayName;
    roomsEditPublicInput.checked = room.isPublic;
    syncRoomsPublicCheckbox(room);
    showRoomsStep("edit");
  }

  roomsPreviewJoinBtn.addEventListener("click", () => {
    if (!roomsSelectedId || !ws || ws.readyState !== WebSocket.OPEN) return;
    const room = knownRooms.find(
      (r) => normalizeRoomId(r.id) === normalizeRoomId(roomsSelectedId!)
    );
    if (!room || room.isDeleted) return;
    if (normalizeRoomId(game.getRoomId()) === normalizeRoomId(room.id)) return;
    beginRoomTransition(room.id);
    sendJoinRoomGuarded(ws, room.id);
    closeRoomsModal();
  });

  roomsPreviewEditBtn.addEventListener("click", () => {
    if (!roomsSelectedId) return;
    openEditRoom(roomsSelectedId);
  });

  /* The likes chip is re-rendered with the meta line, so delegate from the container. */
  roomsPreviewMeta.addEventListener("click", (e) => {
    const chip = (e.target as HTMLElement).closest("[data-room-like]");
    if (!chip || !roomsSelectedId || !ws || ws.readyState !== WebSocket.OPEN) return;
    const id = normalizeRoomId(roomsSelectedId);
    const on = !chip.classList.contains("is-active");
    openThumbs.set(id, { on, answers: (openThumbs.get(id)?.answers ?? 0) + 1 });
    chip.classList.toggle("is-active", on);
    chip.setAttribute("aria-pressed", String(on));
    sendThumbRoom(ws, roomsSelectedId);
  });

  roomsHereLikeBtn.addEventListener("click", () => {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    const id = normalizeRoomId(game.getRoomId());
    const on = !roomsHereLikeBtn.classList.contains("is-active");
    openThumbs.set(id, { on, answers: (openThumbs.get(id)?.answers ?? 0) + 1 });
    syncRoomsHere();
    sendThumbRoom(ws, id);
  });

  roomsModal.querySelector(".gw__shade")!.addEventListener("click", () => closeRoomsModal());

  roomsJoinCodeInput.addEventListener("input", () => {
    roomsJoinCodeInput.value = sanitizeRoomsJoinCodeInput(roomsJoinCodeInput.value);
    showRoomsJoinStatus("");
  });

  function submitRoomsJoinCode(): void {
    const raw = roomsJoinCodeInput.value.trim();
    if (!raw) {
      showRoomsJoinStatus("Enter a 6-character code or room id.");
      return;
    }
    if (roomsJoinSubmitBtn.disabled || !ws || ws.readyState !== WebSocket.OPEN) return;
    const roomIdToJoin = resolveRoomsJoinTarget(
      raw,
      knownRooms.map((r) => r.id)
    );
    if (!roomIdToJoin) {
      showRoomsJoinStatus("Enter a valid room code or id.");
      return;
    }
    pendingModalJoinRoomId = roomIdToJoin;
    roomsJoinSubmitBtn.disabled = true;
    showRoomsJoinStatus("Looking up room…", false);
    sendJoinRoomGuarded(ws, roomIdToJoin);
  }
  roomsJoinSubmitBtn.addEventListener("click", submitRoomsJoinCode);
  roomsJoinCodeInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") submitRoomsJoinCode();
  });

  roomsEl("rooms-open-join").addEventListener("click", () => {
    showRoomsStep("join");
    roomsJoinCodeInput.focus();
  });
  roomsEl("rooms-open-create").addEventListener("click", () => openRoomsCreateModal());
  roomsEditDeleteOpenBtn.addEventListener("click", () => {
    showRoomsStep("delete");
    roomsEditDeleteConfirmInput.focus();
  });

  roomsEditPublicInput.addEventListener("change", onEditPublicCheckboxAttempt);

  roomsEditSaveBtn.addEventListener("click", () => {
    roomsEditHint.hidden = true;
    roomsEditHint.textContent = "";
    if (!ws || ws.readyState !== WebSocket.OPEN || !roomsEditingRoomId) return;
    const name = roomsEditNameInput.value.trim();
    if (!name) {
      roomsEditHint.textContent = "Enter a room name.";
      roomsEditHint.hidden = false;
      return;
    }
    sendUpdateRoom(ws, roomsEditingRoomId, { displayName: name, isPublic: roomsEditPublicInput.checked });
    roomsBack();
  });

  roomsEditDeleteBtn.addEventListener("click", () => {
    if (!ws || ws.readyState !== WebSocket.OPEN || !roomsEditingRoomId) return;
    if (roomsEditDeleteConfirmInput.value !== "DELETE") return;
    roomsEditDeleteErr.hidden = true;
    sendDeleteRoom(ws, roomsEditingRoomId);
  });

  /** The row for the room you are in: only when you may like it (same rules as in the preview), or to say it has new likes. */
  function syncRoomsHere(): void {
    const id = normalizeRoomId(game.getRoomId());
    const room = knownRooms.find((r) => normalizeRoomId(r.id) === id);
    const canLike = !!room?.isPublic && !room.isDeleted && !viewerOwnsRoom(room);
    const news = room ? roomLikeNews.line(id) : null;
    roomsHereNews.textContent = news;
    roomsHereNews.hidden = !news;
    if (!room || !(canLike || news)) {
      roomsHere.remove();
      return;
    }
    roomsHereName.textContent = `You are in ${room.displayName.trim() || formatRoomJoinCode(id)}`;
    roomsHereLikeBtn.hidden = !canLike;
    const on = openThumbs.get(id)?.on ?? room.viewerThumbedUp;
    roomsHereLikeBtn.classList.toggle("is-active", on);
    roomsHereLikeBtn.setAttribute("aria-pressed", String(on));
    roomsHereLikeBtn.setAttribute("aria-label", `${room.thumbsUpCount} thumbs up - toggle yours`);
    roomsHereLikeBtn.querySelector("span")!.textContent = String(room.thumbsUpCount);
    if (roomsCatalogTab !== "admin" && roomsCatalogTab !== "deleted") roomsModalList.prepend(roomsHere);
  }

  function renderRoomsModalList(): void {
    roomsModalList.innerHTML = "";
    roomLikeNews.unwatch();
    const currentId = normalizeRoomId(game.getRoomId());
    syncRoomsHere();
    if (roomsHere.isConnected && !roomsHereNews.hidden) roomLikeNews.watch(roomsHereNews, currentId);
    const filtered = knownRooms.filter((r) => {
      if (normalizeRoomId(r.id) === TUTORIAL_ROOM_ID) return false;
      // wilds: teleporter-only, never in the rooms menu
      if (isWildsRoomId(r.id)) return false;
      if (normalizeRoomId(r.id) === currentId) return false;
      if (roomsCatalogTab === "deleted") {
        return isAdmin(address) && r.isDeleted;
      }
      if (r.isDeleted) return false;
      if (roomsCatalogTab === "official") return r.isBuiltin || r.isOfficial;
      if (roomsCatalogTab === "mine") return viewerOwnsRoom(r);
      if (roomsCatalogTab === "public") {
        if (r.isBuiltin || r.isOfficial) return false;
        return r.isPublic;
      }
      if (roomsCatalogTab === "admin") {
        if (!isAdmin(address)) return false;
        if (r.isBuiltin) return false;
        return !r.isPublic && !viewerOwnsRoom(r);
      }
      return false;
    });

    const officialBuiltinOrder = ["hub", "canvas", "chamber"];
    if (roomsCatalogTab === "official") {
      filtered.sort((a, b) => {
        const na = normalizeRoomId(a.id);
        const nb = normalizeRoomId(b.id);
        const ia = officialBuiltinOrder.indexOf(na);
        const ib = officialBuiltinOrder.indexOf(nb);
        if (ia !== -1 || ib !== -1) {
          if (ia === -1) return 1;
          if (ib === -1) return -1;
          if (ia !== ib) return ia - ib;
        }
        const c = safeRoomNameCompare(a.displayName, b.displayName);
        if (c !== 0) return c;
        return a.id.localeCompare(b.id);
      });
    } else if (roomsCatalogTab === "mine") {
      filtered.sort((a, b) => {
        if (a.isPublic !== b.isPublic) return a.isPublic ? -1 : 1;
        const c = safeRoomNameCompare(a.displayName, b.displayName);
        if (c !== 0) return c;
        return a.id.localeCompare(b.id);
      });
    } else if (roomsCatalogTab === "public") {
      filtered.sort((a, b) => {
        const td = b.thumbsUpCount - a.thumbsUpCount;
        if (td !== 0) return td;
        const pc =
          Math.max(0, Math.floor(b.playerCount)) -
          Math.max(0, Math.floor(a.playerCount));
        if (pc !== 0) return pc;
        const c = safeRoomNameCompare(a.displayName, b.displayName);
        if (c !== 0) return c;
        return a.id.localeCompare(b.id);
      });
    }

    if (filtered.length === 0) {
      const empty = document.createElement("li");
      empty.className = "rooms-modal__empty";
      empty.textContent =
        roomsCatalogTab === "mine"
          ? knownRooms.some((r) => normalizeRoomId(r.id) === currentId && viewerOwnsRoom(r))
            ? "You have no other rooms."
            : "No rooms yet. Create your first one below."
          : roomsCatalogTab === "public"
            ? "No public rooms yet."
            : roomsCatalogTab === "admin"
              ? "No other players' private rooms."
              : roomsCatalogTab === "deleted"
                ? "No deleted rooms."
                : "No rooms to show.";
      roomsModalList.appendChild(empty);
      return;
    }

    for (const room of filtered) {
      appendRoomCatalogPickRow(roomsModalList, room);
    }
  }

  function appendRoomCatalogPickRow(
    ul: HTMLUListElement,
    room: KnownRoomRow
  ): void {
    const li = document.createElement("li");
    const selected =
      roomsSelectedId !== null &&
      normalizeRoomId(room.id) === normalizeRoomId(roomsSelectedId);
    li.className = `rooms-modal__pick-row${selected ? " rooms-modal__pick-row--selected" : ""}`;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "rooms-modal__pick-btn";
    btn.setAttribute("role", "option");
    btn.setAttribute("aria-selected", selected ? "true" : "false");
    const nameEl = document.createElement("span");
    nameEl.className = "rooms-modal__pick-name";
    nameEl.textContent = room.displayName;
    const meta = document.createElement("span");
    meta.className = "rooms-modal__pick-meta";
    const bits: string[] = [];
    if (!room.isPublic) bits.push("Private");
    bits.push(`${Math.max(0, Math.floor(room.playerCount))} players`);
    if (room.isPublic && room.thumbsUpCount > 0) {
      bits.push(`👍 ${room.thumbsUpCount}`);
    }
    meta.textContent = bits.join(" · ");
    btn.append(nameEl, meta);
    if (roomsCatalogTab === "mine") {
      const id = normalizeRoomId(room.id);
      const news = roomLikeNews.line(id);
      const line = document.createElement("span");
      if (news) {
        line.className = "rooms-modal__like-news";
        line.textContent = news;
        btn.classList.add("rooms-modal__pick-btn--news");
        btn.append(line);
      }
      roomLikeNews.watch(news ? line : btn, id);
    }
    btn.addEventListener("click", () => selectRoomsCatalogRow(room.id));
    li.appendChild(btn);
    ul.appendChild(li);
  }

  hud.onRoomsOpen(() => (roomsModal.hidden ? openRoomsModal() : closeRoomsModal()));
  const syncGuestToolbarMode = (): void => {
    hud.setGuestToolbarMode(
      selfAddress.startsWith("guest:") || inviteLinkSlug !== null,
      arcadeGuest
    );
    hud.setForumToken(selfAddress.startsWith("guest:") ? "" : token);
  };
  syncGuestToolbarMode();
  const membership = new MembershipController({
    parent: hudRoot.querySelector<HTMLElement>(".hud") ?? hudRoot,
    setMenuItem: (visible) => hud.setMembershipVisible(visible),
    quietMoment: () =>
      !streamMode &&
      !game.isRoomChangePending() &&
      !isWildsRoomId(game.getRoomId()) &&
      !isOverspaceRoomId(game.getRoomId()) &&
      !worldcupIsMatchPitchRoomId(game.getRoomId()) &&
      !tagRoomLocked() && !communityGames.playing() && !connected?.playing() &&
      topWindow() === null &&
      !document.querySelector(".gw:not([hidden])"),
    onOpenChange: (open, id) => {
      const close = (): void => (id === "patrons" ? membership.closePatrons() : membership.close());
      if (open) windowOpened(id, close);
      else windowClosed(id);
    },
    toast: (text) => hud.showBriefToast(text),
    paidSound: () => sound.achievement(),
  });
  let pendingFollow = false;
  const goToPlayer = (playerAddress: string): void => {
    if (!ws || ws.readyState !== WebSocket.OPEN || tagBlocksRoomChange()) return;
    pendingFollow = true;
    beginRoomTransition("");
    sendJoinPlayer(ws, playerAddress);
  };
  const goToRoom = (roomId: string): void => {
    if (!ws || ws.readyState !== WebSocket.OPEN || tagBlocksRoomChange(roomId)) return;
    if (normalizeRoomId(game.getRoomId()) === normalizeRoomId(roomId)) return;
    pendingProfileJoinRoomId = roomId;
    beginRoomTransition(roomId);
    sendJoinRoom(ws, roomId);
  };
  let experiencesOpen = false;
  const connected = streamMode || (address.startsWith("guest:") && !arcadeGuest) ? null : mountConnectedWorld({
    parent: hudRoot.querySelector<HTMLElement>(".hud") ?? hudRoot,
    game,
    self: () => selfAddress,
    token: () => token,
    publicRoom: (id) => knownRooms.some(r => r.id === id && r.isPublic && !r.isDeleted),
    publicNeeds: (id) => {
      const room = knownRooms.find((r) => r.id === id);
      return room && !canRoomGoPublic(room) ? { n: Math.max(0, room.buildScore), need: MIN_BUILDS_FOR_PUBLIC } : null;
    },
    ownRooms: () => knownRooms
      .filter((r) => viewerOwnsRoom(r) && !r.isBuiltin && !r.isOfficial && !r.isDeleted)
      .map((r) => ({ id: r.id, name: normalizeRoomCatalogDisplayName(r.displayName, r.id) })),
    openRooms: () => openRoomsModal(),
    roomSettings: (id) => {
      openRoomsModal();
      openEditRoom(id);
    },
    send(msg) {
      if (ws?.readyState !== WebSocket.OPEN || (selfAddress.startsWith("guest:") && !arcadeGuest)) return false;
      if ("type" in msg) {
        const homeTravel = msg.type === "homes" && "a" in msg && ["go", "enter", "create"].includes(String(msg.a));
        if (msg.type === "friendsTravel" || homeTravel) {
          if (game.isRoomChangePending()) {
            hud.showBriefToast(t("world.changingRoom"));
            return true;
          }
          if (tagBlocksRoomChange()) return true;
          if (msg.type === "friendsTravel") {
            pendingFollow = true;
            beginRoomTransition("");
          }
        }
      }
      ws.send(JSON.stringify(msg));
      return true;
    },
    toast: (text) => hud.showBriefToast(text),
    join: goToRoom,
    follow: goToPlayer,
    cue: (what) => sound.hall(what),
    desk: () => sound.desk(),
    elsewhere: goneElsewhere,
    countIn: (key, leftMs) => (leftMs === null ? sound.countdownOff(key) : sound.countdown(key, leftMs)),
    outOf: (banner, over) => communityGames.outOf(banner, over),
    covered: () => communityGames.covers(),
    arrived: () => !curtain.isUp() && !game.isRoomChangePending() && !game.isRoomWarping() && !communityGames.covers() && normalizeRoomId(game.getRoomId()) !== TUTORIAL_ROOM_ID,
    ...(arcadeGuest ? { signIn: () => signIn.open() } : {}),
  }, (features, hallGames) => {
    communityGames.setHallGames(hallGames);
    experiencesOpen = features.courses;
    hud.setWorldFeatures(features);
    syncHudRoomBuildPerms();
  });
  if (connected) hud.onWorldPanel((id, player) => {
    if (id === "courses" && (game.getBuildMode() || game.getFloorExpandMode())) selectPlayMode("walk");
    connected.open(id, player);
  });
  hud.onOnlineMenu({
    requestPlayers: () => {
      if (ws) sendListOnlinePlayers(ws);
    },
    goToPlayer,
    openMembership: (usedUp) => {
      if (usedUp) membership.visitLimit();
      else void membership.open();
    },
  });
  hud.onMembershipOpen(() => void membership.open());
  if (!streamMode) game.setPatronsBoardClickHandler(() => membership.openPatrons());
  /** With the account that they have now: right where they are (out of a game, in the Arcade), or into the Hub when that is where they were going. */
  const enterWithAccount = ({ token: t2, address: a2, nimiqPay: np, ...o }: Account, through: boolean): void => {
    if (disposed) return;
    disposed = true;
    const stays = !through && !o.needsTutorial;
    const inSight = stays && isArcadeRoom(game.getRoomId()) && !game.isRoomChangePending() && !game.isRoomWarping();
    const room = game.getRoomId();
    const scene = cleanupResources(inSight);
    // `?play=guest` was for coming in without an account. After a reload they want theirs.
    const url = new URL(location.href);
    url.searchParams.delete("play");
    history.replaceState(history.state, "", url);
    // Somebody new in Nimiq Pay learns the first steps, as after any other sign-in.
    void enterGame(t2, a2, np, {
      ...o,
      ...(o.needsTutorial ? {} : { initialRoomId: !stays ? CHAMBER_ROOM_ID : scene ? room : ARCADE_ROOM_ID }),
      ...(stays ? { stay: { guest: address, token, scene } } : {}),
    });
  };
  const signIn = createSignIn(hudRoot.querySelector<HTMLElement>(".hud") ?? hudRoot, enterWithAccount);
  const visitor: VisitorHud | null = arcadeGuest
    ? mountVisitorHud({ hud: hudRoot.querySelector<HTMLElement>(".hud") ?? hudRoot, say: (emoji) => say(emoji), signIn: () => (inPost() ? openSpace() : signIn.open()) })
    : null;
  const gateway = new Gateway(game, { says: () => t("guest.gateway"), here: () => hud.triggerPortalEnter() });
  const crowdNames = mountCrowdNames(game);
  hud.onGetWalletOpen(() => {
    if (arcadeGuest) return signIn.open();
    showGetWalletPrompt({
      parent: hudRoot.querySelector<HTMLElement>(".hud") ?? hudRoot,
      onWebWallet: () => openMainMenu(),
    });
  });
  hud.onPlayerMenuLogout(() => {
    disposeToMenu();
  });
  hud.onPlayerMenuLeave(() => {
    clearCachedSession();
    clearGuestInviteCookie();
    disposeToMenu();
  });
  hud.onProfileRoomJoin(goToRoom);
  const adminOverlay = installAdminOverlay(hudRoot, game, {
    enabled: isAdmin(address),
    allowMovementWatch: isAdmin(address),
    adminInvisibleInitial: adminInvisibleWanted,
    onMovementWatchChange: (enabled) => {
      movementWatchWanted = enabled;
      game.setMovementWatchEnabled(enabled);
      if (ws && ws.readyState === WebSocket.OPEN) {
        sendMovementWatch(ws, enabled);
      }
    },
    onAdminInvisibleChange: (enabled) => {
      adminInvisibleWanted = enabled;
      if (ws && ws.readyState === WebSocket.OPEN) {
        sendAdminInvisible(ws, enabled);
      }
    },
    onBots: (count) => {
      if (ws) sendAdminBots(ws, count);
    },
    getAuthToken: () => token,
    onPreviewMine: previewMine,
    membership: membership.debug,
    onMiningChallengeSelf: (action) => {
      if (ws && ws.readyState === WebSocket.OPEN) {
        sendMiningChallengeSelf(ws, action);
      }
    },
  });

  const saleDisplayPanels = createSaleDisplayPanels(hudRoot);

  const voxelTextEditor = createVoxelTextEditor({
    game,
    host: hud.getOverlayHost(),
    viewer: () => ({
      address: selfAddress.replace(/\s+/g, ""),
      name: selfPlayerState()?.displayName ?? "",
      isAdmin: isAdmin(selfAddress),
    }),
    send: (cmd) => ws !== null && sendVoxelTextCommand(ws, cmd),
    isToolActive: () => hud.isVoxelTextModeActive(),
    selectTool: () => hud.selectVoxelTextTool(true),
    leaveTool: () => hud.selectVoxelTextTool(false),
    walkToTile: (x, z) => {
      if (ws?.readyState === WebSocket.OPEN) sendMoveTo(ws, x, z, 0);
    },
  });

  function makeSaleDisplayEditHandlers(
    socket: WebSocket
  ): SaleDisplayEditHandlers {
    const line = (): WebSocket => ws ?? socket;
    return {
      onBind: (id, cosmeticSku) => {
        if (line().readyState !== WebSocket.OPEN) return;
        sendBindSaleDisplay(line(), id, cosmeticSku);
      },
      onClear: (id) => {
        if (line().readyState !== WebSocket.OPEN) return;
        sendClearSaleDisplayBind(line(), id);
      },
      onDelete: (id) => {
        if (line().readyState !== WebSocket.OPEN) return;
        sendDeleteSaleDisplay(line(), id);
      },
      onBeginMove: (id) => {
        if (saleDisplayPathPick) {
          cancelSaleDisplayPathPick({ reopenEdit: false });
        }
        saleDisplayMoveId = id;
        saleDisplayPathPick = null;
        syncSaleDisplayBuildFloorPick();
        hud.setStatus("Click a tile to move the Sale Display (Esc cancels)");
      },
      onSetWalk: (id, walk) => {
        if (line().readyState !== WebSocket.OPEN) return;
        sendSetSaleDisplayWalk(line(), id, walk);
      },
      onBeginSetPath: (id, draft) => {
        saleDisplayMoveId = null;
        saleDisplayPathPick = {
          id,
          enabled: draft.enabled,
          tiles: [...draft.tiles],
          initialTiles: draft.tiles.map((t) => ({ x: t.x, z: t.z })),
          x: draft.x,
          z: draft.z,
        };
        game.setSelectedBlockKey(`${draft.x},${draft.z},0`);
        editingTile = { x: draft.x, z: draft.z, y: 0 };
        showSaleDisplaySelectionPanel(draft.x, draft.z, id);
        syncSaleDisplayBuildFloorPick();
        saleDisplayPanels.showPathPickBar({
          tileCount: saleDisplayPathPick.tiles.length,
          handlers: {
            onConfirm: () => confirmSaleDisplayPathPick(),
            onCancel: () => cancelSaleDisplayPathPick(),
          },
        });
        hud.setStatus(
          "Click tiles to set the mannequin path — Confirm to save, Cancel/Esc to discard"
        );
      },
    };
  }

  function showSaleDisplaySelectionPanel(
    x: number,
    z: number,
    saleDisplayId: string
  ): void {
    const socket = ws;
    hud.showObjectEditPanel({
      x,
      z,
      saleDisplaySelection: {
        id: saleDisplayId,
        onEdit: () => {
          if (saleDisplayPathPick) cancelSaleDisplayPathPick({ reopenEdit: false });
          const latest = game.getSaleDisplayWire(saleDisplayId);
          if (!latest || !socket || socket.readyState !== WebSocket.OPEN) return;
          hud.hideObjectEditPanel();
          saleDisplayPanels.promptEdit(
            latest,
            makeSaleDisplayEditHandlers(socket)
          );
          syncBuildHud();
        },
        onMove: () => {
          if (saleDisplayPathPick) cancelSaleDisplayPathPick({ reopenEdit: false });
          hud.hideObjectEditPanel();
          editingTile = null;
          game.clearSelectedBlock();
          game.beginReposition(x, z);
          syncBuildHud();
        },
        onRemove: () => {
          if (saleDisplayPathPick) cancelSaleDisplayPathPick({ reopenEdit: false });
          if (socket && socket.readyState === WebSocket.OPEN) {
            sendRemoveObstacleAt(socket, x, z, 0);
          }
          editingTile = null;
          hud.hideObjectEditPanel();
          game.clearSelectedBlock();
          syncBuildHud();
        },
        onClose: () => {
          if (saleDisplayPathPick) cancelSaleDisplayPathPick({ reopenEdit: false });
          editingTile = null;
          hud.hideObjectEditPanel();
          game.clearSelectedBlock();
          syncBuildHud();
        },
      },
    });
    syncBuildHud();
  }

  function endSaleDisplayPathPickSession(opts?: {
    reopenSelection?: boolean;
  }): typeof saleDisplayPathPick {
    const pick = saleDisplayPathPick;
    saleDisplayPathPick = null;
    saleDisplayPanels.hidePathPickBar();
    syncSaleDisplayBuildFloorPick();
    if (pick && opts?.reopenSelection !== false) {
      game.setSelectedBlockKey(`${pick.x},${pick.z},0`);
      editingTile = { x: pick.x, z: pick.z, y: 0 };
      showSaleDisplaySelectionPanel(pick.x, pick.z, pick.id);
    }
    return pick;
  }

  function confirmSaleDisplayPathPick(): void {
    const pick = endSaleDisplayPathPickSession();
    if (!pick) return;
    const socket = ws;
    if (socket && socket.readyState === WebSocket.OPEN) {
      sendSetSaleDisplayWalk(socket, pick.id, {
        enabled: pick.enabled,
        tiles: pick.tiles,
      });
    }
    hud.setStatus(
      pick.tiles.length >= 2
        ? `Walk path saved (${pick.tiles.length} tiles)`
        : "Walk path saved (need ≥2 tiles to walk)"
    );
  }

  function cancelSaleDisplayPathPick(opts?: { reopenEdit?: boolean }): void {
    const pick = endSaleDisplayPathPickSession({
      reopenSelection: opts?.reopenEdit !== false,
    });
    if (!pick) return;
    hud.setStatus("Walk path discarded");
  }

  function refreshSaleDisplayWalkPathPreview(): void {
    if (saleDisplayPathPick) {
      game.setSaleDisplayWalkPathPreview(saleDisplayPathPick.tiles);
    } else {
      game.setSaleDisplayWalkPathPreview(null);
    }
  }

  function applySaleDisplayPathTile(x: number, z: number): void {
    const pick = saleDisplayPathPick;
    if (!pick) return;
    pick.tiles = toggleWalkPathTile(pick.tiles, x, z);
    refreshSaleDisplayWalkPathPreview();
    saleDisplayPanels.updatePathPickBar(pick.tiles.length);
    hud.setStatus(
      pick.tiles.length === 0
        ? "Walk path cleared — click tiles to add (Confirm or Cancel)"
        : `Walk path: ${pick.tiles.length} tile(s) — Confirm to save, Cancel/Esc to discard`
    );
  }

  function syncSaleDisplayBuildFloorPick(): void {
    if (!saleDisplayPathPick && !saleDisplayMoveId) {
      game.setBuildFloorPickHandler(null);
      refreshSaleDisplayWalkPathPreview();
      return;
    }
    game.setBuildFloorPickHandler((x, z) => {
      if (saleDisplayPathPick) {
        applySaleDisplayPathTile(x, z);
        return;
      }
      const moveId = saleDisplayMoveId;
      const socket = ws;
      if (
        moveId &&
        isAdmin(address) &&
        socket &&
        socket.readyState === WebSocket.OPEN
      ) {
        sendMoveSaleDisplay(socket, moveId, x, z);
        saleDisplayMoveId = null;
        syncSaleDisplayBuildFloorPick();
      }
    });
    refreshSaleDisplayWalkPathPreview();
  }

  function openSaleDisplayBuy(wire: SaleDisplayWire): void {
    if (!wire.cosmeticSku || wire.bindInactive || !wire.presetId) return;
    if (ws?.readyState === WebSocket.OPEN) {
      sendAchievementSignal(ws, "try_sale_display");
    }
    saleDisplayPanels.promptBuy(wire, {
      onPreview: (slot, presetId) => {
        if (
          slot === "aura" ||
          slot === "nameplate" ||
          slot === "chatBubble" ||
          slot === "trail"
        ) {
          game.setSelfCosmeticPreviewSlot(slot, presetId);
        }
      },
      onPreviewCanvas: (canvas, wallet) => {
        if (!canvas) {
          game.bindWardrobeAvatarPreviewCanvas(null);
          return;
        }
        const selfKey = address.replace(/\s+/g, "").trim().toUpperCase();
        const wKey = wallet.replace(/\s+/g, "").trim().toUpperCase();
        const self = selfPlayerState();
        game.bindWardrobeAvatarPreviewCanvas(
          canvas,
          wallet,
          wKey === selfKey ? self?.displayName : undefined,
          { backdrop: "stock" }
        );
      },
      onPreviewCosmeticsChange: (presets) => {
        game.updateWardrobeAvatarPreviewCosmetics({
          aura: presets.aura ?? null,
          nameplate: presets.nameplate ?? null,
          chatBubble: presets.chatBubble ?? null,
          trail: presets.trail ?? null,
        });
      },
      onEquipped: () => {
        invalidateWardrobeCache();
      },
    });
  }

  game.setSaleDisplayClickHandler((wire) => {
    if (streamMode) return;
    const socket = ws;
    if (isAdmin(address)) {
      const m = game.getPlacedAt(wire.x, wire.z, 0);
      if (m?.saleDisplayId === wire.id) {
        if (saleDisplayPathPick?.id === wire.id) {
          // Already authoring this display's path — keep selection + bar.
          return;
        }
        if (saleDisplayPathPick) {
          cancelSaleDisplayPathPick({ reopenEdit: false });
        }
        game.setSelectedBlockKey(`${wire.x},${wire.z},0`);
        editingTile = { x: wire.x, z: wire.z, y: 0 };
        showSaleDisplaySelectionPanel(wire.x, wire.z, wire.id);
        return;
      }
      // Foot missing (legacy): bind modal only.
      if (!socket || socket.readyState !== WebSocket.OPEN) return;
      if (saleDisplayPathPick) {
        cancelSaleDisplayPathPick({ reopenEdit: false });
      }
      saleDisplayPanels.promptEdit(
        wire,
        makeSaleDisplayEditHandlers(socket)
      );
      return;
    }
    if (!wire.cosmeticSku || wire.bindInactive || !wire.presetId) return;
    if (!game.isSelfOnSaleDisplayBuyPad(wire)) {
      hud.setStatus("Stand on the green tile in front of the display to buy");
      return;
    }
    openSaleDisplayBuy(wire);
  });

  // In a post the way back belongs to the page of X.
  const uninstallShell = installInputShell(hudRoot, inPost() ? {} : { overlayBack });

  const isCoarsePointer =
    typeof window !== "undefined" &&
    window.matchMedia("(pointer: coarse)").matches;
  const screenOrientation = (screen as Screen & {
    orientation?: {
      lock?: (type: string) => Promise<void>;
      addEventListener?: (type: string, listener: EventListenerOrEventListenerObject, options?: AddEventListenerOptions) => void;
    };
  }).orientation;
  let orientationRetryTimer: ReturnType<typeof setInterval> | null = null;

  const useMobileBrowserPlay = shouldUseMobileBrowserPlay();
  const useLegacyMobileLandscape = isCoarsePointer && !useMobileBrowserPlay;

  const lockLandscape = (): void => {
    if (isNimiqPayWebViewHost() || !isCoarsePointer || !screenOrientation?.lock) return;
    if (useMobileBrowserPlay && isMobilePortraitDocument()) return;
    void screenOrientation.lock("landscape").catch(() => {});
  };

  const ensureGameLandscape = (): void => {
    if (isNimiqPayWebViewHost() || !isCoarsePointer || disposed) return;
    if (useMobileBrowserPlay) {
      syncMobileBrowserImmersiveLayout();
      return;
    }
    if (!useLegacyMobileLandscape) return;
    if (!isPseudoFullscreenActive() && !document.fullscreenElement) {
      void tryRequestFullscreen().then(lockLandscape);
      return;
    }
    lockLandscape();
  };

  const startLandscapeRetries = (): void => {
    if (isNimiqPayWebViewHost() || !isCoarsePointer) return;
    if (useMobileBrowserPlay || !useLegacyMobileLandscape) return;
    if (orientationRetryTimer) clearInterval(orientationRetryTimer);
    let attempts = 0;
    orientationRetryTimer = setInterval(() => {
      attempts += 1;
      ensureGameLandscape();
      if (attempts >= 10) {
        if (orientationRetryTimer) clearInterval(orientationRetryTimer);
        orientationRetryTimer = null;
      }
    }, 700);
  };

  requestAnimationFrame(() => {
    ensureGameLandscape();
    startLandscapeRetries();
  });

  let lastPlayers: import("./types.js").PlayerState[] = [];
  let totalOnlinePlayers = 0;
  function selfPlayerState(): import("./types.js").PlayerState | undefined {
    const selfKey = address.replace(/\s+/g, "").trim().toUpperCase();
    return lastPlayers.find(
      (p) => p.address.replace(/\s+/g, "").trim().toUpperCase() === selfKey
    );
  }
  hud.configureCosmeticHandlers({
    onLoadoutChanged: () => {
      game.clearSelfCosmeticPreview();
      const self = selfPlayerState();
      if (self) game.refreshSelfCosmeticsFromState(self);
    },
    onPreviewSlot: (slot, presetId) => {
      if (
        slot !== "aura" &&
        slot !== "nameplate" &&
        slot !== "chatBubble" &&
        slot !== "trail"
      ) {
        return;
      }
      if (presetId === undefined) {
        game.revertSelfCosmeticPreviewSlot(slot);
      } else {
        game.setSelfCosmeticPreviewSlot(slot, presetId);
      }
      const self = selfPlayerState();
      if (self) game.refreshSelfCosmeticsFromState(self);
    },
    onRevertAllPreview: () => {
      game.clearSelfCosmeticPreview();
      const self = selfPlayerState();
      if (self) game.refreshSelfCosmeticsFromState(self);
    },
    onPreviewCanvas: (canvas, wallet) => {
      if (!canvas) {
        game.bindWardrobeAvatarPreviewCanvas(null);
        return;
      }
      const selfKey = address.replace(/\s+/g, "").trim().toUpperCase();
      const wKey = wallet.replace(/\s+/g, "").trim().toUpperCase();
      const self = selfPlayerState();
      game.bindWardrobeAvatarPreviewCanvas(
        canvas,
        wallet,
        wKey === selfKey ? self?.displayName : undefined
      );
    },
    onPreviewCosmeticsChange: (presets) => {
      game.updateWardrobeAvatarPreviewCosmetics({
        aura: presets.aura ?? null,
        nameplate: presets.nameplate ?? null,
        chatBubble: presets.chatBubble ?? null,
        trail: presets.trail ?? null,
      });
    },
    onVisitCosmeticShop: () => {
      if (!isShopPubliclyOpen()) return;
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      if (isCosmeticShopRoomId(game.getRoomId())) {
        return;
      }
      pendingProfileJoinRoomId = COSMETIC_SHOP_JOIN_CODE;
      beginRoomTransition(COSMETIC_SHOP_JOIN_CODE, "The Shaper");
      sendJoinRoomGuarded(ws, COSMETIC_SHOP_JOIN_CODE);
    },
  });
  function roomRealPlayerCount(players: import("./types.js").PlayerState[]): number {
    return players.filter((p) => !p.displayName.startsWith("[NPC] ")).length;
  }

  // worldcup: in the Free Play Field, the crowd waves the flags of the players currently present
  // (distinct countries). Recomputed whenever the roster or someone's country changes.
  function refreshWorldcupCrowdRoster(): void {
    if (!WORLDCUP_ENABLED_CLIENT) return;
    if (normalizeRoomId(worldcupCurrentRoomId) !== WORLDCUP_FIELD_ROOM_ID) return;
    const codes = new Set<string>();
    for (const p of lastPlayers) {
      const c = (p.worldcupCountry ?? "").trim().toUpperCase();
      if (/^[A-Z]{2}$/.test(c)) codes.add(c);
    }
    game.setWorldcupCrowdRoster([...codes]);
  }

  function syncPlayerCountHud(): void {
    const roomCount = roomRealPlayerCount(lastPlayers);
    const total = Math.max(totalOnlinePlayers, roomCount);
    hud.setPlayerCount(total, roomCount);
  }

  /** From server welcome; aligned with canEditRoomContent. */
  let roomAllowPlaceBlocks = true;
  let roomAllowExtraFloor = true;
  /** From server welcome; who may change dynamic room background hue. */
  let welcomeAllowRoomBackgroundHueEdit = false;
  /** From server welcome; who may set wallet-room guest join tile (`joinSpawn`). */
  let welcomeAllowRoomJoinSpawnEdit = false;
  let welcomeAllowRoomDeployablesEdit = false;
  let welcomeAllowNoWalkFloorPaint = false;
  let welcomeRoomDeployablesAllowed = true;
  let welcomeAllowPublishDesign = false;
  let editingTile: { x: number; z: number; y: number } | null = null;
  let obstacleSelectAt: ((x: number, z: number, y: number) => void) | null = null;
  let portalEnterVisible = false;
  let pendingTeleporterAutoSelect: { x: number; z: number } | null = null;
  /** The block asked for with Build on top; selected once the server has placed it. */
  /** Draws the panel of the selected object again, for what has changed about it. */
  let showSelected: () => void = () => {};
  let pendingOnTopSelect: { x: number; z: number; y: number } | null = null;
  let portalAction:
    | { kind: "door" }
    | { kind: "tutorial-unlock-gate" }
    | {
        kind: "unlock-pad";
        instanceId: string;
        proofMode: "optimistic" | "payment_intent";
      }
    | { kind: "canvas-exit" }
    | { kind: "teleporter" }
    | { kind: "overspace" }
    | { kind: "sale-display"; id: string }
    | { kind: "patrons-board" }
    | { kind: "game-banner"; id: string }
    | { kind: "spectate"; matchId: string; full: boolean }
    | {
        kind: "billboard";
        billboardId: string;
        campaignId?: string;
        visitUrl: string;
        visitName: string;
        miniappTargetUrl?: string;
      }
    | null = null;
  let connectGen = 0;
  /** Cleared when `welcome` arrives or the socket closes; avoids infinite loading if the server never responds. */
  let welcomeDeadlineTimer: ReturnType<typeof setTimeout> | null = null;
  const clearWelcomeDeadlineTimer = (): void => {
    if (welcomeDeadlineTimer !== null) {
      clearTimeout(welcomeDeadlineTimer);
      welcomeDeadlineTimer = null;
    }
  };
  /** Tells this window apart from others with the same account. */
  const windowId = Math.random().toString(36).slice(2) + Date.now().toString(36);
  /** Silent auto-reconnect after unexpected WebSocket loss (before the disconnect modal). */
  let autoReconnectActive = false;
  let autoReconnectModalLabel = "Disconnected";
  /** Null while reconnecting means the window is over: the current attempt is the last one. */
  let autoReconnectGiveUpTimer: ReturnType<typeof setTimeout> | null = null;
  let autoReconnectRetryTimer: ReturnType<typeof setTimeout> | null = null;
  let autoReconnectStartedAt = 0;
  /** The last sign of life: after hours of sleep the loss itself is only noticed now. */
  let connectionLostAt = 0;
  let lastHeardAt = 0;
  /** Set when the user clicks Reconnect? so a failed attempt shows the modal, not another auto loop. */
  let manualReconnectAttempt = false;
  /** The Reconnect offer is up and no attempt is under way: `retryQuietly` makes the next one. */
  let waitingToRetry = false;
  let quietRetryTimer: ReturnType<typeof setTimeout> | null = null;
  /** Since the last time in a room. */
  let quietRetries = 0;
  /** A game in the hall hides all of Space, so it has a sign of its own for this (`hall.css`). */
  const showConnectionLost = (yes: boolean): void => {
    hudRoot.querySelector(".hud")?.classList.toggle("hud--lost", yes);
  };
  const stopAutoReconnect = (): void => {
    autoReconnectActive = false;
    showConnectionLost(false);
    waitingToRetry = false;
    if (quietRetryTimer !== null) {
      clearTimeout(quietRetryTimer);
      quietRetryTimer = null;
    }
    if (autoReconnectGiveUpTimer !== null) {
      clearTimeout(autoReconnectGiveUpTimer);
      autoReconnectGiveUpTimer = null;
    }
    if (autoReconnectRetryTimer !== null) {
      clearTimeout(autoReconnectRetryTimer);
      autoReconnectRetryTimer = null;
    }
  };
  const abortInFlightConnect = (): void => {
    connectGen += 1;
    clearWelcomeDeadlineTimer();
    if (
      ws &&
      (ws.readyState === WebSocket.OPEN ||
        ws.readyState === WebSocket.CONNECTING)
    ) {
      ws.close();
    }
    ws = null;
  };
  const attemptSilentReconnect = (): void => {
    if (!autoReconnectActive || disposed) return;
    connectToRoom(CHAMBER_ROOM_ID, undefined, { resume: true, silent: true });
  };
  const scheduleQuietRetry = (delayMs = quietReconnectDelayMs(quietRetries)): void => {
    if (quietRetryTimer !== null) clearTimeout(quietRetryTimer);
    quietRetryTimer = setTimeout(() => void retryQuietly(), delayMs);
    quietRetries += 1;
  };
  const retryQuietly = async (): Promise<void> => {
    // Not in a hidden tab, which would go on for hours: showing it again comes back here.
    if (!waitingToRetry || (document.hidden && !streamMode)) return;
    scheduleQuietRetry();
    const next = quietRetryTimer;
    // Going in is a lot of work for a server that is not keeping up, so ask first.
    if (!(await serverAnswers()) || next !== quietRetryTimer) return;
    stopAutoReconnect();
    autoReconnectActive = true;
    autoReconnectStartedAt = performance.now() - AUTO_RECONNECT_WINDOW_MS;
    attemptSilentReconnect();
  };
  /** Shows the Reconnect offer, and keeps trying behind it, less and less often. */
  const offerReconnect = (label: string, firstRetryMs?: number): void => {
    stopAutoReconnect();
    autoReconnectModalLabel = label;
    hud.setReconnectOffer(true, { label, retrying: true });
    hud.setStatus("");
    waitingToRetry = true;
    const firstOffer = quietRetries === 0;
    scheduleQuietRetry(firstRetryMs);
    if (!firstOffer) return;
    // An old page may be why the server does not let us back in: offer the new one.
    refreshInRoom();
    refreshMoment("reconnect");
  };
  const showReconnectModalAfterGiveUp = (): void => {
    abortInFlightConnect();
    hideLoadingOverlay();
    offerReconnect(autoReconnectModalLabel);
  };
  const onAutoReconnectAttemptFailed = (failure: "closed" | "timedOut"): void => {
    if (!autoReconnectActive || disposed) return;
    if (autoReconnectRetryTimer !== null) return;
    const delayMs = nextAutoReconnectDelayMs(failure, autoReconnectGiveUpTimer === null);
    if (delayMs === null) {
      showReconnectModalAfterGiveUp();
      return;
    }
    if (delayMs === 0) {
      // Not through a timer: the end of the window could come first and cancel the attempt.
      attemptSilentReconnect();
      return;
    }
    autoReconnectRetryTimer = setTimeout(() => {
      autoReconnectRetryTimer = null;
      attemptSilentReconnect();
    }, delayMs);
  };
  const startAutoReconnect = (modalLabel: string): void => {
    stopAutoReconnect();
    autoReconnectActive = true;
    showConnectionLost(true);
    autoReconnectStartedAt = performance.now();
    connectionLostAt = lastHeardAt;
    autoReconnectModalLabel = modalLabel;
    hud.setReconnectOffer(false);
    hud.setStatus("Attempting to reconnect…", { sticky: true });
    autoReconnectGiveUpTimer = setTimeout(() => {
      autoReconnectGiveUpTimer = null;
      if (autoReconnectRetryTimer !== null) {
        showReconnectModalAfterGiveUp();
        return;
      }
      // An attempt is under way. Stopping it now would throw away a slow download.
      hud.setStatus("Slow connection, still reconnecting…", { sticky: true });
    }, AUTO_RECONNECT_WINDOW_MS);
    attemptSilentReconnect();
  };
  const connectionWatch = new ConnectionWatch({
    now: () => performance.now(),
    ask: () => {
      // The perf HUD counts its own pings from 1.
      if (ws) sendClientPing(ws, 0);
    },
    probe: serverAnswers,
  });
  let shownHealth: ConnectionHealth = "ok";
  const showHealth = (health: ConnectionHealth): void => {
    if (health === shownHealth) return;
    if (shownHealth === "unreachable") hud.setReconnectOffer(false);
    shownHealth = health;
    if (health === "unreachable") {
      hud.setReconnectOffer(true, { label: "No response", retrying: true });
    }
    showConnectionLost(health === "silent");
    const text = t("connection.noAnswer");
    if (health === "silent") hud.setStatus(text, { sticky: true });
    else if (hud.getStatus() === text) hud.setStatus("");
  };
  const connectionWatchTimer = setInterval(() => {
    // A connection that is still being made has its own deadlines (see connectToRoom).
    if (ws?.readyState !== WebSocket.OPEN || welcomeDeadlineTimer !== null || waitingToRetry) return;
    if (document.hidden && !streamMode) return;
    const health = connectionWatch.check({
      roomChangePending: game.isRoomChangePending(),
      playerActive: Date.now() - lastCampaignViewerActivityMs < PLAYER_ACTIVE_MS,
    });
    if (health !== "dead") return showHealth(health);
    // On a dead connection the browser holds the close event back, so say it ourselves.
    ws.dispatchEvent(new CloseEvent("close", { code: 1006 }));
  }, 1000);
  /** The network is back, or the page is shown again: do not wait for a timer. */
  const checkConnectionNow = (): void => {
    if (waitingToRetry) {
      void retryQuietly();
    } else if (autoReconnectRetryTimer !== null) {
      clearTimeout(autoReconnectRetryTimer);
      autoReconnectRetryTimer = null;
      attemptSilentReconnect();
    } else {
      connectionWatch.wake();
    }
  };
  let cancelActiveNimClaim: (() => void) | null = null;
  /** Active claimable-block UI session (aligned with server begin → complete flow). */
  let nimClaimUiRef: {
    blockX: number;
    blockZ: number;
    /** Stack level in `blockKey` (0..2). */
    blockY: number;
    claimId: string | null;
    holdMs: number;
    rewardHoldSince: number | null;
    completeSent: boolean;
  } | null = null;
  /** Extra delay before complete so server tick accumulation reaches holdMs. */
  const NIM_CLAIM_COMPLETE_SLACK_MS = 550;
  /** Hide the NIM reward hint if the player stays away from the block this long. */
  const NIM_CLAIM_AWAY_DISMISS_MS = 4500;
  const CLAIM_ASK_QUIET_MS = 400;
  const NIM_CLAIM_MSG_MINING_RESTRICTED =
    "Mining is restricted on this account.";
  const NIM_CLAIM_MSG_MINING_DISABLED =
    "Mining is disabled on this account.";
  const NIM_CLAIM_MSG_GUEST = "Connect a wallet to earn NIM from mining.";
  /** From welcome / profile / server claim denial; blocks beginBlockClaim on client. */
  let selfBlockClaimDeniedReason: string | null = null;

  function isBlockClaimDenialReason(reason: string | null | undefined): boolean {
    return (
      reason === NIM_CLAIM_MSG_MINING_RESTRICTED ||
      reason === NIM_CLAIM_MSG_MINING_DISABLED ||
      reason === NIM_CLAIM_MSG_GUEST
    );
  }

  function nimClaimProgressFromAdjacent(
    adjacent: boolean,
    progress = 0
  ): {
    progress: number;
    adjacent: boolean;
    hint?: string;
    denied?: boolean;
  } {
    const denied = selfBlockClaimDeniedReason;
    if (denied) {
      return { progress: 0, adjacent, hint: denied, denied: true };
    }
    return { progress, adjacent };
  }

  /**
   * Claim progress lives on a world-space bar over the gold block (`game.setBlockClaimProgressBar`);
   * the HUD panel only appears for denial hints (guest wallet, restriction, Turnstile check).
   */
  function setNimClaimProgress(
    state: Parameters<typeof hud.setNimClaimProgress>[0],
    opts?: Parameters<typeof hud.setNimClaimProgress>[1]
  ): void {
    hud.setNimClaimProgress(state, opts);
    if (!state || state.denied || state.hint?.trim()) {
      game.setBlockClaimProgressBar(null);
      feel.miningStopped();
    }
  }

  let disposed = false;
  /** A reload into a new build ends in this room again, as after "Reconnect" (`resume=1`). */
  const refreshInRoom = (): void => {
    setRefreshPlace("room", {
      silent: streamMode,
      comeBack: {
        possible: () =>
          arcadeGuest ? savedGuest() !== null : listCachedSessions().some((s) => s.address === address && !isTokenExpired(s.token)),
        // A guest goes straight back in by themselves.
        prepare: () => void (arcadeGuest || markGameReturnResume(address)),
      },
    });
  };
  const removeReloadGuard = addReloadGuard(() => {
    if (signIn.isBusy()) return "payment";
    if (walletSendNimFlowOpen || unlockPadPayInFlight || tutorialDoorPayInFlight) return "payment";
    if (land.isTrading()) return "payment";
    if (chatInput?.value.trim() || saleDisplayPathPick || saleDisplayMoveId) return "draft";
    if (nimClaimUiRef) return "mining";
    if (ws?.readyState !== WebSocket.OPEN) return "disconnected";
    if (game.isRoomChangePending()) return "roomChange";
    const self = selfAddress || address;
    const tag = lastMosquitoTag;
    if (
      tagRoomLocked() ||
      communityGames.playing() ||
      connected?.playing() ||
      (tag?.phase === "calling" && listHasTagAddress([tag.caller ?? "", ...tag.joiners], self)) ||
      worldcupSelfChallengeOpen ||
      worldcupMatchEnterTimer !== null ||
      (worldcupIsMatchPitchRoomId(worldcupCurrentRoomId) && !worldcupSpectating)
    ) {
      return "game";
    }
    if (directInviteActive || isInviteLobbyRoomId(worldcupCurrentRoomId) || self.startsWith("guest:")) {
      return "playSpace";
    }
    const room = normalizeRoomId(game.getRoomId());
    const busy =
      game.getBuildMode() ||
      game.getFloorExpandMode() ||
      game.isAwaitingBuildPick() ||
      wilds.isActive() ||
      wilds.overspace.isActive() ||
      worldcupIsFieldLikeRoomId(room) ||
      room === CANVAS_ROOM_ID ||
      room === TUTORIAL_ROOM_ID;
    return busy ? "engaged" : null;
  });
  let rafId = 0;
  let idleCleanup: (() => void) | null = null;
  const ac = new AbortController();
  const { signal } = ac;
  const keyboardFocus = trackKeyboardFocus(signal);
  const persistLastSessionRoomHint = (): void => {
    const id = game.getRoomId();
    if (id && !isArcadeRoom(id)) rememberLastSessionRoomId(id);
  };
  window.addEventListener("pagehide", persistLastSessionRoomHint, {
    signal: ac.signal,
  });
  window.addEventListener("online", checkConnectionNow, { signal: ac.signal });

  let chatTypingSent = false;
  let chatTypingIdleTimer: ReturnType<typeof setTimeout> | null = null;
  const clearChatTypingIdle = (): void => {
    if (chatTypingIdleTimer !== null) {
      clearTimeout(chatTypingIdleTimer);
      chatTypingIdleTimer = null;
    }
  };
  const notifyChatNotTyping = (): void => {
    clearChatTypingIdle();
    if (ws && ws.readyState === WebSocket.OPEN && chatTypingSent) {
      sendChatTyping(ws, false);
    }
    chatTypingSent = false;
  };
  let chatInput: HTMLInputElement | null = null;
  const onChatComposing = (): void => {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    if (!chatInput) return;
    if (chatInput.value.trim().length < 1) {
      notifyChatNotTyping();
      return;
    }
    if (!chatTypingSent) {
      sendChatTyping(ws, true);
      chatTypingSent = true;
    }
    clearChatTypingIdle();
    chatTypingIdleTimer = setTimeout(() => {
      chatTypingIdleTimer = null;
      notifyChatNotTyping();
    }, 2500);
  };

  /** When the game API is down, backing off avoids spamming the Vite proxy (ECONNREFUSED every 30s). */
  let nimWalletPollTimer: ReturnType<typeof setTimeout> | null = null;
  let nimWalletPollStarted = false;
  let nimWalletPollFailStreak = 0;
  const NIM_WALLET_POLL_OK_MS = 30_000;
  const NIM_WALLET_POLL_FAIL_BASE_MS = 45_000;
  const NIM_WALLET_POLL_FAIL_MAX_MS = 300_000;

  document.addEventListener(
    "fullscreenchange",
    () => {
      ensureGameLandscape();
      if (!useMobileBrowserPlay) startLandscapeRetries();
    },
    { signal }
  );
  document.addEventListener(
    "visibilitychange",
    () => {
      if (!document.hidden) {
        walletSendNimFlowOpen = false;
      }
      syncAwayPresenceToServer();
      if (document.hidden) return;
      checkConnectionNow();
      if (isNimiqPayWebViewHost()) {
        unlockScreenOrientation();
        enableNimiqPayViewportLayout();
        scheduleMobilePlayLayoutResync();
        return;
      }
      ensureGameLandscape();
      startLandscapeRetries();
    },
    { signal }
  );
  window.addEventListener(
    "focus",
    () => {
      ensureGameLandscape();
      startLandscapeRetries();
    },
    { signal }
  );
  screenOrientation?.addEventListener?.(
    "change",
    () => {
      ensureGameLandscape();
    },
    { signal }
  );

  /** `keep`: all but the picture of the room, which goes on without a player until it is disposed of. */
  function cleanupResources(keep = false): LoginScene | null {
    const over = keep ? copyOf(hudRoot.querySelector<HTMLElement>(".hud") ?? hudRoot, ".visitor__signin, .visitor__emoji, .player-menu, .guest-signin") : null;
    forgetAccountMemory();
    removeReloadGuard();
    ownChat.clear();
    stopAutoReconnect();
    clearInterval(connectionWatchTimer);
    clearWelcomeDeadlineTimer();
    setPseudoFullscreen(false);
    notifyChatNotTyping();
    if (nimWalletPollTimer !== null) {
      clearTimeout(nimWalletPollTimer);
      nimWalletPollTimer = null;
    }
    if (orientationRetryTimer) {
      clearInterval(orientationRetryTimer);
      orientationRetryTimer = null;
    }
    idleCleanup?.();
    idleCleanup = null;
    loadingFeedback.stop();
    curtain.drop();
    cancelActiveNimClaim?.();
    cancelActiveNimClaim = null;
    nimClaimUiRef = null;
    setNimClaimProgress(null);
    flushCampaignImpressions(Date.now());
    for (const ev of campaignViewerActivityEvents) {
      document.removeEventListener(
        ev,
        markCampaignViewerActivity,
        campaignViewerActivityOpts
      );
    }
    cancelAnimationFrame(rafId);
    buildHudWorldSync.cancel();
    ac.abort();
    if (
      ws &&
      (ws.readyState === WebSocket.OPEN ||
        ws.readyState === WebSocket.CONNECTING)
    ) {
      ws.close();
    }
    ws = null;
    adminOverlay.destroy();
    connected?.dispose();
    membership.dispose();
    setSoundFeedbackHost(null);
    setPrivacyToken(null);
    feel.destroy();
    setBlockedHost(null);
    sound.destroy();
    miningFx.destroy();
    saleDisplayPanels.destroy();
    voxelTextEditor.dispose();
    persistLastSessionRoomHint();
    visitor?.dispose();
    stopAway?.();
    signIn.close();
    roomMinimap.dispose();
    wilds.dispose();
    const end = (): void => {
      communityGames.dispose();
      holiday.destroy();
      dayNight.destroy();
      gateway.dispose();
      crowdNames.dispose();
      game.dispose();
    };
    const scene = over ? keepRoom({ game, host: canvasHost, guest: address, over, sky: dayNight, end }) : null;
    if (!scene) end();
    uninstallShell();
    useBackStack(null);
    roomCreateForm.dispose();
    roomsModal.remove();
    hud.destroy();
    return scene;
  }

  const stopAway = inPost()
    ? onAway(POST_AWAY_MS, () => {
        if (disposed) return;
        disposed = true;
        cleanupResources();
        void openFront();
      })
    : null;

  function disposeToMenu(notice?: string): void {
    if (disposed) return;
    disposed = true;
    cleanupResources();
    // With a notice, as without one they would go straight back in.
    if (arcadeGuest) void openFront(notice ?? "");
    else openMainMenu(notice);
  }

  function redirectGuestToWalletOnboarding(message: string): void {
    const actor = selfAddress.startsWith("guest:") ? selfAddress : address;
    if (!actor.startsWith("guest:")) {
      hud.setStatus(message);
      return;
    }
    if (disposed) return;
    disposed = true;
    cleanupResources();
    setRefreshPlace("entering");
    clearCachedSession();
    clearGuestInviteCookie();
    const appEl = document.getElementById("app");
    if (!appEl) return;
    mountGuestPlaySpaceClosedOnboarding(appEl, {
      message,
      onWebWallet: () => openMainMenu(),
    });
  }

  async function updateCanvasLeaderboard(): Promise<void> {
    const isCanvas = normalizeRoomId(game.getRoomId()) === CANVAS_ROOM_ID;
    hud.setCanvasLeaderboardVisible(isCanvas);
    if (!isCanvas) return;
    
    try {
      const { resolveApiBaseUrl } = await import("./net/apiBase.js");
      const base = resolveApiBaseUrl() || "";
      const url = `${base}/api/canvas/leaderboard`;
      const res = await fetch(url);
      if (!res.ok) {
        console.error(`[canvas] Leaderboard fetch failed: ${res.status} ${res.statusText}`);
        return;
      }
      const data = await res.json() as {
        leaderboard: Array<{ address: string; bestMs: number }>;
      };
      hud.updateCanvasLeaderboard(data.leaderboard);
    } catch (err) {
      console.error("[canvas] Failed to fetch leaderboard:", err);
    }
  }

  /** @returns true if the HTTP API responded successfully (HUD updated). */
  async function updateNimWalletStatus(): Promise<boolean> {
    try {
      const { resolveApiBaseUrl } = await import("./net/apiBase.js");
      const base = resolveApiBaseUrl() || "";
      const url = `${base}/api/nim/payout-balance`;
      const res = await fetch(url);
      if (!res.ok) {
        hud.setNimWalletStatus("unavailable");
        return false;
      }
      const data = (await res.json()) as {
        configured: boolean;
        hasNim: boolean;
        balanceNim: string;
        _devProxyBackendDown?: boolean;
      };
      if (data._devProxyBackendDown) {
        hud.setNimWalletStatus("unavailable");
        return false;
      }
      if (!data.configured || !data.hasNim) {
        hud.setNimWalletStatus("No more NIM to earn :(");
        return true;
      }
      hud.setNimWalletStatus(data.balanceNim);
      return true;
    } catch {
      hud.setNimWalletStatus("unavailable");
      return false;
    }
  }

  function ensureNimWalletPollStarted(): void {
    if (nimWalletPollStarted || disposed) return;
    nimWalletPollStarted = true;
    scheduleNextNimWalletPoll(0);
  }

  function scheduleNextNimWalletPoll(delayMs: number): void {
    if (nimWalletPollTimer !== null) {
      clearTimeout(nimWalletPollTimer);
      nimWalletPollTimer = null;
    }
    if (disposed) return;
    nimWalletPollTimer = setTimeout(() => {
      nimWalletPollTimer = null;
      void (async () => {
        if (disposed) return;
        const ok = await updateNimWalletStatus();
        if (disposed) return;
        if (ok) {
          nimWalletPollFailStreak = 0;
          scheduleNextNimWalletPoll(NIM_WALLET_POLL_OK_MS);
        } else {
          nimWalletPollFailStreak = Math.min(nimWalletPollFailStreak + 1, 8);
          const exp = Math.max(0, nimWalletPollFailStreak - 1);
          const backoff = Math.min(
            NIM_WALLET_POLL_FAIL_BASE_MS * 2 ** exp,
            NIM_WALLET_POLL_FAIL_MAX_MS
          );
          scheduleNextNimWalletPoll(backoff);
        }
      })();
    }, delayMs);
  }

  function playModeFromGame(): "walk" | "build" | "floor" {
    if (game.getFloorExpandMode()) return "floor";
    if (game.getBuildMode()) return "build";
    return "walk";
  }

  /** The selected block may have changed or gone: bring its panel up to date. */
  const refreshEditedBlock = (): void => {
    if (!editingTile) return;
    const { x, z, y } = editingTile;
    const m = game.getPlacedAt(x, z, y);
    if (!m) {
      editingTile = null;
      closePanelOfRemoved();
    } else if (m.teleporter) {
      teleporterPanelRefreshFromPlaced(hud, x, z, y, m, game.getRoomId());
    } else if (!m.die) {
      hud.setObjectPanelProps(placedMetaToPanelObstacleProps(x, z, y, m));
    }
  };

  /** The block of "Build on top" becomes the selected one as soon as it shows. */
  const selectBuiltOnTop = (): void => {
    const onTop = pendingOnTopSelect;
    if (!onTop || !game.getPlacedAt(onTop.x, onTop.z, onTop.y)) return;
    pendingOnTopSelect = null;
    // Not when the player has gone on to something else.
    if (editingTile?.x !== onTop.x || editingTile.z !== onTop.z) return;
    game.setSelectedBlockKey(blockKey(onTop.x, onTop.z, onTop.y));
    obstacleSelectAt?.(onTop.x, onTop.z, onTop.y);
  };

  const showBlocks = (...[add, remove]: Parameters<Game["applyObstaclesDelta"]>): void => {
    if (add.length === 0 && remove.length === 0) return;
    const blocksChanged = feel.blocksChange(add, remove);
    game.applyObstaclesDelta(add, remove);
    blocksChanged();
    selectBuiltOnTop();
    refreshEditedBlock();
    buildHudWorldSync.worldChanged();
  };

  const ownEdits = new OwnEdits({
    blockAt: (x, z, y) => game.getPlacedAt(x, z, y),
    show: showBlocks,
    send: (body) => {
      if (ws?.readyState !== WebSocket.OPEN) return false;
      ws.send(JSON.stringify({ ...body, editRoom: game.getRoomId() }));
      return true;
    },
    occupied: (x, z) => game.playerOccupiesFloorTile(x, z),
    undoChanged: () => hud.setBuildUndo(ownEdits.undoOn, ownEdits.canUndo),
    undoNever: () => game.showSelfRefusal(t("build.undo.never")),
  });
  /** False when the server is an older one, which does not answer edits: then only it shows them. */
  let serverAnswersEdits = false;
  let toldBuildingWaits = false;
  /** A change to one block of this room. */
  const doEdit = (edit: OwnEdit): void => {
    if (ws?.readyState !== WebSocket.OPEN) {
      if (toldBuildingWaits || game.isRoomChangePending()) return;
      toldBuildingWaits = true;
      game.showSelfPlayerActionMessage(t("build.noConnection"));
      return;
    }
    const { type, x, z, y } = edit.body;
    if (type === "placeBlock") feel.askedBlock(Number(x), Number(z));
    if (type === "removeObstacle") feel.askedRemoval(Number(x), Number(z), Number(y));
    if (serverAnswersEdits) {
      ownEdits.do(edit);
      return;
    }
    ws.send(JSON.stringify(edit.body));
  };
  /** Takes back our last building step. */
  const undoBuild = (): void => {
    if (game.isRepositioning()) {
      // The step at hand is the move that has not happened yet.
      game.cancelReposition();
      reopenMovedBlock();
      return;
    }
    if (ws?.readyState !== WebSocket.OPEN) {
      if (!game.isRoomChangePending()) game.showSelfRefusal(t("build.noConnection"));
      return;
    }
    if (ownEdits.undo() === "never") game.showSelfRefusal(t("build.undo.never"));
  };
  hud.onBuildUndo(undoBuild);
  const plainBlockAt = (x: number, z: number, y: number): BlockStyleProps | null => {
    const m = game.getPlacedAt(x, z, y);
    return m && isPlainBlock(m) ? m : null;
  };
  const removeBlockAt = (x: number, z: number, y: number): void => {
    doEdit({
      body: { type: "removeObstacle", x, z, y },
      tiles: [{ x, z }],
      shows: plainBlockAt(x, z, y) ? { add: [], remove: [blockKey(x, z, y)] } : undefined,
    });
  };

  function removeSelectedPlacedObject(): void {
    if (!ws) return;
    const am = game.getSelectedAttentionMarker();
    if (am) {
      sendRemoveAttentionMarker(ws, am.x, am.z);
      editingTile = null;
      hud.hideObjectEditPanel();
      game.clearSelectedAttentionMarker();
      syncBuildHud();
      return;
    }
    const sel = game.getSelectedBlockTile();
    const t = sel ?? editingTile;
    if (!t) return;
    game.setTeleporterDestPickHandler(null);
    editingTile = null;
    if (game.getSelectedBillboardId()) sendRemoveObstacleAt(ws, t.x, t.z, t.y);
    else removeBlockAt(t.x, t.z, t.y);
    closePanelOfRemoved();
  }

  /** Closing the panel takes longer than a frame: first let the object go from the picture. */
  function closePanelOfRemoved(): void {
    game.clearSelectedBlock();
    requestAnimationFrame(() =>
      setTimeout(() => {
        if (editingTile) return;
        hud.hideObjectEditPanel();
        syncBuildHud();
      })
    );
  }

  function canEditCurrentRoomBackgroundHue(
    row: KnownRoomRow | undefined
  ): boolean {
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    if (welcomeAllowRoomBackgroundHueEdit) return true;
    const actor = selfAddress.trim() !== "" ? selfAddress : address;
    const rid = normalizeRoomId(game.getRoomId());
    if (
      rid === HUB_ROOM_ID ||
      rid === CHAMBER_ROOM_ID ||
      rid === CANVAS_ROOM_ID ||
      rid === PIXEL_ROOM_ID ||
      rid === PUBLIC_DIRECTORY_ROOM_ID
    ) {
      return isAdmin(actor);
    }
    if (!row) {
      return isAdmin(actor);
    }
    if (row.isDeleted || row.isBuiltin) return false;
    if (isAdmin(actor)) return true;
    if (row.isOfficial) return false;
    return viewerOwnsRoom(row);
  }

  /**
   * Which room-edit tools this player can use here, independent of the current
   * build sub-mode. The build hotbar hides anything that is false.
   */
  function syncHudRoomBuildPerms(): void {
    const rid = normalizeRoomId(game.getRoomId());
    const row = knownRooms.find((r) => normalizeRoomId(r.id) === rid);
    const isCanvas = rid === CANVAS_ROOM_ID;
    const isPixel = rid === PIXEL_ROOM_ID;
    const isDirectory = rid === PUBLIC_DIRECTORY_ROOM_ID;
    const isBuiltInPlaySpace =
      rid === HUB_ROOM_ID || rid === CHAMBER_ROOM_ID || rid === CANVAS_ROOM_ID;
    const dynamicRoom = !isBuiltInPlaySpace;
    const actor = selfAddress.trim() !== "" ? selfAddress : address;
    const isAdminViewer = isAdmin(actor);
    const wsOpen = ws?.readyState === WebSocket.OPEN;
    const backgroundHue =
      canEditCurrentRoomBackgroundHue(row) &&
      ((isCanvas && isAdminViewer) ||
        (isPixel && isAdminViewer) ||
        (roomAllowExtraFloor &&
          !isCanvas &&
          !isPixel &&
          (dynamicRoom ||
            rid === HUB_ROOM_ID ||
            rid === CHAMBER_ROOM_ID ||
            isDirectory)));
    const deployables = welcomeAllowRoomDeployablesEdit && wsOpen && dynamicRoom;
    const joinSpawn =
      welcomeAllowRoomJoinSpawnEdit &&
      wsOpen &&
      ((isCanvas && isAdminViewer) ||
        (roomAllowExtraFloor &&
          !isCanvas &&
          (dynamicRoom || rid === HUB_ROOM_ID || rid === CHAMBER_ROOM_ID)));
    const courses = experiencesOpen && !!row && !row.isBuiltin && !row.isOfficial && viewerOwnsRoom(row) && wsOpen;
    hud.setRoomBuildPerms({
      courses,
      noWalk: roomAllowExtraFloor && welcomeAllowNoWalkFloorPaint,
      joinSpawn,
      roomSettings: backgroundHue || deployables,
    });
  }

  function syncRoomBackgroundHuePanel(): void {
    syncHudRoomBuildPerms();
    const rid = normalizeRoomId(game.getRoomId());
    const row = knownRooms.find((r) => normalizeRoomId(r.id) === rid);
    const isCanvas = rid === CANVAS_ROOM_ID;
    const isPixel = rid === PIXEL_ROOM_ID;
    const isBuiltInPlaySpace =
      rid === HUB_ROOM_ID || rid === CHAMBER_ROOM_ID || rid === CANVAS_ROOM_ID;
    const dynamicRoom = !isBuiltInPlaySpace;
    const actor = selfAddress.trim() !== "" ? selfAddress : address;
    const isAdminViewer = isAdmin(actor);
    const allowHue = canEditCurrentRoomBackgroundHue(row);
    const show =
      allowHue &&
      ((isCanvas && isAdminViewer) ||
        (isPixel && isAdminViewer) ||
        (game.getFloorExpandMode() &&
          roomAllowExtraFloor &&
          !isCanvas &&
          !isPixel &&
          (dynamicRoom ||
            rid === HUB_ROOM_ID ||
            rid === CHAMBER_ROOM_ID ||
            rid === PUBLIC_DIRECTORY_ROOM_ID)));
    hud.setRoomColorVisible(show);
    if (show) hud.showRoomColor(game.getRoomSceneBackgroundRgb());
  }

  function syncRoomEntrySpawnPanel(): void {
    const rid = normalizeRoomId(game.getRoomId());
    const isCanvas = rid === CANVAS_ROOM_ID;
    const isBuiltInPlaySpace =
      rid === HUB_ROOM_ID || rid === CHAMBER_ROOM_ID || rid === CANVAS_ROOM_ID;
    const dynamicRoom = !isBuiltInPlaySpace;
    const actor = selfAddress.trim() !== "" ? selfAddress : address;
    const isAdminViewer = isAdmin(actor);
    const allowJoinSpawn = welcomeAllowRoomJoinSpawnEdit;
    const wsOpen = ws?.readyState === WebSocket.OPEN;
    const show =
      allowJoinSpawn &&
      wsOpen &&
      ((isCanvas && isAdminViewer) ||
        (game.getFloorExpandMode() &&
          roomAllowExtraFloor &&
          !isCanvas &&
          (dynamicRoom || rid === HUB_ROOM_ID || rid === CHAMBER_ROOM_ID)));
    hud.setRoomEntrySpawnPanelVisible(show);
    hud.setRoomDeployablesAllowedUi(
      welcomeAllowRoomDeployablesEdit && wsOpen && dynamicRoom,
      welcomeRoomDeployablesAllowed
    );
    if (!show) {
      hud.clearRoomEntrySpawnPickUi();
      game.setRoomEntrySpawnPickHandler(null);
      return;
    }
  }

  function syncRoomSidePanels(): void {
    syncRoomBackgroundHuePanel();
    syncRoomEntrySpawnPanel();
  }

  hud.onRoomColor(
    (rgb) => game.setRoomSceneBackground({ neutral: formatColorRgbHex(rgb) }),
    (rgb) => {
      const row = knownRooms.find((r) => normalizeRoomId(r.id) === normalizeRoomId(game.getRoomId()));
      if (ws && canEditCurrentRoomBackgroundHue(row)) sendUpdateRoom(ws, normalizeRoomId(game.getRoomId()), { backgroundNeutral: formatColorRgbHex(rgb) });
    }
  );

  let buildHint = "";
  /** How to finish a build action that is armed, shown once; it goes when the action ends. */
  function noteBuildHint(text: string): void {
    const next = text.trim();
    if (next === buildHint) return;
    const previous = buildHint;
    buildHint = next;
    if (next) hud.setStatus(next);
    else if (hud.getStatus() === previous) hud.setStatus("");
  }

  /** A move was called off: the block is still selected, so its toolbar comes back. */
  function reopenMovedBlock(): void {
    const block = game.getSelectedBlockTile();
    if (block) obstacleSelectAt?.(block.x, block.z, block.y);
    syncBuildHud();
  }

  /**
   * One step back in build mode: an open menu or its options, then what is being moved or selected,
   * then build mode itself. False when there was nothing to go back from.
   */
  function backOutOfBuild(): boolean {
    if (voxelTextEditor.stepBack()) return true;
    if (hud.dismissBuildTransient()) return true;
    if (saleDisplayPathPick) {
      cancelSaleDisplayPathPick();
      syncBuildHud();
      return true;
    }
    if (saleDisplayMoveId) {
      saleDisplayMoveId = null;
      syncSaleDisplayBuildFloorPick();
      syncBuildHud();
      return true;
    }
    saleDisplayPanels.closeAll();
    if (game.isRepositioning()) {
      game.cancelReposition();
      reopenMovedBlock();
      return true;
    }
    if (game.getFloorExpandMode()) {
      hud.clearRoomEntrySpawnPickUi();
      game.setRoomEntrySpawnPickHandler(null);
      game.setFloorExpandMode(false);
      syncBuildHud();
      return true;
    }
    if (editingTile) {
      editingTile = null;
      hud.hideObjectEditPanel();
      if (game.getBuildMode()) {
        game.clearSelectedBlock();
        syncBuildHud();
        return true;
      }
    }
    if (game.isPrefabPlacePreviewArmed()) {
      game.cancelPrefabPlacePreview();
      syncPrefabPlacePreviewHud();
      syncBuildHud();
      return true;
    }
    if (game.getBuildMode()) {
      selectPlayMode("walk");
      return true;
    }
    return false;
  }

  /** The back button of the phone does in build mode what Escape does. */
  let leavingBuildWithBack = false;
  function syncBuildBack(): void {
    const on = game.getBuildMode() || game.getFloorExpandMode();
    if (on && !overlayBack.isOpen("build")) {
      overlayBack.push("build", () => {
        leavingBuildWithBack = true;
        try {
          backOutOfBuild();
          return game.getBuildMode() || game.getFloorExpandMode();
        } finally {
          leavingBuildWithBack = false;
        }
      });
    } else if (!on && !leavingBuildWithBack) {
      overlayBack.dismiss("build");
    }
  }

  const buildHudWorldSync = new BuildHudWorldSync(
    () => game.getBuildMode() || game.getFloorExpandMode() || game.isRepositioning(),
    syncBuildHud
  );

  function syncBuildHud(): void {
    try {
    const barStyle = game.getPlacementBlockStyle();
    const touchUi =
      typeof window !== "undefined" &&
      window.matchMedia("(pointer: coarse)").matches;
    const mobilePortrait = isMobilePortraitDocument();
    const isCanvas = normalizeRoomId(game.getRoomId()) === CANVAS_ROOM_ID;
    const isPixel = isPixelRoomId(game.getRoomId());
    const canBuild =
      roomAllowPlaceBlocks &&
      !isCanvas &&
      !isPixel;
    const canFloor = roomAllowExtraFloor && !isCanvas;

    if (!canBuild && game.getBuildMode()) {
      game.setBuildMode(false);
      game.setTeleporterPlacementPreviewActive(false);
      editingTile = null;
      hud.hideObjectEditPanel();
      game.clearSelectedBlock();
      hud.deactivateSignpostMode();
    }
    if (!canFloor && game.getFloorExpandMode()) {
      game.setFloorExpandMode(false);
      editingTile = null;
      hud.hideObjectEditPanel();
      game.clearSelectedBlock();
    }

    if (!canBuild && !canFloor) {
      hud.setBuildBlockBarState({
        visible: false,
        ...barStyle,
        placementAdmin: isAdmin(selfAddress),
      });
      hud.setPlayModeState("walk");
      noteBuildHint(isCanvas ? "Find the exit the quickest to win NIM" : "");
      hud.setStandingStatus("");
      return;
    }
    
    // Comes back after any other message: on a phone it is the only way to know how to stop.
    hud.setStandingStatus(
      game.isRepositioning() ? t(touchUi ? "buildDock.moveHintTouch" : "buildDock.moveHint") : ""
    );
    if (game.isRepositioning()) {
      noteBuildHint("");
      hud.setBuildBlockBarState({
        visible: false,
        ...barStyle,
        placementAdmin: isAdmin(selfAddress),
      });
      hud.setPlayModeState(playModeFromGame());
      return;
    }
    if (game.getFloorExpandMode() && canFloor) {
      noteBuildHint(
        hud.isRoomEntrySpawnPickArmed()
          ? touchUi
            ? "Guest entry: tap a walkable tile (or turn off Set spawner in Room settings)."
            : "Guest entry: click a walkable floor tile, or turn off Set spawner in Room settings."
          : ""
      );
      hud.setBuildBlockBarState({
        visible: false,
        ...barStyle,
        placementAdmin: isAdmin(selfAddress),
      });
      hud.setPlayModeState(playModeFromGame());
      return;
    }
    if (game.getBuildMode() && canBuild) {
      game.setBillboardPlacementPreviewActive(
        hud.isBillboardModeActive() || hud.isPatronsBoardModeActive() || hud.isGameBannerModeActive(),
        hud.isPatronsBoardModeActive() ? PATRONS_BOARD_KIND : hud.isGameBannerModeActive() ? GAME_BANNER_KIND : ""
      );
      game.setTeleporterPlacementPreviewActive(hud.isTeleporterModeActive());
      const verb = touchUi ? "tap" : "click";
      const tpHint = hud.isTeleporterModeActive()
        ? `Teleporter: ${verb} an empty floor tile to place it, then set its destination.`
        : "";
      const gateHint = hud.isGateModeActive()
        ? `Gate: neighbors show free (green) or blocked (cross); ${verb} an empty floor tile.`
        : "";
      const prefabHint = hud.isObjectPrefabPlaceModeActive()
        ? touchUi
          ? game.isPrefabPlacePreviewArmed()
            ? mobilePortrait
              ? "Prefab: tap again or Place; Cancel clears (↺ ↻)."
              : "Prefab: tap the same spot again or Place to stamp; Cancel to clear preview (↺ ↻ rotate)."
            : mobilePortrait
              ? "Prefab: tap floor to preview (↺ ↻)."
              : "Prefab: tap the floor to preview placement (↺ ↻ rotate)."
          : "Prefab: pick one, hover anchor, click to place (↺ ↻ rotate)."
        : hud.isObjectPrefabSaveModeActive()
          ? touchUi
            ? mobilePortrait
              ? "Prefab: drag on floor to capture."
              : "Prefab: press and drag on the floor to capture your prefab area."
            : "Prefab: click and drag on the floor to capture your prefab area."
          : "";
      noteBuildHint(
        // How to place something is no help while something is selected, and the panel of the 3D text
        // says it itself.
        hud.isVoxelTextModeActive() || hud.isObjectSelectionActive() ? "" : tpHint || gateHint || prefabHint
      );
      hud.setBuildBlockBarState({
        visible: true,
        ...barStyle,
        placementAdmin: isAdmin(selfAddress),
      });
      hud.setPlayModeState(playModeFromGame());
      return;
    }
    hud.setBuildBlockBarState({
      visible: false,
      ...barStyle,
      placementAdmin: isAdmin(selfAddress),
    });
    noteBuildHint(isCanvas ? "Find the exit the quickest to win NIM" : "");
    hud.setPlayModeState(playModeFromGame());
    } finally {
      const isCanvasRoom = normalizeRoomId(game.getRoomId()) === CANVAS_ROOM_ID;
      const canBuildGates = roomAllowPlaceBlocks && !isCanvasRoom;
      game.setGateFloorHintsActive(
        Boolean(
          canBuildGates &&
          game.getBuildMode() &&
          hud.isGateModeActive() &&
          !game.isRepositioning()
        )
      );
      syncRoomSidePanels();
      syncBuildBack();
      buildHudWorldSync.redrawn();
    }
  }

  const prefabUi = hud.getObjectPrefabAuthoringUi();

  function canPlacePrefabInRoom(): boolean {
    const rid = normalizeRoomId(game.getRoomId());
    if (rid === CANVAS_ROOM_ID || rid === PIXEL_ROOM_ID) return false;
    return roomAllowPlaceBlocks;
  }

  function syncObjectPrefabModes(
    tool:
      | "block"
      | "signpost"
      | "voxel-text"
      | "teleporter"
      | "billboard"
      | "gate"
      | "unlock-pad"
      | "attention-marker"
      | "sale-display"
      | "patrons-board"
      | "game-banner"
      | "dice"
      | "prefab"
  ): void {
    prefabUi.setAllowPublish(welcomeAllowPublishDesign);
    const canUse =
      tool === "prefab" && game.getBuildMode() && canPlacePrefabInRoom();
    if (!canUse) {
      game.setObjectPrefabSaveActive(false);
      game.setObjectPrefabPlaceActive(false);
      prefabUi.setPrefabToolActive(false);
      return;
    }
    prefabUi.setPrefabToolActive(true);
    if (!welcomeAllowPublishDesign && prefabUi.getMode() === "save") {
      prefabUi.setMode("place");
    }
    const mode = prefabUi.getMode();
    game.setObjectPrefabSaveActive(mode === "save" && welcomeAllowPublishDesign);
    game.setObjectPrefabPlaceActive(mode === "place");
    const design = prefabUi.getSelectedDesign();
    if (mode === "place" && design) {
      void loadPrefabSnapshotForDesign(design);
    } else {
      game.setObjectPrefabPlaceDesign(null);
      game.setObjectPrefabPlaceSnapshot(null);
    }
    hud.refreshPrefabAuthoringChrome();
  }

  async function fetchPlaceableDesigns(): Promise<void> {
    if (address.startsWith("guest:")) return;
    try {
      const { resolveApiBaseUrl } = await import("./net/apiBase.js");
      const base = resolveApiBaseUrl() || "";
      const res = await fetch(`${base}/api/designs/placeable?kind=object`, {
        headers: { authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as { designs?: DesignWire[] };
      const designs = data.designs ?? [];
      prefabUi.setPlaceableDesigns(designs);
      void prefetchPrefabSnapshotsForCatalog(designs);
      if (hud.isObjectPrefabToolActive()) {
        syncObjectPrefabModes("prefab");
      }
    } catch {
      /* ignore */
    }
  }

  hud.onBuildToolSelect((tool) => {
    game.setBillboardPlacementPreviewActive(
      tool === "billboard" || tool === "patrons-board" || tool === "game-banner",
      tool === "patrons-board" ? PATRONS_BOARD_KIND : tool === "game-banner" ? GAME_BANNER_KIND : ""
    );
    game.setTeleporterPlacementPreviewActive(tool === "teleporter");
    syncObjectPrefabModes(tool);
    if (tool === "billboard") {
      const d = game.getBillboardPlacementDraft();
      hud.applyBillboardModalDraft(d);
    }
    syncBuildHud();
    voxelTextEditor.syncMode();
  });

  game.setObjectPrefabBboxStatsHandler((stats) => {
    prefabUi.updateStats(stats);
  });
  prefabUi.onPublishModalClose(() => {
    game.clearPrefabSaveCapturePreview();
    prefabUi.updateStats(null);
  });

  game.setObjectPrefabBboxCompleteHandler((bbox) => {
    if (!welcomeAllowPublishDesign) return;
    prefabUi.openPublishModal(
      bbox,
      game.getPrefabCaptureThumbnailDataUrl(bbox),
      (payload) => {
        if (!ws || ws.readyState !== WebSocket.OPEN) return;
        prefabUi.setPublishBusy(true);
        sendPublishDesign(ws, {
          kind: "object",
          minX: payload.bbox.minX,
          maxX: payload.bbox.maxX,
          minZ: payload.bbox.minZ,
          maxZ: payload.bbox.maxZ,
          name: payload.name,
          description: payload.description,
          visibility: payload.visibility,
          priceLuna: nimToLunaString(payload.priceNim),
        });
      }
    );
  });

  prefabUi.onModeChange(() => {
    if (hud.isObjectPrefabToolActive()) {
      syncObjectPrefabModes("prefab");
    }
    hud.refreshPrefabAuthoringChrome();
    syncPrefabPlacePreviewHud();
  });

  hud.onPrefabDesignManage((action, design) => {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    if (action === "delete") {
      sendDeleteDesign(ws, design.id);
      return;
    }
    const next = design.visibility === "public" ? "private" : "public";
    sendUpdateDesignVisibility(ws, design.id, next);
  });

  const prefabSnapshotCache = new Map<string, import("./game/designFootprint.js").DesignSnapshotV1>();

  hud.setPrefabSnapshotForThumb((id) => prefabSnapshotCache.get(id) ?? null);

  async function fetchPrefabSnapshotIntoCache(
    design: DesignWire
  ): Promise<import("./game/designFootprint.js").DesignSnapshotV1 | null> {
    const cached = prefabSnapshotCache.get(design.id);
    if (cached) return cached;
    try {
      const { resolveApiBaseUrl } = await import("./net/apiBase.js");
      const base = resolveApiBaseUrl() || "";
      const res = await fetch(
        `${base}/api/designs/${encodeURIComponent(design.id)}/snapshot`,
        { headers: { authorization: `Bearer ${token}` } }
      );
      if (!res.ok) return null;
      const data = (await res.json()) as {
        snapshot?: import("./game/designFootprint.js").DesignSnapshotV1;
      };
      if (!data.snapshot?.obstacles) return null;
      prefabSnapshotCache.set(design.id, data.snapshot);
      return data.snapshot;
    } catch {
      return null;
    }
  }

  async function prefetchPrefabSnapshotsForCatalog(
    designs: DesignWire[]
  ): Promise<void> {
    if (designs.length === 0) return;
    await Promise.all(designs.map((d) => fetchPrefabSnapshotIntoCache(d)));
    hud.refreshPrefabAuthoringChrome();
  }

  async function loadPrefabSnapshotForDesign(
    design: DesignWire | null
  ): Promise<void> {
    if (!design) {
      game.setObjectPrefabPlaceSnapshot(null);
      return;
    }
    const designId = design.id;
    game.setObjectPrefabPlaceDesign({
      id: designId,
      footprintW: design.footprintW,
      footprintD: design.footprintD,
    });
    const snapshot = await fetchPrefabSnapshotIntoCache(design);
    if (prefabUi.getSelectedDesignId() !== designId) return;
    game.setObjectPrefabPlaceSnapshot(snapshot, designId);
    hud.refreshPrefabAuthoringChrome();
  }

  prefabUi.onDesignChange((design) => {
    game.cancelPrefabPlacePreview();
    syncPrefabPlacePreviewHud();
    void loadPrefabSnapshotForDesign(design);
    hud.refreshPrefabAuthoringChrome();
  });

  hud.onPrefabPlaceRotate((delta) => {
    game.cycleObjectPrefabPlaceYaw(delta);
  });

  function syncPrefabPlacePreviewHud(): void {
    hud.setPrefabPlacePreviewChrome({
      armed: game.isPrefabPlacePreviewArmed(),
      canConfirm: game.canConfirmArmedPrefabPlace(),
    });
  }

  game.setPrefabPlacePreviewChangeHandler(() => {
    syncPrefabPlacePreviewHud();
    hud.refreshPrefabAuthoringChrome();
  });

  hud.onPrefabPlaceConfirm(() => {
    if (game.confirmArmedPrefabPlace()) {
      syncBuildHud();
    }
  });

  hud.onPrefabPlaceCancel(() => {
    game.cancelPrefabPlacePreview();
    syncPrefabPlacePreviewHud();
    syncBuildHud();
  });

  game.setObjectPrefabPlaceHandler((anchorX, anchorZ, yawSteps) => {
    const designId = prefabUi.getSelectedDesignId();
    if (!designId || !ws || ws.readyState !== WebSocket.OPEN) return;
    if (!game.isPrefabPlaceValidAt(anchorX, anchorZ)) return;
    const design = { designId, anchorX, anchorZ, yawSteps };
    if (!ownEdits.undoOn) {
      sendPlaceDesignInRoom(ws, design);
      return;
    }
    // A step to take back: it waits for earlier edits of these tiles, and later ones wait for it.
    doEdit({ body: { type: "placeDesignInRoom", ...design }, tiles: game.prefabTilesAt(anchorX, anchorZ) });
  });

  // The same as for deleting single blocks: locked ones and billboards of others stay.
  game.setPrefabReplaceRule({
    canBuild: (x, z) => {
      if (isAdmin(selfAddress)) return true;
      const board = game.getBillboardAt(x, z);
      if (board && !canModifyBillboardAsViewer(board.createdBy, selfAddress)) return false;
      return [0, 1, 2].every((y) => {
        const block = game.getPlacedAt(x, z, y);
        return !block?.locked || Boolean(block.teleporter);
      });
    },
    onRefused: () => hud.setStatus(t("build.prefab.protected")),
  });

  void fetchPlaceableDesigns();

  hud.onBuildOnTop(() => {
    if (!editingTile) return;
    const { x, z } = editingTile;
    const y = game.buildOnTopOf(x, z);
    pendingOnTopSelect = y === null ? null : { x, z, y };
    selectBuiltOnTop();
  });
  hud.onObjectSelectionDismiss(() => {
    game.setTeleporterDestPickHandler(null);
    editingTile = null;
    hud.hideObjectEditPanel();
    game.clearSelectedBlock();
    syncBuildHud();
  });

  hud.onSelectedObjectDelete(() => {
    removeSelectedPlacedObject();
  });

  function selectPlayMode(mode: "walk" | "build" | "floor"): void {
    if (document.activeElement === hud.getChatInput()) return;
    if (streamMode) return;

    const isCanvas = normalizeRoomId(game.getRoomId()) === CANVAS_ROOM_ID;
    if (
      mode === "build" &&
      (!roomAllowPlaceBlocks ||
        isCanvas ||
        isPixelRoomId(game.getRoomId()))
    ) {
      return;
    }
    if (mode === "floor" && (!roomAllowExtraFloor || isCanvas)) return;
    
    if (mode === "walk") {
      game.setTeleporterDestPickHandler(null);
      game.setFloorExpandMode(false);
      game.setBuildMode(false);
      editingTile = null;
      hud.hideObjectEditPanel();
      game.clearSelectedBlock();
      // Deactivate signpost mode when leaving build
      hud.deactivateSignpostMode();
      hud.deactivateGateMode();
      syncObjectPrefabModes("prefab");
      hud.clearRoomEntrySpawnPickUi();
      game.setRoomEntrySpawnPickHandler(null);
      saleDisplayMoveId = null;
      saleDisplayPathPick = null;
      saleDisplayPanels.hidePathPickBar();
      syncSaleDisplayBuildFloorPick();
    } else if (mode === "build") {
      game.setTeleporterDestPickHandler(null);
      game.setFloorExpandMode(false);
      game.setBuildMode(true);
      hud.clearRoomEntrySpawnPickUi();
      game.setRoomEntrySpawnPickHandler(null);
    } else {
      game.setTeleporterDestPickHandler(null);
      game.setBuildMode(false);
      game.setFloorExpandMode(true);
      editingTile = null;
      hud.hideObjectEditPanel();
      game.clearSelectedBlock();
      // Deactivate signpost mode when leaving build
      hud.deactivateSignpostMode();
      hud.deactivateGateMode();
      hud.clearRoomEntrySpawnPickUi();
      game.setRoomEntrySpawnPickHandler(null);
    }
    syncBuildHud();
  }
  hud.onPlayModeSelect(selectPlayMode);

  hud.onBuildPlacementStyle((patch) => {
    game.setPlacementBlockStyle(patch);
    const am = game.getSelectedAttentionMarker();
    if (
      am &&
      ws &&
      ws.readyState === WebSocket.OPEN &&
      patch.colorRgb !== undefined
    ) {
      sendSetAttentionMarkerProps(ws, am.x, am.z, {
        colorRgb: patch.colorRgb,
      });
    }
    syncBuildHud();
  });
  hud.onAttentionMarkerHoverHeightChange((h) => {
    const am = game.getSelectedAttentionMarker();
    if (!am || !ws || ws.readyState !== WebSocket.OPEN) return;
    sendSetAttentionMarkerProps(ws, am.x, am.z, { hoverHeight: h });
  });
  hud.onAttentionMarkerSizePercentChange((p) => {
    const am = game.getSelectedAttentionMarker();
    if (!am || !ws || ws.readyState !== WebSocket.OPEN) return;
    sendSetAttentionMarkerProps(ws, am.x, am.z, { sizePercent: p });
  });
  hud.onFloorPlacementColor((rgb) => {
    game.setFloorPlacementColorRgb(rgb);
  });
  hud.onFloorBrushSize((size) => {
    game.setFloorBrushSize(size);
  });
  hud.onNoWalkFloorBrush((active) => {
    game.setNoWalkFloorBrushActive(active);
  });

  /** Room forms go back to their start, and build mode to its first tool. */
  const resetRoomForms = (): void => {
    closeRoomsCreateModal();
    resetEditDeleteUi();
    hud.deactivateTeleporterMode();
    hud.deactivateGateMode();
    hud.clearRoomEntrySpawnPickUi();
    game.setRoomEntrySpawnPickHandler(null);
  };

  /** `comingBack`: after a lost connection. The `welcome` tells whether the forms can stay. */
  const wireWsHandlers = (socket: WebSocket, comingBack: boolean): void => {
    perfPingSentAt.clear();
    hud.setPerfHudLatencyMs(null);
    game.setTeleporterDestPickHandler(null);
    clearRoomsJoinProgress();
    // The old connection took the answer to "Create" with it.
    if (!comingBack || pendingCreateRoomAwaiting) resetRoomForms();
    hud.onRoomEntrySpawnPickState((armed) => {
      if (armed) {
        game.setRoomEntrySpawnPickHandler((x, z) => {
          if (ws?.readyState === WebSocket.OPEN) {
            sendUpdateRoom(ws, normalizeRoomId(game.getRoomId()), {
              joinSpawn: { x, z },
            });
          }
          hud.clearRoomEntrySpawnPickUi();
          syncRoomSidePanels();
        });
      } else {
        game.setRoomEntrySpawnPickHandler(null);
      }
    });
    hud.onRoomEntrySpawnUseCenter(() => {
      if (socket.readyState === WebSocket.OPEN) {
        sendUpdateRoom(socket, normalizeRoomId(game.getRoomId()), {
          joinSpawn: null,
        });
      }
      hud.clearRoomEntrySpawnPickUi();
      game.setRoomEntrySpawnPickHandler(null);
      syncRoomSidePanels();
    });
    hud.onRoomDeployablesAllowedChange((allowed) => {
      if (socket.readyState !== WebSocket.OPEN) return;
      welcomeRoomDeployablesAllowed = allowed;
      sendUpdateRoom(socket, normalizeRoomId(game.getRoomId()), {
        deployablesAllowed: allowed,
      });
    });
    cancelActiveNimClaim?.();
    cancelActiveNimClaim = null;
    nimClaimUiRef = null;
    setNimClaimProgress(null);

    // worldcup: shared Action Wheel handlers (emotes + Games sub-wheel incl. 1v1 toggle).
    // A menu may stay open over a short loss of the connection, so ask for the line when
    // something is chosen, not when the menu opens.
    const line = (): WebSocket => ws ?? socket;
    const buildActionWheelHandlers = () => ({
      onEmote: (emoji: string) => {
        if (tutorialSocialSuppressed) return;
        if (line().readyState === WebSocket.OPEN) {
          sendAchievementSignal(line(), "send_emote");
          if (soleFlagCode(emoji)) {
            sendAchievementSignal(line(), "flag_emote");
          }
          say(emoji);
        }
      },
      onJoinFreePlayField: () => {
        sendJoinRoomGuarded(line(), WORLDCUP_FIELD_ROOM_ID);
      },
      onToggleChallenge: () => {
        const next = !worldcupSelfChallengeOpen;
        worldcupSelfChallengeOpen = next;
        if (line().readyState === WebSocket.OPEN) sendSetChallenge(line(), next);
      },
      onOpenRooms: () => openRoomsModal(),
      roomNavLocked: tagRoomLocked(),
      // "Invite" / "Private Room": if we're already in a Play Space just re-open its share
      // panel; otherwise create (or return to, server-side idempotent) the space and join it.
      onOpenPlaySpace: () => {
        const inPlaySpace =
          directInviteActive && isInviteLobbyRoomId(worldcupCurrentRoomId);
        if (inPlaySpace) {
          if (lastDirectInviteState) {
            openDirectInviteSharePanel();
          } else if (line().readyState === WebSocket.OPEN) {
            // State wire missed - same-room join re-registers with the server.
            sendJoinRoomGuarded(line(), worldcupCurrentRoomId);
          }
          return;
        }
        void (async () => {
          try {
            let templateId: string | undefined;
            if (isAdmin(selfAddress)) {
              const picked = await pickPlaySpaceTemplateId(token, hudRoot.querySelector<HTMLElement>(".hud") ?? hudRoot);
              if (picked === null) return;
              templateId = picked;
            }
            const created = await createDirectInvite(
              token,
              templateId ? { templateId } : undefined
            );
            directInviteActive = true;
            const target = created.lobbyRoomId;
            if (line().readyState === WebSocket.OPEN) {
              if (
                normalizeRoomId(worldcupCurrentRoomId) !== normalizeRoomId(target)
              ) {
                beginRoomTransition(target);
              }
              sendJoinRoomGuarded(line(), target);
            } else {
              connectToRoom(target);
            }
          } catch (e) {
            const code = e instanceof Error ? e.message : "create_failed";
            hud.setStatus(
              code === "challenge_open"
                ? "Cancel your open Challenge before opening a play space."
                : "Could not open play space - try again."
            );
          }
        })();
      },
      challengeActive: worldcupSelfChallengeOpen,
      challengeAvailable:
        WORLDCUP_ENABLED_CLIENT &&
        !worldcupIsMatchPitchRoomId(worldcupCurrentRoomId),
      directInviteActive,
      isGuest: selfAddress.startsWith("guest:"),
      soccerAvailable: WORLDCUP_ENABLED_CLIENT,
      gamesAvailable:
        WORLDCUP_ENABLED_CLIENT ||
        (MOSQUITO_TAG_ENABLED_CLIENT &&
          mosquitoTagAllowedInRoom(worldcupCurrentRoomId || game.getRoomId())) ||
        communityGames.startable().length > 0,
      mosquitoTag:
        MOSQUITO_TAG_ENABLED_CLIENT &&
        mosquitoTagAllowedInRoom(worldcupCurrentRoomId || game.getRoomId())
          ? {
              available: true,
              phase: lastMosquitoTag?.phase ?? "idle",
              isCaller:
                !!lastMosquitoTag?.caller &&
                sameTagAddress(lastMosquitoTag.caller, selfAddress || address),
              isJoiner: listHasTagAddress(
                lastMosquitoTag?.joiners ?? [],
                selfAddress || address
              ),
              canStart: (lastMosquitoTag?.joiners.length ?? 0) >= 1,
              onAction: (
                action: "raise" | "cancel" | "join" | "leave" | "start"
              ) => sendMosquitoTagAction(line(), action),
            }
          : undefined,
      communityGames: communityGames.startable(),
      onStartGame: communityGames.start,
      // Usables play centred on you (like the Wilds level-up): no tile to pick.
      onArmDeployable: (sku: string) => {
        const self = game.getSelfPosition();
        if (!self || line().readyState !== WebSocket.OPEN) return;
        sendDeployCosmetic(line(), sku, Math.round(self.x), Math.round(self.z));
      },
    });

    function openSelfActionWheel(): void {
      // Pay WebView: a canvas tap-to-dismiss can leave pointer capture on the canvas when
      // the finger lifts on HUD chrome - flush before showing the wheel again.
      game.interruptHudOverlayGestures();
      // Centred on the avatar body (lower than the old head-height strip) so the
      // transparent Hub frames the player inside the Action Wheel ring.
      const a = game.getSelfScreenPosition(0.45);
      if (!a) return;
      const pos = game.getSelfPosition();
      const openedFloor = pos ? snapFloorTile(pos.x, pos.z) : null;
      hud.showActionWheel(a.x, a.y, buildActionWheelHandlers(), openedFloor);
    }
    game.setSelfQuickEmojiOpener(visitor ? () => visitor.toggleEmojis(true) : openSelfActionWheel);
    // Bag: using an item deploys it on your own tile, same as Action Wheel → Items.
    hud.usableBag.onUse((sku) => {
      const self = game.getSelfPosition();
      if (!self || socket.readyState !== WebSocket.OPEN) return;
      sendDeployCosmetic(socket, sku, Math.round(self.x), Math.round(self.z));
    });
    hud.onPlayerMenuLongPress(visitor ? () => visitor.toggleEmojis(true) : openSelfActionWheel);
    game.setOtherPlayerContextOpener((pick) => {
      const targets = pick.targets.map((t) => {
        const key = compactWallet(t.address);
        const live = lastPlayers.find(
          (p) => compactWallet(p.address) === key
        );
        return {
          ...t,
          targetIsGameAdmin: isAdmin(t.address),
          targetFrozen: Boolean(live?.frozen),
        };
      });
      const acceptOpts = {
        onAcceptChallenge: (addr: string) => {
          if (line().readyState === WebSocket.OPEN)
            sendAcceptChallenge(line(), addr);
        },
        onJoinMosquitoTag: () => sendMosquitoTagAction(line(), "join"),
        // Nobody has to be asked to come to the world of a game.
        games: communityGames.startable().filter((g) => !g.world),
        onPlayGame: communityGames.askPlayer,
        onWave: isWildsRoomId(game.getRoomId()) || isOverspaceRoomId(game.getRoomId()) ? undefined : (addr: string) => sendWave(line(), addr),
        onFreeze: (addr: string, freeze: boolean) => {
          if (line().readyState === WebSocket.OPEN)
            sendAdminFreeze(line(), addr, freeze);
        },
      };
      hud.showOtherPlayerContextMenu(
        pick.clientX,
        pick.clientY,
        targets,
        pick.emoteRowFirst
          ? {
              ...acceptOpts,
              emoteRowFirst: true,
              onEmote: () => (visitor ? visitor.toggleEmojis(true) : openSelfActionWheel()),
            }
          : acceptOpts
      );
    });
    hud.onGameCallAction((action, call) => {
      if (socket.readyState !== WebSocket.OPEN) return;
      if (call.kind === "wave") {
        if (waveCards.take(call.address)) sendWave(socket, call.address, action === "decline");
      } else if (call.community) {
        communityGames.onCard(action, call.community.gameId);
      } else if (call.hall) {
        connected?.called(action, call.hall.id);
      } else if (action === "accept") {
        sendAcceptChallenge(socket, call.address);
      } else if (action === "cancel" && call.kind === "soccer") {
        worldcupSelfChallengeOpen = false;
        sendSetChallenge(socket, false);
      } else if (action !== "decline" && action !== "watch") {
        sendMosquitoTagAction(socket, action);
      }
    });

    game.setGateContextOpener((pick) => {
      const parts = pick.blockKey.split(",").map(Number);
      const bx = parts[0];
      const bz = parts[1];
      const byRaw = parts[2];
      if (bx === undefined || bz === undefined) return;
      const by = Number.isFinite(byRaw) ? Math.floor(byRaw!) : 0;
      hud.showGateContextMenu(pick.clientX, pick.clientY, {
        onOpen: () => {
          const meta = game.getPlacedAt(bx, bz, by);
          if (!meta?.gate) return;
          game.queueWalkToGateThenInteract(bx, bz, by);
        },
      });
    });

    game.setWorldTileContextOpener((pick) => {
      const cx = pick.clientX;
      const cy = pick.clientY;
      const walkAt = pick.walkAt;
      const mine = pick.mine;
      const signboard = pick.signboard;
      hud.showWorldTileContextMenu(cx, cy, {
        onWalkHere: walkAt
          ? () => {
              hud.dismissOtherPlayerOverlays();
              game.performWalkNavigationAtScreen(
                walkAt.clientX,
                walkAt.clientY
              );
            }
          : null,
        onMine: mine
          ? () => {
              hud.dismissOtherPlayerOverlays();
              const pos = game.getSelfPosition();
              const adjacent = !!(
                pos &&
                isOrthogonallyAdjacentToFloorTile(
                  pos.x,
                  pos.z,
                  mine.x,
                  mine.z
                )
              );
              const claimIntent = adjacent
                ? "world_ctx_adjacent"
                : "world_ctx_auto_walk";
              game.performClaimBlockAtWorld(mine.x, mine.z, mine.y, {
                claimIntent,
              });
            }
          : null,
        onReadSign: signboard ? () => hud.showSignReadModal(signboard) : null,
      });
    });

    game.setGateDoubleOpenHandler((bx, bz, by) => {
      const meta = game.getPlacedAt(bx, bz, by);
      if (!meta?.gate) return;
      if (shouldOfferTutorialUnlockGate(tutorialWelcome)) {
        void runTutorialDoorPayFlow();
        return;
      }
      if (
        !canOpenGateAs(address, meta.gate, game.getRoomId()) &&
        !isAdmin(address)
      ) {
        game.showFloatingText(bx, bz, "You can't open that");
        return;
      }
      if (socket.readyState === WebSocket.OPEN) {
        sendOpenGate(socket, bx, bz, by);
      }
    });

    game.setTileClickHandler((x, z, layer = 0, seq) => {
      if (streamMode) return;
      hud.dismissOtherPlayerOverlays();
      if (saleDisplayPathPick && isAdmin(address)) {
        applySaleDisplayPathTile(x, z);
        return;
      }
      if (saleDisplayMoveId && isAdmin(address) && socket.readyState === WebSocket.OPEN) {
        sendMoveSaleDisplay(socket, saleDisplayMoveId, x, z);
        saleDisplayMoveId = null;
        syncSaleDisplayBuildFloorPick();
        return;
      }
      // Check if in signpost mode (only in build mode)
      if (game.getBuildMode() && hud.isSignpostModeActive()) {
        // Validate placement is within build radius
        const selfPos = game.getSelfPosition();
        if (selfPos) {
          const dx = selfPos.x - x;
          const dz = selfPos.z - z;
          const distance = Math.hypot(dx, dz);
          const placeRadius = game.getPlaceRadiusBlocks();
          if (distance > placeRadius + 1e-6) {
            sendMoveTo(socket, x, z, layer);
            return;
          }
        }
        hud.promptSignpostMessage(x, z);
        return;
      }
      if (game.getBuildMode() && hud.isBillboardModeActive()) {
        const selfPos = game.getSelfPosition();
        if (selfPos) {
          const dx = selfPos.x - x;
          const dz = selfPos.z - z;
          const distance = Math.hypot(dx, dz);
          const placeRadius = game.getPlaceRadiusBlocks();
          if (distance > placeRadius + 1e-6) {
            sendMoveTo(socket, x, z, layer);
            return;
          }
        }
        hud.promptBillboardPlace(x, z, game.getBillboardPlacementDraft());
        return;
      }
      return sendMoveTo(socket, x, z, layer, seq);
    });
    game.setMovementWatchIntentHandler((intent) => {
      // Clicks that lead nowhere are always reported (session replay). The rest is for Movement Watch.
      if (intent.reason === "mine" && !movementWatchActiveInRoom) return;
      if (socket.readyState !== WebSocket.OPEN) return;
      sendMovementWatchClickIntent(socket, intent);
    });
    game.setPlaceBlockHandler((x, z) => {
      // worldcup: place a kickable soccer ball at the clicked tile (builders only).
      // Server validates room permission + walkability + per-room cap.
      if (hud.isWorldcupBallModeActive()) {
        const selfPos = game.getSelfPosition();
        if (selfPos) {
          const dx = selfPos.x - x;
          const dz = selfPos.z - z;
          const distance = Math.hypot(dx, dz);
          const placeRadius = game.getPlaceRadiusBlocks();
          if (distance > placeRadius + 1e-6) {
            sendMoveTo(socket, x, z, 0);
            return;
          }
        }
        sendPlaceBall(socket, x, z);
        return;
      }
      if (hud.isTeleporterModeActive()) {
        pendingTeleporterAutoSelect = { x, z };
        sendPlacePendingTeleporter(
          socket,
          x,
          z,
          game.getPlacementBlockStyle().colorRgb
        );
        return;
      }
      if (hud.isGateModeActive()) {
        const st = game.getPlacementBlockStyle();
        sendPlacePendingGate(
          socket,
          x,
          z,
          game.getPlacementRampDir(),
          0,
          st.colorRgb
        );
        return;
      }
      if (hud.isUnlockPadModeActive()) {
        const st = game.getPlacementBlockStyle();
        const pad = hud.getUnlockPadPlacementConfig();
        sendPlaceUnlockPad(socket, x, z, {
          colorRgb: st.colorRgb,
          amountLuna: pad.amountLuna,
          ...(pad.recipient ? { recipient: pad.recipient } : {}),
          buttonLabel: pad.buttonLabel,
          proofMode: pad.proofMode,
        });
        return;
      }
      if (hud.isAttentionMarkerModeActive()) {
        const st = game.getPlacementBlockStyle();
        sendPlaceAttentionMarker(socket, x, z, {
          colorRgb: st.colorRgb,
          hoverHeight: hud.getAttentionMarkerHoverHeight(),
          sizePercent: hud.getAttentionMarkerSizePercent(),
        });
        return;
      }
      if (hud.isSaleDisplayModeActive()) {
        sendPlaceSaleDisplay(socket, x, z);
        return;
      }
      if (hud.isGameBannerModeActive()) {
        const games = communityGames.behindBanners();
        const free = games.find((g) => ![...game.iterBillboardSpecs()].some((b) => b.gameId === g.id)) ?? games[0];
        if (free) sendPlaceGameBanner(socket, x, z, free.id);
        else hud.showBriefToast("There is no game to go behind it. Switch one on in Games first.");
        return;
      }
      if (hud.isPatronsBoardModeActive()) {
        sendPlacePatronsBoard(socket, x, z);
        return;
      }
      if (hud.isDiceModeActive()) {
        feel.askedBlock(x, z);
        sendPlaceDie(socket, x, z);
        return;
      }
      // Don't place blocks if in signpost mode
      if (hud.isSignpostModeActive()) {
        // Validate placement is within build radius
        const selfPos = game.getSelfPosition();
        if (selfPos) {
          const dx = selfPos.x - x;
          const dz = selfPos.z - z;
          const distance = Math.hypot(dx, dz);
          const placeRadius = game.getPlaceRadiusBlocks();
          if (distance > placeRadius + 1e-6) {
            sendMoveTo(socket, x, z, 0);
            return;
          }
        }
        hud.promptSignpostMessage(x, z);
        return;
      }
      if (hud.isBillboardModeActive()) {
        const selfPos = game.getSelfPosition();
        if (selfPos) {
          const dx = selfPos.x - x;
          const dz = selfPos.z - z;
          const distance = Math.hypot(dx, dz);
          const placeRadius = game.getPlaceRadiusBlocks();
          if (distance > placeRadius + 1e-6) {
            sendMoveTo(socket, x, z, 0);
            return;
          }
        }
        hud.promptBillboardPlace(x, z, game.getBillboardPlacementDraft());
        return;
      }
      const body = placeBlockBody(x, z, game.getPlacementBlockStyle());
      const y = game.getNextOpenStackLevelAt(x, z);
      const sure = !body.claimable && y !== null && !game.playerOccupiesFloorTile(x, z);
      doEdit({
        body,
        tiles: [{ x, z }],
        shows: sure
          ? { add: [{ ...body, y, passable: false, claimable: undefined }], remove: [] }
          : undefined,
      });
    });
    
    game.setMineCooldownAttemptHandler(() => {
      if (socket.readyState === WebSocket.OPEN) {
        sendAchievementSignal(socket, "mine_cooldown_attempt");
      }
    });

    game.setClaimBlockHandler((x, z, y) => {
      cancelActiveNimClaim?.();
      cancelActiveNimClaim = null;

      nimClaimUiRef = {
        blockX: x,
        blockZ: z,
        blockY: y,
        claimId: null,
        holdMs: 3000,
        rewardHoldSince: null,
        completeSent: false,
      };

      let beginSent = false;
      let lastTickSent = 0;
      let raf = 0;
      let cancelled = false;
      let notAdjacentSince: number | null = null;
      let askedAt = performance.now();

      const finish = (fadeOut?: boolean): void => {
        if (cancelled) return;
        cancelled = true;
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        setNimClaimProgress(null, fadeOut ? { fadeOutMs: 400 } : undefined);
        nimClaimUiRef = null;
        game.clearBlockClaimBeginIntent();
        if (cancelActiveNimClaim === cancelThisClaim) {
          cancelActiveNimClaim = null;
        }
      };

      const cancelThisClaim = (): void => {
        finish();
      };
      cancelActiveNimClaim = cancelThisClaim;

      setNimClaimProgress(nimClaimProgressFromAdjacent(false));

      const tick = (): void => {
        if (cancelled) return;
        const ref = nimClaimUiRef;
        if (!ref || ref.blockX !== x || ref.blockZ !== z || ref.blockY !== y) {
          return;
        }

        const pos = game.getSelfPosition();
        const now = performance.now();
        const adjacent = !!(
          pos &&
          isOrthogonallyAdjacentToFloorTile(pos.x, pos.z, x, z)
        );

        if (adjacent && !selfBlockClaimDeniedReason) {
          notAdjacentSince = null;
          if (!beginSent && socket.readyState === WebSocket.OPEN) {
            const claimIntent = game.takeBlockClaimBeginIntent();
            sendBeginBlockClaim(socket, x, z, y, claimIntent);
            beginSent = true;
            askedAt = now;
          }
          const cid = ref.claimId;
          if (
            cid &&
            !ref.completeSent &&
            socket.readyState === WebSocket.OPEN &&
            now - lastTickSent >= 220
          ) {
            sendBlockClaimTick(socket, cid);
            lastTickSent = now;
          }
        } else if (adjacent) {
          notAdjacentSince = null;
        }

        if (ref.claimId && !selfBlockClaimDeniedReason) {
          if (adjacent) {
            if (ref.rewardHoldSince === null) {
              ref.rewardHoldSince = now;
            }
          } else {
            ref.rewardHoldSince = null;
          }
        }

        const holdMs = ref.holdMs;
        let progress = 0;
        if (
          ref.claimId &&
          ref.rewardHoldSince !== null &&
          !selfBlockClaimDeniedReason
        ) {
          progress = Math.min(1, (now - ref.rewardHoldSince) / holdMs);
        }

        setNimClaimProgress(nimClaimProgressFromAdjacent(adjacent, progress));
        if (!selfBlockClaimDeniedReason) {
          const frac = ref.claimId && ref.rewardHoldSince !== null ? progress : -1;
          // The bar that asks the server shows only when the answer takes its time.
          if (frac >= 0 || now - askedAt > CLAIM_ASK_QUIET_MS) game.setBlockClaimProgressBar({ x, z, y, frac });
          if (adjacent) feel.mining({ x, z, y, frac, holdMs });
          else feel.miningStopped();
        }

        if (!adjacent) {
          if (notAdjacentSince === null) {
            notAdjacentSince = now;
          } else if (now - notAdjacentSince >= NIM_CLAIM_AWAY_DISMISS_MS) {
            finish(true);
            return;
          }
        }

        const readyToComplete =
          ref.claimId &&
          ref.rewardHoldSince !== null &&
          !ref.completeSent &&
          now - ref.rewardHoldSince >= holdMs + NIM_CLAIM_COMPLETE_SLACK_MS;

        if (readyToComplete && ref.claimId && ref.rewardHoldSince !== null) {
          ref.completeSent = true;
          sendCompleteBlockClaim(socket, ref.claimId);
        }

        raf = requestAnimationFrame(tick);
      };

      raf = requestAnimationFrame(tick);
    });
    
    game.setMoveBlockHandler((fromX, fromZ, toX, toZ) => {
      // The move is over once this returns, also when the server refuses it.
      queueMicrotask(syncBuildHud);
      if (game.isRepositioningAttentionMarker()) {
        sendMoveAttentionMarker(socket, fromX, fromZ, toX, toZ);
        return;
      }
      if (game.getRepositioningBillboardId()) {
        const toY = game.getNextOpenStackLevelAt(toX, toZ);
        if (toY === null || toY !== 0) return;
        sendMoveObstacle(
          socket,
          fromX,
          fromZ,
          0,
          toX,
          toZ,
          0,
          game.getBillboardRepositionYaw()
        );
        return;
      }
      const fromY = game.getRepositionSourceLevel();
      const toY = game.getNextOpenStackLevelAt(toX, toZ);
      if (toY === null) return;
      const moved = game.playerOccupiesFloorTile(toX, toZ) ? null : plainBlockAt(fromX, fromZ, fromY);
      doEdit({
        body: { type: "moveObstacle", fromX, fromZ, fromY, toX, toZ, toY },
        tiles: [{ x: fromX, z: fromZ }, { x: toX, z: toZ }],
        shows: moved
          ? { add: [{ ...moved, x: toX, z: toZ, y: toY }], remove: [blockKey(fromX, fromZ, fromY)] }
          : undefined,
      });
    });
    game.setPlaceExtraFloorHandler((x, z, colorRgb, brushSize) => {
      if (streamMode) return;
      sendPlaceExtraFloor(socket, x, z, colorRgb, brushSize);
    });
    game.setRemoveExtraFloorHandler((x, z) => {
      if (streamMode) return;
      sendRemoveExtraFloor(socket, x, z);
    });
    game.setPaintNoWalkFloorHandler((x, z, brushSize) => {
      if (streamMode) return;
      sendPaintNoWalkFloor(socket, x, z, brushSize);
    });
    game.setClearNoWalkFloorHandler((x, z, brushSize) => {
      if (streamMode) return;
      sendClearNoWalkFloor(socket, x, z, brushSize);
    });
    hud.onSignpostPlace((x, z, message) => {
      socket.send(JSON.stringify({
        type: "placeSignboard",
        x,
        z,
        message,
      }));
    });
    hud.onSignpostUpdate((signboardId, message) => {
      if (socket.readyState !== WebSocket.OPEN) return;
      socket.send(
        JSON.stringify({
          type: "updateSignboard",
          signboardId,
          message,
        })
      );
    });
    hud.onBillboardPlace((x, z, opts) => {
      if ("rotationSetId" in opts && opts.rotationSetId) {
        game.setBillboardPlacementDraft({
          orientation: opts.orientation,
          yawSteps: 0,
          rotationSetId: opts.rotationSetId,
          billboardSourceTab: "campaign",
        });
        sendPlaceBillboard(socket, {
          x,
          z,
          orientation: opts.orientation,
          rotationSetId: opts.rotationSetId,
        });
      } else if ("liveChart" in opts && opts.liveChart) {
        game.setBillboardPlacementDraft({
          orientation: opts.orientation,
          yawSteps: 0,
          advertIds: opts.advertIds,
          intervalSec: opts.intervalSec,
          liveChartRange: opts.liveChart.range,
          liveChartFallbackAdvertId: opts.liveChart.fallbackAdvertId,
          liveChartRangeCycle: opts.liveChart.rangeCycle === true,
          liveChartCycleIntervalSec: opts.liveChart.cycleIntervalSec ?? 20,
          /** Next modal open defaults to Images; range stays for the chart dropdown. */
          billboardSourceTab: "images",
        });
        sendPlaceBillboard(socket, {
          x,
          z,
          orientation: opts.orientation,
          advertId: opts.advertId,
          advertIds: opts.advertIds,
          intervalMs: opts.intervalSec * 1000,
          liveChart: opts.liveChart,
        });
      } else {
        const d = game.getBillboardPlacementDraft();
        game.setBillboardPlacementDraft({
          orientation: opts.orientation,
          yawSteps: 0,
          advertIds: opts.advertIds,
          intervalSec: opts.intervalSec,
          liveChartRange: d.liveChartRange,
          liveChartFallbackAdvertId: d.liveChartFallbackAdvertId,
          liveChartRangeCycle: d.liveChartRangeCycle,
          liveChartCycleIntervalSec: d.liveChartCycleIntervalSec,
          billboardSourceTab: "images",
        });
        sendPlaceBillboard(socket, {
          x,
          z,
          orientation: opts.orientation,
          advertId: opts.advertId,
          advertIds: opts.advertIds,
          intervalMs: opts.intervalSec * 1000,
        });
      }
    });
    hud.onBillboardDraftChange((d) => {
      game.setBillboardPlacementDraft(d);
    });
    hud.onBillboardUpdate((id, opts) => {
      if ("liveChart" in opts && opts.liveChart) {
        sendUpdateBillboard(socket, {
          billboardId: id,
          orientation: opts.orientation,
          advertId: opts.advertId,
          advertIds: opts.advertIds,
          intervalMs: opts.intervalSec * 1000,
          liveChart: opts.liveChart,
        });
      } else {
        sendUpdateBillboard(socket, {
          billboardId: id,
          orientation: opts.orientation,
          advertId: opts.advertId,
          advertIds: opts.advertIds,
          intervalMs: opts.intervalSec * 1000,
        });
      }
    });
    showSelected = () => {
      const spec = game.getBillboardState(game.getSelectedBillboardId() ?? "");
      if (spec) handleObstacleSelect(spec.anchorX, spec.anchorZ, 0);
    };
    function handleObstacleSelect(x: number, z: number, y: number): void {
      if (buildPointerAltHeld && copyBlockStyleFromTile(x, z, y)) return;
      const selectedBb = game.getSelectedBillboardId();
      if (selectedBb) {
        const spec = game.getBillboardState(selectedBb);
        if (!spec) return;
        editingTile = { x: spec.anchorX, z: spec.anchorZ, y: 0 };
        const banner = spec.billboardKind === GAME_BANNER_KIND;
        const games = banner ? communityGames.behindBanners() : [];
        const behind = games.findIndex((g) => g.id === spec.gameId);
        const canModify = banner ? isAdmin(selfAddress) : canModifyBillboardAsViewer(
          spec.createdBy,
          selfAddress
        );
        hud.showObjectEditPanel({
          x: spec.anchorX,
          z: spec.anchorZ,
          billboardSelection: {
            id: selectedBb,
            canModify,
            title: banner ? `Game banner: ${games[behind]?.title ?? "none"}` : spec.billboardKind === PATRONS_BOARD_KIND ? "Patrons board" : undefined,
            editLabel: banner ? "Next game" : undefined,
            onRotate: banner || spec.billboardKind === PATRONS_BOARD_KIND ? (delta) => {
              const yaw = game.nextFreeBillboardYaw(selectedBb, delta);
              if (yaw === null) return hud.showBriefToast("No room to turn it here. Move it first.");
              sendMoveObstacle(ws ?? socket, spec.anchorX, spec.anchorZ, 0, spec.anchorX, spec.anchorZ, 0, yaw);
            } : undefined,
            onEdit: spec.billboardKind === PATRONS_BOARD_KIND || (banner && games.length < 2) ? undefined : () => {
              if (banner) return sendBannerGame(ws ?? socket, selectedBb, games[(behind + 1) % games.length]!.id);
              const s = game.getBillboardState(selectedBb);
              if (!s) return;
              hud.hideObjectEditPanel();
              hud.promptBillboardEdit(selectedBb, {
                orientation: s.orientation,
                advertId: s.advertId,
                advertIds: s.advertIds,
                intervalMs: s.intervalMs,
                liveChart: s.liveChart,
              });
              editingTile = null;
              syncBuildHud();
            },
            onMove: () => {
              hud.hideObjectEditPanel();
              editingTile = null;
              game.clearSelectedBlock();
              game.beginReposition(spec.anchorX, spec.anchorZ);
              syncBuildHud();
            },
            onRemove: () => {
              sendRemoveObstacleAt(ws ?? socket, spec.anchorX, spec.anchorZ, 0);
              editingTile = null;
              hud.hideObjectEditPanel();
              game.clearSelectedBlock();
              syncBuildHud();
            },
            onClose: () => {
              editingTile = null;
              hud.hideObjectEditPanel();
              game.clearSelectedBlock();
              syncBuildHud();
            },
          },
        });
        syncBuildHud();
        return;
      }

      const m = game.getPlacedAt(x, z, y);
      if (!m) return;
      if (m.saleDisplayId && isAdmin(selfAddress)) {
        const sdId = m.saleDisplayId;
        editingTile = { x, z, y: 0 };
        const openBind = (): void => {
          const latest = game.getSaleDisplayWire(sdId);
          if (!latest) return;
          hud.hideObjectEditPanel();
          saleDisplayPanels.promptEdit(
            latest,
            makeSaleDisplayEditHandlers(ws ?? socket)
          );
          editingTile = null;
          syncBuildHud();
        };
        hud.showObjectEditPanel({
          x,
          z,
          saleDisplaySelection: {
            id: sdId,
            onEdit: openBind,
            onMove: () => {
              hud.hideObjectEditPanel();
              editingTile = null;
              game.clearSelectedBlock();
              game.beginReposition(x, z);
              syncBuildHud();
            },
            onRemove: () => {
              feel.askedRemoval(x, z, 0);
              sendRemoveObstacleAt(ws ?? socket, x, z, 0);
              editingTile = null;
              hud.hideObjectEditPanel();
              game.clearSelectedBlock();
              syncBuildHud();
            },
            onClose: () => {
              editingTile = null;
              hud.hideObjectEditPanel();
              game.clearSelectedBlock();
              syncBuildHud();
            },
          },
        });
        syncBuildHud();
        return;
      }

      editingTile = { x, z, y };

      if (m.die) {
        const done = (): void => {
          editingTile = null;
          hud.hideObjectEditPanel();
          game.clearSelectedBlock();
          syncBuildHud();
        };
        hud.showObjectEditPanel({
          x,
          z,
          // The panel for things that can only be moved or deleted.
          billboardSelection: {
            id: "",
            canModify: true,
            title: t("dice.title"),
            onMove: () => {
              done();
              game.beginReposition(x, z);
              syncBuildHud();
            },
            onRemove: () => {
              feel.askedRemoval(x, z, 0);
              sendRemoveObstacleAt(socket, x, z, 0);
              done();
            },
            onClose: done,
          },
        });
        syncBuildHud();
        return;
      }

      const tp = m.teleporter;
      if (tp) {
        const pending = "pending" in tp && tp.pending;
        const isBidirectionalPair =
          !pending &&
          "pairedPeerKey" in tp &&
          typeof (tp as { pairedPeerKey?: unknown }).pairedPeerKey === "string" &&
          Boolean((tp as { pairedPeerKey: string }).pairedPeerKey) &&
          "targetRoomId" in tp &&
          normalizeRoomId((tp as { targetRoomId: string }).targetRoomId) ===
            normalizeRoomId(game.getRoomId());
        let destRoomId = normalizeRoomId(game.getRoomId());
        let destX = 0;
        let destZ = 0;
        if (!pending && "targetRoomId" in tp) {
          destRoomId = isBidirectionalPair
            ? "__THIS_ROOM_PAIR__"
            : tp.targetRoomId;
          destX = tp.targetX;
          destZ = tp.targetZ;
        }
        hud.showObjectEditPanel({
          x,
          z,
          teleporterEdit: {
            pending,
            y,
            isBidirectionalPair,
            destRoomId,
            destX,
            destZ,
            currentRoomId: normalizeRoomId(game.getRoomId()),
            roomOptions: teleporterDestinationRoomOptions(),
            colorRgb: resolveTeleporterPillarColorRgb(m),
            onRecolor: (colorRgb) => {
              sendSetObstacleProps(
                ws ?? socket,
                x,
                z,
                y,
                placedMetaToPanelObstacleProps(x, z, y, {
                  ...m,
                  colorRgb,
                })
              );
            },
            onOpenDestinationPicker: () => {
              void openTeleporterDestinationPickerForEdit(x, z, y, {
                pending,
                isBidirectionalPair,
                destRoomId,
                destX,
                destZ,
                currentRoomId: normalizeRoomId(game.getRoomId()),
              });
            },
          },
          onRemove: () => {
            feel.askedRemoval(x, z, y);
            sendRemoveObstacleAt(ws ?? socket, x, z, y);
            editingTile = null;
            hud.hideObjectEditPanel();
            game.clearSelectedBlock();
            syncBuildHud();
          },
          onMove: () => {
            if (!game.beginReposition(x, z, y)) return;
            editingTile = null;
            hud.hideObjectEditPanel();
            syncBuildHud();
          },
          onClose: () => {
            editingTile = null;
            hud.hideObjectEditPanel();
            game.clearSelectedBlock();
            syncBuildHud();
          },
        });
        hud.onTeleporterSetClick(() => {
          void openTeleporterDestinationPickerForEdit(x, z, y, {
            pending,
            isBidirectionalPair,
            destRoomId,
            destX,
            destZ,
            currentRoomId: normalizeRoomId(game.getRoomId()),
          });
        });
        syncBuildHud();
        return;
      }

      const gateWire = m.gate ? normalizeClientGate(m.gate) : null;
      hud.showObjectEditPanel({
        x,
        z,
        y,
        passable: m.passable,
        half: m.half,
        quarter: m.quarter,
        hex: m.hex,
        pyramid: m.pyramid,
        pyramidBaseScale: m.pyramidBaseScale ?? 1,
        hexRadiusScale: m.hexRadiusScale ?? 1,
    sphereRadiusScale: m.sphereRadiusScale ?? 1,
        sphere: m.sphere,
        ramp: m.ramp,
        rampDir: m.rampDir,
        ...cubeRotationForPlainCube(
          {
            hex: m.hex,
            pyramid: m.pyramid,
            sphere: m.sphere,
            ramp: m.ramp,
          },
          m
        ),
        colorRgb: m.colorRgb ?? resolveBlockColorRgb(m),
        locked: m.locked || false,
        isAdmin: isAdmin(selfAddress),
        ...(m.claimable
          ? { claimable: true, active: m.active !== false }
          : {}),
        ...(m.unlockPad && isAdmin(selfAddress)
          ? {
              unlockPad: {
                amountLuna: String(m.unlockPad.amountLuna ?? ""),
                recipient: String(m.unlockPad.recipient ?? ""),
                buttonLabel: String(m.unlockPad.buttonLabel ?? "Unlock"),
                proofMode:
                  m.unlockPad.proofMode === "optimistic"
                    ? ("optimistic" as const)
                    : ("payment_intent" as const),
                instanceId: String(m.unlockPad.instanceId ?? ""),
              },
              onUnlockPadConfigChange: (cfg: {
                amountLuna: string;
                recipient: string;
                buttonLabel: string;
                proofMode: "optimistic" | "payment_intent";
              }) => {
                sendSetUnlockPadConfig(ws ?? socket, x, z, y, cfg);
              },
            }
          : {}),
        ...(gateWire
          ? {
              gate: {
                adminAddress: gateWire.adminAddress,
                authorizedAddresses: [...gateWire.authorizedAddresses],
                exitX: gateWire.exitX,
                exitZ: gateWire.exitZ,
              },
              gateExitDir: gateExitDirFromNeighbor(x, z, gateWire),
              ...(isGateAclAdmin(selfAddress, m.gate) || isAdmin(selfAddress)
                ? {
                    onEditGateAcl: () => {
                      hud.showGateAclEditor({
                        x,
                        z,
                        y,
                        adminAddress: gateWire.adminAddress,
                        addresses: [...gateWire.authorizedAddresses],
                        players: lastPlayers.filter(
                          (p) =>
                            !remotePlayerIsNpc(p.address, p.displayName)
                        ),
                        onSave: (next) => {
                          sendSetGateAuthorizedAddresses(
                            ws ?? socket,
                            x,
                            z,
                            y,
                            next
                          );
                        },
                      });
                    },
                  }
                : {}),
            }
          : {}),
        onPropsChange: (p) => {
          const body = obstaclePropsBody(x, z, y, p);
          const plain = plainBlockAt(x, z, y) && !p.locked && !p.claimable;
          doEdit({
            body,
            tiles: [{ x, z }],
            key: `props ${blockKey(x, z, y)}`,
            shows: plain
              ? { add: [{ ...body, claimable: undefined, active: undefined }], remove: [] }
              : undefined,
          });
        },
        onRemove: () => {
          editingTile = null;
          removeBlockAt(x, z, y);
          closePanelOfRemoved();
        },
        onMove: () => {
          if (!game.beginReposition(x, z, y)) return;
          editingTile = null;
          hud.hideObjectEditPanel();
          syncBuildHud();
        },
        onClose: () => {
          editingTile = null;
          hud.hideObjectEditPanel();
          game.clearSelectedBlock();
          syncBuildHud();
        },
      });
      syncBuildHud();
    }
    game.setObstacleSelectHandler(handleObstacleSelect);
    obstacleSelectAt = handleObstacleSelect;
    game.setAttentionMarkerSelectHandler((x, z) => {
      const m = game.getAttentionMarkerAt(x, z);
      if (!m) return;
      editingTile = { x, z, y: 0 };
      hud.setAttentionMarkerHoverHeight(m.hoverHeight);
      hud.setAttentionMarkerSizePercent(m.sizePercent ?? 100);
      hud.showObjectEditPanel({
        x,
        z,
        attentionMarkerSelection: {
          hoverHeight: m.hoverHeight,
          sizePercent: m.sizePercent ?? 100,
          colorRgb: m.colorRgb,
          onMove: () => {
            hud.hideObjectEditPanel();
            editingTile = null;
            game.beginAttentionMarkerReposition(x, z);
            syncBuildHud();
          },
          onRemove: () => {
            sendRemoveAttentionMarker(ws ?? socket, x, z);
            editingTile = null;
            hud.hideObjectEditPanel();
            game.clearSelectedAttentionMarker();
            syncBuildHud();
          },
          onClose: () => {
            editingTile = null;
            hud.hideObjectEditPanel();
            game.clearSelectedAttentionMarker();
            syncBuildHud();
          },
        },
      });
      syncBuildHud();
    });
  };

  function isExitPortalTile(meta: {
    passable: boolean;
    quarter: boolean;
    hex: boolean;
    colorRgb: number;
    locked?: boolean;
    teleporter?: unknown;
  } | null): boolean {
    return Boolean(
      meta &&
        meta.passable &&
        meta.quarter &&
        meta.hex &&
        resolveBlockColorRgb(meta) === BLOCK_COLOR_EXIT_PORTAL_RGB &&
        meta.locked &&
        !meta.teleporter
    );
  }

  function formatBillboardPortalLabel(visitName: string): string {
    const n = visitName.trim() || "link";
    const full = `Visit ${n}`;
    if (full.length <= 40) return full;
    const short = n.length > 27 ? `${n.slice(0, 27)}…` : n;
    return `Visit ${short}`;
  }

  /** Alt held on the last pointerdown: Alt-click a block in build mode copies its style. */
  let buildPointerAltHeld = false;
  window.addEventListener(
    "pointerdown",
    (e) => {
      buildPointerAltHeld = e.altKey;
    },
    true
  );

  /**
   * Build hotbar "copy style": Alt-click (eyedropper) a plain block to make its shape,
   * size, rotation and color the next block to place. Special objects are left alone.
   */
  function copyBlockStyleFromTile(x: number, z: number, y: number): boolean {
    if (!game.getBuildMode() || hud.isObjectPrefabToolActive()) return false;
    const meta = game.getPlacedAt(x, z, y);
    if (
      !meta ||
      meta.teleporter ||
      meta.gate ||
      meta.unlockPad ||
      meta.signboardId ||
      meta.saleDisplayId ||
      meta.die ||
      game.getSelectedBillboardId()
    ) {
      return false;
    }
    game.clearSelectedBlock();
    editingTile = null;
    hud.hideObjectEditPanel();
    hud.selectBuildDockCategory("terrain");
    game.setPlacementBlockStyle({
      half: meta.half,
      quarter: meta.quarter,
      hex: meta.hex,
      pyramid: meta.pyramid,
      sphere: meta.sphere,
      ramp: meta.ramp,
      rampDir: meta.rampDir,
      ...(meta.pyramidBaseScale !== undefined
        ? { pyramidBaseScale: meta.pyramidBaseScale }
        : {}),
      ...(meta.hexRadiusScale !== undefined
        ? { hexRadiusScale: meta.hexRadiusScale }
        : {}),
      ...(meta.sphereRadiusScale !== undefined
        ? { sphereRadiusScale: meta.sphereRadiusScale }
        : {}),
      cubeRotX: meta.cubeRotX ?? 0,
      cubeRotY: meta.cubeRotY ?? 0,
      cubeRotZ: meta.cubeRotZ ?? 0,
      colorRgb: meta.colorRgb,
    });
    syncBuildHud();
    hud.refreshBuildDockToolStrip();
    return true;
  }

  /** Anchors the build hotbar's selection toolbar above the selected object. */
  /** Keeps the sign speech bubble just above its sign while the camera or player moves. */
  function syncSignBubbleAnchor(): void {
    const tile = hud.getSignBubbleTile();
    if (!tile) return;
    hud.setSignBubbleAnchor(game.getTileViewportPosition(tile.x, tile.z, 0.42));
  }

  function syncBuildSelectionAnchor(): void {
    if (!game.getBuildMode() || !editingTile || !hud.isObjectSelectionActive()) {
      hud.setBuildSelectionAnchor(null);
      return;
    }
    const { x, z } = editingTile;
    const onTop = hud.isBuildOnTopShown();
    if (onTop) hud.setBuildOnTopEnabled(game.openLevelOnTopOf(x, z) !== null);
    // With Build on top, above the highest block there can be: the button stays under the finger.
    const level = onTop ? MAX_BLOCK_STACK_LEVEL : editingTile.y;
    hud.setBuildSelectionAnchor(
      game.getTileViewportPosition(x, z, 1.15 + level * BLOCK_SIZE)
    );
  }

  async function openTeleporterDestinationPickerForEdit(
    srcX: number,
    srcZ: number,
    srcY: number,
    ctx: {
      pending: boolean;
      isBidirectionalPair: boolean;
      destRoomId: string;
      destX: number;
      destZ: number;
      currentRoomId: string;
    }
  ): Promise<void> {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    const { openTeleporterDestinationPicker, TELEPORTER_PAIR_ROOM_VALUE } =
      await import("./ui/teleporterDestPreview.js");
    const { resolveApiBaseUrl } = await import("./net/apiBase.js");
    let initialRoomId = ctx.destRoomId;
    if (ctx.pending || ctx.isBidirectionalPair) {
      initialRoomId = TELEPORTER_PAIR_ROOM_VALUE;
    }
    const result = await openTeleporterDestinationPicker({
      rooms: teleporterDestinationRoomOptions(),
      hubRoomId: HUB_ROOM_ID,
      currentRoomId: ctx.currentRoomId,
      initialRoomId,
      // Not set yet, or unknown: no tile is picked, so nothing far away can be confirmed by accident.
      initialX: ctx.pending || !ctx.destRoomId ? NaN : ctx.destX,
      initialZ: ctx.pending || !ctx.destRoomId ? NaN : ctx.destZ,
      source: { x: srcX, z: srcZ },
      lockToPairOnly: ctx.isBidirectionalPair,
      token,
      apiBase: resolveApiBaseUrl(),
    });
    if (!result.ok) return;
    const dx = Math.floor(result.x);
    const dz = Math.floor(result.z);
    if (result.roomId === TELEPORTER_PAIR_ROOM_VALUE) {
      sendPlaceTeleporterBidirectionalPair(ws, srcX, srcZ, srcY, dx, dz);
      return;
    }
    const rid = normalizeRoomId(result.roomId);
    if (rid === HUB_ROOM_ID) {
      sendConfigureTeleporter(ws, srcX, srcZ, srcY, HUB_ROOM_ID, 0, 0);
      return;
    }
    sendConfigureTeleporter(ws, srcX, srcZ, srcY, rid, dx, dz);
  }

  function clampPortalPillPosition(x: number, y: number): { x: number; y: number } {
    const host = document.querySelector(".letterbox") as HTMLElement | null;
    const w = host?.clientWidth ?? 800;
    const h = host?.clientHeight ?? 600;
    const m = 56;
    return {
      x: Math.max(m, Math.min(w - m, x)),
      y: Math.max(m, Math.min(h - m, y)),
    };
  }

  /** They have been elsewhere in this room, so standing in the gateway now is their own doing. */
  let beforeGateway = false;
  function syncPortalEnterButton(): void {
    const unlockPad = game.getAdjacentLockedUnlockPad();
    const standingDoor = game.getStandingDoor();
    if (game.isRoomChangePending() || game.isRoomWarping()) {
      // On the way: the button would act on the tile we land on.
      portalAction = null;
      if (portalEnterVisible) {
        portalEnterVisible = false;
        hud.setPortalEnterVisible(false);
      }
      return;
    }
    const lockPortals = tagRoomLocked();
    if (standingDoor && !lockPortals) {
      const anchor = game.getSelfScreenPosition(1.15);
      if (anchor) {
        hud.setPortalEnterScreenPosition(anchor.x, anchor.y);
      }
      portalAction = { kind: "door" };
      // Whoever walks into the gateway wants to go through it: they are asked at once, and by the button after that.
      if (arcadeGuest && beforeGateway) signIn.open({ through: true });
      beforeGateway = false;
      hud.setPortalEnterLabel(
        arcadeGuest ? t(inPost() ? "guest.gateway" : "guest.signIn") : portalLabel({
          hereRoomId: game.getRoomId(),
          targetRoomId: standingDoor.targetRoomId,
          rooms: knownRooms,
        })
      );
      if (!portalEnterVisible) {
        portalEnterVisible = true;
        hud.setPortalEnterVisible(true);
      }
      return;
    }
    beforeGateway = !standingDoor && game.getSelfPosition() !== null;
    const offerTutorialUnlock = shouldOfferTutorialUnlockGate(tutorialWelcome);
    if (
      unlockPad &&
      (offerTutorialUnlock || unlockPad.proofMode === "payment_intent")
    ) {
      const raw = game.getTileScreenPosition(unlockPad.x, unlockPad.z);
      if (raw) {
        const clamped = clampPortalPillPosition(raw.x, raw.y - 36);
        hud.setPortalEnterScreenPosition(clamped.x, clamped.y);
      }
      portalAction = {
        kind: "unlock-pad",
        instanceId: unlockPad.instanceId,
        proofMode: unlockPad.proofMode,
      };
      hud.setPortalEnterLabel(unlockPad.buttonLabel || TUTORIAL_UNLOCK_GATE_LABEL);
      if (!portalEnterVisible) {
        portalEnterVisible = true;
        hud.setPortalEnterVisible(true);
      }
      return;
    }
    if (offerTutorialUnlock) {
      const gate =
        game.getStandingTutorialGateApproach() ?? game.getAdjacentGate();
      if (gate) {
        const raw =
          game.getTileScreenPosition(gate.x, gate.z) ??
          game.getSelfScreenPosition(1.15);
        if (raw) {
          const clamped = clampPortalPillPosition(raw.x, raw.y - 36);
          hud.setPortalEnterScreenPosition(clamped.x, clamped.y);
        }
        portalAction = { kind: "tutorial-unlock-gate" };
        hud.setPortalEnterLabel(TUTORIAL_UNLOCK_GATE_LABEL);
        if (!portalEnterVisible) {
          portalEnterVisible = true;
          hud.setPortalEnterVisible(true);
        }
        return;
      }
    }
    const anchor = game.getSelfScreenPosition(1.15);
    if (anchor) {
      hud.setPortalEnterScreenPosition(anchor.x, anchor.y);
    }
    if (wilds.overspace.canLeave() && !lockPortals) {
      portalAction = { kind: "overspace" };
      hud.setPortalEnterLabel(t("wilds.over.leave"));
      if (!portalEnterVisible) {
        portalEnterVisible = true;
        hud.setPortalEnterVisible(true);
      }
      return;
    }
    const standingTp = game.getStandingTeleporter();
    if (standingTp && !lockPortals) {
      portalAction = { kind: "teleporter" };
      hud.setPortalEnterLabel(
        portalLabel({
          hereRoomId: game.getRoomId(),
          targetRoomId: standingTp.targetRoomId,
          rooms: knownRooms,
          savedName: standingTp.targetRoomDisplayName,
        })
      );
      if (!portalEnterVisible) {
        portalEnterVisible = true;
        hud.setPortalEnterVisible(true);
      }
      return;
    }
    if (!streamMode) {
      const standingSale = game.getStandingSaleDisplayBuyOffer();
      if (standingSale) {
        portalAction = { kind: "sale-display", id: standingSale.id };
        hud.setPortalEnterLabel("Buy");
        if (!portalEnterVisible) {
          portalEnterVisible = true;
          hud.setPortalEnterVisible(true);
        }
        return;
      }
    }
    if (WORLDCUP_ENABLED_CLIENT && !lockPortals) {
      const standingPortal = game.getStandingSpectatePortal();
      if (standingPortal) {
        portalAction = {
          kind: "spectate",
          matchId: standingPortal.matchId,
          full: standingPortal.full,
        };
        hud.setPortalEnterLabel(standingPortal.full ? "Stands full" : "Watch");
        if (!portalEnterVisible) {
          portalEnterVisible = true;
          hud.setPortalEnterVisible(true);
        }
        return;
      }
    }
    const banner = streamMode || lockPortals || game.getBuildMode() || gateway.isNear() ? null : communityGames.banner();
    if (banner) {
      portalAction = { kind: "game-banner", id: banner.id };
      const [head, feet] = [game.getSelfScreenPosition(1.15), game.getSelfScreenPosition(0)];
      if (head && feet) {
        // The picture stays free: below the name of the player when the banner is above them.
        const at = banner.above ? { x: feet.x, y: feet.y + 86 } : head;
        const clamped = clampPortalPillPosition(at.x, at.y);
        hud.setPortalEnterScreenPosition(clamped.x, clamped.y);
      }
      hud.setPortalEnterLabel(t("games.play"));
      if (!portalEnterVisible) {
        portalEnterVisible = true;
        hud.setPortalEnterVisible(true);
      }
      return;
    }
    if (!streamMode && game.isStandingAtPatronsBoard()) {
      portalAction = { kind: "patrons-board" };
      hud.setPortalEnterLabel(t("patrons.see"));
      if (!portalEnterVisible) {
        portalEnterVisible = true;
        hud.setPortalEnterVisible(true);
      }
      return;
    }
    const inCanvas = normalizeRoomId(game.getRoomId()) === CANVAS_ROOM_ID;
    if (!inCanvas) {
      const visit = game.getStandingBillboardVisitOffer();
      if (visit) {
        portalAction = {
          kind: "billboard",
          billboardId: visit.billboardId,
          campaignId: visit.campaignId,
          visitUrl: visit.visitUrl,
          visitName: visit.visitName,
          miniappTargetUrl: visit.miniappTargetUrl,
        };
        hud.setPortalEnterLabel(formatBillboardPortalLabel(visit.visitName));
        if (!portalEnterVisible) {
          portalEnterVisible = true;
          hud.setPortalEnterVisible(true);
        }
        return;
      }
      portalAction = null;
      hud.setPortalEnterLabel("Enter");
      if (portalEnterVisible) {
        portalEnterVisible = false;
        hud.setPortalEnterVisible(false);
      }
      return;
    }
    const pos = game.getSelfPosition();
    if (!pos) {
      portalAction = null;
      hud.setPortalEnterLabel("Enter");
      if (portalEnterVisible) {
        portalEnterVisible = false;
        hud.setPortalEnterVisible(false);
      }
      return;
    }
    const tile = snapFloorTile(pos.x, pos.z);
    const show =
      !lockPortals && isExitPortalTile(game.getPlacedAt(tile.x, tile.y));
    portalAction = show ? { kind: "canvas-exit" } : null;
    hud.setPortalEnterLabel("Enter");
    if (show !== portalEnterVisible) {
      portalEnterVisible = show;
      hud.setPortalEnterVisible(show);
    }
  }

  const isMatchPitchChange = (roomId: string): boolean =>
    [game.getRoomId(), roomId].some((id) => worldcupIsMatchPitchRoomId(normalizeRoomId(id)));

  /** The whole window is covered while the room changes: into and out of the Overspace, or the world of a game. */
  const windowCovered = (): boolean => wilds.veil.isUp() || communityGames.covers() || !!connected?.covers();

  /** How long the portal has to have been open before this room shows (0 without a portal). */
  const portalMinMsFor = (roomId: string): number =>
    portalSkipsMin ||
    isMatchPitchChange(roomId) ||
    !game.isRoomChangePending() ||
    prefersReducedMotion()
      ? 0
      : PORTAL_MIN_MS;

  /**
   * Messages from the next room, kept back while the portal has only just opened, so the room
   * we are in stays whole and alive (snow, lights, players) for that time. Null when not holding.
   */
  type HeldMessage = { gen: number; msg: ServerMessage };
  let heldMessages: HeldMessage[] | null = null;
  const passHeldMessages = (): void => {
    const held = heldMessages ?? [];
    heldMessages = null;
    for (const h of held) {
      // One of them can be a welcome that keeps the others back in its turn.
      if (heldMessages) (heldMessages as HeldMessage[]).push(h);
      else if (!disposed && h.gen === connectGen) void handleServerMessage(h.msg);
    }
  };
  const receiveServerMessage = (msg: ServerMessage, gen: number): void => {
    if (heldMessages) {
      if (msg.type === "welcome") clearWelcomeDeadlineTimer();
      heldMessages.push({ gen, msg });
      return;
    }
    if (msg.type === "welcome" && !address.startsWith("guest:")) rememberAccountName(address, msg.self.displayName);
    if (msg.type === "welcome") {
      // Moved by the server (a waystone): open the portal now.
      if (
        inRoom &&
        !streamMode &&
        !windowCovered() &&
        !isMatchPitchChange(msg.roomId) &&
        !game.isRoomChangePending() &&
        normalizeRoomId(game.getRoomId()) !== normalizeRoomId(msg.roomId)
      ) {
        portalOpenedAt = performance.now();
        // Behind the world of a game nobody sees it.
        portalSkipsMin = connected?.hidesRoom() ?? false;
        game.setRoomChangePending(true);
      }
      // Behind a cover the room changes once nothing can be seen.
      const waitMs = windowCovered()
        ? Math.max(wilds.veil.msUntilClosed(), communityGames.msUntilCovered())
        : portalMinMsFor(msg.roomId) - PORTAL_BUILD_MS - (performance.now() - portalOpenedAt);
      if (waitMs > 0) {
        clearWelcomeDeadlineTimer();
        heldMessages = [{ gen, msg }];
        setTimeout(passHeldMessages, waitMs);
        return;
      }
    }
    void handleServerMessage(msg);
  };

  /** What only moves or changes something in the picture of the room. Not of one that was left aside. */
  const IN_ROOM_PICTURE: ReadonlySet<string> = new Set<ServerMessage["type"]>([
    "moveOrder", "moveAck", "moveAbort", "poseHeartbeat", "roomJoinSpawn", "cosmeticDeployed", "signboards",
    "attentionMarkers", "saleDisplays", "billboards", "voxelTextDelta", "extraFloorDelta", "ballState", "goalieState",
  ]);

  const handleServerMessage = async (msg: ServerMessage): Promise<void> => {
    if (game.isLeftAside() && IN_ROOM_PICTURE.has(msg.type)) return;
    if (connected && msg.type === "friendsState") hud.setFriendRequests(msg.incoming.length);
    if (msg.type !== "welcome") connected?.receive(msg);
    if (isWildsServerMsg(msg)) {
      wilds.handleMessage(msg);
      return;
    }
    if (isLandServerMsg(msg)) {
      land.handleMessage(msg);
      return;
    }
    if (isGoldServerMsg(msg)) {
      goldRoom.handleMessage(msg);
      return;
    }
    if (msg.type === "membershipChanged") {
      // Shop prices are other ones now.
      invalidateWardrobeCache();
      if (msg.paid) void membership.changed();
      else void membership.refresh();
      return;
    }
    if (msg.type === "cosmeticUnlockGranted") {
      // The server confirmed a paid unlock (maybe after the checkout was closed or the page
      // reloaded): refresh the Wardrobe, let an open checkout finish, otherwise say so here.
      invalidateWardrobeCache();
      window.dispatchEvent(
        new CustomEvent<CosmeticGrantedDetail>(COSMETIC_GRANTED_EVENT, {
          detail: {
            cosmeticSku: msg.cosmeticSku,
            displayName: msg.displayName,
            presetId: msg.presetId,
          },
        })
      );
      if (!isShaperCheckoutOpenFor(msg.cosmeticSku)) {
        hud.showBriefToast(`✦ Unlocked: ${msg.displayName}. It's in your Wardrobe.`);
      }
      return;
    }
    if (msg.type === "achievementUnlocked") {
      achievementsChanged((known) => ({ ...known, ...withUnlock(known, msg) }));
      if (msg.rewardSku) invalidateWardrobeCache();
      feel.whenQuiet(() => {
        hud.showAchievementUnlock({
          achievementId: msg.achievementId,
          title: msg.title,
          description: msg.description,
          points: msg.points,
          rewardDisplayName: msg.rewardDisplayName,
          totalPoints: msg.totalPoints,
        });
        sound.achievement();
      });
      if (msg.achievementId === TELESCOPE_ACHIEVEMENT_ID) {
        game.setTelescopeUnlocked(true);
        hud.setTelescopeUnlocked(true);
      }
      return;
    }
    if (msg.type === "achievementCelebration") {
      const own = msg.address === selfAddress;
      const show = (): void => {
        if (!elsewhere) game.showAchievementCelebration(msg.address);
        else if (own) onReturn.push(show);
      };
      if (own) feel.whenQuiet(show);
      else show();
      return;
    }
    if (msg.type === "forumActivity") {
      hud.onForumActivity(msg);
      return;
    }
    if (msg.type === "headerAnnouncement") {
      announceInHeaderMarquee({
        id: msg.id,
        text: msg.text,
        remainingMs: msg.durationMs,
      });
      return;
    }
    if (msg.type === "serverNotice") {
      if (msg.kind === "restart_pending") {
        hud.setServerRestartPendingNotice({
          etaSeconds: msg.etaSeconds,
          message: msg.message,
          seq: msg.seq,
        });
      }
      return;
    }
    if (msg.type === "holidayState") {
      holiday.show(msg.holiday);
      return;
    }
    if (msg.type === "dayNightState") {
      dayNight.show(msg.dayNight);
      sound.skyChanged(msg.dayNight);
      return;
    }
    if (msg.type === "wave") {
      const name = lastPlayers.find((p) => p.address === msg.fromAddress)?.displayName ?? walletDisplayName(msg.fromAddress);
      const forMe = msg.toAddress === selfAddress;
      game.showChatBubble(msg.fromAddress, WAVE_EMOJI, name);
      feel.waved(msg.fromAddress, msg.back ? (msg.toAddress ?? null) : null);
      if (forMe && !msg.back) waveCards.add(msg.fromAddress, name, performance.now());
      else if (msg.fromAddress === selfAddress && msg.toAddress) waveCards.take(msg.toAddress);
      return;
    }
    if (msg.type === "roomLiked") {
      // The rooms list covers the room, also for whoever gave the like in it.
      if (roomsModal.hidden) feel.roomLiked(msg.x, msg.z);
      else likeBehindList = msg;
      return;
    }
    if (msg.type === "mineBurst") {
      miningFx.play(msg, msg.minerAddress);
      return;
    }
    if (msg.type === "shopAccess") {
      applySessionShopAccess({
        shopOpen: msg.shopOpen,
        shaperReachable: msg.shaperReachable,
      });
      hud.notifyShopAccessChanged();
      return;
    }
    if (msg.type === "clientPong") {
      const t0 = perfPingSentAt.get(msg.id);
      if (t0 !== undefined) {
        perfPingSentAt.delete(msg.id);
        const rttMs = performance.now() - t0;
        hud.setPerfHudLatencyMs(rttMs);
        hud.pushLatencySample(rttMs);
        playTrace.noteRtt(rttMs);
      }
      return;
    }
    if (msg.type === "joinRoomFailed") {
      hideLoadingOverlay();
      const followFailed = pendingFollow;
      pendingFollow = false;
      if (msg.reason === "tag_round") {
        noticeTagRoomLocked();
        pendingProfileJoinRoomId = null;
        pendingModalJoinRoomId = null;
        roomsJoinSubmitBtn.disabled = false;
        return;
      }
      // We are in that room already: they came here meanwhile, or its code was typed.
      if (msg.reason === "same_room") {
        if (pendingModalJoinRoomId) closeRoomsModal();
        return;
      }
      if (msg.reason === "visit_limit") {
        membership.visitLimit();
        return;
      }
      if (followFailed) {
        hud.showBriefToast(t("online.cantJoin"));
        return;
      }
      if (
        pendingProfileJoinRoomId &&
        joinCodeMatchesRoom(pendingProfileJoinRoomId, msg.roomId)
      ) {
        pendingProfileJoinRoomId = null;
        hud.appendChat("System", "Room not found.");
      }
      if (
        pendingModalJoinRoomId &&
        joinCodeMatchesRoom(pendingModalJoinRoomId, msg.roomId)
      ) {
        pendingModalJoinRoomId = null;
        roomsJoinSubmitBtn.disabled = false;
        showRoomsJoinStatus("Room not found");
      }
      return;
    }
    if (msg.type === "shaperReturnFailed") {
      hideLoadingOverlay();
      hud.appendChat("System", "Could not leave The Shaper right now.");
      return;
    }
    if (msg.type === "roomJoinSpawn") {
      const nr = normalizeRoomId(msg.roomId);
      if (nr === normalizeRoomId(game.getRoomId())) {
        game.setRoomJoinSpawnFromWelcome({
          x: msg.x,
          z: msg.z,
          customized: msg.customized,
        });
      }
      return;
    }
    if (msg.type === "roomDeployablesAllowed") {
      if (normalizeRoomId(msg.roomId) === normalizeRoomId(game.getRoomId())) {
        welcomeRoomDeployablesAllowed = msg.allowed;
        hud.usableBag.setRoomAllowsUse(msg.allowed);
        hud.setRoomDeployablesAllowedUi(
          welcomeAllowRoomDeployablesEdit,
          msg.allowed
        );
      }
      return;
    }
    if (msg.type === "cosmeticDeployed") {
      game.showCosmeticDeployed(msg.presetId, msg.x, msg.z, msg.expiresAt);
      if (
        msg.cooldownEndsAt !== undefined &&
        compactWallet(msg.by) === compactWallet(selfAddress)
      ) {
        hud.usableBag.setCooldown(msg.cosmeticSku, msg.cooldownEndsAt);
      }
      return;
    }
    if (msg.type === "roomBackgroundHue") {
      const nr = normalizeRoomId(msg.roomId);
      if (nr === normalizeRoomId(game.getRoomId())) {
        game.setRoomSceneBackground({
          hueDeg: msg.hueDeg,
          neutral: msg.neutral,
        });
      }
      syncRoomSidePanels();
      return;
    }
    if (msg.type === "welcome") {
      clearWelcomeDeadlineTimer();
      playTrace.setOn(msg.playTrace === true && !streamMode);
      pendingFollow = false;
      const arrival = ++arrivalSeq;
      if (!streamMode && !msg.self.address.startsWith("guest:")) membership.start();
      wilds.onRoomWelcome(msg.roomId);
      /** The window is covered: change the room at once and open the view on the finished one. */
      const veiled = windowCovered();
      noteLandRoom(msg.roomId, msg.land === true);
      land.onRoomWelcome(msg.roomId);
      goldRoom.onRoomWelcome();
      canReturnToLastRoom = msg.canReturnToLastRoom === true;
      if (!isGameWorldRoomId(msg.roomId) && !isArcadeRoom(msg.roomId)) rememberLastSessionRoomId(msg.roomId);
      tutorialFeatureEnabled = msg.tutorialEnabled === true;
      if (msg.shopOpen !== undefined || msg.shaperReachable !== undefined) {
        applySessionShopAccess({
          shopOpen: msg.shopOpen,
          shaperReachable: msg.shaperReachable,
        });
        hud.notifyShopAccessChanged();
      }
      if (msg.tutorial) {
        tutorialWelcome = msg.tutorial;
        tutorialSocialSuppressed = tutorialSuppressesSocial(
          msg.tutorial,
          msg.roomId
        );
        hud.setChatHiddenForTutorial(tutorialSocialSuppressed);
        hud.setFinishTutorialVisible(
          shouldShowFinishTutorialMenu(sessionNimiqPay, msg.tutorial)
        );
        if (
          msg.tutorial.lessonMode &&
          normalizeRoomId(msg.roomId) === TUTORIAL_ROOM_ID &&
          opts?.freshSignIn
        ) {
          hud.showBriefToast("Signed in with your Nimiq wallet", {
            address: msg.self.address,
          });
        }
        syncTutorialMineHighlight();
        syncTutorialAttentionCue(msg.roomId);
        syncTutorialStepCoach(msg.roomId);
        syncTutorialResetMenu(msg.roomId);
        if (
          typeof msg.tutorial.session?.doorPaidAt === "number" ||
          typeof msg.tutorial.session?.gateUnstuckAt === "number"
        ) {
          game.markUnlockPadUnlocked("tutorial-path-unlock-pad-v1");
        }
      } else {
        tutorialWelcome = undefined;
        tutorialSocialSuppressed = false;
        hud.setChatHiddenForTutorial(false);
        hud.setFinishTutorialVisible(false);
        game.setTutorialMineHighlight(null);
        game.setTutorialAttentionCues([]);
        syncTutorialStepCoach(msg.roomId);
        syncTutorialResetMenu(msg.roomId);
      }
      const cameBack = autoReconnectActive || manualReconnectAttempt || waitingToRetry;
      const changedRoom =
        inRoom && normalizeRoomId(game.getRoomId()) !== normalizeRoomId(msg.roomId);
      if (cameBack) {
        stopAutoReconnect();
        hud.setStatus("");
      }
      quietRetries = 0;
      manualReconnectAttempt = false;
      /** Back in the room on screen: it stays up, with the view, the windows, the tools and the chat. */
      const stay =
        cameBack &&
        inRoom &&
        !changedRoom &&
        Date.now() - connectionLostAt < QUIET_RETURN_MS &&
        msg.self.address === selfAddress &&
        !curtain.isUp() &&
        !msg.mosquitoTag &&
        !lastMosquitoTag &&
        game.canStayInRoom(msg);
      /** The world of a game covers the window, and nobody sees its room: the one they came from waits as it is. */
      const aside = inRoom && veiled && !curtain.isUp() && isGameWorldRoomId(msg.roomId);
      /** Back from there, into the room that waited. */
      const returns = !aside && game.comeBackTo(msg) && veiled && !msg.mosquitoTag;
      const roomStays = stay || returns;
      /**
       * To and from there the hexagon moves over it all. So this work is spread over a few frames, and
       * whatever arrives meanwhile waits until the room is right.
       */
      const spread = aside || returns;
      let holding = false;
      let sliceStart = performance.now();
      /**
       * Only for a spread welcome. Any other has to get to its players without a single `await`: messages
       * kept back for the portal follow it in the same go, and it would undo what they changed.
       */
      const nextSlice = async (): Promise<void> => {
        if (performance.now() - sliceStart < WELCOME_SLICE_MS) return;
        await Promise.race([waitForPaintFrames(1), new Promise((resolve) => setTimeout(resolve, 100))]);
        sliceStart = performance.now();
      };
      const passHeld = (): void => {
        if (!holding) return;
        holding = false;
        passHeldMessages();
      };
      if (cameBack) playTrace.newVisit();
      if (cameBack && !stay) resetRoomForms();
      const welcomeDenied =
        typeof msg.blockClaimDeniedReason === "string"
          ? msg.blockClaimDeniedReason.trim()
          : "";
      selfBlockClaimDeniedReason =
        welcomeDenied && isBlockClaimDenialReason(welcomeDenied)
          ? welcomeDenied
          : null;
      if (typeof msg.turnstileSiteKey === "string" && msg.turnstileSiteKey.trim()) {
        hud.setMiningChallengeSiteKey(msg.turnstileSiteKey.trim());
      }
      // worldcup: any room change clears a stale post-goal movement freeze.
      game.setWorldcupMoveLocked(false);
      if (movementWatchWanted && ws && ws.readyState === WebSocket.OPEN) {
        game.setMovementWatchEnabled(true);
        sendMovementWatch(ws, true);
      }
      if (
        adminInvisibleWanted &&
        isAdmin(address) &&
        ws &&
        ws.readyState === WebSocket.OPEN
      ) {
        sendAdminInvisible(ws, true);
      }
      if (pendingCreateRoomAwaiting) {
        closeRoomsModal();
      }

      const joinedViaModalJoin =
        pendingModalJoinRoomId !== null &&
        joinCodeMatchesRoom(pendingModalJoinRoomId, msg.roomId);
      const joinedViaProfileJoin =
        pendingProfileJoinRoomId !== null &&
        joinCodeMatchesRoom(pendingProfileJoinRoomId, msg.roomId);

      if (joinedViaModalJoin) {
        closeRoomsModal({ keepJoinPending: true });
      }

      try {
      if (spread) {
        holding = true;
        heldMessages = [];
      }
      if (!stay) {
        hud.resetRoomChatDom();
        shownLines.clear();
        hud.clearPresenceFeed();
      }
      hud.setReconnectOffer(false);
      hud.setFeedbackReportRoomId(msg.roomId);
      hud.setUnlockPadSettingsRoomId(msg.roomId);
      
      clearRoomChangeGiveUp();
      const matchPitchChange = isMatchPitchChange(msg.roomId);
      const portalMinMs = portalMinMsFor(msg.roomId);
      inRoom = true;
      if (aside) game.leaveAside(msg.roomId);
      else if (roomStays) game.stayInRoom();
      else {
        game.applyRoomFromWelcome({
          roomId: msg.roomId,
          roomBounds: msg.roomBounds,
          doors: msg.doors,
          placeRadiusBlocks: Number.isFinite(msg.placeRadiusBlocks)
            ? msg.placeRadiusBlocks
            : 5,
          // A Match Pitch swings the camera round to its own view: nothing to line up with.
          warp: veiled ? undefined : matchPitchChange ? "sky" : "room",
          floorFollows: true,
        });
        roomMinimap.setRoom(msg.roomId, { hold: game.isRoomWarping() });
      }
      if (!aside) {
        requestAnimationFrame(() => {
          game.resize();
        });
        game.setRoomSceneBackground({
          hueDeg: msg.roomBackgroundHueDeg,
          neutral: msg.roomBackgroundNeutral,
        });
        holiday.show(msg.holiday);
        // The sky changes with the room, not while the old one is still up.
        if (!game.isRoomWarping()) dayNight.show(msg.dayNight);
      }
      miningFx.clear();
      if (!aside && !roomStays) game.setSelf(msg.self.address, msg.self.displayName);
      selfAddress = msg.self.address;
      connected?.receive(msg);
      syncGuestToolbarMode();
      hud.setBrandLinksPlayerDisplayName(msg.self.displayName);

      // worldcup: track room + self Challenge flag for the donut toggle; the Match HUD only
      // belongs inside a Match Pitch, so hide it whenever we land anywhere else.
      worldcupCurrentRoomId = normalizeRoomId(msg.roomId);
      worldcupSelfChallengeOpen = !!msg.self.challengeOpen;
      // Shaper chrome (in-world "Leave the Shaper" button + Player Menu entry) only inside it.
      hud.setInShaper(isCosmeticShopRoomId(msg.roomId));
      if (!isCosmeticShopRoomId(msg.roomId)) {
        clearShaperReturnTarget();
      }
      if (isInviteLobbyRoomId(worldcupCurrentRoomId)) {
        directInviteActive = true;
        // The share button persists across the play space; the panel itself follows the
        // incoming directInviteState (auto-open once, re-openable via the button).
        hud.setPlaySpaceShareVisible(true);
      } else {
        directInviteActive = false;
        directInviteLobby.hide();
        hud.setPlaySpaceShareVisible(false);
        lastDirectInviteState = null;
        directInviteAutoShownSlug = null;
      }
      // Any room change ends the pre-teleport countdown (we either landed on the pitch or left).
      worldcupMatchCountdown?.hide();
      // The countdown's scheduled "Entering the match..." loading screen has done its job (or is
      // moot) once a welcome lands; cancel it so a cancelled match can't strand a black screen.
      if (worldcupMatchEnterTimer !== null) {
        clearTimeout(worldcupMatchEnterTimer);
        worldcupMatchEnterTimer = null;
      }
      // A fresh room means we're no longer locked in the stands until a matchState says otherwise.
      worldcupSpectating = false;
      // Show the touch joystick only on the pitch (and not while spectating).
      updateWorldcupPitchControls();
      // worldcup: leaving a Match Pitch tears down the Match-only view (spectator framing, goal
      // arrow, participant set, and the 180-degree orientation). Inside a pitch, the matchState
      // handler sets these up; the welcome handler runs first so we only clear on the way out.
      if (!worldcupIsMatchPitchRoomId(worldcupCurrentRoomId)) {
        game.setWorldcupSpectatorView(false);
        game.setWorldcupAttackGoal(null);
        game.setWorldcupMatchParticipants(null, null);
        // Only after a match: any other room change keeps the direction the player was looking.
        if (worldcupAppliedMatchSide !== null) {
          game.setWorldcupMatchOrientation(null);
          worldcupAppliedMatchSide = null;
        }
      }
      if (
        worldcupMatchHud &&
        !worldcupIsMatchPitchRoomId(worldcupCurrentRoomId)
      ) {
        worldcupMatchHud.hide();
      }

      if (spread) await nextSlice();
      const selfKey = selfAddress.replace(/\s+/g, "").trim().toUpperCase();
      const backlog = Array.isArray(msg.chatBacklog) ? msg.chatBacklog : [];
      for (const line of backlog) {
        if (
          !line ||
          typeof line.from !== "string" ||
          typeof line.text !== "string" ||
          !shownLines.add(line)
        ) {
          continue;
        }
        const fromAddr =
          typeof line.fromAddress === "string" ? line.fromAddress : "";
        const fromKey = fromAddr.replace(/\s+/g, "").trim().toUpperCase();
        hud.appendChat(line.from, line.text, {
          fromAddress: fromAddr || undefined,
          profileIsSelf: !!fromKey && fromKey === selfKey,
          historical: !stay,
          skipSystemDedup: true,
        });
      }
      ownChat.entered(normalizeRoomId(msg.roomId), msg.lastChatSeq);
      // After a lost connection nobody answers any more: the room list that follows is right.
      openThumbs.clear();

      const isCanvas = normalizeRoomId(msg.roomId) === CANVAS_ROOM_ID;
      if (!isCanvas) {
        hud.setCanvasCountdown(null);
      }
      const zoomMin = game.getZoomBounds().min;
      if (isCanvas) {
        game.setZoomLocked(true, zoomMin);
      } else if (!aside) {
        game.setZoomLocked(false);
        const maxZoom = game.getZoomBounds().max;
        if (!roomStays) {
          // The Shaper is big: start close enough to read the stations; scroll out for the overview.
          game.setZoomFrustumSize(
            isCosmeticShopRoomId(msg.roomId) ? Math.min(maxZoom, SHAPER_ENTRY_ZOOM_FRUSTUM) : maxZoom
          );
        }
      }
      portalEnterVisible = false;
      portalAction = null;
      hud.setPortalEnterVisible(false);
      hud.setPortalEnterLabel("Enter");
      roomAllowPlaceBlocks = msg.allowPlaceBlocks !== false;
      roomAllowExtraFloor = msg.allowExtraFloor !== false;
      welcomeAllowRoomBackgroundHueEdit =
        msg.allowRoomBackgroundHueEdit === true;
      welcomeAllowRoomJoinSpawnEdit = msg.allowRoomJoinSpawnEdit === true;
      welcomeAllowRoomDeployablesEdit = msg.allowRoomDeployablesEdit === true;
      welcomeAllowNoWalkFloorPaint =
        msg.allowNoWalkFloorPaint === undefined
          ? roomAllowExtraFloor
          : msg.allowNoWalkFloorPaint === true;
      welcomeRoomDeployablesAllowed = msg.roomDeployablesAllowed !== false;
      welcomeAllowPublishDesign = msg.allowPublishDesign === true;
      prefabUi.setAllowPublish(welcomeAllowPublishDesign);
      void fetchPlaceableDesigns();
      if (!stay && hud.isObjectPrefabToolActive()) {
        syncObjectPrefabModes("prefab");
      }
      hud.setRoomEditCaps({
        allowPlaceBlocks: roomAllowPlaceBlocks,
        allowExtraFloor: roomAllowExtraFloor,
      });
      syncHudRoomBuildPerms();
      if (spread) await nextSlice();
      if (!aside) game.setRoomJoinSpawnFromWelcome(msg.roomJoinSpawn ?? null);
      hud.usableBag.setRoomAllowsUse(msg.roomDeployablesAllowed !== false);

      if (isCanvas || (!roomAllowPlaceBlocks)) {
        game.setBuildMode(false);
        hud.deactivateSignpostMode();
        hud.clearRoomEntrySpawnPickUi();
        game.setRoomEntrySpawnPickHandler(null);
      }
      if (isCanvas || !roomAllowExtraFloor) {
        game.setFloorExpandMode(false);
      }
      if (isCanvas || (!roomAllowPlaceBlocks)) {
        editingTile = null;
        hud.hideObjectEditPanel();
        game.clearSelectedBlock();
      }

      if (spread) await nextSlice();
      // Extra floor before obstacles so walkable quads sit earlier in the scene graph
      // than blocks on those tiles (avoids depth-tie flicker until blocks are rebuilt).
      // Build the room's floor and blocks hidden; they grow in together once every
      // block is built and the server data is in.
      if (!aside) {
        if (!roomStays) game.beginRoomBlockPhaseIn();
        game.applyWelcomeFloorPayload({
          extraFloorTiles: msg.extraFloorTiles,
          baseFloorColorTiles: msg.baseFloorColorTiles ?? [],
          removedBaseFloorTiles: msg.removedBaseFloorTiles ?? [],
          noWalkFloorTiles: msg.noWalkFloorTiles ?? [],
        });
        game.setObstacles(msg.obstacles);
        dieSigns.enterRoom(msg.obstacles);
      }
      serverAnswersEdits = msg.answersEdits === true;
      toldBuildingWaits = false;
      if (cameBack && !changedRoom && serverAnswersEdits) ownEdits.again(msg.undoSteps);
      else ownEdits.enter(msg.undoSteps);
      if (!aside) {
        game.setUnlockedPadInstanceIds(msg.unlockedPadInstanceIds ?? []);
        game.setSignboards(msg.signboards);
        game.setAttentionMarkers(msg.attentionMarkers ?? []);
        game.setSaleDisplays(msg.saleDisplays ?? []);
        game.setBillboards(msg.billboards ?? [], { keepIfSame: roomStays });
      }
      if (stay) {
        refreshEditedBlock();
        buildHudWorldSync.worldChanged();
      }
      if (spread) await nextSlice();
      if (!aside) {
        voxelTextEditor.enterRoom(msg.roomId, msg.voxelTexts ?? [], {
          managesAll: msg.managesVoxelText === true,
          ownLimit: msg.voxelTextOwnLimit ?? null,
        });
        // worldcup: render any balls present in this room
        game.applyWorldcupBalls(msg.balls ?? []);
      }
      syncTutorialAttentionCue(msg.roomId);
      sound.ballsHere(msg.balls ?? []);
      // Self country is sent in every room (not just the field) so the profile flag chip and
      // Flag Emote reflect it everywhere; the scoreboard handles its own field-only display.
      applySelfCountry(msg.worldcupSelfCountry ?? null);
      if (worldcupScoreboard) {
        const inField = msg.roomId === WORLDCUP_FIELD_ROOM_ID;
        worldcupScoreboard.setVisible(inField);
        if (inField) {
          worldcupScoreboard.setSelfCountry(msg.worldcupSelfCountry ?? null);
          worldcupScoreboard.setLeaderboard(msg.worldcupTopCountries ?? []);
          worldcupScoreboard.setPreviousWinner(
            msg.worldcupPrevWinnerCountry ?? null
          );
        }
      }
      // worldcup: the crowd waves the previous UTC day's champion flag.
      game.setWorldcupCrowdFlag(msg.worldcupPrevWinnerCountry ?? null);
      if (!aside) {
        // worldcup: live 1v1 spectate portals in this room.
        game.setWorldcupPortals(msg.worldcupPortals ?? []);
        game.setCosmeticGallery(msg.cosmeticGallery ?? null);
      }
      if (!msg.cosmeticGallery?.atelier) shaperVendor.close();
      lastPlayers = streamMode || msg.streamObserver
        ? [...msg.others]
        : [msg.self, ...msg.others];
      // Before the waits below, during which a newer number can arrive.
      const welcomeOnlineCount =
        typeof msg.onlinePlayerCount === "number" &&
        Number.isFinite(msg.onlinePlayerCount)
          ? msg.onlinePlayerCount
          : null;
      totalOnlinePlayers =
        welcomeOnlineCount !== null
          ? Math.max(0, Math.floor(welcomeOnlineCount))
          : roomRealPlayerCount(lastPlayers);
      applyMosquitoTag(msg.mosquitoTag ?? null);
      communityGames.welcome(msg.addons);
      waveCards.clear();
      likeBehindList = null;
      
      // Load canvas claims if present and wait for them to finish
      if (msg.canvasClaims) {
        await game.setCanvasClaims(msg.canvasClaims);
      }
      
      if (!aside) {
        game.syncState(lastPlayers);
        for (const order of msg.moveOrders ?? []) {
          game.applyMoveOrder(order);
        }
      }
      game.setServerAnswersClicks(msg.moveAck === true);
      if (cameBack && !aside) game.resumeWalk();
      refreshWorldcupCrowdRoster();
      syncReturnHomeButton();
      if (spread) await nextSlice();
      passHeld();
      await updateCanvasLeaderboard();
      syncPlayerCountHud();
      
      if (loadingBlackoutReveal) {
        await waitForPaintFrames(2);
      }
      await wilds.whenReady();
      const portalLeftMs = portalMinMs - (performance.now() - portalOpenedAt);
      if (portalMinMs > 0 && portalLeftMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, portalLeftMs));
      }
      const untilBuilt = async (): Promise<void> => {
        const until = performance.now() + FIRST_ROOM_BUILD_MS;
        while (!game.isRoomBuilt() && performance.now() < until && arrival === arrivalSeq) {
          await waitForPaintFrames(1);
        }
      };
      if (veiled && !curtain.isUp() && !aside) {
        await untilBuilt();
        if (arrival === arrivalSeq) {
          game.skipRoomBlockPhaseIn();
          dayNight.startWhole();
          await waitForPaintFrames(2);
        }
      }
      let glideTo: (() => SceneView | null) | undefined;
      if (curtain.isUp()) {
        await curtain.cardGone;
        await untilBuilt();
        if (arrival === arrivalSeq && !streamMode) {
          // The login screen fades straight into the room, so have all of it there: blocks and sky.
          game.skipRoomBlockPhaseIn();
          if (!game.isRoomWarping()) await dayNight.show(msg.dayNight);
          if (curtain.sky && curtain.shows(msg.roomId)) {
            // The player is looking at this room already: line the two pictures up.
            dayNight.continueFrom(curtain.sky);
            glideTo = () =>
              curtain.framed
                ? game.sceneView()
                : viewAcrossWindow(
                    game.sceneView(),
                    canvasHost.getBoundingClientRect(),
                    { width: window.innerWidth, height: window.innerHeight }
                  );
            if (curtain.turn) drawFaceTurn(game, curtain.turn, { who: selfAddress, arrives: true, onShown: () => sound.portalPop() });
          } else {
            dayNight.startWhole();
          }
          await waitForPaintFrames(2);
        }
      }
      if (arrival === arrivalSeq) {
        let shown = false;
        const show = (): void => {
          if (shown || arrival !== arrivalSeq) return;
          shown = true;
          if (game.isRoomWarping()) dayNight.show(msg.dayNight);
          sound.roomShown(msg.roomId, msg.dayNight);
          game.releaseRoomBlockPhaseIn();
          roomMinimap.show();
          wilds.onRoomShown();
          communityGames.roomShown(msg.roomId);
          connected?.roomShown(msg.roomId);
        };
        // Grow the room in as the first load's cover fades, or straight over the old room.
        await hideLoadingOverlay({ onFadeStart: show, glideTo });
        show();
        if (!updateSplashDone && !communityGames.covers() && !streamMode && !inviteLinkSlug && !selfAddress.startsWith("guest:")) {
          updateSplashDone = true;
          void hud.showUpdateSplash({
            newPlayer:
              opts?.newPlayer === true ||
              tutorialWelcome?.needsTutorial === true ||
              tutorialWelcome?.lessonMode === true,
            stillWanted: () => arrival === arrivalSeq,
          });
        }
      }
      // After the load veil has fully faded so the Exit cinematic is not spent under black.
      if (normalizeRoomId(msg.roomId) === CHAMBER_ROOM_ID) {
        flushTutorialHubWelcomeCinematic();
      }
      if (spread) await nextSlice();
      syncBuildHud();
      applyStreamPresentation();
      ensureNimWalletPollStarted();
      if (ws && ws.readyState === WebSocket.OPEN) {
        sendListRooms(ws);
        syncAwayPresenceToServer();
      }
      if (!disposed && arrival === arrivalSeq) {
        refreshInRoom();
        if (cameBack) refreshMoment("reconnect");
        else if (changedRoom) refreshMoment("roomChange");
      }
      } finally {
        passHeld();
        if (joinedViaModalJoin) {
          pendingModalJoinRoomId = null;
          roomsJoinSubmitBtn.disabled = false;
        }
        if (joinedViaProfileJoin) {
          pendingProfileJoinRoomId = null;
        }
      }
      return;
    }
    if (msg.type === "roomActionResult") {
      if (msg.action === "deleteRoom") {
        if (msg.ok) {
          roomsSelectedId = null;
          showRoomsStep("list");
          updateRoomsPreviewPane(null);
          if (ws && ws.readyState === WebSocket.OPEN) {
            sendListRooms(ws);
          }
        } else {
          roomsEditDeleteErr.textContent = msg.reason ?? "Could not delete room.";
          roomsEditDeleteErr.hidden = false;
        }
      } else if (msg.action === "restoreRoom" && !msg.ok && msg.reason) {
        hud.appendChat("System", msg.reason);
      }
      return;
    }
    if (msg.type === "roomCatalog") {
      knownRooms = msg.rooms
        .map((r) => {
          const id = String(r.id).trim().toLowerCase();
          const isBuiltin =
            typeof r.isBuiltin === "boolean"
              ? r.isBuiltin
              : id === HUB_ROOM_ID ||
                id === CHAMBER_ROOM_ID ||
                id === CANVAS_ROOM_ID ||
                id === PIXEL_ROOM_ID;
          return {
            id,
            displayName: normalizeRoomCatalogDisplayName(
              typeof r.displayName === "string" ? r.displayName : undefined,
              String(r.id)
            ),
            ownerAddress:
              r.ownerAddress === null || r.ownerAddress === undefined
                ? null
                : String(r.ownerAddress).trim(),
            playerCount:
              typeof r.playerCount === "number" && Number.isFinite(r.playerCount)
                ? Math.max(0, Math.floor(r.playerCount))
                : 0,
            isPublic: r.isPublic !== false,
            isBuiltin,
            isOfficial: r.isOfficial === true,
            canEdit: r.canEdit === true,
            isDeleted: r.isDeleted === true,
            canDelete: r.canDelete === true,
            canRestore: r.canRestore === true,
            buildScore:
              typeof r.buildScore === "number" && Number.isFinite(r.buildScore)
                ? Math.max(0, Math.floor(r.buildScore))
                : 0,
            thumbsUpCount:
              typeof r.thumbsUpCount === "number" &&
              Number.isFinite(r.thumbsUpCount)
                ? Math.max(0, Math.floor(r.thumbsUpCount))
                : 0,
            viewerThumbedUp: r.viewerThumbedUp === true,
          };
        })
        .sort((a, b) => {
          const c = safeRoomNameCompare(a.displayName, b.displayName);
          if (c !== 0) return c;
          return a.id.localeCompare(b.id);
        });
      roomLikeNews.update(
        msg.rooms.flatMap((r) =>
          r.likesSeen
            ? [{
                id: normalizeRoomId(r.id),
                likes: r.thumbsUpCount,
                seen: {
                  count: r.likesSeen.count,
                  at: r.likesSeen.agoMs === undefined ? null : Date.now() - r.likesSeen.agoMs,
                },
              }]
            : []
        )
      );
      syncRoomSidePanels();
      if (!roomsModal.hidden) {
        renderRoomsModalList();
        if (roomsSelectedId) {
          const selected =
            knownRooms.find(
              (r) => normalizeRoomId(r.id) === normalizeRoomId(roomsSelectedId!)
            ) ?? null;
          updateRoomsPreviewPane(selected);
        }
      }
      return;
    }
    if (msg.type === "roomThumbsUpResult") {
      const thumbed = openThumbs.get(normalizeRoomId(msg.roomId));
      if (thumbed && (--thumbed.answers === 0 || !msg.ok)) {
        openThumbs.delete(normalizeRoomId(msg.roomId));
      }
      if (!msg.ok && msg.reason) {
        hud.appendChat("System", msg.reason);
        if (thumbed && !roomsModal.hidden) selectRoomsCatalogRow(roomsSelectedId);
        syncRoomsHere();
        return;
      }
      if (msg.ok && msg.roomId) {
        const rid = normalizeRoomId(String(msg.roomId));
        knownRooms = knownRooms.map((r) =>
          normalizeRoomId(r.id) === rid
            ? {
                ...r,
                thumbsUpCount:
                  typeof msg.thumbsUpCount === "number"
                    ? Math.max(0, Math.floor(msg.thumbsUpCount))
                    : r.thumbsUpCount,
                viewerThumbedUp: msg.viewerThumbedUp === true,
              }
            : r
        );
        syncRoomsHere();
        if (
          roomsSelectedId &&
          normalizeRoomId(roomsSelectedId) === rid &&
          !roomsModal.hidden
        ) {
          const selected = knownRooms.find((r) => normalizeRoomId(r.id) === rid);
          if (selected) updateRoomsPreviewPane(selected);
          renderRoomsModalList();
        }
      }
      return;
    }
    if (msg.type === "playerJoined") {
      lastPlayers = withJoinedPlayer(lastPlayers, msg.player);
      if (
        !msg.silent &&
        msg.player.address !== selfAddress &&
        !msg.player.displayName.startsWith("[NPC] ")
      ) {
        hud.showPresenceEvent("enter", {
          address: msg.player.address,
          displayName: msg.player.displayName,
        });
      }
      game.syncState(lastPlayers);
      syncPlayerCountHud();
      refreshWorldcupCrowdRoster();
      return;
    }
    if (msg.type === "playerLeft") {
      const leaving = lastPlayers.find((p) => p.address === msg.address);
      if (
        !msg.silent &&
        leaving &&
        leaving.address !== selfAddress &&
        !leaving.displayName.startsWith("[NPC] ")
      ) {
        hud.showPresenceEvent("left", {
          address: leaving.address,
          displayName: leaving.displayName,
        });
      }
      lastPlayers = lastPlayers.filter((p) => p.address !== msg.address);
      game.syncState(lastPlayers);
      game.applyMovementWatchClear(msg.address);
      refreshWorldcupCrowdRoster();
      syncPlayerCountHud();
      return;
    }
    if (msg.type === "state") {
      lastPlayers = msg.players;
      game.syncState(msg.players);
      syncPlayerCountHud();
      refreshWorldcupCrowdRoster();
      if (WORLDCUP_ENABLED_CLIENT) {
        const selfKey = selfAddress.replace(/\s+/g, "").toUpperCase();
        const self = msg.players.find(
          (p) => p.address.replace(/\s+/g, "").toUpperCase() === selfKey
        );
        if (self) worldcupSelfChallengeOpen = !!self.challengeOpen;
      }
      return;
    }
    if (msg.type === "stateDelta") {
      const byAddr = new Map(lastPlayers.map((p) => [p.address, p]));
      for (const p of msg.players) {
        byAddr.set(p.address, mergeStateDeltaPlayer(byAddr.get(p.address), p));
      }
      lastPlayers = [...byAddr.values()];
      game.syncState(lastPlayers);
      syncPlayerCountHud();
      refreshWorldcupCrowdRoster();
      return;
    }
    if (msg.type === "moveOrder") {
      game.applyMoveOrder(msg);
      return;
    }
    if (msg.type === "moveAck") {
      game.applyMoveAck(msg);
      return;
    }
    if (msg.type === "moveAbort") {
      lastPlayers = withLatestPoses(lastPlayers, [msg]);
      game.applyMoveAbort(msg);
      return;
    }
    if (msg.type === "poseHeartbeat") {
      lastPlayers = withLatestPoses(lastPlayers, msg.players);
      game.applyPoseHeartbeat(msg.players);
      return;
    }
    if (msg.type === "movementWatchSnapshot") {
      game.applyMovementWatchSnapshot(msg.walks);
      return;
    }
    if (msg.type === "movementWatchClick") {
      game.applyMovementWatchClick(msg);
      return;
    }
    if (msg.type === "movementWatchClear") {
      game.applyMovementWatchClear(msg.address);
      return;
    }
    if (msg.type === "movementWatchActive") {
      movementWatchActiveInRoom = msg.active === true;
      return;
    }
    if (msg.type === "onlinePlayers") {
      hud.setOnlinePlayers(msg.players, msg.visitsLeft);
      return;
    }
    if (msg.type === "blockedPeople") return blockedPeopleArrived(msg.people);
    if (msg.type === "onlineCount") {
      totalOnlinePlayers = Math.max(0, Math.floor(msg.count));
      syncPlayerCountHud();
      visitor?.online(totalOnlinePlayers + Math.max(0, Math.floor(msg.guests ?? 0)));
      return;
    }
    if (isGamesMsg(msg)) {
      communityGames.handle(msg);
      return;
    }
    if (msg.type === "mosquitoTag") {
      if (
        normalizeRoomId(msg.roomId) !==
        normalizeRoomId(worldcupCurrentRoomId || game.getRoomId())
      ) {
        return;
      }
      applyMosquitoTag({
        phase: msg.phase,
        caller: msg.caller,
        joiners: msg.joiners,
        participants: msg.participants,
        holder: msg.holder,
        outcome: msg.outcome,
        countdownRemainingMs: msg.countdownRemainingMs,
        roundRemainingMs: msg.roundRemainingMs,
        resultRemainingMs: msg.resultRemainingMs,
        boostPads: msg.boostPads,
        holderBoostUntilMs: msg.holderBoostUntilMs,
        stungPlayerId: msg.stungPlayerId ?? null,
        stungRemainingMs: msg.stungRemainingMs ?? 0,
      });
      return;
    }
    // worldcup: dynamic soccer ball positions
    if (msg.type === "ballState") {
      game.applyWorldcupBalls(msg.balls);
      for (const kick of sound.balls(msg.balls)) feel.ballKicked(kick);
      return;
    }
    // worldcup: server-controlled Goalie positions
    if (msg.type === "goalieState") {
      game.applyWorldcupGoalies(msg.goalies);
      return;
    }
    // worldcup: a 1v1 spectate portal appeared / refreshed in the current room
    if (msg.type === "matchPortalSpawn") {
      game.addWorldcupPortal({
        matchId: msg.matchId,
        x: msg.x,
        z: msg.z,
        aAddress: msg.aAddress,
        bAddress: msg.bAddress,
        aCountry: msg.aCountry,
        bCountry: msg.bCountry,
        full: msg.full,
      });
      return;
    }
    // worldcup: a 1v1 spectate portal was removed (Match ended)
    if (msg.type === "matchPortalRemove") {
      game.removeWorldcupPortal(msg.matchId);
      return;
    }
    // worldcup: handshake + "Match starting in 3…2…1" countdown before the teleport
    if (msg.type === "matchCountdown") {
      directInviteLobby.hide();
      directInviteActive = false;
      sound.countdown("match", msg.durationMs);
      worldcupMatchCountdown?.show({
        durationMs: msg.durationMs,
        selfAddress: address,
        selfCountry: msg.selfCountry,
        opponentAddress: msg.opponentAddress,
        opponentCountry: msg.opponentCountry,
      });
      // worldcup: when the countdown reaches zero the server teleports both players into the
      // Match Pitch. Show the loading screen for that gap; the pitch welcome hides it. If the
      // match is cancelled before then, the welcome (or close) handler clears this timer.
      if (worldcupMatchEnterTimer !== null) clearTimeout(worldcupMatchEnterTimer);
      worldcupMatchEnterTimer = setTimeout(() => {
        worldcupMatchEnterTimer = null;
        beginRoomTransition("", "Entering the match...");
      }, Math.max(0, msg.durationMs));
      return;
    }
    if (msg.type === "directInviteState") {
      directInviteActive = true;
      lastDirectInviteState = msg;
      hud.setPlaySpaceShareVisible(true);
      // Auto-open the share panel once per space (skip when the player just used that space's
      // invite link). Later roster updates only refresh it if it's still open, so a dismissed
      // panel stays closed until the player taps the share button.
      if (directInviteAutoShownSlug !== msg.slug) {
        directInviteAutoShownSlug = msg.slug;
        const arrivedViaThisInviteLink =
          inviteLinkSlug !== null && msg.slug === inviteLinkSlug;
        if (!arrivedViaThisInviteLink) directInviteLobby.show(msg);
      } else if (directInviteLobby.isOpen()) {
        directInviteLobby.show(msg);
      }
      return;
    }
    if (msg.type === "directInviteError") {
      directInviteActive = false;
      directInviteLobby.hide();
      hud.setPlaySpaceShareVisible(false);
      lastDirectInviteState = null;
      directInviteAutoShownSlug = null;
      const text =
        msg.code === "closed"
          ? "Play space closed."
          : msg.code === "expired"
            ? "Play space expired."
            : msg.code === "full"
              ? "This play space is full."
              : (msg.message ?? msg.code);
      if (
        msg.code === "expired" ||
        msg.code === "closed" ||
        msg.code === "full"
      ) {
        const actor = selfAddress.startsWith("guest:") ? selfAddress : address;
        if (actor.startsWith("guest:")) {
          redirectGuestToWalletOnboarding(text);
          return;
        }
      }
      hud.setStatus(text);
      return;
    }
    // worldcup: 1v1 Match live clock + scores
    if (msg.type === "matchState") {
      worldcupMatchHud?.update({
        matchId: msg.matchId,
        scoreA: msg.scoreA,
        scoreB: msg.scoreB,
        phase: msg.phase,
        remainingMs: msg.remainingMs,
        kickoffRemainingMs: msg.kickoffRemainingMs ?? 0,
        aAddress: msg.aAddress,
        bAddress: msg.bAddress,
        aCountry: msg.aCountry,
        bCountry: msg.bCountry,
      });
      if ((msg.kickoffRemainingMs ?? 0) <= 0 && msg.phase !== "ended") {
        finishWorldcupKickoffFreeze();
      }
      // The Match Pitch crowd splits by side: side a's half waves a's flag, b's half b's.
      game.setWorldcupCrowdSideFlags(msg.aCountry, msg.bCountry);
      // Record the two players so any other avatar in the pitch is seated on the stands.
      game.setWorldcupMatchParticipants(msg.aAddress, msg.bAddress);
      // If we're on the pitch but not a player, we're a Spectator (fixed in the stands).
      const selfKey = selfAddress.replace(/\s+/g, "").toUpperCase();
      const aKey = msg.aAddress.replace(/\s+/g, "").toUpperCase();
      const bKey = msg.bAddress.replace(/\s+/g, "").toUpperCase();
      const selfSide: "a" | "b" | null =
        aKey === selfKey ? "a" : bKey === selfKey ? "b" : null;
      const isParticipant = selfSide !== null;
      const nowSpectating =
        worldcupIsMatchPitchRoomId(worldcupCurrentRoomId) && !isParticipant;
      // Spectators see the whole pitch at a locked zoom; participants get the normal follow cam.
      game.setWorldcupSpectatorView(nowSpectating);
      // Participants get an arrow above the goal they attack; Spectators get none.
      game.setWorldcupAttackGoal(selfSide);
      // Default side a's camera to 180 degrees once on entry (still re-orbitable by the user).
      if (selfSide && worldcupAppliedMatchSide !== selfSide) {
        game.setWorldcupMatchOrientation(selfSide);
        worldcupAppliedMatchSide = selfSide;
      }
      worldcupSpectating = nowSpectating;
      updateWorldcupPitchControls();
      return;
    }
    // worldcup: a goal in the 1v1 Match - erupt the crowd, flash the goal banner, and (if play
    // continues) run the kickoff countdown while both players are frozen at their spawns.
    if (msg.type === "matchGoal") {
      game.worldcupCrowdCheer(1);
      sound.goal();
      if (msg.kickoffMs > 0) {
        game.setWorldcupMoveLocked(true);
        if (!worldcupSpectating) sound.countdown("kickoff", msg.kickoffMs);
      }
      worldcupMatchHud?.flashGoal(
        msg.side,
        msg.scoreA,
        msg.scoreB,
        msg.country,
        msg.kickoffMs,
        msg.kickoffMs > 0 ? finishWorldcupKickoffFreeze : undefined
      );
      return;
    }
    // worldcup: 1v1 Match finished - Match Result Overlay + movement frozen until return home.
    if (msg.type === "matchEnded") {
      game.worldcupCrowdCheer(1);
      game.setWorldcupMoveLocked(true);
      worldcupMatchHud?.showResult(
        msg.outcome,
        msg.scoreA,
        msg.scoreB,
        msg.aAddress,
        msg.bAddress,
        msg.aCountry,
        msg.bCountry,
        msg.resultLingerMs
      );
      updateWorldcupPitchControls();
      return;
    }
    if (msg.type === "goalScored") {
      game.worldcupCrowdCheer(1);
      sound.goal();
      if (worldcupScoreboard) {
        worldcupScoreboard.setLeaderboard(msg.topCountries);
        worldcupScoreboard.flashGoal(msg.scorerName, msg.country);
        const norm = (a: string) => a.replace(/\s+/g, "").toUpperCase();
        const isSelf =
          msg.scorerAddress &&
          selfAddress &&
          norm(msg.scorerAddress) === norm(selfAddress);
        if (isSelf && !msg.country && !worldcupAutoPromptShown) {
          worldcupAutoPromptShown = true;
          worldcupScoreboard.openPicker({
            prompt: "You scored! Pick your country so your goals count.",
          });
        }
      }
      return;
    }
    if (msg.type === "goalRewardOutcome") {
      // Only the scorer receives this; show a small personal note under the GOAL banner.
      // The payout rings after the first notes of the goal, not on top of them.
      if (msg.reason === "ok" && msg.amountNim) sound.nimReceived(1200);
      if (worldcupScoreboard) {
        if (msg.reason === "ok" && msg.amountNim) {
          worldcupScoreboard.flashReward(
            "earned",
            t("worldcup.rewardEarned", { amount: msg.amountNim })
          );
        } else if (msg.reason === "wallet_cap") {
          worldcupScoreboard.flashReward("capped", t("worldcup.rewardCap"));
        } else if (msg.reason === "budget_exhausted") {
          worldcupScoreboard.flashReward("capped", t("worldcup.rewardBudget"));
        }
      }
      return;
    }
    if (msg.type === "worldcupLeaderboard") {
      applySelfCountry(msg.selfCountry);
      if (worldcupScoreboard) {
        worldcupScoreboard.setSelfCountry(msg.selfCountry);
        worldcupScoreboard.setLeaderboard(msg.topCountries);
        if (msg.prevWinnerCountry !== undefined) {
          worldcupScoreboard.setPreviousWinner(msg.prevWinnerCountry);
        }
      }
      if (msg.prevWinnerCountry !== undefined) {
        game.setWorldcupCrowdFlag(msg.prevWinnerCountry);
      }
      return;
    }
    if (msg.type === "gateWalkBlocked") {
      const bx = Number(msg.x);
      const bz = Number(msg.z);
      if (Number.isFinite(bx) && Number.isFinite(bz)) {
        game.showFloatingText(bx, bz, "You can't walk into that");
      }
      return;
    }
    if (msg.type === "chat") {
      if (
        pendingCreateRoomAwaiting &&
        String(msg.fromAddress).toUpperCase() === "SYSTEM"
      ) {
        pendingCreateRoomAwaiting = false;
        roomCreateForm.fail(msg.text);
      }
      // Show chat bubble unless Admin Invisibility suppressBubble (log still below).
      const own = msg.fromAddress === selfAddress;
      const newerIsUp = !msg.bubbleOnly && own && ownChat.heard();
      if (!msg.suppressBubble && !newerIsUp) {
        const reacting = game.showChatBubble(msg.fromAddress, msg.text, msg.from);
        // Our own hopped when we said it.
        if (reacting && !msg.bubbleOnly && !(own && ownChat.showsAtOnce)) feel.reacted(reacting);
      }
      
      // Only add to chat log if not bubble-only (NPCs use bubbleOnly)
      if (!msg.bubbleOnly) {
        shownLines.add(msg);
        const selfKey = address.replace(/\s+/g, "").trim().toUpperCase();
        const fromKey = String(msg.fromAddress ?? "")
          .replace(/\s+/g, "")
          .trim()
          .toUpperCase();
        const sender = lastPlayers.find(
          (p) => p.address.replace(/\s+/g, "").trim().toUpperCase() === fromKey
        );
        hud.appendChat(msg.from, msg.text, {
          fromAddress: msg.fromAddress || undefined,
          profileIsSelf: !!fromKey && fromKey === selfKey,
          cosmeticBubbleClass: chatBubbleClassForPreset(sender?.cosmeticChatBubble),
          inSpace: msg.landZoneId !== undefined,
        });
      }
      return;
    }
    if (msg.type === "whisper") {
      // Private, inline only: no 3D bubble, never broadcast.
      if (msg.direction === "in") sound.whisper(msg.partnerAddress);
      else ownChat.heard();
      hud.appendWhisper({
        direction: msg.direction,
        partnerAddress: msg.partnerAddress,
        partnerName: msg.partnerName,
        text: msg.text,
      });
      return;
    }
    if (msg.type === "chatDone") {
      ownChat.answered(msg.chatSeq, msg.said, msg.waitMs);
      return;
    }
    if (msg.type === "blockClaimOffered") {
      const offeredY = msg.y ?? 0;
      if (
        nimClaimUiRef &&
        nimClaimUiRef.blockX === msg.x &&
        nimClaimUiRef.blockZ === msg.z &&
        nimClaimUiRef.blockY === offeredY
      ) {
        nimClaimUiRef.claimId = msg.claimId;
        nimClaimUiRef.holdMs = Math.max(500, msg.holdMs);
        nimClaimUiRef.rewardHoldSince = null;
        nimClaimUiRef.completeSent = false;
      }
      return;
    }
    if (msg.type === "miningChallengeResult") {
      if (msg.ok) {
        selfBlockClaimDeniedReason = null;
        setNimClaimProgress(null);
      } else {
        hud.resetMiningChallengeWidget();
      }
      return;
    }
    if (msg.type === "adminBots") {
      adminOverlay.setBots(msg);
      return;
    }
    if (msg.type === "miningChallengeSelfResult") {
      const reasonText: Record<string, string> = {
        self_check_disabled: "Admin self-check is off.",
        captcha_unavailable: "Captcha is unavailable. Set the Turnstile keys first.",
        mining_restricted: "Mining is already restricted on this account.",
        already_challenged: "A player challenge is already open on this account.",
        forbidden: "Not allowed.",
        not_in_challenge: "No self-check is open.",
      };
      if (msg.ok && msg.action === "open") {
        selfBlockClaimDeniedReason = NIM_CLAIM_MSG_MINING_DISABLED;
        setNimClaimProgress({
          progress: 0,
          adjacent: true,
          hint: NIM_CLAIM_MSG_MINING_DISABLED,
          denied: true,
        });
        adminOverlay.setMiningChallengeNotice(
          "Mining check is open on this account. Complete it on the claim bar."
        );
      } else if (msg.ok && msg.action === "clear") {
        selfBlockClaimDeniedReason = null;
        setNimClaimProgress(null);
        adminOverlay.setMiningChallengeNotice("Self-check cleared.");
      } else {
        adminOverlay.setMiningChallengeNotice(
          reasonText[msg.reason ?? ""] ?? "Could not update the mining check."
        );
      }
      return;
    }
    if (msg.type === "blockClaimResult") {
      if (!msg.ok && msg.dailyEarnAllowanceExhausted === true) {
        cancelActiveNimClaim?.();
        nimClaimUiRef = null;
        setNimClaimProgress(null);
        hud.showBriefToast(t("dailyEarn.done"));
        return;
      }
      if (!msg.ok && msg.reason === TUTORIAL_WRONG_SLOT_REASON) {
        cancelActiveNimClaim?.();
        nimClaimUiRef = null;
        setNimClaimProgress(null);
        hud.showBriefToast(TUTORIAL_WRONG_SLOT_REASON);
        hud.pulseTutorialStepCoach("mine");
        return;
      }
      if (!msg.ok && msg.reason === TUTORIAL_ALREADY_CLAIMED_REASON) {
        cancelActiveNimClaim?.();
        nimClaimUiRef = null;
        setNimClaimProgress(null);
        game.showSelfPlayerActionMessage(TUTORIAL_ALREADY_CLAIMED_REASON);
        hud.pulseTutorialStepCoach("pay");
        return;
      }
      if (!msg.ok && msg.reason && isBlockClaimDenialReason(msg.reason)) {
        selfBlockClaimDeniedReason = msg.reason;
        let adjacent = false;
        if (nimClaimUiRef) {
          const pos = game.getSelfPosition();
          adjacent = !!(
            pos &&
            isOrthogonallyAdjacentToFloorTile(
              pos.x,
              pos.z,
              nimClaimUiRef.blockX,
              nimClaimUiRef.blockZ
            )
          );
          nimClaimUiRef.claimId = null;
          nimClaimUiRef.rewardHoldSince = null;
          nimClaimUiRef.completeSent = false;
        }
        setNimClaimProgress({
          progress: 0,
          adjacent,
          hint: msg.reason,
          denied: true,
        });
        return;
      }
      if (msg.ok) {
        const reward = msg.amountNim && /^\d+\.\d{4}$/.test(msg.amountNim)
          ? msg.amountNim
          : "1.0000";
        sound.nimReceived();
        feel.paid();
        cancelActiveNimClaim?.();
        if (msg.x !== undefined && msg.z !== undefined) {
          showOwnMine({ x: msg.x, z: msg.z, y: msg.y }, reward);
        } else {
          game.showSelfPlayerMiningReward(reward);
        }
        if (msg.dailyEarnAllowanceExhausted === true) {
          feel.whenQuiet(() => hud.showBriefToast(t("dailyEarn.done")));
        } else if (
          typeof msg.dailyEarnRemainingNim === "string" &&
          typeof msg.dailyEarnCeilingNim === "string"
        ) {
          hud.showDailyEarnRemainingPulse(
            msg.dailyEarnRemainingNim,
            msg.dailyEarnCeilingNim
          );
        }
        const inTutorial =
          normalizeRoomId(game.getRoomId()) === TUTORIAL_ROOM_ID;
        // Advance Step Coach on any successful tutorial mine (lesson or sandbox).
        // After Reset, welcome may be sandbox / missing lessonMode; server also sets
        // tutorialMineComplete so a lost welcome still advances.
        if (
          inTutorial &&
          (tutorialWelcome || msg.tutorialMineComplete === true)
        ) {
          const hadMine =
            typeof tutorialWelcome?.session?.mineCompletedAt === "number";
          tutorialWelcome = withTutorialMineCompleted(
            tutorialWelcome ?? {
              needsTutorial: true,
              mode: "lesson",
              lessonMode: true,
            }
          );
          game.setTutorialMineHighlight(null);
          hud.setStatus(
            "Received NIM. Stand beside the Unlock Pad and tap Unlock."
          );
          syncTutorialStepCoach();
          syncTutorialAttentionCue();
          if (!hadMine) {
            hud.showTutorialCinematic(TUTORIAL_CINEMATIC_TITLES.mine);
            hud.pulseTutorialStepCoach("mine");
          }
        }
        return;
      }
      if (msg.recoverable) {
        if (msg.reason) {
          hud.appendChat("System", msg.reason);
        }
        if (nimClaimUiRef) {
          nimClaimUiRef.completeSent = false;
        }
        return;
      }
      const bx = Number(msg.x);
      const bz = Number(msg.z);
      if (
        msg.reason === "Nothing here :(" &&
        Number.isFinite(bx) &&
        Number.isFinite(bz)
      ) {
        game.showFloatingText(bx, bz, "Nothing here :(", "#ffffff", {
          plainEmphasis: true,
        });
      }
      cancelActiveNimClaim?.();
      nimClaimUiRef = null;
      setNimClaimProgress(null);
      if (msg.reason && msg.reason !== "Nothing here :(") {
        hud.appendChat("System", msg.reason);
      }
      return;
    }
    if (msg.type === "obstacles") {
      if (
        msg.roomId !== undefined &&
        normalizeRoomId(msg.roomId) !== normalizeRoomId(game.getRoomId())
      ) {
        return;
      }
      ownEdits.clear();
      game.setObstacles(msg.tiles);
      syncTutorialAttentionCue();
      refreshEditedBlock();
      buildHudWorldSync.worldChanged();
    }
    if (msg.type === "obstaclesDelta") {
      if (
        msg.roomId !== undefined &&
        normalizeRoomId(msg.roomId) !== normalizeRoomId(game.getRoomId())
      ) {
        return;
      }
      const news = ownEdits.take(msg.add, msg.remove);
      showBlocks(news.add, news.remove);
      dieSigns.changed(msg.add);
      sound.diceRolled(msg.add);
      if (msg.roomBounds) game.applyLiveRoomBounds(msg.roomBounds);
      syncTutorialAttentionCue();
      if (pendingTeleporterAutoSelect && msg.add?.length) {
        const want = pendingTeleporterAutoSelect;
        for (const t of msg.add) {
          if (t.x !== want.x || t.z !== want.z) continue;
          const tp = t.teleporter;
          if (!tp || !("pending" in tp) || !tp.pending) continue;
          pendingTeleporterAutoSelect = null;
          const ty = Math.max(0, Math.min(2, Math.floor(t.y ?? 0)));
          game.setSelectedBlockKey(blockKey(t.x, t.z, ty));
          obstacleSelectAt?.(t.x, t.z, ty);
          break;
        }
      }
    }
    if (msg.type === "editDone") {
      ownEdits.answered(msg.editSeq, msg.tooSoon, msg.undoStep);
      return;
    }
    if (msg.type === "undoResult") {
      if (msg.kept) ownEdits.undoKept(msg.step);
      const refusal = msg.ok ? undefined : (REFUSAL_WORDS.get(msg.code ?? "") ?? "build.undo.never");
      if (refusal) game.showSelfRefusal(t(refusal));
      else if (msg.skipped > 0) {
        const all = msg.restored + msg.skipped;
        game.showSelfPlayerActionMessage(t("build.undo.some", { back: msg.restored, all }));
      }
      return;
    }
    if (msg.type === "extraFloor") {
      if (
        msg.roomId !== undefined &&
        normalizeRoomId(msg.roomId) !== normalizeRoomId(game.getRoomId())
      ) {
        return;
      }
      game.setExtraFloorTiles(msg.tiles);
      buildHudWorldSync.worldChanged();
    }
    if (msg.type === "extraFloorDelta") {
      game.applyExtraFloorDelta(msg.add, msg.remove);
      buildHudWorldSync.worldChanged();
    }
    if (msg.type === "baseFloorColorDelta") {
      if (normalizeRoomId(msg.roomId) === normalizeRoomId(game.getRoomId())) {
        game.applyBaseFloorColorDelta(msg.add, msg.remove, msg.loadChunks);
        roomMinimap.applyPaint(msg.add);
      }
      buildHudWorldSync.worldChanged();
    }
    if (msg.type === "removedBaseFloorDelta") {
      if (normalizeRoomId(msg.roomId) === normalizeRoomId(game.getRoomId())) {
        game.applyRemovedBaseFloorDelta(msg.add, msg.remove);
      }
      buildHudWorldSync.worldChanged();
    }
    if (msg.type === "noWalkFloorDelta") {
      if (normalizeRoomId(msg.roomId) === normalizeRoomId(game.getRoomId())) {
        game.applyNoWalkFloorDelta(msg.add, msg.remove);
      }
      buildHudWorldSync.worldChanged();
    }
    if (msg.type === "canvasClaim") {
      // Special case: x=-1, z=-1, address="" means clear all claims
      if (msg.x === -1 && msg.z === -1 && msg.address === "") {
        game.clearAllCanvasClaims();
      } else {
        game.applyCanvasClaim(msg.x, msg.z, msg.address);
      }
      // Update leaderboard in real-time when tiles are claimed
      updateCanvasLeaderboard();
    }
    if (msg.type === "canvasTimer") {
      hud.setCanvasTimer(msg.timeRemaining);
    }
    if (msg.type === "canvasCountdown") {
      hud.setCanvasCountdown(msg.text, msg.msRemaining);
      return;
    }
    if (msg.type === "designPublished") {
      prefabUi.setPublishBusy(false);
      prefabUi.closePublishModal();
      hud.appendChat(
        "System",
        `Object prefab published: "${msg.design.name}" (${msg.design.footprintW}×${msg.design.footprintD}).`
      );
      prefabSnapshotCache.delete(msg.design.id);
      void fetchPlaceableDesigns();
      if (prefabUi.getSelectedDesignId() === msg.design.id) {
        void loadPrefabSnapshotForDesign(msg.design);
      }
      return;
    }
    if (msg.type === "designDeleted") {
      prefabSnapshotCache.delete(msg.designId);
      if (prefabUi.getSelectedDesignId() === msg.designId) {
        prefabUi.selectDesign(null);
        game.setObjectPrefabPlaceDesign(null);
        game.setObjectPrefabPlaceSnapshot(null);
      }
      void fetchPlaceableDesigns();
      hud.appendChat("System", "Prefab deleted.");
      return;
    }
    if (msg.type === "designUpdated") {
      prefabSnapshotCache.delete(msg.design.id);
      void fetchPlaceableDesigns();
      hud.appendChat(
        "System",
        `Prefab "${msg.design.name}" is now ${msg.design.visibility === "public" ? "public" : "private"}.`
      );
      return;
    }
    if (msg.type === "designStampResult") {
      if (msg.ok) {
        const n = msg.obstacleCount ?? 0;
        hud.appendChat(
          "System",
          n > 0 ? `Placed prefab (${n} blocks).` : "Placed prefab."
        );
      } else {
        const stampMessages: Record<string, string> = {
          not_entitled: "You are not allowed to place this prefab.",
          out_of_bounds: "Prefab does not fit here.",
          unwalkable_tile: "Prefab needs walkable floor tiles.",
          overlap: "Could not replace blocks in this area.",
          player_on_tile: "A player is standing in the footprint.",
          out_of_range: "Too far away to place.",
          room_not_supported: "You cannot place prefabs in this room.",
          design_not_found: "Prefab not found.",
          snapshot_missing: "Prefab data is missing.",
          empty_design: "Prefab is empty.",
          protected_block: t("build.prefab.protected"),
          no_bounds: "Room has no build bounds.",
          designs_unavailable: "Prefabs are not available right now. Please try again later.",
        };
        const code = msg.code ?? "error";
        hud.appendChat(
          "System",
          stampMessages[code] ?? `Could not place prefab (${code}).`
        );
      }
      return;
    }
    if (msg.type === "error") {
      const refusal = REFUSAL_WORDS.get(msg.code);
      if (refusal) game.showSelfRefusal(t(refusal));
      // worldcup: the spectate portal is at capacity.
      if (msg.code === "spectate_full") {
        hud.appendChat("System", "This match's stands are full - try again shortly.");
      }
      if (msg.code === "dice_limit") hud.showBriefToast(t("dice.limit"));
      if (msg.code === "billboard_forbidden") {
        hud.appendChat(
          "System",
          "Only whoever placed this billboard (or an admin) can edit, move, or remove it."
        );
      }
      if (
        msg.code === "invalid_message" ||
        msg.code === "not_signboard_owner" ||
        msg.code === "signboard_not_found"
      ) {
        hud.reportSignReadSaveError(String(msg.code ?? ""));
      }
      if (msg.code === "billboard_admin_only") {
        hud.appendChat(
          "System",
          "Only admins can place billboards right now."
        );
      }
      if (msg.code === "publish_design_forbidden") {
        hud.appendChat(
          "System",
          "You cannot publish prefabs in this room."
        );
        hud.getObjectPrefabAuthoringUi().setPublishBusy(false);
      }
      if (msg.code === "designs_unavailable") {
        hud.appendChat(
          "System",
          "Prefabs are not available right now. Please try again later."
        );
        hud.getObjectPrefabAuthoringUi().setPublishBusy(false);
      }
      if (
        msg.code === "design_not_found" ||
        msg.code === "design_delete_forbidden" ||
        msg.code === "design_visibility_forbidden"
      ) {
        const designErr: Record<string, string> = {
          design_not_found: "Prefab not found.",
          design_delete_forbidden: "You cannot delete that prefab.",
          design_visibility_forbidden: "You cannot change that prefab's visibility.",
        };
        hud.appendChat("System", designErr[msg.code] ?? "Could not update prefab.");
      }
      if (
        msg.code === "footprint_too_large" ||
        msg.code === "too_many_obstacles" ||
        msg.code === "empty_selection" ||
        msg.code === "name_required" ||
        msg.code === "name_too_long"
      ) {
        const publishErr: Record<string, string> = {
          footprint_too_large: "Selection is too large (max 6×6).",
          too_many_obstacles: "Too many blocks in this area.",
          empty_selection: "No blocks in this area.",
          name_required: "Name is required.",
          name_too_long: "Name must be 12 characters or fewer.",
        };
        hud.getObjectPrefabAuthoringUi().showPublishError(
          publishErr[msg.code] ?? msg.code.replace(/_/g, " ")
        );
      }
      if (msg.code === "billboard_vertical_disabled") {
        hud.appendChat(
          "System",
          "2×1 (vertical) billboards are temporarily unavailable."
        );
      }
      if (msg.code === "invalid_billboard_advert") {
        hud.appendChat("System", "That billboard advert is not available.");
      }
      if (msg.code === "invalid_rotation_set") {
        hud.appendChat("System", "That campaign rotation set is not available.");
      }
      if (
        msg.code === "invalid_billboard_visit_url" ||
        msg.code === "invalid_billboard_url"
      ) {
        hud.appendChat(
          "System",
          "That billboard link is not allowed (HTTPS links only)."
        );
      }
      if (msg.code === "guest_sign_in") signIn.open();
      if (msg.code === "wave_soon") hud.showBriefToast(t("wave.soon"));
      if (msg.code === "channel_muted") {
        hud.appendChat("System", "Muted.");
      }
      if (msg.code === "chat_blocked_profanity") {
        hud.appendChat("System", "Message blocked (inappropriate language).");
      }
      if (msg.code === "whisper_offline") {
        hud.appendChat("System", "That player is not online.");
      }
      if (msg.code === "whisper_no_target") {
        hud.appendChat(
          "System",
          "No player with that name is online. Right-click a player to whisper them."
        );
      }
      if (msg.code === "whisper_no_reply_target") {
        hud.appendChat("System", "You have no one to reply to yet.");
      }
      if (msg.code === "whisper_self") {
        hud.appendChat("System", "You can't whisper yourself.");
      }
      if (msg.code === "whisper_blocked") hud.appendChat("System", t("block.whisper"));
      if (msg.code === "tag_call_taken") hud.showBriefToast(t("block.tagTaken"));
      blockRefused(msg.code);
      if (msg.code === "whisper_guest") {
        hud.appendChat("System", "Sign in with a wallet to send whispers.");
      }
    }
    if (msg.type === "signboards") {
      game.setSignboards(msg.signboards);
      hud.syncSignReadFromSignboards(msg.signboards);
      hud.syncSignboardTooltipFromSignboards(msg.signboards);
    }
    if (msg.type === "attentionMarkers") {
      game.setAttentionMarkers(msg.attentionMarkers);
      return;
    }
    if (msg.type === "saleDisplays") {
      game.setSaleDisplays(msg.saleDisplays);
      return;
    }
    if (msg.type === "billboards") {
      game.setBillboards(msg.billboards, { refreshRotationContent: false });
      if (game.getBuildMode() && game.getBillboardState(game.getSelectedBillboardId() ?? "")?.gameId) showSelected();
    }
    if (msg.type === "voxelTextDelta") {
      voxelTextEditor.applyDelta(msg.roomId, msg.upsert ?? [], msg.remove ?? []);
      return;
    }
    if (msg.type === "voxelTextResult") {
      voxelTextEditor.applyResult(msg.ref, msg);
      return;
    }
  };

  let loadingBlackoutReveal = false;
  let freshSignInWsPending = opts?.freshSignIn === true;

  const connectToRoom = (
    room: string,
    spawn?: { x: number; z: number },
    connectOpts?: { resume?: boolean; blackout?: boolean; silent?: boolean; was?: string; wasToken?: string; start?: "hub" | "arcade" }
  ): void => {
    if (!connectOpts?.resume && tagBlocksRoomChange(room)) return;
    canReturnToLastRoom = false;
    syncReturnHomeButton();
    const signIn = freshSignInWsPending;
    if (freshSignInWsPending) freshSignInWsPending = false;
    connectGen += 1;
    const myGen = connectGen;
    clearWelcomeDeadlineTimer();
    if (connectOpts?.resume) {
      loadingBlackoutReveal = connectOpts.blackout === true;
      if (connectOpts.silent) {
        loadingFeedback.stop();
        // Status line only; skip loading overlay fade during reconnect.
      } else {
        const hintRoom = peekLastSessionRoomId();
        hud.setLoadingLabel(
          hintRoom ? loadingLabelForTargetRoom(hintRoom) : "Loading…"
        );
        hud.setLoadingVisible(true, firstLoadLook());
        loadingFeedback.ensureStarted({
          targetRoomId: hintRoom,
          blackout: true,
        });
      }
    } else {
      beginRoomTransition(room);
    }
    // No frames come while the tab is hidden, and a page may reload there into a new build.
    const nextFrame = document.hidden ? setTimeout : requestAnimationFrame;
    // The first frame takes a while to draw. Others would see the player stand around meanwhile.
    const soon = connectGen === 1 ? (go: () => void) => nextFrame(() => setTimeout(go)) : nextFrame;
    soon(() => {
      if (myGen !== connectGen) return;
      if (
        ws &&
        (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)
      ) {
        ws.close();
      }
      const autoAttempt = connectOpts?.silent === true && autoReconnectActive;
      ownChat.reconnecting();
      blockedPeopleUnknown();
      ws = connectGameWs(
        token,
        room,
        (msg) => {
          if (myGen !== connectGen) return;
          connectionWatch.heard();
          lastHeardAt = Date.now();
          showHealth("ok");
          if (msg.type === "bigMessageNext") {
            const ms = bigMessageMs(msg.chars, !!ws?.extensions.includes("permessage-deflate"));
            connectionWatch.bigMessageNext(ms);
            if (welcomeDeadlineTimer !== null) waitForWelcome(Math.max(welcomeWaitMs, ms));
            return;
          }
          receiveServerMessage(msg, myGen);
        },
        (ev, again) => {
          if (myGen !== connectGen) return;
          clearWelcomeDeadlineTimer();
          if (again) {
            connectToRoom(room, spawn, connectOpts);
            return;
          }
          if (ev.code === WS_OPENED_ELSEWHERE) {
            disposeToMenu(t(arcadeGuest ? "guest.elsewhere" : "mainMenu.openedElsewhere"));
            return;
          }
          if (arcadeGuest && ev.code === 4001) {
            // Run out: the page gets them a new session with the old one. Anything else is wrong with it for good.
            if (!isTokenExpired(token)) forgetGuest();
            location.reload();
            return;
          }
          if (arcadeGuest && (ev.code === 4012 || ev.code === 4003 || ev.code === 4004)) {
            disposeToMenu(t(ev.reason === "guests_full" ? "guest.full" : "guest.closed"));
            return;
          }
          if (ev.code === 4001) {
            clearCachedSession();
            location.reload();
            return;
          }
          if (ev.code === 4009) {
            hideLoadingOverlay();
            hud.setReconnectOffer(false);
            hud.setStatus("");
            void runUsernamePromptGate(token, address).then((gate) => {
              if (myGen !== connectGen) return;
              // Reconnect only after a name was just saved. "ready" means the
              // account already has one; connecting again repeats this close.
              if (gate !== "saved") {
                hud.setReconnectOffer(true, { label: "Disconnected" });
                return;
              }
              connectToRoom(room, spawn);
            });
            return;
          }
          const guestActor = selfAddress.startsWith("guest:") ? selfAddress : address;
          if (
            guestActor.startsWith("guest:") &&
            (ev.code === 4003 || ev.code === 4004)
          ) {
            redirectGuestToWalletOnboarding(
              ev.code === 4003
                ? "Your guest session is no longer valid."
                : "This play space has closed - sign in with a wallet or get Nimiq Pay to keep exploring."
            );
            return;
          }
          if (ev.code === 4403) {
            streamDirector?.stop();
            hud.setStreamFollowBar({ visible: false });
            streamDirector = null;
            hud.setStreamCinemaMode(false);
            hud.setStreamBroadcastOverlay({ visible: false });
            game.setStreamPresentationActive(false);
            game.setStreamObserverMode(false);
            game.setContinuousRender(false);
            hideLoadingOverlay();
            hud.setReconnectOffer(false);
            hud.setStatus(
              "Stream view is restricted - sign in with an authorized stream wallet, or remove ?stream=1 from the URL."
            );
            perfPingSentAt.clear();
            hud.setPerfHudLatencyMs(null);
            return;
          }
          const restartDrop = hud.consumeRestartDisconnectForStatus();
          if (worldcupMatchEnterTimer !== null) {
            clearTimeout(worldcupMatchEnterTimer);
            worldcupMatchEnterTimer = null;
          }
          hideLoadingOverlay();
          hud.setInShaper(false);
          perfPingSentAt.clear();
          hud.setPerfHudLatencyMs(null);
          const modalLabel = restartDrop ? "Server restart" : "Disconnected";
          if (ev.code === WS_MESSAGE_TOO_BIG) {
            // Whatever sent the message could send it again: the player decides when to come back.
            manualReconnectAttempt = false;
            stopAutoReconnect();
            hud.setReconnectOffer(true, { label: modalLabel });
            hud.setStatus("");
            return;
          }
          if (manualReconnectAttempt) {
            manualReconnectAttempt = false;
            offerReconnect(modalLabel);
            return;
          }
          if (autoReconnectActive) {
            onAutoReconnectAttemptFailed("closed");
            return;
          }
          startAutoReconnect(modalLabel);
        },
        {
          ...(connectOpts?.resume
            ? { resume: true }
            : spawn
              ? { spawnX: spawn.x, spawnZ: spawn.z }
              : {}),
          stream: streamMode,
          signIn,
          windowId,
          attempt: myGen,
          autoReconnect: autoAttempt,
          was: connectOpts?.was,
          wasToken: connectOpts?.wasToken,
          start: connectOpts?.start,
          adminInvisible: Boolean(adminInvisibleWanted && isAdmin(address)),
        }
      );
      wireWsHandlers(ws, connectOpts?.silent === true);
      connectionWatch.opened();
      showHealth("ok");
      let welcomeWaitMs = 0;
      const waitForWelcome = (ms: number): void => {
        welcomeWaitMs = ms;
        clearWelcomeDeadlineTimer();
        welcomeDeadlineTimer = setTimeout(() => {
          welcomeDeadlineTimer = null;
          if (disposed || myGen !== connectGen) return;
          if (autoAttempt) {
            // Not left to the close event: on a dead connection the browser holds that back.
            abortInFlightConnect();
            onAutoReconnectAttemptFailed("timedOut");
            return;
          }
          manualReconnectAttempt = false;
          hideLoadingOverlay();
          // An old server does not announce the room: it may still be on its way.
          offerReconnect("No response", ws?.readyState === WebSocket.OPEN ? 60_000 : undefined);
        }, ms);
      };
      if (!autoAttempt) {
        waitForWelcome(35_000);
        return;
      }
      waitForWelcome(AUTO_RECONNECT_OPEN_DEADLINE_MS);
      ws.addEventListener("open", () => {
        if (myGen !== connectGen) return;
        waitForWelcome(
          autoReconnectWelcomeDeadlineMs(performance.now() - autoReconnectStartedAt)
        );
      });
    });
  };

  if (!streamMode) {
    idleCleanup = startIdleReturnToHub(IDLE_RETURN_HUB_MS, () => {
      // Without a connection this would be a new one, and take the account from a later window.
      if (disposed || ws?.readyState !== WebSocket.OPEN) return;
      // Their place is for somebody who plays.
      if (arcadeGuest) return signIn.isBusy() ? undefined : disposeToMenu(t("guest.idle"));
      connectToRoom(CHAMBER_ROOM_ID, {
        x: CHAMBER_DEFAULT_SPAWN.x,
        z: CHAMBER_DEFAULT_SPAWN.z,
      });
      hud.setStatus(
        "Returned to the Hub after 15 minutes inactive - explore again anytime"
      );
    });
  }

  game.setRoomChangeHandler((targetRoomId, spawnX, spawnZ) => {
    if (maybeArmTutorialHubWelcome(targetRoomId)) {
      beginRoomTransition(CHAMBER_ROOM_ID, "Welcome to the Hub…");
    }
    connectToRoom(targetRoomId, { x: spawnX, z: spawnZ });
  });

  game.setSignboardHoverHandler((signboard) => {
    hud.setSignboardTooltip(signboard);
  });

  hud.onReturnHome(() => {
    if (
      canReturnToLastRoom &&
      ws &&
      ws.readyState === WebSocket.OPEN &&
      !tagBlocksRoomChange()
    ) {
      canReturnToLastRoom = false;
      syncReturnHomeButton();
      beginRoomTransition(game.getRoomId(), "Returning…");
      sendReturnToLastRoom(ws);
      return;
    }
    connectToRoom(CHAMBER_ROOM_ID, {
      x: CHAMBER_DEFAULT_SPAWN.x,
      z: CHAMBER_DEFAULT_SPAWN.z,
    });
  });
  hud.onFinishTutorial(() => {
    connectToRoom(TUTORIAL_ROOM_ID, undefined, { resume: false });
  });
  hud.onResetTutorial(() => {
    void (async () => {
      const ok = await postTutorialResetProgress(
        token,
        apiUrl("/api/tutorial/reset-progress")
      );
      if (!ok) {
        hud.setStatus("Could not reset tutorial - try again.");
        return;
      }
      tutorialWelcome = undefined;
      game.setUnlockedPadInstanceIds([]);
      game.setTutorialMineHighlight(null);
      game.setTutorialAttentionCues([]);
      syncTutorialStepCoach();
      hud.setStatus("Tutorial reset - back to Mine.");
      connectToRoom(TUTORIAL_ROOM_ID, undefined, { resume: false });
    })();
  });
  hud.onLeaveShaper(() => {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    const target = readShaperReturnTarget();
    beginRoomTransition(target?.roomId ?? CHAMBER_ROOM_ID, "Returning…");
    sendReturnFromShaper(ws);
  });
  hud.setFeedbackHandlers({
    createTicket: async (kind, message, opts) => {
      const text = message.trim();
      if (!text) {
        return {
          ok: false,
          error: opts?.source === "report"
            ? "Please explain why you are reporting this message."
            : "Please enter a message.",
        };
      }
      const maxLen = opts?.source === "report" ? 400 : 700;
      if (text.length > maxLen) {
        return { ok: false, error: "Message is too long." };
      }
      if (opts?.source === "report" && !opts.report?.reportedWallet) {
        return { ok: false, error: "Invalid report." };
      }
      try {
        const { resolveApiBaseUrl } = await import("./net/apiBase.js");
        const base = resolveApiBaseUrl() || "";
        const res = await fetch(`${base}/api/feedback`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            kind,
            message: text,
            ...(opts?.source === "report"
              ? { source: "report", report: opts.report }
              : {}),
          }),
        });
        if (res.ok) {
          hud.appendChat("System", "Feedback sent. Thank you!");
          return { ok: true };
        }
        const body = (await res.json().catch(() => ({}))) as {
          error?: string;
          retryAfterMs?: number;
        };
        if (body.error === "daily_ticket_limit") {
          const err = "Daily feedback limit reached (max 3 new tickets per day).";
          hud.appendChat("System", err);
          return { ok: false, error: err };
        }
        if (res.status === 429 && typeof body.retryAfterMs === "number") {
          const s = Math.max(1, Math.ceil(body.retryAfterMs / 1000));
          const err = `Please wait ${s}s before sending again.`;
          hud.appendChat("System", `Feedback rate limit: please wait ${s}s.`);
          return { ok: false, error: err };
        }
        return { ok: false, error: "Could not send feedback right now." };
      } catch {
        return { ok: false, error: "Could not send feedback right now." };
      }
    },
    listMine: async () => {
      if (address.startsWith("guest:")) return { ok: true, tickets: [] };
      try {
        const { resolveApiBaseUrl } = await import("./net/apiBase.js");
        const base = resolveApiBaseUrl() || "";
        const res = await fetch(`${base}/api/feedback/mine`, {
          headers: { authorization: `Bearer ${token}` },
        });
        if (!res.ok) return { ok: false, error: "Could not load your feedback." };
        const data = (await res.json()) as {
          tickets?: unknown[];
          unreadCount?: number;
        };
        return {
          ok: true,
          tickets: (data.tickets ?? []) as import("./ui/hud.js").FeedbackTicketSummary[],
          unreadCount:
            typeof data.unreadCount === "number" ? data.unreadCount : undefined,
        };
      } catch {
        return { ok: false, error: "Could not load your feedback." };
      }
    },
    getTicket: async (id) => {
      try {
        const { resolveApiBaseUrl } = await import("./net/apiBase.js");
        const base = resolveApiBaseUrl() || "";
        const res = await fetch(`${base}/api/feedback/${encodeURIComponent(id)}`, {
          headers: { authorization: `Bearer ${token}` },
        });
        if (!res.ok) return { ok: false, error: "Could not open that ticket." };
        const data = (await res.json()) as { ticket?: import("./ui/hud.js").FeedbackTicketDetail };
        if (!data.ticket) return { ok: false, error: "Could not open that ticket." };
        return { ok: true, ticket: data.ticket };
      } catch {
        return { ok: false, error: "Could not open that ticket." };
      }
    },
    reply: async (id, message) => {
      const text = message.trim();
      if (!text) return { ok: false, error: "Please enter a reply." };
      if (text.length > 700) {
        return { ok: false, error: "Reply is too long (max 700 characters)." };
      }
      try {
        const { resolveApiBaseUrl } = await import("./net/apiBase.js");
        const base = resolveApiBaseUrl() || "";
        const res = await fetch(
          `${base}/api/feedback/${encodeURIComponent(id)}/messages`,
          {
            method: "POST",
            headers: {
              "content-type": "application/json",
              authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ message: text }),
          }
        );
        if (res.ok) return { ok: true };
        const body = (await res.json().catch(() => ({}))) as {
          error?: string;
          retryAfterMs?: number;
        };
        if (body.error === "ticket_closed") {
          return { ok: false, error: "This ticket is closed." };
        }
        if (res.status === 429 && typeof body.retryAfterMs === "number") {
          const s = Math.max(1, Math.ceil(body.retryAfterMs / 1000));
          return { ok: false, error: `Please wait ${s}s before sending again.` };
        }
        return { ok: false, error: "Could not send reply." };
      } catch {
        return { ok: false, error: "Could not send reply." };
      }
    },
  });
  function triggerVisibleIntentPills(): boolean {
    if (game.getBuildMode() && hud.getTeleporterConfigureTile()) {
      hud.triggerTeleporterDestinationOpen();
      return true;
    }
    if (portalEnterVisible && portalAction) {
      hud.triggerPortalEnter();
      return true;
    }
    return false;
  }

  hud.onPortalEnter(() => {
    // Already on the way: a second press would act on the tile we land on.
    if (game.isRoomChangePending()) return;
    if (
      portalAction?.kind === "door" ||
      portalAction?.kind === "teleporter" ||
      portalAction?.kind === "spectate" ||
      portalAction?.kind === "canvas-exit"
    ) {
      if (tagBlocksRoomChange()) return;
    }
    if (portalAction?.kind === "door") {
      if (arcadeGuest) return signIn.open({ through: true });
      const d = game.getStandingDoor();
      if (d) beginRoomTransition(d.targetRoomId);
      void game.triggerStandingDoorTransition();
      return;
    }
    if (portalAction?.kind === "tutorial-unlock-gate") {
      void runTutorialDoorPayFlow();
      return;
    }
    if (portalAction?.kind === "unlock-pad") {
      const { instanceId, proofMode } = portalAction;
      if (proofMode === "optimistic" || shouldOfferTutorialUnlockGate(tutorialWelcome)) {
        void (async () => {
          const ok = await runTutorialDoorPayFlow();
          if (ok) game.markUnlockPadUnlocked(instanceId);
        })();
        return;
      }
      void runUnlockPadPaymentIntentFlow(instanceId);
      return;
    }
    if (portalAction?.kind === "billboard") {
      const {
        visitUrl,
        visitName,
        miniappTargetUrl,
        campaignId,
        billboardId,
      } = portalAction;
      const displayUrl =
        visitUrl ||
        (miniappTargetUrl ? miniappTargetToHttpsUrl(miniappTargetUrl) : "");
      const reportLinkClick = (): void => {
        if (campaignId && ws && ws.readyState === WebSocket.OPEN) {
          sendCampaignLinkClick(ws, { campaignId, billboardId });
        }
      };
      if (miniappTargetUrl) {
        hud.showNavigateAwayConfirm({
          kind: "miniapp",
          url: displayUrl,
          displayName: visitName,
          onConfirm: () => {
            reportLinkClick();
            markGameReturnResume();
            openMiniappTarget(miniappTargetUrl);
          },
        });
        return;
      }
      hud.showNavigateAwayConfirm({
        kind: "external",
        url: displayUrl,
        displayName: visitName,
        onConfirm: () => {
          reportLinkClick();
          window.open(visitUrl, "_blank", "noopener,noreferrer");
        },
      });
      return;
    }
    if (portalAction?.kind === "game-banner") {
      communityGames.enterBanner(portalAction.id);
      return;
    }
    if (portalAction?.kind === "patrons-board") {
      membership.openPatrons();
      return;
    }
    if (portalAction?.kind === "overspace") {
      // No transition yet: the server answers with the launch, and only that ends in a new room.
      if (ws) sendEnterPortal(ws);
      return;
    }
    if (portalAction?.kind === "sale-display") {
      const wire =
        game.getSaleDisplayWire(portalAction.id) ??
        game.getStandingSaleDisplayBuyOffer();
      if (wire) openSaleDisplayBuy(wire);
      return;
    }
    if (portalAction?.kind === "spectate" && ws) {
      // worldcup: walk-on + intent to spectate. Show the loading screen while the server
      // drops us into the Match Pitch stands. Skip the loading screen when the stands are
      // full so a rejected request doesn't strand us on a black screen.
      if (!portalAction.full) beginRoomTransition(portalAction.matchId);
      sendRequestSpectate(ws, portalAction.matchId);
      return;
    }
    if (
      (portalAction?.kind === "canvas-exit" || portalAction?.kind === "teleporter") &&
      ws
    ) {
      if (portalAction.kind === "teleporter") {
        const tp = game.getStandingTeleporter();
        if (tp) {
          const hereRoom = normalizeRoomId(game.getRoomId());
          const destRoom = normalizeRoomId(tp.targetRoomId);
          const hubWelcome = maybeArmTutorialHubWelcome(tp.targetRoomId);
          if (destRoom !== hereRoom) {
            beginRoomTransition(
              tp.targetRoomId,
              hubWelcome ? "Welcome to the Hub…" : undefined,
              { skipPortalMin: true }
            );
          }
        }
      }
      sendEnterPortal(ws);
    }
  });

  hud.onReturnToLobby(() => {
    disposeToMenu();
  });

  hud.onReconnect(() => {
    if (disposed) return;
    stopAutoReconnect();
    manualReconnectAttempt = true;
    hud.setReconnectOffer(false);
    hud.setStatus("Connecting…", { sticky: true });
    connectToRoom(CHAMBER_ROOM_ID, undefined, { resume: true, silent: true });
  });

  hud.onDisconnectExit(() => {
    disposeToMenu();
  });

  if (streamMode) {
    connectToRoom(PIXEL_ROOM_ID, {
      x: PIXEL_DEFAULT_SPAWN.x,
      z: PIXEL_DEFAULT_SPAWN.z,
    });
  } else {
    const initialRoomId = resolveInitialRoomId();
    const useTutorialEntry =
      sessionNimiqPay && opts?.needsTutorial === true && !streamMode;
    connectToRoom(initialRoomId, undefined, {
      // An explicit room link wins on entry. Later reconnects still resume the current room.
      resume: !useTutorialEntry && !isInviteLobbyRoomId(initialRoomId) && !query.get("room")?.trim(),
      blackout: true,
      ...(opts?.stay ? { was: opts.stay.guest, wasToken: opts.stay.token } : {}),
      ...(opts?.start ? { start: opts.start } : {}),
    });
  }

  syncBuildHud();

  chatInput = hud.getChatInput();
  // Feed the whisper recipient typeahead with the players you can currently see; recent
  // whisper partners are tracked inside the HUD. Picks resolve by address.
  hud.setWhisperRosterProvider(() => ({
    players: lastPlayers,
    selfAddress,
  }));
  chatInput.addEventListener("keydown", (e) => {
    e.stopPropagation();
  });

  // Whisper entry now lives in the HUD chat field: "/w" opens a recipient typeahead and
  // "/r " targets your last partner, both committing to a sticky "To X:" pill (see hud.ts).
  // Here we only send: to the active whisper target when one is set, else public chat. When
  // the picker is open it consumes Enter (stopImmediatePropagation) so this never fires.
  chatInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      notifyChatNotTyping();
      const t = chatInput!.value.trim();
      chatInput!.value = "";
      if (t) {
        if (tutorialSocialSuppressed) return;
        if (!say(t, hud.getWhisperTarget())) chatInput!.value = t;
      }
      // Keep focus while a sticky whisper target is active so conversations flow;
      // otherwise close the composer as before.
      if (!hud.getWhisperTarget()) {
        chatInput!.blur();
      }
      e.preventDefault();
    }
  });
  chatInput.addEventListener("input", onChatComposing, { signal: ac.signal });
  chatInput.addEventListener("blur", () => notifyChatNotTyping(), {
    signal: ac.signal,
  });

  /** Mobile: dismissing the keyboard often leaves the input focused; taps then reopen it. */
  if (isCoarsePointer) {
    chatInput.setAttribute("inputmode", "none");
    const onChatInputModeFocus = (): void => {
      chatInput.removeAttribute("inputmode");
    };
    const onChatInputModeBlur = (): void => {
      chatInput.setAttribute("inputmode", "none");
    };
    chatInput.addEventListener("focus", onChatInputModeFocus, { signal: ac.signal });
    chatInput.addEventListener("blur", onChatInputModeBlur, { signal: ac.signal });

    const onWindowPointerDownBlurChat = (e: PointerEvent): void => {
      if (e.button !== 0 || disposed) return;
      if (document.activeElement !== chatInput) return;
      const t = e.target;
      if (!(t instanceof Node)) return;
      const chatShell = chatInput.closest(".hud-bottom-left");
      if (chatShell?.contains(t)) return;
      chatInput.blur();
    };
    window.addEventListener("pointerdown", onWindowPointerDownBlurChat, {
      capture: true,
      signal: ac.signal,
    });
  }

  window.addEventListener(
    "keydown",
    (e) => {
      if (connected?.takesKeys()) return;
      const ae = document.activeElement;
      const tag = ae?.tagName ?? "";
      const inFormField =
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        (ae instanceof HTMLElement && ae.isContentEditable);
      if (visitor) {
        if (inFormField || e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
        if (e.key === "e" || e.key === "E") visitor.toggleEmojis();
        else if (e.key !== " " || isCoarsePointer || keyboardFocus.onControl() || !triggerVisibleIntentPills()) return;
        e.preventDefault();
        return;
      }
      if (voxelTextEditor.handleKey(e)) {
        e.preventDefault();
        return;
      }
      if (
        ownEdits.undoOn &&
        game.getBuildMode() &&
        (e.ctrlKey || e.metaKey) &&
        !e.shiftKey &&
        !e.altKey &&
        e.key.toLowerCase() === "z" &&
        !isTextField(ae)
      ) {
        e.preventDefault();
        if (!e.repeat) undoBuild();
        return;
      }
      if (
        game.getBuildMode() &&
        !inFormField &&
        !e.altKey &&
        (e.key === "m" || e.key === "M")
      ) {
        if (game.tryToggleRepositionWithKeyboard()) {
          e.preventDefault();
          // Same as the Move button: the toolbar goes, the hint comes.
          if (game.isRepositioning()) {
            editingTile = null;
            hud.hideObjectEditPanel();
            syncBuildHud();
          } else {
            reopenMovedBlock();
          }
          return;
        }
      }
      if (
        !inFormField &&
        !e.altKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.repeat
      ) {
        const k = e.key;
        if (k === "c" || k === "C") {
          hud.toggleOwnPlayerProfile();
          e.preventDefault();
          return;
        }
        if ((k === " " || k === "Spacebar") && !isCoarsePointer && !keyboardFocus.onControl()) {
          if (triggerVisibleIntentPills()) {
            e.preventDefault();
            return;
          }
        }
        const isGuest = selfAddress.startsWith("guest:");
        if (!isGuest) {
          if (k === "y" || k === "Y") {
            hud.toggleAchievementsPanel();
            e.preventDefault();
            return;
          }
          if (k === "o" || k === "O") {
            if (!roomsModal.hidden) closeRoomsModal();
            else openRoomsModal();
            e.preventDefault();
            return;
          }
        }
      }
      if (e.key === "Enter") {
        const ae = document.activeElement;
        if (ae === chatInput) return;
        if (
          ae &&
          (ae.tagName === "INPUT" ||
            ae.tagName === "TEXTAREA" ||
            ae.tagName === "SELECT")
        ) {
          return;
        }
        if (keyboardFocus.onControl()) return; // Enter presses it.
        if (hud.isChatHiddenForTutorial()) return;
        e.preventDefault();
        if (hud.isChatMinimized()) {
          hud.setChatMinimized(false);
        }
        chatInput.focus();
        return;
      }
      if (e.key === "Escape") {
        if (document.activeElement === chatInput) return;
        if (backOutOfBuild()) {
          e.preventDefault();
          return;
        }
        game.clearSelectedBlock();
        return;
      }
      if (
        (e.key === "i" || e.key === "I") &&
        !inFormField &&
        !e.altKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.repeat
      ) {
        if (hud.toggleUsableBag()) e.preventDefault();
        return;
      }
      if (e.key === "f" || e.key === "F") {
        if (inFormField) return;

        const isCanvas = normalizeRoomId(game.getRoomId()) === CANVAS_ROOM_ID;
        if (isCanvas || !roomAllowExtraFloor) return;
        
        game.setFloorExpandMode(!game.getFloorExpandMode());
        syncBuildHud();
        return;
      }
      if (e.key === "b" || e.key === "B") {
        if (inFormField) return;

        const isCanvas = normalizeRoomId(game.getRoomId()) === CANVAS_ROOM_ID;
        if (
          isCanvas ||
          isPixelRoomId(game.getRoomId()) ||
          (!roomAllowPlaceBlocks)
        ) {
          game.showSelfRefusal(t("refused.room"));
          return;
        }
        
        const next = !game.getBuildMode();
        game.setBuildMode(next);
        if (!next) {
          editingTile = null;
          hud.hideObjectEditPanel();
          game.clearSelectedBlock();
          syncObjectPrefabModes("prefab");
          saleDisplayMoveId = null;
          saleDisplayPathPick = null;
          saleDisplayPanels.hidePathPickBar();
          syncSaleDisplayBuildFloorPick();
          hud.setRoomEditCaps({
            allowPlaceBlocks: roomAllowPlaceBlocks,
            allowExtraFloor: roomAllowExtraFloor,
          });
        }
        syncBuildHud();
      }
      // Build hotbar: 1–9 pick a slot, Shift+1–6 switch category, Tab toggles options.
      if (
        (game.getBuildMode() || game.getFloorExpandMode()) &&
        !inFormField &&
        !e.altKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        /^Digit[1-9]$/.test(e.code)
      ) {
        const n = Number(e.code.slice(5));
        const handled = e.shiftKey
          ? hud.selectBuildDockMenuEntry(n)
          : hud.selectBuildDockSlot(n);
        if (handled) {
          e.preventDefault();
        }
        return;
      }
      if (
        (game.getBuildMode() || game.getFloorExpandMode()) &&
        !inFormField &&
        e.key === "Tab" &&
        !keyboardFocus.inUse() &&
        !e.altKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.shiftKey
      ) {
        if (hud.toggleBuildOptions()) {
          e.preventDefault();
        }
        return;
      }
      if (game.getBuildMode() && !inFormField) {
        const k = e.key;
        if (k === "d" || k === "D") {
          if (hud.isObjectSelectionActive()) {
            removeSelectedPlacedObject();
          }
          e.preventDefault();
          return;
        }
        if (k === "r" || k === "R") {
          if (hud.isGateModeActive() && hud.rotateRampToward(1)) {
            e.preventDefault();
            return;
          }
          if (game.cycleBillboardInteractionYaw(1)) {
            e.preventDefault();
            return;
          }
          if (hud.rotateRampToward(1)) {
            e.preventDefault();
            return;
          }
        }
      }
    },
    { signal }
  );

  hud.onFullscreenToggle(() => {
    void (async () => {
      if (document.fullscreenElement) {
        await document.exitFullscreen().catch(() => {});
        return;
      }
      if (isPseudoFullscreenActive()) {
        setPseudoFullscreen(false);
        return;
      }
      if (typeof window !== "undefined" && window.nimiqPay != null) {
        requestMiniAppImmersiveLayout();
      }
      const entered = await tryRequestFullscreen();
      if (!entered) {
        setPseudoFullscreen(true);
      }
    })();
  });

  let last = performance.now();
  /** Smoothed inter-RAF cadence (Hz); reflects how often `loop` runs, not monitor refresh. */
  let debugDispHzSmoothed = 60;
  /** Smoothed previous-frame RAF callback duration (ms); CPU/work in the game loop. */
  let debugLoopMsSmoothed = 16.67;
  /** Previous RAF callback wall (ms); used before this frame's `loopEnd` is known. */
  let prevRafCallbackMsForDebugFps = 16.67;

  function loop(now: number): void {
    if (disposed) return;
    const loopStart = performance.now();
    const rawDelta = now - last;
    /** Inter-RAF spacing for sim + HUD; clamp non-positive (clock blips) and huge tab-background gaps. */
    let rawMs = rawDelta;
    if (!Number.isFinite(rawDelta) || rawDelta <= 0) {
      rawMs = 1000 / 60;
    } else if (rawDelta > 120_000) {
      rawMs = 120_000;
    }
    const dt = Math.min(0.05, rawMs / 1000);
    last = now;
    if (!communityGames.hidesRoom() && !connected?.hidesRoom() && !(game.isLeftAside() && communityGames.covers())) game.tick(dt);
    connected?.frame(now);
    syncPortalEnterButton();
    syncBuildSelectionAnchor();
    hud.setPrefabReplaceNote(game.getPrefabReplaceNote());
    syncSignBubbleAnchor();
    // Not during a room change: the players under the cards are leaving, or not shown yet.
    const hideGameCalls =
      hud.isActionWheelOpen() || game.isRoomChangePending() || game.isRoomWarping();
    hud.setGameCalls(hideGameCalls ? [] : [...waveCards.cards(now), ...communityGames.cards(), ...(connected?.calls() ?? []), ...game.getGameCalls()]);
    if (worldcupBallEdgeMarker) {
      if (
        worldcupIsFieldLikeRoomId(worldcupCurrentRoomId) &&
        !worldcupSpectating
      ) {
        const { w, h } = game.getCanvasHostSize();
        worldcupBallEdgeMarker.update(
          game.getPrimaryWorldcupBallScreenPosition(),
          { width: w, height: h }
        );
      } else {
        worldcupBallEdgeMarker.hide();
      }
    }
    if (mosquitoTagEdgeMarkers) {
      const self = selfAddress || address;
      const targets = participantEdgeTargets(lastMosquitoTag, self);
      if (targets.length === 0) {
        mosquitoTagEdgeMarkers.hide();
      } else {
        const screens = [];
        for (const target of targets) {
          const pos = game.getPlayerScreenPosition(target.address);
          if (!pos) continue;
          screens.push({ ...pos, isHolder: target.isHolder });
        }
        const { w, h } = game.getCanvasHostSize();
        mosquitoTagEdgeMarkers.update(screens, { width: w, height: h });
      }
    }
    sampleCampaignImpressions(now);
    if (hud.isActionWheelOpen()) {
      const ea = game.getSelfScreenPosition(0.45);
      const pos = game.getSelfPosition();
      const floor = pos ? snapFloorTile(pos.x, pos.z) : null;
      hud.setActionWheelAnchor(ea ? ea.x : null, ea ? ea.y : null, floor);
    }
    if (hud.isDebugPanelVisible()) {
      const rawClamped = Math.min(400, Math.max(1, rawMs));
      const instHz = 1000 / rawClamped;
      debugDispHzSmoothed = debugDispHzSmoothed * 0.9 + instHz * 0.1;
      const loopClamped = Math.min(400, Math.max(0.5, prevRafCallbackMsForDebugFps));
      debugLoopMsSmoothed = debugLoopMsSmoothed * 0.9 + loopClamped * 0.1;
      const d = game.getDebugStats();
      const b = d.bounds;
      const pos = d.selfPosition;
      const posStr = pos
        ? `${pos.x.toFixed(2)}, ${pos.y.toFixed(2)}, ${pos.z.toFixed(2)}`
        : "-";
      const wsLabel = (() => {
        if (!ws) return "-";
        switch (ws.readyState) {
          case WebSocket.CONNECTING:
            return "connecting";
          case WebSocket.OPEN:
            return "open";
          case WebSocket.CLOSING:
            return "closing";
          default:
            return "closed";
        }
      })();
      hud.setDebugText(
        [
          `room: ${d.roomId}`,
          `bounds: x [${b.minX}…${b.maxX}]  z [${b.minZ}…${b.maxZ}]`,
          `doors: ${d.doorCount}   obstacles: ${d.obstacleCount}   extra floor: ${d.extraFloorCount}`,
          `mesh residency: ${d.meshResidentChunkCount} chunks · live blocks ${d.liveBlockMeshCount}/${d.obstacleCount} · floor ${d.walkableFloorMeshCount} · Q ${d.meshBuildPendingCount}`,
          `avatars: ${d.avatarCount} (${d.remotePlayerCount} remote)`,
          `pos: ${posStr}`,
          `zoom: ${d.zoomFrustum.toFixed(2)}   fog: ${d.fogEnabled ? "on" : "off"} (${d.fogInner.toFixed(1)} / ${d.fogOuter.toFixed(1)})`,
          `mode: ${d.buildMode ? "build" : d.floorExpandMode ? "floor+" : "walk"}`,
          `ws: ${wsLabel}   ${debugDispHzSmoothed.toFixed(0)}Hz disp · ${debugLoopMsSmoothed.toFixed(1)}ms loop`,
          ...(game.getCameraJitterHudLine()
            ? [game.getCameraJitterHudLine()!]
            : []),
        ].join("\n")
      );
    }
    const loopEnd = performance.now();
    const rafCallbackMs = loopEnd - loopStart;
    if (hud.isPerfHudEnabled()) {
      hud.feedPerfHudFrame(now);
    }
    prevRafCallbackMsForDebugFps = rafCallbackMs;
    rafId = requestAnimationFrame(loop);
  }
  rafId = requestAnimationFrame(loop);

  window.addEventListener(
    "beforeunload",
    () => {
      if (disposed) return;
      disposed = true;
      cleanupResources();
    },
    { once: true }
  );
}
