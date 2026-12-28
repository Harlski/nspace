import {
  blockColorRgbToHueDeg,
  clampColorRgb,
  clampCubeRotStep,
  cubeRotStepLabel,
  cubeRotationForPlainCube,
  normalizeCubeRotation,
  clampHexRadiusScale,
  clampPyramidBaseScale,
  clampSphereRadiusScale,
  DEFAULT_BLOCK_COLOR_RGB,
  formatColorRgbHex,
  hueDegToBlockColorRgb,
  isPlainCubeTerrain,
  normalizeBlockPrismParts,
  resolveBlockColorRgb,
  resolveTeleporterPillarColorRgb,
  TELEPORTER_DEFAULT_PILLAR_COLOR_RGB,
  roomBgColorFromRgb,
  roomBgHueDegToRgb,
  ROOM_BG_NEUTRAL_RGB,
  type RoomBgNeutralId,
} from "../game/blockStyle.js";
// worldcup: seasonal soccer (feature-flagged, deletable). Country names also label the year-round profile flag chip.
import { WORLDCUP_ENABLED as WORLDCUP_ENABLED_CLIENT } from "../worldcup/config.js";
import { countryName } from "../worldcup/countries.js";
import type { Game } from "../game/Game.js";
import type {
  TutorialCoachState,
  TutorialCoachStep,
} from "../tutorial/flow.js";
import { TUTORIAL_ROOM_ID } from "../tutorial/flow.js";
import {
  formatLunaAsNimLabel,
  nimAmountToLuna,
} from "../unlockPad/nimLuna.js";
import {
  appendTextWithFlags,
  codeFromFlagEmoji,
  createFlagImg,
  flagAssetUrl,
  MOSQUITO_EMOJI,
  mosquitoAssetUrl,
  mosquitoNeedsTwemoji,
} from "./flags.js";
import { GameCallCards, type GameCall, type GameCallHandler } from "./gameCallCards.js";
import { ACTION_WHEEL_EMOTES } from "./emoteWheelEmotes.js";
import { profileFlagChipLabels } from "./profileFlagChip.js";
import { cleanUsernameInput, USERNAME_MAX_LEN } from "../auth/usernameConstants.js";
import { GATE_AUTH_MAX } from "../game/gateAuth.js";
import { normalizeWalletKey, type FloorTile } from "../game/grid.js";
import {
  equalSectors,
  polarToXy,
  hexApothem,
  hexSegmentPath,
  hexPolygonPath,
  emotePageCount,
  emotePageSlice,
  nextPage,
} from "./actionWheelGeometry.js";
import type { PlayerState } from "../types.js";
import {
  BILLBOARD_ADVERTS_CATALOG,
  BILLBOARD_MAX_ADVERT_SLOTS,
} from "../game/billboardAdvertsCatalog.js";
import { BILLBOARD_VERTICAL_PLACEMENT_TEMP_DISABLED } from "../game/billboardPlacementFlags.js";
import {
  DEFAULT_BILLBOARD_CHART_FALLBACK_ADVERT_ID,
} from "../game/billboardAdvertsCatalog.js";
import {
  drawNimBillboardCandles,
  ensureNimChartFontsLoaded,
  fetchNimBillboardOhlc,
  nimChartTitleForRange,
  NIM_BILLBOARD_CHART_H,
  NIM_BILLBOARD_CHART_W,
  type NimBillboardChartRange,
} from "../game/billboardNimChart.js";
import type {
  BillboardState,
  ObstacleProps,
  RoomBackgroundNeutral,
} from "../net/ws.js";
import { DESIGN_HEIGHT, DESIGN_WIDTH } from "../game/constants.js";
import { HUB_ROOM_ID, normalizeRoomId } from "../game/roomLayouts.js";
import telegramIconUrl from "../assets/social/telegram.svg?url";
import xIconUrl from "../assets/social/x.svg?url";
import {
  formatWalletAddressConnectAs,
  formatWalletAddressGap4,
} from "../formatWalletAddress.js";
import { walletDisplayName } from "../walletDisplayName.js";
import {
  rankWhisperCandidates,
  cycleWhisperDestination,
  findExactWhisperCandidate,
  compactWhisperAddress,
  WHISPER_PICKER_DEFAULT_LIMIT,
  type WhisperCandidate,
} from "./whisperRecipients.js";
import { remotePlayerIsNpc } from "../remotePlayerNpc.js";
import {
  NIMIQ_WALLET_URL,
  TELEGRAM_URL,
  X_URL,
  nimiqWalletRecipientDeepLink,
} from "../socialLinks.js";
import { nimiqIconUseMarkup, nimiqIconifyMarkup } from "./nimiqIcons.js";
import { chatFold } from "./chatFold.js";
import { createWorldContextMenu, type WorldContextMenuItem } from "./worldContextMenu.js";
import {
  buildOtherPlayerMenuModel,
  type OtherPlayerMenuModel,
  type OtherPlayerMenuPanelId,
  type OtherPlayerMenuRow,
} from "./otherPlayerMenuModel.js";
import { nimiqHexLoaderSvg } from "./nimiqHexLoader.js";
import {
  getMobilePlayViewportSize,
  isMobilePlayHostDocument,
  isMobilePlayLayoutPortrait,
  isNimiqPayWebViewHost,
  isVisualFullscreenActive,
  markMobileBrowserPlayHostDocument,
  markNimiqPayHostDocument,
  syncMobileOrientationClasses,
} from "./pseudoFullscreen.js";
import { shouldUseMobileBrowserPlay } from "./mobileBrowserPlay.js";
import type { OverlayBackStack } from "./overlayBackStack.js";
import { runJobsWhenIdle } from "./idleJobs.js";
import { createOnlinePlayersMenu } from "./onlinePlayersMenu.js";
import type { OnlinePlayerWire } from "../net/ws.js";
import {
  createObjectPrefabAuthoringUi,
  nimToLunaString,
  type ObjectPrefabAuthoringUi,
  type PrefabBbox,
} from "./objectPrefabAuthoring.js";
import { createPrefabDockPickerUi } from "./prefabDockPicker.js";
import {
  navigateAwayConfirmCopy,
  type NavigateAwayConfirmRequest,
} from "./navigateAwayConfirm.js";
import {
  buildDockContextParamVisible,
  type BuildDockContextParamId,
  type BuildDockContextTool,
} from "./buildDockContextParams.js";
import {
  attachPaletteHueRingArrowKeys,
  attachPaletteHueRingPointerHandlers,
  createPaletteHueRing,
  PALETTE_HUE_RING_BAND,
  PALETTE_HUE_RING_CORE,
} from "./paletteHueRing.js";
import {
  attachPaletteHueRingHexPopover,
  attachPaletteHueHexTrigger,
  closePaletteHueHexPopover,
  isPaletteHueHexPopoverTyping,
} from "./paletteHueHexPopover.js";
import {
  attachPaletteSvPickerHandlers,
  createPaletteSvPicker,
  setPaletteSvPickerRgb,
} from "./paletteSvPicker.js";
import { mountHeaderMarquee } from "./headerMarquee.js";
import { createForumPanel } from "../forum/panel.js";
import { GAME_UPDATES } from "../updates/data.js";
import { markUpdateSeen, shouldShowSplash } from "../updates/seen.js";
import { loadFirstCard, openUpdate } from "../updates/viewer.js";
import "./hudBar.css";
import {
  createPlayerMenu,
  type PlayerMenuDensity,
  type PlayerMenuItemId,
} from "./playerMenu.js";
import { createTelescopeControl } from "./telescopeControl.js";
import { createAchievementPanel } from "../achievements/panel.js";
import { localizedAchievementTitle } from "../achievements/localized.js";
import { t } from "@nspace/i18n";
import type { WorldFeatures, WorldPanel } from "../connected/shared.js";
import type { WardrobeResponse } from "../cosmetics/api.js";
import { bindCopyToClipboardControl } from "../util/copyText.js";
import { hudBarIcon } from "./hudBarIcons.js";
import { closeWindows, onWindowsChanged, topWindow, windowClosed, windowOpened } from "./oneWindow.js";
import { createUsableBag, type UsableBag } from "./usableBag.js";

/** How long a status message stays: long enough to read it. */
const STATUS_BASE_MS = 3000;
const STATUS_PER_CHAR_MS = 50;
const STATUS_MAX_MS = 9000;

/** Bottom Bar: room kept for the chat field, side margins, and the width below which it is compact. */
const HUD_BAR_CHAT_PX = 400;
const HUD_BAR_GAPS_PX = 36;
const HUD_BAR_COMPACT_BELOW_PX = 600;
/** Free width beside the menu from which Return to Hub shows its label next to the chat field. */
const HUD_BAR_RETURN_LABEL_PX = 480;

const LS_HUD_CHAT_MINIMIZED = "nspace_hud_chat_minimized";

/** Prism shape buttons (embedded in placement / object “More options” panels). Add new shapes here. */
const SHAPE_PICKER_BODY_HTML = `
    <div class="build-block-bar__popover-heading">Shape</div>
    <div class="build-block-bar-shape-popover__options build-block-bar-advanced__shape-options" role="group" aria-label="Block shape">
      <button type="button" class="tile-inspector__shape-btn tile-inspector__shape-btn--active" data-shape="cube" aria-pressed="true" aria-label="Cube">
        <svg class="tile-inspector__shape-icon" viewBox="0 0 32 32" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.6" d="M6 12l10-5 10 5v10l-10 5-10-5V12zm0 0l10 5 10-5m-10 5v10"/></svg>
        <span class="tile-inspector__shape-label">Cube</span>
      </button>
      <button type="button" class="tile-inspector__shape-btn" data-shape="hex" aria-pressed="false" aria-label="Hexagon">
        <svg class="tile-inspector__shape-icon" viewBox="0 0 32 32" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.6" d="M16 5l9.5 5.5v11L16 27l-9.5-5.5v-11L16 5z"/></svg>
        <span class="tile-inspector__shape-label">Hex</span>
      </button>
      <button type="button" class="tile-inspector__shape-btn" data-shape="pyramid" aria-pressed="false" aria-label="Pyramid">
        <svg class="tile-inspector__shape-icon" viewBox="0 0 32 32" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.6" d="M16 6L6 26h20L16 6zm0 0v8m-6 10h12"/></svg>
        <span class="tile-inspector__shape-label">Pyramid</span>
      </button>
      <button type="button" class="tile-inspector__shape-btn" data-shape="sphere" aria-pressed="false" aria-label="Sphere">
        <svg class="tile-inspector__shape-icon" viewBox="0 0 32 32" aria-hidden="true"><ellipse fill="none" stroke="currentColor" stroke-width="1.6" cx="16" cy="16" rx="9" ry="9"/><path fill="none" stroke="currentColor" stroke-width="1.2" d="M7 16h18M16 7c-5 3-5 15 0 18M16 7c5 3 5 15 0 18"/></svg>
        <span class="tile-inspector__shape-label">Sphere</span>
      </button>
      <button type="button" class="tile-inspector__shape-btn" data-shape="ramp" aria-pressed="false" aria-label="Ramp">
        <svg class="tile-inspector__shape-icon" viewBox="0 0 32 32" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.6" d="M6 24h20l-8-16H6v16z"/></svg>
        <span class="tile-inspector__shape-label">Ramp</span>
      </button>
    </div>`;

function cssHex(n: number): string {
  return `#${n.toString(16).padStart(6, "0")}`;
}

function estimateHueDegFromRgb(r255: number, g255: number, b255: number): number {
  const r = r255 / 255;
  const g = g255 / 255;
  const b = b255 / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === min) return 0;
  const d = max - min;
  let h = 0;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (max === g) h = (b - r) / d + 2 / 6;
  else h = (r - g) / d + 4 / 6;
  return (h * 360 + 360) % 360;
}

/** Inline SVG for Build mode toggle (label via text). */
const HUD_MODE_ICON_BUILD = `<svg class="hud-mode-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="6" width="14" height="12" rx="1.5" fill="none" stroke="currentColor" stroke-width="2"/><path fill="none" stroke="currentColor" stroke-width="1.8" d="M5 10h14M5 14h8m3 0h6"/></svg>`;

export type BuildBlockBarState = {
  visible: boolean;
  half: boolean;
  quarter: boolean;
  hex: boolean;
  pyramid: boolean;
  /** Pyramid only; base radius multiplier (1–1.65). */
  pyramidBaseScale: number;
  /** Hex prism only; inscribed radius multiplier (0.25–1; lower = thinner). */
  hexRadiusScale: number;
  /** Sphere only; radius multiplier (0.25–1). */
  sphereRadiusScale: number;
  sphere: boolean;
  ramp: boolean;
  rampDir: number;
  /** Plain cube only: 0–3 = 90° steps per axis. */
  cubeRotX: number;
  cubeRotY: number;
  cubeRotZ: number;
  colorRgb: number;
  // Experimental features
  claimable?: boolean;
  /** When false, mining / claimable UI is hidden (must match server admin list). */
  placementAdmin?: boolean;
};

export type FeedbackKind = "bug" | "feature" | "suggestion";

export type FeedbackTicketSummary = {
  id: string;
  kind: FeedbackKind;
  status: string;
  source?: string;
  createdAtMs: number;
  updatedAtMs: number;
  preview: string;
  unread?: boolean;
  rewardLuna?: string;
};

export type FeedbackMessageWire = {
  id: string;
  authorWallet: string;
  body: string;
  createdAtMs: number;
  isAdmin: boolean;
};

export type FeedbackTicketDetail = {
  id: string;
  kind: FeedbackKind;
  status: string;
  source?: string;
  createdAtMs: number;
  updatedAtMs: number;
  rewardLuna?: string;
  messages: FeedbackMessageWire[];
};

export type FeedbackHandlers = {
  createTicket: (
    kind: FeedbackKind,
    message: string,
    opts?: {
      source?: "report";
      report?: {
        reportedWallet: string;
        reportedDisplayName: string;
        reportedMessage: string;
        reportedAtMs?: number;
        roomId?: string;
      };
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  listMine: () => Promise<{
    ok: boolean;
    tickets?: FeedbackTicketSummary[];
    unreadCount?: number;
    error?: string;
  }>;
  getTicket: (id: string) => Promise<{
    ok: boolean;
    ticket?: FeedbackTicketDetail;
    error?: string;
  }>;
  reply: (id: string, message: string) => Promise<{ ok: boolean; error?: string }>;
};

export function createHud(
  root: HTMLElement,
  opts?: {
    showDebug?: boolean;
    /** Hardware back / history stack for dismissible overlays (profile, etc.). */
    overlayBack?: OverlayBackStack;
    /** Fires synchronously before opening the wallet URL in a new tab (e.g. notify server). */
    onNimRecipientDeepLinkOpen?: (url: string) => void;
    /** Popup blocked or `window.open` returned null. */
    onNimRecipientDeepLinkPopupBlocked?: () => void;
    /** Bearer JWT for the signed-in player (e.g. saving public profile message). */
    getGameAuthToken?: () => string | null;
    /** Self profile flags refreshed (mining restriction, etc.). */
    onSelfProfileFlags?: (flags: { miningBanned?: boolean }) => void;
    isGameAdmin?: () => boolean;
    /** True when this game session was authenticated via Nimiq Pay (server verify), not `window.nimiqPay`. */
    didSessionUseNimiqPay?: () => boolean;
    /**
     * Latest room `PlayerState` for this wallet (compact, spaces stripped, uppercased).
     * Used to show the Nimiq Pay badge on *other* players’ profiles.
     */
    playerUsesNimiqPayInRoom?: (compactWalletKey: string) => boolean;
    /** Secret FPS / latency HUD toggled from the brand modal (five taps on the title). */
    onPerfHudEnabledChange?: (enabled: boolean) => void;
    /** Debug stats panel (identicon toggle) shown/hidden; host uses it to drive RTT pings. */
    onDebugPanelVisibleChange?: (visible: boolean) => void;
    /** Render a country code (ISO alpha-2) as its flag emoji; omit to hide all flag UI. */
    flagEmojiFor?: (code: string) => string;
    /** Self clicked the profile flag chip → open the country picker (host owns the modal). */
    onEditOwnCountry?: () => void;
    /** After Wardrobe equip/unequip - host may refresh local loadout preview. */
    onCosmeticLoadoutChanged?: () => void;
    /** Preview a slot on the local avatar (client-only); undefined reverts that slot. */
    onCosmeticPreviewSlot?: (
      slot: "aura" | "nameplate" | "chatBubble" | "trail",
      presetId: string | null | undefined
    ) => void;
    onCosmeticRevertAllPreview?: () => void;
    onCosmeticPreviewCanvas?: (canvas: HTMLCanvasElement | null, wallet: string) => void;
    onCosmeticPreviewCosmeticsChange?: (
      presets: Partial<
        Record<"aura" | "nameplate" | "chatBubble" | "trail", string | null>
      >
    ) => void;
    /** Client UI milestones (profile, wardrobe, emotes, sign read) - host sends WS to server. */
    onAchievementUiSignal?: (
      kind:
        | "open_profile"
        | "open_wardrobe"
        | "send_emote"
        | "flag_emote"
        | "open_signboard"
        | "view_other_profile"
        | "open_shop"
        | "try_sale_display",
      detail?: {
        signboardId?: string;
        authorAddress?: string;
        profileAddress?: string;
      }
    ) => void;
  }
): {
  /** A short message under the top UI. It fades by itself; `sticky` ones wait for the next call. */
  setStatus: (s: string, opts?: { sticky?: boolean }) => void;
  /** The message on screen now, or "". */
  getStatus: () => string;
  appendChat: (
    from: string,
    text: string,
    opts?: {
      fromAddress?: string | null;
      profileIsSelf?: boolean;
      /** Slightly muted styling (e.g. server backlog on welcome). */
      historical?: boolean;
      /** When true, skip rapid duplicate suppression for system lines (backlog replay). */
      skipSystemDedup?: boolean;
      cosmeticBubbleClass?: string | null;
      /** land: a line of the space chat opened with `setSpaceChat`. */
      inSpace?: boolean;
    }
  ) => void;
  /**
   * Render a private whisper inline in the world chat lane (distinct styling, no 3D bubble).
   * `direction: "in"` shows "Name whispers:"; `direction: "out"` shows "To Name:".
   */
  appendWhisper: (opts: {
    direction: "in" | "out";
    partnerAddress: string;
    partnerName: string;
    text: string;
  }) => void;
  /** Active sticky whisper target (chip) that plain chat-input messages are sent to, or null. */
  getWhisperTarget: () => { address: string; name: string } | null;
  /** Clear the active whisper target chip (back to public chat). */
  clearWhisperTarget: () => void;
  /**
   * Supplies the current room roster + self address to the whisper recipient typeahead
   * (the `/w` picker and `/r` fallback). Recent whisper partners are tracked internally.
   */
  setWhisperRosterProvider: (
    fn: () => { players: readonly PlayerState[]; selfAddress: string }
  ) => void;
  /** Clears world + system chat panels; call before applying server `chatBacklog` on `welcome`. */
  resetRoomChatDom: () => void;
  /**
   * land: open a tab for the chat of the space you stand in, or close it (null). With `fresh`
   * it starts empty, showing `emptyHint` until there are lines; without, only the title changes.
   * Whispers stay in view either way.
   */
  setSpaceChat: (title: string | null, fresh: boolean, emptyHint?: string) => void;
  /** land: an entry in the build menu for placing one of your own rooms, or none (null). */
  setBuildRooms: (entry: { label: string; open: () => void } | null) => void;
  /** land: what you type goes to the space, not to everyone on the map. */
  isSpaceChatChosen: () => boolean;
  getChatInput: () => HTMLInputElement;
  /** Player hid the chat via minimize; persisted in localStorage until cleared. */
  isChatMinimized: () => boolean;
  setChatMinimized: (minimized: boolean) => void;
  /** On a phone: close the chat for as long as a game needs the room. The player can still open it. */
  makeRoomForGame: (on: boolean) => void;
  /**
   * Force-hide the entire chat row (composer + log + restore chip). Used during the
   * Tutorial Room lesson; does not change the player's persisted minimize preference.
   */
  setChatHiddenForTutorial: (hidden: boolean) => void;
  isChatHiddenForTutorial: () => boolean;
  onFullscreenToggle: (fn: () => void) => void;
  setReturnHomeVisible: (visible: boolean, lastRoom?: boolean) => void;
  /** Hide Player Menu room-change rows (Tag Room Lock). */
  setRoomNavLocked: (locked: boolean) => void;
  setPortalEnterVisible: (visible: boolean) => void;
  setPortalEnterScreenPosition: (x: number, y: number) => void;
  /** Same pill as portal Enter; use for “Visit …” on billboard tiles. */
  setPortalEnterLabel: (text: string) => void;
  /** Cards above players with an open Challenge or Tag Call. */
  setGameCalls: (calls: readonly GameCall[]) => void;
  onGameCallAction: (
    fn: GameCallHandler | null
  ) => void;
  /** Build-mode configure pill anchored on the selected teleporter tile. */
  setTeleporterSetVisible: (visible: boolean) => void;
  setTeleporterSetScreenPosition: (x: number, y: number) => void;
  onTeleporterSetClick: (fn: (() => void) | null) => void;
  triggerTeleporterDestinationOpen: () => void;
  getTeleporterConfigureTile: () => { x: number; z: number; y: number } | null;
  onTeleporterDestinationSummaryClick: (fn: (() => void) | null) => void;
  /** Action Wheel: radial self-menu around the player (right-click / long-press self). */
  showActionWheel: (
    anchorX: number,
    anchorY: number,
    handlers: {
      onEmote: (emoji: string) => void;
      onJoinFreePlayField: () => void;
      /** worldcup: toggle an open 1v1 Challenge ("1v1 → … → This room"). */
      onToggleChallenge?: () => void;
      /** Open / return to the player's private Play Space + share ("Invite" / "Private Room"). */
      onOpenPlaySpace?: () => void;
      /** Open the Rooms modal ("Home → My Rooms"). */
      onOpenRooms?: () => void;
      /** Tag Room Lock: disable room-changing Action Wheel leaves. */
      roomNavLocked?: boolean;
      /** worldcup: is a Challenge currently raised (toggle shows Cancel)? */
      challengeActive?: boolean;
      /** worldcup: may a Challenge be raised here (false on the pitch / mid-Match)? */
      challengeAvailable?: boolean;
      /** directInvite: the player is already in a Play Space (Invite re-opens its share). */
      directInviteActive?: boolean;
      /** Guest session - trim the wheel (confined to the Play Space). */
      isGuest?: boolean;
      /** Show the Games Sector (Soccer and/or Mosquito Tag). */
      gamesAvailable?: boolean;
      /** Show Soccer entries and the 1v1 shortcut (World Cup flag). */
      soccerAvailable?: boolean;
      /** Mosquito Tag on the Games Wheel (not the 1v1 Wheel). */
      mosquitoTag?: {
        available: boolean;
        phase: "idle" | "calling" | "countdown" | "playing" | "result";
        isCaller: boolean;
        isJoiner: boolean;
        canStart: boolean;
        onAction: (
          action: "raise" | "cancel" | "join" | "leave" | "start"
        ) => void;
      };
      /** Community games that can be started here. */
      communityGames?: readonly { id: string; icon: string; title: string }[];
      onStartGame?: (id: string) => void;
    },
    /** Snapped floor tile when opened; wheel closes after the player walks to another tile. */
    openedAtFloor?: FloorTile | null
  ) => void;
  hideActionWheel: () => void;
  setActionWheelAnchor: (
    x: number | null,
    y: number | null,
    /** Current snapped floor tile (same frame as screen coords); closes wheel if tile changed. */
    currentFloor?: FloorTile | null
  ) => void;
  isActionWheelOpen: () => boolean;
  /** Context menu on another human player (right-click / long-press avatar). */
  showOtherPlayerContextMenu: (
    clientX: number,
    clientY: number,
    targets: Array<{
      address: string;
      displayName: string;
      /** worldcup: this player has an open 1v1 Challenge (enables the Accept row). */
      challengeOpen?: boolean;
      /** Mosquito Tag: this player has an open Tag Call (enables Join). */
      tagCallOpen?: boolean;
      /** Allowlisted game admin (disables Freeze in Administrative). */
      targetIsGameAdmin?: boolean;
      /** Session Freeze cue for game-admin viewers. */
      targetFrozen?: boolean;
    }>,
    opts?: {
      emoteRowFirst?: boolean;
      onEmote?: () => void;
      /** worldcup: accept the picked player's open Challenge (starts a 1v1 Match). */
      onAcceptChallenge?: (address: string) => void;
      /** Join the room's open Tag Call. */
      onJoinMosquitoTag?: () => void;
      /** Community games the picked player can be asked to. */
      games?: readonly { id: string; icon: string; title: string }[];
      onPlayGame?: (gameId: string, address: string) => void;
      /** Admin Freeze / Unfreeze (`freeze` true = apply). */
      onFreeze?: (address: string, freeze: boolean) => void;
    }
  ) => void;
  hideOtherPlayerContextMenu: () => void;
  /** Close other-player context menu and profile overlay (e.g. before local move). */
  dismissOtherPlayerOverlays: () => void;
  /** Open the in-game profile card for the signed-in wallet (top bar identicon / address). */
  openOwnPlayerProfile: () => void;
  /** Open or close the signed-in player's profile card (`C`). */
  toggleOwnPlayerProfile: () => void;
  /** Open the achievements window (signed-in players). */
  openAchievementsPanel: () => void;
  /** Open or close the achievements window (`Y`). */
  toggleAchievementsPanel: () => void;
  /** Long-press on the bottom-right Player Menu opens the avatar-centred Action Wheel. */
  onPlayerMenuLongPress: (fn: () => void) => void;
  /** Show the non-blocking unlock banner when the server reports an unlock. */
  showAchievementUnlock: (payload: {
    achievementId: string;
    title: string;
    description: string;
    points: number;
    rewardDisplayName: string | null;
    totalPoints: number;
  }) => void;
  /** Show the Telescope hold-to-zoom control (full players who earned the capstone). */
  setTelescopeUnlocked: (unlocked: boolean) => void;
  onTelescopeHoldStart: (fn: () => void) => void;
  onTelescopeHoldEnd: (fn: () => void) => void;
  /**
   * Set the signed-in player's chosen country (ISO alpha-2, or null to clear). Updates the
   * profile flag chip and prepends the matching Flag Emote to the player's Emote Wheel.
   */
  setSelfCountry: (code: string | null) => void;
  onReturnHome: (fn: () => void) => void;
  onFinishTutorial: (fn: () => void) => void;
  setFinishTutorialVisible: (visible: boolean) => void;
  onResetTutorial: (fn: () => void) => void;
  setResetTutorialVisible: (visible: boolean) => void;
  /** Non-blocking top toast with optional wallet identicon (tutorial sign-in, Hub welcome). */
  showBriefToast: (text: string, opts?: { address?: string }) => void;
  /** Short pulse after a successful allowance-bound mine: remaining / ceiling. */
  showDailyEarnRemainingPulse: (remainingNim: string, ceilingNim: string) => void;
  /**
   * Full-letterbox cinematic title (tutorial step beats).
   * Queues if one is already playing; pointer-events none.
   */
  showTutorialCinematic: (title: string) => void;
  /**
   * Daily Earn exhausted: cinematic + Open Achievements CTA.
   */
  showDailyEarnLimitCinematic: () => void;
  /** Lesson-mode Tutorial Step Coach under the top HUD strip. */
  setTutorialStepCoach: (state: TutorialCoachState | null) => void;
  pulseTutorialStepCoach: (step: TutorialCoachStep) => void;
  /** In-world "Leave the Shaper" button + Player Menu return action. */
  onLeaveShaper: (fn: () => void) => void;
  /** Toggle Shaper-only chrome (the leave button + Player Menu entry). */
  setInShaper: (inShaper: boolean) => void;
  onPortalEnter: (fn: () => void) => void;
  triggerPortalEnter: () => void;
  isTeleporterModeActive: () => boolean;
  /** Layer above the world for panels that follow things in it. */
  getOverlayHost: () => HTMLElement;
  isVoxelTextModeActive: () => boolean;
  /** Picks the Text build tool, or goes back to blocks. */
  selectVoxelTextTool: (on: boolean) => void;
  /** worldcup: build-dock "Ball" prop is the active placement tool (seasonal soccer). */
  isWorldcupBallModeActive: () => boolean;
  onBuildToolSelect: (
    fn: (
      tool: "block" | "signpost" | "voxel-text" | "teleporter" | "billboard" | "gate" | "unlock-pad" | "attention-marker" | "sale-display" | "patrons-board" | "dice" | "prefab"
    ) => void
  ) => void;
  deactivateTeleporterMode: () => void;
  isGateModeActive: () => boolean;
  deactivateGateMode: () => void;
  isUnlockPadModeActive: () => boolean;
  deactivateUnlockPadMode: () => void;
  isAttentionMarkerModeActive: () => boolean;
  deactivateAttentionMarkerMode: () => void;
  isSaleDisplayModeActive: () => boolean;
  isPatronsBoardModeActive: () => boolean;
  isDiceModeActive: () => boolean;
  deactivateSaleDisplayMode: () => void;
  getAttentionMarkerHoverHeight: () => number;
  setAttentionMarkerHoverHeight: (h: number) => void;
  onAttentionMarkerHoverHeightChange: (fn: ((h: number) => void) | null) => void;
  getAttentionMarkerSizePercent: () => number;
  setAttentionMarkerSizePercent: (p: number) => void;
  onAttentionMarkerSizePercentChange: (fn: ((p: number) => void) | null) => void;
  /** Current room id for Unlock Pad Settings (proof mode lock in Tutorial Room). */
  setUnlockPadSettingsRoomId: (roomId: string) => void;
  getUnlockPadPlacementConfig: () => {
    amountLuna: string;
    recipient: string;
    buttonLabel: string;
    proofMode: "optimistic" | "payment_intent";
  };
  setRoomEntrySpawnPanelVisible: (visible: boolean) => void;
  onRoomEntrySpawnPickState: (fn: ((armed: boolean) => void) | null) => void;
  onRoomEntrySpawnUseCenter: (fn: (() => void) | null) => void;
  onRoomDeployablesAllowedChange: (fn: ((allowed: boolean) => void) | null) => void;
  setRoomDeployablesAllowedUi: (visible: boolean, allowed: boolean) => void;
  clearRoomEntrySpawnPickUi: () => void;
  isRoomEntrySpawnPickArmed: () => boolean;
  isDeployableArmed: () => boolean;
  getArmedDeployableSku: () => string | null;
  /** Docked Bag of owned Deployables (opened with I or Player Menu → Bag). */
  usableBag: UsableBag;
  /** I key: false when the Bag is unavailable (guest session). */
  toggleUsableBag: () => boolean;
  clearDeployableArm: () => void;
  showGateContextMenu: (
    clientX: number,
    clientY: number,
    opts: { onOpen: () => void }
  ) => void;
  hideGateContextMenu: () => void;
  /** Walk mode: right-click / long-press walkable tile or mineable block (uses unified world context menu). */
  showWorldTileContextMenu: (
    clientX: number,
    clientY: number,
    opts: {
      onWalkHere: (() => void) | null;
      onMine: (() => void) | null;
      onReadSign?: (() => void) | null;
    }
  ) => void;
  /** Modal reader for a signpost message (context menu “Read Sign”). */
  showSignReadModal: (signboard: {
    id: string;
    x: number;
    z: number;
    message: string;
    createdBy: string;
    createdAt: number;
  }) => void;
  /** Revert Read Sign UI after a failed `updateSignboard`. */
  reportSignReadSaveError: (code: string) => void;
  syncSignReadFromSignboards: (
    signboards: Array<{ id: string; message: string }>
  ) => void;
  syncSignboardTooltipFromSignboards: (
    signboards: Array<{
      id: string;
      x: number;
      z: number;
      message: string;
      createdBy: string;
      createdAt: number;
    }>
  ) => void;
  onReturnToLobby: (fn: () => void) => void;
  /** Open the large Rooms browser (list / join / create). */
  onRoomsOpen: (fn: () => void) => void;
  setFriendRequests(count: number): void;
  setWorldFeatures(features: WorldFeatures): void;
  onWorldPanel: (fn: (id: WorldPanel, player?: string) => void) => void;
  /** Guest toolbar: hide Rooms, show Get a Wallet instead. */
  setGuestToolbarMode: (isGuest: boolean) => void;
  /** Session token for the forum button and panel; "" (guests) hides them. */
  setForumToken: (token: string) => void;
  /**
   * After login: the cards of the newest release, once, unless the player turned that off.
   * `newPlayer`: everything is new to them, so it only counts as seen.
   */
  showUpdateSplash: (o: { newPlayer: boolean; stillWanted: () => boolean }) => Promise<void>;
  /** Something in the forum concerns this player (`forumActivity`). */
  onForumActivity: (activity: { newThread: boolean }) => void;
  /** Online menu (opened from the player count): how to ask for the list and follow someone. */
  onOnlineMenu: (handlers: {
    requestPlayers: () => void;
    goToPlayer: (address: string) => void;
    openMembership: (usedUp: boolean) => void;
  }) => void;
  /** Fresh list for the Online menu; ignored while it is closed. */
  setOnlinePlayers: (players: OnlinePlayerWire[], visitsLeft?: number) => void;
  /** Player Menu: open the Membership window. */
  onMembershipOpen: (fn: () => void) => void;
  setMembershipVisible: (visible: boolean) => void;
  /** Guest-only: open the Get a Wallet prompt. */
  onGetWalletOpen: (fn: () => void) => void;
  /** Player Menu: end wallet session (clears cache in host). */
  onPlayerMenuLogout: (fn: () => void) => void;
  /** Player Menu: end guest session (clears cache in host). */
  onPlayerMenuLeave: (fn: () => void) => void;
  /** Show/hide the persistent Play Space share (room code + QR) button. */
  setPlaySpaceShareVisible: (visible: boolean) => void;
  /** Click handler for the persistent Play Space share button. */
  onPlaySpaceShareOpen: (fn: () => void) => void;
  /** Confirmed from a room listed on a player profile. */
  onProfileRoomJoin: (fn: (roomId: string) => void) => void;
  /** Build toggle: walk off / on; Objects vs Room `<select>` in the bottom dock tab row maps to build vs floor when both caps apply. */
  onPlayModeSelect: (fn: (mode: "walk" | "build" | "floor") => void) => void;
  setPlayModeState: (mode: "walk" | "build" | "floor") => void;
  /** Per-room edit caps from server welcome; disables Build / Floor when false. */
  /** Room-edit tools this player may use here; the build hotbar hides the rest. */
  setRoomBuildPerms: (perms: {
    noWalk: boolean;
    joinSpawn: boolean;
    roomSettings: boolean;
    courses: boolean;
  }) => void;
  setRoomEditCaps: (caps: {
    allowPlaceBlocks: boolean;
    allowExtraFloor: boolean;
  }) => void;
  /** Hide HUD chrome for 24/7 stream capture (`?stream=1`). */
  setStreamCinemaMode: (
    enabled: boolean,
    opts?: { showChat?: boolean; onLayout?: () => void }
  ) => void;
  /** Lower-third branding for stream / OBS viewers. */
  setStreamBroadcastOverlay: (opts: {
    visible: boolean;
    roomTitle?: string;
    subtitle?: string;
  }) => void;
  /** Top bar while stream follow spotlight is active (`?streamFollow=1`). */
  setStreamFollowBar: (opts: {
    visible: boolean;
    playerName?: string;
    /** 1 = full, 0 = drained. */
    progress?: number;
  }) => void;
  setRoomBackgroundHuePanelVisible: (visible: boolean) => void;
  syncRoomBackgroundHueRing: (
    hueDeg: number | null,
    neutral: RoomBackgroundNeutral | null
  ) => void;
  onRoomBackgroundHueAdjust: (handlers: {
    onHueDeg: (deg: number) => void;
    onPointerUp: () => void;
  }) => void;
  onRoomBackgroundNeutralPick: (
    fn: (neutral: RoomBackgroundNeutral) => void
  ) => void;
  /** Live preview only (no server) while editing room-bg hex. */
  onRoomBackgroundNeutralPreview: (
    fn: (neutral: RoomBackgroundNeutral) => void
  ) => void;
  /** Rotate ramp “toward” (placement bar or object panel when ramp is on). */
  rotateRampToward: (delta: -1 | 1) => boolean;
  showObjectEditPanel: (
    opts:
      | {
          x: number;
          z: number;
          /** Block stack Y (used for gate inspector + wire). */
          y?: number;
          passable: boolean;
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
          colorRgb: number;
          locked?: boolean;
          isAdmin?: boolean;
          /** Claimable (minable) block; preview uses gold when active. */
          claimable?: boolean;
          active?: boolean;
          /** When set, panel edits opening direction for an existing gate. */
          gate?: {
            adminAddress: string;
            authorizedAddresses: string[];
            exitX: number;
            exitZ: number;
          };
          gateExitDir?: number;
          /** Gate owner or room admin: opens ACL modal. */
          onEditGateAcl?: () => void;
          unlockPad?: {
            amountLuna: string;
            recipient: string;
            buttonLabel: string;
            proofMode: "optimistic" | "payment_intent";
            instanceId: string;
          };
          onUnlockPadConfigChange?: (cfg: {
            amountLuna: string;
            recipient: string;
            buttonLabel: string;
            proofMode: "optimistic" | "payment_intent";
          }) => void;
          onPropsChange: (p: ObstacleProps) => void;
          onRemove: () => void;
          onMove: () => void;
          onClose: () => void;
        }
      | {
          x: number;
          z: number;
          teleporterEdit: {
            pending: boolean;
            destRoomId: string;
            destX: number;
            destZ: number;
            /** Source tile stack level (for server pair placement). */
            y: number;
            /** True when this teleporter is linked to another in the same room (bidirectional). */
            isBidirectionalPair?: boolean;
            /** Room the player is standing in; pick-by-click only applies when destination room matches. */
            currentRoomId: string;
            roomOptions: Array<{
              id: string;
              displayName: string;
              isPublic: boolean;
              playerCount: number;
              isOfficial: boolean;
              isBuiltin: boolean;
            }>;
            onOpenDestinationPicker: () => void;
            onRecolor?: (colorRgb: number) => void;
            colorRgb: number;
            onCommitDestination: (
              destRoomId: string,
              destX: number,
              destZ: number
            ) => void;
          };
          onRemove: () => void;
          onMove: () => void;
          onClose: () => void;
        }
      | {
          x: number;
          z: number;
          billboardSelection: {
            id: string;
            /** False for viewers who are not the placer and not admin (server enforces too). */
            canModify: boolean;
            /** Instead of "Billboard". */
            title?: string;
            /** Left out when there is nothing to edit. */
            onEdit?: () => void;
            /** Shows the two turn buttons. */
            onRotate?: (delta: -1 | 1) => void;
            onMove: () => void;
            onRemove: () => void;
            onClose: () => void;
          };
        }
      | {
          x: number;
          z: number;
          saleDisplaySelection: {
            id: string;
            onEdit: () => void;
            onMove: () => void;
            onRemove: () => void;
            onClose: () => void;
          };
        }
      | {
          x: number;
          z: number;
          attentionMarkerSelection: {
            hoverHeight: number;
            sizePercent: number;
            colorRgb: number;
            onMove: () => void;
            onRemove: () => void;
            onClose: () => void;
          };
        }
  ) => void;
  hideObjectEditPanel: () => void;
  /** True while a placed object / billboard is selected in build mode. */
  isObjectSelectionActive: () => boolean;
  /** Clear map selection + close selection satellites (context card, selection hue). */
  onObjectSelectionDismiss: (fn: (() => void) | null) => void;
  /** Delete the currently selected placed object (same as D on desktop). */
  onSelectedObjectDelete: (fn: (() => void) | null) => void;
  /** Standalone modal: edit up to {@link GATE_AUTH_MAX} wallets allowed to open a gate. */
  showGateAclEditor: (opts: {
    x: number;
    z: number;
    y: number;
    adminAddress: string;
    addresses: string[];
    players: readonly PlayerState[];
    onSave: (addresses: string[]) => void;
  }) => void;
  hideGateAclEditor: () => void;
  setTeleporterEditFields: (p: {
    destRoomId: string;
    destX: number;
    destZ: number;
  }) => void;
  setObjectPanelProps: (p: ObstacleProps) => void;
  /** Refresh teleporter selection preview + status after server updates the tile. */
  refreshTeleporterObjectSelection: (opts: {
    pending: boolean;
    isBidirectionalPair?: boolean;
    x: number;
    z: number;
    y: number;
  }) => void;
  /** After server applies destination, align dirty baseline with current draft. */
  ackTeleporterDestinationBaseline: () => void;
  onBuildPlacementStyle: (
    fn: (patch: {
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
      claimable?: boolean;
    }) => void
  ) => void;
  /** Live floor tile tint while expanding room floor (build dock floor hue ring). */
  onFloorPlacementColor: (fn: (colorRgb: number) => void) => void;
  /** N×N floor paintbrush size (1 or 2). */
  onFloorBrushSize: (fn: (size: 1 | 2) => void) => void;
  /** Floor dock: No-Walk Floor brush (paint/clear No-Walk Floor tiles). */
  onNoWalkFloorBrush: (fn: (active: boolean) => void) => void;
  setBuildBlockBarState: (state: BuildBlockBarState) => void;
  /** Switch Objects-scope dock category (Terrain / Props / Buildings / Prefab). */
  selectBuildDockCategory: (
    cat: "terrain" | "props" | "buildings" | "prefab"
  ) => boolean;
  refreshBuildDockToolStrip: () => void;
  /** Build hotbar: pick the Nth visible slot (1-based). False when there is no such slot. */
  selectBuildDockSlot: (n: number) => boolean;
  /** Build hotbar: pick the Nth category menu entry (1–4 objects, 5–6 room). */
  selectBuildDockMenuEntry: (n: number) => boolean;
  /** Build hotbar: open/close the options popover. False when the dock is hidden. */
  toggleBuildOptions: () => boolean;
  /** Escape in build: closes the hotbar menu or options popover. True when something closed. */
  dismissBuildTransient: () => boolean;
  /** Viewport position of the selected object (anchors the selection toolbar); null clears. */
  setBuildSelectionAnchor: (pt: { x: number; y: number } | null) => void;
  refreshPrefabAuthoringChrome: () => void;
  setPrefabSnapshotForThumb: (
    fn: ((designId: string) => import("../game/designFootprint.js").DesignSnapshotV1 | null) | null
  ) => void;
  isSignpostModeActive: () => boolean;
  isBillboardModeActive: () => boolean;
  isObjectPrefabSaveModeActive: () => boolean;
  isObjectPrefabPlaceModeActive: () => boolean;
  isObjectPrefabToolActive: () => boolean;
  onPrefabPlaceRotate: (fn: ((delta: -1 | 1) => void) | null) => void;
  onPrefabPlaceConfirm: (fn: (() => void) | null) => void;
  onPrefabPlaceCancel: (fn: (() => void) | null) => void;
  setPrefabPlacePreviewChrome: (state: {
    armed: boolean;
    canConfirm: boolean;
  }) => void;
  onPrefabDesignManage: (
    fn:
      | ((
          action: import("./prefabDockPicker.js").PrefabDesignManageAction,
          design: import("../net/ws.js").DesignWire
        ) => void)
      | null
  ) => void;
  getObjectPrefabAuthoringUi: () => ObjectPrefabAuthoringUi;
  deactivateSignpostMode: () => void;
  promptSignpostMessage: (x: number, z: number) => void;
  onSignpostPlace: (fn: (x: number, z: number, message: string) => void) => void;
  onSignpostUpdate: (
    fn: (signboardId: string, message: string) => void
  ) => void;
  promptBillboardPlace: (
    x: number,
    z: number,
    draft?: {
      orientation: "horizontal" | "vertical";
      yawSteps: number;
      advertId: string;
      advertIds: string[];
      intervalSec: number;
      liveChartRange?: NimBillboardChartRange;
      liveChartFallbackAdvertId?: string;
      liveChartRangeCycle?: boolean;
      liveChartCycleIntervalSec?: number;
      billboardSourceTab?: "images" | "other";
    }
  ) => void;
  applyBillboardModalDraft: (draft: {
    orientation: "horizontal" | "vertical";
    yawSteps: number;
    advertId: string;
    advertIds: string[];
    intervalSec: number;
    liveChartRange?: NimBillboardChartRange;
    liveChartFallbackAdvertId?: string;
    liveChartRangeCycle?: boolean;
    liveChartCycleIntervalSec?: number;
    billboardSourceTab?: "images" | "other";
  }) => void;
  onBillboardDraftChange: (
    fn: ((
      d: {
        orientation: "horizontal" | "vertical";
        yawSteps: number;
        advertId: string;
        advertIds: string[];
        intervalSec: number;
        liveChartRange: NimBillboardChartRange;
        liveChartFallbackAdvertId: string;
        liveChartRangeCycle: boolean;
        liveChartCycleIntervalSec: number;
        billboardSourceTab: "images" | "other";
      }
    ) => void) | null
  ) => void;
  onBillboardPlace: (
    fn: (
      x: number,
      z: number,
      opts:
        | {
            orientation: "horizontal" | "vertical";
            rotationSetId: string;
          }
        | {
            orientation: "horizontal" | "vertical";
            advertId: string;
            advertIds: string[];
            intervalSec: number;
          }
        | {
            orientation: "horizontal" | "vertical";
            advertId: string;
            advertIds: string[];
            intervalSec: number;
            liveChart: {
              range: NimBillboardChartRange;
              fallbackAdvertId: string;
              rangeCycle?: boolean;
              cycleIntervalSec?: number;
            };
          }
    ) => void
  ) => void;
  promptBillboardEdit: (
    id: string,
    spec: Pick<
      BillboardState,
      "orientation" | "advertId" | "advertIds" | "intervalMs" | "liveChart"
    >
  ) => void;
  onBillboardUpdate: (
    fn: (
      id: string,
      opts:
        | {
            orientation: "horizontal" | "vertical";
            rotationSetId: string;
          }
        | {
            orientation: "horizontal" | "vertical";
            advertId: string;
            advertIds: string[];
            intervalSec: number;
          }
        | {
            orientation: "horizontal" | "vertical";
            advertId: string;
            advertIds: string[];
            intervalSec: number;
            liveChart: {
              range: NimBillboardChartRange;
              fallbackAdvertId: string;
              rangeCycle?: boolean;
              cycleIntervalSec?: number;
            };
          }
    ) => void
  ) => void;
  /** Reusable “navigate away” confirm (billboard visits, mini-apps, external links). */
  showNavigateAwayConfirm: (p: import("./navigateAwayConfirm.js").NavigateAwayConfirmRequest) => void;
  /** Reusable yes/no confirm dialog; resolves true when confirmed, false otherwise. */
  showConfirm: (p: import("./confirmDialog.js").ConfirmRequest) => Promise<boolean>;
  /** @deprecated Use {@link showNavigateAwayConfirm} with `kind: "external"`. */
  showBillboardExternalVisitConfirm: (p: {
    url: string;
    displayName: string;
    onConfirm: () => void;
  }) => void;
  /** Tile of the sign whose bubble is showing, or null. */
  getSignBubbleTile: () => { x: number; z: number } | null;
  /** Viewport point just above that sign; positions the bubble (null hides it off-screen). */
  setSignBubbleAnchor: (pt: { x: number; y: number } | null) => void;
  setSignboardTooltip: (signboard: {
    id: string;
    x: number;
    z: number;
    message: string;
    createdBy: string;
    createdAt: number;
  } | null) => void;
  setDebugText: (text: string) => void;
  isDebugPanelVisible: () => boolean;
  setDebugPanelVisible: (visible: boolean) => void;
  /** Feed one server round-trip-time sample (ms) into the debug latency graph. */
  pushLatencySample: (ms: number) => void;
  clearLatencySamples: () => void;
  setCanvasLeaderboardVisible: (visible: boolean) => void;
  updateCanvasLeaderboard: (leaders: Array<{ address: string; bestMs: number }>) => void;
  setCanvasTimer: (timeRemaining: number) => void;
  setCanvasCountdown: (text: string | null, msRemaining?: number) => void;
  setPlayerCount: (count: number, roomCount?: number) => void;
  /** Push a transient enter/left line into the presence feed above the chat. */
  showPresenceEvent: (
    kind: "enter" | "left",
    info: { address: string; displayName?: string }
  ) => void;
  /** Wipe all presence-feed lines (e.g. on room switch). */
  clearPresenceFeed: () => void;
  /** Open another player's profile overlay by wallet address (from outside the HUD). */
  openPlayerProfile: (address: string, displayName?: string) => void;
  /** Re-render Shop COMING SOON when the server Shop-open flag changes. */
  notifyShopAccessChanged: () => void;
  /** Wire feedback ticket APIs (create, list, thread, reply). */
  setFeedbackHandlers: (handlers: FeedbackHandlers) => void;
  /** Current room id for chat-report context (updated on welcome). */
  setFeedbackReportRoomId: (roomId: string) => void;
  setNimWalletStatus: (status: string) => void;
  /** Wallet identicon in the brand links modal; call when entering the game. */
  setBrandLinksPlayerAddress: (address: string) => void;
  /** Effective in-game display name (custom username or wallet shorthand) for the top bar. */
  setBrandLinksPlayerDisplayName: (displayName: string) => void;
  setLoadingVisible: (
    visible: boolean,
    opts?: {
      /** Opaque backdrop: only before the first room, when there is nothing to look at yet. */
      cover?: boolean;
      /** Keep the label hidden for now; showing again without this reveals it. */
      quiet?: boolean;
      /** Hide only: runs as the overlay starts fading (or at once if it is already gone). */
      onFadeStart?: () => void;
    }
  ) => Promise<void>;
  /** Shown under the spinner while the loading overlay is visible. */
  setLoadingLabel: (text: string) => void;
  /** Escape on a long load: Return to Hub on the loading overlay (hidden until armed). */
  setLoadingReturnToHubVisible: (visible: boolean) => void;
  /** NIM block claim: progress 0–1 while adjacent; null hides the bar. */
  setNimClaimProgress: (
    state: null | {
      progress: number;
      adjacent: boolean;
      /** Overrides default move/hold hints (e.g. mining restriction). */
      hint?: string;
      /** Hides the progress track; hint-only mode. */
      denied?: boolean;
    },
    opts?: { fadeOutMs?: number }
  ) => void;
  /** Public Turnstile site key from welcome, used when a Mining Challenge is open. */
  setMiningChallengeSiteKey: (siteKey: string) => void;
  /** Called with the captcha token when the player passes the widget. */
  setMiningChallengeTokenHandler: (handler: (token: string) => void) => void;
  /** Drop the widget so a failed token can be tried again. */
  resetMiningChallengeWidget: () => void;
  /** Show or hide the centered disconnect modal (e.g. after WebSocket loss). */
  setReconnectOffer: (visible: boolean, opts?: { label?: string }) => void;
  /** Operator-scheduled maintenance: orange countdown strip + friendlier disconnect copy. */
  setServerRestartPendingNotice: (p: {
    etaSeconds: number;
    message?: string;
    seq: number;
  }) => void;
  /** If a restart notice was shown, next disconnect status line uses maintenance wording once. */
  consumeRestartDisconnectForStatus: () => boolean;
  onReconnect: (fn: () => void) => void;
  /** Disconnect modal: return to login / main menu. */
  onDisconnectExit: (fn: () => void) => void;
  /** Wire WebGL 1×1 tile previews; call after `new Game()` with the same instance (or `null` on teardown). */
  bindTileInspectorPreviewGame: (game: Game | null) => void;
  configureCosmeticHandlers: (handlers: {
    onLoadoutChanged?: () => void;
    onPreviewSlot?: (
      slot: "aura" | "nameplate" | "chatBubble" | "trail",
      presetId: string | null | undefined
    ) => void;
    onRevertAllPreview?: () => void;
    onPreviewCanvas?: (canvas: HTMLCanvasElement | null, wallet: string) => void;
    onPreviewCosmeticsChange?: (
      presets: Partial<
        Record<"aura" | "nameplate" | "chatBubble" | "trail", string | null>
      >
    ) => void;
    onVisitCosmeticShop?: () => void;
  }) => void;
  /** FPS + server RTT overlay (easter egg: five taps on “NIMIQ SPACE” in the brand modal). */
  isPerfHudEnabled: () => boolean;
  feedPerfHudFrame: (now: number) => void;
  setPerfHudLatencyMs: (ms: number | null) => void;
  destroy: () => void;
} {
  root.innerHTML = "";

  const cosmeticHandlers = {
    onLoadoutChanged: opts?.onCosmeticLoadoutChanged,
    onPreviewSlot: opts?.onCosmeticPreviewSlot,
    onRevertAllPreview: opts?.onCosmeticRevertAllPreview,
    onPreviewCanvas: opts?.onCosmeticPreviewCanvas,
    onPreviewCosmeticsChange: opts?.onCosmeticPreviewCosmeticsChange,
    onVisitCosmeticShop: undefined as (() => void) | undefined,
  };
  let wardrobeRevertAllPreview: (() => void) | null = null;
  let wardrobeDisposePreview: (() => void) | null = null;
  /** Drives the mounted wardrobe panel's view from the profile's bottom tab bar (self only). */
  let wardrobeSetView: ((next: "wardrobe" | "shop") => void) | null = null;
  /** Active profile bottom tab. */
  let profileActiveTab: "wardrobe" | "shop" | "rooms" | "achievements" = "wardrobe";
  /** Read-only cosmetics doll mounted for the open other-player profile. */
  let otherProfileWardrobeMounted = false;
  type ProfileFetchPayload = {
    message?: string;
    effectiveDisplayName?: string;
    recentAliases?: string[];
    customUsername?: string | null;
    usernameLockedUntil?: number | null;
    usernameSetBanned?: boolean;
    channelMuted?: boolean;
    miningBanned?: boolean;
    subjectUsernameBanned?: boolean;
    subjectChannelMuted?: boolean;
    subjectMiningBanned?: boolean;
    viewerCanOpenMiningChallenge?: boolean;
    usernameSelfServiceEnabled?: boolean;
    country?: string | null;
    rooms?: Array<{
      id?: unknown;
      displayName?: unknown;
      isPublic?: unknown;
      playerCount?: unknown;
    }>;
    achievementPoints?: number;
    playerLevel?: number;
    /** Self-only: remaining Daily Earn Allowance for this UTC day. */
    dailyEarnAllowance?: {
      uncapped?: boolean;
      remainingNim?: string;
      ceilingNim?: string;
    };
    achievementHighlights?: Array<{
      achievementId?: string;
      title?: string;
      points?: number;
      completedAt?: string;
    }>;
    cosmeticLoadout?: Record<string, string | null>;
    cosmeticDeployables?: Array<{ presetId: string; displayName: string }>;
  };
  type ProfileViewCacheEntry = {
    fingerprint: string;
    payload: ProfileFetchPayload;
    fetchedAt: number;
  };
  /** Skip profile refetch while reopening the same card within this window. */
  const PROFILE_FETCH_CACHE_MS = 60_000;
  type SelfWardrobeMount = {
    address: string;
    refresh: (opts?: { force?: boolean }) => Promise<void>;
    revertAllPreview: () => void;
    disposePreviewCanvas: () => void;
    setView: (next: "wardrobe" | "shop") => void;
    getData: () => WardrobeResponse | null;
    notifyShopAccessChanged: () => void;
  };
  const profileViewCache = new Map<string, ProfileViewCacheEntry>();
  let selfWardrobeMount: SelfWardrobeMount | null = null;
  let cachedSelfWardrobe: WardrobeResponse | null = null;

  /** Room stats overlay; toggled from your profile identicon (hidden by default). */
  let debugPanelVisible = opts?.showDebug === true;
  let debugPanelText = "";
  let streamCinemaFillViewport = false;
  type MobilePlayLayoutMode = "portrait" | "landscape";
  if (isNimiqPayWebViewHost()) {
    markNimiqPayHostDocument();
  }
  if (shouldUseMobileBrowserPlay()) {
    markMobileBrowserPlayHostDocument();
  }
  const mobilePlayHost = isMobilePlayHostDocument();
  const payRightRail = mobilePlayHost
    ? (() => {
        const rail = document.createElement("div");
        rail.className = "hud-pay-right-rail";
        rail.setAttribute("aria-label", "Game actions");
        rail.hidden = true;
        return rail;
      })()
    : null;
  let mobilePlayLayoutMode: MobilePlayLayoutMode | null = null;

  const frame = document.createElement("div");
  frame.className = "game-frame";
  root.appendChild(frame);

  const letter = document.createElement("div");
  letter.className = "letterbox";
  frame.appendChild(letter);

  const canvasHost = document.createElement("div");
  canvasHost.className = "canvas-host";
  letter.appendChild(canvasHost);

  const achievementUnlockFlash = document.createElement("div");
  achievementUnlockFlash.className = "achievement-unlock-flash";
  achievementUnlockFlash.setAttribute("aria-hidden", "true");
  letter.appendChild(achievementUnlockFlash);

  const streamBroadcastOverlay = document.createElement("div");
  streamBroadcastOverlay.className = "stream-broadcast-overlay";
  streamBroadcastOverlay.hidden = true;
  streamBroadcastOverlay.setAttribute("aria-hidden", "true");
  streamBroadcastOverlay.innerHTML = `
    <div class="stream-broadcast-overlay__brand" aria-hidden="true">
      <span class="main-menu__title-nimiq">NIMIQ</span><span class="main-menu__title-space">SPACE</span>
    </div>
    <p class="stream-broadcast-overlay__subtitle">Play Nimiq Space at https://nimiq.space</p>
    <p class="stream-broadcast-overlay__pixels">View the Pixel room at https://nimiq.space/pixels.png</p>
    <p class="stream-broadcast-overlay__room" hidden></p>
  `;
  letter.appendChild(streamBroadcastOverlay);
  const streamBroadcastRoomEl = streamBroadcastOverlay.querySelector(
    ".stream-broadcast-overlay__room"
  ) as HTMLParagraphElement | null;
  const streamBroadcastSubtitleEl = streamBroadcastOverlay.querySelector(
    ".stream-broadcast-overlay__subtitle"
  ) as HTMLParagraphElement | null;

  const streamFollowBar = document.createElement("div");
  streamFollowBar.className = "stream-follow-bar";
  streamFollowBar.hidden = true;
  streamFollowBar.setAttribute("aria-hidden", "true");
  streamFollowBar.innerHTML = `
    <p class="stream-follow-bar__label"></p>
    <div class="stream-follow-bar__track" aria-hidden="true">
      <div class="stream-follow-bar__fill"></div>
    </div>
  `;
  letter.appendChild(streamFollowBar);
  const streamFollowBarLabel = streamFollowBar.querySelector(
    ".stream-follow-bar__label"
  ) as HTMLParagraphElement | null;
  const streamFollowBarFill = streamFollowBar.querySelector(
    ".stream-follow-bar__fill"
  ) as HTMLDivElement | null;

  const ui = document.createElement("div");
  ui.className = "hud";
  if (mobilePlayHost) {
    ui.classList.add("hud--mobile-play-host");
  }
  letter.appendChild(ui);

  const worldCtx = createWorldContextMenu({ parent: letter });

  const topWrap = document.createElement("div");
  topWrap.className = "hud-top-wrap";

  const restartBanner = document.createElement("div");
  restartBanner.className = "hud-restart-banner";
  restartBanner.hidden = true;
  restartBanner.setAttribute("role", "status");
  restartBanner.setAttribute("aria-live", "assertive");
  const restartBannerLine = document.createElement("div");
  restartBannerLine.className = "hud-restart-banner__line";
  const restartBannerDetail = document.createElement("div");
  restartBannerDetail.className = "hud-restart-banner__detail";
  restartBannerDetail.hidden = true;
  restartBanner.append(restartBannerLine, restartBannerDetail);

  type AchievementUnlockPayload = {
    achievementId: string;
    title: string;
    description: string;
    points: number;
    rewardDisplayName: string | null;
    totalPoints: number;
  };

  const ACHIEVEMENT_UNLOCK_AUTO_DISMISS_MS = 5200;

  const achievementUnlockStack = document.createElement("div");
  achievementUnlockStack.className = "achievement-unlock-stack";
  achievementUnlockStack.hidden = true;
  achievementUnlockStack.setAttribute("aria-hidden", "true");

  const achievementUnlockBanner = document.createElement("div");
  achievementUnlockBanner.className = "achievement-unlock-banner";
  achievementUnlockBanner.hidden = true;
  achievementUnlockBanner.setAttribute("aria-hidden", "true");
  achievementUnlockBanner.innerHTML = `
    <button type="button" class="achievement-unlock-banner__card">
      <span class="achievement-unlock-banner__badge" aria-hidden="true">
        <img class="achievement-unlock-banner__identicon" alt="" width="40" height="40" />
      </span>
      <span class="achievement-unlock-banner__copy">
        <span class="achievement-unlock-banner__eyebrow">Achievement unlocked</span>
        <span class="achievement-unlock-banner__title"></span>
        <span class="achievement-unlock-banner__meta"></span>
      </span>
      <span class="achievement-unlock-banner__dismiss" aria-hidden="true">
        ${nimiqIconUseMarkup("nq-cross", { width: 12, height: 12, class: "achievement-unlock-banner__dismiss-icon" })}
      </span>
    </button>
  `;

  const achievementRewardUnlockToast = document.createElement("div");
  achievementRewardUnlockToast.className = "achievement-reward-unlock-toast";
  achievementRewardUnlockToast.hidden = true;
  achievementRewardUnlockToast.setAttribute("role", "status");
  achievementRewardUnlockToast.setAttribute("aria-live", "polite");
  achievementRewardUnlockToast.innerHTML = `
    <div class="achievement-reward-unlock-toast__card">
      <span class="achievement-reward-unlock-toast__eyebrow">Cosmetic unlocked</span>
      <span class="achievement-reward-unlock-toast__name"></span>
    </div>
  `;

  achievementUnlockStack.append(achievementUnlockBanner, achievementRewardUnlockToast);
  letter.appendChild(achievementUnlockStack);

  const achievementUnlockCardBtn = achievementUnlockBanner.querySelector(
    ".achievement-unlock-banner__card"
  ) as HTMLButtonElement;
  const achievementUnlockTitleEl = achievementUnlockBanner.querySelector(
    ".achievement-unlock-banner__title"
  ) as HTMLElement;
  const achievementUnlockMetaEl = achievementUnlockBanner.querySelector(
    ".achievement-unlock-banner__meta"
  ) as HTMLElement;
  const achievementUnlockIdenticonEl = achievementUnlockBanner.querySelector(
    ".achievement-unlock-banner__identicon"
  ) as HTMLImageElement;
  const achievementRewardUnlockNameEl = achievementRewardUnlockToast.querySelector(
    ".achievement-reward-unlock-toast__name"
  ) as HTMLElement;

  const achievementUnlockQueue: AchievementUnlockPayload[] = [];
  let achievementUnlockDismissTimer: ReturnType<typeof setTimeout> | null = null;
  let achievementRewardUnlockRevealTimer: ReturnType<typeof setTimeout> | null = null;

  function clearAchievementRewardUnlockRevealTimer(): void {
    if (achievementRewardUnlockRevealTimer != null) {
      clearTimeout(achievementRewardUnlockRevealTimer);
      achievementRewardUnlockRevealTimer = null;
    }
  }

  function clearAchievementUnlockDismissTimer(): void {
    if (achievementUnlockDismissTimer != null) {
      clearTimeout(achievementUnlockDismissTimer);
      achievementUnlockDismissTimer = null;
    }
  }

  function dismissVisibleAchievementUnlock(): void {
    clearAchievementUnlockDismissTimer();
    clearAchievementRewardUnlockRevealTimer();
    achievementUnlockStack.classList.remove("achievement-unlock-stack--visible");
    achievementUnlockBanner.classList.remove("achievement-unlock-banner--visible");
    achievementRewardUnlockToast.classList.remove(
      "achievement-reward-unlock-toast--visible"
    );
    achievementUnlockStack.hidden = true;
    achievementUnlockBanner.hidden = true;
    achievementRewardUnlockToast.hidden = true;
    achievementUnlockStack.setAttribute("aria-hidden", "true");
  }

  function advanceAchievementUnlockQueue(): void {
    dismissVisibleAchievementUnlock();
    const next = achievementUnlockQueue.shift();
    if (next) {
      renderAchievementUnlock(next);
    }
  }

  function scheduleAchievementUnlockDismiss(): void {
    clearAchievementUnlockDismissTimer();
    achievementUnlockDismissTimer = setTimeout(() => {
      achievementUnlockDismissTimer = null;
      advanceAchievementUnlockQueue();
    }, ACHIEVEMENT_UNLOCK_AUTO_DISMISS_MS);
  }

  function triggerAchievementUnlockFlash(): void {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    achievementUnlockFlash.classList.remove("achievement-unlock-flash--active");
    void achievementUnlockFlash.offsetWidth;
    achievementUnlockFlash.classList.add("achievement-unlock-flash--active");
  }

  achievementUnlockFlash.addEventListener("animationend", (event) => {
    if (event.target !== achievementUnlockFlash) return;
    achievementUnlockFlash.classList.remove("achievement-unlock-flash--active");
  });

  function renderAchievementUnlock(payload: AchievementUnlockPayload): void {
    triggerAchievementUnlockFlash();
    achievementUnlockTitleEl.textContent = localizedAchievementTitle(
      payload.achievementId,
      payload.title
    );
    achievementUnlockMetaEl.textContent = `+${payload.points} AP · ${payload.totalPoints} total`;
    const selfAddress = brandLinksPlayerAddress.replace(/\s+/g, "").trim();
    if (selfAddress) {
      achievementUnlockIdenticonEl.hidden = false;
      void loadCtxIdenticon(achievementUnlockIdenticonEl, selfAddress);
    } else {
      achievementUnlockIdenticonEl.hidden = true;
    }

    const rewardName = payload.rewardDisplayName?.trim() ?? "";
    const hasReward = rewardName.length > 0;
    if (hasReward) {
      achievementRewardUnlockNameEl.textContent = rewardName;
      achievementRewardUnlockToast.hidden = false;
    } else {
      achievementRewardUnlockToast.hidden = true;
      achievementRewardUnlockToast.classList.remove(
        "achievement-reward-unlock-toast--visible"
      );
    }

    achievementUnlockStack.hidden = false;
    achievementUnlockBanner.hidden = false;
    achievementUnlockStack.setAttribute("aria-hidden", "false");
    requestAnimationFrame(() => {
      achievementUnlockStack.classList.add("achievement-unlock-stack--visible");
      achievementUnlockBanner.classList.add("achievement-unlock-banner--visible");
      if (hasReward) {
        clearAchievementRewardUnlockRevealTimer();
        achievementRewardUnlockRevealTimer = setTimeout(() => {
          achievementRewardUnlockRevealTimer = null;
          achievementRewardUnlockToast.classList.add(
            "achievement-reward-unlock-toast--visible"
          );
        }, 180);
      }
    });
    scheduleAchievementUnlockDismiss();
  }

  function showAchievementUnlock(payload: AchievementUnlockPayload): void {
    achievementPanel.applyUnlock(payload);
    if (!achievementUnlockStack.hidden) {
      achievementUnlockQueue.push(payload);
      return;
    }
    renderAchievementUnlock(payload);
  }

  const achievementPanel = createAchievementPanel(letter, {
    overlayBack: opts?.overlayBack,
  });

  achievementUnlockCardBtn.addEventListener("click", () => {
    achievementPanel.open();
    advanceAchievementUnlockQueue();
  });

  const headerMarqueeHost = document.createElement("div");
  headerMarqueeHost.className = "hud-header-marquee-host";
  const disposeHeaderMarquee = mobilePlayHost
    ? (): void => {}
    : mountHeaderMarquee(headerMarqueeHost, {
        onPlayerProfileOpen: openPlayerProfileByAddress,
      });

  const topStrip = document.createElement("div");
  topStrip.className = "hud-top-strip";

  const topStripMain = document.createElement("div");
  topStripMain.className = "hud-top-strip__main";

  const brand = document.createElement("button");
  brand.type = "button";
  brand.className = "hud-brand";
  brand.setAttribute("aria-label", "Nimiq Space, community links and wallet");
  const nimiqSpan = document.createElement("span");
  nimiqSpan.className = "main-menu__title-nimiq";
  nimiqSpan.textContent = "NIMIQ";
  const spaceSpan = document.createElement("span");
  spaceSpan.className = "main-menu__title-space";
  spaceSpan.textContent = "SPACE";
  brand.appendChild(nimiqSpan);
  brand.appendChild(spaceSpan);

  const playerBar = document.createElement("div");
  playerBar.className = "hud-player-bar";
  playerBar.setAttribute("aria-label", "Your wallet");
  const playerBarIdentWrap = document.createElement("span");
  playerBarIdentWrap.className = "hud-player-bar__ident-wrap";
  const playerBarIdenticon = document.createElement("img");
  playerBarIdenticon.className = "hud-player-bar__identicon";
  playerBarIdenticon.alt = "";
  playerBarIdenticon.width = 22;
  playerBarIdenticon.height = 22;
  playerBarIdenticon.decoding = "async";
  playerBarIdenticon.hidden = true;
  playerBarIdentWrap.appendChild(playerBarIdenticon);
  const playerBarAddr = document.createElement("span");
  playerBarAddr.className = "hud-player-bar__addr";
  playerBar.appendChild(playerBarIdentWrap);
  playerBar.appendChild(playerBarAddr);

  const topStripMid = document.createElement("div");
  topStripMid.className = "hud-top-strip__mid";

  const statusSub = document.createElement("div");
  statusSub.className = "hud-status-toast";
  statusSub.hidden = true;
  let statusTimer: ReturnType<typeof setTimeout> | null = null;
  statusSub.setAttribute("role", "status");
  statusSub.setAttribute("aria-live", "polite");
  statusSub.textContent = "";

  topStripMain.appendChild(brand);
  topStripMain.appendChild(playerBar);
  topStripMain.appendChild(topStripMid);

  const topToolbar = document.createElement("div");
  topToolbar.className = "hud-top-toolbar";
  const lobbyBtn = document.createElement("button");
  lobbyBtn.type = "button";
  lobbyBtn.className = "hud-lobby hud-icon-btn";
  lobbyBtn.innerHTML = nimiqIconUseMarkup("nq-cross", {
    width: 14,
    height: 14,
    class: "hud-toolbar-nq-icon",
  });
  lobbyBtn.setAttribute("aria-label", "Lobby");
  lobbyBtn.title = "Return to the lobby and stay signed in.";
  const fsBtn = document.createElement("button");
  fsBtn.type = "button";
  fsBtn.className = "hud-fs hud-icon-btn";
  const FS_ENTER_SVG = `<svg class="hud-fs__icon" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="currentColor" d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z"/></svg>`;
  const FS_EXIT_SVG = `<svg class="hud-fs__icon" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="currentColor" d="M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z"/></svg>`;
  const setFsBtnVisual = (): void => {
    const on = isVisualFullscreenActive();
    fsBtn.innerHTML = on ? FS_EXIT_SVG : FS_ENTER_SVG;
    fsBtn.classList.toggle("hud-fs--nudge", !on);
    fsBtn.setAttribute("aria-label", on ? "Exit fullscreen" : "Enter fullscreen");
    fsBtn.title = on ? "Exit fullscreen" : "Enter fullscreen";
  };
  setFsBtnVisual();
  const onFullscreenChange = (): void => {
    setFsBtnVisual();
  };
  document.addEventListener("fullscreenchange", onFullscreenChange);
  document.addEventListener("nspace-pseudo-fullscreen-change", onFullscreenChange);

  // Player count indicator
  const playerCount = document.createElement("div");
  playerCount.className = "hud-player-count";
  playerCount.setAttribute("role", "button");
  playerCount.setAttribute("tabindex", "0");
  playerCount.setAttribute("aria-haspopup", "dialog");
  playerCount.setAttribute("aria-label", "Active players");
  playerCount.innerHTML = `
    <svg class="nq-icon">
      <use href="/nimiq-style.icons.svg#nq-view"/>
    </svg>
    <span class="hud-player-count__number">0</span>
  `;
  const nimBalance = document.createElement("div");
  nimBalance.className = "hud-nim-balance";
  nimBalance.setAttribute("role", "button");
  nimBalance.setAttribute("tabindex", "0");
  nimBalance.setAttribute("aria-label", "Nimiq reward balance info");
  nimBalance.innerHTML = `
    <svg class="nq-icon">
      <use href="/nimiq-style.icons.svg#nq-hexagon"/>
    </svg>
    <span class="hud-nim-balance__value">…</span>
    <span class="hud-nim-balance__tooltip" role="tooltip">
      <span class="hud-nim-balance__tip-inline">
        This NIM can be earned by
        <a class="hud-nim-balance__payouts-link" href="/stats" target="_blank" rel="noopener noreferrer">
          playing Nimiq Space<span class="hud-nim-balance__tip-arrow" aria-hidden="true"> →</span>
        </a>
      </span>
    </span>
  `;
  const nimBalanceValue = nimBalance.querySelector(
    ".hud-nim-balance__value"
  ) as HTMLElement | null;
  const nimBalanceTip = nimBalance.querySelector(
    ".hud-nim-balance__tooltip"
  ) as HTMLElement;
  nimBalanceTip.addEventListener("click", (e) => e.stopPropagation());

  /** Toolbar uses horizontal scroll + overflow-y hidden; abs tooltips are clipped, so dock to viewport here. */
  const HUD_STAT_TIP_VIEWPORT_MQ = window.matchMedia(
    "(pointer: coarse) and (max-width: 960px)"
  );

  function syncHudStatTooltipViewport(
    anchor: HTMLElement,
    tip: HTMLElement,
    visible: boolean,
    opts?: { dockViewport?: boolean }
  ): void {
    const dockViewport = opts?.dockViewport !== false;
    if (!visible) {
      tip.classList.remove("hud-stat-tooltip--viewport");
      tip.style.removeProperty("left");
      tip.style.removeProperty("top");
      tip.style.removeProperty("max-width");
      return;
    }
    if (!dockViewport || !HUD_STAT_TIP_VIEWPORT_MQ.matches) {
      tip.classList.remove("hud-stat-tooltip--viewport");
      tip.style.removeProperty("left");
      tip.style.removeProperty("top");
      tip.style.removeProperty("max-width");
      return;
    }
    tip.classList.add("hud-stat-tooltip--viewport");
    requestAnimationFrame(() => {
      const ar = anchor.getBoundingClientRect();
      const margin = 8;
      const maxW = Math.min(280, window.innerWidth - 2 * margin);
      tip.style.maxWidth = `${maxW}px`;
      const w = tip.getBoundingClientRect().width;
      let left = ar.right - w;
      left = Math.max(margin, Math.min(left, window.innerWidth - margin - w));
      tip.style.left = `${Math.round(left)}px`;
      tip.style.top = `${Math.round(ar.bottom + margin)}px`;
    });
  }

  /** In-game profile Nimiq Pay badge, wired after `other-player-profile` DOM is built. */
  let profileNimiqPayTipAnchor: HTMLElement | null = null;
  let profileNimiqPayTipEl: HTMLElement | null = null;
  let profileAliasTipAnchor: HTMLElement | null = null;
  let profileAliasTipEl: HTMLElement | null = null;

  function setProfileAliasTipVisible(show: boolean): void {
    if (!profileAliasTipAnchor || !profileAliasTipEl) return;
    profileAliasTipAnchor.classList.toggle("hud-player-count--show-tip", show);
    syncHudStatTooltipViewport(profileAliasTipAnchor, profileAliasTipEl, show, {
      dockViewport: false,
    });
  }

  function setProfileNimiqPayTipVisible(show: boolean): void {
    if (!profileNimiqPayTipAnchor || !profileNimiqPayTipEl) return;
    profileNimiqPayTipAnchor.classList.toggle("hud-player-count--show-tip", show);
    /* Profile lives under nested `position: fixed` / letterbox; viewport `left`/`top` px are wrong on mobile, so keep abs like desktop. */
    syncHudStatTooltipViewport(profileNimiqPayTipAnchor, profileNimiqPayTipEl, show, {
      dockViewport: false,
    });
  }

  function repositionOpenHudStatTips(): void {
    if (nimBalance.classList.contains("hud-nim-balance--show-tip")) {
      syncHudStatTooltipViewport(nimBalance, nimBalanceTip, true);
    }
    if (
      profileNimiqPayTipAnchor &&
      profileNimiqPayTipEl &&
      profileNimiqPayTipAnchor.classList.contains("hud-player-count--show-tip")
    ) {
      syncHudStatTooltipViewport(profileNimiqPayTipAnchor, profileNimiqPayTipEl, true, {
        dockViewport: false,
      });
    }
    if (
      profileAliasTipAnchor &&
      profileAliasTipEl &&
      profileAliasTipAnchor.classList.contains("hud-player-count--show-tip")
    ) {
      syncHudStatTooltipViewport(profileAliasTipAnchor, profileAliasTipEl, true, {
        dockViewport: false,
      });
    }
  }

  const getWalletBtn = document.createElement("button");
  getWalletBtn.type = "button";
  getWalletBtn.className = "hud-rooms hud-get-wallet";
  getWalletBtn.hidden = true;
  getWalletBtn.innerHTML = `<span class="hud-rooms__inner"><span class="hud-rooms__text">Get a wallet</span>${nimiqIconUseMarkup("nq-caret-right-small", { width: 10, height: 10, class: "hud-rooms__caret" })}</span>`;
  getWalletBtn.setAttribute("aria-label", "Get a Nimiq wallet");
  getWalletBtn.title = "Sign in with a wallet to explore all of Nimiq Space.";
  let getWalletOpenHandler = (): void => {};
  getWalletBtn.addEventListener("click", () => getWalletOpenHandler());

  // Persistent Play Space share button - visible to every occupant (host + guests) while in
  // a private Play Space; re-opens the room-code + QR share panel after it's dismissed.
  const playSpaceShareBtn = document.createElement("button");
  playSpaceShareBtn.type = "button";
  playSpaceShareBtn.className = "hud-playspace-share";
  playSpaceShareBtn.hidden = true;
  playSpaceShareBtn.innerHTML = `<span class="hud-playspace-share__inner">🔗 <span class="hud-playspace-share__text">Room code</span></span>`;
  playSpaceShareBtn.setAttribute("aria-label", "Show room code and QR");
  playSpaceShareBtn.title = "Show this play space's room code and QR.";
  let playSpaceShareHandler: () => void = () => {};
  playSpaceShareBtn.addEventListener("click", () => playSpaceShareHandler());

  const setNimTipVisible = (show: boolean): void => {
    nimBalance.classList.toggle("hud-nim-balance--show-tip", show);
    syncHudStatTooltipViewport(nimBalance, nimBalanceTip, show);
  };
  const closeHudTooltips = (): void => {
    setNimTipVisible(false);
    setProfileNimiqPayTipVisible(false);
    setProfileAliasTipVisible(false);
  };
  nimBalance.addEventListener("mouseenter", () => setNimTipVisible(true));
  nimBalance.addEventListener("mouseleave", () => setNimTipVisible(false));
  nimBalance.addEventListener("focus", () => setNimTipVisible(true));
  nimBalance.addEventListener("blur", () => setNimTipVisible(false));
  nimBalance.addEventListener("click", (e) => {
    e.stopPropagation();
    setNimTipVisible(!nimBalance.classList.contains("hud-nim-balance--show-tip"));
  });
  let worldFeatures: WorldFeatures = { friends: false, homes: false, courses: false };
  let worldPanelHandler: (id: WorldPanel, player?: string) => void = () => {};
  let membershipOpenHandler: () => void = () => {};
  let onlineMenuHandlers = {
    requestPlayers: (): void => {},
    goToPlayer: (_address: string): void => {},
    openMembership: (_usedUp: boolean): void => {},
  };
  const openOnlineMenu = (): void => {
    closeHudTooltips();
    onlineMenu.open();
  };
  playerCount.addEventListener("click", (e) => {
    e.stopPropagation();
    openOnlineMenu();
  });
  playerCount.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openOnlineMenu();
    }
  });
  document.addEventListener("click", closeHudTooltips);
  topToolbar.addEventListener("scroll", repositionOpenHudStatTips, {
    passive: true,
  });
  window.addEventListener("resize", repositionOpenHudStatTips);
  HUD_STAT_TIP_VIEWPORT_MQ.addEventListener("change", repositionOpenHudStatTips);
  
  const translateClipboardHintToast = document.createElement("div");
  translateClipboardHintToast.className =
    "hud-player-join-toast hud-translate-clipboard-hint";
  translateClipboardHintToast.hidden = true;
  translateClipboardHintToast.setAttribute("role", "status");
  translateClipboardHintToast.setAttribute("aria-live", "polite");
  translateClipboardHintToast.textContent =
    "Message copied. Paste it into Google Translate if the page opens empty.";
  let translateClipboardHintTimer: ReturnType<typeof setTimeout> | null = null;

  function showTranslateClipboardHintToast(): void {
    translateClipboardHintToast.hidden = false;
    translateClipboardHintToast.classList.add("hud-player-join-toast--visible");
    if (translateClipboardHintTimer) clearTimeout(translateClipboardHintTimer);
    translateClipboardHintTimer = setTimeout(() => {
      translateClipboardHintToast.classList.remove(
        "hud-player-join-toast--visible"
      );
      translateClipboardHintToast.hidden = true;
      translateClipboardHintTimer = null;
    }, 4000);
  }

  const briefToast = document.createElement("div");
  briefToast.className =
    "hud-player-join-toast hud-translate-clipboard-hint hud-brief-toast";
  briefToast.hidden = true;
  briefToast.setAttribute("role", "status");
  briefToast.setAttribute("aria-live", "polite");
  const briefToastIdenticon = document.createElement("img");
  briefToastIdenticon.className = "hud-player-join-toast__identicon";
  briefToastIdenticon.alt = "";
  briefToastIdenticon.hidden = true;
  const briefToastText = document.createElement("span");
  briefToast.append(briefToastIdenticon, briefToastText);
  let briefToastTimer: ReturnType<typeof setTimeout> | null = null;

  function showBriefToast(text: string, opts?: { address?: string }): void {
    briefToastText.textContent = text;
    briefToast.classList.remove("hud-player-join-toast--earn-pulse");
    const addr = opts?.address?.replace(/\s+/g, "").trim();
    if (addr) {
      briefToastIdenticon.hidden = false;
      void loadCtxIdenticon(briefToastIdenticon, addr);
    } else {
      briefToastIdenticon.hidden = true;
    }
    briefToast.hidden = false;
    briefToast.classList.add("hud-player-join-toast--visible");
    if (briefToastTimer) clearTimeout(briefToastTimer);
    briefToastTimer = setTimeout(() => {
      briefToast.classList.remove("hud-player-join-toast--visible");
      briefToast.classList.remove("hud-player-join-toast--earn-pulse");
      briefToast.hidden = true;
      briefToastTimer = null;
    }, 4200);
  }

  function showDailyEarnRemainingPulse(
    remainingNim: string,
    ceilingNim: string
  ): void {
    const rem = String(remainingNim ?? "").trim() || "0";
    const ceil = String(ceilingNim ?? "").trim() || "0";
    briefToastText.textContent = t("dailyEarn.remainingPulse", {
      remaining: rem,
      ceiling: ceil,
    });
    briefToastIdenticon.hidden = true;
    briefToast.hidden = false;
    briefToast.classList.add(
      "hud-player-join-toast--visible",
      "hud-player-join-toast--earn-pulse"
    );
    if (briefToastTimer) clearTimeout(briefToastTimer);
    briefToastTimer = setTimeout(() => {
      briefToast.classList.remove("hud-player-join-toast--visible");
      briefToast.classList.remove("hud-player-join-toast--earn-pulse");
      briefToast.hidden = true;
      briefToastTimer = null;
    }, 3600);
  }

  function prefersTranslateClipboardAssist(): boolean {
    const coarse =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(pointer: coarse)").matches;
    const mobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(
      navigator.userAgent
    );
    return coarse || mobileUa;
  }

  topToolbar.appendChild(getWalletBtn);
  topToolbar.appendChild(playSpaceShareBtn);
  topToolbar.appendChild(playerCount);
  topToolbar.appendChild(nimBalance);
  topToolbar.appendChild(fsBtn);
  topToolbar.appendChild(lobbyBtn);
  topStripMain.appendChild(topToolbar);
  topStrip.appendChild(topStripMain);
  if (!mobilePlayHost) {
    topStrip.appendChild(headerMarqueeHost);
  }

  const leftStack = document.createElement("div");
  leftStack.className = "hud-left-stack";

  const debugPanel = document.createElement("pre");
  debugPanel.className = "hud-debug";
  debugPanel.setAttribute("aria-label", "Debug info");

  /**
   * Rolling server round-trip-time samples (ms) drawn as a sparkline under the debug
   * panel. The host feeds samples via `pushLatencySample` while the panel is visible;
   * the window is wide enough to see periodic spikes (e.g. ~30s payout stalls).
   */
  const LATENCY_GRAPH_CAP = 120;
  const latencySamples: number[] = [];
  let latencyGraphDrawQueued = false;

  const latencyGraph = document.createElement("canvas");
  latencyGraph.className = "hud-debug-latency";
  latencyGraph.width = 440;
  latencyGraph.height = 150;
  latencyGraph.hidden = true;
  latencyGraph.setAttribute("aria-hidden", "true");
  latencyGraph.setAttribute("aria-label", "Server round-trip time graph");

  function drawLatencyGraph(): void {
    latencyGraphDrawQueued = false;
    if (latencyGraph.hidden) return;
    const ctx = latencyGraph.getContext("2d");
    if (!ctx) return;
    /** Backing store is 2× the CSS box; draw in logical (CSS) pixels for crisp text. */
    const SCALE = 2;
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    const W = latencyGraph.width / SCALE;
    const H = latencyGraph.height / SCALE;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "rgba(15, 17, 23, 0.82)";
    ctx.fillRect(0, 0, W, H);

    const padL = 8;
    const padR = 8;
    const padT = 20;
    const padB = 8;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const n = latencySamples.length;
    const cur = n ? (latencySamples[n - 1] ?? null) : null;
    let min = Infinity;
    let max = 0;
    let sum = 0;
    for (const v of latencySamples) {
      if (v < min) min = v;
      if (v > max) max = v;
      sum += v;
    }
    const avg = n ? sum / n : null;
    const yMax = Math.max(50, max * 1.15);
    /** Flag samples noticeably worse than the running average as spikes. */
    const spikeMs = Math.max(150, (avg ?? 0) * 2.5);

    ctx.font = "10px ui-monospace, Menlo, Monaco, Consolas, monospace";
    ctx.textBaseline = "alphabetic";
    const gridSteps = 3;
    for (let i = 0; i <= gridSteps; i++) {
      const yv = (yMax / gridSteps) * i;
      const y = padT + plotH - (yv / yMax) * plotH;
      ctx.strokeStyle = "rgba(61, 70, 90, 0.5)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(W - padR, y);
      ctx.stroke();
      ctx.fillStyle = "rgba(148, 163, 184, 0.65)";
      ctx.fillText(`${Math.round(yv)}`, padL + 2, y - 2);
    }

    if (n >= 2) {
      const stepX = plotW / (LATENCY_GRAPH_CAP - 1);
      const yOf = (v: number): number =>
        padT + plotH - Math.min(1, v / yMax) * plotH;
      const xOf = (i: number): number =>
        padL + (i + (LATENCY_GRAPH_CAP - n)) * stepX;
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const v = latencySamples[i];
        if (v === undefined) continue;
        const x = xOf(i);
        const y = yOf(v);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = "rgba(94, 234, 212, 0.95)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      for (let i = 0; i < n; i++) {
        const v = latencySamples[i];
        if (v === undefined || v < spikeMs) continue;
        ctx.fillStyle = "rgba(248, 113, 113, 0.95)";
        ctx.beginPath();
        ctx.arc(xOf(i), yOf(v), 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const fmt = (v: number | null): string =>
      v === null || !Number.isFinite(v) ? "-" : `${Math.round(v)}`;
    ctx.fillStyle = "rgba(226, 232, 240, 0.92)";
    ctx.font = "11px ui-monospace, Menlo, Monaco, Consolas, monospace";
    ctx.fillText(
      `RTT  now ${fmt(cur)}  min ${fmt(min === Infinity ? null : min)}  avg ${fmt(avg)}  max ${fmt(max || null)} ms`,
      padL,
      15
    );
  }

  function requestLatencyGraphDraw(): void {
    if (latencyGraphDrawQueued) return;
    latencyGraphDrawQueued = true;
    requestAnimationFrame(drawLatencyGraph);
  }

  function syncDebugPanelChrome(): void {
    debugPanel.hidden = !debugPanelVisible;
    debugPanel.setAttribute("aria-hidden", debugPanelVisible ? "false" : "true");
    latencyGraph.hidden = !debugPanelVisible;
    latencyGraph.setAttribute(
      "aria-hidden",
      debugPanelVisible ? "false" : "true"
    );
    if (debugPanelVisible && debugPanelText) {
      debugPanel.textContent = debugPanelText;
    }
    if (debugPanelVisible) requestLatencyGraphDraw();
  }

  function applyDebugPanelVisible(visible: boolean): void {
    if (debugPanelVisible === visible) return;
    debugPanelVisible = visible;
    syncDebugPanelChrome();
    opts?.onDebugPanelVisibleChange?.(visible);
    if (profileMessageKindOpen === "self") {
      oppIdent.setAttribute("aria-pressed", visible ? "true" : "false");
      oppIdent.title = visible ? "Hide debug info" : "Show debug info";
      oppIdent.setAttribute(
        "aria-label",
        visible ? "Hide debug info" : "Show debug info"
      );
    }
  }

  syncDebugPanelChrome();

  const perfHud = document.createElement("div");
  perfHud.className = "hud-perf-hud";
  perfHud.hidden = true;
  perfHud.setAttribute("aria-hidden", "true");
  perfHud.innerHTML = `<span class="hud-perf-hud__fps">-</span><span class="hud-perf-hud__sep"> · </span><span class="hud-perf-hud__ms">-</span>`;
  const perfHudFpsEl = perfHud.querySelector(
    ".hud-perf-hud__fps"
  ) as HTMLSpanElement | null;
  const perfHudMsEl = perfHud.querySelector(
    ".hud-perf-hud__ms"
  ) as HTMLSpanElement | null;
  let perfHudEnabled = false;
  let perfHudLastNow = 0;
  let perfHudFpsSmoothed = 60;
  let brandLinksTitleSecretClicks = 0;

  function setPerfHudEnabled(on: boolean): void {
    if (perfHudEnabled === on) return;
    perfHudEnabled = on;
    perfHud.hidden = !on;
    perfHud.setAttribute("aria-hidden", on ? "false" : "true");
    if (!on) {
      perfHudLastNow = 0;
      if (perfHudFpsEl) perfHudFpsEl.textContent = "-";
      if (perfHudMsEl) perfHudMsEl.textContent = "-";
    }
    opts?.onPerfHudEnabledChange?.(on);
  }

  const canvasLeaderboard = document.createElement("div");
  canvasLeaderboard.className = "canvas-leaderboard";
  canvasLeaderboard.hidden = true;
  canvasLeaderboard.innerHTML = `
    <div class="canvas-leaderboard__title">The Maze - Leaders</div>
    <div class="canvas-leaderboard__timer" hidden></div>
    <div class="canvas-leaderboard__subtitle">Fastest completions</div>
    <div class="canvas-leaderboard__list"></div>
  `;

  const signboardTooltip = document.createElement("div");
  /* Sign bubble: speech bubble anchored just above the sign in the world (hover on desktop, tap on touch). */
  signboardTooltip.className = "sign-bubble";
  signboardTooltip.hidden = true;
  signboardTooltip.setAttribute("role", "tooltip");
  signboardTooltip.innerHTML = `
    <div class="signboard-tooltip__message sign-bubble__text"></div>
    <div class="sign-bubble__foot">
      <img class="signboard-tooltip__identicon sign-bubble__face" alt="" width="16" height="16" hidden />
      <span class="signboard-tooltip__author sign-bubble__author"></span>
      <button type="button" class="sign-bubble__open">Open</button>
    </div>
  `;
  let signboardTooltipActiveId: string | null = null;
  /** Sign shown in the bubble (tile used to anchor it each frame). */
  let signBubbleActive: {
    id: string;
    x: number;
    z: number;
    message: string;
    createdBy: string;
    createdAt: number;
  } | null = null;
  function placeSignBubble(pt: { x: number; y: number } | null): void {
    if (signboardTooltip.hidden) return;
    if (!pt) {
      signboardTooltip.style.visibility = "hidden";
      return;
    }
    const r = ui.getBoundingClientRect();
    const w = signboardTooltip.offsetWidth;
    const h = signboardTooltip.offsetHeight;
    const margin = 8;
    const ax = pt.x - r.left;
    const left = Math.max(w / 2 + margin, Math.min(ax, r.width - w / 2 - margin));
    let top = pt.y - r.top - h - 10;
    const below = top < margin;
    if (below) top = pt.y - r.top + 46;
    signboardTooltip.classList.toggle("sign-bubble--below", below);
    signboardTooltip.style.setProperty("--sign-bubble-tail-x", `${Math.round(ax - left + w / 2)}px`);
    signboardTooltip.style.left = `${Math.round(left)}px`;
    signboardTooltip.style.top = `${Math.round(top)}px`;
    signboardTooltip.style.visibility = "visible";
  }
  const signboardTooltipMessageEl = signboardTooltip.querySelector(
    ".signboard-tooltip__message"
  ) as HTMLElement | null;
  const signboardTooltipIdenticonEl = signboardTooltip.querySelector(
    ".signboard-tooltip__identicon"
  ) as HTMLImageElement | null;
  const signboardTooltipAuthorEl = signboardTooltip.querySelector(
    ".signboard-tooltip__author"
  ) as HTMLElement | null;

  // Signpost message input overlay
  const signpostOverlay = document.createElement("div");
  /* Compose card: same compact layout on desktop and mobile (top-anchored so the keyboard never covers it). */
  signpostOverlay.className = "signpost-overlay signpost-compose";
  signpostOverlay.hidden = true;
  const signpostDialog = document.createElement("div");
  signpostDialog.className = "signpost-overlay__dialog signpost-compose__card";
  signpostDialog.setAttribute("role", "dialog");
  signpostDialog.setAttribute("aria-modal", "true");
  signpostDialog.setAttribute("aria-labelledby", "signpost-compose-title");
  const SIGNPOST_MESSAGE_MAX = 256;
  /** Build hotbar slot icon for the signpost (matches the in-world post + board model). */
  const SIGNPOST_SLOT_ICON_URL = `data:image/svg+xml,${encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">' +
      '<ellipse cx="32" cy="58" rx="12" ry="3" fill="#000" opacity=".28"/>' +
      '<path d="M29 18 L35 17 L36 58 L30 58 Z" fill="#4b3220"/>' +
      '<path d="M8 13 L43 11 L52 19.5 L43 27 L9 28 L10 21 Z" fill="#b98652" stroke="#7a5233" stroke-width="1.2" stroke-linejoin="round"/>' +
      '<path d="M13 32 L46 33 L47 39 L41 44 L12 43 Z" fill="#a47343" stroke="#7a5233" stroke-width="1.2" stroke-linejoin="round"/>' +
      '<path d="M15 19 L33 18.4 M18 23 L28 22.6 M16 37 L30 37.6" stroke="#6e4a2a" stroke-width="1.6" stroke-linecap="round"/>' +
      '<rect x="31" y="18" width="3" height="3" fill="#2a2a2e"/>' +
      '<rect x="30" y="36" width="3" height="3" fill="#2a2a2e"/>' +
    "</svg>"
  )}`;
  /** Build hotbar slot icon for the Patrons board: its rows of faces and names. */
  const PATRONS_BOARD_SLOT_ICON_URL = `data:image/svg+xml,${encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">' +
      '<rect x="9" y="7" width="46" height="50" rx="3" fill="#0b0d1c" stroke="#f6c445" stroke-width="3"/>' +
      '<path d="M22 14.5h20" stroke="#f6c445" stroke-width="3" stroke-linecap="round"/>' +
      '<path d="M30 26h17M30 37h12M30 48h15" stroke="#fff" stroke-width="3.4" stroke-linecap="round"/>' +
      '<circle cx="20" cy="26" r="4.4" fill="#ff8ad4"/><circle cx="20" cy="37" r="4.4" fill="#5eead4"/><circle cx="20" cy="48" r="4.4" fill="#fde047"/>' +
    "</svg>"
  )}`;
  /** Build hotbar slot icon for the dice: one die, seen from a corner like the room. */
  const DICE_SLOT_ICON_URL = `data:image/svg+xml,${encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">' +
      '<ellipse cx="32" cy="56" rx="19" ry="4" fill="#000" opacity=".28"/>' +
      '<g stroke="#b9b2a2" stroke-width="1.2" stroke-linejoin="round">' +
      '<path d="M32 8 54 20 32 32 10 20Z" fill="#fffaf0"/><path d="M10 20 32 32v24L10 44Z" fill="#e2dccd"/><path d="M54 20 32 32v24l22-12Z" fill="#cbc4b4"/></g>' +
      '<g fill="#1f2348"><ellipse cx="32" cy="20" rx="5" ry="2.9"/>' +
      '<ellipse cx="16" cy="29.5" rx="2.2" ry="3.2"/><ellipse cx="26" cy="46.5" rx="2.2" ry="3.2"/>' +
      '<ellipse cx="38" cy="35" rx="2.2" ry="3.2"/><ellipse cx="43" cy="38" rx="2.2" ry="3.2"/><ellipse cx="48" cy="41" rx="2.2" ry="3.2"/></g>' +
    "</svg>"
  )}`;
  const voxelTextToolLabel = (): string => t("voxelText.title");
  const diceToolLabel = (): string => t("dice.title");
  /** Build hotbar slot icon for voxel text: a block letter with a lit side. */
  const VOXEL_TEXT_SLOT_ICON_URL = `data:image/svg+xml,${encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">' +
      '<ellipse cx="33" cy="57" rx="19" ry="3.5" fill="#000" opacity=".28"/>' +
      '<path d="M22 9h20v8h8v38H40V41H24v14H14V17h8z" transform="translate(4 -3)" fill="#b45309"/>' +
      '<path d="M22 9h20v8h8v38H40V41H24v14H14V17h8z" fill="#fbbf24"/>' +
      '<path d="M24 19h16v12H24z" fill="#7c3a06"/>' +
      '<path d="M22 9h20v3H22zM14 17h8v3h-8zM42 17h8v3h-8z" fill="#fde68a"/>' +
    "</svg>"
  )}`;
  signpostDialog.innerHTML = `
    <div class="signpost-compose__head">
      <span class="signpost-compose__icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21v-9"/><path d="M5 4h12l3 3.5-3 3.5H5z"/></svg>
      </span>
      <span class="signpost-compose__title" id="signpost-compose-title">New signpost</span>
      <button type="button" class="signpost-compose__close" aria-label="Cancel">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>
      </button>
    </div>
    <textarea class="signpost-overlay__textarea signpost-compose__input" maxlength="${SIGNPOST_MESSAGE_MAX}" placeholder="What should the sign say?" rows="3" aria-label="Sign message"></textarea>
    <div class="signpost-compose__foot">
      <span class="signpost-overlay__char-count signpost-compose__count">0 / ${SIGNPOST_MESSAGE_MAX}</span>
      <span class="signpost-compose__hint">Ctrl+Enter to place</span>
      <button type="button" class="signpost-overlay__btn signpost-overlay__btn--cancel signpost-compose__btn">Cancel</button>
      <button type="button" class="signpost-overlay__btn signpost-overlay__btn--create signpost-compose__btn" disabled>Place sign</button>
    </div>
  `;
  signpostOverlay.appendChild(signpostDialog);

  const signReadOverlay = document.createElement("div");
  signReadOverlay.className = "other-player-profile sign-read-overlay";
  signReadOverlay.hidden = true;
  signReadOverlay.setAttribute("aria-hidden", "true");
  signReadOverlay.innerHTML = `
    <button type="button" class="other-player-profile__backdrop sign-read-overlay__backdrop" aria-label="Close"></button>
    <div
      class="other-player-profile__dialog sign-read-overlay__dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sign-read-overlay-title"
    >
      <button type="button" class="other-player-profile__close sign-read-overlay__close" aria-label="Close">×</button>
      <div class="other-player-profile__card">
        <div class="other-player-profile__card-main">
          <img class="other-player-profile__identicon sign-read-overlay__identicon" alt="" width="76" height="76" hidden />
          <div class="other-player-profile__card-body">
            <div class="other-player-profile__name-primary-wrap">
              <button type="button" class="other-player-profile__display-name sign-read-overlay__author-name" id="sign-read-overlay-title"></button>
              <span class="other-player-profile__wallet-short sign-read-overlay__wallet-short" hidden></span>
            </div>
            <div class="other-player-profile__message-wrap sign-read-overlay__message-wrap">
              <div class="other-player-profile__message-text sign-read-overlay__message"></div>
              <textarea class="other-player-profile__message-text other-player-profile__message-text--editing sign-read-overlay__edit" maxlength="${SIGNPOST_MESSAGE_MAX}" rows="4" hidden aria-label="Sign message"></textarea>
              <div class="signpost-overlay__char-count sign-read-overlay__char-count" hidden></div>
            </div>
          </div>
        </div>
        <div class="other-player-profile__card-footer sign-read-overlay__footer" hidden>
          <p class="sign-read-overlay__note" hidden role="status" aria-live="polite"></p>
          <div class="sign-read-overlay__footer-actions">
            <button type="button" class="signpost-overlay__btn signpost-overlay__btn--cancel sign-read-overlay__edit-btn">Edit message</button>
            <button type="button" class="signpost-overlay__btn signpost-overlay__btn--create sign-read-overlay__save-btn" hidden>Save</button>
            <button type="button" class="signpost-overlay__btn signpost-overlay__btn--cancel sign-read-overlay__cancel-edit-btn" hidden>Cancel</button>
          </div>
        </div>
      </div>
    </div>
  `;
  const signReadMessageEl = signReadOverlay.querySelector(
    ".sign-read-overlay__message"
  ) as HTMLElement;
  const signReadEditEl = signReadOverlay.querySelector(
    ".sign-read-overlay__edit"
  ) as HTMLTextAreaElement;
  const signReadCharCountEl = signReadOverlay.querySelector(
    ".sign-read-overlay__char-count"
  ) as HTMLElement;
  const signReadNoteEl = signReadOverlay.querySelector(
    ".sign-read-overlay__note"
  ) as HTMLElement;
  const signReadAuthorBtn = signReadOverlay.querySelector(
    ".sign-read-overlay__author-name"
  ) as HTMLButtonElement;
  const signReadWalletShortEl = signReadOverlay.querySelector(
    ".sign-read-overlay__wallet-short"
  ) as HTMLElement;
  const signReadIdenticonEl = signReadOverlay.querySelector(
    ".sign-read-overlay__identicon"
  ) as HTMLImageElement;
  const signReadCloseBtn = signReadOverlay.querySelector(
    ".sign-read-overlay__close"
  ) as HTMLButtonElement;
  const signReadBackdrop = signReadOverlay.querySelector(
    ".sign-read-overlay__backdrop"
  ) as HTMLButtonElement;
  const signReadFooterEl = signReadOverlay.querySelector(
    ".sign-read-overlay__footer"
  ) as HTMLElement;
  const signReadEditBtn = signReadOverlay.querySelector(
    ".sign-read-overlay__edit-btn"
  ) as HTMLButtonElement;
  const signReadSaveBtn = signReadOverlay.querySelector(
    ".sign-read-overlay__save-btn"
  ) as HTMLButtonElement;
  const signReadCancelEditBtn = signReadOverlay.querySelector(
    ".sign-read-overlay__cancel-edit-btn"
  ) as HTMLButtonElement;

  const billboardOverlay = document.createElement("div");
  billboardOverlay.className = "billboard-modal";
  billboardOverlay.hidden = true;
  const billboardDialog = document.createElement("div");
  billboardDialog.className = "billboard-modal__dialog";
  billboardDialog.setAttribute("role", "dialog");
  billboardDialog.setAttribute("aria-modal", "true");
  billboardDialog.setAttribute("aria-labelledby", "billboard-modal-title");
  billboardDialog.innerHTML = `
    <div class="billboard-modal__header">
      <h2 id="billboard-modal-title" class="billboard-modal__title">Place billboard</h2>
      <div class="billboard-modal__header-actions">
        <button type="button" class="billboard-modal__btn billboard-modal__btn--ghost billboard-modal__btn--cancel">Cancel</button>
        <button type="button" class="billboard-modal__btn billboard-modal__btn--primary billboard-modal__btn--place">Place</button>
      </div>
    </div>
    <div class="billboard-modal__body">
      <div class="billboard-modal__field">
        <span class="billboard-modal__label" id="billboard-size-label">Size</span>
        <div class="billboard-modal__size-row" role="group" aria-labelledby="billboard-size-label">
          <button type="button" id="billboard-size-4x1" class="billboard-modal__size-btn billboard-modal__size-btn--active" aria-pressed="true">4×1</button>
          <button type="button" id="billboard-size-2x1" class="billboard-modal__size-btn" aria-pressed="false">2×1</button>
        </div>
        <p id="billboard-size-hint" class="billboard-modal__hint">4×1 is horizontal along the grid; 2×1 is vertical (tall).</p>
      </div>
      <div class="billboard-modal__tabs" role="tablist" aria-label="Billboard content">
        <button type="button" id="billboard-tab-images" class="billboard-modal__tab billboard-modal__tab--active" role="tab" aria-selected="true">Images</button>
        <button type="button" id="billboard-tab-campaign" class="billboard-modal__tab" role="tab" aria-selected="false" hidden>Campaign</button>
        <button type="button" id="billboard-tab-other" class="billboard-modal__tab" role="tab" aria-selected="false">Other</button>
      </div>
      <div id="billboard-panel-images" class="billboard-modal__source-panel">
        <div class="billboard-modal__field">
          <span class="billboard-modal__label" id="billboard-rotation-label">Rotation</span>
          <ul id="billboard-rotation-list" class="billboard-modal__slides-list" aria-labelledby="billboard-rotation-label"></ul>
          <div class="billboard-modal__add-slide-row">
            <select id="billboard-rotation-add" class="billboard-modal__select" aria-label="Advert to add to rotation"></select>
            <button type="button" id="billboard-rotation-add-btn" class="billboard-modal__btn billboard-modal__btn--ghost">Add</button>
          </div>
          <p id="billboard-rotation-hint" class="billboard-modal__hint"></p>
        </div>
        <div class="billboard-modal__field">
          <label class="billboard-modal__label" for="billboard-rotation-interval">Seconds per slide</label>
          <input type="number" id="billboard-rotation-interval" class="billboard-modal__input billboard-modal__input--number" min="1" max="300" step="1" value="8" />
        </div>
        <div class="billboard-modal__preview" aria-hidden="true">
          <img id="billboard-preview-img" class="billboard-modal__preview-img" alt="" decoding="async" />
        </div>
      </div>
      <div id="billboard-panel-campaign" class="billboard-modal__source-panel" hidden>
        <div class="billboard-modal__field">
          <label class="billboard-modal__label" for="billboard-rotation-set">Rotation set</label>
          <select id="billboard-rotation-set" class="billboard-modal__select" aria-label="Campaign rotation set"></select>
          <p class="billboard-modal__hint">Admin-managed playlist of placeholders and approved campaigns. Content updates when players change rooms.</p>
        </div>
      </div>
      <div id="billboard-panel-other" class="billboard-modal__source-panel" hidden>
        <div class="billboard-modal__field">
          <label class="billboard-modal__label" for="billboard-chart-range">NIM price chart</label>
          <select id="billboard-chart-range" class="billboard-modal__select" aria-label="Chart time range">
            <option value="24h">24 hours (candles)</option>
            <option value="7d">7 days (candles)</option>
          </select>
          <p class="billboard-modal__hint">USD OHLC from CoinGecko (nim-chart-service). “Visit” opens CoinGecko while you stand on the board.</p>
        </div>
        <div class="billboard-modal__field">
          <label class="billboard-modal__label billboard-modal__label--inline">
            <input type="checkbox" id="billboard-chart-range-cycle" class="billboard-modal__checkbox" />
            Cycle views: 24h → 7d
          </label>
          <p class="billboard-modal__hint">When on, the board rotates these ranges. The range menu is used when cycling is off.</p>
        </div>
        <div id="billboard-chart-cycle-interval-wrap" class="billboard-modal__field" hidden>
          <label class="billboard-modal__label" for="billboard-chart-cycle-interval">Seconds per view</label>
          <input type="number" id="billboard-chart-cycle-interval" class="billboard-modal__input billboard-modal__input--number" min="5" max="300" step="1" value="20" />
        </div>
        <div class="billboard-modal__field">
          <label class="billboard-modal__label" for="billboard-chart-fallback">If chart unavailable, show</label>
          <select id="billboard-chart-fallback" class="billboard-modal__select" aria-label="Fallback image when chart cannot load"></select>
          <p class="billboard-modal__hint">Uses a preset billboard image until the chart loads again.</p>
        </div>
        <div class="billboard-modal__chart-preview-wrap" aria-hidden="true">
          <canvas id="billboard-chart-preview" class="billboard-modal__chart-preview" width="${NIM_BILLBOARD_CHART_W}" height="${NIM_BILLBOARD_CHART_H}"></canvas>
        </div>
      </div>
    </div>
  `;
  billboardOverlay.appendChild(billboardDialog);

  const billboardRotationAddSelect = billboardDialog.querySelector(
    "#billboard-rotation-add"
  ) as HTMLSelectElement | null;
  if (billboardRotationAddSelect) {
    for (const a of BILLBOARD_ADVERTS_CATALOG) {
      const opt = document.createElement("option");
      opt.value = a.id;
      opt.textContent = a.name;
      billboardRotationAddSelect.appendChild(opt);
    }
  }
  const billboardRotationListEl = billboardDialog.querySelector(
    "#billboard-rotation-list"
  ) as HTMLUListElement | null;
  const billboardRotationHintEl = billboardDialog.querySelector(
    "#billboard-rotation-hint"
  ) as HTMLElement | null;
  const billboardRotationIntervalInput = billboardDialog.querySelector(
    "#billboard-rotation-interval"
  ) as HTMLInputElement | null;
  const billboardRotationAddBtn = billboardDialog.querySelector(
    "#billboard-rotation-add-btn"
  ) as HTMLButtonElement | null;
  const billboardTabImagesBtn = billboardDialog.querySelector(
    "#billboard-tab-images"
  ) as HTMLButtonElement | null;
  const billboardTabOtherBtn = billboardDialog.querySelector(
    "#billboard-tab-other"
  ) as HTMLButtonElement | null;
  const billboardTabCampaignBtn = billboardDialog.querySelector(
    "#billboard-tab-campaign"
  ) as HTMLButtonElement | null;
  const billboardPanelImagesEl = billboardDialog.querySelector(
    "#billboard-panel-images"
  ) as HTMLElement | null;
  const billboardPanelCampaignEl = billboardDialog.querySelector(
    "#billboard-panel-campaign"
  ) as HTMLElement | null;
  const billboardPanelOtherEl = billboardDialog.querySelector(
    "#billboard-panel-other"
  ) as HTMLElement | null;
  const billboardRotationSetSelect = billboardDialog.querySelector(
    "#billboard-rotation-set"
  ) as HTMLSelectElement | null;
  const billboardChartRangeSelect = billboardDialog.querySelector(
    "#billboard-chart-range"
  ) as HTMLSelectElement | null;
  const billboardChartFallbackSelect = billboardDialog.querySelector(
    "#billboard-chart-fallback"
  ) as HTMLSelectElement | null;
  const billboardChartRangeCycleInput = billboardDialog.querySelector(
    "#billboard-chart-range-cycle"
  ) as HTMLInputElement | null;
  const billboardChartCycleIntervalInput = billboardDialog.querySelector(
    "#billboard-chart-cycle-interval"
  ) as HTMLInputElement | null;
  const billboardChartCycleIntervalWrap = billboardDialog.querySelector(
    "#billboard-chart-cycle-interval-wrap"
  ) as HTMLElement | null;
  if (billboardChartFallbackSelect) {
    for (const a of BILLBOARD_ADVERTS_CATALOG) {
      const opt = document.createElement("option");
      opt.value = a.id;
      opt.textContent = a.name;
      billboardChartFallbackSelect.appendChild(opt);
    }
    billboardChartFallbackSelect.value = DEFAULT_BILLBOARD_CHART_FALLBACK_ADVERT_ID;
  }

  const externalVisitConfirmOverlay = document.createElement("div");
  externalVisitConfirmOverlay.className = "external-visit-confirm";
  externalVisitConfirmOverlay.hidden = true;
  externalVisitConfirmOverlay.setAttribute("aria-hidden", "true");
  externalVisitConfirmOverlay.innerHTML = `
    <div class="external-visit-confirm__backdrop" aria-hidden="true"></div>
    <div class="external-visit-confirm__dialog" role="dialog" aria-modal="true" aria-labelledby="external-visit-title">
      <h2 id="external-visit-title" class="external-visit-confirm__title">Open external website?</h2>
      <p class="external-visit-confirm__lead" id="external-visit-lead">You are about to leave Nimiq Space and open a link in a new tab.</p>
      <p class="external-visit-confirm__url" id="external-visit-url"></p>
      <p class="external-visit-confirm__disclaimer" id="external-visit-disclaimer"><em>Nimiq Space does not control the content or safety of external sites.</em></p>
      <div class="external-visit-confirm__actions">
        <button type="button" class="external-visit-confirm__btn external-visit-confirm__btn--cancel">Cancel</button>
        <button type="button" class="external-visit-confirm__btn external-visit-confirm__btn--confirm">Continue</button>
      </div>
    </div>
  `;

  const confirmDialogOverlay = document.createElement("div");
  confirmDialogOverlay.className = "external-visit-confirm confirm-dialog";
  confirmDialogOverlay.hidden = true;
  confirmDialogOverlay.setAttribute("aria-hidden", "true");
  confirmDialogOverlay.innerHTML = `
    <div class="external-visit-confirm__backdrop" aria-hidden="true"></div>
    <div class="external-visit-confirm__dialog" role="dialog" aria-modal="true" aria-labelledby="confirm-dialog-title">
      <h2 id="confirm-dialog-title" class="external-visit-confirm__title"></h2>
      <p class="external-visit-confirm__lead" id="confirm-dialog-message"></p>
      <p class="external-visit-confirm__url" id="confirm-dialog-detail" hidden></p>
      <div class="external-visit-confirm__actions">
        <button type="button" class="external-visit-confirm__btn external-visit-confirm__btn--cancel">Cancel</button>
        <button type="button" class="external-visit-confirm__btn external-visit-confirm__btn--confirm">Confirm</button>
      </div>
    </div>
  `;

  const FEEDBACK_MESSAGE_MAX = 700;
  const FEEDBACK_REPORT_REASON_MAX = 400;
  const feedbackOverlay = document.createElement("div");
  feedbackOverlay.className = "signpost-overlay feedback-overlay";
  feedbackOverlay.hidden = true;
  feedbackOverlay.setAttribute("aria-hidden", "true");
  feedbackOverlay.innerHTML = `
    <div class="feedback-overlay__backdrop" aria-hidden="true"></div>
    <div class="signpost-overlay__dialog" role="dialog" aria-modal="true" aria-labelledby="hud-feedback-title">
      <div class="signpost-overlay__header feedback-overlay__header">
        <div class="feedback-overlay__header-side feedback-overlay__header-side--start">
          <button type="button" class="signpost-overlay__btn signpost-overlay__btn--create" id="hud-feedback-primary">Send</button>
        </div>
        <div class="feedback-overlay__header-center">
          <span id="hud-feedback-title" class="signpost-overlay__title feedback-overlay__title">Feedback</span>
          <div class="feedback-overlay__tabs" role="tablist" aria-label="Feedback views">
            <button type="button" class="feedback-overlay__tab is-active" data-feedback-tab="new" role="tab" aria-selected="true">New</button>
            <button type="button" class="feedback-overlay__tab" data-feedback-tab="mine" role="tab" aria-selected="false">My feedback</button>
          </div>
        </div>
        <div class="feedback-overlay__header-side feedback-overlay__header-side--end">
          <button type="button" class="signpost-overlay__btn signpost-overlay__btn--cancel">Close</button>
        </div>
      </div>
      <div class="signpost-overlay__body feedback-overlay__body">
        <div class="feedback-overlay__panel" data-feedback-panel="new">
          <div id="hud-feedback-kind-wrap" class="feedback-overlay__kind-wrap">
            <label class="signpost-overlay__label" for="hud-feedback-kind">Type</label>
            <select id="hud-feedback-kind" class="feedback-overlay__kind">
              <option value="bug">Bug</option>
              <option value="feature">Feature request</option>
              <option value="suggestion" selected>Suggestion</option>
            </select>
          </div>
          <div id="hud-feedback-report-context" class="feedback-overlay__report-context" hidden>
            <div class="feedback-overlay__report-heading">Reported message</div>
            <dl class="feedback-overlay__report-meta">
              <div class="feedback-overlay__report-meta-row">
                <dt>Player</dt>
                <dd id="hud-feedback-report-player"></dd>
              </div>
              <div class="feedback-overlay__report-meta-row">
                <dt>Wallet</dt>
                <dd id="hud-feedback-report-wallet" class="mono"></dd>
              </div>
            </dl>
            <div id="hud-feedback-report-message" class="feedback-overlay__report-message" aria-readonly="true"></div>
          </div>
          <label class="signpost-overlay__label" for="hud-feedback-textarea" id="hud-feedback-label">Share issue details and what you'd like improved (max ${FEEDBACK_MESSAGE_MAX} characters)</label>
          <textarea id="hud-feedback-textarea" class="signpost-overlay__textarea" maxlength="${FEEDBACK_MESSAGE_MAX}" placeholder="Describe what happened, where it occurred, and what should be improved." rows="6"></textarea>
          <div class="signpost-overlay__char-count" id="hud-feedback-char-count">0 / ${FEEDBACK_MESSAGE_MAX}</div>
        </div>
        <div class="feedback-overlay__panel" data-feedback-panel="mine" hidden>
          <p class="feedback-overlay__hint">Your submitted tickets and admin replies.</p>
          <div id="hud-feedback-list" class="feedback-overlay__list" role="list"></div>
          <p id="hud-feedback-list-empty" class="feedback-overlay__empty" hidden>No feedback yet.</p>
        </div>
        <div class="feedback-overlay__panel" data-feedback-panel="thread" hidden>
          <button type="button" class="feedback-overlay__back" id="hud-feedback-back">← Back to list</button>
          <div id="hud-feedback-thread-meta" class="feedback-overlay__thread-meta"></div>
          <div id="hud-feedback-thread-msgs" class="feedback-overlay__thread"></div>
          <label class="signpost-overlay__label" for="hud-feedback-reply">Your reply</label>
          <textarea id="hud-feedback-reply" class="signpost-overlay__textarea" maxlength="${FEEDBACK_MESSAGE_MAX}" placeholder="Add a follow-up…" rows="4"></textarea>
          <div class="signpost-overlay__char-count" id="hud-feedback-reply-count">0 / ${FEEDBACK_MESSAGE_MAX}</div>
        </div>
        <p class="feedback-overlay__error" hidden></p>
      </div>
    </div>
  `;

  const brandLinksOverlay = document.createElement("div");
  brandLinksOverlay.className = "brand-links-overlay";
  brandLinksOverlay.hidden = true;
  brandLinksOverlay.setAttribute("aria-hidden", "true");
  brandLinksOverlay.innerHTML = `
    <div class="brand-links-overlay__backdrop" aria-hidden="true"></div>
    <div class="brand-links-overlay__dialog" role="dialog" aria-modal="true" aria-labelledby="brand-links-title">
      <div class="brand-links-overlay__header">
        <button type="button" class="brand-links-overlay__close" aria-label="Close">${nimiqIconUseMarkup("nq-close", { width: 20, height: 20, class: "brand-links-overlay__close-icon" })}</button>
        <h2 class="main-menu__title brand-links-overlay__brand-title" id="brand-links-title">
          <span class="main-menu__title-nimiq">NIMIQ</span>
          <span class="main-menu__title-space">SPACE</span>
        </h2>
      </div>
      <div class="brand-links-overlay__body">
        <div class="brand-links-overlay__social">
          <a class="brand-links-overlay__social-tile" href="${TELEGRAM_URL}" target="_blank" rel="noopener noreferrer">
            <img class="brand-links-overlay__social-icon" src="${telegramIconUrl}" alt="" width="36" height="36" aria-hidden="true" />
            <span class="brand-links-overlay__social-label">Telegram</span>
          </a>
          <a class="brand-links-overlay__social-tile" href="${X_URL}" target="_blank" rel="noopener noreferrer">
            <img class="brand-links-overlay__social-icon" src="${xIconUrl}" alt="" width="36" height="36" aria-hidden="true" />
            <span class="brand-links-overlay__social-label">X (Twitter)</span>
          </a>
        </div>
        <button type="button" class="brand-links-overlay__feedback" hidden aria-label="Feedback">
          <span class="brand-links-overlay__feedback-label">Feedback</span>
        </button>
        <div class="brand-links-overlay__wallet-stack">
          <img class="brand-links-overlay__wallet-identicon" alt="" hidden />
          <div class="brand-links-overlay__address-row">
            <button type="button" class="brand-links-overlay__address-copy" hidden aria-label="Copy wallet address to clipboard"></button>
            <span class="brand-links-overlay__copy-feedback" hidden aria-live="polite"></span>
          </div>
          <a class="brand-links-overlay__wallet nq-button-pill light-blue" href="${NIMIQ_WALLET_URL}" target="_blank" rel="noopener noreferrer">
            <span>Open Wallet</span>
          </a>
        </div>
        <div
          class="brand-links-overlay__qr-view"
          hidden
          aria-hidden="true"
          tabindex="0"
          role="button"
          aria-label="Return to links and wallet"
        >
          <div class="brand-links-overlay__qr-canvas-host"></div>
        </div>
      </div>
    </div>
  `;

  leftStack.appendChild(debugPanel);
  leftStack.appendChild(latencyGraph);
  leftStack.appendChild(canvasLeaderboard);
  
  /* Open the full sign card (author, edit) from the bubble — mainly for touch. */
  signboardTooltip
    .querySelector(".sign-bubble__open")
    ?.addEventListener("click", (e) => {
      e.stopPropagation();
      if (signBubbleActive) showSignReadModal(signBubbleActive);
    });
  
  topWrap.appendChild(restartBanner);
  topWrap.appendChild(topStrip);
  ui.appendChild(statusSub);

  const tutorialStepCoach = document.createElement("div");
  tutorialStepCoach.className = "tutorial-step-coach";
  tutorialStepCoach.hidden = true;
  tutorialStepCoach.setAttribute("role", "status");
  tutorialStepCoach.setAttribute("aria-live", "polite");
  tutorialStepCoach.innerHTML = `
    <div class="tutorial-step-coach__track" aria-hidden="true">
      <div class="tutorial-step-coach__step" data-step="mine">
        <span class="tutorial-step-coach__label">Mine</span>
        <span class="tutorial-step-coach__node"></span>
      </div>
      <div class="tutorial-step-coach__connector" data-after="mine">
        <span class="tutorial-step-coach__connector-fill"></span>
      </div>
      <div class="tutorial-step-coach__step" data-step="pay">
        <span class="tutorial-step-coach__label">Pay</span>
        <span class="tutorial-step-coach__node"></span>
      </div>
      <div class="tutorial-step-coach__connector" data-after="pay">
        <span class="tutorial-step-coach__connector-fill"></span>
      </div>
      <div class="tutorial-step-coach__step" data-step="exit">
        <span class="tutorial-step-coach__label">Exit</span>
        <span class="tutorial-step-coach__node"></span>
      </div>
    </div>
    <div class="tutorial-step-coach__hint"></div>
  `;
  const tutorialStepCoachHint = tutorialStepCoach.querySelector(
    ".tutorial-step-coach__hint"
  ) as HTMLElement;
  const tutorialStepCoachSteps = Array.from(
    tutorialStepCoach.querySelectorAll(".tutorial-step-coach__step")
  ) as HTMLElement[];
  const tutorialStepCoachConnectors = Array.from(
    tutorialStepCoach.querySelectorAll(".tutorial-step-coach__connector")
  ) as HTMLElement[];
  /** Escape + tint action words that match the intent pill (e.g. Unlock). */
  function formatTutorialCoachHint(hint: string): string {
    const escaped = String(hint ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
    return escaped.replace(
      /\bUnlock\b/g,
      '<span class="tutorial-step-coach__hint-em">Unlock</span>'
    );
  }
  let tutorialStepCoachPulseTimer: ReturnType<typeof setTimeout> | null = null;
  topWrap.appendChild(tutorialStepCoach);

  const tutorialCinematic = document.createElement("div");
  tutorialCinematic.className = "tutorial-cinematic";
  tutorialCinematic.hidden = true;
  tutorialCinematic.setAttribute("aria-live", "polite");
  tutorialCinematic.setAttribute("role", "status");
  tutorialCinematic.innerHTML = `
    <div class="tutorial-cinematic__veil" aria-hidden="true"></div>
    <div class="tutorial-cinematic__stack">
      <p class="tutorial-cinematic__title"></p>
      <p class="tutorial-cinematic__subtitle" hidden></p>
      <button type="button" class="tutorial-cinematic__cta nq-button-pill" hidden></button>
    </div>
  `;
  const tutorialCinematicTitle = tutorialCinematic.querySelector(
    ".tutorial-cinematic__title"
  ) as HTMLElement;
  const tutorialCinematicSubtitle = tutorialCinematic.querySelector(
    ".tutorial-cinematic__subtitle"
  ) as HTMLElement;
  const tutorialCinematicCta = tutorialCinematic.querySelector(
    ".tutorial-cinematic__cta"
  ) as HTMLButtonElement;
  letter.appendChild(tutorialCinematic);

  type TutorialCinematicItem =
    | { kind: "title"; title: string }
    | { kind: "daily_earn_limit" };

  const tutorialCinematicQueue: TutorialCinematicItem[] = [];
  let tutorialCinematicPlaying = false;
  let tutorialCinematicHideTimer: ReturnType<typeof setTimeout> | null = null;

  function formatTutorialCinematicTitle(title: string): string {
    const escaped = String(title ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
    // Brand split for the Hub welcome beat.
    if (/\bNimiq Space\b/.test(escaped)) {
      return escaped.replace(
        /\bNimiq Space\b/g,
        '<span class="tutorial-cinematic__brand"><span class="tutorial-cinematic__brand-nimiq">Nimiq</span> <span class="tutorial-cinematic__brand-space">Space</span></span>'
      );
    }
    // Accent the NIM token name in earn/spend beats.
    return escaped.replace(
      /\bNIM\b/g,
      '<span class="tutorial-cinematic__nim">NIM</span>'
    );
  }

  function clearTutorialCinematicChrome(): void {
    tutorialCinematicTitle.innerHTML = "";
    tutorialCinematicSubtitle.textContent = "";
    tutorialCinematicSubtitle.hidden = true;
    tutorialCinematicCta.hidden = true;
    tutorialCinematicCta.textContent = "";
    tutorialCinematicCta.onclick = null;
    tutorialCinematic.classList.remove("tutorial-cinematic--interactive");
    tutorialCinematic.setAttribute("role", "status");
    tutorialCinematic.removeAttribute("aria-modal");
    window.removeEventListener("keydown", onDailyEarnLimitCinematicKeydown, true);
  }

  function hideTutorialCinematicOverlay(): void {
    tutorialCinematic.classList.remove("tutorial-cinematic--visible");
    if (tutorialCinematicHideTimer !== null) {
      clearTimeout(tutorialCinematicHideTimer);
    }
    tutorialCinematicHideTimer = setTimeout(() => {
      tutorialCinematic.hidden = true;
      clearTutorialCinematicChrome();
      tutorialCinematicPlaying = false;
      tutorialCinematicHideTimer = null;
      playNextTutorialCinematic();
    }, 700);
  }

  function onDailyEarnLimitCinematicKeydown(ev: KeyboardEvent): void {
    if (ev.key !== "Escape") return;
    ev.preventDefault();
    ev.stopPropagation();
    window.removeEventListener("keydown", onDailyEarnLimitCinematicKeydown, true);
    hideTutorialCinematicOverlay();
  }

  function playNextTutorialCinematic(): void {
    if (tutorialCinematicPlaying) return;
    const next = tutorialCinematicQueue.shift();
    if (!next) return;
    tutorialCinematicPlaying = true;
    clearTutorialCinematicChrome();
    window.removeEventListener("keydown", onDailyEarnLimitCinematicKeydown, true);
    if (next.kind === "daily_earn_limit") {
      tutorialCinematicTitle.innerHTML = formatTutorialCinematicTitle(
        t("dailyEarn.limitTitle")
      );
      tutorialCinematicSubtitle.textContent = t("dailyEarn.limitSubtitle");
      tutorialCinematicSubtitle.hidden = false;
      tutorialCinematicCta.textContent = t("dailyEarn.openAchievements");
      tutorialCinematicCta.hidden = false;
      tutorialCinematic.classList.add("tutorial-cinematic--interactive");
      tutorialCinematic.setAttribute("role", "dialog");
      tutorialCinematic.setAttribute("aria-modal", "true");
      tutorialCinematicCta.onclick = () => {
        window.removeEventListener(
          "keydown",
          onDailyEarnLimitCinematicKeydown,
          true
        );
        hideTutorialCinematicOverlay();
        achievementPanel.open();
      };
      window.addEventListener("keydown", onDailyEarnLimitCinematicKeydown, true);
    } else {
      tutorialCinematicTitle.innerHTML = formatTutorialCinematicTitle(next.title);
    }
    tutorialCinematic.hidden = false;
    // Force reflow so the enter class animates even on back-to-back shows.
    void tutorialCinematic.offsetWidth;
    tutorialCinematic.classList.add("tutorial-cinematic--visible");
    if (tutorialCinematicHideTimer !== null) {
      clearTimeout(tutorialCinematicHideTimer);
    }
    const dwellMs = next.kind === "daily_earn_limit" ? 5200 : 2800;
    tutorialCinematicHideTimer = setTimeout(() => {
      window.removeEventListener(
        "keydown",
        onDailyEarnLimitCinematicKeydown,
        true
      );
      hideTutorialCinematicOverlay();
    }, dwellMs);
    if (next.kind === "daily_earn_limit") {
      requestAnimationFrame(() => tutorialCinematicCta.focus());
    }
  }

  function showTutorialCinematic(title: string): void {
    const text = String(title ?? "").trim();
    if (!text) return;
    tutorialCinematicQueue.push({ kind: "title", title: text });
    playNextTutorialCinematic();
  }

  function showDailyEarnLimitCinematic(): void {
    tutorialCinematicQueue.push({ kind: "daily_earn_limit" });
    playNextTutorialCinematic();
  }

  ui.appendChild(topWrap);
  ui.appendChild(translateClipboardHintToast);
  ui.appendChild(briefToast);
  ui.appendChild(leftStack);
  ui.appendChild(perfHud);
  letter.appendChild(signpostOverlay);
  letter.appendChild(signReadOverlay);
  letter.appendChild(billboardOverlay);

  const unlockPadSettingsOverlay = document.createElement("div");
  unlockPadSettingsOverlay.className = "billboard-modal unlock-pad-settings-modal";
  unlockPadSettingsOverlay.hidden = true;
  unlockPadSettingsOverlay.innerHTML = `
    <div class="billboard-modal__dialog unlock-pad-settings-modal__dialog" role="dialog" aria-modal="true" aria-labelledby="unlock-pad-settings-title">
      <div class="billboard-modal__header">
        <h2 id="unlock-pad-settings-title" class="billboard-modal__title">Unlock Pad Settings</h2>
        <div class="billboard-modal__header-actions">
          <button type="button" class="billboard-modal__btn billboard-modal__btn--ghost" id="unlock-pad-settings-cancel">Cancel</button>
          <button type="button" class="billboard-modal__btn billboard-modal__btn--primary" id="unlock-pad-settings-save">Save</button>
        </div>
      </div>
      <div class="billboard-modal__body">
        <div class="billboard-modal__field">
          <label class="billboard-modal__label" for="unlock-pad-settings-amount">Amount (NIM)</label>
          <input type="text" id="unlock-pad-settings-amount" class="billboard-modal__input" inputmode="decimal" autocomplete="off" />
          <p class="billboard-modal__hint">Stored as luna on the server. Example: 0.01</p>
        </div>
        <div class="billboard-modal__field">
          <label class="billboard-modal__label" for="unlock-pad-settings-recipient">Recipient (optional — server default if blank)</label>
          <input type="text" id="unlock-pad-settings-recipient" class="billboard-modal__input" autocomplete="off" spellcheck="false" />
        </div>
        <div class="billboard-modal__field">
          <label class="billboard-modal__label" for="unlock-pad-settings-button-label">Button label</label>
          <input type="text" id="unlock-pad-settings-button-label" class="billboard-modal__input" autocomplete="off" maxlength="48" />
        </div>
        <div class="billboard-modal__field" id="unlock-pad-settings-proof-field">
          <label class="billboard-modal__label" for="unlock-pad-settings-proof-mode">Proof mode</label>
          <select id="unlock-pad-settings-proof-mode" class="billboard-modal__select">
            <option value="payment_intent">Payment intent</option>
            <option value="optimistic">Optimistic</option>
          </select>
          <p class="billboard-modal__hint" id="unlock-pad-settings-proof-hint" hidden>Optimistic — tutorial (forced in this room).</p>
        </div>
        <p class="billboard-modal__hint unlock-pad-settings-modal__error" id="unlock-pad-settings-error" hidden></p>
      </div>
    </div>
  `;
  letter.appendChild(unlockPadSettingsOverlay);
  const unlockPadSettingsAmountInput = unlockPadSettingsOverlay.querySelector(
    "#unlock-pad-settings-amount"
  ) as HTMLInputElement;
  const unlockPadSettingsRecipientInput = unlockPadSettingsOverlay.querySelector(
    "#unlock-pad-settings-recipient"
  ) as HTMLInputElement;
  const unlockPadSettingsButtonLabelInput =
    unlockPadSettingsOverlay.querySelector(
      "#unlock-pad-settings-button-label"
    ) as HTMLInputElement;
  const unlockPadSettingsProofModeSelect =
    unlockPadSettingsOverlay.querySelector(
      "#unlock-pad-settings-proof-mode"
    ) as HTMLSelectElement;
  const unlockPadSettingsProofHint = unlockPadSettingsOverlay.querySelector(
    "#unlock-pad-settings-proof-hint"
  ) as HTMLElement;
  const unlockPadSettingsError = unlockPadSettingsOverlay.querySelector(
    "#unlock-pad-settings-error"
  ) as HTMLElement;
  const unlockPadSettingsCancelBtn = unlockPadSettingsOverlay.querySelector(
    "#unlock-pad-settings-cancel"
  ) as HTMLButtonElement;
  const unlockPadSettingsSaveBtn = unlockPadSettingsOverlay.querySelector(
    "#unlock-pad-settings-save"
  ) as HTMLButtonElement;

  letter.appendChild(externalVisitConfirmOverlay);
  letter.appendChild(confirmDialogOverlay);
  letter.appendChild(feedbackOverlay);
  letter.appendChild(brandLinksOverlay);

  // Loading overlay for room transitions
  const loadingOverlay = document.createElement("div");
  loadingOverlay.className = "loading-overlay";
  /**
   * The overlay covers the play area only: the top strip (toolbar + marquee) stays visible
   * above the overlay. Before the HUD is laid out (first load, menus) the strip has no height and
   * the overlay covers the whole screen as before.
   */
  const syncLoadingOverlayTop = (): void => {
    const r = topStrip.getBoundingClientRect();
    loadingOverlay.style.top = r.height > 0 && r.bottom > 0 ? `${Math.floor(r.bottom)}px` : "";
  };
  if (typeof ResizeObserver !== "undefined") {
    new ResizeObserver(() => {
      if (!loadingOverlay.hidden) syncLoadingOverlayTop();
    }).observe(topStrip);
  }
  loadingOverlay.hidden = true;
  loadingOverlay.innerHTML = `
    <div class="loading-overlay__content">
      ${nimiqHexLoaderSvg("loading-overlay__spinner")}
      <div class="loading-overlay__text">Loading room...</div>
      <button type="button" class="loading-overlay__return-hub nq-button-pill light-blue" hidden>Return to Hub</button>
    </div>
  `;
  const loadingOverlayText = loadingOverlay.querySelector(
    ".loading-overlay__text"
  ) as HTMLDivElement | null;
  const loadingReturnHubBtn = loadingOverlay.querySelector(
    ".loading-overlay__return-hub"
  ) as HTMLButtonElement | null;
  if (loadingReturnHubBtn) {
    loadingReturnHubBtn.setAttribute("aria-label", "Return to Hub");
  }
  letter.appendChild(loadingOverlay);

  const disconnectModal = document.createElement("div");
  disconnectModal.className = "hud-disconnect-modal";
  disconnectModal.hidden = true;
  disconnectModal.setAttribute("aria-hidden", "true");
  const disconnectBackdrop = document.createElement("div");
  disconnectBackdrop.className = "hud-disconnect-modal__backdrop";
  disconnectBackdrop.setAttribute("aria-hidden", "true");
  const disconnectDialog = document.createElement("div");
  disconnectDialog.className = "hud-disconnect-modal__dialog";
  disconnectDialog.setAttribute("role", "dialog");
  disconnectDialog.setAttribute("aria-modal", "true");
  disconnectDialog.setAttribute("aria-labelledby", "hud-disconnect-label");
  disconnectDialog.innerHTML = `
    ${nimiqHexLoaderSvg("hud-disconnect-modal__spinner")}
    <p class="hud-disconnect-modal__line" id="hud-disconnect-label">Disconnected.</p>
    <div class="hud-disconnect-modal__actions">
      <button type="button" class="hud-disconnect-modal__reconnect nq-button-pill light-blue">Reconnect?</button>
      <button type="button" class="hud-disconnect-modal__exit nq-button-pill">Exit</button>
    </div>
    <div class="hud-disconnect-modal__social">
      <a class="main-menu__social-tile" href="${TELEGRAM_URL}" target="_blank" rel="noopener noreferrer">
        <img class="main-menu__social-icon" src="${telegramIconUrl}" alt="" width="22" height="22" aria-hidden="true" />
        <span class="main-menu__social-label">Telegram</span>
      </a>
      <a class="main-menu__social-tile" href="${X_URL}" target="_blank" rel="noopener noreferrer">
        <img class="main-menu__social-icon" src="${xIconUrl}" alt="" width="22" height="22" aria-hidden="true" />
        <span class="main-menu__social-label">X (Twitter)</span>
      </a>
    </div>
  `;
  const disconnectLabel = disconnectDialog.querySelector(
    "#hud-disconnect-label"
  ) as HTMLParagraphElement | null;
  const disconnectReconnectBtn = disconnectDialog.querySelector(
    ".hud-disconnect-modal__reconnect"
  ) as HTMLButtonElement | null;
  const disconnectExitBtn = disconnectDialog.querySelector(
    ".hud-disconnect-modal__exit"
  ) as HTMLButtonElement | null;
  if (disconnectReconnectBtn) {
    disconnectReconnectBtn.setAttribute("aria-label", "Reconnect to server");
  }
  if (disconnectExitBtn) {
    disconnectExitBtn.setAttribute("aria-label", "Exit to login screen");
  }
  disconnectModal.appendChild(disconnectBackdrop);
  disconnectModal.appendChild(disconnectDialog);
  letter.appendChild(disconnectModal);

  function formatDisconnectLabel(label: string): string {
    const trimmed = label.trim() || "Disconnected";
    return trimmed.endsWith(".") ? trimmed : `${trimmed}.`;
  }

  const LOADING_FADE_FALLBACK_MS = 550;
  let loadingFadeUnsub: (() => void) | null = null;
  let loadingHideResolve: (() => void) | null = null;
  let loadingHidePromise: Promise<void> | null = null;

  function clearLoadingOverlayTimers(): void {
    if (loadingFadeUnsub) {
      loadingFadeUnsub();
      loadingFadeUnsub = null;
    }
  }

  function settleLoadingHidePromise(): void {
    if (!loadingHideResolve) return;
    const resolve = loadingHideResolve;
    loadingHideResolve = null;
    loadingHidePromise = null;
    resolve();
  }

  function armLoadingHidePromise(): Promise<void> {
    if (loadingHidePromise) return loadingHidePromise;
    loadingHidePromise = new Promise<void>((resolve) => {
      loadingHideResolve = resolve;
    });
    return loadingHidePromise;
  }

  function finishLoadingOverlayDismiss(): void {
    loadingOverlay.classList.remove(
      "loading-overlay--fade-out",
      "loading-overlay--cover",
      "loading-overlay--curtain",
      "loading-overlay--quiet"
    );
    loadingOverlay.hidden = true;
    if (loadingReturnHubBtn) loadingReturnHubBtn.hidden = true;
    settleLoadingHidePromise();
  }

  const topBar = document.createElement("div");
  topBar.className = "hud-top";
  const returnHomeBtn = document.createElement("button");
  returnHomeBtn.type = "button";
  returnHomeBtn.className = "hud-bar-btn hud-return-home";
  const returnHomeLabel = document.createElement("span");
  returnHomeLabel.className = "hud-bar-btn__label";
  returnHomeBtn.append(hudBarIcon("return-to-hub"), returnHomeLabel);
  function setReturnHomeText(text: string): void {
    returnHomeLabel.textContent = text;
    returnHomeBtn.title = text;
    returnHomeBtn.setAttribute("aria-label", text);
  }
  setReturnHomeText(t("playerMenu.returnToHub"));
  returnHomeBtn.hidden = true;
  // In-world affordance for leaving The Shaper (shown only while inside it); pairs with the
  // Player Menu "Leave the Shaper" entry so players always have a way back to where they were.
  const leaveShaperBtn = document.createElement("button");
  leaveShaperBtn.type = "button";
  leaveShaperBtn.className = "hud-leave-shaper nq-button-pill light-blue";
  leaveShaperBtn.textContent = "Leave the Shaper";
  leaveShaperBtn.hidden = true;
  const portalEnterBtn = document.createElement("button");
  portalEnterBtn.type = "button";
  portalEnterBtn.className = "hud-portal-enter nq-button-pill light-blue";
  portalEnterBtn.textContent = "Enter";
  portalEnterBtn.hidden = true;
  let portalEnterX = 0;
  let portalEnterY = 0;
  const placePortalEnterBtn = (): void => {
    portalEnterBtn.style.left = `${portalEnterX}px`;
    portalEnterBtn.style.top = `${portalEnterY}px`;
  };
  const teleporterSetBtn = document.createElement("button");
  teleporterSetBtn.type = "button";
  teleporterSetBtn.className = "hud-teleporter-set nq-button-pill light-blue";
  teleporterSetBtn.textContent = "Set";
  teleporterSetBtn.hidden = true;
  const gameCallCards = new GameCallCards();
  teleporterSetBtn.setAttribute("aria-label", "Set teleporter destination");
  const topActions = document.createElement("div");
  topActions.className = "hud-top-actions";

  const modeTablist = document.createElement("div");
  modeTablist.className = "hud-mode-sidebar__tabs";
  modeTablist.setAttribute("aria-label", "Build mode");

  const buildEditKindWrap = document.createElement("div");
  buildEditKindWrap.className = "hud-build-bottom-dock__edit-scope";
  buildEditKindWrap.hidden = true;
  const BUILD_EDIT_KIND_OVERLAY_MQ = window.matchMedia(
    "(pointer: coarse) and (max-width: 960px)"
  );
  const buildEditKindPicker = document.createElement("div");
  buildEditKindPicker.className = "hud-build-bottom-dock__edit-kind-picker";
  const buildEditKindTrigger = document.createElement("button");
  buildEditKindTrigger.type = "button";
  buildEditKindTrigger.className = "hud-build-bottom-dock__edit-kind-trigger";
  buildEditKindTrigger.id = "hud-build-edit-kind-trigger";
  buildEditKindTrigger.setAttribute("aria-haspopup", "listbox");
  buildEditKindTrigger.setAttribute("aria-expanded", "false");
  buildEditKindTrigger.setAttribute(
    "aria-controls",
    "hud-build-edit-kind-popover"
  );
  const buildEditKindTriggerLabel = document.createElement("span");
  buildEditKindTriggerLabel.className =
    "hud-build-bottom-dock__edit-kind-trigger-label";
  buildEditKindTriggerLabel.textContent = "Objects";
  const buildEditKindTriggerCaret = document.createElement("span");
  buildEditKindTriggerCaret.className =
    "hud-build-bottom-dock__edit-kind-trigger-caret";
  buildEditKindTriggerCaret.setAttribute("aria-hidden", "true");
  buildEditKindTriggerCaret.textContent = "▾";
  buildEditKindTrigger.append(
    buildEditKindTriggerLabel,
    buildEditKindTriggerCaret
  );
  const buildEditKindSelect = document.createElement("select");
  buildEditKindSelect.className = "hud-build-bottom-dock__edit-kind-select";
  buildEditKindSelect.id = "hud-build-edit-kind";
  buildEditKindSelect.setAttribute("aria-label", "What to edit");
  const buildEditOptObjects = document.createElement("option");
  buildEditOptObjects.value = "objects";
  buildEditOptObjects.textContent = "Objects";
  const buildEditOptRoom = document.createElement("option");
  buildEditOptRoom.value = "room";
  buildEditOptRoom.textContent = "Room";
  buildEditKindSelect.appendChild(buildEditOptObjects);
  buildEditKindSelect.appendChild(buildEditOptRoom);
  const buildEditKindPopover = document.createElement("div");
  buildEditKindPopover.className =
    "hud-build-bottom-dock__edit-kind-popover";
  buildEditKindPopover.id = "hud-build-edit-kind-popover";
  buildEditKindPopover.hidden = true;
  buildEditKindPopover.setAttribute("role", "listbox");
  buildEditKindPopover.setAttribute("aria-label", "What to edit");
  const buildEditKindOptObjectsBtn = document.createElement("button");
  buildEditKindOptObjectsBtn.type = "button";
  buildEditKindOptObjectsBtn.className =
    "hud-build-bottom-dock__edit-kind-popover-option";
  buildEditKindOptObjectsBtn.dataset.value = "objects";
  buildEditKindOptObjectsBtn.setAttribute("role", "option");
  buildEditKindOptObjectsBtn.textContent = "Objects";
  const buildEditKindOptRoomBtn = document.createElement("button");
  buildEditKindOptRoomBtn.type = "button";
  buildEditKindOptRoomBtn.className =
    "hud-build-bottom-dock__edit-kind-popover-option";
  buildEditKindOptRoomBtn.dataset.value = "room";
  buildEditKindOptRoomBtn.setAttribute("role", "option");
  buildEditKindOptRoomBtn.textContent = "Room";
  buildEditKindPopover.append(
    buildEditKindOptObjectsBtn,
    buildEditKindOptRoomBtn
  );
  buildEditKindPicker.append(buildEditKindTrigger, buildEditKindSelect);
  const buildDockRotateScope = document.createElement("div");
  buildDockRotateScope.className = "hud-build-bottom-dock__rotate-scope";
  buildDockRotateScope.hidden = true;
  buildDockRotateScope.setAttribute("role", "group");
  buildDockRotateScope.setAttribute("aria-label", "Rotate");
  const buildDockRotateCcw = document.createElement("button");
  buildDockRotateCcw.type = "button";
  buildDockRotateCcw.className = "hud-build-bottom-dock__rotate";
  buildDockRotateCcw.textContent = "↺";
  buildDockRotateCcw.title = "Rotate counter-clockwise";
  buildDockRotateCcw.setAttribute(
    "aria-label",
    "Rotate counter-clockwise"
  );
  const buildDockRotateCw = document.createElement("button");
  buildDockRotateCw.type = "button";
  buildDockRotateCw.className = "hud-build-bottom-dock__rotate";
  buildDockRotateCw.textContent = "↻";
  buildDockRotateCw.title = "Rotate clockwise";
  buildDockRotateCw.setAttribute("aria-label", "Rotate clockwise");
  const buildDockGatePermissionsBtn = document.createElement("button");
  buildDockGatePermissionsBtn.type = "button";
  buildDockGatePermissionsBtn.className =
    "hud-build-bottom-dock__rotate hud-build-bottom-dock__rotate--gate-permissions";
  buildDockGatePermissionsBtn.hidden = true;
  buildDockGatePermissionsBtn.innerHTML = nimiqIconifyMarkup("person-1", {
    width: 14,
    height: 14,
    class: "hud-build-bottom-dock__rotate-icon",
  });
  buildDockGatePermissionsBtn.title = "Edit gate permissions";
  buildDockGatePermissionsBtn.setAttribute(
    "aria-label",
    "Edit gate permissions"
  );
  const buildDockWalkThroughBtn = document.createElement("button");
  buildDockWalkThroughBtn.type = "button";
  buildDockWalkThroughBtn.className =
    "hud-build-bottom-dock__rotate hud-build-bottom-dock__rotate--walk-through";
  buildDockWalkThroughBtn.hidden = true;
  buildDockWalkThroughBtn.innerHTML = nimiqIconifyMarkup("eye", {
    width: 14,
    height: 14,
    class: "hud-build-bottom-dock__rotate-icon",
  });
  buildDockWalkThroughBtn.title = "Solid. Activate for walk-through.";
  buildDockWalkThroughBtn.setAttribute(
    "aria-label",
    "Solid collision. Activate for walk-through."
  );
  /** Billboards: the panel with Move in it is not on screen any more since the build hotbar. */
  const buildDockMoveBtn = document.createElement("button");
  buildDockMoveBtn.type = "button";
  buildDockMoveBtn.className = "hud-build-bottom-dock__rotate";
  buildDockMoveBtn.hidden = true;
  buildDockMoveBtn.title = "Move";
  buildDockMoveBtn.setAttribute("aria-label", "Move selected object");
  buildDockMoveBtn.innerHTML = `<svg class="hud-build-bottom-dock__rotate-icon" viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M8 2v12M2 8h12M6 4l2-2 2 2M6 12l2 2 2-2M4 6 2 8l2 2M12 6l2 2-2 2" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const buildDockDeleteBtn = document.createElement("button");
  buildDockDeleteBtn.type = "button";
  buildDockDeleteBtn.className =
    "hud-build-bottom-dock__rotate hud-build-bottom-dock__rotate--delete";
  buildDockDeleteBtn.hidden = true;
  buildDockDeleteBtn.title = "Delete selected object";
  buildDockDeleteBtn.setAttribute("aria-label", "Delete selected object");
  buildDockDeleteBtn.innerHTML = `<svg class="hud-build-bottom-dock__rotate-icon" viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5M7 7v4M9 7v4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const buildDockPrefabPlaceBtn = document.createElement("button");
  buildDockPrefabPlaceBtn.type = "button";
  buildDockPrefabPlaceBtn.className =
    "hud-build-bottom-dock__rotate hud-build-bottom-dock__rotate--prefab-place";
  buildDockPrefabPlaceBtn.hidden = true;
  buildDockPrefabPlaceBtn.textContent = "Place";
  buildDockPrefabPlaceBtn.title = "Place prefab at preview";
  buildDockPrefabPlaceBtn.setAttribute("aria-label", "Place prefab");
  const buildDockPrefabCancelBtn = document.createElement("button");
  buildDockPrefabCancelBtn.type = "button";
  buildDockPrefabCancelBtn.className =
    "hud-build-bottom-dock__rotate hud-build-bottom-dock__rotate--prefab-cancel";
  buildDockPrefabCancelBtn.hidden = true;
  buildDockPrefabCancelBtn.textContent = "Cancel";
  buildDockPrefabCancelBtn.title = "Cancel prefab placement preview";
  buildDockPrefabCancelBtn.setAttribute("aria-label", "Cancel prefab placement");
  buildDockRotateScope.append(
    buildDockRotateCcw,
    buildDockRotateCw,
    buildDockGatePermissionsBtn,
    buildDockMoveBtn,
    buildDockWalkThroughBtn,
    buildDockDeleteBtn,
    buildDockPrefabPlaceBtn,
    buildDockPrefabCancelBtn
  );
  // Admin-only: mark newly placed blocks as gold + mineable (claimable). Lives
  // inline next to the rotate scope; mirrors the advanced-popover claim toggle.
  const buildDockClaimToggle = document.createElement("button");
  buildDockClaimToggle.type = "button";
  buildDockClaimToggle.className =
    "hud-build-bottom-dock__rotate hud-build-bottom-dock__rotate--claim";
  buildDockClaimToggle.hidden = true;
  buildDockClaimToggle.textContent = "Gold";
  buildDockClaimToggle.setAttribute("role", "switch");
  buildDockClaimToggle.setAttribute("aria-pressed", "false");
  buildDockClaimToggle.title = "Place gold, mineable blocks (admin)";
  buildDockClaimToggle.setAttribute("aria-label", "Place gold mineable blocks");
  buildEditKindWrap.append(buildEditKindPicker);
  /**
   * Build hotbar selection toolbar: rotate / walk-through / gate ACL / delete / prefab
   * Place+Cancel / admin Gold, plus Deselect. Floats next to the selected object when an
   * anchor is known (`setBuildSelectionAnchor`), otherwise just above the hotbar.
   */
  const bhbPill = document.createElement("div");
  bhbPill.className = "bhb-pill";
  bhbPill.hidden = true;
  bhbPill.setAttribute("role", "toolbar");
  bhbPill.setAttribute("aria-label", "Object actions");
  bhbPill.append(buildDockRotateScope, buildDockClaimToggle);
  // Mirrors the placement claimable flag + admin capability for the inline dock toggle.
  let placementClaimable = false;
  let placementIsAdmin = false;

  const buildToggleBtn = document.createElement("button");
  buildToggleBtn.type = "button";
  buildToggleBtn.className = "hud-mode-sidebar__tab hud-mode-sidebar__build-toggle";
  buildToggleBtn.id = "hud-mode-tab-build";
  buildToggleBtn.setAttribute("role", "button");
  buildToggleBtn.setAttribute("aria-pressed", "false");
  buildToggleBtn.innerHTML = `<span class="hud-mode-sidebar__tab-inner">${HUD_MODE_ICON_BUILD}<span class="hud-mode-sidebar__tab-label">Build</span></span>`;
  buildToggleBtn.setAttribute(
    "aria-label",
    "Build. Turn on to edit objects or rooms; turn off to move."
  );
  buildToggleBtn.title = "Build. Turn on to edit; turn off to move. Shortcut: B.";

  const modeSidebarBuildMount = document.createElement("div");
  modeSidebarBuildMount.className =
    "hud-mode-sidebar__build-mount hud-build-block-bar-offdock";
  ui.appendChild(modeSidebarBuildMount);
  const hueDock = document.createElement("div");
  hueDock.className = "hud-mode-sidebar__hue-dock";

  const ROOM_BG_HUE_DEFAULT_RING = 198;
  const roomBgHuePanel = document.createElement("div");
  roomBgHuePanel.className = "hud-mode-sidebar__room-bg";
  roomBgHuePanel.hidden = true;
  const roomBgHueParts = createPaletteHueRing({
    ariaLabel: "Room background hue",
    title: "Drag the ring for hue. Click the center for a custom hex code.",
    ariaValueNow: ROOM_BG_HUE_DEFAULT_RING,
  });
  const roomBgHueWrap = roomBgHueParts.wrap;
  const roomBgHueRing = roomBgHueParts.ring;
  const roomBgHueCore = roomBgHueParts.core;
  const roomBgHueWheelPad = document.createElement("div");
  roomBgHueWheelPad.className = "hud-mode-sidebar__room-bg-wheel-pad";
  roomBgHueWheelPad.appendChild(roomBgHueWrap);
  roomBgHuePanel.appendChild(roomBgHueWheelPad);

  let roomBgNeutralPickHandler: ((n: RoomBackgroundNeutral) => void) | null =
    null;
  let roomBgNeutralPreviewHandler: ((n: RoomBackgroundNeutral) => void) | null =
    null;

  const roomEntrySpawnPanel = document.createElement("div");
  roomEntrySpawnPanel.className = "hud-mode-sidebar__room-entry-spawn";
  roomEntrySpawnPanel.id = "hud-room-entry-spawn-panel";
  roomEntrySpawnPanel.hidden = true;
  const roomEntrySpawnHead = document.createElement("div");
  roomEntrySpawnHead.className = "hud-mode-sidebar__room-entry-spawn-head";
  roomEntrySpawnHead.textContent = "Guest entry";
  const roomEntrySpawnHintEl = document.createElement("p");
  roomEntrySpawnHintEl.className = "hud-mode-sidebar__room-entry-spawn-hint";
  roomEntrySpawnHintEl.textContent =
    "Where visitors appear when they have no saved position in this room.";
  const roomEntrySpawnPickBtn = document.createElement("button");
  roomEntrySpawnPickBtn.type = "button";
  roomEntrySpawnPickBtn.className = "tile-inspector__reset-btn";
  roomEntrySpawnPickBtn.id = "hud-room-entry-spawn-pick";
  roomEntrySpawnPickBtn.textContent = "Set spawner";
  roomEntrySpawnPickBtn.setAttribute("aria-pressed", "false");
  roomEntrySpawnPickBtn.setAttribute(
    "aria-label",
    "Pick guest entry tile on the map"
  );
  const roomEntrySpawnCenterBtn = document.createElement("button");
  roomEntrySpawnCenterBtn.type = "button";
  roomEntrySpawnCenterBtn.className = "tile-inspector__reset-btn";
  roomEntrySpawnCenterBtn.id = "hud-room-entry-spawn-center";
  roomEntrySpawnCenterBtn.textContent = "Use room center";
  const roomDeployablesRow = document.createElement("label");
  roomDeployablesRow.className = "hud-mode-sidebar__deployables-row";
  roomDeployablesRow.hidden = true;
  const roomDeployablesCheckbox = document.createElement("input");
  roomDeployablesCheckbox.type = "checkbox";
  roomDeployablesCheckbox.id = "hud-room-deployables-allowed";
  roomDeployablesCheckbox.checked = true;
  const roomDeployablesText = document.createElement("span");
  roomDeployablesText.textContent = "Allow deployables in this room";
  roomDeployablesRow.append(roomDeployablesCheckbox, roomDeployablesText);
  roomEntrySpawnPanel.appendChild(roomEntrySpawnHead);
  roomEntrySpawnPanel.appendChild(roomEntrySpawnHintEl);
  roomEntrySpawnPanel.appendChild(roomEntrySpawnPickBtn);
  roomEntrySpawnPanel.appendChild(roomEntrySpawnCenterBtn);
  roomEntrySpawnPanel.appendChild(roomDeployablesRow);

  let roomEntrySpawnPickArmed = false;
  let roomEntrySpawnSettingsAllowed = false;
  let roomEntrySpawnPickStateHandler: ((armed: boolean) => void) | null = null;
  let roomEntrySpawnUseCenterHandler: (() => void) | null = null;
  let roomDeployablesChangeHandler: ((allowed: boolean) => void) | null = null;

  roomDeployablesCheckbox.addEventListener("change", () => {
    roomDeployablesChangeHandler?.(roomDeployablesCheckbox.checked);
  });
  roomEntrySpawnPickBtn.addEventListener("click", (e) => {
    e.preventDefault();
    roomEntrySpawnPickArmed = !roomEntrySpawnPickArmed;
    roomEntrySpawnPickBtn.setAttribute(
      "aria-pressed",
      roomEntrySpawnPickArmed ? "true" : "false"
    );
    roomEntrySpawnPickStateHandler?.(roomEntrySpawnPickArmed);
  });
  roomEntrySpawnCenterBtn.addEventListener("click", (e) => {
    e.preventDefault();
    roomEntrySpawnUseCenterHandler?.();
  });

  function clearRoomEntrySpawnPickUi(): void {
    if (roomEntrySpawnPickArmed) {
      roomEntrySpawnPickArmed = false;
      roomEntrySpawnPickBtn.setAttribute("aria-pressed", "false");
      roomEntrySpawnPickStateHandler?.(false);
    }
  }

  let roomBgHueDragging = false;
  let roomBgHueInputHandler: ((deg: number) => void) | null = null;
  let roomBgHueUpHandler: (() => void) | null = null;
  let roomBgSettingsAllowed = false;
  let roomBgActiveNeutral: RoomBackgroundNeutral | null = null;
  let roomBgLastHueDeg = ROOM_BG_HUE_DEFAULT_RING;
  let buildDockRoomBgPopover: HTMLDivElement | null = null;

  function roomBgHueDegFromRing(): number {
    const raw = Number(roomBgHueRing.getAttribute("aria-valuenow"));
    return Number.isFinite(raw)
      ? Math.round(((raw % 360) + 360) % 360)
      : roomBgLastHueDeg;
  }

  function getRoomBgColorRgb(): number {
    if (roomBgActiveNeutral) {
      return ROOM_BG_NEUTRAL_RGB[roomBgActiveNeutral];
    }
    return roomBgHueDegToRgb(roomBgHueDegFromRing());
  }

  function syncRoomBgNeutralUi(neutral: RoomBgNeutralId): void {
    roomBgActiveNeutral = neutral;
    const coreBg =
      neutral === "black"
        ? "#070a0f"
        : neutral === "white"
          ? "#d4dce8"
          : "#2a313c";
    roomBgHueCore.style.background = coreBg;
    syncRoomBgDockSwatchFill();
  }

  function applyRoomBgHueDeg(deg: number, flush = false): void {
    roomBgActiveNeutral = null;
    const ringDeg = Math.round(((deg % 360) + 360) % 360);
    roomBgLastHueDeg = ringDeg;
    roomBgHueRing.setAttribute("aria-valuenow", String(ringDeg));
    roomBgHueCore.style.background = `hsl(${ringDeg} 42% 11%)`;
    syncRoomBgDockSwatchFill();
    roomBgHueInputHandler?.(ringDeg);
    if (flush) roomBgHueUpHandler?.();
  }

  function applyRoomBgFromRgb(rgb: number, flush = false): void {
    const style = roomBgColorFromRgb(rgb);
    if (style.mode === "neutral") {
      syncRoomBgNeutralUi(style.neutral);
      if (flush) {
        roomBgNeutralPickHandler?.(style.neutral);
      } else {
        roomBgNeutralPreviewHandler?.(style.neutral);
      }
      return;
    }
    applyRoomBgHueDeg(style.hueDeg, flush);
  }

  function previewRoomBgColorRgb(rgb: number): void {
    applyRoomBgFromRgb(rgb, false);
  }

  function commitRoomBgColorRgb(rgb: number): void {
    applyRoomBgFromRgb(rgb, true);
  }

  function syncRoomBgDockSwatchFill(): void {
    buildDockRoomBgSwatchFill.style.background = roomBgHueCore.style.background;
  }

  attachPaletteHueRingPointerHandlers(
    roomBgHueWrap,
    roomBgHueRing,
    (hue) => {
      applyRoomBgHueDeg(Math.round(hue));
    },
    {
      guard: () =>
        buildDockRoomBgPopover !== null && !buildDockRoomBgPopover.hidden,
      onPointerDownAccepted: () => {
        roomBgHueDragging = true;
      },
      onPointerUpAfterRelease: () => {
        roomBgHueDragging = false;
        roomBgHueUpHandler?.();
      },
    }
  );
  attachPaletteHueRingArrowKeys(
    roomBgHueRing,
    roomBgHueDegFromRing,
    (deg) => {
      applyRoomBgHueDeg(deg);
    }
  );
  attachPaletteHueRingHexPopover({
    wrap: roomBgHueWrap,
    core: roomBgHueCore,
    getRgb: getRoomBgColorRgb,
    onRgbPreview: previewRoomBgColorRgb,
    onRgbCommit: commitRoomBgColorRgb,
    guard: () =>
      buildDockRoomBgPopover !== null && !buildDockRoomBgPopover.hidden,
    triggerTitle: "Custom hex color",
    triggerAriaLabel: "Custom hex color",
  });


  modeTablist.appendChild(buildToggleBtn);

  const buildModeStrip = document.createElement("div");
  buildModeStrip.className = "hud-build-mode-strip";
  buildModeStrip.setAttribute("aria-label", "Build mode");
  buildModeStrip.appendChild(modeTablist);

  let roomAllowPlaceBlocks = true;
  let roomAllowExtraFloor = true;
  /** Per-player room-edit permissions (independent of the current build sub-mode). */
  let roomPermNoWalk = true;
  let roomPermJoinSpawn = true;
  let roomPermRoomSettings = true;
  let roomPermCourses = false;
  function applyRoomEditCaps(): void {
    const objectsOk = roomAllowPlaceBlocks;
    const showRail = objectsOk || roomAllowExtraFloor;
    buildModeStrip.hidden = !showRail;
    buildQuickBtn.hidden = !showRail || buildQuickGuestMode;
    buildEditOptObjects.disabled = !objectsOk;
    buildEditOptRoom.disabled = !roomAllowExtraFloor;
    if (objectsOk && !roomAllowExtraFloor) {
      buildEditKindSelect.value = "objects";
    } else if (!objectsOk && roomAllowExtraFloor) {
      buildEditKindSelect.value = "room";
    }
    buildEditKindOptObjectsBtn.disabled = !objectsOk;
    buildEditKindOptRoomBtn.disabled = !roomAllowExtraFloor;
    syncBuildEditKindTriggerFromSelect();
    buildToggleBtn.title = showRail
      ? "Build. Turn on to edit objects or rooms; turn off to move. Shortcut: B."
      : "Editing is disabled in this room";
  }

  ui.appendChild(signboardTooltip);
  topBar.appendChild(leaveShaperBtn);
  topBar.appendChild(topActions);
  ui.appendChild(topBar);
  ui.appendChild(buildModeStrip);
  if (payRightRail) {
    ui.appendChild(payRightRail);
  }
  letter.appendChild(portalEnterBtn);
  letter.appendChild(teleporterSetBtn);
  ui.appendChild(gameCallCards.root);

  /*
   * Action Wheel - the hexagonal self-menu (see CONTEXT.md). Right-click / long-press
   * your own avatar opens a flat-top hexagon centred on you: six fixed Sectors, one per
   * edge. The bottom Sector is the Nav Sector - Close (root) / Back (sub-wheel); the rest
   * hold actions (Emotes upper-left, Games upper-right) with unused edges drawn as dim,
   * non-interactive reserved Sectors so the hexagon always reads whole. The transparent
   * hexagonal Hub in the middle frames your avatar. Drawn as inline SVG polygon paths so
   * each Sector's shape IS its hit target (no clip-path / paint drift). Geometry lives in
   * actionWheelGeometry.ts. Replaces the old flat quick-emoji strip.
   */
  const SVG_NS = "http://www.w3.org/2000/svg";
  /**
   * The hexagon has six fixed Sectors: the bottom is the Nav Sector and one upper edge is
   * the wrap-around More Sector, so the Emote Wheel shows at most four emotes per page.
   */
  const ACTION_WHEEL_EMOTES_PER_PAGE = 4;
  /** Number of Sectors in the hexagon (one per edge). */
  const ACTION_WHEEL_SECTORS = 6;
  /** Circumradii (centre→vertex) of the outer hexagon and the inner Hub hexagon. */
  const ACTION_WHEEL_R_OUTER = 100;
  const ACTION_WHEEL_R_INNER = 48;
  /** Corner-fillet radii: softer outer silhouette, a tighter inner ring (Avatar Frame). */
  const ACTION_WHEEL_CORNER_OUTER = 13;
  const ACTION_WHEEL_CORNER_INNER = 6;
  /** Glyphs sit on the mid-ring, measured at the edge midpoint (apothem). */
  const ACTION_WHEEL_R_LABEL = hexApothem(
    (ACTION_WHEEL_R_OUTER + ACTION_WHEEL_R_INNER) / 2
  );

  type ActionWheelLevel =
    | "root"
    | "emotes"
    | "home"
    | "games"
    | "soccer"
    | "soccer1v1"
    | "oneVone"
    | "mosquitoTag"
    | "items";
  /** Wheel Title shown below the Nav Sector while inside a sub-wheel (root = none). */
  const ACTION_WHEEL_LEVEL_TITLES: Record<ActionWheelLevel, string> = {
    root: "",
    emotes: "Emotes",
    home: "Home",
    games: "Games",
    soccer: "Soccer",
    soccer1v1: "1v1",
    oneVone: "1v1",
    mosquitoTag: t("mosquitoTag.name"),
    items: "Items",
  };
  type ActionWheelSlice = {
    glyph: string;
    /** Short name surfaced as the Sector Title when this Sector is focused. */
    label: string;
    ariaLabel: string;
    disabled?: boolean;
    /** A blank, non-interactive edge that only completes the hexagon frame. */
    reserved?: boolean;
    /** The bottom Nav Sector (Close/Back): single-tap on touch, never tap-to-reveal. */
    nav?: boolean;
    activate?: () => void;
  };
  /** A dim, empty Sector that reserves a hexagon edge for a future action. */
  const ACTION_WHEEL_RESERVED: ActionWheelSlice = {
    glyph: "",
    label: "",
    ariaLabel: "",
    reserved: true,
    disabled: true,
  };
  /**
   * Lay actions onto the six hexagon Sectors. Slot 0 is the bottom Nav Sector; the rest are
   * (by equalSectors index) 1 lower-left, 2 upper-left, 3 top, 4 upper-right, 5 lower-right.
   * Empty slots stay reserved so the hexagon frame is always complete.
   */
  const fillHexSlots = (
    nav: ActionWheelSlice,
    bySlot: Partial<Record<number, ActionWheelSlice>>
  ): ActionWheelSlice[] => {
    const slots: ActionWheelSlice[] = [];
    for (let i = 0; i < ACTION_WHEEL_SECTORS; i++) {
      slots.push(i === 0 ? nav : bySlot[i] ?? ACTION_WHEEL_RESERVED);
    }
    return slots;
  };

  const actionWheel = document.createElement("div");
  actionWheel.className = "action-wheel";
  actionWheel.hidden = true;
  actionWheel.setAttribute("role", "menu");
  actionWheel.setAttribute("aria-label", "Player action wheel");
  // Sector Title: the focused Sector's name, floated above the hexagon. Decorative -
  // each Sector already carries its own aria-label, so this is hidden from a11y.
  const actionWheelSectorTitle = document.createElement("div");
  actionWheelSectorTitle.className = "action-wheel__sector-title";
  actionWheelSectorTitle.setAttribute("aria-hidden", "true");
  actionWheelSectorTitle.hidden = true;
  const actionWheelSvg = document.createElementNS(SVG_NS, "svg");
  actionWheelSvg.setAttribute("viewBox", "-110 -110 220 220");
  actionWheelSvg.setAttribute("class", "action-wheel__svg");
  // Wheel Title: the current sub-wheel's name, below the Nav Sector (root = hidden).
  const actionWheelWheelTitle = document.createElement("div");
  actionWheelWheelTitle.className = "action-wheel__wheel-title";
  actionWheelWheelTitle.setAttribute("aria-hidden", "true");
  actionWheelWheelTitle.hidden = true;
  actionWheel.append(
    actionWheelSectorTitle,
    actionWheelSvg,
    actionWheelWheelTitle
  );
  letter.appendChild(actionWheel);

  /** Pay WebView: full-screen tap catcher on `body` (above `#app` z-index 5). */
  const actionWheelBackdrop = document.createElement("div");
  actionWheelBackdrop.className = "action-wheel-backdrop";
  actionWheelBackdrop.hidden = true;
  actionWheelBackdrop.setAttribute("aria-hidden", "true");
  let actionWheelPortaled = false;

  const positionActionWheel = (anchorX: number, anchorY: number): void => {
    if (actionWheelPortaled) {
      const lr = letter.getBoundingClientRect();
      actionWheel.classList.add("action-wheel--portaled");
      actionWheel.style.left = `${lr.left + anchorX}px`;
      actionWheel.style.top = `${lr.top + anchorY}px`;
    } else {
      actionWheel.classList.remove("action-wheel--portaled");
      actionWheel.style.left = `${anchorX}px`;
      actionWheel.style.top = `${anchorY}px`;
    }
  };

  const portalActionWheelOpen = (): void => {
    if (!isNimiqPayWebViewHost()) return;
    actionWheelPortaled = true;
    actionWheelBackdrop.hidden = false;
    if (!actionWheelBackdrop.isConnected) {
      document.body.appendChild(actionWheelBackdrop);
    }
    document.body.appendChild(actionWheel);
  };

  const unportalActionWheel = (): void => {
    if (!actionWheelPortaled) return;
    actionWheelPortaled = false;
    actionWheelBackdrop.hidden = true;
    actionWheel.classList.remove("action-wheel--portaled");
    letter.appendChild(actionWheel);
  };

  const syncActionWheelCanvasBlock = (): void => {
    canvasHost.style.pointerEvents = actionWheel.hidden ? "" : "none";
  };

  const onActionWheelBackdropDismiss = (): void => {
    if (actionWheel.hidden) return;
    if (performance.now() < actionWheelDismissGraceUntil) return;
    closeActionWheel();
  };
  actionWheelBackdrop.addEventListener(
    "pointerdown",
    (e) => {
      e.stopPropagation();
      onActionWheelBackdropDismiss();
    },
    { capture: true }
  );
  actionWheelBackdrop.addEventListener(
    "touchstart",
    (e) => {
      e.stopPropagation();
      onActionWheelBackdropDismiss();
    },
    { capture: true, passive: true }
  );

  // The Focused Sector: the Sector whose name is currently shown (hover/keyboard, or a
  // first tap on touch). Tracked so a second touch tap on the same Sector activates it.
  let actionWheelFocusedIndex: number | null = null;
  let actionWheelFocusedGroup: SVGGElement | null = null;
  // Last pointer that touched the wheel - touch needs tap-to-reveal then tap-to-activate.
  let actionWheelLastPointerTouch = false;
  /** Pay WebView: slice activated via pointerup/cancel - swallow duplicate click. */
  let actionWheelTouchSliceHandled = false;
  const setSectorTitle = (text: string): void => {
    const t = text.trim();
    actionWheelSectorTitle.textContent = t;
    actionWheelSectorTitle.hidden = t.length === 0;
  };
  const clearActionWheelFocus = (): void => {
    if (actionWheelFocusedGroup) {
      actionWheelFocusedGroup.classList.remove("action-wheel__slice--focused");
    }
    actionWheelFocusedGroup = null;
    actionWheelFocusedIndex = null;
    setSectorTitle("");
  };
  const focusActionWheelSector = (
    index: number,
    group: SVGGElement,
    label: string
  ): void => {
    if (actionWheelFocusedGroup && actionWheelFocusedGroup !== group) {
      actionWheelFocusedGroup.classList.remove("action-wheel__slice--focused");
    }
    actionWheelFocusedGroup = group;
    actionWheelFocusedIndex = index;
    group.classList.add("action-wheel__slice--focused");
    setSectorTitle(label);
  };
  const updateWheelTitle = (): void => {
    const title = ACTION_WHEEL_LEVEL_TITLES[actionWheelLevel] ?? "";
    actionWheelWheelTitle.textContent = title;
    actionWheelWheelTitle.hidden = title.length === 0;
  };
  actionWheelSvg.addEventListener(
    "pointerdown",
    (e) => {
      actionWheelLastPointerTouch = e.pointerType === "touch";
    },
    { capture: true }
  );

  // The signed-in player's chosen country (ISO alpha-2). When set, its flag is prepended as
  // the first/top Emote on the wheel and shown on the player's own profile card.
  let selfCountryCode: string | null = null;
  const selfFlagEmote = (): string | null =>
    selfCountryCode && opts?.flagEmojiFor
      ? opts.flagEmojiFor(selfCountryCode)
      : null;

  let actionWheelLevel: ActionWheelLevel = "root";
  // Breadcrumb of ancestor levels so Back returns to the correct parent (the 1v1 leaf is
  // reachable from two parents: Games→Soccer→1v1 and the top-level 1v1→Soccer shortcut).
  let actionWheelNav: ActionWheelLevel[] = [];
  let actionWheelEmotePage = 0;
  let actionWheelEmoteHandler: ((emoji: string) => void) | null = null;
  let actionWheelJoinFieldHandler: (() => void) | null = null;
  // worldcup: 1v1 Challenge toggle ("This room").
  let actionWheelChallengeHandler: (() => void) | null = null;
  // Open / return to the player's private Play Space + share panel ("Invite" / "Private Room").
  let actionWheelOpenPlaySpaceHandler: (() => void) | null = null;
  // Open the Rooms modal ("Home → My Rooms").
  let actionWheelOpenRoomsHandler: (() => void) | null = null;
  let actionWheelChallengeActive = false;
  let actionWheelChallengeAvailable = false;
  let actionWheelDirectInviteActive = false;
  // Guests are confined to their Play Space - their wheel is trimmed accordingly.
  let actionWheelIsGuest = false;
  let actionWheelRoomNavLocked = false;
  // Games Sector: Soccer and/or Mosquito Tag.
  let actionWheelGamesAvailable = false;
  // Soccer 1v1 shortcut + Soccer Games entries (World Cup).
  let actionWheelSoccerAvailable = false;
  let actionWheelMosquitoTag: {
    available: boolean;
    phase: "idle" | "calling" | "countdown" | "playing" | "result";
    isCaller: boolean;
    isJoiner: boolean;
    canStart: boolean;
    onAction: (
      action: "raise" | "cancel" | "join" | "leave" | "start"
    ) => void;
  } | null = null;
  let actionWheelCommunityGames: readonly { id: string; icon: string; title: string }[] = [];
  let actionWheelStartGame: ((id: string) => void) | null = null;
  let actionWheelGamesPage = 0;
  let actionWheelDeployables: Array<{ sku: string; label: string; glyph: string }> = [];
  let actionWheelArmDeployHandler: ((sku: string) => void) | null = null;
  let deployableArmSku: string | null = null;
  let actionWheelOpenedFloor: FloorTile | null = null;
  let actionWheelOutsideBound = false;
  /** Ignore dismiss taps briefly after open (Pay WebView can redispatch pointerdown). */
  let actionWheelDismissGraceUntil = 0;

  const onActionWheelOutsidePointerDown = (e: PointerEvent): void => {
    if (actionWheel.hidden) return;
    if (performance.now() < actionWheelDismissGraceUntil) return;
    if (actionWheel.contains(e.target as Node)) return;
    closeActionWheel();
  };
  const onActionWheelOutsidePointerCancel = (e: PointerEvent): void => {
    if (actionWheel.hidden) return;
    if (performance.now() < actionWheelDismissGraceUntil) return;
    if (actionWheel.contains(e.target as Node)) return;
    closeActionWheel();
  };
  const onActionWheelEscape = (e: KeyboardEvent): void => {
    if (e.key === "Escape") closeActionWheel();
  };
  function bindActionWheelOutside(): void {
    if (actionWheelOutsideBound) return;
    actionWheelOutsideBound = true;
    window.addEventListener("pointerdown", onActionWheelOutsidePointerDown, {
      capture: true,
    });
    window.addEventListener("pointercancel", onActionWheelOutsidePointerCancel, {
      capture: true,
    });
    window.addEventListener("keydown", onActionWheelEscape);
  }
  function unbindActionWheelOutside(): void {
    if (!actionWheelOutsideBound) return;
    actionWheelOutsideBound = false;
    window.removeEventListener("pointerdown", onActionWheelOutsidePointerDown, {
      capture: true,
    });
    window.removeEventListener(
      "pointercancel",
      onActionWheelOutsidePointerCancel,
      { capture: true }
    );
    window.removeEventListener("keydown", onActionWheelEscape);
  }
  function closeActionWheel(): void {
    actionWheel.hidden = true;
    actionWheel.classList.remove("action-wheel--open");
    unportalActionWheel();
    syncActionWheelCanvasBlock();
    clearActionWheelFocus();
    actionWheelLevel = "root";
    actionWheelNav = [];
    actionWheelEmotePage = 0;
    actionWheelEmoteHandler = null;
    actionWheelJoinFieldHandler = null;
    actionWheelChallengeHandler = null;
    actionWheelOpenPlaySpaceHandler = null;
    actionWheelOpenRoomsHandler = null;
    actionWheelChallengeActive = false;
    actionWheelChallengeAvailable = false;
    actionWheelDirectInviteActive = false;
    actionWheelIsGuest = false;
    actionWheelGamesAvailable = false;
    actionWheelSoccerAvailable = false;
    actionWheelMosquitoTag = null;
    actionWheelCommunityGames = [];
    actionWheelStartGame = null;
    actionWheelOpenedFloor = null;
    unbindActionWheelOutside();
  }
  /** Descend into a sub-wheel, remembering the parent for Back. */
  function pushActionWheelLevel(level: ActionWheelLevel): void {
    actionWheelNav.push(actionWheelLevel);
    actionWheelLevel = level;
    if (level === "emotes") actionWheelEmotePage = 0;
    if (level === "games" || level === "oneVone") actionWheelGamesPage = 0;
    renderActionWheel();
  }
  /** Step back to the parent level (or root if the breadcrumb is empty). */
  function popActionWheelLevel(): void {
    actionWheelLevel = actionWheelNav.pop() ?? "root";
    renderActionWheel();
  }
  function mosquitoTagGamesSlice(tag: {
    available: boolean;
    phase: "idle" | "calling" | "countdown" | "playing" | "result";
    isCaller: boolean;
    isJoiner: boolean;
    canStart: boolean;
    onAction: (
      action: "raise" | "cancel" | "join" | "leave" | "start"
    ) => void;
  }): ActionWheelSlice {
    const inPlay =
      tag.phase === "countdown" ||
      tag.phase === "playing" ||
      tag.phase === "result";
    if (inPlay) {
      return {
        glyph: "🦟",
        label: t("mosquitoTag.name"),
        ariaLabel: t("mosquitoTag.ariaInPlay"),
        disabled: true,
      };
    }
    if (tag.phase === "calling" && tag.isCaller) {
      return {
        glyph: "🦟",
        label: t("mosquitoTag.name"),
        ariaLabel: t("mosquitoTag.ariaStart"),
        activate: () => pushActionWheelLevel("mosquitoTag"),
      };
    }
    if (tag.phase === "calling" && tag.isJoiner) {
      return {
        glyph: "🦟",
        label: t("mosquitoTag.leave"),
        ariaLabel: t("mosquitoTag.ariaLeave"),
        activate: () => {
          tag.onAction("leave");
          closeActionWheel();
        },
      };
    }
    if (tag.phase === "calling") {
      return {
        glyph: "🦟",
        label: t("mosquitoTag.join"),
        ariaLabel: t("mosquitoTag.ariaJoin"),
        activate: () => {
          tag.onAction("join");
          closeActionWheel();
        },
      };
    }
    return {
      glyph: "🦟",
      label: t("mosquitoTag.name"),
      ariaLabel: t("mosquitoTag.ariaRaise"),
      activate: () => {
        tag.onAction("raise");
        closeActionWheel();
      },
    };
  }
  const communityGameSlices = (): ActionWheelSlice[] =>
    actionWheelCommunityGames.map((g) => ({
      glyph: g.icon,
      label: g.title,
      ariaLabel: g.title,
      activate: () => {
        actionWheelStartGame?.(g.id);
        closeActionWheel();
      },
    }));
  /** Five fit on the wheel. With more, the last place leads to the rest. */
  function gamesWheelPage(items: ActionWheelSlice[]): ActionWheelSlice[] {
    if (items.length <= 5) return items;
    const pages = emotePageCount(items.length, 4);
    return [
      ...emotePageSlice(items, actionWheelGamesPage, 4),
      {
        glyph: "…",
        label: t("games.more"),
        ariaLabel: t("games.more"),
        activate: () => {
          actionWheelGamesPage = nextPage(actionWheelGamesPage, pages);
          renderActionWheel();
        },
      },
    ];
  }
  function buildActionWheelSlices(): ActionWheelSlice[] {
    // Six fixed Sectors. Slot 0 is the bottom Nav Sector (Close at root, Back in a
    // sub-wheel); primary actions flank the top (slot 2 = upper-left, 4 = upper-right).
    const back: ActionWheelSlice = {
      glyph: "↩",
      label: "",
      ariaLabel: "Back",
      nav: true,
      activate: () => popActionWheelLevel(),
    };
    // Place 1–5 actions onto the hexagon's non-nav edges in a balanced arrangement.
    const slotOrderFor = (count: number): number[] => {
      switch (count) {
        case 1:
          return [3];
        case 2:
          return [2, 4];
        case 3:
          return [2, 3, 4];
        case 4:
          return [1, 2, 4, 5];
        default:
          return [1, 2, 3, 4, 5];
      }
    };
    const placeSlices = (
      items: ActionWheelSlice[]
    ): Partial<Record<number, ActionWheelSlice>> => {
      const order = slotOrderFor(items.length);
      const bySlot: Partial<Record<number, ActionWheelSlice>> = {};
      items.forEach((it, i) => {
        const slot = order[i];
        if (slot != null) bySlot[slot] = it;
      });
      return bySlot;
    };
    if (actionWheelLevel === "emotes") {
      // Prepend the player's own flag (if chosen) so it is the first, top-most Emote on page
      // one; the standard emotes shift down and paginate as before.
      const flag = selfFlagEmote();
      const emotes = flag
        ? [flag, ...ACTION_WHEEL_EMOTES]
        : ACTION_WHEEL_EMOTES.slice();
      const pageCount = emotePageCount(
        emotes.length,
        ACTION_WHEEL_EMOTES_PER_PAGE
      );
      const pageEmotes = emotePageSlice(
        emotes,
        actionWheelEmotePage,
        ACTION_WHEEL_EMOTES_PER_PAGE
      );
      // Fill emotes top → upper sides → lower-left; reserve lower-right (slot 5) for More.
      const emoteSlotOrder = [3, 2, 4, 1];
      const bySlot: Partial<Record<number, ActionWheelSlice>> = {};
      pageEmotes.forEach((em, idx) => {
        const slot = emoteSlotOrder[idx];
        if (slot == null) return;
        bySlot[slot] = {
          glyph: em,
          label: "",
          ariaLabel: `Send ${em}`,
          activate: () => {
            actionWheelEmoteHandler?.(em);
            closeActionWheel();
          },
        };
      });
      if (pageCount > 1) {
        bySlot[5] = {
          glyph: "…",
          label: "",
          ariaLabel: "More emotes",
          activate: () => {
            actionWheelEmotePage = nextPage(actionWheelEmotePage, pageCount);
            renderActionWheel();
          },
        };
      }
      return fillHexSlots(back, bySlot);
    }
    if (actionWheelLevel === "items") {
      const deploySlices: ActionWheelSlice[] = actionWheelDeployables.map(
        (item) => ({
          glyph: item.glyph,
          label: item.label.slice(0, 8),
          ariaLabel: `Deploy ${item.label}`,
          activate: () => {
            deployableArmSku = item.sku;
            actionWheelArmDeployHandler?.(item.sku);
            closeActionWheel();
          },
        })
      );
      if (deploySlices.length === 0) {
        deploySlices.push({
          glyph: "-",
          label: "None",
          ariaLabel: "No deployables owned",
          disabled: true,
        });
      }
      return fillHexSlots(back, placeSlices(deploySlices));
    }
    if (actionWheelLevel === "home") {
      const myRooms: ActionWheelSlice = {
        glyph: "🚪",
        label: "My Rooms",
        ariaLabel: "Browse and join rooms",
        disabled: actionWheelRoomNavLocked,
        activate: () => {
          actionWheelOpenRoomsHandler?.();
          closeActionWheel();
        },
      };
      const privateRoom: ActionWheelSlice = {
        glyph: "🔒",
        label: "Private Room",
        ariaLabel: "Open your private play space",
        disabled: !actionWheelSoccerAvailable || actionWheelRoomNavLocked,
        activate: () => {
          actionWheelOpenPlaySpaceHandler?.();
          closeActionWheel();
        },
      };
      return fillHexSlots(back, placeSlices([myRooms, privateRoom]));
    }
    // Games → Soccer and/or Mosquito Tag (extensible: more games become more entries here).
    if (actionWheelLevel === "games") {
      const items: ActionWheelSlice[] = [];
      if (actionWheelSoccerAvailable) {
        items.push({
          glyph: "⚽",
          label: "Soccer",
          ariaLabel: "Soccer",
          activate: () => pushActionWheelLevel("soccer"),
        });
      }
      const tag = actionWheelMosquitoTag;
      if (tag?.available) {
        items.push(mosquitoTagGamesSlice(tag));
      }
      items.push(...communityGameSlices());
      return fillHexSlots(back, placeSlices(gamesWheelPage(items)));
    }
    if (actionWheelLevel === "mosquitoTag") {
      const tag = actionWheelMosquitoTag;
      const start: ActionWheelSlice = {
        glyph: "▶",
        label: t("mosquitoTag.start"),
        ariaLabel: t("mosquitoTag.ariaStart"),
        disabled: !tag || !tag.canStart,
        activate: () => {
          tag?.onAction("start");
          closeActionWheel();
        },
      };
      const cancel: ActionWheelSlice = {
        glyph: "🛑",
        label: t("mosquitoTag.cancel"),
        ariaLabel: t("mosquitoTag.ariaCancel"),
        activate: () => {
          tag?.onAction("cancel");
          closeActionWheel();
        },
      };
      return fillHexSlots(back, placeSlices([start, cancel]));
    }
    // Games → Soccer → Free Play / 1v1.
    if (actionWheelLevel === "soccer") {
      const freePlay: ActionWheelSlice = {
        glyph: "⚽",
        label: "Free Play",
        ariaLabel: "Join the Free Play Field",
        disabled: actionWheelRoomNavLocked,
        activate: () => {
          actionWheelJoinFieldHandler?.();
          closeActionWheel();
        },
      };
      const oneVoneEntry: ActionWheelSlice = {
        glyph: "🥅",
        label: "1v1",
        ariaLabel: "Start a 1v1",
        activate: () => pushActionWheelLevel("soccer1v1"),
      };
      // Guests are confined and cannot join the Free Play Field.
      const items = actionWheelIsGuest ? [oneVoneEntry] : [freePlay, oneVoneEntry];
      return fillHexSlots(back, placeSlices(items));
    }
    // The top-level 1v1 shortcut: pick a game, jump straight to its 1v1 options.
    if (actionWheelLevel === "oneVone") {
      const soccer: ActionWheelSlice = {
        glyph: "⚽",
        label: "Soccer",
        ariaLabel: "Soccer 1v1",
        activate: () => pushActionWheelLevel("soccer1v1"),
      };
      return fillHexSlots(back, placeSlices(gamesWheelPage([soccer, ...communityGameSlices()])));
    }
    // Soccer 1v1 leaf: raise a Challenge in this room, or open your Play Space.
    if (actionWheelLevel === "soccer1v1") {
      const thisRoom: ActionWheelSlice = {
        glyph: actionWheelChallengeActive ? "🛑" : "🔍",
        label: actionWheelChallengeActive ? "Cancel" : "This room",
        ariaLabel: actionWheelChallengeActive
          ? "Cancel your open 1v1 Challenge"
          : "Find an opponent in this room",
        disabled: !actionWheelChallengeAvailable || actionWheelRoomNavLocked,
        activate: () => {
          actionWheelChallengeHandler?.();
          closeActionWheel();
        },
      };
      const invite: ActionWheelSlice = {
        glyph: "🔗",
        label: "Invite",
        ariaLabel: "Open your private play space to invite friends",
        // Can't spin up a new space while a public Challenge is open; but if already in a
        // space this just re-opens the share panel, so don't block that case.
        disabled:
          actionWheelRoomNavLocked ||
          (actionWheelChallengeActive && !actionWheelDirectInviteActive),
        activate: () => {
          actionWheelOpenPlaySpaceHandler?.();
          closeActionWheel();
        },
      };
      return fillHexSlots(back, placeSlices([thisRoom, invite]));
    }
    const close: ActionWheelSlice = {
      glyph: "✕",
      label: "",
      ariaLabel: "Close menu",
      nav: true,
      activate: () => closeActionWheel(),
    };
    const emoji: ActionWheelSlice = {
      glyph: "😊",
      label: "Emoji",
      ariaLabel: "Open emotes",
      activate: () => pushActionWheelLevel("emotes"),
    };
    const home: ActionWheelSlice = {
      glyph: "🏠",
      label: "Home",
      ariaLabel: "Home - rooms and your private room",
      activate: () => pushActionWheelLevel("home"),
    };
    const games: ActionWheelSlice = {
      glyph: "🎮",
      label: "Games",
      ariaLabel: "Open games",
      activate: () => pushActionWheelLevel("games"),
    };
    const items: ActionWheelSlice = {
      glyph: "🎁",
      label: "Items",
      ariaLabel: "Owned deployables",
      activate: () => {
        void (async () => {
          try {
            const { fetchWardrobe } = await import("../cosmetics/api.js");
            const { deployableEmoji } = await import("../cosmetics/cosmeticLooks.js");
            const w = await fetchWardrobe();
            const owned = new Set(w.entitlements.map((e) => e.cosmeticSku));
            actionWheelDeployables = w.shop
              .filter(
                (s) => s.slot === "deployable" && owned.has(s.cosmeticSku)
              )
              .map((s) => ({
                sku: s.cosmeticSku,
                label: s.displayName,
                glyph: deployableEmoji(s.presetId),
              }));
          } catch {
            actionWheelDeployables = [];
          }
          pushActionWheelLevel("items");
        })();
      },
    };
    const oneVone: ActionWheelSlice = {
      glyph: "🥅",
      label: "1v1",
      ariaLabel: "Quick 1v1",
      activate: () => pushActionWheelLevel("oneVone"),
    };
    const showGames = actionWheelGamesAvailable;
    const show1v1 = actionWheelSoccerAvailable;
    // Guests: Emoji, Games (when Mosquito Tag is on), and the soccer 1v1 shortcut.
    // Everyone else gets Home / Items; Games and 1v1 depend on their flags.
    const rootItems = actionWheelIsGuest
      ? [
          emoji,
          ...(showGames ? [games] : []),
          ...(show1v1 ? [oneVone] : []),
        ]
      : [
          emoji,
          items,
          home,
          ...(showGames ? [games] : []),
          ...(show1v1 ? [oneVone] : []),
        ];
    return fillHexSlots(close, placeSlices(rootItems));
  }
  function renderActionWheel(): void {
    while (actionWheelSvg.firstChild) {
      actionWheelSvg.removeChild(actionWheelSvg.firstChild);
    }
    // A fresh render rebuilds every Sector, so any previous focus no longer applies.
    clearActionWheelFocus();
    updateWheelTitle();
    const slices = buildActionWheelSlices();
    // Always six fixed Sectors, one per hexagon edge.
    const sectors = equalSectors(ACTION_WHEEL_SECTORS);
    for (let i = 0; i < slices.length; i++) {
      const slice = slices[i];
      const sector = sectors[i];
      if (!slice || !sector) continue;
      const group = document.createElementNS(SVG_NS, "g");
      group.setAttribute("class", "action-wheel__slice");
      if (slice.reserved) {
        // A blank edge that only completes the hexagon frame - hide it from the menu.
        group.classList.add("action-wheel__slice--reserved");
        group.setAttribute("aria-hidden", "true");
      } else {
        // Keep the menuitem role on disabled slices too (WAI-ARIA) - only drop them
        // from the tab order and mark them aria-disabled.
        group.setAttribute("role", "menuitem");
        if (slice.disabled) {
          group.classList.add("action-wheel__slice--disabled");
          group.setAttribute("aria-disabled", "true");
        } else {
          group.setAttribute("tabindex", "0");
        }
        group.setAttribute("aria-label", slice.ariaLabel);
      }

      const path = document.createElementNS(SVG_NS, "path");
      path.setAttribute("class", "action-wheel__wedge");
      path.setAttribute(
        "d",
        hexSegmentPath(
          0,
          0,
          ACTION_WHEEL_R_OUTER,
          ACTION_WHEEL_R_INNER,
          sector.midDeg,
          ACTION_WHEEL_CORNER_OUTER,
          ACTION_WHEEL_CORNER_INNER
        )
      );
      group.appendChild(path);

      if (!slice.reserved) {
        // Sectors are glyph-only now - the name is surfaced as the Sector Title on focus.
        const center = polarToXy(0, 0, ACTION_WHEEL_R_LABEL, sector.midDeg);
        // Flag glyphs (and mosquito when this client has no glyph) render as Twemoji.
        const flagCode = codeFromFlagEmoji(slice.glyph);
        const flagUrl = flagCode ? flagAssetUrl(flagCode) : null;
        const glyphUrl =
          flagUrl ??
          (slice.glyph === MOSQUITO_EMOJI && mosquitoNeedsTwemoji()
            ? mosquitoAssetUrl()
            : null);
        if (glyphUrl) {
          const size = 32;
          const flagImg = document.createElementNS(SVG_NS, "image");
          flagImg.setAttribute("class", "action-wheel__glyph-img");
          flagImg.setAttributeNS(
            "http://www.w3.org/1999/xlink",
            "href",
            glyphUrl
          );
          flagImg.setAttribute("href", glyphUrl);
          flagImg.setAttribute("x", (center.x - size / 2).toFixed(1));
          flagImg.setAttribute("y", (center.y - size / 2).toFixed(1));
          flagImg.setAttribute("width", String(size));
          flagImg.setAttribute("height", String(size));
          group.appendChild(flagImg);
        } else {
          const glyph = document.createElementNS(SVG_NS, "text");
          glyph.setAttribute("class", "action-wheel__glyph");
          glyph.setAttribute("x", center.x.toFixed(1));
          glyph.setAttribute("y", center.y.toFixed(1));
          glyph.textContent = slice.glyph;
          group.appendChild(glyph);
        }

        // Focusing a Sector reveals its Sector Title. On pointer/keyboard devices this is
        // hover/focus; on touch the first tap focuses (see the click handler below).
        const index = i;
        const reveal = (): void =>
          focusActionWheelSector(index, group, slice.label);
        group.addEventListener("pointerenter", (ev) => {
          if (ev.pointerType === "touch") return; // touch reveals via tap, not hover
          reveal();
        });
        group.addEventListener("pointerleave", (ev) => {
          if (ev.pointerType === "touch") return;
          if (actionWheelFocusedIndex === index) clearActionWheelFocus();
        });
        group.addEventListener("focus", reveal);
        group.addEventListener("blur", () => {
          if (actionWheelFocusedIndex === index) clearActionWheelFocus();
        });
      }

      if (!slice.disabled && !slice.reserved && slice.activate) {
        const activate = slice.activate;
        const index = i;
        const isNav = slice.nav === true;
        const runSliceActivate = (): void => {
          if (actionWheelLastPointerTouch && !isNav) {
            if (actionWheelFocusedIndex === index) {
              activate();
            } else {
              focusActionWheelSector(index, group, slice.label);
            }
            return;
          }
          activate();
        };
        let touchPointerId: number | null = null;
        const finishTouchSlice = (ev: PointerEvent): void => {
          if (ev.pointerType !== "touch") return;
          if (touchPointerId !== ev.pointerId) return;
          touchPointerId = null;
          ev.stopPropagation();
          actionWheelTouchSliceHandled = true;
          window.setTimeout(() => {
            actionWheelTouchSliceHandled = false;
          }, 450);
          runSliceActivate();
        };
        group.addEventListener(
          "pointerdown",
          (ev) => {
            if (ev.pointerType !== "touch") return;
            touchPointerId = ev.pointerId;
            actionWheelLastPointerTouch = true;
            ev.stopPropagation();
            // Pay WebView often skips pointerup on SVG - nav (Close/Back) on touch start.
            if (isNav) {
              actionWheelTouchSliceHandled = true;
              window.setTimeout(() => {
                actionWheelTouchSliceHandled = false;
              }, 450);
              activate();
            }
          },
          { capture: true }
        );
        group.addEventListener("pointerup", finishTouchSlice);
        group.addEventListener("pointercancel", finishTouchSlice);
        group.addEventListener("click", (ev) => {
          ev.stopPropagation();
          if (actionWheelTouchSliceHandled) {
            ev.preventDefault();
            return;
          }
          // Touch: the Nav Sector is exempt (single tap closes/backs); every other
          // Sector takes one tap to focus (reveal its name) and a second to activate.
          if (actionWheelLastPointerTouch && !isNav) {
            if (actionWheelFocusedIndex === index) {
              activate();
            } else {
              focusActionWheelSector(index, group, slice.label);
            }
            return;
          }
          activate();
        });
        group.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            activate();
          }
        });
      }
      actionWheelSvg.appendChild(group);
    }
    // Hexagon rim around the transparent Hub so the wheel visibly frames the avatar.
    const rim = document.createElementNS(SVG_NS, "path");
    rim.setAttribute("class", "action-wheel__rim");
    rim.setAttribute(
      "d",
      hexPolygonPath(0, 0, ACTION_WHEEL_R_INNER, ACTION_WHEEL_CORNER_INNER)
    );
    actionWheelSvg.appendChild(rim);
  }

  const otherPlayerCtx = document.createElement("div");
  otherPlayerCtx.className = "other-player-ctx";
  otherPlayerCtx.hidden = true;
  otherPlayerCtx.setAttribute("role", "menu");
  otherPlayerCtx.setAttribute("aria-label", "Player actions");
  const otherPlayerCtxMulti = document.createElement("div");
  otherPlayerCtxMulti.className = "other-player-ctx__multi";
  otherPlayerCtxMulti.hidden = true;
  otherPlayerCtxMulti.setAttribute("role", "group");
  otherPlayerCtxMulti.setAttribute("aria-label", "Players here");
  const otherPlayerCtxSingle = document.createElement("div");
  otherPlayerCtxSingle.className = "other-player-ctx__single";
  const otherPlayerCtxHeader = document.createElement("div");
  otherPlayerCtxHeader.className = "other-player-ctx__header";
  otherPlayerCtxHeader.hidden = true;
  const otherPlayerCtxBackBtn = document.createElement("button");
  otherPlayerCtxBackBtn.type = "button";
  otherPlayerCtxBackBtn.className = "other-player-ctx__back";
  otherPlayerCtxBackBtn.setAttribute("aria-label", "Back");
  otherPlayerCtxBackBtn.textContent = "← Back";
  const otherPlayerCtxHeaderTitle = document.createElement("span");
  otherPlayerCtxHeaderTitle.className = "other-player-ctx__header-title";
  otherPlayerCtxHeader.append(otherPlayerCtxBackBtn, otherPlayerCtxHeaderTitle);
  const otherPlayerCtxBody = document.createElement("div");
  otherPlayerCtxBody.className = "other-player-ctx__body";
  otherPlayerCtxBody.setAttribute("role", "group");
  otherPlayerCtxSingle.append(otherPlayerCtxHeader, otherPlayerCtxBody);
  otherPlayerCtx.append(otherPlayerCtxMulti, otherPlayerCtxSingle);

  type OtherPlayerCtxTarget = {
    address: string;
    displayName: string;
    challengeOpen: boolean;
    tagCallOpen: boolean;
    targetIsGameAdmin: boolean;
    targetFrozen: boolean;
  };
  let otherPlayerCtxTarget: OtherPlayerCtxTarget | null = null;
  let otherPlayerCtxModel: OtherPlayerMenuModel | null = null;
  let otherPlayerCtxPanelId: OtherPlayerMenuPanelId = "root";
  let otherPlayerAcceptChallengeHandler: ((address: string) => void) | null =
    null;
  let otherPlayerJoinTagHandler: (() => void) | null = null;
  let otherPlayerGames: readonly { id: string; icon: string; title: string }[] = [];
  let otherPlayerPlayGameHandler: ((gameId: string, address: string) => void) | null = null;
  let otherPlayerFreezeHandler:
    | ((address: string, freeze: boolean) => void)
    | null = null;
  /** Identicon reused on the root View row. */
  const otherPlayerCtxIdent = document.createElement("img");
  otherPlayerCtxIdent.className = "other-player-ctx__ident";
  otherPlayerCtxIdent.alt = "";
  otherPlayerCtxIdent.width = 22;
  otherPlayerCtxIdent.height = 22;

  const otherPlayerProfile = document.createElement("div");
  otherPlayerProfile.className = "other-player-profile";
  otherPlayerProfile.hidden = true;
  otherPlayerProfile.setAttribute("aria-hidden", "true");
  // Bottom-sheet vs centered modal: on narrow viewports OR the Nimiq Pay host the profile becomes a
  // bottom-anchored sheet with tabs pinned inside the panel bottom; on desktop it is a centered modal
  // whose tabs hang off the bottom edge over the backdrop.
  const profileSheetMql = window.matchMedia("(max-width: 560px)");
  const applyProfileSheetMode = (): void => {
    const sheet =
      profileSheetMql.matches ||
      document.documentElement.classList.contains("nspace-mobile-play-host");
    otherPlayerProfile.classList.toggle("is-sheet", sheet);
  };
  applyProfileSheetMode();
  profileSheetMql.addEventListener("change", applyProfileSheetMode);
  const oppBackdrop = document.createElement("button");
  oppBackdrop.type = "button";
  oppBackdrop.className = "other-player-profile__backdrop";
  oppBackdrop.setAttribute("aria-label", "Dismiss profile");
  const oppDialog = document.createElement("div");
  oppDialog.className = "other-player-profile__dialog";
  oppDialog.setAttribute("role", "dialog");
  oppDialog.setAttribute("aria-modal", "true");
  oppDialog.setAttribute("aria-labelledby", "other-player-profile-title");
  const oppClose = document.createElement("button");
  oppClose.type = "button";
  oppClose.className = "other-player-profile__close";
  oppClose.setAttribute("aria-label", "Close");
  oppClose.textContent = "×";
  const oppCard = document.createElement("div");
  oppCard.className = "other-player-profile__card";
  const oppCardMain = document.createElement("div");
  oppCardMain.className = "other-player-profile__card-main";
  const oppIdent = document.createElement("img");
  oppIdent.className = "other-player-profile__identicon";
  oppIdent.alt = "";
  oppIdent.width = 76;
  oppIdent.height = 76;
  oppIdent.hidden = true;
  oppIdent.addEventListener("click", (e) => {
    if (profileMessageKindOpen !== "self") return;
    e.stopPropagation();
    applyDebugPanelVisible(!debugPanelVisible);
  });
  oppIdent.addEventListener("keydown", (e) => {
    if (profileMessageKindOpen !== "self") return;
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    e.stopPropagation();
    applyDebugPanelVisible(!debugPanelVisible);
  });
  const oppNimiqPayHost = document.createElement("div");
  oppNimiqPayHost.className = "other-player-profile__nimiq-pay-inline";
  oppNimiqPayHost.hidden = true;
  oppNimiqPayHost.setAttribute("role", "button");
  oppNimiqPayHost.setAttribute("tabindex", "0");
  oppNimiqPayHost.setAttribute(
    "aria-label",
    "Nimiq Pay. Select for details about this session."
  );
  oppNimiqPayHost.innerHTML = `${nimiqIconUseMarkup("nq-logos-fm-mono", {
    width: 16,
    height: 15,
    class: "other-player-profile__nimiq-pay-icon",
  })}<span class="hud-player-count__tooltip" role="tooltip">This user is playing from the Nimiq Pay application.</span>`;
  const oppNimiqPayTip = oppNimiqPayHost.querySelector(
    ".hud-player-count__tooltip"
  ) as HTMLElement;
  profileNimiqPayTipAnchor = oppNimiqPayHost;
  profileNimiqPayTipEl = oppNimiqPayTip;
  oppNimiqPayHost.addEventListener("mouseenter", () =>
    setProfileNimiqPayTipVisible(true)
  );
  oppNimiqPayHost.addEventListener("mouseleave", () =>
    setProfileNimiqPayTipVisible(false)
  );
  oppNimiqPayHost.addEventListener("focus", () => setProfileNimiqPayTipVisible(true));
  oppNimiqPayHost.addEventListener("blur", () => setProfileNimiqPayTipVisible(false));
  oppNimiqPayHost.addEventListener("click", (e) => {
    e.stopPropagation();
    setProfileNimiqPayTipVisible(
      !oppNimiqPayHost.classList.contains("hud-player-count--show-tip")
    );
  });
  oppNimiqPayHost.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setProfileNimiqPayTipVisible(
        !oppNimiqPayHost.classList.contains("hud-player-count--show-tip")
      );
    }
  });
  const oppCardBody = document.createElement("div");
  oppCardBody.className = "other-player-profile__card-body";
  const oppNamePrimaryWrap = document.createElement("div");
  oppNamePrimaryWrap.className = "other-player-profile__name-primary-wrap";
  const oppDisplayNameEl = document.createElement("span");
  oppDisplayNameEl.className = "other-player-profile__display-name";
  const oppUsernameInput = document.createElement("input");
  oppUsernameInput.type = "text";
  oppUsernameInput.className =
    "other-player-profile__username-input other-player-profile__username-input--inline";
  oppUsernameInput.maxLength = USERNAME_MAX_LEN;
  oppUsernameInput.size = USERNAME_MAX_LEN;
  oppUsernameInput.style.setProperty(
    "--profile-username-max-ch",
    String(USERNAME_MAX_LEN)
  );
  oppUsernameInput.autocomplete = "off";
  oppUsernameInput.setAttribute("aria-label", "Username");
  oppUsernameInput.hidden = true;
  oppUsernameInput.addEventListener("input", () => {
    const t = cleanUsernameInput(oppUsernameInput.value);
    if (t !== oppUsernameInput.value) oppUsernameInput.value = t;
  });
  const oppUsernameCommitBtn = document.createElement("button");
  oppUsernameCommitBtn.type = "button";
  oppUsernameCommitBtn.className = "other-player-profile__username-commit";
  oppUsernameCommitBtn.setAttribute("aria-label", "Save username");
  oppUsernameCommitBtn.hidden = true;
  oppUsernameCommitBtn.innerHTML = nimiqIconifyMarkup("check", {
    width: 16,
    height: 16,
    class: "other-player-profile__username-commit-icon",
  });
  // Country flag chip. On the signed-in player's own card it is a button that opens the
  // country picker; on other players' cards it is a non-interactive flag (hidden if unset).
  const oppFlagBtn = document.createElement("button");
  oppFlagBtn.type = "button";
  oppFlagBtn.className = "other-player-profile__flag";
  oppFlagBtn.hidden = true;
  oppFlagBtn.addEventListener("click", (e) => {
    if (profileMessageKindOpen !== "self") return;
    e.stopPropagation();
    opts?.onEditOwnCountry?.();
  });
  const oppNameBlock = document.createElement("div");
  oppNameBlock.className = "other-player-profile__name-block";
  // Flag chip reads inline before the username (hidden when unset on other players' cards).
  oppNamePrimaryWrap.append(
    oppFlagBtn,
    oppDisplayNameEl,
    oppUsernameInput,
    oppUsernameCommitBtn
  );
  oppNameBlock.append(oppNamePrimaryWrap);
  const oppWalletShortEl = document.createElement("span");
  oppWalletShortEl.className = "other-player-profile__wallet-short";
  const oppAliasHost = document.createElement("div");
  oppAliasHost.className =
    "other-player-profile__alias-icon-wrap other-player-profile__nimiq-pay-inline";
  oppAliasHost.setAttribute("role", "button");
  oppAliasHost.setAttribute("tabindex", "0");
  oppAliasHost.setAttribute("aria-label", "Previously known as");
  oppAliasHost.hidden = true;
  oppAliasHost.innerHTML = `${nimiqIconUseMarkup("nq-contacts", {
    width: 16,
    height: 16,
    class: "other-player-profile__alias-nq-icon",
  })}<span class="hud-player-count__tooltip other-player-profile__alias-tooltip" role="tooltip"></span>`;
  const oppAliasTip = oppAliasHost.querySelector(
    ".hud-player-count__tooltip"
  ) as HTMLElement;
  profileAliasTipAnchor = oppAliasHost;
  profileAliasTipEl = oppAliasTip;
  oppAliasHost.addEventListener("mouseenter", () => setProfileAliasTipVisible(true));
  oppAliasHost.addEventListener("mouseleave", () => setProfileAliasTipVisible(false));
  oppAliasHost.addEventListener("focus", () => setProfileAliasTipVisible(true));
  oppAliasHost.addEventListener("blur", () => setProfileAliasTipVisible(false));
  oppAliasHost.addEventListener("click", (e) => {
    e.stopPropagation();
    setProfileAliasTipVisible(
      !oppAliasHost.classList.contains("hud-player-count--show-tip")
    );
  });
  oppAliasHost.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setProfileAliasTipVisible(
        !oppAliasHost.classList.contains("hud-player-count--show-tip")
      );
    }
  });
  oppDisplayNameEl.id = "other-player-profile-title";
  const oppAddrRow = document.createElement("div");
  oppAddrRow.className = "other-player-profile__addr-row";
  // The short wallet address is itself the copy control: clicking it copies the full address.
  // The copy glyph sits inline with the address (no separate standalone copy button near the X).
  const oppCopyAddressBtn = document.createElement("button");
  oppCopyAddressBtn.type = "button";
  oppCopyAddressBtn.className = "other-player-profile__copy-address";
  oppCopyAddressBtn.setAttribute("aria-label", "Copy address");
  oppCopyAddressBtn.hidden = true;
  const oppCopyAddressIcon = document.createElement("span");
  oppCopyAddressIcon.className = "other-player-profile__copy-address-glyph";
  oppCopyAddressIcon.innerHTML = nimiqIconUseMarkup("nq-copy", {
    width: 13,
    height: 13,
    class: "other-player-profile__copy-address-icon",
  });
  oppCopyAddressBtn.append(oppWalletShortEl, oppCopyAddressIcon);
  oppAddrRow.append(
    oppNameBlock,
    oppCopyAddressBtn,
    oppAliasHost,
    oppNimiqPayHost
  );
  const oppAdminRow = document.createElement("div");
  oppAdminRow.className = "other-player-profile__admin-mod";
  oppAdminRow.hidden = true;
  const oppAdminActions = document.createElement("select");
  oppAdminActions.className = "other-player-profile__admin-actions";
  oppAdminActions.setAttribute("aria-label", "Admin actions");
  oppAdminRow.append(oppAdminActions);
  const oppChallengeBtn = document.createElement("button");
  oppChallengeBtn.type = "button";
  oppChallengeBtn.className = "other-player-profile__challenge";
  oppChallengeBtn.textContent = "Mining challenge";
  oppChallengeBtn.hidden = true;
  oppAdminRow.append(oppChallengeBtn);
  async function adminModerationPost(
    action: string,
    extra?: Record<string, unknown>
  ): Promise<boolean> {
    const tok = opts?.getGameAuthToken?.() ?? null;
    const target = profileOpenCompact;
    if (!tok || !target) return false;
    const r = await fetch("/api/admin/moderation", {
      method: "POST",
      headers: {
        authorization: `Bearer ${tok}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ action, target, ...extra }),
    });
    if (!r.ok && action === "set_username") {
      const errBody = (await r.json().catch(() => ({}))) as { error?: string };
      const map: Record<string, string> = {
        username_taken: "Taken.",
        username_profanity: "Not allowed.",
        username_restricted: "Reserved.",
        invalid_username: "Invalid.",
        username_set_banned: "Banned.",
      };
      oppProfileNote.textContent = map[errBody.error ?? ""] ?? "Error.";
      oppProfileNote.hidden = false;
      return false;
    }
    if (!r.ok) {
      oppProfileNote.textContent = "Error.";
      oppProfileNote.hidden = false;
      return false;
    }
    invalidateProfileViewCache(target);
    void showPlayerProfileView(
      target,
      oppDisplayNameEl.textContent || walletDisplayName(target),
      "other"
    );
    return true;
  }
  function syncAdminActions(
    banned: boolean,
    muted: boolean,
    miningBanned: boolean
  ): void {
    oppAdminActions.replaceChildren();
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "Actions";
    oppAdminActions.appendChild(placeholder);
    const actions = [
      ["clear_username", "Clear"],
      [banned ? "allow_name" : "ban_name", banned ? "Allow name" : "Ban name"],
      [muted ? "unmute" : "mute", muted ? "Unmute" : "Mute"],
      [
        miningBanned ? "allow_mining" : "ban_mining",
        miningBanned ? "Allow mining" : "Ban mining",
      ],
      ["mining_challenge", "Mining challenge"],
    ] as const;
    for (const [value, label] of actions) {
      const opt = document.createElement("option");
      opt.value = value;
      opt.textContent = label;
      oppAdminActions.appendChild(opt);
    }
    oppAdminActions.value = "";
  }
  oppAdminActions.addEventListener("change", () => {
    const v = oppAdminActions.value;
    oppAdminActions.value = "";
    if (v === "clear_username") void adminModerationPost("clear_username");
    else if (v === "ban_name") void adminModerationPost("username_ban", { banned: true });
    else if (v === "allow_name") void adminModerationPost("username_ban", { banned: false });
    else if (v === "mute") void adminModerationPost("channel_mute", { muted: true });
    else if (v === "unmute") void adminModerationPost("channel_mute", { muted: false });
    else if (v === "ban_mining") {
      const note = window.prompt("Optional note (admins only):", "");
      if (note === null) return;
      const extra: Record<string, unknown> = { banned: true };
      if (note.trim()) extra.note = note.trim();
      void adminModerationPost("mining_ban", extra);
    } else if (v === "allow_mining") {
      void adminModerationPost("mining_ban", { banned: false });
    } else if (v === "mining_challenge") {
      void postMiningChallenge();
    }
  });
  async function postMiningChallenge(): Promise<void> {
    const tok = opts?.getGameAuthToken?.() ?? null;
    const target = profileOpenCompact;
    if (!tok || !target) return;
    const r = await fetch("/api/mining-challenge/open", {
      method: "POST",
      headers: {
        authorization: `Bearer ${tok}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ target }),
    });
    const errBody = (await r.json().catch(() => ({}))) as { error?: string };
    const map: Record<string, string> = {
      captcha_unavailable: "Captcha is unavailable.",
      mining_restricted: "Mining is already restricted.",
      already_challenged: "A challenge is already open.",
      challenge_immune: "This account just passed a challenge.",
      cannot_target_self: "You cannot challenge yourself.",
      cannot_target_admin: "You cannot challenge an admin.",
      forbidden: "Not allowed.",
      invalid_address: "Invalid address.",
      challenge_disabled: "Mining Challenge is off.",
    };
    oppProfileNote.textContent = r.ok
      ? "Mining challenge opened."
      : (map[errBody.error ?? ""] ?? "Could not open a challenge.");
    oppProfileNote.hidden = false;
  }
  oppChallengeBtn.addEventListener("click", () => {
    void postMiningChallenge();
  });
  const oppProfileMessage = document.createElement("div");
  oppProfileMessage.className = "other-player-profile__message-wrap";
  const oppAchievements = document.createElement("div");
  oppAchievements.className = "other-player-profile__achievements";
  oppAchievements.hidden = true;
  const oppProfileRooms = document.createElement("div");
  oppProfileRooms.className = "other-player-profile__rooms";
  const oppProfileRoomsPanel = document.createElement("div");
  oppProfileRoomsPanel.className = "other-player-profile__rooms-panel";
  oppProfileRoomsPanel.hidden = true;
  oppProfileRoomsPanel.appendChild(oppProfileRooms);
  const oppProfileWardrobe = document.createElement("div");
  oppProfileWardrobe.className = "other-player-profile__wardrobe";
  oppProfileWardrobe.hidden = true;
  const oppProfileNote = document.createElement("p");
  oppProfileNote.className = "other-player-profile__message-note";
  oppProfileNote.hidden = true;
  // Send NIM (other players only) lives inline in the identity header (appended to the address row
  // below) rather than in a footer, so the bottom of the sheet is reserved for the pinned tabs.
  // Feedback moved to the brand ("Nimiq Space") modal; the self "Open Wallet" action was removed.
  const oppSendNim = document.createElement("button");
  oppSendNim.type = "button";
  oppSendNim.className = "other-player-profile__send-nim";
  oppSendNim.textContent = "Send NIM";
  oppSendNim.hidden = true;
  oppAddrRow.append(oppSendNim);
  // "User Rooms" is now a bottom tab (see oppTabBar) rather than a footer button. It keeps the
  // rooms-btn class for existing show/hide + active wiring, plus the shared tab class.
  const oppProfileRoomsBtn = document.createElement("button");
  oppProfileRoomsBtn.type = "button";
  oppProfileRoomsBtn.className = "other-player-profile__rooms-btn other-player-profile__tab";
  oppProfileRoomsBtn.textContent = "User Rooms";
  oppProfileRoomsBtn.setAttribute("aria-expanded", "false");
  oppProfileRoomsBtn.setAttribute("aria-controls", "other-player-profile-rooms-panel");
  oppProfileRoomsBtn.hidden = true;
  // Bottom tab bar: Wardrobe / Shop (self only) + User Rooms. Switches the content area above.
  const oppWardrobeTabBtn = document.createElement("button");
  oppWardrobeTabBtn.type = "button";
  oppWardrobeTabBtn.className = "other-player-profile__tab";
  oppWardrobeTabBtn.textContent = "Wardrobe";
  oppWardrobeTabBtn.hidden = true;
  const oppShopTabBtn = document.createElement("button");
  oppShopTabBtn.type = "button";
  oppShopTabBtn.className = "other-player-profile__tab";
  oppShopTabBtn.textContent = "Shop";
  oppShopTabBtn.hidden = true;
  // Achievements is a bottom tab for both self and other profiles; the panel content lives in the
  // scrollable area (oppAchievements) and is toggled by this tab.
  const oppAchievementsTabBtn = document.createElement("button");
  oppAchievementsTabBtn.type = "button";
  oppAchievementsTabBtn.className = "other-player-profile__tab";
  oppAchievementsTabBtn.textContent = "Achievements";
  oppAchievementsTabBtn.setAttribute("aria-controls", "other-player-profile-achievements");
  oppAchievementsTabBtn.setAttribute("aria-expanded", "false");
  oppAchievementsTabBtn.hidden = true;
  oppAchievements.id = "other-player-profile-achievements";
  const oppTabBar = document.createElement("div");
  oppTabBar.className = "other-player-profile__tabbar";
  oppTabBar.setAttribute("role", "tablist");
  oppTabBar.append(
    oppWardrobeTabBtn,
    oppShopTabBtn,
    oppAchievementsTabBtn,
    oppProfileRoomsBtn
  );
  oppProfileRoomsPanel.id = "other-player-profile-rooms-panel";
  oppCardBody.append(oppAddrRow, oppAdminRow, oppProfileMessage);
  oppCardMain.append(oppCardBody);
  // Scrollable middle zone between the fixed identity header (oppCardMain) and the pinned tab bar.
  // Holds the wardrobe, the inline note, the achievements panel, and the rooms panel; it scrolls
  // internally when content is tall so the tabs stay pinned to the bottom of the sheet.
  const oppContent = document.createElement("div");
  oppContent.className = "other-player-profile__content";
  oppContent.append(
    oppProfileWardrobe,
    oppProfileNote,
    oppAchievements,
    oppProfileRoomsPanel
  );
  oppCard.append(oppCardMain, oppContent, oppTabBar);
  oppDialog.appendChild(oppClose);
  oppDialog.appendChild(oppCard);
  otherPlayerProfile.appendChild(oppBackdrop);
  otherPlayerProfile.appendChild(oppDialog);
  // The Wardrobe's Bag (owned cosmetics) is its own window beside the profile dialog; CSS shows it
  // only on the self Wardrobe tab (`is-wardrobe-split`).
  const oppBagWindow = document.createElement("div");
  oppBagWindow.className = "wardrobe-bag-window";
  otherPlayerProfile.appendChild(oppBagWindow);
  // Side by side, the Bag matches the dialog's height so the two read as a pair.
  if (typeof ResizeObserver !== "undefined") {
    new ResizeObserver(() => {
      oppBagWindow.style.setProperty("--wardrobe-dialog-h", `${oppDialog.offsetHeight}px`);
    }).observe(oppDialog);
  }
  letter.appendChild(otherPlayerCtx);
  const profileRoomConfirm = document.createElement("div");
  profileRoomConfirm.className = "other-player-profile-room-confirm";
  profileRoomConfirm.hidden = true;
  profileRoomConfirm.setAttribute("aria-hidden", "true");
  const profileRoomConfirmBackdrop = document.createElement("button");
  profileRoomConfirmBackdrop.type = "button";
  profileRoomConfirmBackdrop.className =
    "other-player-profile-room-confirm__backdrop";
  profileRoomConfirmBackdrop.setAttribute("aria-label", "Cancel room join");
  const profileRoomConfirmDialog = document.createElement("div");
  profileRoomConfirmDialog.className = "other-player-profile-room-confirm__dialog";
  profileRoomConfirmDialog.setAttribute("role", "dialog");
  profileRoomConfirmDialog.setAttribute("aria-modal", "true");
  profileRoomConfirmDialog.setAttribute(
    "aria-labelledby",
    "other-player-profile-room-confirm-title"
  );
  const profileRoomConfirmTitle = document.createElement("h2");
  profileRoomConfirmTitle.id = "other-player-profile-room-confirm-title";
  profileRoomConfirmTitle.className = "other-player-profile-room-confirm__title";
  const profileRoomConfirmLead = document.createElement("p");
  profileRoomConfirmLead.className = "other-player-profile-room-confirm__lead";
  profileRoomConfirmLead.textContent = "Join this room?";
  const profileRoomConfirmActions = document.createElement("div");
  profileRoomConfirmActions.className = "other-player-profile-room-confirm__actions";
  const profileRoomConfirmCancel = document.createElement("button");
  profileRoomConfirmCancel.type = "button";
  profileRoomConfirmCancel.className =
    "other-player-profile-room-confirm__btn other-player-profile-room-confirm__btn--cancel";
  profileRoomConfirmCancel.textContent = "Cancel";
  const profileRoomConfirmJoin = document.createElement("button");
  profileRoomConfirmJoin.type = "button";
  profileRoomConfirmJoin.className =
    "other-player-profile-room-confirm__btn other-player-profile-room-confirm__btn--join";
  profileRoomConfirmJoin.textContent = "Join room";
  profileRoomConfirmActions.append(profileRoomConfirmCancel, profileRoomConfirmJoin);
  profileRoomConfirmDialog.append(
    profileRoomConfirmTitle,
    profileRoomConfirmLead,
    profileRoomConfirmActions
  );
  profileRoomConfirm.append(profileRoomConfirmBackdrop, profileRoomConfirmDialog);
  letter.appendChild(profileRoomConfirm);
  letter.appendChild(otherPlayerProfile);

  type ChatLineCtxPayload = {
    fromAddress: string;
    displayName: string;
    profileIsSelf: boolean;
    translateText: string;
    /** Set when the right-clicked line is a whisper: "in" = received, "out" = sent. */
    isWhisper?: "in" | "out";
  };

  function googleTranslateUrlForText(message: string): string {
    const raw = message.trim();
    const q = encodeURIComponent(raw);
    const tlRaw = (navigator.language || "en").split("-")[0]?.trim() || "en";
    const tl = /^[a-zA-Z]{2,3}$/.test(tlRaw) ? tlRaw : "en";
    const mobile =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(pointer: coarse)").matches;
    const mobileUa = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    const base =
      mobile || mobileUa
        ? "https://translate.google.com/m"
        : "https://translate.google.com/";
    return `${base}?sl=auto&tl=${tl}&q=${q}`;
  }

  function openChatLineContextMenu(
    clientX: number,
    clientY: number,
    payload: ChatLineCtxPayload
  ): void {
    worldCtx.close();
    closeActionWheel();
    const items: WorldContextMenuItem[] = [];
    if (payload.fromAddress) {
      items.push({
        id: "profile",
        label: "View Profile",
        onSelect: () => {
          if (payload.profileIsSelf) {
            openOwnPlayerProfileFromBar();
          } else {
            void showPlayerProfileView(
              payload.fromAddress,
              payload.displayName,
              "other"
            );
          }
        },
      });
    }
    if (payload.fromAddress && !payload.profileIsSelf) {
      items.push({
        id: "whisper",
        // "Reply" reads better on a received whisper; "Whisper" on a public line.
        label: payload.isWhisper === "in" ? "Reply" : "Whisper",
        onSelect: () => {
          beginWhisperTo(payload.fromAddress, payload.displayName);
        },
      });
    }
    if (payload.fromAddress && !payload.profileIsSelf) {
      items.push({
        id: "report",
        label: "Report Message",
        onSelect: () => {
          const message = payload.translateText.trim();
          showFeedbackOverlay({
            title: "Report message",
            report: {
              reportedDisplayName: payload.displayName || "Unknown",
              reportedWallet: payload.fromAddress,
              reportedMessage: message,
            },
          });
        },
      });
    }
    items.push({
      id: "more",
      label: "More",
      children: [
        {
          id: "copy",
          label: "Copy Message",
          onSelect: () => {
            const text = payload.translateText.trim();
            if (!text) return;
            void navigator.clipboard?.writeText(text).catch(() => {
              /* ignore */
            });
          },
        },
        {
          id: "translate",
          label: "Translate",
          onSelect: () => {
            const text = payload.translateText.trim();
            if (!text) return;
            const url = googleTranslateUrlForText(text);
            presentNavigateAwayConfirm({
              kind: "external",
              url,
              displayName: "Google Translate",
              onConfirm: () => {
                const assist = prefersTranslateClipboardAssist();
                if (assist && navigator.clipboard?.writeText) {
                  void navigator.clipboard.writeText(text).then(
                    () => showTranslateClipboardHintToast(),
                    () => {}
                  );
                }
                window.open(url, "_blank", "noopener,noreferrer");
              },
            });
          },
        },
      ],
    });
    worldCtx.open({
      kind: "items",
      clientX,
      clientY,
      ariaLabel: "Chat message actions",
      items,
      initialFocus: "first",
    });
  }

  let profileOpenCompact = "";
  let profileMessageEditor: HTMLElement | null = null;
  let profileDescEditBlurHandler: (() => void) | null = null;
  let profileMessageKindOpen: "self" | "other" | null = null;
  let profileMessageLastSaved = "";
  let profileUsernameEditing = false;
  let profileUsernameSavedCustom = "";
  let profileUsernameEditBaseline = "";
  let profileRoomJoinPending: { id: string; displayName: string } | null = null;
  let profileRoomConfirmEsc: ((e: KeyboardEvent) => void) | null = null;

  function hideProfileRoomJoinConfirm(): void {
    profileRoomJoinPending = null;
    profileRoomConfirm.hidden = true;
    profileRoomConfirm.setAttribute("aria-hidden", "true");
    if (profileRoomConfirmEsc) {
      window.removeEventListener("keydown", profileRoomConfirmEsc);
      profileRoomConfirmEsc = null;
    }
  }

  function presentProfileRoomJoinConfirm(room: {
    id: string;
    displayName: string;
  }): void {
    profileRoomJoinPending = room;
    profileRoomConfirmTitle.textContent =
      room.displayName || `Room ${room.id.toUpperCase()}`;
    profileRoomConfirm.hidden = false;
    profileRoomConfirm.setAttribute("aria-hidden", "false");
    profileRoomConfirmEsc = (e: KeyboardEvent): void => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      hideProfileRoomJoinConfirm();
    };
    window.addEventListener("keydown", profileRoomConfirmEsc);
    profileRoomConfirmJoin.focus({ preventScroll: true });
  }
  profileRoomConfirmBackdrop.addEventListener("click", hideProfileRoomJoinConfirm);
  profileRoomConfirmCancel.addEventListener("click", hideProfileRoomJoinConfirm);
  profileRoomConfirmJoin.addEventListener("click", () => {
    const pending = profileRoomJoinPending;
    hideProfileRoomJoinConfirm();
    if (!pending) return;
    profileRoomJoinHandler(pending.id);
    closeOtherPlayerProfile();
  });

  function endUsernameEditVisual(): void {
    profileUsernameEditing = false;
    profileUsernameEditBaseline = "";
    oppUsernameInput.hidden = true;
    oppUsernameCommitBtn.hidden = true;
    oppDisplayNameEl.hidden = false;
  }

  function beginUsernameEdit(): void {
    const adminOther =
      profileMessageKindOpen === "other" && opts?.isGameAdmin?.() === true;
    if (profileMessageKindOpen !== "self" && !adminOther) return;
    if (profileMessageKindOpen === "self" && oppUsernameInput.readOnly) return;
    if (profileUsernameEditing) return;
    profileUsernameEditing = true;
    oppDisplayNameEl.hidden = true;
    oppUsernameInput.hidden = false;
    oppUsernameCommitBtn.hidden = false;
    profileUsernameEditBaseline =
      profileUsernameSavedCustom || oppDisplayNameEl.textContent?.trim() || "";
    oppUsernameInput.value = profileUsernameEditBaseline;
    requestAnimationFrame(() => {
      oppUsernameInput.focus();
      oppUsernameInput.select();
    });
  }

  function updateProfileNameHitInteractivity(kind: "self" | "other"): void {
    const adminOther = kind === "other" && opts?.isGameAdmin?.() === true;
    if (kind !== "self" && !adminOther) {
      oppDisplayNameEl.classList.remove("other-player-profile__display-name--editable");
      oppDisplayNameEl.removeAttribute("role");
      oppDisplayNameEl.removeAttribute("tabindex");
      return;
    }
    const locked = kind === "self" && oppUsernameInput.readOnly;
    if (locked) {
      oppDisplayNameEl.classList.remove("other-player-profile__display-name--editable");
      oppDisplayNameEl.removeAttribute("role");
      oppDisplayNameEl.removeAttribute("tabindex");
    } else {
      oppDisplayNameEl.classList.add("other-player-profile__display-name--editable");
      oppDisplayNameEl.setAttribute("role", "button");
      oppDisplayNameEl.tabIndex = 0;
    }
  }

  async function maybeCommitUsernameBlur(): Promise<void> {
    if (!profileUsernameEditing) return;
    const v = oppUsernameInput.value.trim();
    if (v === profileUsernameEditBaseline) {
      endUsernameEditVisual();
      return;
    }
    const ok =
      profileMessageKindOpen === "self"
        ? await commitSelfUsername()
        : await commitAdminUsername();
    if (ok) endUsernameEditVisual();
    else requestAnimationFrame(() => oppUsernameInput.focus());
  }

  /** Same length as two-line sample: THISISONETHISITHISISONETHISITHISISONETHISITHISISONETHISITHISISO */
  const PROFILE_DESC_MAX_CHARS =
    "THISISONETHISITHISISONETHISITHISISONETHISITHISISONETHISITHISISO".length;

  function normalizeProfileDescForSave(raw: string): string {
    let t = raw.replace(/\r\n|\r|\n/g, " ").replace(/\s+/g, " ").trim();
    if (t.length > PROFILE_DESC_MAX_CHARS) t = t.slice(0, PROFILE_DESC_MAX_CHARS);
    return t;
  }

  function placeCaretAtEnd(el: HTMLElement): void {
    const range = document.createRange();
    range.selectNodeContents(el);
    range.collapse(false);
    const sel = window.getSelection();
    if (!sel) return;
    sel.removeAllRanges();
    sel.addRange(range);
  }

  function syncDescEditLength(el: HTMLElement): void {
    const raw = el.textContent ?? "";
    const flat = raw.replace(/\r?\n/g, " ");
    if (flat.length > PROFILE_DESC_MAX_CHARS) {
      el.textContent = flat.slice(0, PROFILE_DESC_MAX_CHARS);
      placeCaretAtEnd(el);
    } else if (raw !== flat) {
      el.textContent = flat;
      placeCaretAtEnd(el);
    }
  }

  function clearProfileMessageNote(): void {
    oppProfileNote.hidden = true;
    oppProfileNote.textContent = "";
  }

  function cancelSelfProfileMessageEdit(): void {
    const el = profileMessageEditor;
    if (!el) return;
    if (profileDescEditBlurHandler) {
      el.removeEventListener("blur", profileDescEditBlurHandler);
      profileDescEditBlurHandler = null;
    }
    profileMessageEditor = null;
    if (profileMessageKindOpen === "self") {
      renderProfileMessageDisplay("self", profileMessageLastSaved);
    }
  }

  function renderProfileMessageDisplay(
    kind: "self" | "other",
    message: string
  ): void {
    oppProfileMessage.replaceChildren();
    const trimmed = message.trim();
    if (kind === "other") {
      const box = document.createElement("div");
      box.className = "other-player-profile__message-text";
      if (trimmed) {
        box.textContent = message;
      } else {
        const ph = document.createElement("span");
        ph.className = "other-player-profile__message-placeholder";
        ph.textContent = "No description yet.";
        box.appendChild(ph);
      }
      oppProfileMessage.appendChild(box);
      return;
    }
    const box = document.createElement("div");
    box.className =
      "other-player-profile__message-text other-player-profile__message-text--editable";
    box.tabIndex = 0;
    box.contentEditable = "false";
    box.setAttribute("role", "button");
    box.setAttribute(
      "aria-label",
      "Your profile description. Click to edit."
    );
    if (trimmed) {
      box.textContent = message;
    } else {
      const ph = document.createElement("span");
      ph.className = "other-player-profile__message-placeholder";
      ph.textContent = "No description yet.";
      box.appendChild(ph);
    }
    const beginDescEdit = (): void => {
      if (profileMessageKindOpen !== "self" || profileMessageEditor) return;
      clearProfileMessageNote();
      profileMessageEditor = box;
      box.contentEditable = "true";
      box.classList.add("other-player-profile__message-text--editing");
      box.setAttribute("role", "textbox");
      box.setAttribute("aria-multiline", "true");
      const seed = profileMessageLastSaved.replace(/\r?\n/g, " ");
      box.textContent = seed.slice(0, PROFILE_DESC_MAX_CHARS);
      box.focus();
      placeCaretAtEnd(box);
      profileDescEditBlurHandler = () => {
        void commitSelfProfileMessageEdit();
      };
      box.addEventListener("blur", profileDescEditBlurHandler);
      box.addEventListener("input", () => syncDescEditLength(box));
    };
    box.addEventListener("click", () => {
      if (box.contentEditable !== "true") beginDescEdit();
    });
    box.addEventListener("keydown", (e) => {
      if (box.contentEditable !== "true") {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          beginDescEdit();
        }
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        cancelSelfProfileMessageEdit();
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
      }
    });
    oppProfileMessage.appendChild(box);
  }

  function setProfileRoomsPanelOpen(open: boolean): void {
    oppProfileRoomsPanel.hidden = !open;
    oppProfileRoomsBtn.classList.toggle("is-active", open);
    oppProfileRoomsBtn.setAttribute("aria-expanded", open ? "true" : "false");
  }

  /**
   * Switches the profile bottom tab bar. Self: wardrobe/shop/rooms/achievements (cosmetics via
   * `wardrobeSetView`). Other: achievements and rooms are exclusive; the read-only preview doll
   * stays visible whenever it was mounted.
   */
  function setProfileTab(tab: "wardrobe" | "shop" | "rooms" | "achievements"): void {
    const prevTab = profileActiveTab;
    profileActiveTab = tab;
    const isSelf = profileMessageKindOpen === "self";
    oppWardrobeTabBtn.classList.toggle("is-active", tab === "wardrobe");
    oppShopTabBtn.classList.toggle("is-active", tab === "shop");
    oppAchievementsTabBtn.classList.toggle("is-active", tab === "achievements");
    oppAchievementsTabBtn.setAttribute(
      "aria-expanded",
      tab === "achievements" ? "true" : "false"
    );
    syncBarWindow();
    setProfileRoomsPanelOpen(tab === "rooms");
    oppAchievements.hidden = tab !== "achievements";
    const showSelfWardrobe = isSelf && (tab === "wardrobe" || tab === "shop");
    const showOtherWardrobe = !isSelf && otherProfileWardrobeMounted;
    // Self Wardrobe / Shop: the dialog is capped to the play area (below the top HUD) and scrolls
    // inside; the Wardrobe tab also widens to fit the character + Bag side by side.
    otherPlayerProfile.classList.toggle("is-self-wardrobe", showSelfWardrobe);
    otherPlayerProfile.classList.toggle("is-wardrobe-split", isSelf && tab === "wardrobe");
    oppProfileWardrobe.hidden = !(showSelfWardrobe || showOtherWardrobe);
    if (showSelfWardrobe && wardrobeSetView) {
      wardrobeSetView(tab === "shop" ? "shop" : "wardrobe");
    }
    if (isSelf && tab === "shop" && prevTab !== "shop") {
      opts?.onAchievementUiSignal?.("open_shop");
    }
  }

  function renderProfileRooms(
    kind: "self" | "other",
    rooms: Array<{
      id: string;
      displayName: string;
      isPublic?: boolean;
      playerCount?: number;
    }>
  ): void {
    oppProfileRooms.replaceChildren();
    setProfileRoomsPanelOpen(false);
    const showRoomsBtn = kind === "self" || rooms.length > 0;
    oppProfileRoomsBtn.hidden = !showRoomsBtn;
    if (!showRoomsBtn) return;
    const title = document.createElement("div");
    title.className = "other-player-profile__rooms-title";
    title.textContent = "Rooms";
    oppProfileRooms.appendChild(title);
    if (rooms.length === 0) {
      const empty = document.createElement("div");
      empty.className = "other-player-profile__rooms-empty";
      empty.textContent =
        kind === "self" ? "No rooms yet." : "No public rooms yet.";
      oppProfileRooms.appendChild(empty);
      return;
    }
    const list = document.createElement("div");
    list.className = "other-player-profile__rooms-list";
    for (const room of rooms) {
      const row = document.createElement("button");
      row.type = "button";
      row.className = "other-player-profile__room";
      const n = Math.max(0, Math.floor(room.playerCount ?? 0));
      const disp = room.displayName || `Room ${room.id.toUpperCase()}`;
      const pub = room.isPublic === true;
      row.setAttribute(
        "aria-label",
        `Join ${disp} - ${n} ${n === 1 ? "player" : "players"}${pub ? "" : ", private"}`
      );
      const name = document.createElement("span");
      name.className = "other-player-profile__room-name";
      name.textContent = disp;
      const meta = document.createElement("span");
      meta.className = "other-player-profile__room-meta";
      if (!pub) {
        const prv = document.createElement("span");
        prv.className = "other-player-profile__room-meta-private";
        prv.textContent = "Private · ";
        meta.appendChild(prv);
      }
      const countEl = document.createElement("span");
      countEl.className = "other-player-profile__room-meta-count";
      countEl.textContent = String(n);
      meta.appendChild(countEl);
      const iconWrap = document.createElement("span");
      iconWrap.className = "other-player-profile__room-meta-icon-wrap";
      iconWrap.setAttribute("aria-hidden", "true");
      iconWrap.innerHTML = nimiqIconifyMarkup("person-1", {
        class: "other-player-profile__room-meta-icon",
        width: 14,
        height: 14,
      });
      meta.appendChild(iconWrap);
      row.append(name, meta);
      row.addEventListener("click", () => {
        presentProfileRoomJoinConfirm({
          id: room.id,
          displayName: disp,
        });
      });
      list.appendChild(row);
    }
    oppProfileRooms.appendChild(list);
  }

  async function commitSelfProfileMessageEdit(): Promise<void> {
    const el = profileMessageEditor;
    if (!el || profileMessageKindOpen !== "self" || el.contentEditable !== "true")
      return;
    if (profileDescEditBlurHandler) {
      el.removeEventListener("blur", profileDescEditBlurHandler);
      profileDescEditBlurHandler = null;
    }
    const nextRaw = el.textContent ?? "";
    const next = normalizeProfileDescForSave(nextRaw);
    const prev = normalizeProfileDescForSave(profileMessageLastSaved);
    profileMessageEditor = null;
    el.contentEditable = "false";
    el.classList.remove("other-player-profile__message-text--editing");
    if (next === prev) {
      renderProfileMessageDisplay("self", profileMessageLastSaved);
      return;
    }
    const tok = opts?.getGameAuthToken?.() ?? null;
    if (!tok) {
      oppProfileNote.textContent = "Session missing. Rejoin from the lobby.";
      oppProfileNote.hidden = false;
      renderProfileMessageDisplay("self", profileMessageLastSaved);
      return;
    }
    try {
      const r = await fetch("/api/player-profile/message", {
        method: "PUT",
        headers: {
          authorization: `Bearer ${tok}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ message: next }),
      });
      const j = (await r.json().catch(() => ({}))) as {
        message?: string;
        error?: string;
      };
      if (!r.ok) {
        oppProfileNote.textContent =
          j.error === "unauthorized"
            ? "Session expired. Rejoin from the lobby."
            : "Could not save.";
        oppProfileNote.hidden = false;
        renderProfileMessageDisplay("self", profileMessageLastSaved);
        return;
      }
      profileMessageLastSaved = String(j.message ?? "");
      clearProfileMessageNote();
      renderProfileMessageDisplay("self", profileMessageLastSaved);
      patchProfileViewCache("self", walletKeyForProfile(brandLinksPlayerAddress), {
        message: profileMessageLastSaved,
      });
    } catch {
      oppProfileNote.textContent = "Network error.";
      oppProfileNote.hidden = false;
      renderProfileMessageDisplay("self", profileMessageLastSaved);
    }
  }

  async function commitSelfUsername(): Promise<boolean> {
    if (profileMessageKindOpen !== "self") return false;
    clearProfileMessageNote();
    const tok = opts?.getGameAuthToken?.() ?? null;
    if (!tok) {
      oppProfileNote.textContent = "Session missing.";
      oppProfileNote.hidden = false;
      return false;
    }
    const raw = oppUsernameInput.value.trim();
    try {
      const r = await fetch("/api/player-profile/username", {
        method: "PUT",
        headers: {
          authorization: `Bearer ${tok}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ username: raw }),
      });
      const j = (await r.json().catch(() => ({}))) as {
        error?: string;
        usernameLockedUntil?: number;
        effectiveDisplayName?: string;
        customUsername?: string;
      };
      if (!r.ok) {
        const map: Record<string, string> = {
          username_cooldown: "Wait 24h.",
          username_taken: "Taken.",
          invalid_username: "Invalid.",
          username_profanity: "Not allowed.",
          username_restricted: "Reserved.",
          username_set_banned: "Blocked.",
          username_self_service_disabled: "Admins only.",
        };
        oppProfileNote.textContent = map[j.error ?? ""] ?? "Error.";
        oppProfileNote.hidden = false;
        return false;
      }
      if (typeof j.usernameLockedUntil === "number") {
        oppUsernameInput.dataset.lockedUntil = String(j.usernameLockedUntil);
      }
      profileUsernameSavedCustom = String(j.customUsername ?? "").trim();
      if (typeof j.effectiveDisplayName === "string") {
        oppDisplayNameEl.textContent = j.effectiveDisplayName.trim();
        playerBarDisplayName = j.effectiveDisplayName.trim();
        syncTopBarPlayerIdentity();
      }
      const compact = profileOpenCompact;
      if (compact) {
        oppWalletShortEl.textContent = walletDisplayName(compact);
        oppCopyAddressBtn.hidden = false;
      }
      const until = Number(oppUsernameInput.dataset.lockedUntil);
      oppUsernameInput.readOnly =
        Number.isFinite(until) && until > Date.now();
      updateProfileNameHitInteractivity("self");
      patchProfileViewCache("self", walletKeyForProfile(brandLinksPlayerAddress), {
        customUsername: profileUsernameSavedCustom,
        effectiveDisplayName:
          typeof j.effectiveDisplayName === "string"
            ? j.effectiveDisplayName.trim()
            : oppDisplayNameEl.textContent.trim(),
        usernameLockedUntil:
          typeof j.usernameLockedUntil === "number" ? j.usernameLockedUntil : null,
      });
      return true;
    } catch {
      oppProfileNote.textContent = "Network.";
      oppProfileNote.hidden = false;
      return false;
    }
  }

  async function commitAdminUsername(): Promise<boolean> {
    if (profileMessageKindOpen !== "other" || opts?.isGameAdmin?.() !== true) {
      return false;
    }
    const raw = oppUsernameInput.value.trim();
    const ok = await adminModerationPost("set_username", { username: raw });
    if (ok) {
      profileUsernameSavedCustom = raw;
    }
    return ok;
  }

  oppDisplayNameEl.addEventListener("click", (e) => {
    // Dev affordance previously on the (now removed) identicon: shift-click your own name
    // toggles the debug panel.
    if (profileMessageKindOpen === "self" && (e as MouseEvent).shiftKey) {
      e.preventDefault();
      applyDebugPanelVisible(!debugPanelVisible);
      return;
    }
    const adminOther =
      profileMessageKindOpen === "other" && opts?.isGameAdmin?.() === true;
    if (profileMessageKindOpen !== "self" && !adminOther) return;
    if (profileMessageKindOpen === "self" && oppUsernameInput.readOnly) return;
    beginUsernameEdit();
  });
  oppDisplayNameEl.addEventListener("keydown", (e) => {
    const adminOther =
      profileMessageKindOpen === "other" && opts?.isGameAdmin?.() === true;
    if (profileMessageKindOpen !== "self" && !adminOther) return;
    if (profileMessageKindOpen === "self" && oppUsernameInput.readOnly) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      beginUsernameEdit();
    }
  });
  oppUsernameInput.addEventListener("blur", () => {
    void maybeCommitUsernameBlur();
  });
  oppUsernameInput.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    if (!profileUsernameEditing) return;
    e.preventDefault();
    void (async () => {
      const ok =
        profileMessageKindOpen === "self"
          ? await commitSelfUsername()
          : await commitAdminUsername();
      if (ok) endUsernameEditVisual();
    })();
  });
  oppUsernameCommitBtn.addEventListener("mousedown", (e) => {
    e.preventDefault();
  });
  oppUsernameCommitBtn.addEventListener("click", (e) => {
    e.preventDefault();
    void (async () => {
      const ok =
        profileMessageKindOpen === "self"
          ? await commitSelfUsername()
          : await commitAdminUsername();
      if (ok) endUsernameEditVisual();
    })();
  });

  /** Set after `createPlayerMenu`; used to float the menu above the profile sheet. */
  let playerMenuLayer: ReturnType<typeof createPlayerMenu> | null = null;

  function playerMenuHitTest(clientX: number, clientY: number): boolean {
    const root = playerMenuLayer?.root;
    if (!root || root.hidden) return false;
    const rect = root.getBoundingClientRect();
    return (
      clientX >= rect.left &&
      clientX <= rect.right &&
      clientY >= rect.top &&
      clientY <= rect.bottom
    );
  }

  function syncSelfProfileOpenHudClass(): void {
    const selfProfileOpen =
      !otherPlayerProfile.hidden && profileMessageKindOpen === "self";
    ui.classList.toggle("hud--self-profile-open", selfProfileOpen);
    const menu = playerMenuLayer;
    if (!menu) return;
    const root = menu.root;
    if (selfProfileOpen) {
      if (root.parentElement !== letter) {
        root.classList.add("player-menu--elevated");
        letter.appendChild(root);
      }
      return;
    }
    if (root.parentElement === letter) {
      root.classList.remove("player-menu--elevated");
      ui.appendChild(root);
    }
  }

  function closeOtherPlayerProfile(fromHistory = false): void {
    if (!fromHistory && opts?.overlayBack?.isOpen("profile")) {
      opts.overlayBack.dismiss("profile");
    }
    windowClosed("profile");
    hideProfileRoomJoinConfirm();
    setProfileNimiqPayTipVisible(false);
    setProfileAliasTipVisible(false);
    detachProfileEscape();
    const wasSelf = profileMessageKindOpen === "self";
    profileOpenCompact = "";
    profileMessageKindOpen = null;
    wardrobeRevertAllPreview?.();
    wardrobeRevertAllPreview = null;
    if (wasSelf && selfWardrobeMount) {
      selfWardrobeMount.disposePreviewCanvas();
      wardrobeSetView = null;
      oppProfileWardrobe.hidden = true;
    } else {
      wardrobeDisposePreview?.();
      wardrobeDisposePreview = null;
      wardrobeSetView = null;
      oppProfileWardrobe.replaceChildren();
    }
    cosmeticHandlers.onRevertAllPreview?.();
    if (profileMessageEditor && profileDescEditBlurHandler) {
      profileMessageEditor.removeEventListener("blur", profileDescEditBlurHandler);
    }
    profileDescEditBlurHandler = null;
    profileMessageEditor = null;
    oppProfileMessage.replaceChildren();
    oppProfileRooms.replaceChildren();
    setProfileRoomsPanelOpen(false);
    oppProfileRoomsBtn.hidden = true;
    oppAchievements.replaceChildren();
    oppAchievements.hidden = true;
    oppAchievementsTabBtn.hidden = true;
    oppAchievementsTabBtn.classList.remove("is-active");
    oppAchievementsTabBtn.setAttribute("aria-expanded", "false");
    oppTabBar.classList.remove("other-player-profile__tabbar--other");
    otherProfileWardrobeMounted = false;
    oppProfileWardrobe.hidden = true;
    clearProfileMessageNote();
    oppSendNim.hidden = true;
    oppSendNim.textContent = "Send NIM";
    endUsernameEditVisual();
    oppDisplayNameEl.textContent = "";
    oppAliasTip.textContent = "";
    oppAliasHost.hidden = true;
    oppWalletShortEl.textContent = "";
    oppCopyAddressBtn.hidden = true;
    profileUsernameSavedCustom = "";
    oppUsernameInput.value = "";
    oppUsernameInput.readOnly = false;
    oppAdminRow.hidden = true;
    oppAdminActions.replaceChildren();
    oppChallengeBtn.hidden = true;
    otherPlayerProfile.hidden = true;
    otherPlayerProfile.setAttribute("aria-hidden", "true");
    oppIdent.hidden = true;
    oppIdent.removeAttribute("src");
    delete oppIdent.dataset.address;
    oppNimiqPayHost.hidden = true;
    delete oppCopyAddressBtn.dataset.fullAddress;
    oppCopyAddressBtn.removeAttribute("title");
    syncSelfProfileOpenHudClass();
  }

  function resetOtherPlayerContextMenuVisual(): void {
    otherPlayerCtx.hidden = true;
    otherPlayerCtxMulti.replaceChildren();
    otherPlayerCtxMulti.hidden = true;
    otherPlayerCtxSingle.hidden = false;
    otherPlayerCtxBody.replaceChildren();
    otherPlayerCtxHeader.hidden = true;
    otherPlayerCtxHeaderTitle.textContent = "";
    otherPlayerCtxIdent.hidden = true;
    otherPlayerCtxIdent.removeAttribute("src");
    delete otherPlayerCtxIdent.dataset.address;
    otherPlayerCtxTarget = null;
    otherPlayerCtxModel = null;
    otherPlayerCtxPanelId = "root";
  }

  function closeOtherPlayerContextMenu(): void {
    worldCtx.closeIfActiveOwnedElement(otherPlayerCtx);
  }

  function closeOtherPlayerUiOverlays(): void {
    closeOtherPlayerProfile();
    worldCtx.close();
  }

  async function loadCtxIdenticon(
    img: HTMLImageElement,
    compact: string
  ): Promise<void> {
    const key = compact.replace(/\s+/g, "").trim().toUpperCase();
    if (!key) return;
    if (img.dataset.address === key && img.src) return;
    img.hidden = false;
    img.removeAttribute("src");
    img.dataset.address = key;
    try {
      const { identiconDataUrl } = await import("../game/identiconTexture.js");
      const url = await identiconDataUrl(key);
      if (img.dataset.address !== key) return;
      img.src = url;
    } catch {
      if (img.dataset.address === key) {
        img.hidden = true;
      }
    }
  }

  function rebuildOtherPlayerCtxModel(): void {
    const t = otherPlayerCtxTarget;
    if (!t) {
      otherPlayerCtxModel = null;
      return;
    }
    const username = t.displayName.trim() || walletDisplayName(t.address);
    // Issue 02 wires admin Freeze nest; until then omit Administrative for all viewers.
    const viewerIsGameAdmin =
      otherPlayerFreezeHandler != null && opts?.isGameAdmin?.() === true;
    otherPlayerCtxModel = buildOtherPlayerMenuModel({
      username,
      challengeOpen: t.challengeOpen,
      tagCallOpen: t.tagCallOpen,
      viewerIsGameAdmin,
      targetIsGameAdmin: t.targetIsGameAdmin,
      targetFrozen: t.targetFrozen,
      games: otherPlayerGames,
      ...(!buildQuickGuestMode && !t.address.startsWith("guest:") && !t.address.includes("FAKENPC") && { social: worldFeatures }),
    });
  }

  function activateOtherPlayerMenuRow(row: OtherPlayerMenuRow): void {
    const t = otherPlayerCtxTarget;
    if (!t) return;
    if (row.disabled) return;
    if (row.kind === "drill" && row.drillTo) {
      otherPlayerCtxPanelId = row.drillTo;
      renderOtherPlayerCtxPanel();
      return;
    }
    const addr = t.address;
    const disp = t.displayName;
    switch (row.id) {
      case "viewProfile":
        closeOtherPlayerContextMenu();
        if (addr) {
          opts?.onAchievementUiSignal?.("view_other_profile", {
            profileAddress: addr,
          });
          void showPlayerProfileView(addr, disp, "other");
        }
        break;
      case "friends":
      case "homes":
        closeOtherPlayerContextMenu();
        if (addr) worldPanelHandler(row.id, addr);
        break;
      case "whisper":
        closeOtherPlayerContextMenu();
        if (addr) beginWhisperTo(addr, disp);
        break;
      case "accept1v1":
        closeOtherPlayerContextMenu();
        if (addr) otherPlayerAcceptChallengeHandler?.(addr);
        break;
      case "joinMosquitoTag":
        closeOtherPlayerContextMenu();
        otherPlayerJoinTagHandler?.();
        break;
      case "playGame":
        closeOtherPlayerContextMenu();
        if (addr && row.gameId) otherPlayerPlayGameHandler?.(row.gameId, addr);
        break;
      case "freeze": {
        const freeze = !t.targetFrozen;
        closeOtherPlayerContextMenu();
        if (addr) otherPlayerFreezeHandler?.(addr, freeze);
        break;
      }
      default:
        break;
    }
  }

  function renderOtherPlayerCtxPanel(): void {
    const model = otherPlayerCtxModel;
    const panel = model?.panels[otherPlayerCtxPanelId];
    otherPlayerCtxBody.replaceChildren();
    if (!panel) return;

    const isRoot = panel.id === "root";
    otherPlayerCtxHeader.hidden = isRoot;
    otherPlayerCtxHeaderTitle.textContent = panel.title ?? "";

    for (const row of panel.rows) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "other-player-ctx__item";
      btn.setAttribute("role", "menuitem");
      btn.disabled = row.disabled === true;
      if (row.kind === "drill") {
        btn.classList.add("other-player-ctx__item--submenu-trigger");
      }
      if (row.id === "accept1v1") {
        btn.classList.add("other-player-ctx__item--accept-1v1");
      }
      if (row.id === "joinMosquitoTag") {
        btn.classList.add("other-player-ctx__item--join-tag");
      }
      if (row.showIdenticon && otherPlayerCtxTarget) {
        btn.classList.add("other-player-ctx__item--row");
        const label = document.createElement("span");
        label.className = "other-player-ctx__view-label";
        label.textContent = row.label;
        const col = document.createElement("div");
        col.className = "other-player-ctx__view-col";
        col.appendChild(label);
        if (otherPlayerCtxIdent.parentElement) {
          otherPlayerCtxIdent.remove();
        }
        btn.append(otherPlayerCtxIdent, col);
        void loadCtxIdenticon(otherPlayerCtxIdent, otherPlayerCtxTarget.address);
      } else if (row.kind === "drill") {
        btn.textContent = "";
        btn.appendChild(document.createTextNode(row.label));
        const chevron = document.createElement("span");
        chevron.className = "other-player-ctx__submenu-chevron";
        chevron.setAttribute("aria-hidden", "true");
        chevron.textContent = "›";
        btn.appendChild(chevron);
      } else {
        btn.textContent = row.label;
      }
      btn.addEventListener("click", () => activateOtherPlayerMenuRow(row));
      otherPlayerCtxBody.appendChild(btn);
    }
  }

  function setSingleCtxTarget(
    address: string,
    displayName: string,
    challengeOpen = false,
    extras?: {
      targetIsGameAdmin?: boolean;
      targetFrozen?: boolean;
      tagCallOpen?: boolean;
    }
  ): void {
    const compact = address.replace(/\s+/g, "").trim();
    otherPlayerCtxTarget = {
      address: compact,
      displayName,
      challengeOpen,
      tagCallOpen: extras?.tagCallOpen === true,
      targetIsGameAdmin: extras?.targetIsGameAdmin === true,
      targetFrozen: extras?.targetFrozen === true,
    };
    otherPlayerCtxPanelId = "root";
    rebuildOtherPlayerCtxModel();
    renderOtherPlayerCtxPanel();
  }

  function openOtherPlayerMultiPicker(
    targets: Array<{
      address: string;
      displayName: string;
      challengeOpen?: boolean;
      tagCallOpen?: boolean;
      targetIsGameAdmin?: boolean;
      targetFrozen?: boolean;
    }>,
    emote?: { onEmote: () => void }
  ): void {
    otherPlayerCtxMulti.replaceChildren();
    if (emote) {
      otherPlayerCtxMulti.setAttribute(
        "aria-label",
        "Emote and nearby players"
      );
      const emoteBtn = document.createElement("button");
      emoteBtn.type = "button";
      emoteBtn.className =
        "other-player-ctx__pick other-player-ctx__pick--emote";
      emoteBtn.setAttribute("role", "menuitem");
      emoteBtn.textContent = "Emote";
      emoteBtn.addEventListener("click", () => {
        closeOtherPlayerContextMenu();
        emote.onEmote();
      });
      otherPlayerCtxMulti.appendChild(emoteBtn);
    } else {
      otherPlayerCtxMulti.setAttribute("aria-label", "Players here");
    }
    for (const t of targets) {
      const row = document.createElement("button");
      row.type = "button";
      row.className = "other-player-ctx__pick";
      row.setAttribute("role", "menuitem");
      const compact = t.address.replace(/\s+/g, "").trim();
      const label = t.displayName.trim() || walletDisplayName(compact);
      const img = document.createElement("img");
      img.className = "other-player-ctx__ident";
      img.alt = "";
      img.width = 22;
      img.height = 22;
      const sp = document.createElement("span");
      sp.className = "other-player-ctx__pick-label";
      sp.textContent = label;
      row.append(img, sp);
      void loadCtxIdenticon(img, compact);
      row.addEventListener("click", () => {
        otherPlayerCtxMulti.hidden = true;
        otherPlayerCtxSingle.hidden = false;
        setSingleCtxTarget(t.address, t.displayName, t.challengeOpen ?? false, {
          targetIsGameAdmin: t.targetIsGameAdmin,
          targetFrozen: t.targetFrozen,
          tagCallOpen: t.tagCallOpen,
        });
      });
      otherPlayerCtxMulti.appendChild(row);
    }
    otherPlayerCtxMulti.hidden = false;
    otherPlayerCtxSingle.hidden = true;
  }

  otherPlayerCtxBackBtn.addEventListener("click", () => {
    if (otherPlayerCtxPanelId === "administrative") {
      otherPlayerCtxPanelId = "more";
    } else if (otherPlayerCtxPanelId === "more") {
      otherPlayerCtxPanelId = "actions";
    } else if (otherPlayerCtxPanelId === "actions") {
      otherPlayerCtxPanelId = "root";
    } else {
      return;
    }
    renderOtherPlayerCtxPanel();
  });

  // worldcup: accept the target's open 1v1 Challenge (wired via showOtherPlayerContextMenu).

  let profileEscapeHandler: ((e: KeyboardEvent) => void) | null = null;

  /** One dismiss layer for Escape and hardware back (deepest first). Return true if handled in-place. */
  function handleProfileDismissLayer(): boolean {
    if (!profileRoomConfirm.hidden && profileRoomJoinPending) {
      hideProfileRoomJoinConfirm();
      return true;
    }
    if (profileMessageEditor) {
      cancelSelfProfileMessageEdit();
      return true;
    }
    if (profileUsernameEditing) {
      oppUsernameInput.value = profileUsernameEditBaseline;
      endUsernameEditVisual();
      return true;
    }
    return false;
  }

  function detachProfileEscape(): void {
    if (!profileEscapeHandler) return;
    window.removeEventListener("keydown", profileEscapeHandler);
    profileEscapeHandler = null;
  }
  function attachProfileEscape(): void {
    if (profileEscapeHandler) return;
    profileEscapeHandler = (e: KeyboardEvent): void => {
      if (e.key !== "Escape") return;
      if (handleProfileDismissLayer()) {
        e.preventDefault();
        return;
      }
      closeOtherPlayerProfile();
    };
    window.addEventListener("keydown", profileEscapeHandler);
  }

  function walletKeyForProfile(a: string): string {
    return a.replace(/\s+/g, "").trim().toUpperCase();
  }

  /** Paint the profile flag chip for the open card (editable for self, read-only for others). */
  function renderProfileFlag(kind: "self" | "other", code: string | null): void {
    if (!opts?.flagEmojiFor) {
      oppFlagBtn.hidden = true;
      return;
    }
    const img = code ? createFlagImg(code) : null;
    const labels = profileFlagChipLabels(kind, code ? countryName(code) : null);
    if (kind === "self") {
      oppFlagBtn.hidden = false;
      oppFlagBtn.disabled = false;
      oppFlagBtn.replaceChildren(img ?? document.createTextNode("🏳️"));
      oppFlagBtn.classList.toggle("other-player-profile__flag--empty", !img);
    } else {
      oppFlagBtn.hidden = !img;
      oppFlagBtn.disabled = true;
      oppFlagBtn.replaceChildren(...(img ? [img] : []));
      oppFlagBtn.classList.remove("other-player-profile__flag--empty");
    }
    if (labels) {
      oppFlagBtn.title = labels.title;
      oppFlagBtn.setAttribute("aria-label", labels.ariaLabel);
    } else {
      oppFlagBtn.removeAttribute("title");
      oppFlagBtn.removeAttribute("aria-label");
    }
  }

  // Populates the Achievements tab content (points + recent highlights). Visibility is owned by the
  // bottom tab bar (setProfileTab / the achievements tab toggle), not by this renderer.
  function renderProfileAchievements(
    kind: "self" | "other",
    points: number,
    highlights: Array<{ title: string; points: number }>,
    level?: number,
    dailyEarn?: ProfileFetchPayload["dailyEarnAllowance"]
  ): void {
    oppAchievements.replaceChildren();
    const head = document.createElement("p");
    head.className = "other-player-profile__achievements-head";
    const lv =
      typeof level === "number" && Number.isFinite(level) && level >= 1
        ? Math.floor(level)
        : Math.floor(Math.max(0, points) / 100) + 1;
    head.textContent =
      points === 1
        ? t("dailyEarn.profileLevel", { level: lv, points })
        : t("dailyEarn.profileLevelPlural", { level: lv, points });
    oppAchievements.appendChild(head);
    if (kind === "self" && dailyEarn) {
      const wrap = document.createElement("div");
      wrap.className = "other-player-profile__earn-allowance";
      const label = document.createElement("p");
      label.className = "other-player-profile__earn-allowance-label";
      if (dailyEarn.uncapped) {
        label.textContent = t("dailyEarn.uncapped");
        wrap.appendChild(label);
      } else {
        const remaining = String(dailyEarn.remainingNim ?? "0");
        const ceiling = String(dailyEarn.ceilingNim ?? "0");
        label.textContent = t("dailyEarn.remainingToday", {
          remaining,
          ceiling,
        });
        wrap.appendChild(label);
        const track = document.createElement("div");
        track.className = "other-player-profile__earn-allowance-track";
        track.setAttribute("role", "progressbar");
        const remN = Number(remaining);
        const ceilN = Number(ceiling);
        const pct =
          Number.isFinite(remN) && Number.isFinite(ceilN) && ceilN > 0
            ? Math.max(0, Math.min(100, (remN / ceilN) * 100))
            : 0;
        track.setAttribute("aria-valuenow", String(Math.round(pct)));
        track.setAttribute("aria-valuemin", "0");
        track.setAttribute("aria-valuemax", "100");
        track.setAttribute(
          "aria-label",
          t("dailyEarn.ariaRemaining", { remaining, ceiling })
        );
        const fill = document.createElement("div");
        fill.className = "other-player-profile__earn-allowance-fill";
        fill.style.width = `${pct}%`;
        track.appendChild(fill);
        wrap.appendChild(track);
      }
      oppAchievements.appendChild(wrap);
    }
    const recent = highlights.slice(0, 3);
    if (recent.length > 0) {
      const list = document.createElement("div");
      list.className = "other-player-profile__achievements-list";
      list.setAttribute("role", "list");
      list.setAttribute("aria-label", "Recent achievements");
      for (const h of recent) {
        const row = document.createElement("div");
        row.className = "other-player-profile__achievement-row";
        row.setAttribute("role", "listitem");
        const card = document.createElement("div");
        card.className = "other-player-profile__achievement-card";
        const title = document.createElement("span");
        title.className = "other-player-profile__achievement-title";
        title.textContent = h.title;
        const pts = document.createElement("span");
        pts.className = "other-player-profile__achievement-points";
        pts.textContent = `+${h.points} AP`;
        card.append(title, pts);
        row.appendChild(card);
        list.appendChild(row);
      }
      oppAchievements.appendChild(list);
    } else {
      const empty = document.createElement("p");
      empty.className = "other-player-profile__achievements-empty";
      empty.textContent =
        kind === "self"
          ? "No achievements unlocked yet - start exploring!"
          : "No achievements unlocked yet.";
      oppAchievements.appendChild(empty);
    }
    if (kind === "self") {
      const viewAll = document.createElement("button");
      viewAll.type = "button";
      viewAll.className = "other-player-profile__achievements-view-all";
      viewAll.textContent = "View All Achievements";
      viewAll.addEventListener("click", () => {
        achievementPanel.open();
      });
      oppAchievements.appendChild(viewAll);
    }
  }

  function profileViewCacheKey(kind: "self" | "other", compact: string): string {
    return `${kind}:${compact}`;
  }

  function profilePayloadFingerprint(j: ProfileFetchPayload): string {
    return JSON.stringify(j);
  }

  function syncSelfWardrobeCacheFromMount(): void {
    if (!selfWardrobeMount) return;
    cachedSelfWardrobe = selfWardrobeMount.getData();
  }

  function tearDownSelfWardrobeMount(): void {
    if (!selfWardrobeMount) return;
    selfWardrobeMount.disposePreviewCanvas();
    selfWardrobeMount = null;
    oppProfileWardrobe.replaceChildren();
    oppBagWindow.replaceChildren();
  }

  function wireSelfWardrobeHandlers(mounted: SelfWardrobeMount): void {
    wardrobeRevertAllPreview = () => mounted.revertAllPreview();
    wardrobeSetView = (next) => mounted.setView(next);
    wardrobeDisposePreview = null;
  }

  function invalidateProfileViewCache(compact: string): void {
    profileViewCache.delete(profileViewCacheKey("self", compact));
    profileViewCache.delete(profileViewCacheKey("other", compact));
  }

  function patchProfileViewCache(
    kind: "self" | "other",
    compact: string,
    patch: Partial<ProfileFetchPayload>
  ): void {
    const key = profileViewCacheKey(kind, compact);
    const entry = profileViewCache.get(key);
    if (!entry) return;
    entry.payload = { ...entry.payload, ...patch };
    entry.fingerprint = profilePayloadFingerprint(entry.payload);
  }

  async function attachSelfWardrobePanel(
    openFor: string,
    tab: typeof profileActiveTab
  ): Promise<void> {
    if (
      selfWardrobeMount?.address === openFor &&
      oppProfileWardrobe.firstElementChild != null
    ) {
      wireSelfWardrobeHandlers(selfWardrobeMount);
      oppProfileWardrobe.hidden = false;
      if (!selfWardrobeMount.getData()) {
        void selfWardrobeMount.refresh().then(syncSelfWardrobeCacheFromMount);
      }
      setProfileTab(tab === "rooms" ? "rooms" : tab);
      return;
    }
    tearDownSelfWardrobeMount();
    oppProfileWardrobe.hidden = false;
    const { mountWardrobePanel } = await import("../cosmetics/wardrobePanel.js");
    const mounted = mountWardrobePanel(oppProfileWardrobe, openFor, {
      hideTabs: true,
      bagHost: oppBagWindow,
      initialData: cachedSelfWardrobe ?? undefined,
      onLoadoutChanged: () => {
        cosmeticHandlers.onLoadoutChanged?.();
        void mounted.refresh({ force: true }).then(syncSelfWardrobeCacheFromMount);
      },
      onPreviewSlot: (slot, presetId) =>
        cosmeticHandlers.onPreviewSlot?.(slot, presetId),
      onPreviewCanvas: (canvas, wallet) =>
        cosmeticHandlers.onPreviewCanvas?.(canvas, wallet),
      onPreviewCosmeticsChange: (presets) =>
        cosmeticHandlers.onPreviewCosmeticsChange?.(presets),
      onVisitCosmeticShop: () => {
        closeOtherPlayerProfile();
        cosmeticHandlers.onVisitCosmeticShop?.();
      },
      onOpenAchievements: () => setProfileTab("achievements"),
    });
    selfWardrobeMount = { address: openFor, ...mounted };
    wireSelfWardrobeHandlers(selfWardrobeMount);
    void mounted.refresh().then(syncSelfWardrobeCacheFromMount);
    setProfileTab(tab === "rooms" ? "rooms" : tab);
  }

  async function applyProfilePayloadFromFetch(
    openFor: string,
    compact: string,
    kind: "self" | "other",
    j: ProfileFetchPayload,
    tabAfter: typeof profileActiveTab
  ): Promise<void> {
    if (typeof j.effectiveDisplayName === "string" && j.effectiveDisplayName.trim()) {
      oppDisplayNameEl.textContent = j.effectiveDisplayName.trim();
    }
    const aliases = Array.isArray(j.recentAliases)
      ? j.recentAliases.map((x) => String(x).trim()).filter(Boolean)
      : [];
    oppAliasTip.textContent =
      aliases.length > 0 ? `Previously known as\n${aliases.join("\n")}` : "";
    oppAliasHost.hidden = aliases.length === 0;
    const profileCountry =
      typeof j.country === "string" && j.country.trim()
        ? j.country.trim().toUpperCase()
        : null;
    if (kind === "self") selfCountryCode = profileCountry;
    renderProfileFlag(kind, profileCountry);
    const adminOther = kind === "other" && opts?.isGameAdmin?.() === true;
    const canChallenge =
      kind === "other" && j.viewerCanOpenMiningChallenge === true;
    oppAdminRow.hidden = !adminOther && !canChallenge;
    oppAdminActions.hidden = !adminOther;
    oppChallengeBtn.hidden = adminOther || !canChallenge;
    if (adminOther) {
      const banned = j.subjectUsernameBanned === true;
      const muted = j.subjectChannelMuted === true;
      const miningBanned = j.subjectMiningBanned === true;
      syncAdminActions(banned, muted, miningBanned);
    } else {
      oppAdminActions.replaceChildren();
    }
    profileUsernameSavedCustom = j.customUsername?.trim() ?? "";
    const hasCustom = Boolean(profileUsernameSavedCustom);
    if (compact) {
      oppWalletShortEl.textContent = walletDisplayName(compact);
      oppCopyAddressBtn.hidden = false;
    }
    if (kind === "self") {
      oppUsernameInput.value = profileUsernameSavedCustom;
      const bannedSelf = j.usernameSetBanned === true;
      const until = j.usernameLockedUntil ?? 0;
      const allowByPolicy =
        j.usernameSelfServiceEnabled === true ||
        opts?.isGameAdmin?.() === true ||
        !hasCustom;
      oppUsernameInput.readOnly =
        !allowByPolicy ||
        bannedSelf ||
        (typeof until === "number" && until > Date.now());
      if (typeof until === "number" && until > 0) {
        oppUsernameInput.dataset.lockedUntil = String(until);
      } else {
        delete oppUsernameInput.dataset.lockedUntil;
      }
      updateProfileNameHitInteractivity("self");
      opts?.onSelfProfileFlags?.({ miningBanned: j.miningBanned === true });
    } else {
      oppUsernameInput.value = "";
      oppUsernameInput.readOnly = false;
      updateProfileNameHitInteractivity("other");
    }
    const msg = typeof j.message === "string" ? j.message : "";
    profileMessageLastSaved = msg;
    renderProfileMessageDisplay(kind, msg);
    const achPoints =
      typeof j.achievementPoints === "number" && Number.isFinite(j.achievementPoints)
        ? Math.max(0, Math.floor(j.achievementPoints))
        : 0;
    const achLevel =
      typeof j.playerLevel === "number" && Number.isFinite(j.playerLevel)
        ? Math.max(1, Math.floor(j.playerLevel))
        : undefined;
    const achHighlights = Array.isArray(j.achievementHighlights)
      ? j.achievementHighlights
          .map((h) => ({
            title: String(h.title ?? "").trim(),
            points:
              typeof h.points === "number" && Number.isFinite(h.points)
                ? Math.max(0, Math.floor(h.points))
                : 0,
          }))
          .filter((h) => h.title)
      : [];
    renderProfileAchievements(
      kind,
      achPoints,
      achHighlights,
      achLevel,
      kind === "self" ? j.dailyEarnAllowance : undefined
    );
    const rooms = Array.isArray(j.rooms)
      ? j.rooms
          .map((room) => {
            const id = String(room.id ?? "").trim();
            const displayName = String(room.displayName ?? "").trim();
            const rawPub = room.isPublic;
            const isPublicKnown = typeof rawPub === "boolean";
            const isPublic = isPublicKnown
              ? rawPub
              : kind === "self" || adminOther
                ? true
                : false;
            const playerCount =
              typeof room.playerCount === "number" &&
              Number.isFinite(room.playerCount)
                ? Math.max(0, Math.floor(room.playerCount))
                : 0;
            return { id, displayName, isPublic, playerCount };
          })
          .filter((room) => room.id)
          .filter((room) => {
            if (kind === "self" || adminOther) return true;
            return room.isPublic === true;
          })
      : [];
    rooms.sort(
      (a, b) =>
        b.playerCount - a.playerCount ||
        a.displayName.localeCompare(b.displayName) ||
        a.id.localeCompare(b.id)
    );
    renderProfileRooms(kind, rooms.slice(0, 10));
    if (kind === "self") {
      await attachSelfWardrobePanel(openFor, tabAfter);
      return;
    }
    tearDownSelfWardrobeMount();
    otherProfileWardrobeMounted = false;
    const loadout = j.cosmeticLoadout;
    const deployables = j.cosmeticDeployables ?? [];
    if (loadout || deployables.length > 0) {
      const { mountWardrobeReadOnly } = await import("../cosmetics/wardrobePanel.js");
      oppProfileWardrobe.replaceChildren();
      const readonlyMounted = mountWardrobeReadOnly(
        oppProfileWardrobe,
        openFor,
        {
          aura: loadout?.aura ?? null,
          nameplate: loadout?.nameplate ?? null,
          chatBubble: loadout?.chatBubble ?? null,
          trail: loadout?.trail ?? null,
        },
        deployables,
        {
          onPreviewCanvas: (canvas, wallet) =>
            cosmeticHandlers.onPreviewCanvas?.(canvas, wallet),
          onPreviewCosmeticsChange: (presets) =>
            cosmeticHandlers.onPreviewCosmeticsChange?.(presets),
        }
      );
      wardrobeDisposePreview = () => readonlyMounted.disposePreviewCanvas();
      otherProfileWardrobeMounted = true;
    } else {
      oppProfileWardrobe.replaceChildren();
    }
    if (oppProfileRoomsBtn.hidden && profileActiveTab === "rooms") {
      profileActiveTab = "achievements";
    }
    setProfileTab(profileActiveTab);
  }

  async function showPlayerProfileView(
    address: string,
    _displayName: string,
    kind: "self" | "other",
    initialTab?: typeof profileActiveTab
  ): Promise<void> {
    const compact = walletKeyForProfile(address);
    if (!compact) return;
    void import("../game/identiconTexture.js").then(({ warmIdenticonCache }) =>
      warmIdenticonCache(compact)
    );
    const openFor = compact;
    const cacheKey = profileViewCacheKey(kind, compact);
    const cachedEntry = profileViewCache.get(cacheKey);

    profileOpenCompact = compact;
    profileMessageKindOpen = kind;
    otherProfileWardrobeMounted = false;
    clearProfileMessageNote();
    setProfileNimiqPayTipVisible(false);
    setProfileAliasTipVisible(false);
    endUsernameEditVisual();
    wardrobeSetView = null;
    if (kind === "other") profileActiveTab = "rooms";
    else if (initialTab !== undefined) profileActiveTab = initialTab;
    else if (!cachedEntry) profileActiveTab = "wardrobe";
    oppTabBar.classList.toggle("other-player-profile__tabbar--other", kind === "other");
    oppWardrobeTabBtn.hidden = kind !== "self";
    oppShopTabBtn.hidden = kind !== "self";
    oppWardrobeTabBtn.classList.toggle(
      "is-active",
      kind === "self" && profileActiveTab === "wardrobe"
    );
    oppShopTabBtn.classList.toggle(
      "is-active",
      kind === "self" && profileActiveTab === "shop"
    );
    oppAchievementsTabBtn.hidden = false;
    oppAchievementsTabBtn.classList.remove("is-active");
    oppAchievementsTabBtn.setAttribute("aria-expanded", "false");
    oppAchievements.hidden = true;
    oppAchievements.replaceChildren();
    renderProfileFlag(kind, kind === "self" ? selfCountryCode : null);
    oppDisplayNameEl.textContent =
      _displayName.trim() || walletDisplayName(compact);
    oppCopyAddressBtn.hidden = true;
    if (!cachedEntry) profileUsernameSavedCustom = "";
    const showNimiqPayBadge =
      kind === "self"
        ? opts?.didSessionUseNimiqPay?.() === true
        : opts?.playerUsesNimiqPayInRoom?.(compact) === true;
    oppNimiqPayHost.hidden = !showNimiqPayBadge;
    if (profileMessageEditor && profileDescEditBlurHandler) {
      profileMessageEditor.removeEventListener("blur", profileDescEditBlurHandler);
    }
    profileDescEditBlurHandler = null;
    profileMessageEditor = null;
    oppProfileRooms.replaceChildren();
    setProfileRoomsPanelOpen(false);
    oppProfileRoomsBtn.hidden = true;

    if (cachedEntry) {
      await applyProfilePayloadFromFetch(
        openFor,
        compact,
        kind,
        cachedEntry.payload,
        profileActiveTab
      );
    } else {
      profileMessageLastSaved = "";
      oppProfileMessage.replaceChildren();
      const loading = document.createElement("div");
      loading.className =
        "other-player-profile__message-text other-player-profile__message-text--loading";
      loading.textContent = "Loading…";
      oppProfileMessage.appendChild(loading);
    }

    oppCopyAddressBtn.title = compact;
    oppCopyAddressBtn.dataset.fullAddress = compact;
    if (kind === "self") {
      oppSendNim.hidden = true;
    } else {
      oppSendNim.hidden = false;
      oppSendNim.textContent = "Send NIM";
      oppSendNim.dataset.walletUrl = nimiqWalletRecipientDeepLink(compact);
    }
    applyProfileSheetMode();
    otherPlayerProfile.hidden = false;
    otherPlayerProfile.setAttribute("aria-hidden", "false");
    syncSelfProfileOpenHudClass();
    if (kind === "self" && (profileActiveTab === "wardrobe" || profileActiveTab === "shop")) {
      oppProfileWardrobe.hidden = false;
      void import("../cosmetics/wardrobePanel.js").then(({ mountWardrobePanelSkeleton }) => {
        if (profileOpenCompact !== openFor || profileMessageKindOpen !== "self") return;
        if (selfWardrobeMount?.address === openFor && oppProfileWardrobe.firstElementChild) return;
        mountWardrobePanelSkeleton(oppProfileWardrobe);
      });
    }
    attachProfileEscape();
    // A player looked up from the Forum: the topic stays open underneath.
    windowOpened("profile", closeOtherPlayerProfile, kind === "other" ? "forum" : undefined);
    opts?.overlayBack?.push("profile", () => {
      if (handleProfileDismissLayer()) return true;
      closeOtherPlayerProfile(true);
      return false;
    });
    oppClose.focus({ preventScroll: true });

    const tok = opts?.getGameAuthToken?.() ?? null;
    const headers: Record<string, string> = {};
    if (tok) headers.authorization = `Bearer ${tok}`;
    const profileCacheFresh =
      cachedEntry != null &&
      Date.now() - cachedEntry.fetchedAt < PROFILE_FETCH_CACHE_MS;
    if (profileCacheFresh) return;
    try {
      const r = await fetch(
        `/api/player-profile/${encodeURIComponent(openFor)}`,
        { headers }
      );
      const j = (await r.json().catch(() => ({}))) as ProfileFetchPayload;
      if (profileOpenCompact !== openFor) return;
      const fingerprint = profilePayloadFingerprint(j);
      if (cachedEntry?.fingerprint === fingerprint) {
        profileViewCache.set(cacheKey, {
          fingerprint,
          payload: j,
          fetchedAt: Date.now(),
        });
        return;
      }
      profileViewCache.set(cacheKey, {
        fingerprint,
        payload: j,
        fetchedAt: Date.now(),
      });
      await applyProfilePayloadFromFetch(
        openFor,
        compact,
        kind,
        j,
        profileActiveTab
      );
    } catch {
      if (profileOpenCompact !== openFor) return;
      if (cachedEntry) return;
      profileMessageLastSaved = "";
      oppProfileRooms.replaceChildren();
      if (kind === "self") {
        renderProfileMessageDisplay("self", "");
      } else {
        oppProfileMessage.replaceChildren();
        const err = document.createElement("div");
        err.className =
          "other-player-profile__message-text other-player-profile__message-text--loading";
        err.textContent = "Could not load profile.";
        oppProfileMessage.appendChild(err);
      }
    }
  }

  oppClose.addEventListener("click", () => {
    closeOtherPlayerProfile();
  });
  oppBackdrop.addEventListener("click", (e) => {
    if (
      profileMessageKindOpen === "self" &&
      playerMenuHitTest(e.clientX, e.clientY)
    ) {
      return;
    }
    closeOtherPlayerProfile();
  });
  oppWardrobeTabBtn.addEventListener("click", (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    setProfileTab("wardrobe");
  });
  oppShopTabBtn.addEventListener("click", (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    setProfileTab("shop");
  });
  oppAchievementsTabBtn.addEventListener("click", (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    if (profileMessageKindOpen === "self") {
      setProfileTab(profileActiveTab === "achievements" ? "wardrobe" : "achievements");
    } else {
      setProfileTab("achievements");
    }
  });
  oppProfileRoomsBtn.addEventListener("click", (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    if (profileMessageKindOpen === "self") {
      setProfileTab(profileActiveTab === "rooms" ? "wardrobe" : "rooms");
    } else {
      setProfileTab("rooms");
    }
  });
  oppSendNim.addEventListener("click", (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    const url = oppSendNim.dataset.walletUrl?.trim() ?? "";
    if (!url) return;
    opts?.onNimRecipientDeepLinkOpen?.(url);
    const opened = window.open(url, "_blank", "noopener,noreferrer");
    if (!opened) opts?.onNimRecipientDeepLinkPopupBlocked?.();
  });
  bindCopyToClipboardControl(
    oppCopyAddressBtn,
    () => oppCopyAddressBtn.dataset.fullAddress ?? ""
  );

  const chatPanel = document.createElement("div");
  chatPanel.className = "chat-panel";
  const chatHoverZone = document.createElement("div");
  chatHoverZone.className = "chat-panel__hover-zone";
  const chatTabs = document.createElement("div");
  chatTabs.className = "chat-tabs";
  const worldTabBtn = document.createElement("button");
  worldTabBtn.type = "button";
  worldTabBtn.className = "chat-tabs__btn chat-tabs__btn--active";
  worldTabBtn.textContent = "World";
  const systemTabBtn = document.createElement("button");
  systemTabBtn.type = "button";
  systemTabBtn.className = "chat-tabs__btn";
  systemTabBtn.textContent = "System";
  // land: chat of the space you stand in; only there while you are in one
  const spaceTabBtn = document.createElement("button");
  spaceTabBtn.type = "button";
  spaceTabBtn.className = "chat-tabs__btn chat-tabs__btn--space";
  spaceTabBtn.hidden = true;
  chatTabs.appendChild(spaceTabBtn);
  chatTabs.appendChild(worldTabBtn);
  chatTabs.appendChild(systemTabBtn);
  const worldChatLog = document.createElement("div");
  worldChatLog.className = "chat-log chat-log--world";
  const systemChatLog = document.createElement("div");
  systemChatLog.className = "chat-log chat-log--system";
  systemChatLog.hidden = true;
  const spaceChatLog = document.createElement("div");
  spaceChatLog.className = "chat-log chat-log--world";
  spaceChatLog.hidden = true;
  chatHoverZone.appendChild(chatTabs);
  chatHoverZone.appendChild(spaceChatLog);
  chatHoverZone.appendChild(worldChatLog);
  chatHoverZone.appendChild(systemChatLog);
  chatPanel.appendChild(chatHoverZone);

  let chatMinimized = false;
  try {
    chatMinimized = localStorage.getItem(LS_HUD_CHAT_MINIMIZED) === "1";
  } catch {
    /* ignore */
  }

  const CHAT_LOG_IDLE_MS = 45_000;
  const CHAT_LOG_LEAVE_HIDE_MS = 1800;
  let chatLogIdleTimer: ReturnType<typeof setTimeout> | null = null;
  let chatLogLeaveTimer: ReturnType<typeof setTimeout> | null = null;
  let lastChatLineAt = Date.now();
  let pointerInChatHoverZone = false;
  const finePointerMql =
    typeof window !== "undefined"
      ? window.matchMedia("(pointer: fine)")
      : null;

  function clearChatLogCollapseTimers(): void {
    if (chatLogIdleTimer) {
      clearTimeout(chatLogIdleTimer);
      chatLogIdleTimer = null;
    }
    if (chatLogLeaveTimer) {
      clearTimeout(chatLogLeaveTimer);
      chatLogLeaveTimer = null;
    }
  }

  function updateChatLogCollapsed(): void {
    if (!finePointerMql?.matches) return;
    if (chatMinimized) return;
    if (document.activeElement === chatInput || pointerInChatHoverZone) {
      chatPanel.classList.remove("chat-panel--log-collapsed");
      return;
    }
    if (Date.now() - lastChatLineAt >= CHAT_LOG_IDLE_MS) {
      chatPanel.classList.add("chat-panel--log-collapsed");
    }
    requestAnimationFrame(() => syncHudAboveBottomBand());
  }

  function armChatLogIdleCollapse(): void {
    if (!finePointerMql?.matches) return;
    if (chatLogIdleTimer) clearTimeout(chatLogIdleTimer);
    chatLogIdleTimer = setTimeout(() => {
      chatLogIdleTimer = null;
      updateChatLogCollapsed();
    }, CHAT_LOG_IDLE_MS);
  }

  function onChatPointerEnter(): void {
    if (!finePointerMql?.matches) return;
    pointerInChatHoverZone = true;
    if (chatLogLeaveTimer) {
      clearTimeout(chatLogLeaveTimer);
      chatLogLeaveTimer = null;
    }
    chatPanel.classList.remove("chat-panel--log-collapsed");
    requestAnimationFrame(() => syncHudAboveBottomBand());
  }

  function onChatPointerLeave(): void {
    if (!finePointerMql?.matches) return;
    pointerInChatHoverZone = false;
    if (chatLogLeaveTimer) clearTimeout(chatLogLeaveTimer);
    chatLogLeaveTimer = setTimeout(() => {
      chatLogLeaveTimer = null;
      updateChatLogCollapsed();
    }, CHAT_LOG_LEAVE_HIDE_MS);
  }

  chatHoverZone.addEventListener("pointerenter", onChatPointerEnter);
  chatHoverZone.addEventListener("pointerleave", onChatPointerLeave);

  function onChatHoverZoneContextMenu(e: MouseEvent): void {
    const rawTarget = e.target;
    if (!(rawTarget instanceof Node)) return;
    const el =
      rawTarget instanceof Element ? rawTarget : rawTarget.parentElement;
    if (!el) return;
    const line = el.closest(".chat-line");
    if (!(line instanceof HTMLElement)) return;
    if (![worldChatLog, spaceChatLog, systemChatLog].some((log) => log.contains(line))) return;
    e.preventDefault();
    e.stopPropagation();
    const translateText = line.dataset.chatTranslateText ?? "";
    const fromAddress = (line.dataset.chatFromAddress ?? "").trim();
    const displayName = (line.dataset.chatDisplayName ?? "").trim();
    const profileIsSelf = line.dataset.chatProfileSelf === "1";
    const whisperDir = line.dataset.chatWhisper;
    const isWhisper =
      whisperDir === "in" ? "in" : whisperDir === "out" ? "out" : undefined;
    openChatLineContextMenu(e.clientX, e.clientY, {
      fromAddress,
      displayName,
      profileIsSelf,
      translateText,
      isWhisper,
    });
  }

  chatHoverZone.addEventListener("contextmenu", onChatHoverZoneContextMenu);

  type ChatTab = "world" | "space" | "system";
  const chatTabParts: Record<ChatTab, { btn: HTMLButtonElement; log: HTMLDivElement }> = {
    world: { btn: worldTabBtn, log: worldChatLog },
    space: { btn: spaceTabBtn, log: spaceChatLog },
    system: { btn: systemTabBtn, log: systemChatLog },
  };
  let activeChatTab: ChatTab = "world";
  const setChatTab = (tab: ChatTab): void => {
    activeChatTab = tab;
    for (const [key, { btn, log }] of Object.entries(chatTabParts)) {
      btn.classList.toggle("chat-tabs__btn--active", key === tab);
      log.hidden = key !== tab;
    }
    const { btn, log } = chatTabParts[tab];
    btn.classList.remove("chat-tabs__btn--has-unread");
    // A hidden log cannot scroll, so catch up with what came in meanwhile.
    log.scrollTop = log.scrollHeight;
  };
  /** Where conversation shows: the space you are in, or else the room. */
  let spaceOpen = false;
  const talkTab = (): ChatTab => (spaceOpen ? "space" : "world");
  /**
   * Change what the chat panel shows without a jump: the old lines fade out over the new ones
   * while the box, which looks the same for every tab, moves to its new height.
   */
  const fadeChat = (change: () => void): void => {
    const shownLog = (): HTMLDivElement => chatTabParts[activeChatTab].log;
    const old = shownLog();
    const from = old.offsetHeight;
    // Nothing to see (minimized, collapsed), or no motion wanted.
    if (from < 4 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return change();
    chatHoverZone.querySelector(".chat-log--ghost")?.remove();
    const ghost = old.cloneNode(true) as HTMLDivElement;
    ghost.classList.add("chat-log--ghost");
    ghost.setAttribute("aria-hidden", "true");
    change();
    chatHoverZone.appendChild(ghost);
    void ghost.animate({ opacity: [1, 0] }, { duration: 180, easing: "ease-out", fill: "forwards" }).finished.then(
      () => ghost.remove(),
      () => ghost.remove()
    );
    // The new lines are added right after this, before the next frame.
    requestAnimationFrame(() => {
      const log = shownLog();
      const resize = { height: [`${from}px`, `${log.offsetHeight}px`] };
      const timing = { duration: 260, easing: "ease-out" };
      const move = log.animate(resize, timing);
      ghost.animate(resize, timing);
      for (const line of log.children) line.animate({ opacity: [0, 1] }, { duration: 260, easing: "ease-in" });
      const follow = (): void => {
        log.scrollTop = log.scrollHeight;
        if (move.playState === "running") requestAnimationFrame(follow);
      };
      follow();
    });
  };
  /** The space's tab grows in and shrinks away, so the other tabs slide instead of jumping. */
  const showSpaceTab = (open: boolean): void => {
    if (open === spaceOpen) return;
    spaceOpen = open;
    for (const a of spaceTabBtn.getAnimations()) a.cancel();
    spaceTabBtn.hidden = false;
    const closed = { maxWidth: "0px", paddingInline: "0px", marginRight: "-6px", opacity: 0 };
    const full = { maxWidth: `${spaceTabBtn.offsetWidth}px`, opacity: 1 };
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const move = spaceTabBtn.animate(open ? [closed, full] : [full, closed], { duration: still ? 0 : 260, easing: "ease-out" });
    if (!open) move.onfinish = () => (spaceTabBtn.hidden = true);
  };
  const addTalkLine = (tab: ChatTab, line: HTMLElement): void => {
    const { log } = chatTabParts[tab];
    log.appendChild(line);
    while (log.childElementCount > 200) log.firstElementChild!.remove();
    log.scrollTop = log.scrollHeight;
  };
  const setSpaceChat = (title: string | null, fresh: boolean, emptyHint = ""): void => {
    if (title === null && !spaceOpen) return;
    if (title !== null) spaceTabBtn.textContent = title;
    if (title !== null && !fresh) return;
    spaceChatLog.dataset.emptyHint = emptyHint;
    fadeChat(() => swapSpaceChat(title !== null));
  };
  const swapSpaceChat = (open: boolean): void => {
    const was = talkTab();
    showSpaceTab(open);
    // Whispers are not part of any space: they move along to the log you will be reading.
    const whispers = chatTabParts[was].log.querySelectorAll(".chat-line--whisper");
    spaceChatLog.replaceChildren();
    if (was !== talkTab() || was === "space") chatTabParts[talkTab()].log.append(...whispers);
    if (was !== talkTab() || activeChatTab === "space") setChatTab(talkTab());
  };
  spaceTabBtn.addEventListener("click", () => fadeChat(() => setChatTab("space")));
  worldTabBtn.addEventListener("click", () => fadeChat(() => setChatTab("world")));
  systemTabBtn.addEventListener("click", () => fadeChat(() => setChatTab("system")));

  const nimClaimBar = document.createElement("div");
  nimClaimBar.className = "nim-claim-bar";
  nimClaimBar.hidden = true;
  nimClaimBar.setAttribute("aria-live", "polite");
  let nimClaimFadeTimer: ReturnType<typeof setTimeout> | null = null;
  // Progress shows on a world-space bar over the gold block; this panel only carries denial
  // hints (guest wallet, restriction) and the Turnstile check.
  nimClaimBar.innerHTML = `
    <div class="nim-claim-bar__track">
      <div class="nim-claim-bar__fill"></div>
    </div>
    <div class="nim-claim-bar__hint"></div>
  `;
  const nimClaimFill = nimClaimBar.querySelector(
    ".nim-claim-bar__fill"
  ) as HTMLElement | null;
  const nimClaimHint = nimClaimBar.querySelector(
    ".nim-claim-bar__hint"
  ) as HTMLElement | null;

  /** Server/client denial reasons stay English on the wire; map known ones at display. */
  function localizeMiningClaimHint(hint: string): string {
    if (hint === "Mining is restricted on this account.") {
      return t("mining.restricted");
    }
    if (hint === "Mining is disabled on this account.") {
      return t("mining.disabled");
    }
    if (hint === "Connect a wallet to earn NIM from mining.") {
      return t("mining.guestWallet");
    }
    return hint;
  }

  const MINING_CHALLENGE_HINT = "Mining is disabled on this account.";
  const nimClaimChallenge = document.createElement("div");
  nimClaimChallenge.className = "nim-claim-bar__challenge";
  nimClaimChallenge.hidden = true;
  nimClaimBar.appendChild(nimClaimChallenge);
  let miningChallengeSiteKey = "";
  let miningChallengeTokenHandler: ((token: string) => void) | null = null;
  let miningChallengeWidgetId: string | null = null;
  let miningChallengeScript: Promise<void> | null = null;

  type TurnstileApi = {
    render: (
      el: HTMLElement,
      opts: { sitekey: string; callback: (token: string) => void }
    ) => string;
    remove: (id: string) => void;
  };

  function turnstileApi(): TurnstileApi | null {
    return (window as Window & { turnstile?: TurnstileApi }).turnstile ?? null;
  }

  function loadTurnstile(): Promise<void> {
    if (turnstileApi()) return Promise.resolve();
    if (miningChallengeScript) return miningChallengeScript;
    miningChallengeScript = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error("turnstile"));
      document.head.appendChild(script);
    });
    return miningChallengeScript;
  }

  function clearMiningChallengeWidget(): void {
    const api = turnstileApi();
    if (miningChallengeWidgetId && api) api.remove(miningChallengeWidgetId);
    miningChallengeWidgetId = null;
    nimClaimChallenge.replaceChildren();
    nimClaimChallenge.hidden = true;
  }

  function syncMiningChallengeWidget(hint: string | undefined): void {
    if (hint !== MINING_CHALLENGE_HINT || !miningChallengeSiteKey) {
      clearMiningChallengeWidget();
      return;
    }
    if (miningChallengeWidgetId) {
      nimClaimChallenge.hidden = false;
      return;
    }
    nimClaimChallenge.hidden = false;
    void loadTurnstile()
      .then(() => {
        const api = turnstileApi();
        if (!api || miningChallengeWidgetId) return;
        if (!nimClaimBar.classList.contains("nim-claim-bar--denied")) return;
        miningChallengeWidgetId = api.render(nimClaimChallenge, {
          sitekey: miningChallengeSiteKey,
          callback: (token) => miningChallengeTokenHandler?.(token),
        });
      })
      .catch(() => {
        /* The 15-minute clock keeps running when the widget cannot load. */
      });
  }

  ui.appendChild(nimClaimBar);
  const canvasCountdown = document.createElement("div");
  canvasCountdown.className = "canvas-countdown";
  canvasCountdown.hidden = true;
  canvasCountdown.setAttribute("aria-live", "assertive");
  ui.appendChild(canvasCountdown);

  const chatRow = document.createElement("div");
  chatRow.className = "chat-row";
  // The chat "field" is one unified box. A WoW-style destination label sits at the left and is
  // authoritative for where the message goes: "Say:" (public) or "{name}:" (private whisper).
  // Tab / Shift+Tab cycle the label through Say + recent whisper partners; tapping it opens the
  // recipient picker (which includes a "Say (public)" entry). No pill, no × button.
  const chatField = document.createElement("div");
  chatField.className = "chat-field";
  const chatDestLabel = document.createElement("button");
  chatDestLabel.type = "button";
  chatDestLabel.className = "chat-dest-label chat-dest-label--say";
  chatDestLabel.textContent = "Say:";
  chatDestLabel.setAttribute("aria-label", "Change chat destination (currently the room)");
  chatDestLabel.title = "Change destination (Tab to cycle)";
  chatField.appendChild(chatDestLabel);
  const chatInput = document.createElement("input");
  chatInput.type = "text";
  chatInput.className = "chat-input";
  const defaultChatPlaceholder = "Message…";
  chatInput.placeholder = defaultChatPlaceholder;
  chatInput.autocomplete = "off";
  chatInput.maxLength = 256;
  chatField.appendChild(chatInput);
  // Recipient typeahead dropdown; opens above the field via /w, /r, or tapping the label.
  const whisperPicker = document.createElement("div");
  whisperPicker.className = "whisper-picker";
  whisperPicker.setAttribute("role", "listbox");
  whisperPicker.setAttribute("aria-label", "Chat destinations");
  whisperPicker.hidden = true;
  chatField.appendChild(whisperPicker);
  chatRow.appendChild(chatField);

  // Destination: null = "Say" (public room); otherwise the whisper target.
  let whisperTarget: { address: string; name: string } | null = null;
  // Recent whisper partners (most-recent first): the Tab ring + the /r fallback + picker seed.
  const recentWhisperPartners: WhisperCandidate[] = [];
  let whisperRosterProvider:
    | (() => { players: readonly PlayerState[]; selfAddress: string })
    | null = null;
  type WhisperPickerRow =
    | { kind: "say" }
    | { kind: "candidate"; candidate: WhisperCandidate };
  let whisperPickerOpen = false;
  // "command" = opened by typing /w or /r (input is the query, commit clears it);
  // "tap" = opened by tapping the label (input holds the in-progress message, preserved).
  let whisperPickerMode: "command" | "tap" = "command";
  let whisperPickerRows: WhisperPickerRow[] = [];
  let whisperPickerActive = -1;

  /** Paint the WoW-style destination label + placeholder from the current target. */
  function applyDestLabelUi(): void {
    if (whisperTarget) {
      chatDestLabel.textContent = `${whisperTarget.name}:`;
      chatDestLabel.classList.add("chat-dest-label--whisper");
      chatDestLabel.classList.remove("chat-dest-label--say");
      chatDestLabel.setAttribute(
        "aria-label",
        `Change chat destination (currently whispering ${whisperTarget.name})`
      );
    } else {
      chatDestLabel.textContent = "Say:";
      chatDestLabel.classList.add("chat-dest-label--say");
      chatDestLabel.classList.remove("chat-dest-label--whisper");
      chatDestLabel.setAttribute(
        "aria-label",
        "Change chat destination (currently the room)"
      );
    }
    chatInput.placeholder = defaultChatPlaceholder;
  }

  /** Set the destination without recording it (used by Tab cycling, which must not reorder). */
  function applyDestination(next: { address: string; name: string } | null): void {
    whisperTarget = next;
    closeWhisperPicker();
    applyDestLabelUi();
  }

  /** Remember a whisper counterpart so the Tab ring, /r, and picker can reach them again. */
  function recordWhisperPartner(address: string, name: string): void {
    const key = compactWhisperAddress(address);
    if (!key) return;
    const label = name.trim() || walletDisplayName(key);
    const existing = recentWhisperPartners.findIndex((c) => c.address === key);
    if (existing >= 0) recentWhisperPartners.splice(existing, 1);
    recentWhisperPartners.unshift({ address: key, name: label });
    if (recentWhisperPartners.length > 24) recentWhisperPartners.length = 24;
  }

  /** Set (and remember) a whisper target from an explicit user selection. */
  function setWhisperTarget(next: { address: string; name: string }): void {
    recordWhisperPartner(next.address, next.name);
    applyDestination(next);
  }

  function computeWhisperCandidates(query: string): WhisperCandidate[] {
    const provided = whisperRosterProvider?.() ?? {
      players: [] as readonly PlayerState[],
      selfAddress: "",
    };
    const roomPlayers: WhisperCandidate[] = provided.players
      // NPCs aren't real wallets and can't receive whispers - keep them out of suggestions.
      .filter((p) => !remotePlayerIsNpc(p.address, p.displayName))
      .map((p) => {
        const key = compactWhisperAddress(p.address);
        return {
          address: key,
          name: p.displayName.trim() || walletDisplayName(key),
        };
      });
    return rankWhisperCandidates(query, {
      roomPlayers,
      recentPartners: recentWhisperPartners,
      selfAddress: provided.selfAddress,
      limit: WHISPER_PICKER_DEFAULT_LIMIT,
    });
  }

  function closeWhisperPicker(): void {
    if (!whisperPickerOpen) return;
    whisperPickerOpen = false;
    whisperPickerRows = [];
    whisperPickerActive = -1;
    whisperPicker.hidden = true;
    whisperPicker.replaceChildren();
  }

  function setWhisperPickerActive(index: number): void {
    whisperPickerActive = index;
    const rows = whisperPicker.querySelectorAll<HTMLElement>(
      ".whisper-picker__option"
    );
    rows.forEach((row, idx) => {
      const active = idx === index;
      row.setAttribute("aria-selected", active ? "true" : "false");
      row.classList.toggle("whisper-picker__option--active", active);
      if (active) row.scrollIntoView({ block: "nearest" });
    });
  }

  function moveWhisperPickerActive(delta: number): void {
    const n = whisperPickerRows.length;
    if (n === 0) return;
    const next = (((whisperPickerActive + delta) % n) + n) % n;
    setWhisperPickerActive(next);
  }

  function renderWhisperPicker(): void {
    whisperPicker.replaceChildren();
    if (whisperPickerRows.length === 0) {
      const empty = document.createElement("div");
      empty.className = "whisper-picker__empty";
      empty.textContent = "No matching players";
      whisperPicker.appendChild(empty);
      return;
    }
    const pendingIdenticons: Array<{ el: HTMLImageElement; address: string }> =
      [];
    whisperPickerRows.forEach((rowData, i) => {
      const row = document.createElement("button");
      row.type = "button";
      row.className = "whisper-picker__option";
      row.setAttribute("role", "option");
      row.dataset.index = String(i);
      const active = i === whisperPickerActive;
      row.setAttribute("aria-selected", active ? "true" : "false");
      if (active) row.classList.add("whisper-picker__option--active");
      if (rowData.kind === "say") {
        row.classList.add("whisper-picker__option--say");
        const icon = document.createElement("span");
        icon.className = "whisper-picker__say-icon";
        icon.setAttribute("aria-hidden", "true");
        const name = document.createElement("span");
        name.className = "whisper-picker__name";
        name.textContent = "Say (public)";
        row.append(icon, name);
      } else {
        const c = rowData.candidate;
        const img = document.createElement("img");
        img.className = "whisper-picker__ident";
        img.alt = "";
        img.width = 22;
        img.height = 22;
        pendingIdenticons.push({ el: img, address: c.address });
        const name = document.createElement("span");
        name.className = "whisper-picker__name";
        name.textContent = c.name;
        row.append(img, name);
      }
      // mousedown fires before the input's blur, so prevent default to keep focus.
      row.addEventListener("mousedown", (ev) => ev.preventDefault());
      row.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        commitWhisperRow(i);
      });
      row.addEventListener("mouseenter", () => setWhisperPickerActive(i));
      whisperPicker.appendChild(row);
    });
    void import("../game/identiconTexture.js").then(({ identiconDataUrl }) => {
      for (const { el, address } of pendingIdenticons) {
        void identiconDataUrl(address).then((url) => {
          if (el.isConnected) el.src = url;
        });
      }
    });
  }

  function openWhisperPicker(query: string, mode: "command" | "tap"): void {
    whisperPickerMode = mode;
    const candidates = computeWhisperCandidates(query);
    const rows: WhisperPickerRow[] = [];
    // A pinned "Say (public)" row lets you return to the room; only when not name-filtering.
    if (query.trim() === "") rows.push({ kind: "say" });
    for (const c of candidates) rows.push({ kind: "candidate", candidate: c });
    whisperPickerRows = rows;
    // Prefer highlighting the first real person; fall back to the Say row.
    const firstCandidate = rows.findIndex((r) => r.kind === "candidate");
    whisperPickerActive =
      firstCandidate >= 0 ? firstCandidate : rows.length > 0 ? 0 : -1;
    whisperPickerOpen = true;
    whisperPicker.hidden = false;
    renderWhisperPicker();
  }

  function commitWhisperRow(index: number): void {
    const rowData = whisperPickerRows[index];
    if (!rowData) return;
    // A command-mode picker consumed a "/w …" or "/r …" string, so clear it; a tap-mode
    // picker was opened over an in-progress message, so keep what the player typed.
    if (whisperPickerMode === "command") chatInput.value = "";
    if (rowData.kind === "say") applyDestination(null);
    else setWhisperTarget(rowData.candidate);
    chatInput.focus();
  }

  /** Tab / Shift+Tab: cycle the label through Say + recent partners (picker closed). */
  function cycleDestination(delta: number): void {
    const next = cycleWhisperDestination(whisperTarget, recentWhisperPartners, delta);
    applyDestination(next ? { ...next } : null);
    chatInput.focus();
  }

  /**
   * React to chat-input edits. From the public "Say" channel, "/w " opens the recipient
   * picker (filtering as you type) and "/r " targets your last partner (or opens the picker
   * when there is none). While a whisper target is active the field is plain message text;
   * change destination via Tab, the label, or right-click instead.
   */
  function onWhisperComposerInput(): void {
    // Typing dismisses a tap-mode menu and resumes composing to the current destination.
    if (whisperPickerOpen && whisperPickerMode === "tap") {
      closeWhisperPicker();
      return;
    }
    if (whisperTarget) {
      if (whisperPickerOpen) closeWhisperPicker();
      return;
    }
    const value = chatInput.value;
    // "/w username <space>…": a space after the username means it's complete, so lock it in
    // as the recipient (resolve to a known player, else send by name) and treat the rest as
    // the message. This is the WoW "/w name message" fast path.
    const wmDone = value.match(
      /^\/(?:w|whisper|tell)\b[ \t]+(\S+)[ \t]+([\s\S]*)$/i
    );
    if (wmDone) {
      const uname = wmDone[1] ?? "";
      const rest = wmDone[2] ?? "";
      const exact = findExactWhisperCandidate(
        uname,
        computeWhisperCandidates(uname)
      );
      // No roster match -> keep the intent as a name-based target; the server resolves it
      // (custom username / display name) and reports back if that player isn't reachable.
      setWhisperTarget(exact ?? { address: "", name: uname });
      chatInput.value = rest;
      try {
        const end = chatInput.value.length;
        chatInput.setSelectionRange(end, end);
      } catch {
        /* ignore */
      }
      return;
    }
    const wm = value.match(/^\/(?:w|whisper|tell)\b[ \t]+([\s\S]*)$/i);
    if (wm) {
      openWhisperPicker((wm[1] ?? "").replace(/^\s+/, ""), "command");
      return;
    }
    const rm = value.match(/^\/(?:r|reply)\b[ \t]+([\s\S]*)$/i);
    if (rm) {
      const rest = rm[1] ?? "";
      const last = recentWhisperPartners[0] ?? null;
      if (last) {
        setWhisperTarget({ ...last });
        chatInput.value = rest;
        try {
          const end = chatInput.value.length;
          chatInput.setSelectionRange(end, end);
        } catch {
          /* ignore */
        }
      } else {
        openWhisperPicker(rest.trim(), "command");
      }
      return;
    }
    closeWhisperPicker();
  }
  /** Enter whisper mode for a player (from a right-click "Whisper"/"Reply" action). */
  function beginWhisperTo(address: string, displayName: string): void {
    const compact = String(address).replace(/\s+/g, "").trim();
    if (!compact) return;
    const label = displayName.trim() || walletDisplayName(compact);
    setWhisperTarget({ address: compact, name: label });
    if (chatMinimized) setChatMinimizedState(false, true);
    setChatTab(talkTab());
    chatInput.focus();
  }
  /** Visual-only unread cue for an incoming whisper the player may not be looking at. */
  function notifyWhisperUnread(): void {
    if (chatMinimized) {
      chatRestoreBtn.classList.add("chat-row__restore--has-unread");
      return;
    }
    if (activeChatTab !== talkTab()) {
      chatTabParts[talkTab()].btn.classList.add("chat-tabs__btn--has-unread");
    }
  }
  // Tapping the label toggles the destination picker (with a "Say (public)" entry).
  chatDestLabel.addEventListener("mousedown", (ev) => ev.preventDefault());
  chatDestLabel.addEventListener("click", (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    if (whisperPickerOpen) {
      closeWhisperPicker();
    } else {
      openWhisperPicker("", "tap");
    }
    chatInput.focus();
  });
  chatInput.addEventListener("input", onWhisperComposerInput);
  chatInput.addEventListener("keydown", (ev) => {
    if (whisperPickerOpen) {
      if (ev.key === "ArrowDown") {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        moveWhisperPickerActive(1);
        return;
      }
      if (ev.key === "ArrowUp") {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        moveWhisperPickerActive(-1);
        return;
      }
      if (ev.key === "Enter" || ev.key === "Tab") {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        if (whisperPickerActive >= 0) commitWhisperRow(whisperPickerActive);
        else closeWhisperPicker();
        return;
      }
      if (ev.key === "Escape") {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        closeWhisperPicker();
        return;
      }
      return;
    }
    // Picker closed: Tab / Shift+Tab cycle the destination (keeps focus + typed text).
    if (ev.key === "Tab") {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      cycleDestination(ev.shiftKey ? -1 : 1);
      return;
    }
    if (ev.key === "Escape") {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      if (whisperTarget) {
        applyDestination(null);
      } else {
        chatInput.blur();
      }
      return;
    }
    // Backspace on an empty field snaps back to Say (token-style), like Slack/Discord.
    if (ev.key === "Backspace" && whisperTarget && chatInput.value === "") {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      applyDestination(null);
    }
  });

  const chatMinimizeBtn = document.createElement("button");
  chatMinimizeBtn.type = "button";
  chatMinimizeBtn.className = "chat-row__minimize";
  chatMinimizeBtn.title = "Hide chat";
  chatMinimizeBtn.setAttribute("aria-label", "Hide chat");
  chatMinimizeBtn.textContent = "−";
  chatRow.appendChild(chatMinimizeBtn);

  const chatRestoreBtn = document.createElement("button");
  chatRestoreBtn.type = "button";
  chatRestoreBtn.className = "chat-row__restore";
  chatRestoreBtn.title = "Show chat";
  chatRestoreBtn.setAttribute("aria-label", "Show chat");
  chatRestoreBtn.textContent = "Chat";
  chatRestoreBtn.hidden = true;
  chatRow.appendChild(chatRestoreBtn);
  chatRow.appendChild(returnHomeBtn);

  let chatHiddenForTutorial = false;

  function applyChatMinimizedUi(min: boolean): void {
    chatMinimized = min;
    if (chatHiddenForTutorial) {
      chatPanel.hidden = true;
      chatField.hidden = true;
      chatInput.hidden = true;
      chatMinimizeBtn.hidden = true;
      chatRestoreBtn.hidden = true;
      chatRow.hidden = true;
      closeWhisperPicker();
      if (document.activeElement === chatInput) {
        chatInput.blur();
      }
      return;
    }
    chatRow.hidden = false;
    chatPanel.hidden = min;
    chatField.hidden = min;
    chatInput.hidden = min;
    chatMinimizeBtn.hidden = min;
    chatRestoreBtn.hidden = !min;
    if (min) closeWhisperPicker();
    if (!min) {
      chatRestoreBtn.classList.remove("chat-row__restore--has-unread");
    }
    if (min && document.activeElement === chatInput) {
      chatInput.blur();
    }
  }

  const gameChat = chatFold({
    isClosed: () => chatMinimized,
    isTyping: () => document.activeElement === chatInput,
    set: (closed) => setChatMinimizedState(closed, false),
  });
  chatInput.addEventListener("blur", () => gameChat.stoppedTyping());

  function setChatHiddenForTutorialState(hidden: boolean): void {
    if (chatHiddenForTutorial === hidden) return;
    chatHiddenForTutorial = hidden;
    applyChatMinimizedUi(chatMinimized);
    syncMenuReturnHome();
  }

  /** The menu offers the way back only while the chat row, and the button beside it, is hidden. */
  function syncMenuReturnHome(): void {
    playerMenu.setReturnToHubVisible(!returnHomeBtn.hidden && chatHiddenForTutorial);
  }

  function setChatMinimizedState(min: boolean, persist: boolean): void {
    applyChatMinimizedUi(min);
    if (!persist) return;
    gameChat.byPlayer();
    try {
      if (min) {
        localStorage.setItem(LS_HUD_CHAT_MINIMIZED, "1");
      } else {
        localStorage.removeItem(LS_HUD_CHAT_MINIMIZED);
      }
    } catch {
      /* ignore */
    }
  }

  applyChatMinimizedUi(chatMinimized);

  chatMinimizeBtn.addEventListener("click", (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    setChatMinimizedState(true, true);
  });
  chatRestoreBtn.addEventListener("click", (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    setChatMinimizedState(false, true);
    chatInput.focus();
  });

  chatInput.addEventListener("focus", () => {
    if (!finePointerMql?.matches) return;
    chatPanel.classList.remove("chat-panel--log-collapsed");
    clearChatLogCollapseTimers();
  });
  chatInput.addEventListener("blur", () => {
    if (!finePointerMql?.matches) return;
    armChatLogIdleCollapse();
    queueMicrotask(() => updateChatLogCollapsed());
  });
  if (finePointerMql?.matches) {
    armChatLogIdleCollapse();
  }

  const lobbyConfirm = document.createElement("div");
  lobbyConfirm.className = "hud-lobby-confirm";
  lobbyConfirm.hidden = true;
  lobbyConfirm.setAttribute("aria-hidden", "true");
  const lobbyConfirmBackdrop = document.createElement("div");
  lobbyConfirmBackdrop.className = "hud-lobby-confirm__backdrop";
  const lobbyConfirmDialog = document.createElement("div");
  lobbyConfirmDialog.className = "hud-lobby-confirm__dialog";
  lobbyConfirmDialog.setAttribute("role", "dialog");
  lobbyConfirmDialog.setAttribute("aria-modal", "true");
  lobbyConfirmDialog.setAttribute(
    "aria-labelledby",
    "hud-lobby-confirm-label"
  );
  const lobbyConfirmMsg = document.createElement("p");
  lobbyConfirmMsg.className = "hud-lobby-confirm__msg";
  lobbyConfirmMsg.id = "hud-lobby-confirm-label";
  lobbyConfirmMsg.textContent =
    "Are you sure you want to return to lobby?";
  const lobbyConfirmActions = document.createElement("div");
  lobbyConfirmActions.className = "hud-lobby-confirm__actions";
  const lobbyConfirmCancel = document.createElement("button");
  lobbyConfirmCancel.type = "button";
  lobbyConfirmCancel.className =
    "hud-lobby-confirm__btn hud-lobby-confirm__btn--cancel";
  lobbyConfirmCancel.textContent = "Cancel";
  const lobbyConfirmOk = document.createElement("button");
  lobbyConfirmOk.type = "button";
  lobbyConfirmOk.className =
    "hud-lobby-confirm__btn hud-lobby-confirm__btn--confirm";
  lobbyConfirmOk.textContent = "Go to lobby";
  lobbyConfirmActions.appendChild(lobbyConfirmCancel);
  lobbyConfirmActions.appendChild(lobbyConfirmOk);
  lobbyConfirmDialog.appendChild(lobbyConfirmMsg);
  lobbyConfirmDialog.appendChild(lobbyConfirmActions);
  lobbyConfirm.appendChild(lobbyConfirmBackdrop);
  lobbyConfirm.appendChild(lobbyConfirmDialog);
  letter.appendChild(lobbyConfirm);

  const buildBlockBar = document.createElement("div");
  buildBlockBar.className = "build-block-bar";
  buildBlockBar.hidden = true;
  buildBlockBar.innerHTML = `
    <div class="build-block-bar__surface">
      <div class="tile-inspector" id="tile-inspector-placement">
        <div class="tile-inspector__tool-row tile-inspector__toolbar tile-inspector__toolbar--dock-hidden">
          <label class="tile-inspector__tool-label" for="tile-inspector-tool">Tool</label>
          <select id="tile-inspector-tool" class="tile-inspector__tool-select" aria-label="Placement tool">
            <option value="block" selected>Cube</option>
            <option value="signpost">Signpost</option>
            <option value="voxel-text">Text</option>
            <option value="billboard">Billboard</option>
            <option value="teleporter">Teleporter</option>
            <option value="gate">Gate</option>
            <option value="unlock-pad">Unlock Pad</option>
            <option value="attention-marker">Attention Marker</option>
            <option value="sale-display">Sale Display</option>
            <option value="patrons-board">Patrons board</option>
            <option value="dice">Dice</option>
            <option value="prefab">Prefab</option>
          </select>
        </div>
        <div class="tile-inspector__section tile-inspector__section--dock-params">
          <div class="tile-inspector__section tile-inspector__section--block-only">
          <div
            class="tile-inspector__param tile-inspector__param--stepper"
            data-build-dock-param="height"
          >
            <span class="tile-inspector__param-label">Height</span>
            <div class="tile-inspector__param-stepper">
              <button type="button" class="tile-inspector__param-step hud-build-bottom-dock__step" id="tile-inspector-height-dec" aria-label="Decrease height">−</button>
              <button type="button" class="tile-inspector__param-step hud-build-bottom-dock__step" id="tile-inspector-height-inc" aria-label="Increase height">+</button>
              <span class="tile-inspector__param-step-value" id="tile-inspector-height-val">1.0 m</span>
            </div>
            <input type="hidden" id="tile-inspector-height" value="2" aria-valuetext="Full" />
          </div>
          <div
            class="tile-inspector__param tile-inspector__param--stepper"
            id="tile-inspector-pyramid-base-row"
            data-build-dock-param="pyramid-base"
            hidden
          >
            <span class="tile-inspector__param-label">Base</span>
            <div class="tile-inspector__param-stepper">
              <button type="button" class="tile-inspector__param-step hud-build-bottom-dock__step" id="tile-inspector-pyramid-base-dec" aria-label="Decrease base size">−</button>
              <button type="button" class="tile-inspector__param-step hud-build-bottom-dock__step" id="tile-inspector-pyramid-base-inc" aria-label="Increase base size">+</button>
              <span class="tile-inspector__param-step-value" id="tile-inspector-pyramid-base-val">100%</span>
            </div>
            <input type="hidden" id="tile-inspector-pyramid-base" value="100" aria-valuetext="100%" />
          </div>
          <div
            class="tile-inspector__param tile-inspector__param--stepper"
            id="tile-inspector-hex-width-row"
            data-build-dock-param="hex-width"
            hidden
          >
            <span class="tile-inspector__param-label">Thickness</span>
            <div class="tile-inspector__param-stepper">
              <button type="button" class="tile-inspector__param-step hud-build-bottom-dock__step" id="tile-inspector-hex-width-dec" aria-label="Decrease thickness">−</button>
              <button type="button" class="tile-inspector__param-step hud-build-bottom-dock__step" id="tile-inspector-hex-width-inc" aria-label="Increase thickness">+</button>
              <span class="tile-inspector__param-step-value" id="tile-inspector-hex-width-val">100%</span>
            </div>
            <input type="hidden" id="tile-inspector-hex-width" value="100" aria-valuetext="100%" />
          </div>
          <div
            class="tile-inspector__param tile-inspector__param--stepper"
            id="tile-inspector-sphere-size-row"
            data-build-dock-param="sphere-size"
            hidden
          >
            <span class="tile-inspector__param-label">Size</span>
            <div class="tile-inspector__param-stepper">
              <button type="button" class="tile-inspector__param-step hud-build-bottom-dock__step" id="tile-inspector-sphere-size-dec" aria-label="Decrease size">−</button>
              <button type="button" class="tile-inspector__param-step hud-build-bottom-dock__step" id="tile-inspector-sphere-size-inc" aria-label="Increase size">+</button>
              <span class="tile-inspector__param-step-value" id="tile-inspector-sphere-size-val">100%</span>
            </div>
            <input type="hidden" id="tile-inspector-sphere-size" value="100" aria-valuetext="100%" />
          </div>
          <div
            class="tile-inspector__param tile-inspector__param--rotation-trigger"
            data-build-dock-param="cube-rotation"
            hidden
          >
            <span class="tile-inspector__param-label">Rotation</span>
            <button
              type="button"
              class="hud-build-bottom-dock__cube-rot-trigger"
              id="build-dock-cube-rot-trigger"
              aria-haspopup="dialog"
              aria-expanded="false"
              title="Cube rotation (X, Y, Z)"
            >
              <span
                class="hud-build-bottom-dock__cube-rot-trigger-label"
                id="build-dock-cube-rot-trigger-label"
              >0°, 0°, 0°</span>
            </button>
          </div>
          </div>
          <div
            class="tile-inspector__param tile-inspector__param--stepper"
            data-build-dock-param="billboard-edit"
            hidden
          >
            <span class="tile-inspector__param-label">Content</span>
            <div class="tile-inspector__param-stepper">
              <button
                type="button"
                id="build-dock-billboard-edit"
                class="tile-inspector__param-step hud-build-bottom-dock__step hud-build-bottom-dock__step--text"
              >Edit</button>
            </div>
          </div>
          <div
            class="tile-inspector__param tile-inspector__param--unlock-pad"
            data-build-dock-param="unlock-pad-config"
            hidden
          >
            <span class="tile-inspector__param-label">Unlock Pad</span>
            <div class="tile-inspector__unlock-pad-summary-row">
              <button
                type="button"
                id="build-dock-unlock-pad-summary"
                class="tile-inspector__unlock-pad-summary"
                title="Edit Unlock Pad settings"
              >1 NIM · Unlock</button>
              <button
                type="button"
                id="build-dock-unlock-pad-edit"
                class="tile-inspector__param-step hud-build-bottom-dock__step hud-build-bottom-dock__step--text tile-inspector__unlock-pad-edit"
              >Edit</button>
            </div>
          </div>
          <div
            class="tile-inspector__param tile-inspector__param--stepper"
            data-build-dock-param="attention-marker-hover"
            hidden
          >
            <span class="tile-inspector__param-label">Hover Height</span>
            <div class="tile-inspector__param-stepper">
              <button
                type="button"
                class="tile-inspector__param-step hud-build-bottom-dock__step"
                id="tile-inspector-attention-hover-dec"
                aria-label="Lower hover height"
              >
                −
              </button>
              <button
                type="button"
                class="tile-inspector__param-step hud-build-bottom-dock__step"
                id="tile-inspector-attention-hover-inc"
                aria-label="Raise hover height"
              >
                +
              </button>
              <span
                class="tile-inspector__param-step-value"
                id="tile-inspector-attention-hover-val"
                >1</span
              >
            </div>
            <input
              type="hidden"
              id="tile-inspector-attention-hover"
              value="1"
              aria-valuetext="1"
            />
          </div>
          <div
            class="tile-inspector__param tile-inspector__param--stepper"
            data-build-dock-param="attention-marker-size"
            hidden
          >
            <span class="tile-inspector__param-label">Size</span>
            <div class="tile-inspector__param-stepper">
              <button
                type="button"
                class="tile-inspector__param-step hud-build-bottom-dock__step"
                id="tile-inspector-attention-size-dec"
                aria-label="Decrease attention marker size"
              >
                −
              </button>
              <button
                type="button"
                class="tile-inspector__param-step hud-build-bottom-dock__step"
                id="tile-inspector-attention-size-inc"
                aria-label="Increase attention marker size"
              >
                +
              </button>
              <span
                class="tile-inspector__param-step-value"
                id="tile-inspector-attention-size-val"
                >100%</span
              >
            </div>
            <input
              type="hidden"
              id="tile-inspector-attention-size"
              value="100"
              aria-valuetext="100%"
            />
          </div>
        </div>
      </div>
      <input type="checkbox" class="build-block-bar__hex" tabindex="-1" aria-hidden="true" style="position:absolute;width:0;height:0;opacity:0;pointer-events:none" />
      <input type="checkbox" class="build-block-bar__pyramid" tabindex="-1" aria-hidden="true" style="position:absolute;width:0;height:0;opacity:0;pointer-events:none" />
      <input type="checkbox" class="build-block-bar__sphere" tabindex="-1" aria-hidden="true" style="position:absolute;width:0;height:0;opacity:0;pointer-events:none" />
      <input type="checkbox" class="build-block-bar__ramp" tabindex="-1" aria-hidden="true" style="position:absolute;width:0;height:0;opacity:0;pointer-events:none" />
      <div class="build-block-bar__teleporter" id="build-block-bar-teleporter" hidden>
        <div id="tile-inspector-teleporter-dock" class="tile-inspector-tp-dock" hidden>
          <button
            type="button"
            id="dock-tp-summary"
            class="tile-inspector-tp-dock__summary"
            aria-label="Set teleporter destination"
          >Not set</button>
        </div>
      </div>
    </div>
  `;

  const barAdvancedPopover = document.createElement("div");
  barAdvancedPopover.id = "build-block-bar-advanced";
  barAdvancedPopover.className = "build-block-bar-advanced";
  barAdvancedPopover.setAttribute("role", "dialog");
  barAdvancedPopover.setAttribute("aria-label", "More block options");
  barAdvancedPopover.hidden = true;
  barAdvancedPopover.innerHTML = `
    <div class="build-block-bar-advanced__inner">
      <div class="build-block-bar-advanced__shape-section" role="region" aria-label="Prism shape">
        ${SHAPE_PICKER_BODY_HTML}
      </div>
      <div class="build-block-bar__popover-divider" aria-hidden="true"></div>
      <div class="build-block-bar__ramp-dir-row build-block-bar__ramp-dir-row--popover" hidden>
        <span class="build-block-bar__ramp-dir-label">Ramp rotation</span>
        <div class="build-block-bar__ramp-dir-controls">
          <button type="button" class="build-block-bar__ramp-rot build-block-bar__ramp-ccw" title="Rotate counter-clockwise" aria-label="Rotate ramp counter-clockwise">↺</button>
          <button type="button" class="build-block-bar__ramp-rot build-block-bar__ramp-cw" title="Rotate clockwise" aria-label="Rotate ramp clockwise">↻</button>
        </div>
      </div>
      <div class="build-block-bar__experimental-only" hidden>
        <div class="build-block-bar__popover-divider" aria-hidden="true"></div>
        <div class="build-block-bar__popover-heading">Experimental</div>
        <button type="button" class="build-block-bar__claim-toggle" aria-pressed="false">Claimable (mining)</button>
      </div>
    </div>
  `;

  const barShapeBtns = Array.from(
    barAdvancedPopover.querySelectorAll(".tile-inspector__shape-btn")
  ) as HTMLButtonElement[];

  // Transient "kill feed" of players entering/leaving the current room. Lines
  // fade in above the chat, dwell briefly, then fade out and remove themselves.
  const presenceFeed = document.createElement("div");
  presenceFeed.className = "hud-presence-feed";
  presenceFeed.setAttribute("aria-live", "polite");
  const PRESENCE_FEED_MAX = 4;
  const PRESENCE_FEED_DWELL_MS = 4000;
  const PRESENCE_FEED_FADE_MS = 400;
  const presenceFeedTimers = new Set<ReturnType<typeof setTimeout>>();
  /** Kept: every `import()` makes the bundler's loader search the page, even for a loaded module. */
  let presenceIdenticons: Promise<typeof import("../game/identiconTexture.js")> | null = null;

  function presenceCompactAddress(address: string): string {
    const normalized = address.replace(/\s+/g, "");
    return normalized.length > 8
      ? `${normalized.slice(0, 4)}${normalized.slice(-4)}`
      : normalized;
  }

  function removePresenceLine(line: HTMLElement): void {
    if (!line.isConnected) return;
    line.classList.add("hud-presence-feed__line--leaving");
    const fade = setTimeout(() => {
      presenceFeedTimers.delete(fade);
      line.remove();
    }, PRESENCE_FEED_FADE_MS);
    presenceFeedTimers.add(fade);
  }

  function pushPresenceEvent(
    kind: "enter" | "left",
    info: { address: string; displayName?: string }
  ): void {
    const label =
      info.displayName && info.displayName.trim()
        ? info.displayName.trim()
        : presenceCompactAddress(info.address);

    const line = document.createElement("div");
    line.className = `hud-presence-feed__line hud-presence-feed__line--${kind}`;

    const identicon = document.createElement("img");
    identicon.className = "hud-presence-feed__identicon";
    identicon.width = 18;
    identicon.height = 18;
    identicon.alt = "";
    identicon.dataset.address = info.address;
    void (async () => {
      try {
        presenceIdenticons ??= import("../game/identiconTexture.js");
        const { identiconDataUrl } = await presenceIdenticons;
        const url = await identiconDataUrl(info.address);
        if (identicon.dataset.address === info.address) identicon.src = url;
      } catch {
        identicon.hidden = true;
      }
    })();

    const arrow = document.createElement("span");
    arrow.className = "hud-presence-feed__arrow";
    arrow.setAttribute("aria-hidden", "true");
    arrow.textContent = kind === "enter" ? "\u2192" : "\u2190";

    const text = document.createElement("span");
    text.className = "hud-presence-feed__text";
    const name = document.createElement("span");
    name.className = "hud-presence-feed__name";
    name.textContent = label;
    const verb = document.createElement("span");
    verb.className = "hud-presence-feed__verb";
    verb.textContent = kind === "enter" ? " entered" : " left";
    text.append(name, verb);

    line.append(identicon, arrow, text);
    presenceFeed.appendChild(line);

    while (presenceFeed.childElementCount > PRESENCE_FEED_MAX) {
      const oldest = presenceFeed.firstElementChild;
      if (!oldest) break;
      oldest.remove();
    }

    const dwell = setTimeout(() => {
      presenceFeedTimers.delete(dwell);
      removePresenceLine(line);
    }, PRESENCE_FEED_DWELL_MS);
    presenceFeedTimers.add(dwell);
  }

  function clearPresenceFeedNow(): void {
    for (const timer of presenceFeedTimers) clearTimeout(timer);
    presenceFeedTimers.clear();
    presenceFeed.replaceChildren();
  }

  const bottomLeftStack = document.createElement("div");
  bottomLeftStack.className = "hud-bottom-left";
  /* column-reverse: bottom = chat input, then chat log + tabs, then presence feed on top */
  bottomLeftStack.appendChild(chatRow);
  bottomLeftStack.appendChild(chatPanel);
  bottomLeftStack.appendChild(presenceFeed);
  // The strip behind the chat field and the Player Menu (see hudBar.css).
  const hudBar = document.createElement("div");
  hudBar.className = "hud-bar";
  ui.appendChild(hudBar);
  ui.appendChild(bottomLeftStack);
  ui.appendChild(barAdvancedPopover);

  const barShapeColorRow = document.createElement("div");
  barShapeColorRow.className =
    "hud-mode-sidebar__shape-color-row hud-mode-sidebar__shape-color-row--placement hud-mode-sidebar__shape-color-row--hue-only";
  barShapeColorRow.hidden = true;

  const barHueRingParts = createPaletteHueRing({
    ariaLabel: "Block color",
    title: "Drag the ring for hue. Click the center for a custom hex code.",
  });
  const barHueRingWrap = barHueRingParts.wrap;
  const barHueRing = barHueRingParts.ring;
  const barHueCore = barHueRingParts.core;
  barShapeColorRow.appendChild(barHueRingWrap);

  /** Extra floor tile top color today (`Game.ts` `TERRAIN_TILE_EXTRA_COLOR`). */
  const FLOOR_TILE_DEFAULT_COLOR_RGB = 0x3d5a4a;
  const floorShapeColorRow = document.createElement("div");
  floorShapeColorRow.className =
    "hud-mode-sidebar__shape-color-row hud-mode-sidebar__shape-color-row--floor";
  floorShapeColorRow.hidden = true;
  const floorSvPickerParts = createPaletteSvPicker({
    ariaLabel: "Floor tile color",
    title:
      "Drag the square for light/dark and intensity; hue strip for color. Use hex below for exact values.",
  });

  const floorColorPickerColumn = document.createElement("div");
  floorColorPickerColumn.className =
    "hud-build-bottom-dock__floor-color-picker";
  floorColorPickerColumn.appendChild(floorSvPickerParts.wrap);

  const floorColorMetaRow = document.createElement("div");
  floorColorMetaRow.className = "hud-build-bottom-dock__floor-color-meta";
  floorColorMetaRow.hidden = true;

  const floorEyedropperBtn = document.createElement("button");
  floorEyedropperBtn.type = "button";
  floorEyedropperBtn.className =
    "hud-build-bottom-dock__floor-eyedropper-btn";
  floorEyedropperBtn.setAttribute("aria-label", "Pick floor color");
  floorEyedropperBtn.title = "Pick color from floor (hold Alt)";
  floorEyedropperBtn.setAttribute("aria-pressed", "false");
  floorEyedropperBtn.innerHTML = `<svg class="hud-build-bottom-dock__floor-eyedropper-icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7 21v-6l8.5-8.5a2.12 2.12 0 0 1 3 3L10 18H7zm2-4h1l7.5-7.5-1-1L9 16v1zm9.5-11a2.12 2.12 0 0 1 0 3L18 4.5 16.5 3l1.5-1.5a2.12 2.12 0 0 1 3 0z"/></svg>`;

  const floorHexLabel = document.createElement("button");
  floorHexLabel.type = "button";
  floorHexLabel.className = "hud-build-bottom-dock__floor-hex-label";
  floorHexLabel.setAttribute("aria-label", "Custom floor hex color");
  floorHexLabel.title = "Custom floor hex color";

  floorColorMetaRow.append(floorEyedropperBtn, floorHexLabel);
  floorColorPickerColumn.appendChild(floorColorMetaRow);

  const buildDockFloorBrushSettingRow = document.createElement("div");
  buildDockFloorBrushSettingRow.className =
    "hud-build-bottom-dock__room-setting hud-build-bottom-dock__floor-brush-setting";
  buildDockFloorBrushSettingRow.hidden = true;
  const floorBrushSizeLabel = document.createElement("span");
  floorBrushSizeLabel.className = "hud-build-bottom-dock__room-setting-label";
  floorBrushSizeLabel.textContent = "Size:";
  const floorBrushSizeSelect = document.createElement("select");
  floorBrushSizeSelect.className = "hud-floor-brush-size-select";
  floorBrushSizeSelect.setAttribute("aria-label", "Floor brush size");
  floorBrushSizeSelect.title = "Paintbrush size";
  for (const size of [1, 2] as const) {
    const opt = document.createElement("option");
    opt.value = String(size);
    opt.textContent = `${size}×${size}`;
    floorBrushSizeSelect.appendChild(opt);
  }
  buildDockFloorBrushSettingRow.append(
    floorBrushSizeLabel,
    floorBrushSizeSelect
  );

  /** Shown in Floor tab context when the Spawn card is selected (Join Spawn). */
  const roomFloorSpawnActions = document.createElement("div");
  roomFloorSpawnActions.className =
    "hud-build-bottom-dock__room-setting hud-build-bottom-dock__floor-spawn-actions";
  roomFloorSpawnActions.hidden = true;
  const roomFloorSpawnHint = document.createElement("span");
  roomFloorSpawnHint.className = "hud-build-bottom-dock__room-setting-label";
  roomFloorSpawnHint.textContent = "Click a walkable tile";
  roomFloorSpawnActions.append(roomFloorSpawnHint);

  floorShapeColorRow.append(
    buildDockFloorBrushSettingRow,
    roomFloorSpawnActions,
    floorColorPickerColumn
  );

  const hueDockBlockPreview = document.createElement("div");
  hueDockBlockPreview.className = "hud-mode-sidebar__block-preview-dock";
  hueDockBlockPreview.innerHTML = `
    <div class="tile-inspector__section-head tile-inspector__section-head--dock">Selected</div>
    <div id="tile-inspector-preview-placement-slot" class="hud-mode-sidebar__block-preview-slot">
      <div class="tile-inspector__preview-box tile-inspector__preview-box--tile tile-inspector__preview-box--dock">
        <canvas id="tile-inspector-preview-canvas" class="tile-inspector__preview-canvas" width="176" height="176" aria-hidden="true"></canvas>
        <span class="tile-inspector__preview-caption" hidden aria-hidden="true"></span>
      </div>
    </div>
    <div id="tile-inspector-preview-selection-slot" class="hud-mode-sidebar__block-preview-slot" hidden>
      <div class="tile-inspector__preview-box tile-inspector__preview-box--tile tile-inspector__preview-box--dock">
        <canvas id="panel-tile-inspector-preview-canvas" class="tile-inspector__preview-canvas" width="176" height="176" aria-hidden="true"></canvas>
        <span class="tile-inspector__preview-caption" hidden aria-hidden="true"></span>
      </div>
    </div>
    <div id="tile-inspector-preview-prefab-capture-slot" class="hud-mode-sidebar__block-preview-slot" hidden>
      <div class="tile-inspector__preview-box tile-inspector__preview-box--tile tile-inspector__preview-box--dock tile-inspector__preview-box--prefab-capture">
        <img id="tile-inspector-prefab-capture-preview-img" class="tile-inspector__prefab-capture-preview-img" alt="" width="176" height="176" decoding="async" draggable="false" />
        <span class="tile-inspector__preview-caption tile-inspector__preview-caption--prefab-capture" hidden aria-hidden="true"></span>
      </div>
    </div>
  `;
  const inspectorTilePreviewMount = document.createElement("div");
  inspectorTilePreviewMount.className = "hud-inspector-tile-preview-mount";
  inspectorTilePreviewMount.setAttribute("aria-hidden", "true");
  ui.appendChild(inspectorTilePreviewMount);
  inspectorTilePreviewMount.appendChild(hueDockBlockPreview);
  const hueDockPreviewSectionHead = hueDockBlockPreview.querySelector(
    ".tile-inspector__section-head--dock"
  ) as HTMLElement | null;
  /** Stable tail marker in `.hud-mode-sidebar__hue-dock` (selection hue row inserts before this). */
  const hueDockStackTail = document.createElement("div");
  hueDockStackTail.className = "hud-mode-sidebar__hue-dock-tail";
  hueDock.appendChild(hueDockStackTail);

  /** Declared before build-bar init runs `syncBlockPreviewDockSlots` (avoids TDZ on `objectPanel`). */
  let objectPanel: HTMLDivElement | null = null;
  /** Hoisted for dock param sync during bar init (`syncBarShapeButtons` → `buildDockBlockSelectionParamsActive`). */
  let panelOnPropsChange: ((p: ObstacleProps) => void) | null = null;
  let panelObjectEditGate = false;
  let panelObjectEditUnlockPad = false;
  let panelObjectEditAttentionMarker = false;
  let panelPyramidCb: HTMLInputElement | null = null;
  let panelRampCb: HTMLInputElement | null = null;
  /** Block color ring docked in `.hud-mode-sidebar__hue-dock` while editing a placed tile. */
  let panelDockHueWrap: HTMLElement | null = null;
  /** Row: hue ring while editing a placed block (shape controls live in Advanced). */
  let panelShapeColorRow: HTMLElement | null = null;

  /** GL selection slot (blocks, teleporters, billboards, Attention Markers). */
  function buildDockSelectionPreviewActive(): boolean {
    if (objectPanel === null) return false;
    if (panelObjectEditAttentionMarker) return true;
    if (objectPanel.querySelector("#tile-inspector-selection") !== null) {
      return true;
    }
    if (
      objectPanelContextPopover.classList.contains(
        "build-object-panel-context--teleporter"
      )
    ) {
      return true;
    }
    return objectPanelContextPopover.classList.contains(
      "build-object-panel-context--billboard"
    );
  }

  function queueDockInspectorPreviewRelayout(
    slot: "placement" | "selection"
  ): void {
    const g = inspectorPreviewGameRef;
    if (!g) return;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        g.relayoutInspectorTilePreview(slot);
      });
    });
  }

  function prefabPlaceSelectionPreviewActive(): boolean {
    return (
      prefabToolActive &&
      objectPrefabAuthoring.isPlaceModeActive() &&
      objectPrefabAuthoring.getSelectedDesign() !== null
    );
  }

  function syncPrefabPlaceSelectionPreview(): void {
    const img = hueDockBlockPreview.querySelector(
      "#tile-inspector-prefab-capture-preview-img"
    ) as HTMLImageElement | null;
    if (!img) return;
    const saveActive =
      prefabToolActive && objectPrefabAuthoring.isSaveModeActive();
    if (saveActive || !prefabPlaceSelectionPreviewActive()) {
      if (!saveActive) {
        img.removeAttribute("src");
      }
      return;
    }
    const design = objectPrefabAuthoring.getSelectedDesign();
    const snapshot = design ? prefabSnapshotForThumb?.(design.id) : null;
    if (!design || !snapshot?.obstacles?.length) {
      img.removeAttribute("src");
      return;
    }
    const designId = design.id;
    const g = inspectorPreviewGameRef;
    if (!g) return;
    const pass = dockThumbGlBindGen;
    const entry = {
      id: designId,
      snapshot,
      footprintW: design.footprintW,
      footprintD: design.footprintD,
      version: design.version,
    };
    requestAnimationFrame(() => {
      if (pass !== dockThumbGlBindGen || !inspectorPreviewGameRef) return;
      if (objectPrefabAuthoring.getSelectedDesignId() !== designId) return;
      const urls = inspectorPreviewGameRef.getPrefabDesignThumbnailDataUrls([
        entry,
      ]);
      const u = urls.get(designId);
      if (u && prefabPlaceSelectionPreviewActive()) {
        img.src = u;
      }
    });
  }

  function syncBlockPreviewDockSlots(): void {
    const pSlot = hueDockBlockPreview.querySelector(
      "#tile-inspector-preview-placement-slot"
    ) as HTMLElement | null;
    const sSlot = hueDockBlockPreview.querySelector(
      "#tile-inspector-preview-selection-slot"
    ) as HTMLElement | null;
    const prefabCaptureSlot = hueDockBlockPreview.querySelector(
      "#tile-inspector-preview-prefab-capture-slot"
    ) as HTMLElement | null;
    if (!pSlot || !sSlot || !prefabCaptureSlot) return;
    const prefabSaveActive =
      prefabToolActive && objectPrefabAuthoring.isSaveModeActive();
    const prefabPlacePreviewActive = prefabPlaceSelectionPreviewActive();
    const showPrefabPreviewSlot = prefabSaveActive || prefabPlacePreviewActive;
    const objectEditActive = isBuildObjectSelectionActive();
    const selectionPreviewActive = buildDockSelectionPreviewActive();
    const showPlacementPreview =
      !showPrefabPreviewSlot &&
      hudPlayMode === "build" &&
      !selectionPreviewActive &&
      (!buildBlockBar.hidden || objectEditActive);
    const showSelectionPreview =
      !showPrefabPreviewSlot && selectionPreviewActive;
    pSlot.hidden = !showPlacementPreview;
    sSlot.hidden = !showSelectionPreview;
    prefabCaptureSlot.hidden = !showPrefabPreviewSlot;
    hueDockBlockPreview.hidden =
      pSlot.hidden && sSlot.hidden && prefabCaptureSlot.hidden;
    if (hueDockPreviewSectionHead) {
      hueDockPreviewSectionHead.textContent = prefabSaveActive
        ? "Capture"
        : "Selected";
    }
    syncPrefabPlaceSelectionPreview();
    syncBuildDockBlockPreviewMount({
      inDock: buildDockShowsPlacementPreview(),
      compactDockChrome:
        buildBottomDockTools.querySelector(
          ".hud-build-bottom-dock__terrain-shape-card"
        ) !== null,
    });
    syncBuildDockPreviewSatelliteVisibility();
    syncBuildDockPreviewCaption();
    if (showSelectionPreview) {
      queueDockInspectorPreviewRelayout("selection");
    } else if (showPlacementPreview) {
      queueDockInspectorPreviewRelayout("placement");
    }
  }

  function barIsPlainCube(): boolean {
    return (
      !barHexCb.checked &&
      !barPyramidCb.checked &&
      !barSphereCb.checked &&
      !barRampCb.checked
    );
  }

  function panelIsPlainCube(): boolean {
    if (!panelHexCb || !panelPyramidCb || !panelSphereCb || !panelRampCb) {
      return false;
    }
    return (
      !panelHexCb.checked &&
      !panelPyramidCb.checked &&
      !panelSphereCb.checked &&
      !panelRampCb.checked
    );
  }

  function buildDockPassableToggleApplicable(): boolean {
    if (!isBuildObjectSelectionActive()) return false;
    if (!panelCollisionToggle || panelCollisionToggle.hidden) return false;
    return true;
  }

  /** A plain, editable block is selected (so its gold/mineable state can be toggled). */
  function buildDockClaimSelectionApplicable(): boolean {
    return buildDockPassableToggleApplicable() && !panelObjectEditGate && !panelObjectEditUnlockPad;
  }

  function buildDockWalkThroughIconMarkup(passable: boolean): string {
    return nimiqIconifyMarkup(passable ? "eyeslash" : "eye", {
      width: 14,
      height: 14,
      class: "hud-build-bottom-dock__rotate-icon",
    });
  }

  function syncBuildDockWalkThroughBtn(passable: boolean): void {
    buildDockWalkThroughBtn.innerHTML = buildDockWalkThroughIconMarkup(passable);
    buildDockWalkThroughBtn.setAttribute(
      "aria-pressed",
      passable ? "true" : "false"
    );
    buildDockWalkThroughBtn.classList.toggle(
      "hud-build-bottom-dock__rotate--walk-through-active",
      passable
    );
    buildDockWalkThroughBtn.title = passable
      ? "Walk-through. Activate for solid collision."
      : "Solid. Activate for walk-through.";
    buildDockWalkThroughBtn.setAttribute(
      "aria-label",
      passable
        ? "Walk-through, no collision. Activate for solid collision."
        : "Solid collision. Activate for walk-through."
    );
  }

  function buildDockRotateApplicable(): boolean {
    if (
      prefabToolActive &&
      objectPrefabAuthoring.isPlaceModeActive() &&
      objectPrefabAuthoring.getSelectedDesign()
    ) {
      return true;
    }
    if (objectPanel && billboardSelectionRotateHandler) return true;
    if (
      objectPanel &&
      panelRampCb?.checked &&
      rampDirRow &&
      !rampDirRow.hidden
    ) {
      return true;
    }
    if (!buildBlockBar.hidden && barRampCb.checked) return true;
    if (objectPanel && panelIsPlainCube()) return true;
    if (!buildBlockBar.hidden && barIsPlainCube()) return true;
    return false;
  }

  function syncBuildDockRotateChrome(): void {
    const roomEdit =
      hudPlayMode === "floor" ||
      (hudPlayMode === "build" && buildEditKindSelect.value === "room");
    const selection = isBuildObjectSelectionActive();
    const rotate = buildDockRotateApplicable() && !voxelTextModeActive;
    const prefabTouchPlace =
      !roomEdit &&
      prefabToolActive &&
      objectPrefabAuthoring.isPlaceModeActive() &&
      coarsePointerBuildUi();
    const showScope =
      !roomEdit &&
      buildToggleBtn.getAttribute("aria-pressed") === "true" &&
      (selection || rotate || prefabTouchPlace);
    buildDockRotateScope.hidden = !showScope;
    buildDockDeleteBtn.hidden = !selection;
    buildDockMoveBtn.hidden = !selection || !billboardSelectionMoveHandler;
    const walkThrough = buildDockPassableToggleApplicable();
    buildDockWalkThroughBtn.hidden = !walkThrough;
    if (walkThrough) {
      syncBuildDockWalkThroughBtn(getPanelPassable());
    }
    const showPrefabPlaceActions =
      prefabTouchPlace && prefabPlacePreviewArmed;
    buildDockPrefabPlaceBtn.hidden = !showPrefabPlaceActions;
    buildDockPrefabCancelBtn.hidden = !showPrefabPlaceActions;
    buildDockPrefabPlaceBtn.disabled = !prefabPlacePreviewCanConfirm;
    buildDockRotateCcw.hidden = !rotate && !prefabTouchPlace;
    buildDockRotateCw.hidden = !rotate && !prefabTouchPlace;
    const gatePermissions = panelObjectEditGate;
    buildDockGatePermissionsBtn.hidden = !gatePermissions;
    buildDockGatePermissionsBtn.disabled = !panelOnEditGateAcl;
    const cubeRotate =
      rotate &&
      ((objectPanel && panelIsPlainCube()) ||
        (!buildBlockBar.hidden && barIsPlainCube()));
    const rotTitle = cubeRotate
      ? "Rotate cube left (Y axis)"
      : "Rotate counter-clockwise";
    buildDockRotateCcw.title = rotTitle;
    buildDockRotateCcw.setAttribute("aria-label", rotTitle);
    buildDockRotateCw.title = cubeRotate
      ? "Rotate cube right (Y axis)"
      : "Rotate clockwise";
    buildDockRotateCw.setAttribute(
      "aria-label",
      cubeRotate ? "Rotate cube right (Y axis)" : "Rotate clockwise"
    );
    syncBuildDockClaimToggle();
    try {
      syncBhbPill();
    } catch {
      /* hotbar chrome not constructed yet during HUD init */
    }
  }

  function applyBuildDockRotate(delta: -1 | 1): boolean {
    if (
      prefabToolActive &&
      objectPrefabAuthoring.isPlaceModeActive() &&
      prefabPlaceRotateHandler
    ) {
      prefabPlaceRotateHandler(delta);
      return true;
    }
    if (objectPanel && billboardSelectionRotateHandler) {
      billboardSelectionRotateHandler(delta);
      return true;
    }
    if (
      objectPanel &&
      panelRampCb?.checked &&
      rampDirRow &&
      !rampDirRow.hidden
    ) {
      panelRampDir = (panelRampDir + delta + 4) % 4;
      emitPanelProps();
      return true;
    }
    if (!buildBlockBar.hidden && barRampCb.checked) {
      rotateBarRamp(delta);
      return true;
    }
    if (objectPanel && panelIsPlainCube()) {
      if (!tileInspectorCubeRotYInput) return false;
      applyTileInspectorCubeRotYValue(
        bumpCubeRotStep(Number(tileInspectorCubeRotYInput.value), delta)
      );
      return true;
    }
    if (!buildBlockBar.hidden && barIsPlainCube()) {
      if (!tileInspectorCubeRotYInput) return false;
      applyTileInspectorCubeRotYValue(
        bumpCubeRotStep(Number(tileInspectorCubeRotYInput.value), delta)
      );
      return true;
    }
    return false;
  }

  modeSidebarBuildMount.appendChild(buildBlockBar);

  const teleporterSection = buildBlockBar.querySelector(
    "#build-block-bar-teleporter"
  ) as HTMLElement | null;
  let buildToolChangeHandler:
    | ((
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
          | "dice"
          | "prefab"
      ) => void)
    | null = null;

  const objectPanelAdvancedPopover = document.createElement("div");
  objectPanelAdvancedPopover.id = "build-object-panel-advanced";
  objectPanelAdvancedPopover.className = "build-object-panel-advanced";
  objectPanelAdvancedPopover.setAttribute("role", "dialog");
  objectPanelAdvancedPopover.setAttribute("aria-label", "More block options");
  objectPanelAdvancedPopover.hidden = true;
  ui.appendChild(objectPanelAdvancedPopover);

  const objectPanelContextPopover = document.createElement("div");
  objectPanelContextPopover.id = "build-object-panel-context";
  objectPanelContextPopover.className = "build-object-panel-context";
  objectPanelContextPopover.hidden = true;
  objectPanelContextPopover.setAttribute("role", "dialog");
  objectPanelContextPopover.setAttribute(
    "aria-label",
    "Selected object"
  );
  ui.appendChild(objectPanelContextPopover);

  const barClaimToggle = barAdvancedPopover.querySelector(
    ".build-block-bar__claim-toggle"
  ) as HTMLButtonElement;
  const barExperimentalOnly = barAdvancedPopover.querySelector(
    ".build-block-bar__experimental-only"
  ) as HTMLElement;

  /** Reflect the claimable (gold mineable) flag on both the popover and inline dock toggles. */
  function applyClaimToggleUi(next: boolean): void {
    placementClaimable = next;
    barClaimToggle.setAttribute("aria-pressed", next ? "true" : "false");
    barClaimToggle.classList.toggle(
      "build-block-bar__claim-toggle--active",
      next
    );
    buildDockClaimToggle.setAttribute("aria-pressed", next ? "true" : "false");
    buildDockClaimToggle.classList.toggle(
      "hud-build-bottom-dock__rotate--claim-active",
      next
    );
  }

  /**
   * Inline dock gold toggle (admins only). When a plain block is selected it
   * edits that block's gold/mineable state; otherwise it controls the gold flag
   * for newly placed blocks.
   */
  function syncBuildDockClaimToggle(): void {
    const roomEdit =
      hudPlayMode === "floor" ||
      (hudPlayMode === "build" && buildEditKindSelect.value === "room");
    const selection = buildDockClaimSelectionApplicable();
    const blockTool =
      !signpostModeActive &&
      !voxelTextModeActive &&
      !teleporterModeActive &&
      !gateModeActive &&
      !unlockPadModeActive &&
      !billboardModeActive &&
      !prefabToolActive &&
      tileInspectorToolSelect.value === "block";
    const placementContext =
      buildToggleBtn.getAttribute("aria-pressed") === "true" &&
      buildEditKindSelect.value !== "room" &&
      blockTool;
    const show =
      placementIsAdmin && !roomEdit && (selection || placementContext);
    buildDockClaimToggle.hidden = !show;
    const pressed = selection ? panelClaimable : placementClaimable;
    buildDockClaimToggle.setAttribute("aria-pressed", pressed ? "true" : "false");
    buildDockClaimToggle.classList.toggle(
      "hud-build-bottom-dock__rotate--claim-active",
      pressed
    );
    buildDockClaimToggle.title = selection
      ? pressed
        ? "Gold mineable block. Click to make it a normal block."
        : "Make this block gold + mineable (admin)"
      : "Place gold, mineable blocks (admin)";
  }
  const barHexCb = buildBlockBar.querySelector(
    ".build-block-bar__hex"
  ) as HTMLInputElement;
  const barPyramidCb = buildBlockBar.querySelector(
    ".build-block-bar__pyramid"
  ) as HTMLInputElement;
  const barSphereCb = buildBlockBar.querySelector(
    ".build-block-bar__sphere"
  ) as HTMLInputElement;
  const barRampCb = buildBlockBar.querySelector(
    ".build-block-bar__ramp"
  ) as HTMLInputElement;
  const barRampDirRow = barAdvancedPopover.querySelector(
    ".build-block-bar__ramp-dir-row"
  ) as HTMLElement;
  const barRampRotCCW = barAdvancedPopover.querySelector(
    ".build-block-bar__ramp-ccw"
  ) as HTMLButtonElement;
  const barRampRotCW = barAdvancedPopover.querySelector(
    ".build-block-bar__ramp-cw"
  ) as HTMLButtonElement;
  let barRampDir = 0;
  const barAdvancedToggle = buildBlockBar.querySelector(
    ".build-block-bar__advanced-toggle"
  ) as HTMLButtonElement | null;
  const tileInspectorToolSelect = buildBlockBar.querySelector(
    "#tile-inspector-tool"
  ) as HTMLSelectElement;
  const tileInspectorRoot = buildBlockBar.querySelector(
    ".tile-inspector"
  ) as HTMLElement;
  const tileInspectorHeightInput = buildBlockBar.querySelector(
    "#tile-inspector-height"
  ) as HTMLInputElement;
  const tileInspectorHeightVal = buildBlockBar.querySelector(
    "#tile-inspector-height-val"
  ) as HTMLElement;
  const tileInspectorHeightDec = buildBlockBar.querySelector(
    "#tile-inspector-height-dec"
  ) as HTMLButtonElement | null;
  const tileInspectorHeightInc = buildBlockBar.querySelector(
    "#tile-inspector-height-inc"
  ) as HTMLButtonElement | null;
  const buildDockBillboardEditBtn = buildBlockBar.querySelector(
    "#build-dock-billboard-edit"
  ) as HTMLButtonElement | null;
  const buildDockUnlockPadSummaryEl = buildBlockBar.querySelector(
    "#build-dock-unlock-pad-summary"
  ) as HTMLElement | null;
  const buildDockUnlockPadEditBtn = buildBlockBar.querySelector(
    "#build-dock-unlock-pad-edit"
  ) as HTMLButtonElement | null;
  const tileInspectorAttentionHoverInput = buildBlockBar.querySelector(
    "#tile-inspector-attention-hover"
  ) as HTMLInputElement | null;
  const tileInspectorAttentionHoverVal = buildBlockBar.querySelector(
    "#tile-inspector-attention-hover-val"
  ) as HTMLElement | null;
  const tileInspectorAttentionHoverDec = buildBlockBar.querySelector(
    "#tile-inspector-attention-hover-dec"
  ) as HTMLButtonElement | null;
  const tileInspectorAttentionHoverInc = buildBlockBar.querySelector(
    "#tile-inspector-attention-hover-inc"
  ) as HTMLButtonElement | null;
  const tileInspectorAttentionSizeInput = buildBlockBar.querySelector(
    "#tile-inspector-attention-size"
  ) as HTMLInputElement | null;
  const tileInspectorAttentionSizeVal = buildBlockBar.querySelector(
    "#tile-inspector-attention-size-val"
  ) as HTMLElement | null;
  const tileInspectorAttentionSizeDec = buildBlockBar.querySelector(
    "#tile-inspector-attention-size-dec"
  ) as HTMLButtonElement | null;
  const tileInspectorAttentionSizeInc = buildBlockBar.querySelector(
    "#tile-inspector-attention-size-inc"
  ) as HTMLButtonElement | null;
  let unlockPadDraftAmountLuna = "100000";
  let unlockPadDraftRecipient = "";
  let unlockPadDraftButtonLabel = "Unlock";
  let unlockPadDraftProofMode: "optimistic" | "payment_intent" =
    "payment_intent";
  let unlockPadSettingsRoomId = "";
  let signpostModeActive = false;
  let voxelTextModeActive = false;
  let prefabToolActive = false;
  let prefabPlaceRotateHandler: ((delta: -1 | 1) => void) | null = null;
  let prefabPlaceConfirmHandler: (() => void) | null = null;
  let prefabPlaceCancelHandler: (() => void) | null = null;
  let prefabPlacePreviewArmed = false;
  let prefabPlacePreviewCanConfirm = false;

  function coarsePointerBuildUi(): boolean {
    if (typeof window === "undefined") return false;
    return (
      !window.matchMedia("(hover: hover)").matches ||
      !window.matchMedia("(pointer: fine)").matches
    );
  }
  let prefabSnapshotForThumb:
    | ((designId: string) => import("../game/designFootprint.js").DesignSnapshotV1 | null)
    | null = null;
  const objectPrefabAuthoring = createObjectPrefabAuthoringUi();
  {
    const prefabCapturePreviewSlot = hueDockBlockPreview.querySelector(
      "#tile-inspector-preview-prefab-capture-slot"
    ) as HTMLElement | null;
    const prefabCapturePreviewImg = hueDockBlockPreview.querySelector(
      "#tile-inspector-prefab-capture-preview-img"
    ) as HTMLImageElement | null;
    if (prefabCapturePreviewSlot && prefabCapturePreviewImg) {
      objectPrefabAuthoring.bindSavePreviewHost(
        prefabCapturePreviewSlot,
        prefabCapturePreviewImg
      );
    }
  }
  objectPrefabAuthoring.onSaveCapturePreviewChange(() => {
    syncBuildDockPreviewCaption();
    syncBuildDockPreviewSatelliteVisibility();
  });
  const prefabDockPicker = createPrefabDockPickerUi();
  letter.appendChild(objectPrefabAuthoring.root);
  letter.appendChild(prefabDockPicker.root);
  /** Teleporter tool: place pending tiles; configure destination via object panel. */
  let teleporterModeActive = false;
  /** Gate tool: solid block with authorized opener and exit neighbor. */
  let gateModeActive = false;
  /** Unlock Pad tool: solid block with payment unlock config (admin-only). */
  let unlockPadModeActive = false;
  /** Attention Marker tool: co-occupying visual cue (admin-only). */
  let attentionMarkerModeActive = false;
  /** Sale Display tool: admin-only unbound pedestal place. */
  let saleDisplayModeActive = false;
  /** Patrons board tool (admin-only). */
  let patronsBoardModeActive = false;
  let diceModeActive = false;
  let attentionMarkerHoverHeight = 1;
  let attentionMarkerHoverHeightHandler: ((h: number) => void) | null = null;
  let attentionMarkerSizePercent = 100;
  let attentionMarkerSizePercentHandler: ((p: number) => void) | null = null;
  let billboardModeActive = false;
  // worldcup: standalone "place a soccer ball" mode (isolated from the core tool union)
  let worldcupBallModeActive = false;
  let teleporterSelectionDockActive = false;
  function syncTeleporterDockSectionVisibility(): void {
    if (!teleporterSection) return;
    teleporterSection.hidden =
      !teleporterModeActive && !teleporterSelectionDockActive;
    const dock = teleporterSection.querySelector(
      "#tile-inspector-teleporter-dock"
    ) as HTMLElement | null;
    if (dock) dock.hidden = !teleporterSelectionDockActive;
  }

  function syncPlacementInspectorPreviewGame(): void {
    const g = inspectorPreviewGameRef;
    if (!g) return;
    if (
      !teleporterModeActive &&
      !gateModeActive &&
      !unlockPadModeActive &&
      !attentionMarkerModeActive &&
      !billboardModeActive &&
      !diceModeActive &&
      !signpostModeActive
    ) {
      g.setPlacementInspectorPreviewKind("block");
      return;
    }
    if (teleporterModeActive) {
      g.setPlacementInspectorPreviewKind("teleporter");
    } else if (gateModeActive) {
      g.setPlacementInspectorPreviewKind("gate");
    } else if (unlockPadModeActive) {
      g.setPlacementInspectorPreviewKind("unlock-pad");
    } else if (attentionMarkerModeActive) {
      g.setPlacementInspectorPreviewKind("attention-marker");
    } else if (billboardModeActive) {
      g.setPlacementInspectorPreviewKind("billboard");
    } else if (diceModeActive) {
      g.setPlacementInspectorPreviewKind("dice");
    } else {
      g.setPlacementInspectorPreviewKind("signpost");
    }
  }

  type BuildDockCategoryId = "terrain" | "props" | "buildings" | "prefab";
  /* Internal ids kept for main.ts / persisted callers; shown as Blocks / Interactive / Display / Prefabs. */
  const BUILD_DOCK_CATEGORY_ORDER: BuildDockCategoryId[] = [
    "terrain",
    "buildings",
    "props",
    "prefab",
  ];
  const BUILD_DOCK_CATEGORY_LABEL: Record<BuildDockCategoryId, string> = {
    terrain: "Blocks",
    buildings: "Interactive",
    props: "Display",
    prefab: "Prefabs",
  };
  const BUILD_DOCK_TOOLS: Record<
    BuildDockCategoryId,
    Array<"block" | "signpost" | "voxel-text" | "teleporter" | "billboard" | "gate" | "unlock-pad" | "attention-marker" | "sale-display" | "patrons-board" | "dice" | "prefab">
  > = {
    terrain: ["block"],
    buildings: ["teleporter", "gate", "dice", "unlock-pad", "attention-marker"],
    props: ["signpost", "voxel-text", "billboard", "sale-display", "patrons-board"],
    prefab: [],
  };
  let buildDockCategory: BuildDockCategoryId = "terrain";
  /**
   * Set when a hotbar Recent slot picks a tool from another category: the strip
   * stays on this category instead of jumping to the tool's home category.
   */
  let bhbPinnedCategory: BuildDockCategoryId | null = null;
  const buildBottomDock = document.createElement("div");
  buildBottomDock.className = "hud-build-bottom-dock bhb";
  buildBottomDock.hidden = true;
  const buildBottomDockStack = document.createElement("div");
  buildBottomDockStack.className = "bhb-stack";
  const buildBottomDockPreviewSatellite = document.createElement("div");
  buildBottomDockPreviewSatellite.className = "bhb-satellite";
  buildBottomDockPreviewSatellite.hidden = true;
  buildBottomDockPreviewSatellite.setAttribute(
    "aria-label",
    "Placement preview"
  );
  const buildDockPreviewSatelliteInner = document.createElement("div");
  buildDockPreviewSatelliteInner.className =
    "hud-build-bottom-dock__preview-satellite-inner";
  const buildDockPreviewSatellitePreview = document.createElement("div");
  buildDockPreviewSatellitePreview.className =
    "hud-build-bottom-dock__preview-satellite-gl";
  buildDockPreviewSatelliteInner.appendChild(buildDockPreviewSatellitePreview);
  buildBottomDockPreviewSatellite.appendChild(buildDockPreviewSatelliteInner);
  const buildBottomDockPanel = document.createElement("div");
  buildBottomDockPanel.className = "bhb-bar";
  buildBottomDockPanel.setAttribute("role", "toolbar");
  buildBottomDockPanel.setAttribute("aria-label", "Build hotbar");
  /* ---- Build hotbar chrome (category switcher, recents, color, options) ---- */
  const bhbCatBtn = document.createElement("button");
  bhbCatBtn.type = "button";
  bhbCatBtn.className = "bhb-cat";
  bhbCatBtn.setAttribute("aria-haspopup", "menu");
  bhbCatBtn.setAttribute("aria-expanded", "false");
  bhbCatBtn.title = "Switch category (Shift+1–6)";
  const bhbCatIcon = document.createElement("span");
  bhbCatIcon.className = "bhb-cat-icon";
  bhbCatIcon.setAttribute("aria-hidden", "true");
  bhbCatIcon.innerHTML = `<svg viewBox="0 0 16 16" width="14" height="14"><rect x="1.5" y="1.5" width="5" height="5" rx="1.2" fill="currentColor"/><rect x="9.5" y="1.5" width="5" height="5" rx="1.2" fill="currentColor" opacity=".55"/><rect x="1.5" y="9.5" width="5" height="5" rx="1.2" fill="currentColor" opacity=".55"/><rect x="9.5" y="9.5" width="5" height="5" rx="1.2" fill="currentColor"/></svg>`;
  const bhbCatLabel = document.createElement("span");
  bhbCatLabel.className = "bhb-cat-label";
  bhbCatLabel.textContent = "Blocks";
  const bhbCatCaret = document.createElement("span");
  bhbCatCaret.className = "bhb-cat-caret";
  bhbCatCaret.setAttribute("aria-hidden", "true");
  bhbCatCaret.innerHTML = `<svg viewBox="0 0 10 10" width="9" height="9"><path d="M2 6.5 5 3.5 8 6.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  bhbCatBtn.append(bhbCatIcon, bhbCatLabel, bhbCatCaret);
  const bhbExperienceBtn = document.createElement("button");
  bhbExperienceBtn.type = "button";
  bhbExperienceBtn.className = "bhb-cat";
  bhbExperienceBtn.hidden = true;
  const bhbExperienceIcon = document.createElement("span");
  bhbExperienceIcon.className = "bhb-cat-icon";
  bhbExperienceIcon.append(hudBarIcon("courses"));
  const bhbExperienceLabel = document.createElement("span");
  bhbExperienceBtn.append(bhbExperienceIcon, bhbExperienceLabel);
  bhbExperienceBtn.addEventListener("click", () => worldPanelHandler("courses"));
  const bhbCatMenu = document.createElement("div");
  bhbCatMenu.className = "bhb-menu";
  bhbCatMenu.hidden = true;
  bhbCatMenu.setAttribute("role", "menu");
  bhbCatMenu.setAttribute("aria-label", "Build categories");
  const bhbRecent = document.createElement("div");
  bhbRecent.className = "bhb-recent";
  bhbRecent.setAttribute("role", "group");
  bhbRecent.setAttribute("aria-label", "Recently used");
  const bhbColorBtn = document.createElement("button");
  bhbColorBtn.type = "button";
  bhbColorBtn.className = "bhb-color";
  bhbColorBtn.hidden = true;
  bhbColorBtn.setAttribute("aria-label", "Color");
  bhbColorBtn.title = "Color (Tab for all options)";
  const bhbColorDot = document.createElement("span");
  bhbColorDot.className = "bhb-color-dot";
  bhbColorDot.setAttribute("aria-hidden", "true");
  bhbColorBtn.appendChild(bhbColorDot);
  const bhbMoreBtn = document.createElement("button");
  bhbMoreBtn.type = "button";
  bhbMoreBtn.className = "bhb-more";
  bhbMoreBtn.setAttribute("aria-label", "Options");
  bhbMoreBtn.setAttribute("aria-expanded", "false");
  bhbMoreBtn.title = "Options (Tab)";
  bhbMoreBtn.innerHTML = `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M2 4h7M13 4h1M2 12h1M7 12h7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="11" cy="4" r="2" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="5" cy="12" r="2" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>`;
  const bhbOptions = document.createElement("div");
  bhbOptions.className = "bhb-options";
  bhbOptions.setAttribute("role", "dialog");
  bhbOptions.setAttribute("aria-label", "Build options");
  const bhbSepA = document.createElement("span");
  bhbSepA.className = "bhb-sep";
  const bhbSepB = document.createElement("span");
  bhbSepB.className = "bhb-sep bhb-sep--tail";
  const buildBottomDockDeselectBtn = document.createElement("button");
  buildBottomDockDeselectBtn.type = "button";
  buildBottomDockDeselectBtn.className = "hud-build-bottom-dock__deselect";
  buildBottomDockDeselectBtn.hidden = true;
  buildBottomDockDeselectBtn.setAttribute("aria-label", "Deselect object");
  buildBottomDockDeselectBtn.title = "Deselect";
  buildBottomDockDeselectBtn.innerHTML = nimiqIconUseMarkup("nq-cross", {
    width: 14,
    height: 14,
    class: "hud-build-bottom-dock__deselect-icon",
  });
  buildDockPreviewSatelliteInner.appendChild(buildBottomDockDeselectBtn);
  const buildBottomDockTabs = document.createElement("div");
  /* Legacy tab rows stay in the DOM as state holders; the hotbar category menu drives them. */
  buildBottomDockTabs.className = "bhb-legacy-tabs";
  buildBottomDockTabs.setAttribute("role", "toolbar");
  buildBottomDockTabs.setAttribute("aria-label", "Build toolbar");
  const buildBottomDockCategoryTabs = document.createElement("div");
  buildBottomDockCategoryTabs.className = "hud-build-bottom-dock__category-tabs";
  buildBottomDockCategoryTabs.setAttribute("role", "tablist");
  buildBottomDockCategoryTabs.setAttribute("aria-label", "Build categories");
  const buildDockTabByCategory = new Map<
    BuildDockCategoryId,
    HTMLButtonElement
  >();
  /** Objects-scope category tabs: Terrain / Props / Buildings / Prefab (keys 1–4 while dock open). */
  function applyBuildDockCategory(cat: BuildDockCategoryId): boolean {
    if (buildBottomDock.hidden) return false;
    if (!roomAllowPlaceBlocks) return false;
    bhbPinnedCategory = null;
    if (buildEditKindSelect.value !== "objects") {
      buildEditKindSelect.value = "objects";
      syncBuildEditKindTriggerFromSelect();
      onBuildEditKindChanged();
    }
    buildDockCategory = cat;
    for (const [c, b] of buildDockTabByCategory) {
      const on = c === cat;
      b.setAttribute("aria-selected", on ? "true" : "false");
      b.classList.toggle("hud-build-bottom-dock__tab--active", on);
    }
    if (cat === "prefab") {
      if (tileInspectorToolSelect.value !== "prefab") {
        tileInspectorToolSelect.value = "prefab";
        tileInspectorToolSelect.dispatchEvent(
          new Event("change", { bubbles: true })
        );
      } else {
        syncBuildDockToolStrip();
        syncBuildDockContextParams();
      }
      return true;
    }
    const tools = BUILD_DOCK_TOOLS[cat];
    const curTool = tileInspectorToolSelect.value as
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
      | "dice"
      | "prefab";
    if (
      tools.length > 0 &&
      !tools.includes(curTool as (typeof tools)[number])
    ) {
      const first = tools[0]!;
      tileInspectorToolSelect.value = first;
      tileInspectorToolSelect.dispatchEvent(
        new Event("change", { bubbles: true })
      );
    } else {
      syncBuildDockToolStrip();
    }
    return true;
  }
  for (const cat of BUILD_DOCK_CATEGORY_ORDER) {
    const tab = document.createElement("button");
    tab.type = "button";
    tab.className = "hud-build-bottom-dock__tab";
    tab.setAttribute("role", "tab");
    tab.dataset.category = cat;
    tab.textContent = BUILD_DOCK_CATEGORY_LABEL[cat].toUpperCase();
    const hotkey = String(BUILD_DOCK_CATEGORY_ORDER.indexOf(cat) + 1);
    tab.title = `${BUILD_DOCK_CATEGORY_LABEL[cat]} (${hotkey})`;
    tab.setAttribute("aria-keyshortcuts", hotkey);
    tab.setAttribute("aria-selected", cat === buildDockCategory ? "true" : "false");
    if (cat === buildDockCategory) {
      tab.classList.add("hud-build-bottom-dock__tab--active");
    }
    tab.addEventListener("click", () => {
      applyBuildDockCategory(cat);
    });
    buildDockTabByCategory.set(cat, tab);
    buildBottomDockCategoryTabs.appendChild(tab);
  }
  buildBottomDockTabs.appendChild(buildBottomDockCategoryTabs);

  type BuildDockRoomCategoryId = "floor" | "roomSettings";
  const BUILD_DOCK_ROOM_CATEGORY_ORDER: BuildDockRoomCategoryId[] = [
    "floor",
    "roomSettings",
  ];
  const BUILD_DOCK_ROOM_CATEGORY_LABEL: Record<BuildDockRoomCategoryId, string> =
    {
      floor: "Floor",
      roomSettings: "Room settings",
    };
  let buildDockRoomCategory: BuildDockRoomCategoryId = "floor";
  const buildBottomDockRoomCategoryTabs = document.createElement("div");
  buildBottomDockRoomCategoryTabs.className =
    "hud-build-bottom-dock__category-tabs hud-build-bottom-dock__category-tabs--room";
  buildBottomDockRoomCategoryTabs.setAttribute("role", "tablist");
  buildBottomDockRoomCategoryTabs.setAttribute(
    "aria-label",
    "Room build categories"
  );
  buildBottomDockRoomCategoryTabs.hidden = true;
  const buildDockRoomTabByCategory = new Map<
    BuildDockRoomCategoryId,
    HTMLButtonElement
  >();
  for (const cat of BUILD_DOCK_ROOM_CATEGORY_ORDER) {
    const tab = document.createElement("button");
    tab.type = "button";
    tab.className = "hud-build-bottom-dock__tab";
    tab.setAttribute("role", "tab");
    tab.dataset.roomCategory = cat;
    tab.textContent = BUILD_DOCK_ROOM_CATEGORY_LABEL[cat].toUpperCase();
    tab.setAttribute(
      "aria-selected",
      cat === buildDockRoomCategory ? "true" : "false"
    );
    if (cat === buildDockRoomCategory) {
      tab.classList.add("hud-build-bottom-dock__tab--active");
    }
    tab.addEventListener("click", () => {
      buildDockRoomCategory = cat;
      for (const [c, b] of buildDockRoomTabByCategory) {
        const on = c === cat;
        b.setAttribute("aria-selected", on ? "true" : "false");
        b.classList.toggle("hud-build-bottom-dock__tab--active", on);
      }
      setBuildDockRoomBgPopoverOpen(false);
      syncBuildDockRoomCategoryChrome();
      syncBuildDockToolStrip();
      requestAnimationFrame(() => updateBuildBottomDockInset());
    });
    buildDockRoomTabByCategory.set(cat, tab);
    buildBottomDockRoomCategoryTabs.appendChild(tab);
  }
  buildBottomDockTabs.appendChild(buildBottomDockRoomCategoryTabs);
  buildBottomDockTabs.appendChild(buildEditKindWrap);

  const buildBottomDockRowA = document.createElement("div");
  buildBottomDockRowA.className = "bhb-row";
  const buildBottomDockTools = document.createElement("div");
  buildBottomDockTools.className = "bhb-tools";
  buildBottomDockTools.setAttribute("role", "group");
  buildBottomDockTools.setAttribute("aria-label", "Placement items");
  const buildBottomDockToolsEmpty = document.createElement("div");
  buildBottomDockToolsEmpty.className = "hud-build-bottom-dock__tools-empty";
  buildBottomDockToolsEmpty.textContent = "Nothing in this category yet.";
  buildBottomDockToolsEmpty.hidden = true;
  buildBottomDockTools.appendChild(buildBottomDockToolsEmpty);
  const buildDockRoomSettingsPanel = document.createElement("div");
  buildDockRoomSettingsPanel.className =
    "hud-build-bottom-dock__room-settings";
  buildDockRoomSettingsPanel.hidden = true;
  buildDockRoomSettingsPanel.setAttribute("role", "group");
  buildDockRoomSettingsPanel.setAttribute("aria-label", "Room settings");
  const buildDockRoomBgSettingRow = document.createElement("div");
  buildDockRoomBgSettingRow.className =
    "hud-build-bottom-dock__room-setting";
  const buildDockRoomBgLabel = document.createElement("span");
  buildDockRoomBgLabel.className = "hud-build-bottom-dock__room-setting-label";
  buildDockRoomBgLabel.textContent = "Room BG Color";
  const buildDockRoomBgSwatch = document.createElement("button");
  buildDockRoomBgSwatch.type = "button";
  buildDockRoomBgSwatch.className = "hud-build-bottom-dock__room-bg-swatch";
  buildDockRoomBgSwatch.setAttribute("aria-label", "Room background color");
  buildDockRoomBgSwatch.setAttribute("aria-haspopup", "dialog");
  buildDockRoomBgSwatch.setAttribute("aria-expanded", "false");
  buildDockRoomBgSwatch.title = "Change room background color";
  const buildDockRoomBgSwatchFill = document.createElement("span");
  buildDockRoomBgSwatchFill.className =
    "hud-build-bottom-dock__room-bg-swatch-fill";
  buildDockRoomBgSwatchFill.setAttribute("aria-hidden", "true");
  buildDockRoomBgSwatchFill.style.background = `hsl(${ROOM_BG_HUE_DEFAULT_RING} 42% 11%)`;
  buildDockRoomBgSwatch.appendChild(buildDockRoomBgSwatchFill);
  buildDockRoomBgSettingRow.append(
    buildDockRoomBgLabel,
    buildDockRoomBgSwatch
  );
  buildDockRoomSettingsPanel.appendChild(buildDockRoomBgSettingRow);
  // Join Spawn lives on Floor → SPAWN; keep deployables here for wallet rooms.
  roomDeployablesRow.classList.add(
    "hud-build-bottom-dock__room-deployables"
  );
  buildDockRoomSettingsPanel.appendChild(roomDeployablesRow);

  const buildBottomDockContext = document.createElement("aside");
  buildBottomDockContext.className = "bhb-context";
  buildBottomDockContext.setAttribute("aria-label", "Placement details");
  buildBottomDockContext.innerHTML = `
    <div class="bhb-context-grid">
      <div class="bhb-context-mods">
        <div class="bhb-context-top">
          <span class="bhb-place" id="hud-build-dock-place">Cube</span>
        </div>
      </div>
      <div class="bhb-context-color" aria-label="Color"></div>
    </div>
  `;
  const buildDockPlaceEl = buildBottomDockContext.querySelector(
    "#hud-build-dock-place"
  ) as HTMLElement;
  let objectSelectionDismissHandler: (() => void) | null = null;
  let objectSelectionDeleteHandler: (() => void) | null = null;
  let billboardSelectionEditHandler: (() => void) | null = null;
  let billboardSelectionMoveHandler: (() => void) | null = null;
  let billboardSelectionRotateHandler: ((delta: -1 | 1) => void) | null = null;

  function isBuildObjectSelectionActive(): boolean {
    return objectPanel !== null;
  }

  function buildDockSelectionPreviewCaption(): string | null {
    if (!isBuildObjectSelectionActive()) return null;
    if (
      objectPanelContextPopover.classList.contains(
        "build-object-panel-context--teleporter"
      )
    ) {
      return "Teleporter";
    }
    if (
      objectPanelContextPopover.classList.contains(
        "build-object-panel-context--billboard"
      )
    ) {
      return "Billboard";
    }
    if (panelObjectEditGate) return "Gate";
    if (panelObjectEditUnlockPad) return "Unlock Pad";
    if (panelObjectEditAttentionMarker) return "Attention Marker";
    const live = buildLivePanelObstacleProps();
    if (live) {
      return dockTerrainShapeLabel(
        dockTerrainShapeActiveId({
          hex: live.hex,
          pyramid: live.pyramid,
          sphere: live.sphere,
          ramp: live.ramp,
        })
      );
    }
    return null;
  }

  function syncBuildDockPreviewCaption(): void {
    const prefabSaveActive =
      prefabToolActive && objectPrefabAuthoring.isSaveModeActive();
    const prefabPlacePreviewActive = prefabPlaceSelectionPreviewActive();
    const placeDesign = prefabPlacePreviewActive
      ? objectPrefabAuthoring.getSelectedDesign()
      : null;
    const text = prefabSaveActive
      ? objectPrefabAuthoring.statsEl.textContent.trim() || null
      : placeDesign
        ? `${placeDesign.name} · ${placeDesign.footprintW}×${placeDesign.footprintD}`
        : buildDockSelectionPreviewCaption();
    for (const slotId of [
      "tile-inspector-preview-placement-slot",
      "tile-inspector-preview-selection-slot",
      "tile-inspector-preview-prefab-capture-slot",
    ] as const) {
      const slot = hueDockBlockPreview.querySelector(
        `#${slotId}`
      ) as HTMLElement | null;
      if (!slot) continue;
      const cap = slot.querySelector(
        ".tile-inspector__preview-caption"
      ) as HTMLElement | null;
      if (!cap) continue;
      const show = !slot.hidden && text !== null;
      cap.hidden = !show;
      cap.setAttribute("aria-hidden", show ? "false" : "true");
      cap.textContent = show ? text : "";
    }
  }

  function syncBuildDockDeselectChrome(): void {
    const show = !buildBottomDock.hidden;
    buildBottomDockDeselectBtn.hidden = !show;
    const selectionActive = isBuildObjectSelectionActive();
    buildBottomDockDeselectBtn.setAttribute(
      "aria-label",
      selectionActive ? "Deselect object" : "Close build menu"
    );
    buildBottomDockDeselectBtn.title = selectionActive
      ? "Deselect"
      : "Close build";
    /* Hotbar: Deselect lives on the selection toolbar; otherwise it is the bar's close. */
    const mountTarget = selectionActive ? bhbPill : buildBottomDockPanel;
    if (buildBottomDockDeselectBtn.parentElement !== mountTarget) {
      mountTarget.appendChild(buildBottomDockDeselectBtn);
    }
    try {
      syncBhbPill();
    } catch {
      /* init */
    }
  }

  function syncBuildDockSelectionChrome(): void {
    const on = isBuildObjectSelectionActive();
    buildDockPreviewSatelliteInner.classList.toggle(
      "hud-build-bottom-dock__preview-satellite-inner--selection",
      on
    );
    buildBottomDockPanel.classList.toggle(
      "hud-build-bottom-dock__panel--selection",
      on
    );
    buildDockContextTop.hidden = on;
    syncBuildDockDeselectChrome();
    syncBuildDockRotateChrome();
    syncBuildDockTerrainShapeCardHighlights();
    syncBuildDockPreviewCaption();
    syncBuildDockFloorHueRowVisibility();
  }

  function dismissBuildObjectSelection(): void {
    if (!isBuildObjectSelectionActive()) return;
    objectSelectionDismissHandler?.();
  }

  function closeBuildMenu(): void {
    resetBuildEditScopeToObjects();
    if (hudPlayMode !== "walk") {
      playModeHandler("walk");
    }
  }

  const onBuildDockDeselectPointer = (e: Event): void => {
    e.preventDefault();
    e.stopPropagation();
    if (isBuildObjectSelectionActive()) {
      dismissBuildObjectSelection();
      return;
    }
    closeBuildMenu();
  };
  buildBottomDockDeselectBtn.addEventListener("pointerdown", onBuildDockDeselectPointer);
  buildBottomDockDeselectBtn.addEventListener("click", onBuildDockDeselectPointer);

  const onBuildDockRotatePointer = (delta: -1 | 1) => (e: Event): void => {
    e.preventDefault();
    e.stopPropagation();
    if (buildDockRotateScope.hidden) return;
    applyBuildDockRotate(delta);
  };
  buildDockRotateCcw.addEventListener(
    "pointerdown",
    onBuildDockRotatePointer(-1)
  );
  buildDockRotateCw.addEventListener("pointerdown", onBuildDockRotatePointer(1));

  const onBuildDockGatePermissionsPointer = (e: Event): void => {
    e.preventDefault();
    e.stopPropagation();
    if (buildDockGatePermissionsBtn.hidden || buildDockGatePermissionsBtn.disabled) {
      return;
    }
    panelOnEditGateAcl?.();
  };
  buildDockGatePermissionsBtn.addEventListener(
    "pointerdown",
    onBuildDockGatePermissionsPointer
  );

  const onBuildDockWalkThroughPointer = (e: Event): void => {
    e.preventDefault();
    e.stopPropagation();
    if (buildDockWalkThroughBtn.hidden) return;
    syncPanelCollisionToggle(!getPanelPassable());
    emitPanelProps();
  };
  buildDockWalkThroughBtn.addEventListener(
    "pointerdown",
    onBuildDockWalkThroughPointer
  );

  const onBuildDockDeletePointer = (e: Event): void => {
    e.preventDefault();
    e.stopPropagation();
    if (buildDockDeleteBtn.hidden) return;
    objectSelectionDeleteHandler?.();
  };
  buildDockDeleteBtn.addEventListener("pointerdown", onBuildDockDeletePointer);
  buildDockDeleteBtn.addEventListener("click", onBuildDockDeletePointer);
  buildDockMoveBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    billboardSelectionMoveHandler?.();
  });
  const onBuildDockPrefabPlacePointer = (e: Event): void => {
    e.preventDefault();
    e.stopPropagation();
    if (buildDockPrefabPlaceBtn.hidden || buildDockPrefabPlaceBtn.disabled) {
      return;
    }
    prefabPlaceConfirmHandler?.();
  };
  buildDockPrefabPlaceBtn.addEventListener(
    "pointerdown",
    onBuildDockPrefabPlacePointer
  );
  buildDockPrefabPlaceBtn.addEventListener("click", onBuildDockPrefabPlacePointer);
  const onBuildDockPrefabCancelPointer = (e: Event): void => {
    e.preventDefault();
    e.stopPropagation();
    if (buildDockPrefabCancelBtn.hidden) return;
    prefabPlaceCancelHandler?.();
  };
  buildDockPrefabCancelBtn.addEventListener(
    "pointerdown",
    onBuildDockPrefabCancelPointer
  );
  buildDockPrefabCancelBtn.addEventListener(
    "click",
    onBuildDockPrefabCancelPointer
  );
  const buildDockContextGrid = buildBottomDockContext.querySelector(
    ".bhb-context-grid"
  ) as HTMLElement;
  const buildDockContextColor = buildBottomDockContext.querySelector(
    ".bhb-context-color"
  ) as HTMLElement;
  buildDockContextColor.appendChild(barShapeColorRow);
  buildDockContextColor.appendChild(floorShapeColorRow);
  buildDockContextColor.appendChild(hueDock);

  const buildDockContextTop = buildBottomDockContext.querySelector(
    ".bhb-context-top"
  ) as HTMLElement;
  const buildDockContextMods = buildBottomDockContext.querySelector(
    ".bhb-context-mods"
  ) as HTMLElement;
  buildDockContextMods.prepend(buildDockRoomSettingsPanel);
  buildDockContextTop.insertAdjacentElement("afterend", tileInspectorRoot);
  if (teleporterSection) {
    tileInspectorRoot.insertAdjacentElement("afterend", teleporterSection);
  }
  buildDockContextMods.appendChild(objectPrefabAuthoring.dockPanel);
  let prefabDesignManageHandler:
    | ((
        action: import("./prefabDockPicker.js").PrefabDesignManageAction,
        design: import("../net/ws.js").DesignWire
      ) => void)
    | null = null;

  objectPrefabAuthoring.onCatalogChange(() => {
    if (buildDockCategory === "prefab") {
      syncBuildDockToolStrip();
    }
    if (prefabDockPicker.isOpen()) {
      prefabDockPicker.refreshCatalog(objectPrefabAuthoring.getPlaceableDesigns());
    }
  });
  prefabDockPicker.onDockSelectionChange(() => {
    if (buildDockCategory === "prefab") {
      syncBuildDockToolStrip();
    }
  });
  prefabDockPicker.onDesignManage((action, design) => {
    prefabDesignManageHandler?.(action, design);
  });
  prefabDockPicker.onCreatorProfileOpen((address, kind) => {
    void showPlayerProfileView(
      address,
      walletDisplayName(address),
      kind
    );
  });
  const buildDockTerrainPreviewHost = document.createElement("div");
  buildDockTerrainPreviewHost.className =
    "hud-build-bottom-dock__terrain-preview-host";
  buildDockTerrainPreviewHost.hidden = true;
  buildDockTerrainPreviewHost.setAttribute("aria-hidden", "true");
  buildBottomDockTools.appendChild(buildDockTerrainPreviewHost);

  buildBottomDockRowA.appendChild(buildBottomDockTools);
  bhbOptions.appendChild(buildBottomDockContext);

  buildDockRoomBgPopover = document.createElement("div");
  buildDockRoomBgPopover.className =
    "hud-build-bottom-dock__room-bg-popover";
  buildDockRoomBgPopover.id = "hud-build-dock-room-bg-popover";
  buildDockRoomBgPopover.hidden = true;
  buildDockRoomBgPopover.setAttribute("role", "dialog");
  buildDockRoomBgPopover.setAttribute("aria-label", "Room background color");
  const buildDockRoomBgPopoverInner = document.createElement("div");
  buildDockRoomBgPopoverInner.className =
    "hud-build-bottom-dock__room-bg-popover-inner";
  buildDockRoomBgPopoverInner.appendChild(roomBgHuePanel);
  buildDockRoomBgPopover.appendChild(buildDockRoomBgPopoverInner);

  buildBottomDockPanel.append(
    bhbCatBtn,
    bhbExperienceBtn,
    bhbSepA,
    buildBottomDockRowA,
    bhbRecent,
    bhbSepB,
    bhbColorBtn,
    bhbMoreBtn,
    buildBottomDockTabs
  );
  buildBottomDockStack.appendChild(buildBottomDockPreviewSatellite);
  buildBottomDockStack.appendChild(bhbOptions);
  buildBottomDockStack.appendChild(bhbCatMenu);
  buildBottomDockStack.appendChild(buildBottomDockPanel);
  buildBottomDock.appendChild(buildBottomDockStack);
  ui.appendChild(bhbPill);

  /* ================= Build hotbar behaviour ================= */
  type BhbMenuEntry =
    | { kind: "objects"; cat: BuildDockCategoryId }
    | { kind: "room"; cat: BuildDockRoomCategoryId };
  type BhbToolId =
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
    | "dice"
    | "prefab";
  let buildRooms: { label: string; open: () => void } | null = null;
  let bhbOptionsOpen = false;
  let bhbCatMenuOpen = false;
  let bhbAnchor: { x: number; y: number } | null = null;
  const bhbRecents: Array<{ tool: BhbToolId; shape?: DockTerrainShapeId }> = [];
  let bhbColorRaf = 0;

  function bhbMenuEntries(): BhbMenuEntry[] {
    return [
      ...BUILD_DOCK_CATEGORY_ORDER.map(
        (cat) => ({ kind: "objects", cat }) as BhbMenuEntry
      ),
      ...BUILD_DOCK_ROOM_CATEGORY_ORDER.map(
        (cat) => ({ kind: "room", cat }) as BhbMenuEntry
      ),
    ].filter(bhbEntryAvailable);
  }

  function bhbEntryLabel(e: BhbMenuEntry): string {
    return e.kind === "objects"
      ? BUILD_DOCK_CATEGORY_LABEL[e.cat]
      : BUILD_DOCK_ROOM_CATEGORY_LABEL[e.cat];
  }

  /** Whether this player can use an entry in this room. Unavailable entries are not shown at all. */
  function bhbEntryAvailable(e: BhbMenuEntry): boolean {
    if (e.kind === "objects") return roomAllowPlaceBlocks;
    if (e.cat === "roomSettings") return roomPermRoomSettings;
    return roomAllowExtraFloor;
  }

  function bhbEntryActive(e: BhbMenuEntry): boolean {
    const room = buildDockRoomEditActive();
    if (e.kind === "objects") return !room && buildDockCategory === e.cat;
    return room && buildDockRoomCategory === e.cat;
  }

  function bhbOptionsSticky(): boolean {
    if (buildDockRoomEditActive() && buildDockRoomCategory === "roomSettings") {
      return true;
    }
    return prefabToolActive && objectPrefabAuthoring.isSaveModeActive();
  }

  function setBhbOptionsOpen(open: boolean): void {
    bhbOptionsOpen = open;
    bhbOptions.classList.toggle("bhb-options--open", open);
    bhbMoreBtn.setAttribute("aria-expanded", open ? "true" : "false");
    bhbMoreBtn.classList.toggle("bhb-more--on", open);
    ui.classList.toggle("hud--bhb-options-open", open);
    if (open) {
      setBhbCatMenuOpen(false);
    } else {
      setBuildDockCubeRotPopoverOpen(false);
      setBuildDockRoomBgPopoverOpen(false);
      closePaletteHueHexPopover();
    }
  }

  function appendBuildRoomsItem(group: HTMLElement): void {
    if (buildRooms) appendBhbAction(group, buildRooms.label, buildRooms.open);
  }

  /** An entry of the category menu that opens something else instead of tools in the bar. */
  function appendBhbAction(group: HTMLElement, label: string, open: () => void): void {
    const item = document.createElement("button");
    item.type = "button";
    item.className = "bhb-menu-item";
    item.setAttribute("role", "menuitem");
    item.textContent = label;
    item.addEventListener("click", (ev) => {
      ev.stopPropagation();
      setBhbCatMenuOpen(false);
      open();
    });
    group.appendChild(item);
  }

  function renderBhbCatMenu(): void {
    bhbCatMenu.replaceChildren();
    let lastKind: BhbMenuEntry["kind"] | null = null;
    let group = document.createElement("div");
    let n = 0;
    for (const entry of bhbMenuEntries()) {
      n += 1;
      if (entry.kind !== lastKind) {
        if (lastKind === "objects") appendBuildRoomsItem(group);
        group = document.createElement("div");
        group.setAttribute("role", "group");
        bhbCatMenu.appendChild(group);
        const head = document.createElement("div");
        head.className = "bhb-menu-head";
        head.textContent = entry.kind === "objects" ? "Objects" : "Room";
        group.appendChild(head);
        lastKind = entry.kind;
      }
      const item = document.createElement("button");
      item.type = "button";
      item.className = "bhb-menu-item";
      item.setAttribute("role", "menuitemradio");
      const active = bhbEntryActive(entry);
      item.setAttribute("aria-checked", active ? "true" : "false");
      item.classList.toggle("bhb-menu-item--on", active);
      const label = document.createElement("span");
      label.textContent = bhbEntryLabel(entry);
      item.appendChild(label);
      const hint = document.createElement("span");
      hint.className = "bhb-menu-hint";
      hint.textContent = n <= 9 ? `⇧${n}` : "";
      item.appendChild(hint);
      item.addEventListener("click", (ev) => {
        ev.stopPropagation();
        bhbSelectEntry(entry);
      });
      group.appendChild(item);
    }
    if (lastKind === "objects") appendBuildRoomsItem(group);
    if (roomPermCourses && bhbCatMenu.lastElementChild) {
      appendBhbAction(bhbCatMenu.lastElementChild as HTMLElement, t("courses.edit.menu"), () => worldPanelHandler("courses"));
    }
  }

  function setBhbCatMenuOpen(open: boolean): void {
    bhbCatMenuOpen = open;
    bhbCatMenu.hidden = !open;
    bhbCatBtn.setAttribute("aria-expanded", open ? "true" : "false");
    bhbCatBtn.classList.toggle("bhb-cat--open", open);
    ui.classList.toggle("hud--bhb-menu-open", open);
    if (open) {
      if (bhbOptionsOpen && !bhbOptionsSticky()) setBhbOptionsOpen(false);
      renderBhbCatMenu();
      // It grows up from the bar. On a phone held sideways the first entries would be off the screen.
      const room = bhbCatMenu.getBoundingClientRect().bottom - ui.getBoundingClientRect().top - 8;
      bhbCatMenu.style.maxHeight = room > 0 ? `${Math.floor(room)}px` : "";
    }
  }

  function bhbSelectEntry(entry: BhbMenuEntry): boolean {
    if (!bhbEntryAvailable(entry)) return false;
    if (entry.kind === "objects") {
      worldcupBallModeActive = false;
      if (!applyBuildDockCategory(entry.cat)) return false;
    } else {
      if (!buildDockRoomEditActive()) {
        buildEditKindSelect.value = "room";
        syncBuildEditKindTriggerFromSelect();
        onBuildEditKindChanged();
      }
      if (!buildDockRoomEditActive()) return false;
      buildDockRoomTabByCategory.get(entry.cat)?.click();
    }
    setBhbCatMenuOpen(false);
    if (bhbOptionsSticky()) setBhbOptionsOpen(true);
    bhbSync();
    return true;
  }

  function bhbSlotCards(): HTMLButtonElement[] {
    return Array.from(
      buildBottomDockTools.querySelectorAll<HTMLButtonElement>(
        ".hud-build-bottom-dock__tool-card"
      )
    );
  }

  function bhbDecorateSlots(): void {
    let i = 0;
    for (const card of bhbSlotCards()) {
      i += 1;
      const label =
        card.getAttribute("aria-label") ??
        card.querySelector(".hud-build-bottom-dock__tool-card-label")
          ?.textContent ??
        "";
      if (!card.title) card.title = i <= 9 ? `${label} (${i})` : label;
      if (i <= 9) card.dataset.slot = String(i);
      else delete card.dataset.slot;
    }
  }

  function bhbPushRecent(tool: BhbToolId, shape?: DockTerrainShapeId): void {
    if (tool === "prefab") return;
    const key = `${tool}:${shape ?? ""}`;
    const at = bhbRecents.findIndex((r) => `${r.tool}:${r.shape ?? ""}` === key);
    if (at >= 0) bhbRecents.splice(at, 1);
    bhbRecents.unshift(shape ? { tool, shape } : { tool });
    if (bhbRecents.length > 8) bhbRecents.length = 8;
  }

  function bhbRecentLabel(r: { tool: BhbToolId; shape?: DockTerrainShapeId }): string {
    return r.tool === "block" && r.shape
      ? dockTerrainShapeLabel(r.shape)
      : toolLabelDock(r.tool);
  }

  function renderBhbRecents(): void {
    bhbRecent.replaceChildren();
    const room = buildDockRoomEditActive();
    if (room || buildBottomDock.hidden) {
      bhbRecent.hidden = true;
      return;
    }
    const inStrip = (r: { tool: BhbToolId }): boolean => {
      if (buildDockCategory === "terrain") return r.tool === "block";
      return BUILD_DOCK_TOOLS[buildDockCategory].includes(
        r.tool as (typeof BUILD_DOCK_TOOLS)["terrain"][number]
      );
    };
    // Skip the current pick (index 0) when it is already visible in the strip.
    const picks = bhbRecents.filter((r) => !inStrip(r)).slice(0, 2);
    bhbRecent.hidden = picks.length === 0;
    if (picks.length > 0) {
      const cap = document.createElement("span");
      cap.className = "bhb-recent-cap";
      cap.textContent = "Recent";
      cap.setAttribute("aria-hidden", "true");
      bhbRecent.appendChild(cap);
    }
    const g = inspectorPreviewGameRef;
    const curTool = tileInspectorToolSelect.value as BhbToolId;
    const curShape =
      curTool === "block" ? dockTerrainShapeActiveIdResolved() : undefined;
    for (const r of picks) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "hud-build-bottom-dock__tool-card bhb-recent-slot";
      const on =
        !worldcupBallModeActive &&
        r.tool === curTool &&
        (r.tool !== "block" || r.shape === curShape);
      btn.classList.toggle("hud-build-bottom-dock__tool-card--active", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      const label = bhbRecentLabel(r);
      btn.setAttribute("aria-label", `Recent: ${label}`);
      btn.title = `Recent: ${label}`;
      const wrap = document.createElement("span");
      wrap.className = "hud-build-bottom-dock__tool-card-preview-wrap";
      const img = document.createElement("img");
      img.className = "hud-build-bottom-dock__tool-card-thumb";
      img.alt = "";
      img.draggable = false;
      img.setAttribute("aria-hidden", "true");
      wrap.appendChild(img);
      btn.appendChild(wrap);
      try {
        if (r.tool === "signpost") {
          img.src = SIGNPOST_SLOT_ICON_URL;
        } else if (r.tool === "voxel-text") {
          img.src = VOXEL_TEXT_SLOT_ICON_URL;
        } else if (r.tool === "patrons-board") {
          img.src = PATRONS_BOARD_SLOT_ICON_URL;
        } else if (r.tool === "dice") {
          img.src = DICE_SLOT_ICON_URL;
        } else if (g && r.tool === "block" && r.shape) {
          const u = g.getTerrainDockShapeThumbnailDataUrls([r.shape]).get(r.shape);
          if (u) img.src = u;
        } else if (
          g &&
          (r.tool === "teleporter" ||
            r.tool === "gate" ||
            r.tool === "unlock-pad" ||
            r.tool === "billboard" ||
            r.tool === "attention-marker")
        ) {
          const u = g.getDockStripThumbnailDataUrls([r.tool]).get(r.tool);
          if (u) img.src = u;
        }
      } catch {
        /* thumbnails are cosmetic */
      }
      if (!img.src) {
        wrap.textContent = label.slice(0, 1);
        wrap.classList.add("bhb-recent-letter");
      }
      btn.addEventListener("click", () => {
        bhbActivateRecent(r);
      });
      bhbRecent.appendChild(btn);
    }
  }

  function bhbActivateRecent(r: { tool: BhbToolId; shape?: DockTerrainShapeId }): void {
    worldcupBallModeActive = false;
    /* Stay on the category being browsed; Prefabs is its own mode, so leave it. */
    bhbPinnedCategory = buildDockCategory === "prefab" ? null : buildDockCategory;
    if (r.tool === "block" && r.shape) {
      if (buildDockCategory === "prefab") applyBuildDockCategory("terrain");
      if (tileInspectorToolSelect.value !== "block") {
        tileInspectorToolSelect.value = "block";
        tileInspectorToolSelect.dispatchEvent(new Event("change", { bubbles: true }));
      }
      if (!applyPanelTerrainShape(r.shape)) {
        placementStyleHandler(dockTerrainShapePlacementPatch(r.shape));
        syncBuildDockTerrainShapeCardHighlights(r.shape);
      }
      bhbPushRecent("block", r.shape);
      bhbSync();
      return;
    }
    if (tileInspectorToolSelect.value !== r.tool) {
      tileInspectorToolSelect.value = r.tool;
      tileInspectorToolSelect.dispatchEvent(new Event("change", { bubbles: true }));
    }
    bhbSync();
  }

  function rgbToCssHex(rgb: number): string {
    return `#${(rgb & 0xffffff).toString(16).padStart(6, "0")}`;
  }

  function syncBhbColor(): void {
    const room = buildDockRoomEditActive();
    let show = false;
    let css = "";
    if (room) {
      show = !floorColorPickerColumn.hidden && !floorShapeColorRow.hidden;
      css = floorHexLabel.textContent?.trim() || rgbToCssHex(floorColorRgb);
    } else {
      /* Signposts are always wood, dice white, and text has its own panel: color does nothing for them. */
      show =
        !hueDock.hidden &&
        !prefabToolActive &&
        tileInspectorToolSelect.value !== "signpost" &&
        tileInspectorToolSelect.value !== "dice" &&
        tileInspectorToolSelect.value !== "voxel-text";
      try {
        css = rgbToCssHex(getActiveBlockColorRgb());
      } catch {
        css = "";
      }
    }
    bhbColorBtn.hidden = !show;
    if (css) bhbColorDot.style.background = css;
    bhbSepB.hidden = !show && (bhbRecent.hidden || bhbMoreBtn.hidden);
  }

  function scheduleBhbColorSync(): void {
    if (bhbColorRaf) return;
    bhbColorRaf = requestAnimationFrame(() => {
      bhbColorRaf = 0;
      syncBhbColor();
    });
  }

  function syncBhbPill(): void {
    const selection = isBuildObjectSelectionActive();
    const hasActions =
      !buildDockRotateScope.hidden || !buildDockClaimToggle.hidden || selection;
    const show = !buildBottomDock.hidden && hasActions;
    bhbPill.hidden = !show;
    bhbPill.classList.toggle("bhb-pill--selection", selection);
    if (show) placeBhbPill();
  }

  function placeBhbPill(): void {
    const anchored = bhbAnchor !== null && isBuildObjectSelectionActive();
    bhbPill.classList.toggle("bhb-pill--anchored", anchored);
    if (!anchored || !bhbAnchor) {
      bhbPill.style.removeProperty("left");
      bhbPill.style.removeProperty("top");
      return;
    }
    const r = ui.getBoundingClientRect();
    const pw = bhbPill.offsetWidth;
    const ph = bhbPill.offsetHeight;
    const margin = 8;
    let left = bhbAnchor.x - r.left;
    left = Math.max(pw / 2 + margin, Math.min(left, r.width - pw / 2 - margin));
    let top = bhbAnchor.y - r.top - ph - 18;
    if (top < margin) top = bhbAnchor.y - r.top + 28;
    const dockTop =
      buildBottomDockPanel.getBoundingClientRect().top - r.top - ph - 10;
    top = Math.max(margin, Math.min(top, dockTop));
    bhbPill.style.left = `${Math.round(left)}px`;
    bhbPill.style.top = `${Math.round(top)}px`;
  }

  /** Refreshes hotbar chrome after any dock state change. */
  function bhbSync(): void {
    const room = buildDockRoomEditActive();
    const entry: BhbMenuEntry = room
      ? { kind: "room", cat: buildDockRoomCategory }
      : { kind: "objects", cat: buildDockCategory };
    if (
      room &&
      !buildBottomDock.hidden &&
      !bhbEntryAvailable(entry) &&
      entry.cat !== "floor" &&
      roomAllowExtraFloor
    ) {
      /* Permission went away while this tab was open: fall back to Floor. */
      buildDockRoomTabByCategory.get("floor")?.click();
      return;
    }
    bhbCatLabel.textContent = bhbEntryLabel(entry);
    const single = bhbMenuEntries().length <= 1;
    bhbCatBtn.disabled = single;
    bhbCatBtn.classList.toggle("bhb-cat--single", single);
    if (single && bhbCatMenuOpen) setBhbCatMenuOpen(false);
    buildBottomDock.classList.toggle("bhb--room", room);
    ui.classList.toggle(
      "hud--bhb-prefab",
      !room && buildDockCategory === "prefab" && !buildBottomDock.hidden
    );
    bhbDecorateSlots();
    renderBhbRecents();
    syncBhbColor();
    /* Signposts ask for their message on placement; dice are all alike; text has its own panel. */
    const nothingToTune =
      !room &&
      (tileInspectorToolSelect.value === "signpost" ||
        tileInspectorToolSelect.value === "dice" ||
        tileInspectorToolSelect.value === "voxel-text") &&
      !worldcupBallModeActive;
    bhbMoreBtn.hidden = nothingToTune;
    if (nothingToTune && bhbOptionsOpen) setBhbOptionsOpen(false);
    syncBhbColor();
    if (bhbCatMenuOpen) renderBhbCatMenu();
    if (bhbOptionsSticky() && !bhbOptionsOpen) setBhbOptionsOpen(true);
    if (buildBottomDock.hidden) {
      if (bhbOptionsOpen) setBhbOptionsOpen(false);
      if (bhbCatMenuOpen) setBhbCatMenuOpen(false);
    }
    syncBhbPill();
  }

  bhbCatBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    setBhbCatMenuOpen(!bhbCatMenuOpen);
  });
  bhbMoreBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    setBhbOptionsOpen(!bhbOptionsOpen);
  });
  bhbColorBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    setBhbOptionsOpen(!bhbOptionsOpen);
  });
  /* Clicking the already-active slot toggles options (quick tweak without hunting for ⋯). */
  buildBottomDockTools.addEventListener(
    "click",
    (e) => {
      const card = (e.target as HTMLElement).closest?.(
        ".hud-build-bottom-dock__tool-card"
      ) as HTMLElement | null;
      if (!card || !card.classList.contains("hud-build-bottom-dock__tool-card--active")) {
        return;
      }
      if (card.classList.contains("hud-build-bottom-dock__prefab-library-card")) return;
      setBhbOptionsOpen(!bhbOptionsOpen);
    },
    true
  );
  tileInspectorToolSelect.addEventListener("change", () => {
    const tool = tileInspectorToolSelect.value as BhbToolId;
    if (tool === "block") {
      bhbPushRecent("block", dockTerrainShapeActiveIdResolved());
    } else {
      bhbPushRecent(tool);
    }
  });
  new MutationObserver(scheduleBhbColorSync).observe(buildBottomDockContext, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ["style", "hidden", "aria-valuenow"],
  });

  /* Close transient hotbar popovers when the player goes back to the world. */
  document.addEventListener(
    "pointerdown",
    (e) => {
      if (buildBottomDock.hidden) return;
      const t = e.target;
      if (!(t instanceof HTMLCanvasElement) || ui.contains(t)) return;
      if (bhbCatMenuOpen) setBhbCatMenuOpen(false);
      if (bhbOptionsOpen && !bhbOptionsSticky()) setBhbOptionsOpen(false);
      bhbWorkPointer = { id: e.pointerId, x: e.clientX, y: e.clientY };
    },
    true
  );
  ui.addEventListener(
    "pointerdown",
    (e) => {
      if (!bhbCatMenuOpen) return;
      const t = e.target as Node;
      if (!bhbCatMenu.contains(t) && !bhbCatBtn.contains(t)) setBhbCatMenuOpen(false);
    },
    true
  );

  /* Fade the hotbar while dragging / painting / panning in the world. */
  let bhbWorkPointer: { id: number; x: number; y: number } | null = null;
  let bhbWheelTimer: ReturnType<typeof setTimeout> | null = null;
  document.addEventListener(
    "pointermove",
    (e) => {
      if (!bhbWorkPointer || e.pointerId !== bhbWorkPointer.id) return;
      if (
        Math.hypot(e.clientX - bhbWorkPointer.x, e.clientY - bhbWorkPointer.y) > 8
      ) {
        ui.classList.add("hud--bhb-working");
      }
    },
    true
  );
  const bhbEndWork = (e: PointerEvent): void => {
    if (!bhbWorkPointer || e.pointerId !== bhbWorkPointer.id) return;
    bhbWorkPointer = null;
    ui.classList.remove("hud--bhb-working");
  };
  document.addEventListener("pointerup", bhbEndWork, true);
  document.addEventListener("pointercancel", bhbEndWork, true);
  document.addEventListener(
    "wheel",
    (e) => {
      if (buildBottomDock.hidden) return;
      const t = e.target;
      if (!(t instanceof HTMLCanvasElement) || ui.contains(t)) return;
      ui.classList.add("hud--bhb-working");
      if (bhbWheelTimer) clearTimeout(bhbWheelTimer);
      bhbWheelTimer = setTimeout(() => {
        bhbWheelTimer = null;
        if (!bhbWorkPointer) ui.classList.remove("hud--bhb-working");
      }, 500);
    },
    { capture: true, passive: true }
  );
  ui.appendChild(buildDockRoomBgPopover);

  let buildDockCubeRotPopover: HTMLDivElement | null = null;
  /* Trigger lives under tileInspectorRoot (moved into the dock context above). */
  const buildDockCubeRotTrigger = tileInspectorRoot.querySelector(
    "#build-dock-cube-rot-trigger"
  ) as HTMLButtonElement | null;
  const buildDockCubeRotTriggerLabel = tileInspectorRoot.querySelector(
    "#build-dock-cube-rot-trigger-label"
  ) as HTMLElement | null;
  buildDockCubeRotPopover = document.createElement("div");
  buildDockCubeRotPopover.className =
    "hud-build-bottom-dock__cube-rot-popover";
  buildDockCubeRotPopover.id = "hud-build-dock-cube-rot-popover";
  buildDockCubeRotPopover.hidden = true;
  buildDockCubeRotPopover.setAttribute("role", "dialog");
  buildDockCubeRotPopover.setAttribute("aria-label", "Rotation");
  const buildDockCubeRotPopoverInner = document.createElement("div");
  buildDockCubeRotPopoverInner.className =
    "hud-build-bottom-dock__cube-rot-popover-inner";
  const buildDockCubeRotPad = document.createElement("div");
  buildDockCubeRotPad.className = "hud-build-bottom-dock__cube-rot-pad";
  buildDockCubeRotPad.innerHTML = `
    <span class="hud-build-bottom-dock__cube-rot-pad-head">Rotation</span>
    <div class="hud-build-bottom-dock__cube-rot-axis" data-axis="x">
      <span class="hud-build-bottom-dock__cube-rot-axis-label">X</span>
      <div class="tile-inspector__param-stepper">
        <button type="button" class="tile-inspector__param-step hud-build-bottom-dock__step" id="tile-inspector-cube-rot-x-dec" aria-label="Decrease X rotation">−</button>
        <button type="button" class="tile-inspector__param-step hud-build-bottom-dock__step" id="tile-inspector-cube-rot-x-inc" aria-label="Increase X rotation">+</button>
        <span class="tile-inspector__param-step-value" id="tile-inspector-cube-rot-x-val">0°</span>
      </div>
      <input type="hidden" id="tile-inspector-cube-rot-x" value="0" aria-valuetext="0°" />
    </div>
    <div class="hud-build-bottom-dock__cube-rot-axis" data-axis="y">
      <span class="hud-build-bottom-dock__cube-rot-axis-label">Y</span>
      <div class="tile-inspector__param-stepper">
        <button type="button" class="tile-inspector__param-step hud-build-bottom-dock__step" id="tile-inspector-cube-rot-y-dec" aria-label="Decrease Y rotation">−</button>
        <button type="button" class="tile-inspector__param-step hud-build-bottom-dock__step" id="tile-inspector-cube-rot-y-inc" aria-label="Increase Y rotation">+</button>
        <span class="tile-inspector__param-step-value" id="tile-inspector-cube-rot-y-val">0°</span>
      </div>
      <input type="hidden" id="tile-inspector-cube-rot-y" value="0" aria-valuetext="0°" />
    </div>
    <div class="hud-build-bottom-dock__cube-rot-axis" data-axis="z">
      <span class="hud-build-bottom-dock__cube-rot-axis-label">Z</span>
      <div class="tile-inspector__param-stepper">
        <button type="button" class="tile-inspector__param-step hud-build-bottom-dock__step" id="tile-inspector-cube-rot-z-dec" aria-label="Decrease Z rotation">−</button>
        <button type="button" class="tile-inspector__param-step hud-build-bottom-dock__step" id="tile-inspector-cube-rot-z-inc" aria-label="Increase Z rotation">+</button>
        <span class="tile-inspector__param-step-value" id="tile-inspector-cube-rot-z-val">0°</span>
      </div>
      <input type="hidden" id="tile-inspector-cube-rot-z" value="0" aria-valuetext="0°" />
    </div>
  `;
  buildDockCubeRotPopoverInner.appendChild(buildDockCubeRotPad);
  buildDockCubeRotPopover.appendChild(buildDockCubeRotPopoverInner);
  ui.appendChild(buildDockCubeRotPopover);

  ui.appendChild(buildEditKindPopover);

  function syncBuildEditKindTriggerFromSelect(): void {
    const room = buildEditKindSelect.value === "room";
    buildEditKindTriggerLabel.textContent = room ? "Room" : "Objects";
    buildEditKindOptObjectsBtn.setAttribute(
      "aria-selected",
      room ? "false" : "true"
    );
    buildEditKindOptRoomBtn.setAttribute(
      "aria-selected",
      room ? "true" : "false"
    );
  }

  function layoutBuildEditKindPopover(): void {
    if (buildEditKindPopover.hidden) return;
    const margin = 8;
    const ar = buildEditKindTrigger.getBoundingClientRect();
    const pr = buildEditKindPopover.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left = ar.left;
    left = Math.max(margin, Math.min(left, vw - margin - pr.width));
    let top = ar.bottom + margin;
    if (top + pr.height > vh - margin) {
      top = ar.top - pr.height - margin;
    }
    top = Math.max(margin, Math.min(top, vh - margin - pr.height));
    buildEditKindPopover.style.left = `${left}px`;
    buildEditKindPopover.style.top = `${top}px`;
  }

  function setBuildEditKindOverlayOpen(open: boolean): void {
    if (!BUILD_EDIT_KIND_OVERLAY_MQ.matches) {
      buildEditKindPopover.hidden = true;
      buildEditKindTrigger.setAttribute("aria-expanded", "false");
      buildEditKindTrigger.classList.remove(
        "hud-build-bottom-dock__edit-kind-trigger--open"
      );
      return;
    }
    if (!open) {
      buildEditKindPopover.hidden = true;
      buildEditKindTrigger.setAttribute("aria-expanded", "false");
      buildEditKindTrigger.classList.remove(
        "hud-build-bottom-dock__edit-kind-trigger--open"
      );
      return;
    }
    setBuildDockRoomBgPopoverOpen(false);
    setBuildDockCubeRotPopoverOpen(false);
    buildEditKindPopover.hidden = false;
    buildEditKindTrigger.setAttribute("aria-expanded", "true");
    buildEditKindTrigger.classList.add(
      "hud-build-bottom-dock__edit-kind-trigger--open"
    );
    requestAnimationFrame(() => {
      requestAnimationFrame(() => layoutBuildEditKindPopover());
    });
  }

  buildEditKindTrigger.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!BUILD_EDIT_KIND_OVERLAY_MQ.matches) return;
    setBuildEditKindOverlayOpen(buildEditKindPopover.hidden);
  });

  for (const btn of [buildEditKindOptObjectsBtn, buildEditKindOptRoomBtn]) {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (btn.disabled) return;
      const value = btn.dataset.value === "room" ? "room" : "objects";
      if (buildEditKindSelect.value !== value) {
        buildEditKindSelect.value = value;
        syncBuildEditKindTriggerFromSelect();
        onBuildEditKindChanged();
      }
      setBuildEditKindOverlayOpen(false);
    });
  }

  BUILD_EDIT_KIND_OVERLAY_MQ.addEventListener("change", () => {
    setBuildEditKindOverlayOpen(false);
  });

  function resetBuildDockRoomCategoryToFloor(): void {
    buildDockRoomCategory = "floor";
    for (const [c, b] of buildDockRoomTabByCategory) {
      const on = c === "floor";
      b.setAttribute("aria-selected", on ? "true" : "false");
      b.classList.toggle("hud-build-bottom-dock__tab--active", on);
    }
  }

  /** Terrain tab + block tool - used when closing build so reopening does not stay on Prefab. */
  function resetBuildDockCategoryToTerrain(): void {
    bhbPinnedCategory = null;
    buildDockCategory = "terrain";
    for (const [c, b] of buildDockTabByCategory) {
      const on = c === "terrain";
      b.setAttribute("aria-selected", on ? "true" : "false");
      b.classList.toggle("hud-build-bottom-dock__tab--active", on);
    }
    if (objectPrefabAuthoring.isSaveModeActive()) {
      objectPrefabAuthoring.setMode("place");
    }
    if (prefabDockPicker.isOpen()) {
      prefabDockPicker.close();
    }
    if (tileInspectorToolSelect.value !== "block") {
      tileInspectorToolSelect.value = "block";
      tileInspectorToolSelect.dispatchEvent(
        new Event("change", { bubbles: true })
      );
    }
  }

  /** Objects scope + Floor tab - used when closing build or opening it fresh. */
  function resetBuildEditScopeToObjects(): void {
    buildEditKindSelect.value = "objects";
    syncBuildEditKindTriggerFromSelect();
    resetBuildDockRoomCategoryToFloor();
    resetBuildDockCategoryToTerrain();
    setBuildDockRoomBgPopoverOpen(false);
    setBuildEditKindOverlayOpen(false);
  }

  function hueDockPanelShapeInsertRef(): ChildNode {
    return hueDockStackTail;
  }

  /** True when the bottom dock shows object placement (not room/floor chrome-only layout). */
  function buildDockShowsPlacementPreview(): boolean {
    if (buildBottomDock.hidden) return false;
    return !buildDockRoomEditActive();
  }

  /**
   * Reparents live placement GL preview: dock “Selected” host vs off-screen mount.
   * `compactDockChrome` hides the section title next to the terrain shape strip only.
   */
  function mountBuildDockPreviewGl(host: HTMLElement): void {
    if (hueDockBlockPreview.parentElement !== host) {
      host.prepend(hueDockBlockPreview);
    }
  }

  function syncBuildDockPreviewSatelliteVisibility(): void {
    const show =
      !buildBottomDock.hidden &&
      !buildDockRoomEditActive() &&
      !hueDockBlockPreview.hidden;
    buildBottomDockPreviewSatellite.hidden = !show;
    syncBuildDockDeselectChrome();
    updateBuildBottomDockInset();
  }

  function syncBuildDockBlockPreviewMount(opts: {
    inDock: boolean;
    compactDockChrome?: boolean;
  }): void {
    const compact = opts.compactDockChrome ?? false;
    hueDockBlockPreview.classList.toggle(
      "hud-mode-sidebar__block-preview-dock--terrain-pick",
      compact
    );
    const prefabSaveActive =
      prefabToolActive && objectPrefabAuthoring.isSaveModeActive();
    const prefabPlacePreviewActive = prefabPlaceSelectionPreviewActive();
    const objectEditActive = isBuildObjectSelectionActive();
    const selectionPreviewActive = buildDockSelectionPreviewActive();
    const showInSatellite =
      !hueDockBlockPreview.hidden ||
      prefabSaveActive ||
      prefabPlacePreviewActive ||
      selectionPreviewActive ||
      (opts.inDock && !selectionPreviewActive) ||
      (objectEditActive && !selectionPreviewActive);
    if (showInSatellite) {
      buildDockTerrainPreviewHost.hidden = true;
      mountBuildDockPreviewGl(buildDockPreviewSatellitePreview);
      return;
    }
    if (
      hueDockBlockPreview.parentElement === buildDockPreviewSatellitePreview
    ) {
      inspectorTilePreviewMount.appendChild(hueDockBlockPreview);
    }
    buildDockTerrainPreviewHost.hidden = true;
    if (hueDockBlockPreview.parentElement === buildDockTerrainPreviewHost) {
      inspectorTilePreviewMount.appendChild(hueDockBlockPreview);
    }
  }

  function toolLabelDock(
    t: "block" | "signpost" | "voxel-text" | "teleporter" | "billboard" | "gate" | "unlock-pad" | "attention-marker" | "sale-display" | "patrons-board" | "dice" | "prefab"
  ): string {
    if (t === "block") return "Cube";
    if (t === "signpost") return "Signpost";
    if (t === "voxel-text") return voxelTextToolLabel();
    if (t === "teleporter") return "Teleporter";
    if (t === "gate") return "Gate";
    if (t === "unlock-pad") return "Unlock Pad";
    if (t === "attention-marker") return "Attention Marker";
    if (t === "sale-display") return "Sale Display";
    if (t === "patrons-board") return "Patrons board";
    if (t === "dice") return diceToolLabel();
    if (t === "prefab") return "Prefab";
    return "Billboard";
  }

  function buildDockPlacementPlaceLabel(): string {
    if (buildDockRoomEditActive()) {
      if (buildDockRoomCategory === "floor") {
        if (roomFloorTool === "noWalk") return "No-walk floor";
        if (roomFloorTool === "spawn") return "Join spawn";
        return "Floor paint";
      }
      return "Room settings";
    }
    const tool = tileInspectorToolSelect.value as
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
      | "dice"
      | "prefab";
    if (tool === "block" && buildDockCategory !== "prefab") {
      return dockTerrainShapeLabel(dockTerrainShapeActiveIdResolved());
    }
    return toolLabelDock(tool);
  }

  function syncBuildDockPlaceLabel(): void {
    if (!buildDockPlaceEl) return;
    buildDockPlaceEl.textContent = buildDockPlacementPlaceLabel();
  }

  function categoryForToolDock(
    tool: "block" | "signpost" | "voxel-text" | "teleporter" | "billboard" | "gate" | "unlock-pad" | "attention-marker" | "sale-display" | "patrons-board" | "dice" | "prefab"
  ): BuildDockCategoryId {
    if (tool === "prefab") return "prefab";
    for (const c of BUILD_DOCK_CATEGORY_ORDER) {
      if (BUILD_DOCK_TOOLS[c].includes(tool)) return c;
    }
    return "terrain";
  }

  function activatePrefabDockSelection(
    action: "save" | { designId: string }
  ): void {
    if (action === "save") {
      if (!objectPrefabAuthoring.getAllowPublish()) return;
      objectPrefabAuthoring.setMode("save");
    } else {
      objectPrefabAuthoring.setMode("place");
      objectPrefabAuthoring.selectDesign(action.designId);
    }
    if (tileInspectorToolSelect.value !== "prefab") {
      tileInspectorToolSelect.value = "prefab";
      tileInspectorToolSelect.dispatchEvent(
        new Event("change", { bubbles: true })
      );
    } else {
      buildToolChangeHandler?.("prefab");
      syncBuildDockToolStrip();
      syncBuildDockContextParams();
      syncBuildDockRotateChrome();
    }
  }

  function schedulePrefabThumbnailUrls(
    designs: readonly import("../net/ws.js").DesignWire[],
    prefabThumbRows: { id: string; img: HTMLImageElement }[]
  ): void {
    const g = inspectorPreviewGameRef;
    if (!g || prefabThumbRows.length === 0 || !prefabSnapshotForThumb) return;
    const pass = dockThumbGlBindGen;
    const thumbEntries: {
      id: string;
      snapshot: import("../game/designFootprint.js").DesignSnapshotV1;
      footprintW: number;
      footprintD: number;
      version: number;
    }[] = [];
    for (const d of designs) {
      const snapshot = prefabSnapshotForThumb(d.id);
      if (!snapshot?.obstacles?.length) continue;
      thumbEntries.push({
        id: d.id,
        snapshot,
        footprintW: d.footprintW,
        footprintD: d.footprintD,
        version: d.version,
      });
    }
    if (thumbEntries.length === 0) return;
    dockThumbApplyTimeout = window.setTimeout(() => {
      dockThumbApplyTimeout = null;
      if (pass !== dockThumbGlBindGen || !inspectorPreviewGameRef) {
        return;
      }
      requestAnimationFrame(() => {
        if (pass !== dockThumbGlBindGen || !inspectorPreviewGameRef) {
          return;
        }
        const urls =
          inspectorPreviewGameRef.getPrefabDesignThumbnailDataUrls(thumbEntries);
        for (const { id, img } of prefabThumbRows) {
          const u = urls.get(id);
          if (u) img.src = u;
        }
      });
    }, 64);
  }

  function openPrefabLibraryPicker(): void {
    const catalog = objectPrefabAuthoring.getPlaceableDesigns();
    prefabDockPicker.open({
      designs: catalog,
      applyThumb: (rows) => schedulePrefabThumbnailUrls(catalog, rows),
    });
  }

  function syncPrefabCategoryToolStrip(): void {
    syncBuildDockBlockPreviewMount({
      inDock: false,
      compactDockChrome: false,
    });
    buildBottomDockTools.scrollLeft = 0;
    for (const el of buildBottomDockTools.querySelectorAll(
      ".hud-build-bottom-dock__terrain-shape-card, .hud-build-bottom-dock__tool-card, .hud-build-bottom-dock__prefab-actions"
    )) {
      el.remove();
    }
    const catalog = objectPrefabAuthoring.getPlaceableDesigns();
    const designs = prefabDockPicker.getDockDesigns(catalog);
    const allowSave = objectPrefabAuthoring.getAllowPublish();
    const saveMode = objectPrefabAuthoring.isSaveModeActive();
    const selectedId = objectPrefabAuthoring.getSelectedDesignId();
    const showPrefabCreate = allowSave;
    /* Library is always offered so players can browse and pin prefabs, even before any exist. */
    const showPrefabLibrary = true;
    buildBottomDockToolsEmpty.textContent = allowSave
      ? designs.length === 0
        ? "Open Library to choose prefabs for the build menu."
        : "No prefabs yet - use Create to capture one."
      : designs.length === 0
        ? "Open Library to choose prefabs for the build menu."
        : "No prefabs yet.";
    buildBottomDockToolsEmpty.hidden =
      showPrefabCreate || showPrefabLibrary || designs.length > 0;

    const mkCard = (
      label: string,
      sublabel: string,
      active: boolean,
      onClick: () => void,
      extraClass?: string
    ): HTMLButtonElement => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "hud-build-bottom-dock__tool-card";
      if (extraClass) card.classList.add(extraClass);
      if (active) card.classList.add("hud-build-bottom-dock__tool-card--active");
      card.setAttribute("aria-pressed", active ? "true" : "false");
      const mini = document.createElement("span");
      mini.className = "hud-build-bottom-dock__tool-card-icon";
      mini.setAttribute("aria-hidden", "true");
      mini.textContent = "⊞";
      card.appendChild(mini);
      const lab = document.createElement("span");
      lab.className = "hud-build-bottom-dock__tool-card-label";
      lab.textContent = label;
      card.appendChild(lab);
      if (sublabel) {
        const sub = document.createElement("span");
        sub.className = "hud-build-bottom-dock__tool-card-sublabel";
        sub.textContent = sublabel;
        card.appendChild(sub);
      }
      card.addEventListener("click", onClick);
      return card;
    };

    if (showPrefabCreate || showPrefabLibrary) {
      const prefabActions = document.createElement("div");
      prefabActions.className = "hud-build-bottom-dock__prefab-actions";
      if (showPrefabCreate) {
        const createCard = mkCard(
          "CREATE",
          "",
          saveMode,
          () => activatePrefabDockSelection("save"),
          "hud-build-bottom-dock__prefab-save-card"
        );
        createCard.querySelector(".hud-build-bottom-dock__tool-card-icon")!.innerHTML =
          '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';
        createCard.setAttribute("aria-label", "Create prefab");
        createCard.title = "Create prefab: capture blocks from this room";
        prefabActions.appendChild(createCard);
      }
      if (showPrefabLibrary) {
        const libraryCard = mkCard(
          "LIBRARY",
          "",
          prefabDockPicker.isOpen(),
          () => openPrefabLibraryPicker(),
          "hud-build-bottom-dock__prefab-library-card"
        );
        libraryCard.querySelector(
          ".hud-build-bottom-dock__tool-card-icon"
        )!.innerHTML =
          '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/></svg>';
        libraryCard.setAttribute("aria-label", "Prefab library");
        libraryCard.title = "Prefab library: pick prefabs to place";
        prefabActions.appendChild(libraryCard);
      }
      const firstDesignCard = buildBottomDockTools.querySelector(
        ".hud-build-bottom-dock__prefab-design-card"
      );
      if (firstDesignCard) {
        buildBottomDockTools.insertBefore(prefabActions, firstDesignCard);
      } else {
        buildBottomDockTools.appendChild(prefabActions);
      }
    }

    const prefabThumbRows: { id: string; img: HTMLImageElement }[] = [];
    for (const d of designs) {
      const active =
        !saveMode && objectPrefabAuthoring.isPlaceModeActive() && selectedId === d.id;
      const card = document.createElement("button");
      card.type = "button";
      card.className =
        "hud-build-bottom-dock__tool-card hud-build-bottom-dock__prefab-design-card";
      if (active) card.classList.add("hud-build-bottom-dock__tool-card--active");
      card.dataset.designId = d.id;
      card.setAttribute("aria-pressed", active ? "true" : "false");
      card.setAttribute(
        "aria-label",
        `${d.name}, ${d.footprintW} by ${d.footprintD} tiles`
      );
      const wrap = document.createElement("span");
      wrap.className = "hud-build-bottom-dock__tool-card-preview-wrap";
      const img = document.createElement("img");
      img.className = "hud-build-bottom-dock__tool-card-thumb";
      img.width = 128;
      img.height = 128;
      img.decoding = "async";
      img.alt = "";
      img.draggable = false;
      img.dataset.prefabDesignThumb = d.id;
      img.setAttribute("aria-hidden", "true");
      wrap.appendChild(img);
      card.appendChild(wrap);
      const lab = document.createElement("span");
      lab.className = "hud-build-bottom-dock__tool-card-label";
      lab.textContent = d.name;
      card.appendChild(lab);
      card.addEventListener("click", () => {
        activatePrefabDockSelection({ designId: d.id });
      });
      buildBottomDockTools.appendChild(card);
      prefabThumbRows.push({ id: d.id, img });
    }

    schedulePrefabThumbnailUrls(designs, prefabThumbRows);
    syncPrefabPlaceSelectionPreview();
  }

  /** Bumped on each dock strip refresh so in-flight thumbnail `requestAnimationFrame` passes self-cancel. */
  let dockThumbGlBindGen = 0;
  let dockThumbApplyTimeout: ReturnType<typeof setTimeout> | null = null;
  let terrainShapeThumbTimeout: ReturnType<typeof setTimeout> | null = null;

  type DockTerrainShapeId = "cube" | "hex" | "pyramid" | "sphere" | "ramp";
  const DOCK_TERRAIN_SHAPE_ORDER: readonly DockTerrainShapeId[] = [
    "cube",
    "hex",
    "pyramid",
    "sphere",
    "ramp",
  ];

  function dockTerrainShapeActiveId(st: {
    hex: boolean;
    pyramid: boolean;
    sphere: boolean;
    ramp: boolean;
  }): DockTerrainShapeId {
    if (st.ramp) return "ramp";
    if (st.pyramid) return "pyramid";
    if (st.sphere) return "sphere";
    if (st.hex) return "hex";
    return "cube";
  }

  function dockTerrainShapeLabel(shape: DockTerrainShapeId): string {
    if (shape === "cube") return "Cube";
    if (shape === "hex") return "Hex";
    if (shape === "pyramid") return "Pyramid";
    if (shape === "sphere") return "Sphere";
    return "Ramp";
  }

  function dockTerrainShapePlacementPatch(shape: DockTerrainShapeId): {
    hex?: boolean;
    pyramid?: boolean;
    sphere?: boolean;
    ramp?: boolean;
  } {
    if (shape === "cube") {
      return { hex: false, pyramid: false, sphere: false, ramp: false };
    }
    if (shape === "hex") {
      return { hex: true, pyramid: false, sphere: false, ramp: false };
    }
    if (shape === "pyramid") {
      return { pyramid: true, hex: false, sphere: false, ramp: false };
    }
    if (shape === "sphere") {
      return { sphere: true, hex: false, pyramid: false, ramp: false };
    }
    return { ramp: true, hex: false, pyramid: false, sphere: false };
  }

  /** Active prism on the selected tile (not gates / teleporter / billboard cards). */
  function dockTerrainShapeActiveIdFromSelection(): DockTerrainShapeId | null {
    if (
      !panelOnPropsChange ||
      panelObjectEditGate ||
      panelObjectEditUnlockPad ||
      !objectPanel?.querySelector("#tile-inspector-selection") ||
      !panelHexCb ||
      !panelPyramidCb ||
      !panelSphereCb ||
      !panelRampCb
    ) {
      return null;
    }
    return dockTerrainShapeActiveId({
      hex: panelHexCb.checked,
      pyramid: panelPyramidCb.checked,
      sphere: panelSphereCb.checked,
      ramp: panelRampCb.checked,
    });
  }

  function dockTerrainShapeActiveIdResolved(): DockTerrainShapeId {
    const fromSelection = dockTerrainShapeActiveIdFromSelection();
    if (fromSelection !== null) return fromSelection;
    const st = inspectorPreviewGameRef?.getPlacementBlockStyle();
    return st ? dockTerrainShapeActiveId(st) : "cube";
  }

  function buildDockRoomEditActive(): boolean {
    return (
      hudPlayMode === "floor" ||
      (hudPlayMode === "build" && buildEditKindSelect.value === "room")
    );
  }

  type RoomFloorToolId = "floor" | "noWalk" | "spawn";
  let roomFloorTool: RoomFloorToolId = "floor";

  function selectRoomFloorTool(tool: RoomFloorToolId): void {
    if (tool === "spawn" && (!roomEntrySpawnSettingsAllowed || !roomPermJoinSpawn)) {
      return;
    }
    if (tool === "noWalk" && !roomPermNoWalk) return;
    roomFloorTool = tool;
    if (buildToggleBtn.getAttribute("aria-pressed") !== "true") return;
    if (!buildDockRoomEditActive()) {
      buildEditKindSelect.value = "room";
      syncBuildEditKindTriggerFromSelect();
      onBuildEditKindChanged();
    }
    if (buildDockRoomCategory !== "floor") {
      buildDockRoomCategory = "floor";
      for (const [c, b] of buildDockRoomTabByCategory) {
        const on = c === "floor";
        b.setAttribute("aria-selected", on ? "true" : "false");
        b.classList.toggle("hud-build-bottom-dock__tab--active", on);
      }
      setBuildDockRoomBgPopoverOpen(false);
      syncBuildDockRoomCategoryChrome();
    }
    if (tool === "noWalk") {
      clearRoomEntrySpawnPickUi();
      setNoWalkFloorBrushActiveUi(true);
    } else if (tool === "spawn") {
      exitNoWalkFloorBrushMode();
      if (!roomEntrySpawnPickArmed) {
        roomEntrySpawnPickArmed = true;
        roomEntrySpawnPickBtn.setAttribute("aria-pressed", "true");
        roomEntrySpawnPickStateHandler?.(true);
      }
    } else {
      exitNoWalkFloorBrushMode();
      clearRoomEntrySpawnPickUi();
    }
    syncBuildDockRoomFloorStripActive();
    syncBuildDockFloorHueRowVisibility();
    syncBuildDockPlaceLabel();
  }

  function syncBuildDockRoomFloorStripActive(): void {
    for (const node of buildBottomDockTools.querySelectorAll(
      ".hud-build-bottom-dock__room-floor-card"
    )) {
      const card = node as HTMLButtonElement;
      const id = card.dataset.roomFloorTool as RoomFloorToolId | undefined;
      if (!id) continue;
      const on = id === roomFloorTool;
      card.classList.toggle("hud-build-bottom-dock__tool-card--active", on);
      card.setAttribute("aria-pressed", on ? "true" : "false");
    }
  }

  function syncBuildDockRoomFloorStrip(): void {
    dockThumbGlBindGen += 1;
    if (dockThumbApplyTimeout !== null) {
      clearTimeout(dockThumbApplyTimeout);
      dockThumbApplyTimeout = null;
    }
    if (terrainShapeThumbTimeout !== null) {
      clearTimeout(terrainShapeThumbTimeout);
      terrainShapeThumbTimeout = null;
    }
    buildBottomDockToolsEmpty.hidden = true;
    for (const el of buildBottomDockTools.querySelectorAll(
      ".hud-build-bottom-dock__tool-card, .hud-build-bottom-dock__terrain-shape-card"
    )) {
      el.remove();
    }
    syncBuildDockBlockPreviewMount({
      inDock: false,
      compactDockChrome: false,
    });
    const spawnAllowed = roomEntrySpawnSettingsAllowed && roomPermJoinSpawn;
    if (roomFloorTool === "spawn" && !spawnAllowed) {
      roomFloorTool = "floor";
      exitNoWalkFloorBrushMode();
      clearRoomEntrySpawnPickUi();
    }
    if (roomFloorTool === "noWalk" && !roomPermNoWalk) {
      roomFloorTool = "floor";
      exitNoWalkFloorBrushMode();
    }

    const allTools: Array<{
      id: RoomFloorToolId;
      label: string;
      aria: string;
      title: string;
      disabled?: boolean;
    }> = [
      {
        id: "floor",
        label: "FLOOR",
        aria: "Floor",
        title: "Paint and recolor floor",
      },
      {
        id: "noWalk",
        label: "NO-WALK",
        aria: "No-Walk Floor",
        title: "Paint No-Walk Floor (left click). Right click clears.",
      },
      {
        id: "spawn",
        label: "SPAWN",
        aria: "Join Spawn",
        title: "Set guest entry (Join Spawn) on a walkable tile",
      },
    ];
    /* Tools this player can't use here are left out, not shown disabled. */
    const tools = allTools.filter(
      (t) =>
        (t.id !== "noWalk" || roomPermNoWalk) &&
        (t.id !== "spawn" || spawnAllowed)
    );

    const thumbImgs: Array<{
      id: RoomFloorToolId;
      img: HTMLImageElement;
    }> = [];
    for (const tool of tools) {
      const card = document.createElement("button");
      card.type = "button";
      card.className =
        "hud-build-bottom-dock__tool-card hud-build-bottom-dock__room-floor-card";
      if (tool.id === roomFloorTool) {
        card.classList.add("hud-build-bottom-dock__tool-card--active");
      }
      if (tool.disabled) {
        card.classList.add("hud-build-bottom-dock__tool-card--disabled");
        card.disabled = true;
      }
      card.dataset.roomFloorTool = tool.id;
      card.setAttribute(
        "aria-pressed",
        tool.id === roomFloorTool ? "true" : "false"
      );
      card.setAttribute("aria-label", tool.aria);
      card.title = tool.title;
      const wrap = document.createElement("span");
      wrap.className = "hud-build-bottom-dock__tool-card-preview-wrap";
      const img = document.createElement("img");
      img.className = "hud-build-bottom-dock__tool-card-thumb";
      img.width = 128;
      img.height = 128;
      img.decoding = "async";
      img.alt = "";
      img.draggable = false;
      img.dataset.dockRoomFloorPreview = tool.id;
      img.setAttribute("aria-hidden", "true");
      wrap.appendChild(img);
      thumbImgs.push({ id: tool.id, img });
      card.appendChild(wrap);
      const lab = document.createElement("span");
      lab.className = "hud-build-bottom-dock__tool-card-label";
      lab.textContent = tool.label;
      card.appendChild(lab);
      card.addEventListener("click", () => {
        selectRoomFloorTool(tool.id);
      });
      buildBottomDockTools.appendChild(card);
    }

    if (roomFloorTool === "noWalk") {
      setNoWalkFloorBrushActiveUi(true);
    } else if (roomFloorTool === "spawn") {
      exitNoWalkFloorBrushMode();
    } else {
      exitNoWalkFloorBrushMode();
      clearRoomEntrySpawnPickUi();
    }
    syncBuildDockFloorHueRowVisibility();
    syncBuildDockPlaceLabel();

    const g = inspectorPreviewGameRef;
    if (!g || thumbImgs.length === 0) return;
    const pass = dockThumbGlBindGen;
    dockThumbApplyTimeout = window.setTimeout(() => {
      dockThumbApplyTimeout = null;
      if (pass !== dockThumbGlBindGen || !inspectorPreviewGameRef) return;
      requestAnimationFrame(() => {
        if (pass !== dockThumbGlBindGen || !inspectorPreviewGameRef) return;
        for (const row of thumbImgs) {
          row.img.src =
            inspectorPreviewGameRef.getRoomFloorToolDockThumbnailDataUrl(
              row.id
            );
        }
      });
    }, 64);
  }

  function syncBuildDockTerrainShapeCardHighlights(
    activeShape: DockTerrainShapeId = dockTerrainShapeActiveIdResolved()
  ): void {
    for (const node of buildBottomDockTools.querySelectorAll(
      ".hud-build-bottom-dock__terrain-shape-card"
    )) {
      const card = node as HTMLButtonElement;
      const shape = card.dataset.terrainShape as DockTerrainShapeId | undefined;
      if (!shape) continue;
      const on =
        tileInspectorToolSelect.value === "block" && shape === activeShape;
      card.classList.toggle("hud-build-bottom-dock__tool-card--active", on);
      card.setAttribute("aria-pressed", on ? "true" : "false");
    }
    syncBuildDockPlaceLabel();
  }

  function dockTerrainBlockChromeActive(): boolean {
    return (
      !buildBottomDock.hidden &&
      hudPlayMode === "build" &&
      buildDockCategory !== "prefab" &&
      tileInspectorToolSelect.value === "block"
    );
  }

  function applyDockTerrainBlockPlacementChrome(): void {
    const on = dockTerrainBlockChromeActive();
    if (barAdvancedToggle) {
      barAdvancedToggle.hidden = on;
    }
    if (on) {
      setBarPopoverOpen(false);
      barRampDirRow.hidden = true;
    } else {
      barRampDirRow.hidden = !barRampCb.checked;
    }
  }

  function syncBuildDockToolStrip(): void {
    syncBuildDockToolStripInner();
    try {
      bhbSync();
    } catch {
      /* hotbar chrome not constructed yet during HUD init */
    }
  }

  function syncBuildDockToolStripInner(): void {
    if (buildDockRoomEditActive()) {
      if (buildDockRoomCategory === "roomSettings") {
        return;
      }
      syncBuildDockRoomFloorStrip();
      return;
    }
    dockThumbGlBindGen += 1;
    if (dockThumbApplyTimeout !== null) {
      clearTimeout(dockThumbApplyTimeout);
      dockThumbApplyTimeout = null;
    }
    if (terrainShapeThumbTimeout !== null) {
      clearTimeout(terrainShapeThumbTimeout);
      terrainShapeThumbTimeout = null;
    }
    const admin = barExperimentalOnly && !barExperimentalOnly.hidden;
    if (buildDockCategory === "prefab") {
      syncPrefabCategoryToolStrip();
      return;
    }

    const list = BUILD_DOCK_TOOLS[buildDockCategory].filter((tid) => {
      if (
        tid === "billboard" ||
        tid === "unlock-pad" ||
        tid === "attention-marker" ||
        tid === "sale-display" ||
        tid === "patrons-board"
      ) {
        return admin;
      }
      return true;
    });
    const cur = tileInspectorToolSelect.value as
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
      | "dice"
      | "prefab";
    const terrainBlockOnly =
      buildDockCategory === "terrain" &&
      list.length === 1 &&
      list[0] === "block";

    if (terrainBlockOnly) {
      for (const el of buildBottomDockTools.querySelectorAll(
        ".hud-build-bottom-dock__tool-card"
      )) {
        el.remove();
      }
      for (const el of buildBottomDockTools.querySelectorAll(
        ".hud-build-bottom-dock__terrain-shape-card"
      )) {
        el.remove();
      }
      buildBottomDockToolsEmpty.hidden = true;
      syncBuildDockBlockPreviewMount({
        inDock: buildDockShowsPlacementPreview(),
        compactDockChrome: true,
      });
      const activeShape: DockTerrainShapeId = dockTerrainShapeActiveIdResolved();
      const terrainThumbRows: {
        shape: DockTerrainShapeId;
        img: HTMLImageElement;
      }[] = [];
      for (const shape of DOCK_TERRAIN_SHAPE_ORDER) {
        const card = document.createElement("button");
        card.type = "button";
        card.className =
          "hud-build-bottom-dock__tool-card hud-build-bottom-dock__terrain-shape-card";
        if (cur === "block" && shape === activeShape) {
          card.classList.add("hud-build-bottom-dock__tool-card--active");
        }
        card.dataset.terrainShape = shape;
        card.setAttribute(
          "aria-pressed",
          shape === activeShape ? "true" : "false"
        );
        card.setAttribute("aria-label", dockTerrainShapeLabel(shape));
        const wrap = document.createElement("span");
        wrap.className = "hud-build-bottom-dock__tool-card-preview-wrap";
        const img = document.createElement("img");
        img.className = "hud-build-bottom-dock__tool-card-thumb";
        img.width = 128;
        img.height = 128;
        img.decoding = "async";
        img.alt = "";
        img.draggable = false;
        img.dataset.dockTerrainShapePreview = shape;
        img.setAttribute("aria-hidden", "true");
        wrap.appendChild(img);
        card.appendChild(wrap);
        terrainThumbRows.push({ shape, img });
        const lab = document.createElement("span");
        lab.className = "hud-build-bottom-dock__tool-card-label";
        lab.textContent = dockTerrainShapeLabel(shape).toUpperCase();
        card.appendChild(lab);
        card.addEventListener("click", () => {
          if (tileInspectorToolSelect.value !== "block") {
            tileInspectorToolSelect.value = "block";
            tileInspectorToolSelect.dispatchEvent(
              new Event("change", { bubbles: true })
            );
          }
          if (!applyPanelTerrainShape(shape)) {
            placementStyleHandler(dockTerrainShapePlacementPatch(shape));
            syncBuildDockTerrainShapeCardHighlights(shape);
          }
          bhbPushRecent("block", shape);
        });
        buildBottomDockTools.appendChild(card);
      }
      const gTerrain = inspectorPreviewGameRef;
      /* Opening the dock builds this strip again, so a hidden one needs no thumbnails. */
      if (gTerrain && terrainThumbRows.length > 0 && !buildBottomDock.hidden) {
        const passTerrain = dockThumbGlBindGen;
        const shapeIds = DOCK_TERRAIN_SHAPE_ORDER;
        terrainShapeThumbTimeout = window.setTimeout(() => {
          terrainShapeThumbTimeout = null;
          if (passTerrain !== dockThumbGlBindGen || !inspectorPreviewGameRef) {
            return;
          }
          requestAnimationFrame(() => {
            if (passTerrain !== dockThumbGlBindGen || !inspectorPreviewGameRef) {
              return;
            }
            const urls =
              inspectorPreviewGameRef.getTerrainDockShapeThumbnailDataUrls(
                shapeIds
              );
            for (const { shape, img } of terrainThumbRows) {
              const u = urls.get(shape);
              if (u) img.src = u;
            }
          });
        }, 64);
      }
      return;
    }

    syncBuildDockBlockPreviewMount({
      inDock: buildDockShowsPlacementPreview(),
      compactDockChrome: false,
    });

    buildBottomDockToolsEmpty.hidden = list.length > 0;
    for (const el of buildBottomDockTools.querySelectorAll(
      ".hud-build-bottom-dock__terrain-shape-card"
    )) {
      el.remove();
    }
    for (const el of buildBottomDockTools.querySelectorAll(
      ".hud-build-bottom-dock__tool-card"
    )) {
      el.remove();
    }
    for (const tid of list) {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "hud-build-bottom-dock__tool-card";
      if (tid === cur) card.classList.add("hud-build-bottom-dock__tool-card--active");
      card.dataset.tool = tid;
      card.setAttribute("aria-pressed", tid === cur ? "true" : "false");
      card.setAttribute("aria-label", toolLabelDock(tid));
      const isDockPreviewTool =
        tid === "teleporter" ||
        tid === "gate" ||
        tid === "unlock-pad" ||
        tid === "billboard" ||
        tid === "signpost" ||
        tid === "voxel-text" ||
        tid === "patrons-board" ||
        tid === "dice" ||
        tid === "attention-marker";
      if (isDockPreviewTool) {
        const wrap = document.createElement("span");
        wrap.className = "hud-build-bottom-dock__tool-card-preview-wrap";
        const img = document.createElement("img");
        img.className = "hud-build-bottom-dock__tool-card-thumb";
        img.width = 128;
        img.height = 128;
        img.decoding = "async";
        img.alt = "";
        img.draggable = false;
        img.dataset.dockToolPreview = tid;
        img.setAttribute("aria-hidden", "true");
        wrap.appendChild(img);
        card.appendChild(wrap);
      } else {
        const mini = document.createElement("span");
        mini.className = "hud-build-bottom-dock__tool-card-icon";
        mini.setAttribute("aria-hidden", "true");
        mini.textContent = tid === "prefab" ? "⊞" : "▤";
        card.appendChild(mini);
      }
      const lab = document.createElement("span");
      lab.className = "hud-build-bottom-dock__tool-card-label";
      lab.textContent = toolLabelDock(tid);
      card.appendChild(lab);
      card.addEventListener("click", () => {
        if (tileInspectorToolSelect.value !== tid) {
          tileInspectorToolSelect.value = tid;
          tileInspectorToolSelect.dispatchEvent(
            new Event("change", { bubbles: true })
          );
        }
      });
      buildBottomDockTools.appendChild(card);
    }
    // worldcup: seasonal "Ball" prop - isolated standalone placement mode (not part
    // of the core tool union, so it can be deleted with the rest of worldcup/).
    if (WORLDCUP_ENABLED_CLIENT && buildDockCategory === "props") {
      const ballCard = document.createElement("button");
      ballCard.type = "button";
      ballCard.className = "hud-build-bottom-dock__tool-card";
      if (worldcupBallModeActive) {
        ballCard.classList.add("hud-build-bottom-dock__tool-card--active");
      }
      ballCard.dataset.tool = "worldcupBall";
      ballCard.setAttribute(
        "aria-pressed",
        worldcupBallModeActive ? "true" : "false"
      );
      ballCard.setAttribute("aria-label", "Soccer ball");
      /* Drawn ball in the same 34px preview frame as the other slots (emoji sat off-center). */
      const ballIcon = document.createElement("span");
      ballIcon.className =
        "hud-build-bottom-dock__tool-card-preview-wrap bhb-ball-icon";
      ballIcon.setAttribute("aria-hidden", "true");
      ballIcon.innerHTML = `<svg viewBox="0 0 32 32" width="28" height="28">
        <defs><radialGradient id="bhb-ball-shade" cx="38%" cy="32%" r="75%">
          <stop offset="0" stop-color="#ffffff"/><stop offset="0.7" stop-color="#e6e9ef"/><stop offset="1" stop-color="#b9bfca"/>
        </radialGradient></defs>
        <circle cx="16" cy="16" r="13" fill="url(#bhb-ball-shade)" stroke="#1f2430" stroke-width="1.2"/>
        <path d="M16 10.2l5.1 3.7-1.9 6h-6.4l-1.9-6z" fill="#1f2430"/>
        <path d="M16 10.2V4.2M21.1 13.9l5.6-2M19.2 19.9l3.4 4.9M12.8 19.9l-3.4 4.9M10.9 13.9l-5.6-2" stroke="#1f2430" stroke-width="1.2" fill="none"/>
        <path d="M12.2 4.3l3.8 0 3.8 0-1.2 1.9h-5.2zM27.6 14.6l-1.4 4.2-2.1-.9.6-3.6zM4.4 14.6l1.4 4.2 2.1-.9-.6-3.6zM9.6 27.1l3.3-2.2 1 2.1zM22.4 27.1l-3.3-2.2-1 2.1z" fill="#1f2430"/>
      </svg>`;
      ballCard.appendChild(ballIcon);
      ballCard.title = "Soccer ball";
      const ballLab = document.createElement("span");
      ballLab.className = "hud-build-bottom-dock__tool-card-label";
      ballLab.textContent = "BALL";
      ballCard.appendChild(ballLab);
      ballCard.addEventListener("click", () => {
        // Reset to the neutral "block" tool first so activateBuildTool clears any
        // other active mode (teleporter/gate/etc.). That also flips the dock to the
        // "terrain" category, so we restore the "props" category + ball-mode flag
        // afterwards. Grid clicks are intercepted in main.ts before block placement.
        if (tileInspectorToolSelect.value !== "block") {
          tileInspectorToolSelect.value = "block";
          tileInspectorToolSelect.dispatchEvent(
            new Event("change", { bubbles: true })
          );
        }
        worldcupBallModeActive = true;
        buildDockCategory = "props";
        for (const [c, b] of buildDockTabByCategory) {
          const on = c === "props";
          b.setAttribute("aria-selected", on ? "true" : "false");
          b.classList.toggle("hud-build-bottom-dock__tab--active", on);
        }
        syncBuildDockToolStrip();
        syncBuildDockContextParams();
      });
      buildBottomDockTools.appendChild(ballCard);
    }
    type DockThumbTool =
      | "teleporter"
      | "gate"
      | "unlock-pad"
      | "billboard"
      | "signpost"
      | "attention-marker";
    const thumbRows: { tid: DockThumbTool; img: HTMLImageElement }[] = [];
    for (const tid of list) {
      if (
        tid !== "teleporter" &&
        tid !== "gate" &&
        tid !== "unlock-pad" &&
        tid !== "billboard" &&
        tid !== "signpost" &&
        tid !== "voxel-text" &&
        tid !== "patrons-board" &&
        tid !== "dice" &&
        tid !== "attention-marker"
      ) {
        continue;
      }
      const btn = buildBottomDockTools.querySelector(
        `button.hud-build-bottom-dock__tool-card[data-tool="${tid}"]`
      ) as HTMLButtonElement | null;
      const img = btn?.querySelector(
        "img.hud-build-bottom-dock__tool-card-thumb"
      ) as HTMLImageElement | null;
      if (img && tid === "signpost") {
        /* Drawn icon: the 3D bake is unreadable at slot size. */
        img.src = SIGNPOST_SLOT_ICON_URL;
      } else if (img && tid === "voxel-text") {
        img.src = VOXEL_TEXT_SLOT_ICON_URL;
      } else if (img && tid === "patrons-board") {
        img.src = PATRONS_BOARD_SLOT_ICON_URL;
      } else if (img && tid === "dice") {
        img.src = DICE_SLOT_ICON_URL;
      } else if (img && tid !== "signpost" && tid !== "voxel-text" && tid !== "patrons-board" && tid !== "dice") {
        thumbRows.push({ tid, img });
      }
    }
    const g = inspectorPreviewGameRef;
    if (!g || thumbRows.length === 0) {
      return;
    }
    const pass = dockThumbGlBindGen;
    const tids = thumbRows.map((r) => r.tid);
    dockThumbApplyTimeout = window.setTimeout(() => {
      dockThumbApplyTimeout = null;
      if (pass !== dockThumbGlBindGen || !inspectorPreviewGameRef) {
        return;
      }
      requestAnimationFrame(() => {
        if (pass !== dockThumbGlBindGen || !inspectorPreviewGameRef) {
          return;
        }
        const urls = inspectorPreviewGameRef.getDockStripThumbnailDataUrls(tids);
        for (const { tid, img } of thumbRows) {
          const u = urls.get(tid);
          if (u) img.src = u;
        }
      });
    }, 64);
  }

  function syncBuildDockFromToolSelect(): void {
    const tool = tileInspectorToolSelect.value as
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
      | "dice"
      | "prefab";
    const homeCategory = categoryForToolDock(tool);
    buildDockCategory =
      bhbPinnedCategory !== null && homeCategory !== "prefab"
        ? bhbPinnedCategory
        : homeCategory;
    if (homeCategory === "prefab") bhbPinnedCategory = null;
    for (const [c, b] of buildDockTabByCategory) {
      const on = c === buildDockCategory;
      b.setAttribute("aria-selected", on ? "true" : "false");
      b.classList.toggle("hud-build-bottom-dock__tab--active", on);
    }
    syncBuildDockToolStrip();
    syncBuildDockPlaceLabel();
    applyDockTerrainBlockPlacementChrome();
  }

  function syncBuildBottomDockLayoutMode(): void {
    const roomEdit = buildDockRoomEditActive();
    buildBottomDockCategoryTabs.hidden = roomEdit;
    buildBottomDockRoomCategoryTabs.hidden = !roomEdit;
    buildBottomDockRowA.classList.remove(
      "hud-build-bottom-dock__row--picker-hidden"
    );
    if (roomEdit) {
      syncBuildDockRoomCategoryChrome();
    } else {
      setBuildDockRoomBgPopoverOpen(false);
      buildDockRoomSettingsPanel.hidden = true;
      buildBottomDockContext.classList.remove(
        "hud-build-bottom-dock__context--room-settings",
        "hud-build-bottom-dock__context--floor"
      );
      buildBottomDockContext.hidden = false;
      buildDockContextMods.hidden = false;
      buildBottomDockTools.hidden = false;
      syncBuildDockFloorHueRowVisibility();
    }
    syncBuildDockToolStrip();
    requestAnimationFrame(() => updateBuildBottomDockInset());
  }

  function updateBuildBottomDockToolsRowHeight(): void {
    if (buildBottomDock.hidden || buildBottomDockRowA.classList.contains(
      "hud-build-bottom-dock__row--picker-hidden"
    )) {
      buildBottomDockRowA.style.removeProperty("--hud-build-dock-tools-row-height");
      return;
    }
    const toolsH = Math.ceil(buildBottomDockTools.getBoundingClientRect().height);
    buildBottomDockRowA.style.setProperty(
      "--hud-build-dock-tools-row-height",
      `${toolsH}px`
    );
  }

  /**
   * Portrait Pay: reparent the color column out of the parameters panel so `position: fixed`
   * is not trapped by the panel's `backdrop-filter` / `overflow` containing block.
   */
  function mountBuildDockContextColorSpread(): void {
    /* Hotbar: color always stays inside the options popover (no portrait spread). */
    const colorHome = buildDockContextGrid;
    if (buildDockContextColor.parentElement !== colorHome) {
      colorHome.appendChild(buildDockContextColor);
    }
  }

  /** Portrait Pay spread layout: measure params (left) and preview + color stack (right). */
  function applyBuildDockSpreadFloatVars(): void {
    if (mobilePlayLayoutMode !== "portrait" || buildBottomDock.hidden) {
      ui.style.removeProperty("--hud-build-dock-context-height");
      ui.style.removeProperty("--hud-build-dock-preview-height");
      ui.style.removeProperty("--hud-build-dock-color-stack-height");
      ui.style.removeProperty("--hud-build-dock-preview-color-gap");
      return;
    }

    const floorShell =
      buildBottomDockContext.classList.contains(
        "hud-build-bottom-dock__context--floor"
      ) && !buildBottomDockContext.hidden;

    let contextH = 0;
    if (!buildBottomDockContext.hidden && !floorShell) {
      const h = Math.ceil(buildBottomDockContext.getBoundingClientRect().height);
      if (h > 0) contextH = h;
    }

    let previewH = 0;
    if (!buildBottomDockPreviewSatellite.hidden) {
      const h = Math.ceil(
        buildBottomDockPreviewSatellite.getBoundingClientRect().height
      );
      if (h > 0) previewH = h;
    }

    let colorStackH = 0;
    if (!buildDockContextColor.hidden) {
      const colorH = Math.ceil(
        buildDockContextColor.getBoundingClientRect().height
      );
      if (colorH > 0) colorStackH = colorH;
    }

    const previewColorGap = previewH > 0 && colorStackH > 0 ? 6 : 0;
    ui.style.setProperty("--hud-build-dock-context-height", `${contextH}px`);
    ui.style.setProperty("--hud-build-dock-preview-height", `${previewH}px`);
    ui.style.setProperty("--hud-build-dock-color-stack-height", `${colorStackH}px`);
    ui.style.setProperty("--hud-build-dock-preview-color-gap", `${previewColorGap}px`);
  }

  function syncBuildDockSpreadFloatVars(): void {
    mountBuildDockContextColorSpread();
    applyBuildDockSpreadFloatVars();
    requestAnimationFrame(() => applyBuildDockSpreadFloatVars());
  }

  function updateBuildBottomDockInset(): void {
    if (buildBottomDock.hidden) {
      ui.style.setProperty("--hud-build-dock-height", "0px");
      buildBottomDockRowA.style.removeProperty("--hud-build-dock-tools-row-height");
      ui.style.removeProperty("--hud-build-dock-context-height");
      ui.style.removeProperty("--hud-build-dock-preview-height");
      ui.style.removeProperty("--hud-build-dock-color-stack-height");
      ui.style.removeProperty("--hud-build-dock-preview-color-gap");
      syncHudAboveBottomBand();
      return;
    }
    updateBuildBottomDockToolsRowHeight();
    const panelH = Math.ceil(buildBottomDockPanel.getBoundingClientRect().height);
    const previewFloated =
      mobilePlayLayoutMode === "portrait" ||
      (payRightRail !== null &&
        buildBottomDockPreviewSatellite.parentElement === payRightRail);
    void previewFloated;
    /* Hotbar: the preview satellite floats above the bar and never pushes the inset. */
    const satelliteH = 0;
    ui.style.setProperty(
      "--hud-build-dock-height",
      `${panelH + satelliteH}px`
    );
    syncBuildDockSpreadFloatVars();
    syncHudAboveBottomBand();
  }

  function syncBuildBottomDockVisibility(): void {
    const editMode = hudPlayMode === "build" || hudPlayMode === "floor";
    const show = editMode && !buildModeStrip.hidden;
    if (!show) {
      setBuildDockRoomBgPopoverOpen(false);
    }
    buildBottomDock.hidden = !show;
    ui.classList.toggle("hud--build-bottom-dock-visible", show);
    syncBuildBottomDockLayoutMode();
    syncBuildDockFromToolSelect();
    syncBuildDockDeselectChrome();
    updateBuildBottomDockInset();
    try {
      bhbSync();
    } catch {
      /* hotbar chrome not constructed yet during HUD init */
    }
    requestAnimationFrame(() => syncHudLayoutInsets());
  }

  const buildBottomDockResizeRo = new ResizeObserver(() => {
    updateBuildBottomDockInset();
    if (buildDockCubeRotPopover && !buildDockCubeRotPopover.hidden) {
      layoutBuildDockCubeRotPopover();
    }
  });
  buildBottomDockResizeRo.observe(buildBottomDock);
  buildBottomDockResizeRo.observe(buildBottomDockPanel);
  buildBottomDockResizeRo.observe(buildBottomDockTools);
  buildBottomDockResizeRo.observe(buildBottomDockPreviewSatellite);
  buildBottomDockResizeRo.observe(buildDockContextColor);
  buildBottomDockResizeRo.observe(buildBottomDockContext);

  function layoutBuildDockRoomBgPopover(): void {
    if (!buildDockRoomBgPopover || buildDockRoomBgPopover.hidden) return;
    const margin = 8;
    const anchor = buildDockRoomBgSwatch;
    const ar = anchor.getBoundingClientRect();
    const pr = buildDockRoomBgPopover.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left = ar.left + ar.width / 2 - pr.width / 2;
    left = Math.max(margin, Math.min(left, vw - margin - pr.width));
    let top = ar.top - pr.height - margin;
    const minTop = margin;
    if (top < minTop) {
      top = ar.bottom + margin;
    }
    if (top + pr.height > vh - margin) {
      top = Math.max(minTop, vh - margin - pr.height);
    }
    buildDockRoomBgPopover.style.left = `${left}px`;
    buildDockRoomBgPopover.style.top = `${top}px`;
  }

  function setBuildDockRoomBgPopoverOpen(open: boolean): void {
    if (!buildDockRoomBgPopover) return;
    if (!open) {
      closePaletteHueHexPopover();
      buildDockRoomBgPopover.hidden = true;
      buildDockRoomBgSwatch.setAttribute("aria-expanded", "false");
      buildDockRoomBgSwatch.classList.remove(
        "hud-build-bottom-dock__room-bg-swatch--open"
      );
      return;
    }
    if (!roomBgSettingsAllowed || !buildDockRoomEditActive()) return;
    setBuildDockCubeRotPopoverOpen(false);
    setBuildEditKindOverlayOpen(false);
    buildDockRoomBgPopover.hidden = false;
    buildDockRoomBgSwatch.setAttribute("aria-expanded", "true");
    buildDockRoomBgSwatch.classList.add(
      "hud-build-bottom-dock__room-bg-swatch--open"
    );
    requestAnimationFrame(() => {
      requestAnimationFrame(() => layoutBuildDockRoomBgPopover());
    });
  }

  buildDockRoomBgSwatch.addEventListener("click", (e) => {
    e.stopPropagation();
    setBuildDockRoomBgPopoverOpen(buildDockRoomBgPopover.hidden);
  });

  function layoutBuildDockCubeRotPopover(): void {
    if (!buildDockCubeRotPopover || buildDockCubeRotPopover.hidden) return;
    const margin = 8;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const pr = buildDockCubeRotPopover.getBoundingClientRect();
    const minTop = margin;

    if (!buildBottomDockPreviewSatellite.hidden) {
      const ar = buildBottomDockPreviewSatellite.getBoundingClientRect();
      let left = ar.left - pr.width - margin;
      let top = ar.top + (ar.height - pr.height) / 2;
      left = Math.max(margin, Math.min(left, vw - margin - pr.width));
      top = Math.max(minTop, Math.min(top, vh - margin - pr.height));
      buildDockCubeRotPopover.style.left = `${left}px`;
      buildDockCubeRotPopover.style.top = `${top}px`;
      return;
    }

    if (!buildDockCubeRotTrigger) return;
    const ar = buildDockCubeRotTrigger.getBoundingClientRect();
    let left = ar.left + ar.width / 2 - pr.width / 2;
    left = Math.max(margin, Math.min(left, vw - margin - pr.width));
    let top = ar.top - pr.height - margin;
    if (top < minTop) {
      top = ar.bottom + margin;
    }
    if (top + pr.height > vh - margin) {
      top = Math.max(minTop, vh - margin - pr.height);
    }
    buildDockCubeRotPopover.style.left = `${left}px`;
    buildDockCubeRotPopover.style.top = `${top}px`;
  }

  function setBuildDockCubeRotPopoverOpen(open: boolean): void {
    if (!buildDockCubeRotPopover || !buildDockCubeRotTrigger) return;
    if (!open) {
      buildDockCubeRotPopover.hidden = true;
      buildDockCubeRotTrigger.setAttribute("aria-expanded", "false");
      buildDockCubeRotTrigger.classList.remove(
        "hud-build-bottom-dock__cube-rot-trigger--open"
      );
      return;
    }
    if (buildDockRoomEditActive()) return;
    const { pyramid, hex, sphere, ramp } = buildDockContextShapeState();
    if (hex || pyramid || sphere || ramp) return;
    setBuildDockRoomBgPopoverOpen(false);
    setBuildEditKindOverlayOpen(false);
    buildDockCubeRotPopover.hidden = false;
    buildDockCubeRotTrigger.setAttribute("aria-expanded", "true");
    buildDockCubeRotTrigger.classList.add(
      "hud-build-bottom-dock__cube-rot-trigger--open"
    );
    requestAnimationFrame(() => {
      requestAnimationFrame(() => layoutBuildDockCubeRotPopover());
    });
  }

  if (buildDockCubeRotTrigger) {
    buildDockCubeRotTrigger.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
    });
    buildDockCubeRotTrigger.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!buildDockCubeRotPopover) return;
      setBuildDockCubeRotPopoverOpen(buildDockCubeRotPopover.hidden);
    });
  }

  ui.addEventListener(
    "pointerdown",
    (e) => {
      const t = e.target as Node;
      if (buildDockCubeRotPopover && !buildDockCubeRotPopover.hidden) {
        if (
          !buildDockCubeRotPopover.contains(t) &&
          buildDockCubeRotTrigger &&
          !buildDockCubeRotTrigger.contains(t)
        ) {
          setBuildDockCubeRotPopoverOpen(false);
        }
      }
      if (buildDockRoomBgPopover && !buildDockRoomBgPopover.hidden) {
        if (
          !buildDockRoomBgPopover.contains(t) &&
          !buildDockRoomBgSwatch.contains(t)
        ) {
          setBuildDockRoomBgPopoverOpen(false);
        }
      }
      if (!buildEditKindPopover.hidden) {
        if (
          !buildEditKindPopover.contains(t) &&
          !buildEditKindTrigger.contains(t)
        ) {
          setBuildEditKindOverlayOpen(false);
        }
      }
    },
    true
  );

  window.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (buildDockCubeRotPopover && !buildDockCubeRotPopover.hidden) {
      setBuildDockCubeRotPopoverOpen(false);
    }
    if (buildDockRoomBgPopover && !buildDockRoomBgPopover.hidden) {
      setBuildDockRoomBgPopoverOpen(false);
    }
    if (!buildEditKindPopover.hidden) {
      setBuildEditKindOverlayOpen(false);
    }
  });

  function syncBuildDockFloorHueRowVisibility(): void {
    const floorTabActive =
      buildDockRoomEditActive() && buildDockRoomCategory === "floor";
    const floorExpandOn =
      floorTabActive &&
      inspectorPreviewGameRef?.getFloorExpandMode() === true &&
      !isBuildObjectSelectionActive();
    const colorPaintActive = floorExpandOn && roomFloorTool === "floor";
    const brushSizeActive =
      floorExpandOn &&
      (roomFloorTool === "floor" || roomFloorTool === "noWalk");
    const spawnToolActive =
      floorExpandOn &&
      roomFloorTool === "spawn" &&
      roomEntrySpawnSettingsAllowed;
    floorShapeColorRow.hidden = !floorTabActive;
    buildDockFloorBrushSettingRow.hidden = !brushSizeActive;
    floorColorPickerColumn.hidden = !colorPaintActive;
    floorColorMetaRow.hidden = !colorPaintActive;
    roomFloorSpawnActions.hidden = !spawnToolActive;
    if (!colorPaintActive) {
      exitFloorEyedropperMode();
    }
    if (!floorExpandOn || roomFloorTool !== "noWalk") {
      exitNoWalkFloorBrushMode();
    }
    if (floorExpandOn && roomFloorTool === "noWalk" && !noWalkFloorBrushActive) {
      setNoWalkFloorBrushActiveUi(true);
    }
  }

  function syncBuildDockRoomCategoryChrome(): void {
    const roomEdit = buildDockRoomEditActive();
    if (!roomEdit) {
      buildDockRoomSettingsPanel.hidden = true;
      buildBottomDockContext.classList.remove(
        "hud-build-bottom-dock__context--room-settings",
        "hud-build-bottom-dock__context--floor"
      );
      buildBottomDockTools.hidden = false;
      buildBottomDockContext.hidden = false;
      buildDockContextColor.hidden = false;
      buildDockContextTop.hidden = false;
      if (tileInspectorRoot) tileInspectorRoot.hidden = false;
      syncBuildDockFloorHueRowVisibility();
      return;
    }
    const settingsTab = buildDockRoomCategory === "roomSettings";
    const floorTab = buildDockRoomCategory === "floor";
    const roomSettingsVisible =
      settingsTab &&
      (roomBgSettingsAllowed || roomDeployablesRow.hidden === false);
    buildBottomDockTools.hidden = settingsTab;
    buildDockRoomSettingsPanel.hidden = !roomSettingsVisible;
    buildDockRoomBgSettingRow.hidden = !roomBgSettingsAllowed;
    buildDockRoomBgSwatch.disabled = !roomBgSettingsAllowed;
    buildBottomDockContext.classList.toggle(
      "hud-build-bottom-dock__context--room-settings",
      roomSettingsVisible
    );
    buildBottomDockContext.classList.toggle(
      "hud-build-bottom-dock__context--floor",
      floorTab
    );
    if (roomSettingsVisible) {
      buildBottomDockContext.hidden = false;
      // The floor tab hides it.
      buildDockContextMods.hidden = false;
      buildDockContextColor.hidden = true;
      buildDockContextTop.hidden = true;
      if (tileInspectorRoot) tileInspectorRoot.hidden = true;
      syncBuildDockFloorHueRowVisibility();
      return;
    }
    setBuildDockRoomBgPopoverOpen(false);
    setBuildDockCubeRotPopoverOpen(false);
    if (floorTab) {
      /* Floor tab: color wheel + brush in the context column (tile tint wired later). */
      buildBottomDockContext.hidden = false;
      buildDockContextColor.hidden = false;
      buildDockContextMods.hidden = true;
      buildDockContextTop.hidden = true;
      if (tileInspectorRoot) tileInspectorRoot.hidden = true;
      syncBuildDockFloorHueRowVisibility();
      return;
    }
    buildBottomDockContext.hidden = true;
    buildDockContextColor.hidden = true;
    buildDockContextMods.hidden = true;
    buildDockContextTop.hidden = true;
    if (tileInspectorRoot) tileInspectorRoot.hidden = true;
    syncBuildDockFloorHueRowVisibility();
  }

  ui.appendChild(buildBottomDock);

  const playerMenu = createPlayerMenu(ui);
  const onlineMenu = createOnlinePlayersMenu(ui, {
    requestPlayers: () => onlineMenuHandlers.requestPlayers(),
    goToPlayer: (address) => onlineMenuHandlers.goToPlayer(address),
    openMembership: (usedUp) => onlineMenuHandlers.openMembership(usedUp),
    loadIdenticon: (img, address) => void loadCtxIdenticon(img, address),
    onOpenChange: (open) => {
      if (open) windowOpened("online", () => onlineMenu.close());
      else windowClosed("online");
      if (open) opts?.overlayBack?.push("online", () => onlineMenu.close());
      else if (opts?.overlayBack?.isOpen("online")) opts.overlayBack.dismiss("online");
    },
  });
  playerMenuLayer = playerMenu;
  const usableBag = createUsableBag(ui);
  let usableBagLoadSeq = 0;
  /** Owned Deployables for the Bag; refetched on every open so a fresh purchase shows up. */
  async function loadUsableBagItems(): Promise<void> {
    const seq = ++usableBagLoadSeq;
    usableBag.setItems(null);
    try {
      const { fetchWardrobe } = await import("../cosmetics/api.js");
      const { deployableEmoji } = await import("../cosmetics/cosmeticLooks.js");
      const w = await fetchWardrobe({ force: true });
      if (seq !== usableBagLoadSeq) return;
      const owned = new Set(w.entitlements.map((e) => e.cosmeticSku));
      usableBag.setItems(
        w.shop
          .filter((s) => s.slot === "deployable" && owned.has(s.cosmeticSku))
          .map((s) => ({
            sku: s.cosmeticSku,
            label: s.displayName,
            glyph: deployableEmoji(s.presetId),
            description: s.description,
          }))
      );
    } catch {
      if (seq !== usableBagLoadSeq) return;
      usableBag.setLoadError("Couldn't load your items. Try again in a moment.");
    }
  }
  usableBag.onOpenChange((open) => {
    if (!open) {
      windowClosed("bag");
      return;
    }
    windowOpened("bag", usableBag.close);
    void loadUsableBagItems();
  });
  usableBag.onOpenShop(() => {
    openOwnPlayerProfileFromBar("shop");
  });
  const telescopeControl = createTelescopeControl(playerMenu.tools);

  const buildQuickBtn = document.createElement("button");
  buildQuickBtn.type = "button";
  buildQuickBtn.className = "build-quick-control";
  buildQuickBtn.hidden = true;
  buildQuickBtn.setAttribute("aria-pressed", "false");
  buildQuickBtn.setAttribute("aria-label", "Build");
  buildQuickBtn.title = "Build. Turn on to edit; turn off to move. Shortcut: B.";
  buildQuickBtn.innerHTML = HUD_MODE_ICON_BUILD.replace(
    "hud-mode-icon",
    "build-quick-control__icon"
  );
  playerMenu.tools.appendChild(buildQuickBtn);
  const forumPanel = createForumPanel({
    parent: ui,
    buttonSlot: playerMenu.forumSlot,
    openPrivate: () => showFeedbackOverlay(),
    openUpdate: (update, start) =>
      openUpdate(update, { parent: frame, overlayBack: opts?.overlayBack, start, feedback: forumPanel.feedback }),
    openProfile: openPlayerProfileByAddress,
    overlayBack: opts?.overlayBack,
  });
  forumPanel.onUnreadChange((unread) => playerMenu.setForumUnread(unread));
  let buildQuickGuestMode = false;
  /** Guests own no Entitlements: no Bag. */
  let usableBagGuestMode = false;

  let playerMenuLogoutHandler = (): void => {};
  let playerMenuLeaveHandler = (): void => {};
  let playerMenuLongPressHandler = (): void => {};
  playerMenu.root.addEventListener(
    "click",
    () => {
      closeActionWheel();
    },
    { capture: true }
  );

  const tileInspectorPyramidBaseRow = tileInspectorRoot.querySelector(
    "#tile-inspector-pyramid-base-row"
  ) as HTMLElement | null;
  const tileInspectorPyramidBaseInput = tileInspectorRoot.querySelector(
    "#tile-inspector-pyramid-base"
  ) as HTMLInputElement | null;
  const tileInspectorPyramidBaseVal = tileInspectorRoot.querySelector(
    "#tile-inspector-pyramid-base-val"
  ) as HTMLElement | null;
  const tileInspectorPyramidBaseDec = tileInspectorRoot.querySelector(
    "#tile-inspector-pyramid-base-dec"
  ) as HTMLButtonElement | null;
  const tileInspectorPyramidBaseInc = tileInspectorRoot.querySelector(
    "#tile-inspector-pyramid-base-inc"
  ) as HTMLButtonElement | null;
  const tileInspectorHexWidthRow = tileInspectorRoot.querySelector(
    "#tile-inspector-hex-width-row"
  ) as HTMLElement | null;
  const tileInspectorHexWidthInput = tileInspectorRoot.querySelector(
    "#tile-inspector-hex-width"
  ) as HTMLInputElement | null;
  const tileInspectorHexWidthVal = tileInspectorRoot.querySelector(
    "#tile-inspector-hex-width-val"
  ) as HTMLElement | null;
  const tileInspectorHexWidthDec = tileInspectorRoot.querySelector(
    "#tile-inspector-hex-width-dec"
  ) as HTMLButtonElement | null;
  const tileInspectorHexWidthInc = tileInspectorRoot.querySelector(
    "#tile-inspector-hex-width-inc"
  ) as HTMLButtonElement | null;
  const tileInspectorSphereSizeRow = tileInspectorRoot.querySelector(
    "#tile-inspector-sphere-size-row"
  ) as HTMLElement | null;
  const tileInspectorSphereSizeInput = tileInspectorRoot.querySelector(
    "#tile-inspector-sphere-size"
  ) as HTMLInputElement | null;
  const tileInspectorSphereSizeVal = tileInspectorRoot.querySelector(
    "#tile-inspector-sphere-size-val"
  ) as HTMLElement | null;
  const tileInspectorSphereSizeDec = tileInspectorRoot.querySelector(
    "#tile-inspector-sphere-size-dec"
  ) as HTMLButtonElement | null;
  const tileInspectorSphereSizeInc = tileInspectorRoot.querySelector(
    "#tile-inspector-sphere-size-inc"
  ) as HTMLButtonElement | null;
  const tileInspectorCubeRotXInput = buildDockCubeRotPopover?.querySelector(
    "#tile-inspector-cube-rot-x"
  ) as HTMLInputElement | null;
  const tileInspectorCubeRotXVal = buildDockCubeRotPopover?.querySelector(
    "#tile-inspector-cube-rot-x-val"
  ) as HTMLElement | null;
  const tileInspectorCubeRotXDec = buildDockCubeRotPopover?.querySelector(
    "#tile-inspector-cube-rot-x-dec"
  ) as HTMLButtonElement | null;
  const tileInspectorCubeRotXInc = buildDockCubeRotPopover?.querySelector(
    "#tile-inspector-cube-rot-x-inc"
  ) as HTMLButtonElement | null;
  const tileInspectorCubeRotYInput = buildDockCubeRotPopover?.querySelector(
    "#tile-inspector-cube-rot-y"
  ) as HTMLInputElement | null;
  const tileInspectorCubeRotYVal = buildDockCubeRotPopover?.querySelector(
    "#tile-inspector-cube-rot-y-val"
  ) as HTMLElement | null;
  const tileInspectorCubeRotYDec = buildDockCubeRotPopover?.querySelector(
    "#tile-inspector-cube-rot-y-dec"
  ) as HTMLButtonElement | null;
  const tileInspectorCubeRotYInc = buildDockCubeRotPopover?.querySelector(
    "#tile-inspector-cube-rot-y-inc"
  ) as HTMLButtonElement | null;
  const tileInspectorCubeRotZInput = buildDockCubeRotPopover?.querySelector(
    "#tile-inspector-cube-rot-z"
  ) as HTMLInputElement | null;
  const tileInspectorCubeRotZVal = buildDockCubeRotPopover?.querySelector(
    "#tile-inspector-cube-rot-z-val"
  ) as HTMLElement | null;
  const tileInspectorCubeRotZDec = buildDockCubeRotPopover?.querySelector(
    "#tile-inspector-cube-rot-z-dec"
  ) as HTMLButtonElement | null;
  const tileInspectorCubeRotZInc = buildDockCubeRotPopover?.querySelector(
    "#tile-inspector-cube-rot-z-inc"
  ) as HTMLButtonElement | null;

  function syncTileInspectorCubeRotAxisLabel(
    input: HTMLInputElement | null,
    valEl: HTMLElement | null,
    dec: HTMLButtonElement | null,
    inc: HTMLButtonElement | null
  ): void {
    if (!input || !valEl) return;
    const step = clampCubeRotStep(input.value);
    input.value = String(step);
    const label = cubeRotStepLabel(step);
    valEl.textContent = label;
    input.setAttribute("aria-valuetext", label);
    if (dec) dec.disabled = step <= 0;
    if (inc) inc.disabled = step >= 3;
  }

  function syncBuildDockCubeRotTriggerLabel(): void {
    if (!buildDockCubeRotTriggerLabel) return;
    const rot = normalizeCubeRotation({
      cubeRotX: Number(tileInspectorCubeRotXInput?.value ?? 0),
      cubeRotY: Number(tileInspectorCubeRotYInput?.value ?? 0),
      cubeRotZ: Number(tileInspectorCubeRotZInput?.value ?? 0),
    });
    buildDockCubeRotTriggerLabel.textContent = `${cubeRotStepLabel(rot.cubeRotX)}, ${cubeRotStepLabel(rot.cubeRotY)}, ${cubeRotStepLabel(rot.cubeRotZ)}`;
    if (buildDockCubeRotTrigger) {
      buildDockCubeRotTrigger.title = `Rotation - X ${cubeRotStepLabel(rot.cubeRotX)}, Y ${cubeRotStepLabel(rot.cubeRotY)}, Z ${cubeRotStepLabel(rot.cubeRotZ)}`;
    }
  }

  function syncTileInspectorCubeRotLabels(): void {
    syncTileInspectorCubeRotAxisLabel(
      tileInspectorCubeRotXInput,
      tileInspectorCubeRotXVal,
      tileInspectorCubeRotXDec,
      tileInspectorCubeRotXInc
    );
    syncTileInspectorCubeRotAxisLabel(
      tileInspectorCubeRotYInput,
      tileInspectorCubeRotYVal,
      tileInspectorCubeRotYDec,
      tileInspectorCubeRotYInc
    );
    syncTileInspectorCubeRotAxisLabel(
      tileInspectorCubeRotZInput,
      tileInspectorCubeRotZVal,
      tileInspectorCubeRotZDec,
      tileInspectorCubeRotZInc
    );
    syncBuildDockCubeRotTriggerLabel();
  }

  function syncTileInspectorCubeRotFromSteps(
    rotX: number,
    rotY: number,
    rotZ: number
  ): void {
    if (tileInspectorCubeRotXInput) {
      tileInspectorCubeRotXInput.value = String(clampCubeRotStep(rotX));
    }
    if (tileInspectorCubeRotYInput) {
      tileInspectorCubeRotYInput.value = String(clampCubeRotStep(rotY));
    }
    if (tileInspectorCubeRotZInput) {
      tileInspectorCubeRotZInput.value = String(clampCubeRotStep(rotZ));
    }
    syncTileInspectorCubeRotLabels();
  }

  function emitTileInspectorCubeRotChange(): void {
    const rot = normalizeCubeRotation({
      cubeRotX: Number(tileInspectorCubeRotXInput?.value ?? 0),
      cubeRotY: Number(tileInspectorCubeRotYInput?.value ?? 0),
      cubeRotZ: Number(tileInspectorCubeRotZInput?.value ?? 0),
    });
    if (buildDockBlockSelectionParamsActive()) {
      emitPanelProps();
      return;
    }
    /* Like color preview: update game + 3D only - avoid syncBuildHud resetting steppers. */
    inspectorPreviewGameRef?.setPlacementBlockStyle(rot);
  }

  function bumpCubeRotStep(current: number, delta: number): number {
    return clampCubeRotStep(clampCubeRotStep(current) + delta);
  }

  function applyTileInspectorCubeRotXValue(next: number): void {
    if (!tileInspectorCubeRotXInput) return;
    tileInspectorCubeRotXInput.value = String(clampCubeRotStep(next));
    syncTileInspectorCubeRotLabels();
    emitTileInspectorCubeRotChange();
  }

  function applyTileInspectorCubeRotYValue(next: number): void {
    if (!tileInspectorCubeRotYInput) return;
    tileInspectorCubeRotYInput.value = String(clampCubeRotStep(next));
    syncTileInspectorCubeRotLabels();
    emitTileInspectorCubeRotChange();
  }

  function applyTileInspectorCubeRotZValue(next: number): void {
    if (!tileInspectorCubeRotZInput) return;
    tileInspectorCubeRotZInput.value = String(clampCubeRotStep(next));
    syncTileInspectorCubeRotLabels();
    emitTileInspectorCubeRotChange();
  }

  function syncTileInspectorPyramidBaseLabel(): void {
    if (!tileInspectorPyramidBaseInput || !tileInspectorPyramidBaseVal) return;
    const raw = Math.min(
      165,
      Math.max(100, Math.floor(Number(tileInspectorPyramidBaseInput.value)))
    );
    tileInspectorPyramidBaseInput.value = String(raw);
    tileInspectorPyramidBaseVal.textContent = `${raw}%`;
    tileInspectorPyramidBaseInput.setAttribute("aria-valuetext", `${raw}%`);
    if (tileInspectorPyramidBaseDec) {
      tileInspectorPyramidBaseDec.disabled = raw <= 100;
    }
    if (tileInspectorPyramidBaseInc) {
      tileInspectorPyramidBaseInc.disabled = raw >= 165;
    }
  }
  function pyramidBasePercentFromScale(scale: number): number {
    return Math.round(clampPyramidBaseScale(scale) * 100);
  }

  function syncBarPyramidBaseSliderFromScale(scale: number): void {
    if (buildDockBlockSelectionParamsActive()) return;
    if (!tileInspectorPyramidBaseInput) return;
    const pct = pyramidBasePercentFromScale(scale);
    const stepped = Math.round((pct - 100) / 5) * 5 + 100;
    const v = Math.min(165, Math.max(100, stepped));
    tileInspectorPyramidBaseInput.value = String(v);
    syncTileInspectorPyramidBaseLabel();
  }

  function prismRadiusPercentFromScale(scale: number): number {
    return Math.round(clampHexRadiusScale(scale) * 100);
  }

  function syncTileInspectorHexWidthLabel(): void {
    if (!tileInspectorHexWidthInput || !tileInspectorHexWidthVal) return;
    const raw = Math.min(
      100,
      Math.max(25, Math.floor(Number(tileInspectorHexWidthInput.value)))
    );
    tileInspectorHexWidthInput.value = String(raw);
    tileInspectorHexWidthVal.textContent = `${raw}%`;
    tileInspectorHexWidthInput.setAttribute("aria-valuetext", `${raw}%`);
    if (tileInspectorHexWidthDec) {
      tileInspectorHexWidthDec.disabled = raw <= 25;
    }
    if (tileInspectorHexWidthInc) {
      tileInspectorHexWidthInc.disabled = raw >= 100;
    }
  }

  function syncTileInspectorSphereSizeLabel(): void {
    if (!tileInspectorSphereSizeInput || !tileInspectorSphereSizeVal) return;
    const raw = Math.min(
      100,
      Math.max(25, Math.floor(Number(tileInspectorSphereSizeInput.value)))
    );
    tileInspectorSphereSizeInput.value = String(raw);
    tileInspectorSphereSizeVal.textContent = `${raw}%`;
    tileInspectorSphereSizeInput.setAttribute("aria-valuetext", `${raw}%`);
    if (tileInspectorSphereSizeDec) {
      tileInspectorSphereSizeDec.disabled = raw <= 25;
    }
    if (tileInspectorSphereSizeInc) {
      tileInspectorSphereSizeInc.disabled = raw >= 100;
    }
  }

  function syncBarHexWidthFromScale(scale: number): void {
    if (buildDockBlockSelectionParamsActive()) return;
    syncTileInspectorHexWidthSliderFromScale(scale);
  }

  function syncBarSphereSizeFromScale(scale: number): void {
    if (buildDockBlockSelectionParamsActive()) return;
    syncTileInspectorSphereSizeSliderFromScale(scale);
  }

  function syncTileInspectorHexWidthSliderFromScale(scale: number): void {
    if (!tileInspectorHexWidthInput) return;
    const pct = prismRadiusPercentFromScale(scale);
    const stepped = Math.round((pct - 25) / 5) * 5 + 25;
    const v = Math.min(100, Math.max(25, stepped));
    tileInspectorHexWidthInput.value = String(v);
    syncTileInspectorHexWidthLabel();
  }

  function syncTileInspectorSphereSizeSliderFromScale(scale: number): void {
    if (!tileInspectorSphereSizeInput) return;
    const pct = Math.round(clampSphereRadiusScale(scale) * 100);
    const stepped = Math.round((pct - 25) / 5) * 5 + 25;
    const v = Math.min(100, Math.max(25, stepped));
    tileInspectorSphereSizeInput.value = String(v);
    syncTileInspectorSphereSizeLabel();
  }

  function buildDockContextTool(): BuildDockContextTool {
    return tileInspectorToolSelect.value as BuildDockContextTool;
  }

  /** Block tile selected for edit; dock params drive `emitPanelProps`. */
  function buildDockBlockSelectionParamsActive(): boolean {
    if (!objectPanel) return false;
    return (
      panelOnPropsChange !== null &&
      !panelObjectEditGate &&
      objectPanel.querySelector("#tile-inspector-selection") !== null
    );
  }

  function buildDockContextShapeState(): {
    pyramid: boolean;
    hex: boolean;
    sphere: boolean;
    ramp: boolean;
  } {
    const fromSelection = dockTerrainShapeActiveIdFromSelection();
    if (fromSelection !== null) {
      return {
        pyramid: fromSelection === "pyramid",
        hex: fromSelection === "hex",
        sphere: fromSelection === "sphere",
        ramp: fromSelection === "ramp",
      };
    }
    const st = inspectorPreviewGameRef?.getPlacementBlockStyle();
    const shape = st
      ? dockTerrainShapeActiveId(st)
      : dockTerrainShapeActiveId({
          hex: barHexCb.checked,
          pyramid: barPyramidCb.checked,
          sphere: barSphereCb.checked,
          ramp: barRampCb.checked,
        });
    return {
      pyramid: shape === "pyramid",
      hex: shape === "hex",
      sphere: shape === "sphere",
      ramp: shape === "ramp",
    };
  }

  function buildDockContextBlockParamsAllowed(): boolean {
    if (
      signpostModeActive ||
      voxelTextModeActive ||
      teleporterModeActive ||
      gateModeActive ||
      unlockPadModeActive ||
      billboardModeActive ||
      diceModeActive ||
      prefabToolActive
    ) {
      return false;
    }
    if (!objectPanel) return true;
    if (panelObjectEditGate || panelObjectEditUnlockPad) return false;
    if (
      objectPanelContextPopover.classList.contains(
        "build-object-panel-context--teleporter"
      ) ||
      objectPanelContextPopover.classList.contains(
        "build-object-panel-context--billboard"
      )
    ) {
      return false;
    }
    return objectPanel.querySelector("#tile-inspector-selection") !== null;
  }

  function buildDockBillboardSelectionEditActive(): boolean {
    if (!isBuildObjectSelectionActive() || !billboardSelectionEditHandler) return false;
    if (
      !objectPanelContextPopover.classList.contains(
        "build-object-panel-context--billboard"
      )
    ) {
      return false;
    }
    return !objectPanelContextPopover.classList.contains(
      "build-object-panel-context--billboard-readonly"
    );
  }

  function syncBuildDockContextParamVisibility(): void {
    if (buildDockRoomEditActive()) {
      for (const id of [
        "height",
        "pyramid-base",
        "hex-width",
        "sphere-size",
        "cube-rotation",
        "billboard-edit",
        "unlock-pad-config",
        "attention-marker-hover",
        "attention-marker-size",
      ] as const) {
        const row = tileInspectorRoot.querySelector(
          `[data-build-dock-param="${id}"]`
        ) as HTMLElement | null;
        if (row) row.hidden = true;
      }
      setBuildDockCubeRotPopoverOpen(false);
      return;
    }
    const tool = buildDockContextTool();
    const minimalInspector =
      signpostModeActive ||
      voxelTextModeActive ||
      teleporterModeActive ||
      gateModeActive ||
      unlockPadModeActive ||
      attentionMarkerModeActive ||
      diceModeActive ||
      billboardModeActive;
    const blockParams = buildDockContextBlockParamsAllowed();
    const { pyramid, hex, sphere, ramp } = buildDockContextShapeState();
    const plainCube = !hex && !pyramid && !sphere && !ramp;
    const billboardSelectionEdit = buildDockBillboardSelectionEditActive();
    const unlockPadConfig = unlockPadModeActive || panelObjectEditUnlockPad;
    const attentionMarkerHover =
      attentionMarkerModeActive || panelObjectEditAttentionMarker;
    const ctx = {
      tool,
      pyramid,
      hex,
      sphere,
      ramp,
      plainCube,
      minimalInspector,
      blockParams,
      billboardSelectionEdit,
      unlockPadConfig,
      attentionMarkerHover,
    };
    for (const id of [
      "height",
      "pyramid-base",
      "hex-width",
      "sphere-size",
      "cube-rotation",
      "billboard-edit",
      "unlock-pad-config",
      "attention-marker-hover",
      "attention-marker-size",
    ] as const) {
      const row = tileInspectorRoot.querySelector(
        `[data-build-dock-param="${id}"]`
      ) as HTMLElement | null;
      if (row) row.hidden = !buildDockContextParamVisible(id, ctx);
    }
    if (!buildDockContextParamVisible("cube-rotation", ctx)) {
      setBuildDockCubeRotPopoverOpen(false);
    }
    if (unlockPadConfig) {
      syncUnlockPadDockSummary();
    }
    if (attentionMarkerHover) {
      if (tileInspectorAttentionHoverInput) {
        tileInspectorAttentionHoverInput.value = String(attentionMarkerHoverHeight);
        tileInspectorAttentionHoverInput.setAttribute(
          "aria-valuetext",
          String(attentionMarkerHoverHeight)
        );
      }
      if (tileInspectorAttentionHoverVal) {
        tileInspectorAttentionHoverVal.textContent = String(
          attentionMarkerHoverHeight
        );
      }
      if (tileInspectorAttentionSizeInput) {
        tileInspectorAttentionSizeInput.value = String(attentionMarkerSizePercent);
        tileInspectorAttentionSizeInput.setAttribute(
          "aria-valuetext",
          `${attentionMarkerSizePercent}%`
        );
      }
      if (tileInspectorAttentionSizeVal) {
        tileInspectorAttentionSizeVal.textContent = `${attentionMarkerSizePercent}%`;
      }
    }
  }

  function syncDockHeightFromQuarterHalf(
    quarter: boolean,
    half: boolean
  ): void {
    if (!tileInspectorHeightInput) return;
    const v = quarter ? 0 : half ? 1 : 2;
    tileInspectorHeightInput.value = String(v);
    syncTileInspectorHeightLabel();
  }

  function syncPrefabDockChrome(): void {
    const placeMode =
      prefabToolActive && objectPrefabAuthoring.isPlaceModeActive();
    const saveMode =
      prefabToolActive && objectPrefabAuthoring.isSaveModeActive();
    const prefabStripActive = prefabToolActive && (placeMode || saveMode);
    buildBottomDockContext.classList.toggle(
      "hud-build-bottom-dock__context--prefab",
      prefabStripActive
    );
    buildBottomDockRowA.classList.toggle(
      "hud-build-bottom-dock__row--prefab-category",
      prefabToolActive
    );
    if (tileInspectorRoot) {
      tileInspectorRoot.hidden = prefabToolActive;
    }
    objectPrefabAuthoring.dockPanel.classList.toggle(
      "hud-prefab-dock--place",
      placeMode
    );
    objectPrefabAuthoring.dockPanel.classList.toggle(
      "hud-prefab-dock--save",
      saveMode
    );
    buildDockContextColor.hidden = prefabToolActive;
    buildDockContextTop.hidden = prefabToolActive;
    buildDockPlaceEl.hidden = prefabToolActive;
    objectPrefabAuthoring.dockPanel.hidden = true;
    buildBottomDockContext.hidden = prefabToolActive;
  }

  function syncBuildDockContextParams(): void {
    const prefabTool =
      !buildBottomDock.hidden &&
      hudPlayMode === "build" &&
      !buildDockRoomEditActive() &&
      buildDockCategory === "prefab";
    prefabToolActive = prefabTool;
    objectPrefabAuthoring.setPrefabToolActive(prefabTool);
    syncPrefabDockChrome();
    syncBuildDockContextParamVisibility();
    syncBuildDockSpreadFloatVars();
  }

  function syncPlacementPyramidBaseSectionVisibility(): void {
    syncBuildDockContextParamVisibility();
  }

  let inspectorPreviewGameRef: Game | null = null;

  /** Matches the mode passed to `setPlayModeState`; keeps placement shape+hue hidden in floor (room) edit. */
  let hudPlayMode: "walk" | "build" | "floor" = "walk";

  function syncModeSidebarBodyInteractive(): void {
    buildModeStrip.classList.toggle(
      "hud-build-mode-strip--interactive",
      !roomBgHuePanel.hidden ||
        roomEntrySpawnSettingsAllowed ||
        !buildBlockBar.hidden ||
        objectPanel !== null
    );
  }

  function syncHueDockVisibility(): void {
    /* Placement row = next block to paint; selection row = selected tile. Only one at a time. */
    const editRoomTab =
      hudPlayMode === "floor" ||
      (buildToggleBtn.getAttribute("aria-pressed") === "true" &&
        buildEditKindSelect.value === "room");
    syncBuildDockFloorHueRowVisibility();
    if (panelShapeColorRow !== null) {
      barShapeColorRow.hidden = true;
    } else {
      barShapeColorRow.hidden =
        editRoomTab ||
        prefabToolActive ||
        panelShapeColorRow !== null ||
        (buildBottomDock.hidden && buildBlockBar.hidden);
    }
    const panelHueDocked =
      (panelShapeColorRow !== null && !panelShapeColorRow.hidden) ||
      teleporterSelectionDockActive;
    hueDock.hidden = barShapeColorRow.hidden && !panelHueDocked;
    syncBlockPreviewDockSlots();
    syncPlacementInspectorPreviewGame();
    syncBuildBottomDockVisibility();
    syncBuildDockRotateChrome();
  }

  let lastHueDeg = 0;
  let placementColorRgb = DEFAULT_BLOCK_COLOR_RGB;

  const signpostTextarea = signpostOverlay.querySelector(".signpost-overlay__textarea") as HTMLTextAreaElement;
  const signpostCharCount = signpostOverlay.querySelector(".signpost-overlay__char-count") as HTMLElement;
  const signpostCancelBtn = signpostOverlay.querySelector(".signpost-overlay__btn--cancel") as HTMLButtonElement;
  const signpostCreateBtn = signpostOverlay.querySelector(".signpost-overlay__btn--create") as HTMLButtonElement;
  
  let signpostPendingTile: { x: number; z: number } | null = null;
  let signpostPlaceHandler: ((x: number, z: number, message: string) => void) | null = null;

  function activateBuildTool(
    tool: "block" | "signpost" | "voxel-text" | "teleporter" | "billboard" | "gate" | "unlock-pad" | "attention-marker" | "sale-display" | "patrons-board" | "dice" | "prefab"
  ): void {
    const toolChanging = tileInspectorToolSelect.value !== tool;
    if (toolChanging && isBuildObjectSelectionActive()) {
      dismissBuildObjectSelection();
    }
    if (!barAdvancedPopover.hidden) {
      setBarPopoverOpen(false);
    }
    signpostModeActive = tool === "signpost";
    voxelTextModeActive = tool === "voxel-text";
    teleporterModeActive = tool === "teleporter";
    gateModeActive = tool === "gate";
    unlockPadModeActive = tool === "unlock-pad";
    attentionMarkerModeActive = tool === "attention-marker";
    saleDisplayModeActive = tool === "sale-display";
    patronsBoardModeActive = tool === "patrons-board";
    diceModeActive = tool === "dice";
    billboardModeActive = tool === "billboard";
    prefabToolActive = tool === "prefab";
    if (tool === "teleporter") {
      applyPlacementColorRgb(TELEPORTER_DEFAULT_PILLAR_COLOR_RGB);
    }
    if (tool === "attention-marker") {
      applyPlacementColorRgb(0xffffff);
    }
    // worldcup: selecting any core build tool clears soccer-ball placement mode
    worldcupBallModeActive = false;
    objectPrefabAuthoring.setPrefabToolActive(tool === "prefab");
    if (teleporterSection) {
      syncTeleporterDockSectionVisibility();
    }
    if (tileInspectorToolSelect && tileInspectorToolSelect.value !== tool) {
      tileInspectorToolSelect.value = tool;
    }
    if (tileInspectorRoot) {
      tileInspectorRoot.classList.toggle(
        "tile-inspector--minimal",
        signpostModeActive ||
        voxelTextModeActive ||
          teleporterModeActive ||
          gateModeActive ||
          unlockPadModeActive ||
          attentionMarkerModeActive ||
          saleDisplayModeActive ||
          patronsBoardModeActive ||
          diceModeActive ||
          billboardModeActive ||
          prefabToolActive
      );
    }
    buildToolChangeHandler?.(tool);
    syncBlockPreviewDockSlots();
    syncPlacementInspectorPreviewGame();
    syncBuildDockFromToolSelect();
    syncBuildDockContextParams();
    syncBuildDockRotateChrome();
    inspectorPreviewGameRef?.setAttentionMarkerToolActive(
      attentionMarkerModeActive
    );
  }

  // Signpost textarea character counter
  if (signpostTextarea && signpostCharCount) {
    signpostTextarea.addEventListener("input", () => {
      const len = signpostTextarea.value.length;
      signpostCharCount.textContent = `${len} / ${SIGNPOST_MESSAGE_MAX}`;
      if (signpostCreateBtn) {
        signpostCreateBtn.disabled = signpostTextarea.value.trim() === "";
      }
    });
  }
  signpostOverlay
    .querySelector(".signpost-compose__close")
    ?.addEventListener("click", (e) => {
      e.preventDefault();
      signpostCancelBtn?.click();
    });
  /* Tap outside the card cancels, like the other build dialogs. */
  signpostOverlay.addEventListener("pointerdown", (e) => {
    if (e.target === signpostOverlay) signpostCancelBtn?.click();
  });

  if (signpostCancelBtn) {
    signpostCancelBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      signpostOverlay.hidden = true;
      if (signpostTextarea) signpostTextarea.value = "";
      if (signpostCharCount) signpostCharCount.textContent = `0 / ${SIGNPOST_MESSAGE_MAX}`;
      signpostPendingTile = null;
    });
  }

  if (signpostCreateBtn) {
    signpostCreateBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!signpostTextarea || !signpostPendingTile) return;
      const message = signpostTextarea.value.trim();
      if (!message) return;
      
      signpostPlaceHandler?.(signpostPendingTile.x, signpostPendingTile.z, message);
      signpostOverlay.hidden = true;
      signpostTextarea.value = "";
      if (signpostCharCount) signpostCharCount.textContent = `0 / ${SIGNPOST_MESSAGE_MAX}`;
      signpostPendingTile = null;
    });
  }

  if (signpostTextarea) {
    signpostTextarea.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        signpostCreateBtn?.click();
      }
      if (e.key === "Escape") {
        e.preventDefault();
        signpostCancelBtn?.click();
      }
      e.stopPropagation();
    });
  }

  let signReadDismissAc: AbortController | null = null;
  let signReadOpenSignboard: {
    id: string;
    x: number;
    z: number;
    message: string;
    createdBy: string;
    createdAt: number;
  } | null = null;
  let signReadEditing = false;
  let signpostUpdateHandler: ((signboardId: string, message: string) => void) | null =
    null;

  function signReadOwnerKey(createdBy: string): string {
    return createdBy.replace(/\s+/g, "").trim().toUpperCase();
  }

  function isSignReadOwner(createdBy: string): boolean {
    const self = brandLinksPlayerAddress.replace(/\s+/g, "").trim().toUpperCase();
    const owner = signReadOwnerKey(createdBy);
    return Boolean(self) && self === owner;
  }

  function clearSignReadNote(): void {
    signReadNoteEl.textContent = "";
    signReadNoteEl.hidden = true;
    signReadNoteEl.classList.remove("sign-read-overlay__note--error");
  }

  function setSignReadNote(text: string, isError = false): void {
    signReadNoteEl.textContent = text;
    signReadNoteEl.hidden = !text;
    signReadNoteEl.classList.toggle("sign-read-overlay__note--error", Boolean(text) && isError);
  }

  function syncSignReadCharCount(): void {
    const len = signReadEditEl.value.length;
    signReadCharCountEl.textContent = `${len} / ${SIGNPOST_MESSAGE_MAX}`;
  }

  function endSignReadEditMode(opts?: { keepNote?: boolean }): void {
    signReadEditing = false;
    signReadMessageEl.hidden = false;
    signReadEditEl.hidden = true;
    signReadCharCountEl.hidden = true;
    signReadEditBtn.hidden = false;
    signReadSaveBtn.hidden = true;
    signReadCancelEditBtn.hidden = true;
    if (!opts?.keepNote) clearSignReadNote();
  }

  function beginSignReadEditMode(): void {
    if (!signReadOpenSignboard) return;
    signReadEditing = true;
    signReadEditEl.value = signReadOpenSignboard.message;
    syncSignReadCharCount();
    signReadMessageEl.hidden = true;
    signReadEditEl.hidden = false;
    signReadCharCountEl.hidden = false;
    signReadEditBtn.hidden = true;
    signReadSaveBtn.hidden = false;
    signReadCancelEditBtn.hidden = false;
    clearSignReadNote();
    requestAnimationFrame(() => {
      signReadEditEl.focus();
      signReadEditEl.select();
    });
  }

  function hideSignReadModal(): void {
    signReadDismissAc?.abort();
    signReadDismissAc = null;
    signReadOpenSignboard = null;
    signReadEditing = false;
    signReadOverlay.hidden = true;
    signReadOverlay.setAttribute("aria-hidden", "true");
    endSignReadEditMode();
    signReadFooterEl.hidden = true;
    clearSignReadNote();
  }

  async function resolveSignAuthorProfile(
    compact: string
  ): Promise<{ displayName: string; hasCustomUsername: boolean }> {
    try {
      const r = await fetch(
        `/api/player-profile/${encodeURIComponent(compact)}`
      );
      if (!r.ok) {
        return { displayName: walletDisplayName(compact), hasCustomUsername: false };
      }
      const j = (await r.json()) as {
        effectiveDisplayName?: string;
        customUsername?: string | null;
      };
      const custom = String(j.customUsername ?? "").trim();
      const effective = String(j.effectiveDisplayName ?? "").trim();
      return {
        displayName: effective || walletDisplayName(compact),
        hasCustomUsername: Boolean(custom),
      };
    } catch {
      return { displayName: walletDisplayName(compact), hasCustomUsername: false };
    }
  }

  function showSignReadModal(signboard: {
    id: string;
    x: number;
    z: number;
    message: string;
    createdBy: string;
    createdAt: number;
  }): void {
    closeActionWheel();
    worldCtx.close();
    closeOtherPlayerProfile();
    signboardTooltip.hidden = true;
    signboardTooltipActiveId = signboard.id;
    signReadOpenSignboard = { ...signboard };
    signReadEditing = false;
    signReadMessageEl.textContent = signboard.message;
    signReadMessageEl.hidden = false;
    signReadEditEl.hidden = true;
    signReadCharCountEl.hidden = true;
    signReadSaveBtn.hidden = true;
    signReadCancelEditBtn.hidden = true;
    clearSignReadNote();
    const compact = signReadOwnerKey(signboard.createdBy);
    const fallback = walletDisplayName(compact);
    signReadAuthorBtn.textContent = fallback;
    signReadAuthorBtn.dataset.address = compact;
    signReadAuthorBtn.dataset.displayName = fallback;
    signReadWalletShortEl.textContent = fallback;
    signReadWalletShortEl.hidden = true;
    const isOwner = isSignReadOwner(signboard.createdBy);
    signReadEditBtn.hidden = false;
    signReadFooterEl.hidden = !isOwner;
    signReadOverlay.hidden = false;
    signReadOverlay.setAttribute("aria-hidden", "false");
    if (!isOwner) {
      opts?.onAchievementUiSignal?.("open_signboard", {
        signboardId: signboard.id,
        authorAddress: signboard.createdBy,
      });
    }
    void loadCtxIdenticon(signReadIdenticonEl, compact);
    void resolveSignAuthorProfile(compact).then((profile) => {
      if (signReadOpenSignboard?.id !== signboard.id) return;
      signReadAuthorBtn.textContent = profile.displayName;
      signReadAuthorBtn.dataset.displayName = profile.displayName;
      signReadWalletShortEl.textContent = fallback;
      signReadWalletShortEl.hidden = !profile.hasCustomUsername;
    });
    signReadDismissAc?.abort();
    signReadDismissAc = new AbortController();
    const { signal } = signReadDismissAc;
    signReadCloseBtn.addEventListener("click", () => hideSignReadModal(), {
      signal,
      once: true,
    });
    signReadBackdrop.addEventListener("click", () => hideSignReadModal(), {
      signal,
      once: true,
    });
    document.addEventListener(
      "keydown",
      (e) => {
        if (e.key === "Escape") {
          if (signReadEditing) {
            endSignReadEditMode();
            if (signReadOpenSignboard) {
              signReadEditEl.value = signReadOpenSignboard.message;
            }
            return;
          }
          hideSignReadModal();
        }
      },
      { signal }
    );
    requestAnimationFrame(() => signReadCloseBtn.focus());
  }

  signReadAuthorBtn.addEventListener("click", () => {
    if (signReadEditing) return;
    const addr = signReadAuthorBtn.dataset.address?.trim();
    if (!addr) return;
    const name =
      signReadAuthorBtn.dataset.displayName?.trim() ||
      signReadAuthorBtn.textContent?.trim() ||
      walletDisplayName(addr);
    hideSignReadModal();
    signboardTooltipActiveId = null;
    void showPlayerProfileView(addr, name, "other");
  });

  signReadEditBtn.addEventListener("click", () => beginSignReadEditMode());

  signReadCancelEditBtn.addEventListener("click", () => {
    if (signReadOpenSignboard) {
      signReadEditEl.value = signReadOpenSignboard.message;
    }
    endSignReadEditMode();
  });

  signReadEditEl.addEventListener("input", () => syncSignReadCharCount());

  signReadSaveBtn.addEventListener("click", () => {
    if (!signReadOpenSignboard || !signpostUpdateHandler) return;
    const message = signReadEditEl.value.trim();
    if (!message) {
      setSignReadNote("Message cannot be empty.", true);
      return;
    }
    if (message.length > SIGNPOST_MESSAGE_MAX) {
      setSignReadNote("Message is too long.", true);
      return;
    }
    signpostUpdateHandler(signReadOpenSignboard.id, message);
    signReadOpenSignboard = { ...signReadOpenSignboard, message };
    signReadMessageEl.textContent = message;
    setSignReadNote("Saving…");
  });

  function syncSignboardTooltipFromSignboards(
    signboards: Array<{
      id: string;
      x: number;
      z: number;
      message: string;
      createdBy: string;
      createdAt: number;
    }>
  ): void {
    if (!signboardTooltipActiveId || signboardTooltip.hidden) return;
    const sb = signboards.find((s) => s.id === signboardTooltipActiveId);
    if (!sb) {
      signboardTooltipActiveId = null;
      signboardTooltip.hidden = true;
      return;
    }
    signboardTooltipMessageEl!.textContent = sb.message;
  }

  function reportSignReadSaveError(code: string): void {
    const map: Record<string, string> = {
      invalid_message: "Invalid message.",
      not_signboard_owner: "Only the sign owner can edit this.",
      signboard_not_found: "Signpost not found.",
    };
    if (signReadOpenSignboard) {
      signReadEditEl.value = signReadOpenSignboard.message;
      signReadMessageEl.textContent = signReadOpenSignboard.message;
    }
    setSignReadNote(map[code] ?? "Could not save.", true);
  }

  function syncSignReadFromSignboards(
    signboards: Array<{ id: string; message: string }>
  ): void {
    if (!signReadOpenSignboard) return;
    const sb = signboards.find((s) => s.id === signReadOpenSignboard!.id);
    if (!sb) return;
    const wasSaving = signReadNoteEl.textContent === "Saving…";
    signReadOpenSignboard = { ...signReadOpenSignboard, message: sb.message };
    signReadEditEl.value = sb.message;
    signReadMessageEl.textContent = sb.message;
    if (wasSaving) {
      endSignReadEditMode({ keepNote: true });
      setSignReadNote("Saved.");
      window.setTimeout(() => {
        if (signReadOpenSignboard && !signReadEditing) clearSignReadNote();
      }, 1800);
    }
  }

  signReadEditEl.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      signReadCancelEditBtn.click();
      return;
    }
    if (e.key === "Enter" && e.ctrlKey) {
      e.preventDefault();
      signReadSaveBtn.click();
    }
  });

  const billboardSize4x1Btn = billboardDialog.querySelector(
    "#billboard-size-4x1"
  ) as HTMLButtonElement | null;
  const billboardSize2x1Btn = billboardDialog.querySelector(
    "#billboard-size-2x1"
  ) as HTMLButtonElement | null;
  const billboardSizeHintEl = billboardDialog.querySelector(
    "#billboard-size-hint"
  ) as HTMLElement | null;
  const billboardPreviewImg = billboardOverlay.querySelector(
    "#billboard-preview-img"
  ) as HTMLImageElement | null;
  const billboardCancelBtn = billboardOverlay.querySelector(
    ".billboard-modal__btn--cancel"
  ) as HTMLButtonElement | null;
  const billboardCreateBtn = billboardOverlay.querySelector(
    ".billboard-modal__btn--place"
  ) as HTMLButtonElement | null;

  let billboardPendingTile: { x: number; z: number } | null = null;
  let billboardPlaceHandler:
    | ((
        x: number,
        z: number,
        opts:
          | {
              orientation: "horizontal" | "vertical";
              advertId: string;
              advertIds: string[];
              intervalSec: number;
            }
          | {
              orientation: "horizontal" | "vertical";
              advertId: string;
              advertIds: string[];
              intervalSec: number;
              liveChart: {
                range: NimBillboardChartRange;
                fallbackAdvertId: string;
                rangeCycle?: boolean;
                cycleIntervalSec?: number;
              };
            }
      ) => void)
    | null = null;

  let billboardEditTargetId: string | null = null;

  let billboardUpdateHandler:
    | ((
        id: string,
        opts:
          | {
              orientation: "horizontal" | "vertical";
              advertId: string;
              advertIds: string[];
              intervalSec: number;
            }
          | {
              orientation: "horizontal" | "vertical";
              advertId: string;
              advertIds: string[];
              intervalSec: number;
              liveChart: {
                range: NimBillboardChartRange;
                fallbackAdvertId: string;
                rangeCycle?: boolean;
                cycleIntervalSec?: number;
              };
            }
      ) => void)
    | null = null;

  const billboardModalTitleEl = billboardOverlay.querySelector(
    "#billboard-modal-title"
  ) as HTMLElement | null;

  let billboardDraftChangeHandler:
    | ((
        d: {
          orientation: "horizontal" | "vertical";
          yawSteps: number;
          advertId: string;
          advertIds: string[];
          intervalSec: number;
          liveChartRange: NimBillboardChartRange;
          liveChartFallbackAdvertId: string;
          liveChartRangeCycle: boolean;
          liveChartCycleIntervalSec: number;
          billboardSourceTab: "images" | "other";
        }
      ) => void)
    | null = null;

  let billboardRotationAdvertIds: string[] = [];
  let billboardSourceTab: "images" | "other" | "campaign" = "images";
  let billboardRotationSetId = "";
  let billboardRotationSetsLoaded = false;

  async function ensureBillboardRotationSetsLoaded(): Promise<void> {
    if (billboardRotationSetsLoaded || !billboardRotationSetSelect) return;
    const tok = opts?.getGameAuthToken?.() ?? null;
    if (!tok) return;
    try {
      const r = await fetch("/api/admin/campaign/rotation-sets/summary", {
        headers: { authorization: `Bearer ${tok}` },
      });
      if (!r.ok) return;
      const body = (await r.json()) as {
        rotationSets?: Array<{ id: string; name: string }>;
      };
      billboardRotationSetSelect.innerHTML = "";
      const sets = body.rotationSets ?? [];
      if (!sets.length) {
        const o = document.createElement("option");
        o.value = "";
        o.textContent = "No rotation sets";
        billboardRotationSetSelect.appendChild(o);
        return;
      }
      for (const s of sets) {
        const o = document.createElement("option");
        o.value = s.id;
        o.textContent = s.name;
        billboardRotationSetSelect.appendChild(o);
      }
      if (!billboardRotationSetId && sets[0]) {
        billboardRotationSetId = sets[0].id;
      }
      billboardRotationSetSelect.value = billboardRotationSetId || sets[0]!.id;
      billboardRotationSetsLoaded = true;
    } catch {
      /* ignore */
    }
  }

  function syncBillboardCampaignTabVisibility(): void {
    const show = opts?.isGameAdmin?.() === true;
    if (billboardTabCampaignBtn) billboardTabCampaignBtn.hidden = !show;
  }

  function chartRangeFromSelect(): NimBillboardChartRange {
    const v = String(billboardChartRangeSelect?.value ?? "24h").trim();
    if (v === "7d") return "7d";
    return "24h";
  }

  function chartFallbackFromSelect(): string {
    const v = String(billboardChartFallbackSelect?.value ?? "").trim();
    return BILLBOARD_ADVERTS_CATALOG.some((a) => a.id === v)
      ? v
      : DEFAULT_BILLBOARD_CHART_FALLBACK_ADVERT_ID;
  }

  function chartCycleIntervalFromInput(): number {
    const n = Math.floor(Number(billboardChartCycleIntervalInput?.value ?? 20));
    if (!Number.isFinite(n)) return 20;
    return Math.max(5, Math.min(300, n));
  }

  function syncBillboardChartCycleUi(): void {
    const on = Boolean(billboardChartRangeCycleInput?.checked);
    if (billboardChartCycleIntervalWrap) {
      billboardChartCycleIntervalWrap.hidden = !on;
    }
    if (billboardChartRangeSelect) {
      billboardChartRangeSelect.disabled = on;
    }
  }

  function syncBillboardSourceTabUi(): void {
    const img = billboardSourceTab === "images";
    const campaign = billboardSourceTab === "campaign";
    billboardTabImagesBtn?.classList.toggle("billboard-modal__tab--active", img);
    billboardTabCampaignBtn?.classList.toggle(
      "billboard-modal__tab--active",
      campaign
    );
    billboardTabOtherBtn?.classList.toggle("billboard-modal__tab--active", !img && !campaign);
    billboardTabImagesBtn?.setAttribute("aria-selected", img ? "true" : "false");
    billboardTabCampaignBtn?.setAttribute(
      "aria-selected",
      campaign ? "true" : "false"
    );
    billboardTabOtherBtn?.setAttribute(
      "aria-selected",
      !img && !campaign ? "true" : "false"
    );
    if (billboardPanelImagesEl) billboardPanelImagesEl.hidden = !img;
    if (billboardPanelCampaignEl) billboardPanelCampaignEl.hidden = !campaign;
    if (billboardPanelOtherEl) billboardPanelOtherEl.hidden = img || campaign;
    syncBillboardPreviewFromRotation();
  }

  let chartPreviewBusy = false;
  async function refreshBillboardChartPreview(): Promise<void> {
    const cv = billboardDialog.querySelector(
      "#billboard-chart-preview"
    ) as HTMLCanvasElement | null;
    if (!cv) return;
    cv.width = NIM_BILLBOARD_CHART_W;
    cv.height = NIM_BILLBOARD_CHART_H;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const range = billboardChartRangeCycleInput?.checked
      ? ("24h" as NimBillboardChartRange)
      : chartRangeFromSelect();
    const title = nimChartTitleForRange(range);
    if (chartPreviewBusy) return;
    chartPreviewBusy = true;
    try {
      const data = await fetchNimBillboardOhlc(range);
      await ensureNimChartFontsLoaded();
      drawNimBillboardCandles(ctx, data.candles, cv.width, cv.height, title);
    } catch {
      ctx.fillStyle = "#0b0f14";
      ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.fillStyle = "#94a3b8";
      ctx.font = "22px system-ui,Segoe UI,sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(
        "Preview unavailable. The chart API is unreachable or the OHLC fetch failed.",
        cv.width / 2,
        cv.height / 2
      );
    } finally {
      chartPreviewBusy = false;
    }
  }

  function defaultBillboardAdvertId(): string {
    return BILLBOARD_ADVERTS_CATALOG[0]?.id ?? "";
  }

  function getBillboardRotationIntervalSec(): number {
    const raw = Math.floor(Number(billboardRotationIntervalInput?.value ?? "8"));
    if (!Number.isFinite(raw)) return 8;
    return Math.max(1, Math.min(300, raw));
  }

  function syncBillboardRotationHint(): void {
    if (!billboardRotationHintEl) return;
    const n = billboardRotationAdvertIds.length;
    const sec = getBillboardRotationIntervalSec();
    billboardRotationHintEl.textContent =
      n > 1
        ? `${n} adverts · ${sec}s per slide · “Visit” follows the active slide`
        : `Add more adverts to rotate (max ${BILLBOARD_MAX_ADVERT_SLOTS}). Seconds per slide applies when there are 2+.`;
  }

  function syncBillboardPreviewFromRotation(): void {
    if (!billboardPreviewImg) return;
    // Advert art is up to 2 MB: only fetch it while the Images panel is on screen.
    if (billboardOverlay.hidden || billboardSourceTab !== "images") return;
    const id = billboardRotationAdvertIds[0] ?? defaultBillboardAdvertId();
    const a = BILLBOARD_ADVERTS_CATALOG.find((x) => x.id === id);
    billboardPreviewImg.src = a?.slides[0] ?? "";
  }

  function renderBillboardRotationList(): void {
    const ul = billboardRotationListEl;
    if (!ul) return;
    ul.innerHTML = "";
    for (let i = 0; i < billboardRotationAdvertIds.length; i++) {
      const id = billboardRotationAdvertIds[i]!;
      const name =
        BILLBOARD_ADVERTS_CATALOG.find((a) => a.id === id)?.name ?? id;
      const li = document.createElement("li");
      li.className = "billboard-modal__slide-item";
      const lab = document.createElement("span");
      lab.className = "billboard-modal__slide-label";
      lab.textContent = `${i + 1}. ${name}`;
      const rm = document.createElement("button");
      rm.type = "button";
      rm.className = "billboard-modal__slide-remove";
      rm.textContent = "Remove";
      rm.disabled = billboardRotationAdvertIds.length <= 1;
      rm.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (billboardRotationAdvertIds.length <= 1) return;
        billboardRotationAdvertIds.splice(i, 1);
        renderBillboardRotationList();
        syncBillboardRotationHint();
        syncBillboardPreviewFromRotation();
        emitBillboardDraftFromForm();
      });
      li.appendChild(lab);
      li.appendChild(rm);
      ul.appendChild(li);
    }
    syncBillboardRotationHint();
  }

  function resetBillboardRotationFromDraft(draft?: {
    orientation?: "horizontal" | "vertical";
    advertIds?: string[];
    advertId?: string;
    intervalSec?: number;
    intervalMs?: number;
  }): void {
    let ids: string[] = [];
    if (draft?.advertIds?.length) {
      ids = draft.advertIds
        .map((x) => String(x ?? "").trim())
        .filter((id) => BILLBOARD_ADVERTS_CATALOG.some((a) => a.id === id))
        .slice(0, BILLBOARD_MAX_ADVERT_SLOTS);
    } else {
      const one = String(draft?.advertId ?? "").trim();
      const ok = one && BILLBOARD_ADVERTS_CATALOG.some((a) => a.id === one);
      ids = [ok ? one : defaultBillboardAdvertId()];
    }
    if (ids.length === 0) ids = [defaultBillboardAdvertId()];
    billboardRotationAdvertIds = ids;
    let sec = 8;
    if (draft?.intervalSec !== undefined) {
      const s = Math.floor(Number(draft.intervalSec));
      if (Number.isFinite(s)) sec = Math.max(1, Math.min(300, s));
    } else if (draft?.intervalMs !== undefined) {
      const s = Math.round(Number(draft.intervalMs) / 1000);
      if (Number.isFinite(s)) sec = Math.max(1, Math.min(300, s));
    }
    if (billboardRotationIntervalInput) {
      billboardRotationIntervalInput.value = String(sec);
    }
    renderBillboardRotationList();
    syncBillboardPreviewFromRotation();
  }

  function setBillboardSizeUi(orientation: "horizontal" | "vertical"): void {
    const horiz = orientation !== "vertical";
    billboardSize4x1Btn?.classList.toggle(
      "billboard-modal__size-btn--active",
      horiz
    );
    billboardSize2x1Btn?.classList.toggle(
      "billboard-modal__size-btn--active",
      !horiz
    );
    billboardSize4x1Btn?.setAttribute("aria-pressed", horiz ? "true" : "false");
    billboardSize2x1Btn?.setAttribute("aria-pressed", horiz ? "false" : "true");
  }

  function emitBillboardDraftFromForm(): void {
    const orientation: "horizontal" | "vertical" =
      billboardSize2x1Btn?.classList.contains(
        "billboard-modal__size-btn--active"
      )
        ? "vertical"
        : "horizontal";
    const fallback = defaultBillboardAdvertId();
    const advertIds =
      billboardRotationAdvertIds.length > 0
        ? [...billboardRotationAdvertIds]
        : [fallback];
    const advertId = advertIds[0] ?? fallback;
    const intervalSec = getBillboardRotationIntervalSec();
    const liveChartRange = chartRangeFromSelect();
    const liveChartFallbackAdvertId = chartFallbackFromSelect();
    const liveChartRangeCycle = Boolean(billboardChartRangeCycleInput?.checked);
    const liveChartCycleIntervalSec = chartCycleIntervalFromInput();
    billboardDraftChangeHandler?.({
      orientation,
      yawSteps: 0,
      advertId,
      advertIds,
      intervalSec,
      liveChartRange,
      liveChartFallbackAdvertId,
      liveChartRangeCycle,
      liveChartCycleIntervalSec,
      billboardSourceTab: billboardSourceTab,
    });
  }

  billboardSize4x1Btn?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    setBillboardSizeUi("horizontal");
    emitBillboardDraftFromForm();
  });
  billboardSize2x1Btn?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    setBillboardSizeUi("vertical");
    emitBillboardDraftFromForm();
  });
  billboardRotationAddBtn?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    const raw = String(billboardRotationAddSelect?.value ?? "").trim();
    const id = BILLBOARD_ADVERTS_CATALOG.some((a) => a.id === raw)
      ? raw
      : defaultBillboardAdvertId();
    if (billboardRotationAdvertIds.length >= BILLBOARD_MAX_ADVERT_SLOTS) {
      return;
    }
    billboardRotationAdvertIds.push(id);
    renderBillboardRotationList();
    syncBillboardPreviewFromRotation();
    emitBillboardDraftFromForm();
  });
  billboardRotationIntervalInput?.addEventListener("input", () => {
    syncBillboardRotationHint();
    emitBillboardDraftFromForm();
  });

  billboardTabImagesBtn?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    billboardSourceTab = "images";
    syncBillboardSourceTabUi();
    emitBillboardDraftFromForm();
  });
  billboardTabCampaignBtn?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    billboardSourceTab = "campaign";
    syncBillboardSourceTabUi();
    void ensureBillboardRotationSetsLoaded();
    emitBillboardDraftFromForm();
  });
  billboardTabOtherBtn?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    billboardSourceTab = "other";
    syncBillboardSourceTabUi();
    emitBillboardDraftFromForm();
    void refreshBillboardChartPreview();
  });
  billboardChartRangeSelect?.addEventListener("change", () => {
    emitBillboardDraftFromForm();
    if (billboardSourceTab === "other") void refreshBillboardChartPreview();
  });
  billboardChartFallbackSelect?.addEventListener("change", () => {
    emitBillboardDraftFromForm();
  });
  billboardChartRangeCycleInput?.addEventListener("change", () => {
    syncBillboardChartCycleUi();
    emitBillboardDraftFromForm();
    if (billboardSourceTab === "other") void refreshBillboardChartPreview();
  });
  billboardChartCycleIntervalInput?.addEventListener("input", () => {
    emitBillboardDraftFromForm();
  });

  if (billboardCancelBtn) {
    billboardCancelBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      billboardOverlay.hidden = true;
      billboardPendingTile = null;
      billboardEditTargetId = null;
      billboardSourceTab = "images";
      syncBillboardSourceTabUi();
      if (billboardChartRangeCycleInput) {
        billboardChartRangeCycleInput.checked = false;
      }
      if (billboardChartCycleIntervalInput) {
        billboardChartCycleIntervalInput.value = "20";
      }
      syncBillboardChartCycleUi();
      if (billboardModalTitleEl) {
        billboardModalTitleEl.textContent = "Place billboard";
      }
      if (billboardCreateBtn) billboardCreateBtn.textContent = "Place";
    });
  }

  if (billboardRotationSetSelect) {
    billboardRotationSetSelect.addEventListener("change", () => {
      billboardRotationSetId = billboardRotationSetSelect.value.trim();
      emitBillboardDraftFromForm();
    });
  }

  if (billboardCreateBtn) {
    billboardCreateBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const orientation: "horizontal" | "vertical" =
        billboardSize2x1Btn?.classList.contains(
          "billboard-modal__size-btn--active"
        )
          ? "vertical"
          : "horizontal";
      const fallback = defaultBillboardAdvertId();
      const advertIds =
        billboardRotationAdvertIds.length > 0
          ? [...billboardRotationAdvertIds]
          : [fallback];
      const advertId = advertIds[0] ?? fallback;
      if (!advertId) return;
      const intervalSec = getBillboardRotationIntervalSec();
      const opts =
        billboardSourceTab === "campaign"
          ? {
              orientation,
              rotationSetId:
                billboardRotationSetSelect?.value?.trim() ||
                billboardRotationSetId,
            }
          : billboardSourceTab === "other"
          ? {
              orientation,
              advertId: fallback,
              advertIds: [fallback],
              intervalSec: 8,
              liveChart: {
                range: chartRangeFromSelect(),
                fallbackAdvertId: chartFallbackFromSelect(),
                ...(billboardChartRangeCycleInput?.checked
                  ? {
                      rangeCycle: true as const,
                      cycleIntervalSec: chartCycleIntervalFromInput(),
                    }
                  : {}),
              } as const,
            }
          : { orientation, advertId, advertIds, intervalSec };
      if (billboardEditTargetId) {
        if (billboardSourceTab === "campaign") {
          appendChat(
            "System",
            "Campaign rotation billboards cannot be edited in-game."
          );
          return;
        }
        billboardUpdateHandler?.(billboardEditTargetId, opts as never);
      } else {
        if (!billboardPendingTile) return;
        billboardPlaceHandler?.(
          billboardPendingTile.x,
          billboardPendingTile.z,
          opts
        );
      }
      billboardOverlay.hidden = true;
      billboardPendingTile = null;
      billboardEditTargetId = null;
      billboardSourceTab = "images";
      syncBillboardSourceTabUi();
      if (billboardModalTitleEl) {
        billboardModalTitleEl.textContent = "Place billboard";
      }
      if (billboardCreateBtn) billboardCreateBtn.textContent = "Place";
    });
  }

  if (BILLBOARD_VERTICAL_PLACEMENT_TEMP_DISABLED) {
    if (billboardSize2x1Btn) {
      billboardSize2x1Btn.disabled = true;
      billboardSize2x1Btn.title = "2×1 billboards are temporarily unavailable.";
    }
    if (billboardSizeHintEl) {
      billboardSizeHintEl.innerHTML =
        "<i>2x1 temporarily unavailable</i>";
    }
  }

  resetBillboardRotationFromDraft({});

  const extVisitBackdrop = externalVisitConfirmOverlay.querySelector(
    ".external-visit-confirm__backdrop"
  ) as HTMLElement | null;
  const extVisitTitleEl = externalVisitConfirmOverlay.querySelector(
    "#external-visit-title"
  ) as HTMLElement | null;
  const extVisitLeadEl = externalVisitConfirmOverlay.querySelector(
    "#external-visit-lead"
  ) as HTMLElement | null;
  const extVisitUrlEl = externalVisitConfirmOverlay.querySelector(
    "#external-visit-url"
  ) as HTMLElement | null;
  const extVisitDisclaimerEl = externalVisitConfirmOverlay.querySelector(
    "#external-visit-disclaimer"
  ) as HTMLElement | null;
  const extVisitCancel = externalVisitConfirmOverlay.querySelector(
    ".external-visit-confirm__btn--cancel"
  ) as HTMLButtonElement | null;
  const extVisitConfirm = externalVisitConfirmOverlay.querySelector(
    ".external-visit-confirm__btn--confirm"
  ) as HTMLButtonElement | null;

  let extVisitPending: { onConfirm: () => void } | null = null;
  let extVisitEsc: ((e: KeyboardEvent) => void) | null = null;

  function hideExternalVisitConfirm(): void {
    extVisitPending = null;
    externalVisitConfirmOverlay.hidden = true;
    externalVisitConfirmOverlay.setAttribute("aria-hidden", "true");
    if (extVisitEsc) {
      window.removeEventListener("keydown", extVisitEsc);
      extVisitEsc = null;
    }
  }

  function presentNavigateAwayConfirm(p: NavigateAwayConfirmRequest): void {
    const copy = navigateAwayConfirmCopy(p.kind, p.displayName);
    extVisitPending = { onConfirm: p.onConfirm };
    if (extVisitTitleEl) extVisitTitleEl.textContent = copy.title;
    if (extVisitLeadEl) extVisitLeadEl.textContent = copy.lead;
    if (extVisitUrlEl) extVisitUrlEl.textContent = p.url;
    if (extVisitDisclaimerEl) {
      extVisitDisclaimerEl.innerHTML = `<em>${copy.disclaimer}</em>`;
    }
    externalVisitConfirmOverlay.hidden = false;
    externalVisitConfirmOverlay.setAttribute("aria-hidden", "false");
    extVisitEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        hideExternalVisitConfirm();
      }
    };
    window.addEventListener("keydown", extVisitEsc);
    extVisitConfirm?.focus();
  }

  extVisitBackdrop?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    hideExternalVisitConfirm();
  });
  extVisitCancel?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    hideExternalVisitConfirm();
  });
  extVisitConfirm?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    const pending = extVisitPending;
    hideExternalVisitConfirm();
    pending?.onConfirm();
  });

  const confirmDialogBackdrop = confirmDialogOverlay.querySelector(
    ".external-visit-confirm__backdrop"
  ) as HTMLElement | null;
  const confirmDialogTitleEl = confirmDialogOverlay.querySelector(
    "#confirm-dialog-title"
  ) as HTMLElement | null;
  const confirmDialogMessageEl = confirmDialogOverlay.querySelector(
    "#confirm-dialog-message"
  ) as HTMLElement | null;
  const confirmDialogDetailEl = confirmDialogOverlay.querySelector(
    "#confirm-dialog-detail"
  ) as HTMLElement | null;
  const confirmDialogCancelBtn = confirmDialogOverlay.querySelector(
    ".external-visit-confirm__btn--cancel"
  ) as HTMLButtonElement | null;
  const confirmDialogConfirmBtn = confirmDialogOverlay.querySelector(
    ".external-visit-confirm__btn--confirm"
  ) as HTMLButtonElement | null;

  let confirmDialogResolve: ((confirmed: boolean) => void) | null = null;
  let confirmDialogEsc: ((e: KeyboardEvent) => void) | null = null;

  function settleConfirmDialog(confirmed: boolean): void {
    const resolve = confirmDialogResolve;
    confirmDialogResolve = null;
    confirmDialogOverlay.hidden = true;
    confirmDialogOverlay.setAttribute("aria-hidden", "true");
    if (confirmDialogEsc) {
      window.removeEventListener("keydown", confirmDialogEsc);
      confirmDialogEsc = null;
    }
    resolve?.(confirmed);
  }

  function presentConfirmDialog(
    p: import("./confirmDialog.js").ConfirmRequest
  ): Promise<boolean> {
    // Only one confirm dialog at a time; cancel any prior pending one.
    settleConfirmDialog(false);
    if (confirmDialogTitleEl) confirmDialogTitleEl.textContent = p.title;
    if (confirmDialogMessageEl) confirmDialogMessageEl.textContent = p.message;
    if (confirmDialogDetailEl) {
      const detail = String(p.detail ?? "").trim();
      confirmDialogDetailEl.textContent = detail;
      confirmDialogDetailEl.hidden = detail.length === 0;
    }
    if (confirmDialogConfirmBtn) {
      confirmDialogConfirmBtn.textContent = p.confirmLabel ?? t("common.confirm");
    }
    if (confirmDialogCancelBtn) {
      confirmDialogCancelBtn.textContent = p.cancelLabel ?? t("common.cancel");
    }
    confirmDialogOverlay.hidden = false;
    confirmDialogOverlay.setAttribute("aria-hidden", "false");
    confirmDialogEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        settleConfirmDialog(false);
      }
    };
    window.addEventListener("keydown", confirmDialogEsc);
    confirmDialogConfirmBtn?.focus();
    return new Promise<boolean>((resolve) => {
      confirmDialogResolve = resolve;
    });
  }

  confirmDialogBackdrop?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    settleConfirmDialog(false);
  });
  confirmDialogCancelBtn?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    settleConfirmDialog(false);
  });
  confirmDialogConfirmBtn?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    settleConfirmDialog(true);
  });

  const feedbackBackdropEl = feedbackOverlay.querySelector(
    ".feedback-overlay__backdrop"
  ) as HTMLElement | null;
  const feedbackHeaderEl = feedbackOverlay.querySelector(
    ".feedback-overlay__header"
  ) as HTMLElement | null;
  const feedbackTitleEl = feedbackOverlay.querySelector(
    "#hud-feedback-title"
  ) as HTMLElement | null;
  const feedbackLabelEl = feedbackOverlay.querySelector(
    "#hud-feedback-label"
  ) as HTMLLabelElement | null;
  const feedbackKindSelect = feedbackOverlay.querySelector(
    "#hud-feedback-kind"
  ) as HTMLSelectElement | null;
  const feedbackKindWrap = feedbackOverlay.querySelector(
    "#hud-feedback-kind-wrap"
  ) as HTMLElement | null;
  const feedbackTextarea = feedbackOverlay.querySelector(
    "#hud-feedback-textarea"
  ) as HTMLTextAreaElement | null;
  const feedbackCharCount = feedbackOverlay.querySelector(
    "#hud-feedback-char-count"
  ) as HTMLElement | null;
  const feedbackCancelBtn = feedbackOverlay.querySelector(
    ".signpost-overlay__btn--cancel"
  ) as HTMLButtonElement | null;
  const feedbackPrimaryBtn = feedbackOverlay.querySelector(
    "#hud-feedback-primary"
  ) as HTMLButtonElement | null;
  const feedbackErrorEl = feedbackOverlay.querySelector(
    ".feedback-overlay__error"
  ) as HTMLElement | null;
  const feedbackTabBtns = feedbackOverlay.querySelectorAll<HTMLButtonElement>(
    "[data-feedback-tab]"
  );
  const feedbackPanels = feedbackOverlay.querySelectorAll<HTMLElement>(
    "[data-feedback-panel]"
  );
  const feedbackListEl = feedbackOverlay.querySelector(
    "#hud-feedback-list"
  ) as HTMLElement | null;
  const feedbackListEmptyEl = feedbackOverlay.querySelector(
    "#hud-feedback-list-empty"
  ) as HTMLElement | null;
  const feedbackThreadMetaEl = feedbackOverlay.querySelector(
    "#hud-feedback-thread-meta"
  ) as HTMLElement | null;
  const feedbackThreadMsgsEl = feedbackOverlay.querySelector(
    "#hud-feedback-thread-msgs"
  ) as HTMLElement | null;
  const feedbackReplyTextarea = feedbackOverlay.querySelector(
    "#hud-feedback-reply"
  ) as HTMLTextAreaElement | null;
  const feedbackReplyCount = feedbackOverlay.querySelector(
    "#hud-feedback-reply-count"
  ) as HTMLElement | null;
  const feedbackBackBtn = feedbackOverlay.querySelector(
    "#hud-feedback-back"
  ) as HTMLButtonElement | null;
  const feedbackReportContextEl = feedbackOverlay.querySelector(
    "#hud-feedback-report-context"
  ) as HTMLElement | null;
  const feedbackReportPlayerEl = feedbackOverlay.querySelector(
    "#hud-feedback-report-player"
  ) as HTMLElement | null;
  const feedbackReportWalletEl = feedbackOverlay.querySelector(
    "#hud-feedback-report-wallet"
  ) as HTMLElement | null;
  const feedbackReportMessageEl = feedbackOverlay.querySelector(
    "#hud-feedback-report-message"
  ) as HTMLElement | null;

  let feedbackHandlers: FeedbackHandlers = {
    createTicket: async () => ({ ok: false, error: "Feedback is not available." }),
    listMine: async () => ({ ok: false, error: "Feedback is not available." }),
    getTicket: async () => ({ ok: false, error: "Feedback is not available." }),
    reply: async () => ({ ok: false, error: "Feedback is not available." }),
  };

  let feedbackEscapeHandler: ((e: KeyboardEvent) => void) | null = null;
  let feedbackSending = false;
  let feedbackView: "new" | "mine" | "thread" = "new";
  let feedbackActiveTicketId = "";
  let feedbackReportSource = false;
  let feedbackReportRoomId = "";
  let feedbackReportContext: {
    reportedWallet: string;
    reportedDisplayName: string;
    reportedMessage: string;
    reportedAtMs?: number;
  } | null = null;
  const feedbackDefaultTitle = feedbackTitleEl?.textContent ?? "Feedback";
  const feedbackDefaultLabel =
    feedbackLabelEl?.textContent ??
    "Share issue details and what you'd like improved (max 700 characters)";

  function setFeedbackError(msg: string | null): void {
    if (!feedbackErrorEl) return;
    if (msg) {
      feedbackErrorEl.textContent = msg;
      feedbackErrorEl.hidden = false;
    } else {
      feedbackErrorEl.textContent = "";
      feedbackErrorEl.hidden = true;
    }
  }

  function syncFeedbackKindVisibility(): void {
    if (feedbackKindWrap) feedbackKindWrap.hidden = feedbackReportSource;
  }

  function syncFeedbackFormLimits(): void {
    if (!feedbackTextarea || !feedbackCharCount) return;
    const max = feedbackReportSource ? FEEDBACK_REPORT_REASON_MAX : FEEDBACK_MESSAGE_MAX;
    feedbackTextarea.maxLength = max;
    syncFeedbackCharCount(feedbackTextarea, feedbackCharCount, max);
  }

  function syncFeedbackCharCount(
    ta: HTMLTextAreaElement | null,
    countEl: HTMLElement | null,
    max = FEEDBACK_MESSAGE_MAX
  ): void {
    if (!ta || !countEl) return;
    countEl.textContent = `${ta.value.length} / ${max}`;
  }

  function feedbackStatusLabel(status: string): string {
    const s = String(status || "open");
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  function feedbackRewardNimLabel(rewardLuna?: string): string {
    if (!rewardLuna) return "";
    const n = Number(rewardLuna);
    if (!Number.isFinite(n)) return "";
    return `+${(n / 100_000).toFixed(2)} NIM`;
  }

  let feedbackHasUnread = false;

  function playerBarAriaLabel(hasUnread: boolean): string {
    const compact = brandLinksPlayerAddress.replace(/\s+/g, "").trim();
    const who =
      compact && playerBarShowsUsername(compact)
        ? playerBarDisplayName.trim()
        : "Your wallet";
    const prefix =
      who === "Your wallet" ? who : `Signed in as ${who}`;
    return hasUnread
      ? `${prefix}. New feedback reply. Open your player profile.`
      : `${prefix}. Open your player profile.`;
  }

  function syncFeedbackUnreadBadge(hasUnread: boolean): void {
    feedbackHasUnread = hasUnread;
    const label = hasUnread ? "Feedback - new reply" : "Feedback";
    if (brandLinksFeedbackBtn) {
      brandLinksFeedbackBtn.classList.toggle(
        "brand-links-overlay__feedback--unread",
        hasUnread
      );
      brandLinksFeedbackBtn.setAttribute("aria-label", label);
      brandLinksFeedbackBtn.title = label;
    }
    playerBar.classList.toggle("hud-player-bar--feedback-unread", hasUnread);
    forumPanel.setPrivateUnread(hasUnread);
    if (brandLinksPlayerAddress.trim()) {
      playerBar.setAttribute("aria-label", playerBarAriaLabel(hasUnread));
    }
  }

  async function refreshFeedbackUnreadBadge(): Promise<void> {
    const out = await feedbackHandlers.listMine();
    if (!out.ok) return;
    const count =
      typeof out.unreadCount === "number"
        ? out.unreadCount
        : (out.tickets ?? []).filter((t) => t.unread).length;
    syncFeedbackUnreadBadge(count > 0);
  }

  let feedbackUnreadPoll: ReturnType<typeof setInterval> | null = null;

  function setFeedbackView(view: "new" | "mine" | "thread"): void {
    feedbackView = view;
    feedbackPanels.forEach((panel) => {
      const name = panel.getAttribute("data-feedback-panel");
      panel.hidden = name !== view;
    });
    feedbackTabBtns.forEach((btn) => {
      const tab = btn.getAttribute("data-feedback-tab");
      const active = view === "new" ? tab === "new" : view !== "new" && tab === "mine";
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
      btn.hidden = view === "thread";
    });
    if (feedbackPrimaryBtn) {
      if (view === "new") {
        feedbackPrimaryBtn.textContent = "Send";
        feedbackPrimaryBtn.hidden = false;
      } else if (view === "thread") {
        feedbackPrimaryBtn.textContent = "Reply";
        feedbackPrimaryBtn.hidden = false;
      } else {
        feedbackPrimaryBtn.hidden = true;
      }
    }
    feedbackHeaderEl?.classList.toggle(
      "feedback-overlay__header--thread",
      view === "thread"
    );
    if (feedbackTitleEl) {
      feedbackTitleEl.textContent =
        view === "thread" ? "Feedback thread" : feedbackDefaultTitle;
    }
  }

  function renderFeedbackList(tickets: FeedbackTicketSummary[]): void {
    if (!feedbackListEl || !feedbackListEmptyEl) return;
    feedbackListEl.innerHTML = "";
    if (!tickets.length) {
      feedbackListEmptyEl.hidden = false;
      return;
    }
    feedbackListEmptyEl.hidden = true;
    for (const t of tickets) {
      const row = document.createElement("button");
      row.type = "button";
      row.className = "feedback-overlay__list-item";
      row.setAttribute("role", "listitem");
      const reward = feedbackRewardNimLabel(t.rewardLuna);
      const unreadMark = t.unread
        ? '<span class="feedback-overlay__list-unread">New reply</span>'
        : "";
      row.innerHTML = `
        <span class="feedback-overlay__list-status">${feedbackStatusLabel(t.status)}</span>
        <span class="feedback-overlay__list-kind">${t.kind}</span>
        ${unreadMark}
        ${reward ? `<span class="feedback-overlay__list-reward">${reward}</span>` : ""}
        <span class="feedback-overlay__list-preview">${t.preview}</span>
      `;
      row.addEventListener("click", () => {
        void openFeedbackThread(t.id);
      });
      feedbackListEl.appendChild(row);
    }
  }

  function renderFeedbackThread(ticket: FeedbackTicketDetail): void {
    if (!feedbackThreadMetaEl || !feedbackThreadMsgsEl) return;
    const reward = feedbackRewardNimLabel(ticket.rewardLuna);
    feedbackThreadMetaEl.innerHTML = `
      <span class="feedback-overlay__thread-badge">${feedbackStatusLabel(ticket.status)}</span>
      <span class="feedback-overlay__thread-kind">${ticket.kind}</span>
      ${reward ? `<span class="feedback-overlay__thread-reward">${reward}</span>` : ""}
    `;
    feedbackThreadMsgsEl.innerHTML = "";
    const msgs = [...ticket.messages].sort((a, b) => b.createdAtMs - a.createdAtMs);
    for (const m of msgs) {
      const el = document.createElement("div");
      el.className = `feedback-overlay__msg${m.isAdmin ? " feedback-overlay__msg--admin" : ""}`;
      const who = m.isAdmin ? "Team" : "You";
      el.innerHTML = `
        <div class="feedback-overlay__msg-meta">${who}</div>
        <div class="feedback-overlay__msg-body"></div>
      `;
      const body = el.querySelector(".feedback-overlay__msg-body");
      if (body) body.textContent = m.body;
      feedbackThreadMsgsEl.appendChild(el);
    }
    if (feedbackReplyTextarea) {
      feedbackReplyTextarea.value = "";
      syncFeedbackCharCount(feedbackReplyTextarea, feedbackReplyCount);
      feedbackReplyTextarea.disabled = ticket.status === "closed";
    }
    if (feedbackPrimaryBtn) {
      feedbackPrimaryBtn.disabled = ticket.status === "closed";
    }
  }

  async function refreshFeedbackList(): Promise<void> {
    const out = await feedbackHandlers.listMine();
    if (!out.ok) {
      setFeedbackError(out.error ?? "Could not load your feedback.");
      return;
    }
    renderFeedbackList(out.tickets ?? []);
  }

  async function openFeedbackThread(ticketId: string): Promise<void> {
    setFeedbackError(null);
    const out = await feedbackHandlers.getTicket(ticketId);
    if (!out.ok || !out.ticket) {
      setFeedbackError(out.error ?? "Could not open that ticket.");
      return;
    }
    feedbackActiveTicketId = ticketId;
    renderFeedbackThread(out.ticket);
    setFeedbackView("thread");
    feedbackReplyTextarea?.focus();
    void refreshFeedbackUnreadBadge();
  }

  function resetFeedbackForm(): void {
    if (feedbackTextarea) feedbackTextarea.value = "";
    if (feedbackKindSelect) feedbackKindSelect.value = "suggestion";
    if (feedbackReportContextEl) feedbackReportContextEl.hidden = true;
    if (feedbackReportPlayerEl) feedbackReportPlayerEl.textContent = "";
    if (feedbackReportWalletEl) feedbackReportWalletEl.textContent = "";
    if (feedbackReportMessageEl) feedbackReportMessageEl.textContent = "";
    feedbackReportContext = null;
    syncFeedbackFormLimits();
    if (feedbackTitleEl) feedbackTitleEl.textContent = feedbackDefaultTitle;
    if (feedbackLabelEl) feedbackLabelEl.textContent = feedbackDefaultLabel;
    if (feedbackTextarea) {
      feedbackTextarea.placeholder =
        "Describe what happened, where it occurred, and what should be improved.";
    }
    feedbackReportSource = false;
    syncFeedbackKindVisibility();
  }

  function hideFeedbackOverlay(): void {
    windowClosed("private-messages");
    feedbackOverlay.hidden = true;
    feedbackOverlay.setAttribute("aria-hidden", "true");
    resetFeedbackForm();
    if (feedbackReplyTextarea) feedbackReplyTextarea.value = "";
    syncFeedbackCharCount(feedbackReplyTextarea, feedbackReplyCount);
    feedbackActiveTicketId = "";
    setFeedbackView("new");
    setFeedbackError(null);
    if (feedbackEscapeHandler) {
      window.removeEventListener("keydown", feedbackEscapeHandler);
      feedbackEscapeHandler = null;
    }
    feedbackSending = false;
    if (feedbackPrimaryBtn) {
      feedbackPrimaryBtn.disabled = false;
      feedbackPrimaryBtn.hidden = false;
    }
    if (feedbackCancelBtn) feedbackCancelBtn.disabled = false;
    void refreshFeedbackUnreadBadge();
  }

  function showFeedbackOverlay(opts?: {
    title?: string;
    report?: {
      reportedWallet: string;
      reportedDisplayName: string;
      reportedMessage: string;
      reportedAtMs?: number;
    };
  }): void {
    windowOpened("private-messages", hideFeedbackOverlay);
    setFeedbackError(null);
    resetFeedbackForm();
    setFeedbackView("new");
    if (opts?.report) {
      if (feedbackKindSelect) feedbackKindSelect.value = "bug";
      feedbackReportSource = true;
      feedbackReportContext = {
        reportedWallet: opts.report.reportedWallet.replace(/\s+/g, "").trim(),
        reportedDisplayName: opts.report.reportedDisplayName.trim() || "Unknown",
        reportedMessage: opts.report.reportedMessage.trim(),
        ...(opts.report.reportedAtMs !== undefined
          ? { reportedAtMs: opts.report.reportedAtMs }
          : {}),
      };
      if (feedbackTitleEl) feedbackTitleEl.textContent = opts.title ?? "Report message";
      if (feedbackLabelEl) {
        feedbackLabelEl.textContent = `Why are you reporting this message? (max ${FEEDBACK_REPORT_REASON_MAX} characters)`;
      }
      if (feedbackTextarea) {
        feedbackTextarea.placeholder = "Explain why this message should be reviewed…";
        feedbackTextarea.value = "";
      }
      if (feedbackReportContextEl) feedbackReportContextEl.hidden = false;
      if (feedbackReportPlayerEl) {
        feedbackReportPlayerEl.textContent = feedbackReportContext.reportedDisplayName;
      }
      if (feedbackReportWalletEl) {
        feedbackReportWalletEl.textContent = feedbackReportContext.reportedWallet;
      }
      if (feedbackReportMessageEl) {
        feedbackReportMessageEl.textContent =
          feedbackReportContext.reportedMessage || "(empty message)";
      }
      syncFeedbackFormLimits();
      syncFeedbackKindVisibility();
    }
    feedbackOverlay.hidden = false;
    feedbackOverlay.setAttribute("aria-hidden", "false");
    if (!feedbackEscapeHandler) {
      feedbackEscapeHandler = (e: KeyboardEvent) => {
        if (e.key === "Escape") {
          e.preventDefault();
          if (feedbackView === "thread") {
            setFeedbackView("mine");
            void refreshFeedbackList();
            return;
          }
          hideFeedbackOverlay();
        }
      };
      window.addEventListener("keydown", feedbackEscapeHandler);
    }
    feedbackTextarea?.focus();
  }

  const dismissFeedbackFromBackdrop = (e: Event): void => {
    e.preventDefault();
    e.stopPropagation();
    hideFeedbackOverlay();
  };
  if (feedbackBackdropEl) {
    feedbackBackdropEl.addEventListener("click", dismissFeedbackFromBackdrop);
  }

  if (feedbackTextarea && feedbackCharCount) {
    feedbackTextarea.addEventListener("input", () => {
      syncFeedbackCharCount(feedbackTextarea, feedbackCharCount);
      setFeedbackError(null);
    });
  }
  if (feedbackReplyTextarea && feedbackReplyCount) {
    feedbackReplyTextarea.addEventListener("input", () => {
      syncFeedbackCharCount(feedbackReplyTextarea, feedbackReplyCount);
      setFeedbackError(null);
    });
  }

  if (feedbackCancelBtn) {
    feedbackCancelBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      hideFeedbackOverlay();
    });
  }

  feedbackTabBtns.forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const tab = btn.getAttribute("data-feedback-tab");
      if (tab === "mine") {
        setFeedbackView("mine");
        void refreshFeedbackList();
      } else {
        setFeedbackView("new");
      }
      setFeedbackError(null);
    });
  });

  if (feedbackBackBtn) {
    feedbackBackBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      feedbackActiveTicketId = "";
      setFeedbackView("mine");
      void refreshFeedbackList();
    });
  }

  if (feedbackPrimaryBtn) {
    feedbackPrimaryBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      void (async () => {
        if (feedbackSending) return;
        setFeedbackError(null);
        if (feedbackView === "thread") {
          const text = feedbackReplyTextarea?.value.trim() ?? "";
          if (!text) {
            setFeedbackError("Please enter a reply.");
            return;
          }
          if (!feedbackActiveTicketId) return;
          feedbackSending = true;
          feedbackPrimaryBtn.disabled = true;
          try {
            const result = await feedbackHandlers.reply(feedbackActiveTicketId, text);
            if (result.ok) {
              await openFeedbackThread(feedbackActiveTicketId);
            } else {
              setFeedbackError(result.error ?? "Could not send reply.");
            }
          } catch {
            setFeedbackError("Could not send reply.");
          } finally {
            feedbackSending = false;
            feedbackPrimaryBtn.disabled = false;
          }
          return;
        }
        const text = feedbackTextarea?.value.trim() ?? "";
        if (!text) {
          setFeedbackError(
            feedbackReportSource
              ? "Please explain why you are reporting this message."
              : "Please enter a message."
          );
          return;
        }
        const kind = (
          feedbackReportSource ? "bug" : (feedbackKindSelect?.value ?? "suggestion")
        ) as FeedbackKind;
        feedbackSending = true;
        feedbackPrimaryBtn.disabled = true;
        try {
          const reportPayload =
            feedbackReportSource && feedbackReportContext
              ? {
                  source: "report" as const,
                  report: {
                    ...feedbackReportContext,
                    ...(feedbackReportRoomId
                      ? { roomId: feedbackReportRoomId }
                      : {}),
                  },
                }
              : undefined;
          const result = await feedbackHandlers.createTicket(
            kind,
            text,
            reportPayload
          );
          if (result.ok) {
            hideFeedbackOverlay();
          } else {
            setFeedbackError(result.error ?? "Could not send feedback.");
          }
        } catch {
          setFeedbackError("Could not send feedback.");
        } finally {
          feedbackSending = false;
          feedbackPrimaryBtn.disabled = false;
        }
      })();
    });
  }

  if (feedbackTextarea) {
    feedbackTextarea.addEventListener("input", () => {
      syncFeedbackFormLimits();
    });
    feedbackTextarea.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && e.ctrlKey) {
        e.preventDefault();
        if (feedbackView === "new") feedbackPrimaryBtn?.click();
      }
      if (e.key === "Escape") {
        e.preventDefault();
        hideFeedbackOverlay();
      }
      e.stopPropagation();
    });
  }

  let brandLinksPlayerAddress = "";
  let playerBarDisplayName = "";

  function playerBarWalletShort(compact: string): string {
    return formatWalletAddressConnectAs(compact);
  }

  function playerBarShowsUsername(compact: string): boolean {
    const name = playerBarDisplayName.trim();
    if (!name) return false;
    return name !== playerBarWalletShort(compact);
  }

  function openOwnPlayerProfileFromBar(
    initialTab?: typeof profileActiveTab
  ): void {
    const compact = brandLinksPlayerAddress.trim();
    if (!compact) return;
    if (isOwnPlayerProfileOpen()) {
      if (initialTab !== undefined) {
        setProfileTab(initialTab);
      }
      return;
    }
    closeOtherPlayerUiOverlays();
    opts?.onAchievementUiSignal?.("open_profile");
    const label = playerBarDisplayName.trim() || walletDisplayName(compact);
    void showPlayerProfileView(compact, label, "self", initialTab);
  }

  /** Your own card when the address is yours, otherwise that player's. */
  function openPlayerProfileByAddress(address: string, displayName = ""): void {
    const compact = walletKeyForProfile(address);
    if (compact && compact === walletKeyForProfile(brandLinksPlayerAddress)) {
      openOwnPlayerProfileFromBar();
      return;
    }
    void showPlayerProfileView(address, displayName, "other");
  }

  function isOwnPlayerProfileOpen(): boolean {
    return !otherPlayerProfile.hidden && profileMessageKindOpen === "self";
  }

  function toggleOwnPlayerProfileFromBar(): void {
    if (isOwnPlayerProfileOpen()) {
      closeOtherPlayerProfile();
      return;
    }
    openOwnPlayerProfileFromBar();
  }

  function toggleAchievementsPanelOpen(): void {
    if (achievementPanel.isOpen()) {
      achievementPanel.close();
      return;
    }
    achievementPanel.open();
  }

  playerBar.addEventListener("click", openOwnPlayerProfileFromBar);
  playerBar.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openOwnPlayerProfileFromBar();
    }
  });

  playerMenu.onAction((id: PlayerMenuItemId) => {
    switch (id) {
      case "profile":
        openOwnPlayerProfileFromBar();
        break;
      case "wardrobe":
      case "shop":
        if (isOwnPlayerProfileOpen() && profileActiveTab === id) {
          closeOtherPlayerProfile();
          break;
        }
        opts?.onAchievementUiSignal?.("open_wardrobe");
        openOwnPlayerProfileFromBar(id);
        break;
      case "bag":
        usableBag.toggle();
        break;
      case "return-from-shaper":
        leaveShaperHandler();
        break;
      case "achievements":
        toggleAchievementsPanelOpen();
        break;
      case "rooms":
        roomsOpenHandler();
        break;
      case "friends":
      case "homes":
      case "courses":
        worldPanelHandler(id);
        break;
      case "membership":
        membershipOpenHandler();
        break;
      case "forum":
        forumPanel.open();
        break;
      case "return-to-hub":
        returnHomeHandler();
        break;
      case "finish-tutorial":
        finishTutorialHandler();
        break;
      case "reset-tutorial":
        resetTutorialHandler();
        break;
      case "get-wallet":
        closeWindows();
        getWalletOpenHandler();
        break;
      default:
        break;
    }
  });

  /** Mark the bar button whose window is open: pressing it again closes that window. */
  function syncBarWindow(): void {
    const top = topWindow();
    playerMenu.setOpenWindow(
      top !== "profile" ? top : isOwnPlayerProfileOpen() ? profileActiveTab : null
    );
  }
  const offWindowsChanged = onWindowsChanged(() => {
    if (topWindow()) playerMenu.close();
    syncBarWindow();
  });

  playerMenu.onConfirm((kind) => {
    if (kind === "logout") playerMenuLogoutHandler();
    else playerMenuLeaveHandler();
  });
  playerMenu.onLongPress(() => playerMenuLongPressHandler());

  function syncTopBarPlayerIdentity(): void {
    const raw = brandLinksPlayerAddress.trim();
    if (!raw) {
      playerBarDisplayName = "";
      playerBarAddr.textContent = "";
      playerBarAddr.classList.remove("hud-player-bar__addr--username");
      playerBarIdenticon.hidden = true;
      playerBarIdenticon.removeAttribute("src");
      delete playerBarIdenticon.dataset.address;
      playerMenu.syncIdenticonFromBar(playerBarIdenticon);
      playerMenu.setName("");
      playerBar.removeAttribute("title");
      playerBar.classList.remove("hud-player-bar--interactive");
      playerBar.classList.remove("hud-player-bar--feedback-unread");
      playerBar.removeAttribute("tabindex");
      playerBar.removeAttribute("role");
      playerBar.style.cursor = "";
      playerBar.setAttribute("aria-label", "Your wallet");
      return;
    }
    const compact = raw.replace(/\s+/g, "").trim();
    const walletShort = playerBarWalletShort(compact);
    const showUsername = playerBarShowsUsername(compact);
    playerBarAddr.textContent = showUsername
      ? playerBarDisplayName.trim()
      : walletShort;
    playerMenu.setName(showUsername ? playerBarDisplayName.trim() : walletShort);
    playerBarAddr.classList.toggle("hud-player-bar__addr--username", showUsername);
    playerBar.title = showUsername
      ? `${playerBarDisplayName.trim()} (${formatWalletAddressGap4(compact)})`
      : compact;
    // Called on every room change: keep the drawn identicon when the wallet is unchanged, so the
    // top bar (and the player menu, which mirrors it) doesn't blank and redraw.
    const sameIdenticon =
      playerBarIdenticon.dataset.address === compact &&
      !!playerBarIdenticon.getAttribute("src") &&
      !playerBarIdenticon.hidden;
    if (!sameIdenticon) {
      playerBarIdenticon.hidden = false;
      playerBarIdenticon.removeAttribute("src");
      playerBarIdenticon.dataset.address = compact;
      playerMenu.syncIdenticonFromBar(playerBarIdenticon);
      void import("../game/identiconTexture.js").then(({ warmIdenticonCache }) =>
        warmIdenticonCache(compact)
      );
    }
    playerBar.classList.add("hud-player-bar--interactive");
    playerBar.tabIndex = 0;
    playerBar.setAttribute("role", "button");
    playerBar.setAttribute("aria-label", playerBarAriaLabel(feedbackHasUnread));
    playerBar.style.cursor = "pointer";
    if (sameIdenticon) return;
    void (async (): Promise<void> => {
      try {
        const { identiconDataUrl } = await import("../game/identiconTexture.js");
        const url = await identiconDataUrl(compact);
        if (playerBarIdenticon.dataset.address !== compact) return;
        playerBarIdenticon.src = url;
        playerMenu.syncIdenticonFromBar(playerBarIdenticon);
      } catch {
        if (playerBarIdenticon.dataset.address === compact) {
          playerBarIdenticon.hidden = true;
          playerMenu.syncIdenticonFromBar(playerBarIdenticon);
        }
      }
    })();
  }

  const brandLinksBackdrop = brandLinksOverlay.querySelector(
    ".brand-links-overlay__backdrop"
  ) as HTMLElement | null;
  const brandLinksCloseBtn = brandLinksOverlay.querySelector(
    ".brand-links-overlay__close"
  ) as HTMLButtonElement | null;
  const brandLinksBody = brandLinksOverlay.querySelector(
    ".brand-links-overlay__body"
  ) as HTMLElement | null;
  const brandLinksWalletImg = brandLinksOverlay.querySelector(
    ".brand-links-overlay__wallet-identicon"
  ) as HTMLImageElement | null;
  const brandLinksAddressCopyBtn = brandLinksOverlay.querySelector(
    ".brand-links-overlay__address-copy"
  ) as HTMLButtonElement | null;
  const brandLinksCopyFeedback = brandLinksOverlay.querySelector(
    ".brand-links-overlay__copy-feedback"
  ) as HTMLSpanElement | null;
  const brandLinksQrView = brandLinksOverlay.querySelector(
    ".brand-links-overlay__qr-view"
  ) as HTMLElement | null;
  const brandLinksQrCanvasHost = brandLinksOverlay.querySelector(
    ".brand-links-overlay__qr-canvas-host"
  ) as HTMLElement | null;
  const brandLinksTitleEl = brandLinksOverlay.querySelector(
    "#brand-links-title"
  ) as HTMLElement | null;
  const brandLinksFeedbackBtn = brandLinksOverlay.querySelector(
    ".brand-links-overlay__feedback"
  ) as HTMLButtonElement | null;

  const onBrandLinksTitleSecretClick = (e: MouseEvent): void => {
    e.stopPropagation();
    brandLinksTitleSecretClicks += 1;
    if (brandLinksTitleSecretClicks >= 5) {
      brandLinksTitleSecretClicks = 0;
      setPerfHudEnabled(!perfHudEnabled);
    }
  };

  let brandLinksEscapeHandler: ((e: KeyboardEvent) => void) | null = null;
  let brandLinksCopyFeedbackTimer: ReturnType<typeof setTimeout> | null = null;

  function closeBrandQrFullscreen(): void {
    if (!brandLinksQrView) return;
    const wasQrOpen = !brandLinksQrView.hidden;
    brandLinksQrView.hidden = true;
    brandLinksQrView.setAttribute("aria-hidden", "true");
    brandLinksBody?.classList.remove("brand-links-overlay__body--qr-open");
    if (brandLinksQrCanvasHost) {
      brandLinksQrCanvasHost.replaceChildren();
    }
    if (wasQrOpen) {
      if (brandLinksWalletImg && !brandLinksWalletImg.hidden) {
        brandLinksWalletImg.focus({ preventScroll: true });
      } else if (brandLinksCloseBtn) {
        brandLinksCloseBtn.focus({ preventScroll: true });
      }
    }
  }

  function syncBrandLinksWalletAddressDisplay(): void {
    if (!brandLinksAddressCopyBtn) return;
    if (brandLinksCopyFeedbackTimer) {
      clearTimeout(brandLinksCopyFeedbackTimer);
      brandLinksCopyFeedbackTimer = null;
    }
    if (brandLinksCopyFeedback) {
      brandLinksCopyFeedback.hidden = true;
      brandLinksCopyFeedback.textContent = "";
    }
    const raw = brandLinksPlayerAddress.trim();
    if (!raw) {
      brandLinksAddressCopyBtn.hidden = true;
      brandLinksAddressCopyBtn.textContent = "";
      brandLinksAddressCopyBtn.removeAttribute("title");
      return;
    }
    const normalized = raw.replace(/\s+/g, "").trim();
    brandLinksAddressCopyBtn.hidden = false;
    brandLinksAddressCopyBtn.textContent = formatWalletAddressGap4(raw);
    brandLinksAddressCopyBtn.title = normalized;
  }

  function hideBrandLinksOverlay(): void {
    closeBrandQrFullscreen();
    brandLinksTitleSecretClicks = 0;
    if (brandLinksCopyFeedbackTimer) {
      clearTimeout(brandLinksCopyFeedbackTimer);
      brandLinksCopyFeedbackTimer = null;
    }
    if (brandLinksCopyFeedback) {
      brandLinksCopyFeedback.hidden = true;
      brandLinksCopyFeedback.textContent = "";
    }
    brandLinksOverlay.hidden = true;
    brandLinksOverlay.setAttribute("aria-hidden", "true");
    if (brandLinksEscapeHandler) {
      window.removeEventListener("keydown", brandLinksEscapeHandler);
      brandLinksEscapeHandler = null;
    }
  }

  function syncBrandLinksWalletIdenticon(): void {
    syncBrandLinksWalletAddressDisplay();
    if (!brandLinksWalletImg) return;
    const addr = brandLinksPlayerAddress.trim();
    if (!addr) {
      brandLinksWalletImg.hidden = true;
      brandLinksWalletImg.removeAttribute("src");
      brandLinksWalletImg.removeAttribute("tabindex");
      brandLinksWalletImg.removeAttribute("role");
      brandLinksWalletImg.removeAttribute("aria-label");
      return;
    }
    brandLinksWalletImg.hidden = false;
    brandLinksWalletImg.tabIndex = 0;
    brandLinksWalletImg.setAttribute("role", "button");
    brandLinksWalletImg.setAttribute("aria-label", "Show payment QR in modal");
    brandLinksWalletImg.removeAttribute("src");
    brandLinksWalletImg.dataset.address = addr;
    void (async (): Promise<void> => {
      try {
        const { identiconDataUrl } = await import("../game/identiconTexture.js");
        const url = await identiconDataUrl(addr);
        if (brandLinksWalletImg.dataset.address !== addr) return;
        brandLinksWalletImg.src = url;
      } catch {
        if (brandLinksWalletImg.dataset.address === addr) {
          brandLinksWalletImg.hidden = true;
        }
      }
    })();
  }

  async function openBrandQrFullscreen(): Promise<void> {
    const normalized = brandLinksPlayerAddress.replace(/\s+/g, "").trim().toUpperCase();
    if (!normalized || !brandLinksQrCanvasHost || !brandLinksQrView) return;
    const qrUrl = nimiqWalletRecipientDeepLink(brandLinksPlayerAddress);
    brandLinksBody?.classList.add("brand-links-overlay__body--qr-open");
    brandLinksQrView.hidden = false;
    brandLinksQrView.setAttribute("aria-hidden", "false");
    brandLinksQrCanvasHost.replaceChildren();
    const bodyEl = brandLinksQrView.closest(
      ".brand-links-overlay__body"
    ) as HTMLElement | null;
    const inset = 28;
    const bw = bodyEl?.clientWidth ?? 300;
    const bh = bodyEl?.clientHeight ?? 300;
    const size = Math.max(120, Math.min(260, Math.floor(Math.min(bw, bh) - inset)));
    try {
      const { default: QrCreator } = await import("qr-creator");
      QrCreator.render(
        {
          text: qrUrl,
          radius: 0.45,
          ecLevel: "M",
          fill: "#e8eaef",
          background: "rgba(5, 7, 12, 0.98)",
          size,
        },
        brandLinksQrCanvasHost
      );
      brandLinksQrView.focus({ preventScroll: true });
    } catch {
      closeBrandQrFullscreen();
    }
  }

  if (brandLinksAddressCopyBtn) {
    bindCopyToClipboardControl(
      brandLinksAddressCopyBtn,
      () => brandLinksPlayerAddress.replace(/\s+/g, "").trim(),
      {
        onCopied: () => {
          if (brandLinksCopyFeedback) {
            brandLinksCopyFeedback.textContent = "✓ Copied to clipboard";
            brandLinksCopyFeedback.hidden = false;
          }
          if (brandLinksCopyFeedbackTimer) {
            clearTimeout(brandLinksCopyFeedbackTimer);
          }
          brandLinksCopyFeedbackTimer = setTimeout(() => {
            if (brandLinksCopyFeedback) {
              brandLinksCopyFeedback.hidden = true;
              brandLinksCopyFeedback.textContent = "";
            }
            brandLinksCopyFeedbackTimer = null;
          }, 2200);
        },
      }
    );
  }

  if (brandLinksWalletImg) {
    brandLinksWalletImg.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      void openBrandQrFullscreen();
    });
    brandLinksWalletImg.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        e.stopPropagation();
        void openBrandQrFullscreen();
      }
    });
  }

  if (brandLinksQrView) {
    brandLinksQrView.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      closeBrandQrFullscreen();
    });
    brandLinksQrView.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        e.stopPropagation();
        closeBrandQrFullscreen();
      }
    });
  }

  function showBrandLinksOverlay(): void {
    if (!brandLinksOverlay.hidden) return;
    closeBrandQrFullscreen();
    syncBrandLinksWalletIdenticon();
    if (brandLinksFeedbackBtn) {
      // Feedback is a signed-in action; only surface it once we know the player's wallet.
      const signedIn = brandLinksPlayerAddress.trim().length > 0;
      brandLinksFeedbackBtn.hidden = !signedIn;
      if (signedIn) void refreshFeedbackUnreadBadge();
    }
    brandLinksOverlay.hidden = false;
    brandLinksOverlay.setAttribute("aria-hidden", "false");
    brandLinksEscapeHandler = (e: KeyboardEvent): void => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      if (brandLinksQrView && !brandLinksQrView.hidden) {
        closeBrandQrFullscreen();
        return;
      }
      hideBrandLinksOverlay();
    };
    window.addEventListener("keydown", brandLinksEscapeHandler);
  }

  brand.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    showBrandLinksOverlay();
  });

  if (brandLinksBackdrop) {
    brandLinksBackdrop.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      hideBrandLinksOverlay();
    });
  }
  if (brandLinksCloseBtn) {
    brandLinksCloseBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      hideBrandLinksOverlay();
    });
  }
  if (brandLinksTitleEl) {
    brandLinksTitleEl.addEventListener("click", onBrandLinksTitleSecretClick);
  }
  if (brandLinksFeedbackBtn) {
    brandLinksFeedbackBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      hideBrandLinksOverlay();
      showFeedbackOverlay();
    });
  }

  tileInspectorToolSelect.addEventListener("change", () => {
    const raw = tileInspectorToolSelect.value;
    const tool:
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
      | "dice"
      | "prefab" =
      raw === "signpost" || raw === "voxel-text" || raw === "dice"
        ? raw
        : raw === "teleporter"
          ? "teleporter"
          : raw === "gate"
            ? "gate"
            : raw === "unlock-pad"
              ? "unlock-pad"
              : raw === "attention-marker"
                ? "attention-marker"
                : raw === "sale-display"
                  ? "sale-display"
                  : raw === "patrons-board"
                    ? "patrons-board"
            : raw === "billboard"
              ? "billboard"
              : raw === "prefab"
                ? "prefab"
                : "block";
    activateBuildTool(tool);
  });

  let placementStyleHandler: (patch: {
    half?: boolean;
    quarter?: boolean;
    hex?: boolean;
    pyramid?: boolean;
    pyramidBaseScale?: number;
    sphere?: boolean;
    ramp?: boolean;
    rampDir?: number;
    colorRgb?: number;
    hexRadiusScale?: number;
    sphereRadiusScale?: number;
    cubeRotX?: number;
    cubeRotY?: number;
    cubeRotZ?: number;
    cubePitch?: number;
    claimable?: boolean;
  }) => void = (): void => {};

  let floorPlacementColorHandler: ((colorRgb: number) => void) | null = null;
  let floorBrushSizeHandler: ((size: 1 | 2) => void) | null = null;
  let floorBrushSize: 1 | 2 = 1;
  let noWalkFloorBrushHandler: ((active: boolean) => void) | null = null;
  let noWalkFloorBrushActive = false;

  function syncTileInspectorHeightLabel(): void {
    if (!tileInspectorHeightInput || !tileInspectorHeightVal) return;
    const v = Math.min(2, Math.max(0, Math.floor(Number(tileInspectorHeightInput.value))));
    /* Stepper left = low slab, right = full height. */
    const labelsM = ["0.25 m", "0.5 m", "1.0 m"] as const;
    const labelsShort = ["¼", "Half", "Full"] as const;
    tileInspectorHeightVal.textContent = labelsM[v] ?? "1.0 m";
    tileInspectorHeightInput.setAttribute("aria-valuetext", labelsShort[v] ?? "Full");
    if (tileInspectorHeightDec) tileInspectorHeightDec.disabled = v <= 0;
    if (tileInspectorHeightInc) tileInspectorHeightInc.disabled = v >= 2;
  }

  function applyTileInspectorHeightValue(next: number): void {
    if (!tileInspectorHeightInput) return;
    const v = Math.min(2, Math.max(0, Math.floor(next)));
    tileInspectorHeightInput.value = String(v);
    syncTileInspectorHeightLabel();
    if (buildDockBlockSelectionParamsActive()) {
      emitPanelProps();
      return;
    }
    if (v <= 0) {
      placementStyleHandler({ quarter: true, half: false });
    } else if (v === 1) {
      placementStyleHandler({ quarter: false, half: true });
    } else {
      placementStyleHandler({ quarter: false, half: false });
    }
  }

  function applyTileInspectorPyramidBaseValue(next: number): void {
    if (!tileInspectorPyramidBaseInput) return;
    const raw = Math.min(165, Math.max(100, Math.floor(next)));
    const stepped = Math.round((raw - 100) / 5) * 5 + 100;
    tileInspectorPyramidBaseInput.value = String(stepped);
    syncTileInspectorPyramidBaseLabel();
    if (buildDockBlockSelectionParamsActive()) {
      emitPanelProps();
      return;
    }
    placementStyleHandler({ pyramidBaseScale: stepped / 100 });
  }

  function applyTileInspectorHexWidthValue(next: number): void {
    if (!tileInspectorHexWidthInput) return;
    const raw = Math.min(100, Math.max(25, Math.floor(next)));
    const stepped = Math.round((raw - 25) / 5) * 5 + 25;
    tileInspectorHexWidthInput.value = String(stepped);
    syncTileInspectorHexWidthLabel();
    if (buildDockBlockSelectionParamsActive()) {
      emitPanelProps();
      return;
    }
    placementStyleHandler({
      hex: true,
      pyramid: false,
      sphere: false,
      ramp: false,
      hexRadiusScale: stepped / 100,
    });
  }

  function applyTileInspectorSphereSizeValue(next: number): void {
    if (!tileInspectorSphereSizeInput) return;
    const raw = Math.min(100, Math.max(25, Math.floor(next)));
    const stepped = Math.round((raw - 25) / 5) * 5 + 25;
    tileInspectorSphereSizeInput.value = String(stepped);
    syncTileInspectorSphereSizeLabel();
    if (buildDockBlockSelectionParamsActive()) {
      emitPanelProps();
      return;
    }
    placementStyleHandler({
      hex: false,
      pyramid: false,
      sphere: true,
      ramp: false,
      sphereRadiusScale: stepped / 100,
    });
  }

  function syncBarHeightButtons(quarter: boolean, half: boolean): void {
    if (buildDockBlockSelectionParamsActive()) return;
    if (!tileInspectorHeightInput) return;
    const v = quarter ? 0 : half ? 1 : 2;
    tileInspectorHeightInput.value = String(v);
    syncTileInspectorHeightLabel();
  }

  function layoutBarAdvancedPopover(): void {
    if (barAdvancedPopover.hidden || buildBlockBar.hidden) {
      return;
    }
    const margin = 8;
    const vw = document.documentElement.clientWidth;
    const vh = document.documentElement.clientHeight;
    if (!barAdvancedToggle || barAdvancedToggle.hidden) {
      return;
    }
    const anchor = barAdvancedToggle;
    const ar = anchor.getBoundingClientRect();
    const w = Math.min(260, Math.max(180, vw * 0.36));
    barAdvancedPopover.style.width = `${w}px`;
    barAdvancedPopover.style.maxWidth = `${Math.max(120, vw - 16)}px`;
    barAdvancedPopover.style.right = `${Math.max(margin, vw - ar.right + margin)}px`;
    barAdvancedPopover.style.left = "auto";
    barAdvancedPopover.style.bottom = "auto";
    let pr = barAdvancedPopover.getBoundingClientRect();
    let top = ar.top - pr.height - margin;
    const minTop = 52;
    if (top < minTop) top = minTop;
    if (top + pr.height > vh - margin) {
      top = Math.max(minTop, vh - margin - pr.height);
    }
    barAdvancedPopover.style.top = `${top}px`;
  }

  function setBarPopoverOpen(open: boolean): void {
    if (!open) {
      barAdvancedPopover.hidden = true;
      if (barAdvancedToggle) {
        barAdvancedToggle.setAttribute("aria-expanded", "false");
        barAdvancedToggle.classList.remove("build-block-bar__advanced-toggle--open");
      }
      return;
    }
    if (!barAdvancedToggle || barAdvancedToggle.hidden) {
      return;
    }
    const anchor = barAdvancedToggle;
    barAdvancedPopover.hidden = false;
    if (barAdvancedToggle) {
      const onRail = anchor === barAdvancedToggle;
      barAdvancedToggle.setAttribute("aria-expanded", onRail ? "true" : "false");
      barAdvancedToggle.classList.toggle(
        "build-block-bar__advanced-toggle--open",
        onRail
      );
    }
    requestAnimationFrame(() => {
      requestAnimationFrame(() => layoutBarAdvancedPopover());
    });
  }

  tileInspectorHeightDec?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!tileInspectorHeightInput) return;
    applyTileInspectorHeightValue(
      Math.floor(Number(tileInspectorHeightInput.value)) - 1
    );
  });
  tileInspectorHeightInc?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!tileInspectorHeightInput) return;
    applyTileInspectorHeightValue(
      Math.floor(Number(tileInspectorHeightInput.value)) + 1
    );
  });

  const applyAttentionHoverHeight = (raw: number) => {
    const v = Math.max(0, Math.min(3, Math.floor(raw)));
    attentionMarkerHoverHeight = v;
    if (tileInspectorAttentionHoverInput) {
      tileInspectorAttentionHoverInput.value = String(v);
      tileInspectorAttentionHoverInput.setAttribute("aria-valuetext", String(v));
    }
    if (tileInspectorAttentionHoverVal) {
      tileInspectorAttentionHoverVal.textContent = String(v);
    }
    const colorRgb =
      inspectorPreviewGameRef?.getPlacementBlockStyle().colorRgb ??
      placementColorRgb;
    inspectorPreviewGameRef?.setAttentionMarkerInspectorPreview({
      hoverHeight: v,
      sizePercent: attentionMarkerSizePercent,
      colorRgb,
    });
    attentionMarkerHoverHeightHandler?.(v);
  };
  const applyAttentionSizePercent = (raw: number) => {
    const stepped = Math.round(raw / 10) * 10;
    const v = Math.max(20, Math.min(100, stepped));
    attentionMarkerSizePercent = v;
    if (tileInspectorAttentionSizeInput) {
      tileInspectorAttentionSizeInput.value = String(v);
      tileInspectorAttentionSizeInput.setAttribute("aria-valuetext", `${v}%`);
    }
    if (tileInspectorAttentionSizeVal) {
      tileInspectorAttentionSizeVal.textContent = `${v}%`;
    }
    const colorRgb =
      inspectorPreviewGameRef?.getPlacementBlockStyle().colorRgb ??
      placementColorRgb;
    inspectorPreviewGameRef?.setAttentionMarkerInspectorPreview({
      hoverHeight: attentionMarkerHoverHeight,
      sizePercent: v,
      colorRgb,
    });
    attentionMarkerSizePercentHandler?.(v);
  };
  tileInspectorAttentionHoverDec?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    applyAttentionHoverHeight(
      Math.floor(Number(tileInspectorAttentionHoverInput?.value ?? attentionMarkerHoverHeight)) -
        1
    );
  });
  tileInspectorAttentionHoverInc?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    applyAttentionHoverHeight(
      Math.floor(Number(tileInspectorAttentionHoverInput?.value ?? attentionMarkerHoverHeight)) +
        1
    );
  });
  tileInspectorAttentionSizeDec?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    applyAttentionSizePercent(
      Number(tileInspectorAttentionSizeInput?.value ?? attentionMarkerSizePercent) - 10
    );
  });
  tileInspectorAttentionSizeInc?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    applyAttentionSizePercent(
      Number(tileInspectorAttentionSizeInput?.value ?? attentionMarkerSizePercent) + 10
    );
  });

  buildDockBillboardEditBtn?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    billboardSelectionEditHandler?.();
  });

  tileInspectorPyramidBaseDec?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!tileInspectorPyramidBaseInput) return;
    applyTileInspectorPyramidBaseValue(
      Math.floor(Number(tileInspectorPyramidBaseInput.value)) - 5
    );
  });
  tileInspectorPyramidBaseInc?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!tileInspectorPyramidBaseInput) return;
    applyTileInspectorPyramidBaseValue(
      Math.floor(Number(tileInspectorPyramidBaseInput.value)) + 5
    );
  });

  tileInspectorHexWidthDec?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!tileInspectorHexWidthInput) return;
    applyTileInspectorHexWidthValue(
      Math.floor(Number(tileInspectorHexWidthInput.value)) - 5
    );
  });
  tileInspectorHexWidthInc?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!tileInspectorHexWidthInput) return;
    applyTileInspectorHexWidthValue(
      Math.floor(Number(tileInspectorHexWidthInput.value)) + 5
    );
  });
  tileInspectorSphereSizeDec?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!tileInspectorSphereSizeInput) return;
    applyTileInspectorSphereSizeValue(
      Math.floor(Number(tileInspectorSphereSizeInput.value)) - 5
    );
  });
  tileInspectorSphereSizeInc?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!tileInspectorSphereSizeInput) return;
    applyTileInspectorSphereSizeValue(
      Math.floor(Number(tileInspectorSphereSizeInput.value)) + 5
    );
  });

  tileInspectorCubeRotXDec?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!tileInspectorCubeRotXInput) return;
    applyTileInspectorCubeRotXValue(
      bumpCubeRotStep(Number(tileInspectorCubeRotXInput.value), -1)
    );
  });
  tileInspectorCubeRotXInc?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!tileInspectorCubeRotXInput) return;
    applyTileInspectorCubeRotXValue(
      bumpCubeRotStep(Number(tileInspectorCubeRotXInput.value), 1)
    );
  });
  tileInspectorCubeRotYDec?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!tileInspectorCubeRotYInput) return;
    applyTileInspectorCubeRotYValue(
      bumpCubeRotStep(Number(tileInspectorCubeRotYInput.value), -1)
    );
  });
  tileInspectorCubeRotYInc?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!tileInspectorCubeRotYInput) return;
    applyTileInspectorCubeRotYValue(
      bumpCubeRotStep(Number(tileInspectorCubeRotYInput.value), 1)
    );
  });
  tileInspectorCubeRotZDec?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!tileInspectorCubeRotZInput) return;
    applyTileInspectorCubeRotZValue(
      bumpCubeRotStep(Number(tileInspectorCubeRotZInput.value), -1)
    );
  });
  tileInspectorCubeRotZInc?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!tileInspectorCubeRotZInput) return;
    applyTileInspectorCubeRotZValue(
      bumpCubeRotStep(Number(tileInspectorCubeRotZInput.value), 1)
    );
  });

  barHexCb.addEventListener("change", () => {
    placementStyleHandler({
      hex: barHexCb.checked,
      pyramid: barHexCb.checked ? false : barPyramidCb.checked,
      sphere: barHexCb.checked ? false : barSphereCb.checked,
    });
    syncBarShapeButtons();
  });
  barPyramidCb.addEventListener("change", () => {
    placementStyleHandler({
      pyramid: barPyramidCb.checked,
      hex: barPyramidCb.checked ? false : barHexCb.checked,
      sphere: barPyramidCb.checked ? false : barSphereCb.checked,
    });
    syncBarShapeButtons();
  });
  barSphereCb.addEventListener("change", () => {
    placementStyleHandler({
      sphere: barSphereCb.checked,
      hex: barSphereCb.checked ? false : barHexCb.checked,
      pyramid: barSphereCb.checked ? false : barPyramidCb.checked,
    });
    syncBarShapeButtons();
  });

  function rotateBarRamp(delta: -1 | 1): void {
    if (!barRampCb.checked) return;
    barRampDir = (barRampDir + delta + 4) % 4;
    placementStyleHandler({ rampDir: barRampDir });
  }

  barRampRotCCW.addEventListener("click", () => rotateBarRamp(-1));
  barRampRotCW.addEventListener("click", () => rotateBarRamp(1));

  barRampCb.addEventListener("change", () => {
    const on = barRampCb.checked;
    barRampDirRow.hidden = !on;
    placementStyleHandler({
      ramp: on,
      hex: on ? false : barHexCb.checked,
      pyramid: on ? false : barPyramidCb.checked,
      sphere: on ? false : barSphereCb.checked,
    });
    if (on) {
      barHexCb.checked = false;
      barPyramidCb.checked = false;
      barSphereCb.checked = false;
    }
    syncBarShapeButtons();
  });

  function syncBarShapeButtons(): void {
    const ramp = barRampCb.checked;
    const pyramid = !ramp && barPyramidCb.checked;
    const sphere = !ramp && barSphereCb.checked;
    const hex = barHexCb.checked && !ramp && !pyramid && !sphere;
    const cube = !hex && !ramp && !pyramid && !sphere;
    barShapeBtns.forEach((b) => {
      const shape = b.dataset.shape;
      const on =
        (shape === "cube" && cube) ||
        (shape === "hex" && hex) ||
        (shape === "pyramid" && pyramid) ||
        (shape === "sphere" && sphere) ||
        (shape === "ramp" && ramp);
      b.classList.toggle("tile-inspector__shape-btn--active", !!on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
    if (tileInspectorRoot) {
      tileInspectorRoot.classList.toggle(
        "tile-inspector--minimal",
        signpostModeActive ||
        voxelTextModeActive ||
          teleporterModeActive ||
          gateModeActive ||
          unlockPadModeActive ||
          diceModeActive ||
          billboardModeActive ||
          prefabToolActive
      );
    }
    syncPlacementPyramidBaseSectionVisibility();
    syncBuildDockContextParams();
    syncTileInspectorHeightLabel();
    syncTileInspectorPyramidBaseLabel();
    syncBlockPreviewDockSlots();
  }

  function isBuildObjectColorEditActive(): boolean {
    return (
      (panelShapeColorRow !== null && !panelShapeColorRow.hidden) ||
      teleporterSelectionDockActive
    );
  }

  function isTeleporterSelectionColorEditActive(): boolean {
    return teleporterSelectionDockActive;
  }

  function syncTeleporterSelectionHueUi(colorRgb: number): void {
    panelSelectedColorRgb = clampColorRgb(colorRgb);
    const deg = blockColorRgbToHueDeg(panelSelectedColorRgb);
    lastHueDeg = deg;
    panelLastHueDeg = deg;
    barHueRing.setAttribute("aria-valuenow", String(deg));
    barHueCore.style.background = cssHex(panelSelectedColorRgb);
    if (panelHueRing && panelHueCore) {
      panelHueRing.setAttribute("aria-valuenow", String(deg));
      panelHueCore.style.background = cssHex(panelSelectedColorRgb);
    }
  }

  function previewTeleporterSelectionColorRgb(rgb: number): void {
    syncTeleporterSelectionHueUi(rgb);
    if (!teleporterSelectionDockActive) return;
    inspectorPreviewGameRef?.previewTeleporterPillarColorAt(
      panelTeleporterTileX,
      panelTeleporterTileZ,
      panelTeleporterTileY,
      panelSelectedColorRgb
    );
  }

  function applyTeleporterSelectionColorRgb(rgb: number): void {
    previewTeleporterSelectionColorRgb(rgb);
    panelOnPropsChange?.({ colorRgb: panelSelectedColorRgb });
  }

  function getActiveBlockColorRgb(): number {
    return isBuildObjectColorEditActive()
      ? panelSelectedColorRgb
      : placementColorRgb;
  }

  function previewActiveBlockColorRgb(rgb: number): void {
    if (isTeleporterSelectionColorEditActive()) {
      previewTeleporterSelectionColorRgb(rgb);
    } else if (isBuildObjectColorEditActive()) {
      previewPanelColorRgb(rgb);
    } else {
      previewPlacementColorRgb(rgb);
    }
  }

  /** Selected tile → `setObstacleProps`; otherwise new-placement color. */
  function commitActiveBlockColorRgb(rgb: number): void {
    if (isTeleporterSelectionColorEditActive()) {
      applyTeleporterSelectionColorRgb(rgb);
    } else if (isBuildObjectColorEditActive()) {
      applyPanelColorRgb(rgb);
    } else {
      applyPlacementColorRgb(rgb);
    }
  }

  /** Update bar hue UI only (no `placementStyleHandler` - avoids syncBuildHud ↔ setBuildBlockBarState loop). */
  function syncPlacementColorRgbUi(rgb: number): void {
    placementColorRgb = clampColorRgb(rgb);
    lastHueDeg = blockColorRgbToHueDeg(placementColorRgb);
    barHueRing.setAttribute("aria-valuenow", String(lastHueDeg));
    barHueCore.style.background = cssHex(placementColorRgb);
  }

  /** Live hex typing: UI + 3D preview only (no `syncBuildHud` - same idea as `previewPanelColorRgb`). */
  function previewPlacementColorRgb(rgb: number): void {
    syncPlacementColorRgbUi(rgb);
    inspectorPreviewGameRef?.setPlacementBlockStyle({
      colorRgb: placementColorRgb,
    });
  }

  function applyPlacementColorRgb(rgb: number): void {
    syncPlacementColorRgbUi(rgb);
    placementStyleHandler({ colorRgb: placementColorRgb });
  }

  function applyHueDegrees(hueDeg: number): void {
    const h = ((hueDeg % 360) + 360) % 360;
    lastHueDeg = Math.round(h);
    const rgb = hueDegToBlockColorRgb(h);
    if (isTeleporterSelectionColorEditActive()) {
      applyTeleporterSelectionColorRgb(rgb);
    } else if (
      panelShapeColorRow !== null &&
      !panelShapeColorRow.hidden &&
      panelHueRing
    ) {
      applyPanelHueDegrees(hueDeg);
    } else {
      applyPlacementColorRgb(rgb);
    }
  }

  attachPaletteHueRingPointerHandlers(barHueRingWrap, barHueRing, (hue) => {
    applyHueDegrees(hue);
  });
  attachPaletteHueRingArrowKeys(barHueRing, () => lastHueDeg, applyHueDegrees);
  attachPaletteHueRingHexPopover({
    wrap: barHueRingWrap,
    core: barHueCore,
    getRgb: getActiveBlockColorRgb,
    onRgbPreview: previewActiveBlockColorRgb,
    onRgbCommit: commitActiveBlockColorRgb,
    guard: () => !barShapeColorRow.hidden,
    triggerTitle: "Custom hex color",
    triggerAriaLabel: "Custom hex color",
  });

  let floorColorRgb = FLOOR_TILE_DEFAULT_COLOR_RGB;
  let floorEyedropperAltHeld = false;
  let floorEyedropperButtonActive = false;

  let floorSvPickerCtl!: ReturnType<typeof attachPaletteSvPickerHandlers>;

  function paintFloorColorChrome(rgb: number, syncPicker: boolean): void {
    floorColorRgb = clampColorRgb(rgb);
    if (syncPicker) {
      const hsv = setPaletteSvPickerRgb(floorSvPickerParts, floorColorRgb);
      floorSvPickerCtl.setHsv(hsv, false);
    }
    floorHexLabel.textContent = formatColorRgbHex(floorColorRgb);
  }

  function syncFloorColorRgbUi(rgb: number): void {
    paintFloorColorChrome(rgb, true);
    floorPlacementColorHandler?.(floorColorRgb);
  }

  floorSvPickerCtl = attachPaletteSvPickerHandlers(
    floorSvPickerParts,
    (rgb) => {
      paintFloorColorChrome(rgb, false);
      floorPlacementColorHandler?.(floorColorRgb);
    },
    {
      guard: () => !floorShapeColorRow.hidden,
    }
  );
  paintFloorColorChrome(floorColorRgb, true);

  function syncFloorEyedropperPreviewUi(rgb: number): void {
    setPaletteSvPickerRgb(floorSvPickerParts, rgb);
    floorHexLabel.textContent = formatColorRgbHex(rgb);
  }

  function revertFloorEyedropperPreview(): void {
    paintFloorColorChrome(floorColorRgb, true);
  }

  function syncFloorEyedropperMode(): void {
    const active = floorEyedropperAltHeld || floorEyedropperButtonActive;
    if (active && noWalkFloorBrushActive) {
      noWalkFloorBrushActive = false;
      noWalkFloorBrushHandler?.(false);
      if (roomFloorTool === "noWalk") {
        roomFloorTool = "floor";
        syncBuildDockRoomFloorStripActive();
        syncBuildDockFloorHueRowVisibility();
        syncBuildDockPlaceLabel();
      }
    }
    inspectorPreviewGameRef?.setFloorEyedropperActive(active);
    floorEyedropperBtn.setAttribute(
      "aria-pressed",
      floorEyedropperButtonActive ? "true" : "false"
    );
    floorEyedropperBtn.classList.toggle(
      "hud-build-bottom-dock__floor-eyedropper-btn--active",
      floorEyedropperButtonActive
    );
    if (!active) {
      revertFloorEyedropperPreview();
    }
  }

  function exitFloorEyedropperMode(): void {
    floorEyedropperAltHeld = false;
    floorEyedropperButtonActive = false;
    syncFloorEyedropperMode();
  }

  function syncNoWalkFloorBrushUi(): void {
    noWalkFloorBrushHandler?.(noWalkFloorBrushActive);
  }

  function exitNoWalkFloorBrushMode(): void {
    if (!noWalkFloorBrushActive) return;
    noWalkFloorBrushActive = false;
    syncNoWalkFloorBrushUi();
  }

  function setNoWalkFloorBrushActiveUi(active: boolean): void {
    if (noWalkFloorBrushActive === active) return;
    noWalkFloorBrushActive = active;
    if (active) {
      exitFloorEyedropperMode();
    }
    syncNoWalkFloorBrushUi();
  }

  function onFloorEyedropperSampled(rgb: number): void {
    syncFloorColorRgbUi(rgb);
    if (floorEyedropperButtonActive) {
      floorEyedropperButtonActive = false;
      syncFloorEyedropperMode();
    }
  }

  function floorEyedropperKeyboardAllowed(): boolean {
    if (!inspectorPreviewGameRef?.getFloorExpandMode()) return false;
    if (buildDockFloorBrushSettingRow.hidden) return false;
    const ae = document.activeElement;
    const tag = ae?.tagName ?? "";
    if (
      tag === "INPUT" ||
      tag === "TEXTAREA" ||
      tag === "SELECT" ||
      (ae instanceof HTMLElement && ae.isContentEditable)
    ) {
      return false;
    }
    if (isPaletteHueHexPopoverTyping()) return false;
    return true;
  }

  function onFloorEyedropperKeydown(e: KeyboardEvent): void {
    if (e.key === "Escape" && floorEyedropperButtonActive) {
      floorEyedropperButtonActive = false;
      syncFloorEyedropperMode();
      e.preventDefault();
      return;
    }
    if (e.key !== "Alt" || e.repeat) return;
    if (!floorEyedropperKeyboardAllowed()) return;
    floorEyedropperAltHeld = true;
    syncFloorEyedropperMode();
    e.preventDefault();
  }

  function onFloorEyedropperKeyup(e: KeyboardEvent): void {
    if (e.key !== "Alt") return;
    if (!floorEyedropperAltHeld) return;
    floorEyedropperAltHeld = false;
    syncFloorEyedropperMode();
  }

  window.addEventListener("keydown", onFloorEyedropperKeydown);
  window.addEventListener("keyup", onFloorEyedropperKeyup);
  window.addEventListener("blur", () => {
    if (!floorEyedropperAltHeld) return;
    floorEyedropperAltHeld = false;
    syncFloorEyedropperMode();
  });

  floorEyedropperBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (buildDockFloorBrushSettingRow.hidden) return;
    floorEyedropperButtonActive = !floorEyedropperButtonActive;
    if (floorEyedropperButtonActive) {
      exitNoWalkFloorBrushMode();
      if (roomFloorTool === "noWalk") {
        roomFloorTool = "floor";
        syncBuildDockRoomFloorStripActive();
        syncBuildDockFloorHueRowVisibility();
        syncBuildDockPlaceLabel();
      }
    }
    syncFloorEyedropperMode();
  });

  function bindFloorEyedropperGameHandlers(game: Game | null): void {
    game?.setFloorEyedropperHoverHandler((rgb) => {
      if (rgb === null) {
        revertFloorEyedropperPreview();
      } else {
        syncFloorEyedropperPreviewUi(rgb);
      }
    });
    game?.setFloorEyedropperSampleHandler(onFloorEyedropperSampled);
    if (!game) {
      exitFloorEyedropperMode();
    }
  }

  attachPaletteHueHexTrigger({
    anchor: floorHexLabel,
    getRgb: () => floorColorRgb,
    onRgbPreview: syncFloorColorRgbUi,
    onRgbCommit: syncFloorColorRgbUi,
    guard: () => !floorShapeColorRow.hidden,
    triggerTitle: "Custom floor hex color",
    triggerAriaLabel: "Custom floor hex color",
  });

  function syncFloorBrushSizeUi(size: 1 | 2): void {
    floorBrushSize = size;
    floorBrushSizeSelect.value = String(size);
    floorBrushSizeHandler?.(size);
  }

  floorBrushSizeSelect.addEventListener("change", () => {
    const raw = Number(floorBrushSizeSelect.value);
    syncFloorBrushSizeUi(raw === 2 ? 2 : 1);
  });

  barShapeBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const shape = btn.dataset.shape;
      if (shape === "cube") {
        barHexCb.checked = false;
        barPyramidCb.checked = false;
        barSphereCb.checked = false;
        barRampCb.checked = false;
        barRampDirRow.hidden = true;
        setBuildDockCubeRotPopoverOpen(false);
        syncTileInspectorCubeRotFromSteps(0, 0, 0);
        placementStyleHandler({
          hex: false,
          pyramid: false,
          sphere: false,
          ramp: false,
          cubeRotX: 0,
          cubeRotY: 0,
          cubeRotZ: 0,
        });
      } else if (shape === "hex") {
        barHexCb.checked = true;
        barPyramidCb.checked = false;
        barSphereCb.checked = false;
        barRampCb.checked = false;
        barRampDirRow.hidden = true;
        setBuildDockCubeRotPopoverOpen(false);
        syncTileInspectorCubeRotFromSteps(0, 0, 0);
        placementStyleHandler({
          hex: true,
          pyramid: false,
          sphere: false,
          ramp: false,
          cubeRotX: 0,
          cubeRotY: 0,
          cubeRotZ: 0,
        });
      } else if (shape === "pyramid") {
        barPyramidCb.checked = true;
        barHexCb.checked = false;
        barSphereCb.checked = false;
        barRampCb.checked = false;
        barRampDirRow.hidden = true;
        setBuildDockCubeRotPopoverOpen(false);
        syncTileInspectorCubeRotFromSteps(0, 0, 0);
        placementStyleHandler({
          pyramid: true,
          hex: false,
          sphere: false,
          ramp: false,
          cubeRotX: 0,
          cubeRotY: 0,
          cubeRotZ: 0,
        });
      } else if (shape === "sphere") {
        barSphereCb.checked = true;
        barHexCb.checked = false;
        barPyramidCb.checked = false;
        barRampCb.checked = false;
        barRampDirRow.hidden = true;
        setBuildDockCubeRotPopoverOpen(false);
        syncTileInspectorCubeRotFromSteps(0, 0, 0);
        placementStyleHandler({
          sphere: true,
          hex: false,
          pyramid: false,
          ramp: false,
          cubeRotX: 0,
          cubeRotY: 0,
          cubeRotZ: 0,
        });
      } else if (shape === "ramp") {
        barRampCb.checked = true;
        barHexCb.checked = false;
        barPyramidCb.checked = false;
        barSphereCb.checked = false;
        barRampDirRow.hidden = false;
        setBuildDockCubeRotPopoverOpen(false);
        syncTileInspectorCubeRotFromSteps(0, 0, 0);
        placementStyleHandler({
          ramp: true,
          hex: false,
          pyramid: false,
          sphere: false,
          cubeRotX: 0,
          cubeRotY: 0,
          cubeRotZ: 0,
        });
      }
      syncBarShapeButtons();
    });
  });

  syncBarShapeButtons();
  syncBlockPreviewDockSlots();

  if (barAdvancedToggle) {
    barAdvancedToggle.addEventListener("click", (e) => {
      e.stopPropagation();
      setBarPopoverOpen(barAdvancedPopover.hidden);
    });

    barAdvancedToggle.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !barAdvancedPopover.hidden) {
        e.preventDefault();
        setBarPopoverOpen(false);
      }
    });
  }

  barClaimToggle.addEventListener("click", () => {
    const next = barClaimToggle.getAttribute("aria-pressed") !== "true";
    applyClaimToggleUi(next);
    placementStyleHandler({ claimable: next });
  });

  buildDockClaimToggle.addEventListener("click", () => {
    if (buildDockClaimSelectionApplicable()) {
      const next = !panelClaimable;
      panelClaimable = next;
      panelClaimableActive = next;
      if (next) syncPanelCollisionToggle(false);
      emitPanelProps();
      syncBuildDockClaimToggle();
      return;
    }
    const next = buildDockClaimToggle.getAttribute("aria-pressed") !== "true";
    applyClaimToggleUi(next);
    placementStyleHandler({ claimable: next });
  });

  let fsHandler = (): void => {};
  let reconnectHandler = (): void => {};
  let disconnectExitHandler = (): void => {};
  let returnHomeHandler = (): void => {};
  let finishTutorialHandler = (): void => {};
  let resetTutorialHandler = (): void => {};
  let leaveShaperHandler = (): void => {};
  let portalEnterHandler = (): void => {};
  let lobbyHandler = (): void => {};
  let roomsOpenHandler = (): void => {};
  let profileRoomJoinHandler: (roomId: string) => void = (): void => {};
  let playModeHandler: (mode: "walk" | "build" | "floor") => void = (): void => {};
  let lobbyConfirmEscapeHandler: ((e: KeyboardEvent) => void) | null = null;

  const hideLobbyConfirm = (): void => {
    if (lobbyConfirm.hidden) return;
    lobbyConfirm.hidden = true;
    lobbyConfirm.setAttribute("aria-hidden", "true");
    if (lobbyConfirmEscapeHandler) {
      window.removeEventListener("keydown", lobbyConfirmEscapeHandler);
      lobbyConfirmEscapeHandler = null;
    }
  };

  const openLobbyConfirm = (): void => {
    lobbyConfirm.hidden = false;
    lobbyConfirm.setAttribute("aria-hidden", "false");
    lobbyConfirmEscapeHandler = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        hideLobbyConfirm();
      }
    };
    window.addEventListener("keydown", lobbyConfirmEscapeHandler);
    lobbyConfirmCancel.focus();
  };

  lobbyConfirmBackdrop.addEventListener("click", () => {
    hideLobbyConfirm();
  });
  lobbyConfirmCancel.addEventListener("click", () => {
    hideLobbyConfirm();
  });
  lobbyConfirmOk.addEventListener("click", () => {
    hideLobbyConfirm();
    lobbyHandler();
  });

  fsBtn.addEventListener("click", () => fsHandler());
  disconnectReconnectBtn?.addEventListener("click", () => reconnectHandler());
  disconnectExitBtn?.addEventListener("click", () => disconnectExitHandler());
  returnHomeBtn.addEventListener("click", () => returnHomeHandler());
  loadingReturnHubBtn?.addEventListener("click", () => returnHomeHandler());
  leaveShaperBtn.addEventListener("click", () => leaveShaperHandler());
  portalEnterBtn.addEventListener("click", () => portalEnterHandler());
  teleporterSetBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    e.preventDefault();
    triggerTeleporterDestinationOpen();
  });
  lobbyBtn.addEventListener("click", () => openLobbyConfirm());
  buildToggleBtn.addEventListener("click", () => onBuildToolbarToggle());
  buildQuickBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    onBuildToolbarToggle();
  });

  function onBuildToolbarToggle(): void {
    const editOn = buildToggleBtn.getAttribute("aria-pressed") === "true";
    if (editOn) {
      playModeHandler("walk");
      return;
    }
    const both = roomAllowPlaceBlocks && roomAllowExtraFloor;
    if (both) {
      resetBuildEditScopeToObjects();
      playModeHandler("build");
    } else if (roomAllowPlaceBlocks) {
      resetBuildEditScopeToObjects();
      playModeHandler("build");
    } else {
      resetBuildDockRoomCategoryToFloor();
      setBuildDockRoomBgPopoverOpen(false);
      setBuildDockCubeRotPopoverOpen(false);
      setBuildEditKindOverlayOpen(false);
      playModeHandler("floor");
    }
  }

  function onBuildEditKindChanged(): void {
    if (buildToggleBtn.getAttribute("aria-pressed") !== "true") return;
    const wantRoom = buildEditKindSelect.value === "room";
    if (wantRoom && !roomAllowExtraFloor) return;
    if (!wantRoom && !roomAllowPlaceBlocks) return;
    setBuildDockRoomBgPopoverOpen(false);
    setBuildDockCubeRotPopoverOpen(false);
    setBuildEditKindOverlayOpen(false);
    playModeHandler(wantRoom ? "floor" : "build");
    syncHueDockVisibility();
    syncBlockPreviewDockSlots();
    syncBuildBottomDockVisibility();
  }

  buildEditKindSelect.addEventListener("change", () => {
    syncBuildEditKindTriggerFromSelect();
    onBuildEditKindChanged();
  });

  /** Pixel height of `.hud-top-wrap` (strip + status); drives `--hud-below-top-wrap` so the mode rail meets the chrome. */
  function syncHudBelowTopWrap(): void {
    const h = topWrap.offsetHeight;
    if (h > 0) {
      ui.style.setProperty("--hud-below-top-wrap", `${h}px`);
      letter.style.setProperty("--hud-below-top-wrap", `${h}px`);
    }
  }

  /** Bottom inset for overlays that sit above the chat stack or build dock (achievements rail). */
  function syncHudAboveBottomBand(): void {
    const letterRect = letter.getBoundingClientRect();
    if (letterRect.height <= 0) return;

    let bandTop = letterRect.bottom;
    if (
      ui.classList.contains("hud--build-bottom-dock-visible") &&
      !buildBottomDock.hidden
    ) {
      const dockRect = buildBottomDock.getBoundingClientRect();
      if (dockRect.height > 0) {
        bandTop = dockRect.top;
      }
    } else {
      const stackRect = bottomLeftStack.getBoundingClientRect();
      if (stackRect.height > 0) {
        bandTop = stackRect.top;
      }
    }

    const gapPx = Number.parseFloat(
      getComputedStyle(ui).getPropertyValue("--hud-bottom-band-gap")
    );
    const gap = Number.isFinite(gapPx) ? gapPx : 8;
    const inset = Math.max(0, Math.ceil(letterRect.bottom - bandTop + gap));
    const value = `${inset}px`;
    ui.style.setProperty("--hud-above-bottom-band", value);
    letter.style.setProperty("--hud-above-bottom-band", value);
  }

  /** Give the Player Menu as much of the Bottom Bar as the chat field leaves free. */
  function fitHudBar(): void {
    const width = letter.clientWidth;
    const menu = playerMenu.root;
    if (width <= 0 || menu.offsetWidth <= 0) return;
    let density: PlayerMenuDensity = "compact";
    if (width >= HUD_BAR_COMPACT_BELOW_PX) {
      const free = width - Math.min(HUD_BAR_CHAT_PX, width / 2) - HUD_BAR_GAPS_PX;
      const fits = (["full", "icons"] as const).find((d) => {
        playerMenu.setDensity(d);
        return menu.offsetWidth <= free;
      });
      density = fits ?? "compact";
    }
    playerMenu.setDensity(density);
    letter.classList.toggle("letterbox--bar-compact", density === "compact");
    letter.style.setProperty("--hud-bar-menu-width", `${menu.offsetWidth}px`);
    letter.style.setProperty("--hud-frame-width", `${width}px`);
    letter.classList.toggle(
      "letterbox--bar-wide",
      density !== "compact" && width - menu.offsetWidth >= HUD_BAR_RETURN_LABEL_PX
    );
    letter.style.setProperty("--hud-frame-height", `${letter.clientHeight}px`);
  }

  function syncHudLayoutInsets(): void {
    syncHudBelowTopWrap();
    fitHudBar();
    syncHudAboveBottomBand();
  }

  function mountPayPreviewSatellite(mode: MobilePlayLayoutMode): void {
    if (mode === "landscape" && payRightRail) {
      if (buildBottomDockPreviewSatellite.parentElement !== payRightRail) {
        payRightRail.appendChild(buildBottomDockPreviewSatellite);
      }
      return;
    }
    if (buildBottomDockPreviewSatellite.parentElement !== buildBottomDockStack) {
      buildBottomDockStack.insertBefore(
        buildBottomDockPreviewSatellite,
        buildBottomDockPanel
      );
    }
  }

  function mountPayActionChrome(mode: MobilePlayLayoutMode): void {
    if (!mobilePlayHost || !payRightRail) return;

    if (mode === "landscape") {
      payRightRail.hidden = false;
      if (topBar.contains(buildModeStrip)) {
        topBar.removeChild(buildModeStrip);
      }
      if (ui.contains(buildModeStrip)) {
        ui.removeChild(buildModeStrip);
      }
      payRightRail.replaceChildren(buildModeStrip);
      mountPayPreviewSatellite(mode);
      return;
    }

    payRightRail.hidden = true;
    if (payRightRail.contains(buildModeStrip)) {
      payRightRail.removeChild(buildModeStrip);
    }
    if (ui.contains(buildModeStrip)) {
      ui.removeChild(buildModeStrip);
    }
    if (!topBar.contains(buildModeStrip)) {
      topBar.insertBefore(buildModeStrip, topActions);
    }
    mountPayPreviewSatellite(mode);
  }

  /** Portrait Pay: Get a wallet button (guests only) under Return Home. */
  function mountPayPortraitTopChrome(portrait: boolean): void {
    if (!mobilePlayHost) return;

    const toolbarStats: HTMLElement[] = [playerCount, nimBalance, lobbyBtn];
    const roomsSlotBtn = getWalletBtn;

    if (portrait) {
      if (!getWalletBtn.hidden) {
        const roomsAnchor = topBar.contains(buildModeStrip)
          ? buildModeStrip
          : topActions;
        if (roomsSlotBtn.parentElement !== topBar) {
          topBar.insertBefore(roomsSlotBtn, roomsAnchor);
        } else if (roomsSlotBtn.nextElementSibling !== roomsAnchor) {
          topBar.insertBefore(roomsSlotBtn, roomsAnchor);
        }
      }

      let after: HTMLElement = topStripMid;
      for (const el of toolbarStats) {
        if (el.parentElement !== topStripMain) {
          topStripMain.insertBefore(el, after.nextSibling);
        } else {
          topStripMain.insertBefore(el, after.nextSibling);
        }
        after = el;
      }
      return;
    }

    if (roomsSlotBtn.parentElement === topBar || playerCount.parentElement === topStripMain) {
      for (const el of [getWalletBtn, ...toolbarStats, fsBtn]) {
        topToolbar.appendChild(el);
      }
    }
  }

  function syncMobilePlayLayoutMode(): void {
    if (!mobilePlayHost && !isNimiqPayWebViewHost() && !shouldUseMobileBrowserPlay()) {
      return;
    }
    if (!mobilePlayHost && isNimiqPayWebViewHost()) {
      markNimiqPayHostDocument();
    }
    if (!mobilePlayHost && shouldUseMobileBrowserPlay()) {
      markMobileBrowserPlayHostDocument();
    }
    if (!isMobilePlayHostDocument()) return;
    const { width: vw, height: vh } = getMobilePlayViewportSize();
    syncMobileOrientationClasses(vw, vh);
    const next: MobilePlayLayoutMode = isMobilePlayLayoutPortrait(vw, vh)
      ? "portrait"
      : "landscape";
    if (mobilePlayLayoutMode !== next) {
      mobilePlayLayoutMode = next;
      playerMenu.close();
      ui.classList.toggle("hud--mobile-portrait", next === "portrait");
      ui.classList.toggle("hud--mobile-landscape", next === "landscape");
      mountPayActionChrome(next);
    }
    mountPayPortraitTopChrome(next === "portrait");
    const fw = frame.clientWidth || vw;
    const fh = frame.clientHeight || vh;
    if (fw && fh) {
      layoutLetterbox(frame, letter, streamCinemaFillViewport, mobilePlayLayoutMode);
      updateBuildBottomDockInset();
      syncHudLayoutInsets();
    }
  }

  if (mobilePlayHost) {
    syncMobilePlayLayoutMode();
  }

  const ro = new ResizeObserver(() => {
    if (mobilePlayHost) {
      syncMobilePlayLayoutMode();
    } else {
      layoutLetterbox(frame, letter, streamCinemaFillViewport, null);
      syncHudLayoutInsets();
    }
    layoutBarAdvancedPopover();
    layoutObjectPanelSatellites();
  });
  ro.observe(frame);
  ro.observe(topWrap);
  ro.observe(buildModeStrip);
  ro.observe(buildBottomDock);
  ro.observe(bottomLeftStack);
  ro.observe(letter);
  ro.observe(playerMenu.root);

  if (mobilePlayHost) {
    layoutLetterbox(frame, letter, streamCinemaFillViewport, mobilePlayLayoutMode);
  } else {
    layoutLetterbox(frame, letter, streamCinemaFillViewport, null);
  }
  syncHudLayoutInsets();
  requestAnimationFrame(() => {
    syncHudLayoutInsets();
    requestAnimationFrame(() => {
      syncHudLayoutInsets();
    });
  });

  const onMobilePlayViewportChange = mobilePlayHost
    ? (): void => {
        syncMobilePlayLayoutMode();
      }
    : null;
  if (onMobilePlayViewportChange) {
    window.visualViewport?.addEventListener("resize", onMobilePlayViewportChange);
    window.visualViewport?.addEventListener("scroll", onMobilePlayViewportChange);
    document.addEventListener(
      "nspace-pseudo-fullscreen-change",
      onMobilePlayViewportChange
    );
  }

  let panelCollisionToggle: HTMLButtonElement | null = null;
  let panelLockToggle: HTMLButtonElement | null = null;
  let lockOptionBlock: HTMLElement | null = null;
  /** When lock UI is hidden (non-admin), server lock state for emit. */
  let panelLockedState = false;
  let panelHexCb: HTMLInputElement | null = null;
  let panelSphereCb: HTMLInputElement | null = null;
  let panelHeightBtns: HTMLButtonElement[] = [];
  let panelShapeBtns: HTMLButtonElement[] = [];
  let rampDirRow: HTMLElement | null = null;
  let panelRampRotCCW: HTMLButtonElement | null = null;
  let panelRampRotCW: HTMLButtonElement | null = null;
  let panelRampDir = 0;
  let panelGateExitDir = 0;
  let panelGateAdminAddress = "";
  let panelGateAuthorizedAddresses: string[] = [];
  let panelObjectTileX = 0;
  let panelObjectTileY = 0;
  let panelObjectTileZ = 0;
  let panelGateEditBlock: HTMLElement | null = null;
  let panelGateAclBar: HTMLElement | null = null;
  let panelGateAclSummaryEl: HTMLElement | null = null;
  let panelGateAclBtn: HTMLButtonElement | null = null;
  let panelOnEditGateAcl: (() => void) | null = null;
  let panelOnUnlockPadConfigChange:
    | ((cfg: {
        amountLuna: string;
        recipient: string;
        buttonLabel: string;
        proofMode: "optimistic" | "payment_intent";
      }) => void)
    | null = null;
  let panelUnlockPadAmount = "";
  let panelUnlockPadRecipient = "";
  let panelUnlockPadButtonLabel = "";
  let panelUnlockPadProofMode: "optimistic" | "payment_intent" = "payment_intent";
  let panelUnlockPadInstanceId = "";
  let panelUnlockPadEditBlock: HTMLElement | null = null;
  let panelUnlockPadAmountInput: HTMLInputElement | null = null;
  let panelUnlockPadRecipientInput: HTMLInputElement | null = null;
  let panelUnlockPadButtonLabelInput: HTMLInputElement | null = null;
  let panelUnlockPadProofModeSelect: HTMLSelectElement | null = null;
  let panelUnlockPadApplyBtn: HTMLButtonElement | null = null;
  let gateAclBackdrop: HTMLDivElement | null = null;
  let gateAclKeyHandler: ((e: KeyboardEvent) => void) | null = null;
  let panelContextHeightRow: HTMLElement | null = null;
  let panelAdvancedToggle: HTMLButtonElement | null = null;
  let panelSelectedColorRgb = DEFAULT_BLOCK_COLOR_RGB;
  let panelClaimable = false;
  let panelClaimableActive = false;
  let panelLastHueDeg = 0;
  let panelHueRingWrap: HTMLElement | null = null;
  let panelHueRing: HTMLElement | null = null;
  let panelHueCore: HTMLElement | null = null;
  let panelTileInspectorHeightInput: HTMLInputElement | null = null;
  let panelTileInspectorHeightVal: HTMLElement | null = null;
  let panelTileInspectorResetBtn: HTMLButtonElement | null = null;
  let panelPyramidBaseRow: HTMLElement | null = null;
  let panelPyramidBaseInput: HTMLInputElement | null = null;
  let panelPyramidBaseVal: HTMLElement | null = null;
  /** Debounced commit so `change` + `pointerup` + `blur` do not race or duplicate spam. */
  let panelPyramidBaseCommitTimer: ReturnType<typeof setTimeout> | null = null;
  let teleporterPanelCleanup: (() => void) | null = null;
  const TELEPORTER_THIS_ROOM_VALUE = "__THIS_ROOM_PAIR__";
  /** The server does not say which room it is: a private one of somebody else. */
  const TELEPORTER_PRIVATE_ROOM_VALUE = "__PRIVATE_ROOM__";
  type TeleporterRoomPickerRow = {
    id: string;
    displayName: string;
    isPublic: boolean;
    playerCount: number;
    isOfficial: boolean;
    isBuiltin: boolean;
  };
  let panelTeleporterRoomRows: TeleporterRoomPickerRow[] | null = null;
  let panelTeleporterSelectedRoomId: string | null = null;
  let panelTeleporterRoomNameEl: HTMLElement | null = null;
  let panelTeleporterRoomPicker: HTMLElement | null = null;
  let panelTeleporterRoomPickerDocDown: ((ev: MouseEvent) => void) | null =
    null;
  let panelTeleporterRoomPickerKeydown: ((ev: KeyboardEvent) => void) | null =
    null;
  let panelTeleporterDestX = 0;
  let panelTeleporterDestZ = 0;
  let panelTeleporterCurrentRoomId = "";
  let panelTeleporterDraftRoom = "";
  let panelTeleporterSummaryBtn: HTMLButtonElement | null = null;
  let panelTeleporterTileX = 0;
  let panelTeleporterTileZ = 0;
  let panelTeleporterTileY = 0;
  let panelTeleporterCommittedRoom = "";
  let panelTeleporterCommittedX = 0;
  let panelTeleporterCommittedZ = 0;
  let teleporterOpenDestinationPicker: (() => void) | null = null;
  let teleporterSetClickHandler: (() => void) | null = null;
  let teleporterSetLastOpenAt = 0;

  function triggerTeleporterDestinationOpen(): void {
    const opener = teleporterSetClickHandler ?? teleporterOpenDestinationPicker;
    if (!opener) return;
    const now = Date.now();
    if (now - teleporterSetLastOpenAt < 350) return;
    teleporterSetLastOpenAt = now;
    opener();
  }
  let teleporterSummaryClickHandler: (() => void) | null = null;
  let teleporterPanelEnsureRowForId: ((id: string) => void) | null = null;
  let panelTeleporterStatusEl: HTMLElement | null = null;
  let panelTeleporterLeadEl: HTMLElement | null = null;
  let panelTeleporterEditPending = false;
  let panelTeleporterEditBidirectional = false;

  function teleporterDestinationSummaryLabel(): string {
    if (panelTeleporterEditPending) return "Not set";
    const room = panelTeleporterDraftRoom || panelTeleporterCommittedRoom;
    if (!room) return "Not set";
    if (room === TELEPORTER_THIS_ROOM_VALUE) {
      return `→ This room (${panelTeleporterDestX}, ${panelTeleporterDestZ})`;
    }
    if (room === TELEPORTER_PRIVATE_ROOM_VALUE) return `→ ${t("online.private")}`;
    if (normalizeRoomId(room) === HUB_ROOM_ID) return "→ Hub";
    const row = panelTeleporterRoomRows?.find(
      (r) => normalizeRoomId(r.id) === normalizeRoomId(room)
    );
    const name = row?.displayName ?? room;
    return `→ ${name} (${panelTeleporterDestX}, ${panelTeleporterDestZ})`;
  }

  function syncTeleporterDockSummary(): void {
    if (panelTeleporterSummaryBtn) {
      panelTeleporterSummaryBtn.textContent = teleporterDestinationSummaryLabel();
    }
  }

  function syncTeleporterSelectionChrome(
    pending: boolean,
    isBidirectionalPair = false
  ): void {
    panelTeleporterEditPending = pending;
    panelTeleporterEditBidirectional = isBidirectionalPair;
    if (panelTeleporterStatusEl) {
      panelTeleporterStatusEl.textContent = pending ? "Inactive" : "Active";
      panelTeleporterStatusEl.classList.toggle(
        "build-object-panel-context__tp-status--inactive",
        pending
      );
      panelTeleporterStatusEl.classList.toggle(
        "build-object-panel-context__tp-status--active",
        !pending
      );
    }
    if (panelTeleporterLeadEl) {
      panelTeleporterLeadEl.innerHTML = pending
        ? "Tap <strong>Set</strong> on the teleporter or the summary below to choose a destination room and landing tile."
        : isBidirectionalPair
          ? "Tap <strong>Set</strong> to change the linked exit tile in this room."
          : "Tap <strong>Set</strong> to change the destination room or landing tile.";
    }
    syncTeleporterDockSummary();
  }

  function teleporterDraftRoomId(): string {
    return panelTeleporterDraftRoom || panelTeleporterCommittedRoom;
  }

  function syncTeleporterCommittedFromDraft(): void {
    panelTeleporterCommittedRoom = teleporterDraftRoomId();
    panelTeleporterCommittedX = panelTeleporterDestX;
    panelTeleporterCommittedZ = panelTeleporterDestZ;
    syncTeleporterDockSummary();
  }

  function hideGateAclEditor(): void {
    if (gateAclKeyHandler) {
      window.removeEventListener("keydown", gateAclKeyHandler, true);
      gateAclKeyHandler = null;
    }
    gateAclBackdrop?.remove();
    gateAclBackdrop = null;
  }

  function showGateAclEditor(opts: {
    x: number;
    z: number;
    y: number;
    adminAddress: string;
    addresses: string[];
    players: readonly PlayerState[];
    onSave: (addresses: string[]) => void;
  }): void {
    hideGateAclEditor();
    const backdrop = document.createElement("div");
    backdrop.className = "gate-acl-overlay";
    backdrop.setAttribute("role", "presentation");
    const dlg = document.createElement("div");
    dlg.className = "gate-acl-dialog";
    dlg.setAttribute("role", "dialog");
    dlg.setAttribute("aria-modal", "true");
    dlg.setAttribute("aria-labelledby", "gate-acl-title");
    dlg.innerHTML = `
      <div class="gate-acl-dialog__head">
        <h2 class="gate-acl-dialog__title" id="gate-acl-title">Gate access</h2>
        <p class="gate-acl-dialog__coords">Tile (${opts.x}, ${opts.z}, stack ${opts.y})</p>
        <button type="button" class="gate-acl-dialog__close" aria-label="Close">×</button>
      </div>
      <p class="gate-acl-dialog__hint">These wallets can use <strong>Open gate</strong> from the context menu. The owner stays on the list.</p>
      <div class="gate-acl-table-wrap">
        <table class="gate-acl-table" aria-label="Authorized openers">
          <tbody id="gate-acl-tbody"></tbody>
        </table>
      </div>
      <div class="gate-acl-add-row">
        <span class="gate-acl-add-label" id="gate-acl-add-label">Add someone in this room</span>
        <div id="gate-acl-add-picker" class="gate-acl-add-picker" role="list" aria-labelledby="gate-acl-add-label"></div>
      </div>
      <div class="gate-acl-dialog__actions">
        <button type="button" class="gate-acl-btn gate-acl-btn--secondary" id="gate-acl-cancel">Cancel</button>
        <button type="button" class="gate-acl-btn gate-acl-btn--primary" id="gate-acl-save">Save</button>
      </div>`;
    backdrop.appendChild(dlg);
    letter.appendChild(backdrop);
    gateAclBackdrop = backdrop;

    const adminC = normalizeWalletKey(opts.adminAddress);
    let local = [...opts.addresses]
      .map((a) => normalizeWalletKey(String(a)))
      .filter(Boolean);
    local = [...new Set(local)].slice(0, GATE_AUTH_MAX);
    if (!local.includes(adminC)) {
      local = [adminC, ...local.filter((a) => a !== adminC)].slice(0, GATE_AUTH_MAX);
    }

    const tbody = dlg.querySelector("#gate-acl-tbody") as HTMLTableSectionElement;
    const addPicker = dlg.querySelector("#gate-acl-add-picker") as HTMLDivElement;
    const closeBtn = dlg.querySelector(".gate-acl-dialog__close") as HTMLButtonElement;
    const cancelBtn = dlg.querySelector("#gate-acl-cancel") as HTMLButtonElement;
    const saveBtn = dlg.querySelector("#gate-acl-save") as HTMLButtonElement;

    function displayForAddress(addr: string): string {
      const c = normalizeWalletKey(addr);
      const p = opts.players.find((pl) => normalizeWalletKey(pl.address) === c);
      if (p) return p.displayName.trim() || walletDisplayName(p.address);
      return formatWalletAddressGap4(addr);
    }

    async function rebuildAddPickerList(): Promise<void> {
      addPicker.replaceChildren();
      if (local.length >= GATE_AUTH_MAX) {
        const empty = document.createElement("p");
        empty.className = "gate-acl-add-picker-empty";
        empty.textContent = "Maximum authorized wallets reached.";
        addPicker.appendChild(empty);
        return;
      }
      const localSet = new Set(local.map((a) => normalizeWalletKey(a)));
      const available = opts.players.filter((pl) => {
        const c = normalizeWalletKey(pl.address);
        return !localSet.has(c);
      });
      if (available.length === 0) {
        const empty = document.createElement("p");
        empty.className = "gate-acl-add-picker-empty";
        empty.textContent = "No other room players to add.";
        addPicker.appendChild(empty);
        return;
      }
      const { identiconDataUrl } = await import("../game/identiconTexture.js");
      if (!addPicker.isConnected) return;
      for (const pl of available) {
        const c = normalizeWalletKey(pl.address);
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "gate-acl-add-option";
        btn.setAttribute(
          "aria-label",
          `Add ${pl.displayName.trim() || walletDisplayName(pl.address)}`
        );
        const img = document.createElement("img");
        img.className = "gate-acl-add-option-ident";
        img.alt = "";
        img.width = 24;
        img.height = 24;
        void identiconDataUrl(pl.address).then((url) => {
          if (img.isConnected) img.src = url;
        });
        const span = document.createElement("span");
        span.className = "gate-acl-add-option-name";
        span.textContent =
          pl.displayName.trim() || walletDisplayName(pl.address);
        btn.appendChild(img);
        btn.appendChild(span);
        btn.addEventListener("click", () => {
          if (local.some((a) => normalizeWalletKey(a) === c)) return;
          if (local.length >= GATE_AUTH_MAX) return;
          local.push(c);
          void renderRows();
          void rebuildAddPickerList();
        });
        addPicker.appendChild(btn);
      }
    }

    async function renderRows(): Promise<void> {
      tbody.replaceChildren();
      const { identiconDataUrl } = await import("../game/identiconTexture.js");
      for (const addr of local) {
        const tr = document.createElement("tr");
        tr.className = "gate-acl-row";
        const k = normalizeWalletKey(addr);
        const isOwner = k === adminC;
        const tdIcon = document.createElement("td");
        tdIcon.className = "gate-acl-cell gate-acl-cell--icon";
        const img = document.createElement("img");
        img.className = "gate-acl-ident";
        img.alt = "";
        img.width = 28;
        img.height = 28;
        tdIcon.appendChild(img);
        void identiconDataUrl(addr).then((url) => {
          if (img.isConnected) img.src = url;
        });
        const tdMain = document.createElement("td");
        tdMain.className = "gate-acl-cell gate-acl-cell--main";
        const nameDiv = document.createElement("div");
        nameDiv.className = "gate-acl-name";
        nameDiv.textContent = displayForAddress(addr);
        const monoDiv = document.createElement("div");
        monoDiv.className = "gate-acl-mono";
        monoDiv.textContent = formatWalletAddressGap4(addr);
        tdMain.appendChild(nameDiv);
        tdMain.appendChild(monoDiv);
        const rmCell = document.createElement("td");
        rmCell.className = "gate-acl-cell gate-acl-cell--rm";
        if (!isOwner) {
          const rm = document.createElement("button");
          rm.type = "button";
          rm.className = "gate-acl-remove";
          rm.setAttribute(
            "aria-label",
            `Remove ${formatWalletAddressGap4(addr)}`
          );
          rm.title = "Remove access";
          rm.textContent = "×";
          rm.addEventListener("click", () => {
            local = local.filter((a) => normalizeWalletKey(a) !== k);
            void renderRows();
            void rebuildAddPickerList();
          });
          rmCell.appendChild(rm);
        } else {
          const sp = document.createElement("span");
          sp.className = "gate-acl-owner-mark";
          sp.textContent = "Owner";
          rmCell.appendChild(sp);
        }
        tr.appendChild(tdIcon);
        tr.appendChild(tdMain);
        tr.appendChild(rmCell);
        tbody.appendChild(tr);
      }
    }

    const closeAll = (): void => {
      hideGateAclEditor();
    };

    closeBtn.addEventListener("click", closeAll);
    cancelBtn.addEventListener("click", closeAll);
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) closeAll();
    });
    saveBtn.addEventListener("click", () => {
      if (!local.includes(adminC)) return;
      opts.onSave([...local]);
      closeAll();
    });

    gateAclKeyHandler = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeAll();
      }
    };
    window.addEventListener("keydown", gateAclKeyHandler, true);

    void renderRows();
    void rebuildAddPickerList();
  }

  /** Context card + object Advanced popover, anchored above the bottom build dock. */
  function layoutObjectPanelSatellites(): void {
    if (!objectPanel) return;
    const margin = 8;
    const vw = document.documentElement.clientWidth;
    const vh = document.documentElement.clientHeight;
    const minTop = 52;
    const panelBr = objectPanel.getBoundingClientRect();
    const rightPx = Math.max(margin, vw - panelBr.right + margin);

    if (!objectPanelContextPopover.hidden) {
      objectPanelContextPopover.style.right = `${rightPx}px`;
      objectPanelContextPopover.style.left = "auto";
      objectPanelContextPopover.style.top = "auto";
      const letterBr = letter.getBoundingClientRect();
      const dockH =
        !buildBottomDock.hidden && buildBottomDock.isConnected
          ? buildBottomDock.getBoundingClientRect().height
          : 0;
      const bottomPx = Math.max(
        8,
        dockH + 8,
        vh - letterBr.bottom
      );
      objectPanelContextPopover.style.bottom = `${bottomPx}px`;
    }

    if (!objectPanelAdvancedPopover.hidden && panelAdvancedToggle) {
      const panelBr = objectPanel.getBoundingClientRect();
      const w = Math.min(260, Math.max(200, Math.min(panelBr.width + 40, 280)));
      objectPanelAdvancedPopover.style.width = `${w}px`;
      objectPanelAdvancedPopover.style.maxWidth = `${Math.max(120, vw - 16)}px`;
      objectPanelAdvancedPopover.style.right = `${rightPx}px`;
      objectPanelAdvancedPopover.style.left = "auto";
      const advBr = panelAdvancedToggle.getBoundingClientRect();
      /* Prefer opening above the Advanced control (bottom of popover just under toggle top). */
      const gap = margin;
      const bottomFromViewportBottom = vh - advBr.top + gap;
      objectPanelAdvancedPopover.style.bottom = `${bottomFromViewportBottom}px`;
      objectPanelAdvancedPopover.style.top = "auto";
      let pr = objectPanelAdvancedPopover.getBoundingClientRect();
      if (pr.top < minTop) {
        objectPanelAdvancedPopover.style.bottom = "auto";
        let top = advBr.bottom + gap;
        if (!objectPanelContextPopover.hidden) {
          const cbr = objectPanelContextPopover.getBoundingClientRect();
          if (top < cbr.bottom + gap) top = cbr.bottom + gap;
        }
        if (top < minTop) top = minTop;
        objectPanelAdvancedPopover.style.top = `${top}px`;
        pr = objectPanelAdvancedPopover.getBoundingClientRect();
        if (pr.bottom > vh - margin) {
          top = Math.max(minTop, vh - margin - pr.height);
          objectPanelAdvancedPopover.style.top = `${top}px`;
        }
      }
    }
  }

  function layoutObjectPanelAdvancedPopover(): void {
    if (objectPanelAdvancedPopover.hidden) return;
    if (!objectPanel || !panelAdvancedToggle) return;
    layoutObjectPanelSatellites();
  }

  function setPanelAdvancedOpen(open: boolean): void {
    objectPanelAdvancedPopover.hidden = !open;
    if (panelAdvancedToggle) {
      panelAdvancedToggle.setAttribute("aria-expanded", open ? "true" : "false");
      panelAdvancedToggle.classList.toggle(
        "build-object-panel__advanced-toggle--open",
        open
      );
    }
    if (open) {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => layoutObjectPanelAdvancedPopover());
      });
    }
  }

  const closeHudAdvancedPopoversOnOutside = (ev: PointerEvent): void => {
    const t = ev.target as Node;
    if (!barAdvancedPopover.hidden) {
      if (
        buildBlockBar.contains(t) ||
        barAdvancedPopover.contains(t) ||
        buildBottomDock.contains(t) ||
        buildBottomDockPreviewSatellite.contains(t) ||
        hueDock.contains(t) ||
        modeSidebarBuildMount.contains(t)
      ) {
        return;
      }
      setBarPopoverOpen(false);
    }
    if (!objectPanelAdvancedPopover.hidden) {
      if (
        (objectPanel && objectPanel.contains(t)) ||
        objectPanelContextPopover.contains(t) ||
        objectPanelAdvancedPopover.contains(t) ||
        teleporterSetBtn.contains(t)
      ) {
        return;
      }
      setPanelAdvancedOpen(false);
    }
  };
  document.addEventListener("pointerdown", closeHudAdvancedPopoversOnOutside);

  function syncPanelPyramidBaseSliderFromScale(scale: number): void {
    if (panelPyramidBaseInput && panelPyramidBaseVal) {
      const pct = pyramidBasePercentFromScale(scale);
      const stepped = Math.round((pct - 100) / 5) * 5 + 100;
      const v = Math.min(165, Math.max(100, stepped));
      panelPyramidBaseInput.value = String(v);
      panelPyramidBaseVal.textContent = `${v}%`;
      panelPyramidBaseInput.setAttribute("aria-valuetext", `${v}%`);
    }
    syncBarPyramidBaseSliderFromScale(scale);
  }

  function syncPanelPyramidBaseRowVisibility(): void {
    syncBuildDockContextParamVisibility();
  }

  function syncPanelTileHeightLabel(): void {
    if (!panelTileInspectorHeightInput || !panelTileInspectorHeightVal) return;
    const v = Math.min(
      2,
      Math.max(0, Math.floor(Number(panelTileInspectorHeightInput.value)))
    );
    const labelsM = ["0.25 m", "0.5 m", "1.0 m"] as const;
    const labelsShort = ["¼", "Half", "Full"] as const;
    panelTileInspectorHeightVal.textContent = labelsM[v] ?? "1.0 m";
    panelTileInspectorHeightInput.setAttribute(
      "aria-valuetext",
      labelsShort[v] ?? "Full"
    );
  }

  function syncPanelHeightButtons(quarter: boolean, half: boolean): void {
    for (const b of panelHeightBtns) {
      const h = b.dataset.height;
      const on =
        (h === "quarter" && quarter) ||
        (h === "half" && !quarter && half) ||
        (h === "full" && !quarter && !half);
      b.classList.toggle("build-block-bar__height-btn--active", !!on);
      b.setAttribute("aria-checked", on ? "true" : "false");
    }
    if (panelTileInspectorHeightInput) {
      const v = quarter ? 0 : half ? 1 : 2;
      panelTileInspectorHeightInput.value = String(v);
      syncPanelTileHeightLabel();
    }
    syncDockHeightFromQuarterHalf(quarter, half);
  }

  function refreshPanelWireframe(): void {
    const next = buildLivePanelObstacleProps();
    if (next) inspectorPreviewGameRef?.syncInspectorSelectionTilePreview(next);
  }

  function syncPanelShapeButtons(): void {
    if (panelObjectEditGate || panelObjectEditUnlockPad) {
      refreshPanelWireframe();
      return;
    }
    if (
      !panelShapeBtns.length ||
      !panelRampCb ||
      !panelHexCb ||
      !panelPyramidCb ||
      !panelSphereCb
    ) {
      return;
    }
    const ramp = panelRampCb.checked;
    const pyramid = !ramp && panelPyramidCb.checked;
    const sphere = !ramp && panelSphereCb.checked;
    const hex = panelHexCb.checked && !ramp && !pyramid && !sphere;
    const cube = !hex && !ramp && !pyramid && !sphere;
    panelShapeBtns.forEach((b) => {
      const shape = b.dataset.shape;
      const on =
        (shape === "cube" && cube) ||
        (shape === "hex" && hex) ||
        (shape === "pyramid" && pyramid) ||
        (shape === "sphere" && sphere) ||
        (shape === "ramp" && ramp);
      b.classList.toggle("tile-inspector__shape-btn--active", !!on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
    refreshPanelWireframe();
    syncPanelPyramidBaseRowVisibility();
    syncBuildDockTerrainShapeCardHighlights();
  }

  function applyPanelTerrainShape(shape: DockTerrainShapeId): boolean {
    if (
      !panelOnPropsChange ||
      panelObjectEditGate ||
      panelObjectEditUnlockPad ||
      !objectPanel?.querySelector("#tile-inspector-selection") ||
      !panelHexCb ||
      !panelPyramidCb ||
      !panelSphereCb ||
      !panelRampCb
    ) {
      return false;
    }
    if (shape === "cube") {
      panelHexCb.checked = false;
      panelPyramidCb.checked = false;
      panelSphereCb.checked = false;
      panelRampCb.checked = false;
      if (rampDirRow) rampDirRow.hidden = true;
    } else {
      syncTileInspectorCubeRotFromSteps(0, 0, 0);
    }
    if (shape === "hex") {
      panelHexCb.checked = true;
      panelPyramidCb.checked = false;
      panelSphereCb.checked = false;
      panelRampCb.checked = false;
      if (rampDirRow) rampDirRow.hidden = true;
    } else if (shape === "pyramid") {
      panelPyramidCb.checked = true;
      panelHexCb.checked = false;
      panelSphereCb.checked = false;
      panelRampCb.checked = false;
      if (rampDirRow) rampDirRow.hidden = true;
    } else if (shape === "sphere") {
      panelSphereCb.checked = true;
      panelHexCb.checked = false;
      panelPyramidCb.checked = false;
      panelRampCb.checked = false;
      if (rampDirRow) rampDirRow.hidden = true;
    } else if (shape === "ramp") {
      panelRampCb.checked = true;
      panelHexCb.checked = false;
      panelPyramidCb.checked = false;
      panelSphereCb.checked = false;
      if (rampDirRow) rampDirRow.hidden = false;
    }
    syncPanelShapeButtons();
    syncBuildDockTerrainShapeCardHighlights(shape);
    emitPanelProps();
    return true;
  }

  function panelCollisionToggleIconMarkup(passable: boolean): string {
    return passable
      ? nimiqIconUseMarkup("nq-view-off", {
          width: 18,
          height: 18,
          class: "build-object-panel-adv__icon-toggle-svg",
        })
      : nimiqIconUseMarkup("nq-hexagon", {
          width: 18,
          height: 18,
          class: "build-object-panel-adv__icon-toggle-svg",
        });
  }

  function panelLockToggleIconMarkup(locked: boolean): string {
    return locked
      ? nimiqIconUseMarkup("nq-lock-locked", {
          width: 18,
          height: 18,
          class: "build-object-panel-adv__icon-toggle-svg",
        })
      : nimiqIconUseMarkup("nq-lock-unlocked", {
          width: 18,
          height: 18,
          class: "build-object-panel-adv__icon-toggle-svg",
        });
  }

  function syncPanelCollisionToggle(passable: boolean): void {
    if (!panelCollisionToggle) return;
    if (buildDockPassableToggleApplicable()) {
      syncBuildDockWalkThroughBtn(passable);
    }
    panelCollisionToggle.setAttribute("aria-pressed", passable ? "true" : "false");
    panelCollisionToggle.classList.toggle(
      "build-object-panel-adv__icon-toggle--passable",
      passable
    );
    panelCollisionToggle.innerHTML = panelCollisionToggleIconMarkup(passable);
    panelCollisionToggle.title = passable
      ? "Walk-through. Select to make solid with collision."
      : "Solid. Select to make walk-through with no collision.";
    panelCollisionToggle.setAttribute(
      "aria-label",
      passable
        ? "No collision, walk-through. Activate for solid collision."
        : "Solid collision. Activate for walk-through."
    );
  }

  function syncPanelLockToggle(locked: boolean): void {
    if (!panelLockToggle) return;
    panelLockToggle.setAttribute("aria-pressed", locked ? "true" : "false");
    panelLockToggle.classList.toggle(
      "build-object-panel-adv__icon-toggle--locked",
      locked
    );
    panelLockToggle.innerHTML = panelLockToggleIconMarkup(locked);
    panelLockToggle.title = locked
      ? "Locked. Select to unlock."
      : "Unlocked. Select to lock.";
    panelLockToggle.setAttribute(
      "aria-label",
      locked ? "Locked for players. Activate to unlock." : "Unlocked. Activate to lock."
    );
  }

  function getPanelPassable(): boolean {
    return panelCollisionToggle?.getAttribute("aria-pressed") === "true";
  }

  function getPanelLocked(): boolean {
    if (!panelLockToggle || lockOptionBlock?.hidden) return panelLockedState;
    return panelLockToggle.getAttribute("aria-pressed") === "true";
  }

  function gateExitDirFromTile(
    gx: number,
    gz: number,
    gate: { exitX: number; exitZ: number }
  ): number {
    const dx = gate.exitX - gx;
    const dz = gate.exitZ - gz;
    const dirs: [number, number][] = [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ];
    for (let i = 0; i < 4; i++) {
      const d = dirs[i]!;
      if (d[0] === dx && d[1] === dz) return i;
    }
    return 0;
  }

  function emitUnlockPadConfig(): void {
    if (!panelOnUnlockPadConfigChange) return;
    panelOnUnlockPadConfigChange({
      amountLuna: panelUnlockPadAmount.trim(),
      // Empty UI means server default; store uses SYSTEM as the placeholder key.
      recipient: panelUnlockPadRecipient.trim() || "SYSTEM",
      buttonLabel: panelUnlockPadButtonLabel.trim(),
      proofMode: panelUnlockPadProofMode,
    });
  }

  function unlockPadSettingsForcedOptimistic(): boolean {
    return (
      normalizeRoomId(unlockPadSettingsRoomId) ===
      normalizeRoomId(TUTORIAL_ROOM_ID)
    );
  }

  function syncUnlockPadDockSummary(): void {
    if (!buildDockUnlockPadSummaryEl) return;
    const nim =
      formatLunaAsNimLabel(unlockPadDraftAmountLuna) ||
      unlockPadDraftAmountLuna ||
      "?";
    const label = unlockPadDraftButtonLabel.trim() || "Unlock";
    // Keep dock copy short so Edit stays visible beside the color wheel.
    const parts = [`${nim} NIM`, label];
    const proof = unlockPadSettingsForcedOptimistic()
      ? "Optimistic"
      : unlockPadDraftProofMode === "optimistic"
        ? "Optimistic"
        : "Pay intent";
    parts.push(proof);
    buildDockUnlockPadSummaryEl.textContent = parts.join(" · ");
  }

  function applyUnlockPadDraftToPanelState(): void {
    panelUnlockPadAmount = unlockPadDraftAmountLuna;
    panelUnlockPadRecipient = unlockPadDraftRecipient;
    panelUnlockPadButtonLabel = unlockPadDraftButtonLabel || "Unlock";
    panelUnlockPadProofMode = unlockPadSettingsForcedOptimistic()
      ? "optimistic"
      : unlockPadDraftProofMode;
  }

  function setUnlockPadDraftFromConfig(cfg: {
    amountLuna?: string;
    recipient?: string;
    buttonLabel?: string;
    proofMode?: "optimistic" | "payment_intent";
  }): void {
    if (cfg.amountLuna !== undefined) {
      unlockPadDraftAmountLuna = String(cfg.amountLuna);
    }
    if (cfg.recipient !== undefined) {
      const r = String(cfg.recipient).trim();
      unlockPadDraftRecipient =
        r.toUpperCase() === "SYSTEM" ? "" : r;
    }
    if (cfg.buttonLabel !== undefined) {
      unlockPadDraftButtonLabel = String(cfg.buttonLabel);
    }
    if (cfg.proofMode !== undefined) {
      unlockPadDraftProofMode =
        cfg.proofMode === "optimistic" ? "optimistic" : "payment_intent";
    }
    if (unlockPadSettingsForcedOptimistic()) {
      unlockPadDraftProofMode = "optimistic";
    }
    applyUnlockPadDraftToPanelState();
    syncUnlockPadPanelInputsFromState();
    syncUnlockPadDockSummary();
  }

  function closeUnlockPadSettingsModal(): void {
    unlockPadSettingsOverlay.hidden = true;
    unlockPadSettingsError.hidden = true;
    unlockPadSettingsError.textContent = "";
  }

  function openUnlockPadSettingsModal(): void {
    const forced = unlockPadSettingsForcedOptimistic();
    unlockPadSettingsAmountInput.value =
      formatLunaAsNimLabel(unlockPadDraftAmountLuna) || "1";
    unlockPadSettingsRecipientInput.value = unlockPadDraftRecipient;
    unlockPadSettingsButtonLabelInput.value =
      unlockPadDraftButtonLabel || "Unlock";
    unlockPadSettingsProofModeSelect.value = forced
      ? "optimistic"
      : unlockPadDraftProofMode;
    unlockPadSettingsProofModeSelect.disabled = forced;
    unlockPadSettingsProofModeSelect.hidden = forced;
    unlockPadSettingsProofHint.hidden = !forced;
    const proofLabel = unlockPadSettingsOverlay.querySelector(
      'label[for="unlock-pad-settings-proof-mode"]'
    ) as HTMLElement | null;
    if (proofLabel) proofLabel.hidden = forced;
    unlockPadSettingsError.hidden = true;
    unlockPadSettingsError.textContent = "";
    unlockPadSettingsOverlay.hidden = false;
    requestAnimationFrame(() => unlockPadSettingsAmountInput.focus());
  }

  function saveUnlockPadSettingsModal(): void {
    const luna = nimAmountToLuna(unlockPadSettingsAmountInput.value);
    if (luna === null) {
      unlockPadSettingsError.hidden = false;
      unlockPadSettingsError.textContent =
        "Enter a valid NIM amount greater than zero (e.g. 0.01).";
      unlockPadSettingsAmountInput.focus();
      return;
    }
    const buttonLabel =
      unlockPadSettingsButtonLabelInput.value.trim() || "Unlock";
    const recipient = unlockPadSettingsRecipientInput.value.trim();
    const forced = unlockPadSettingsForcedOptimistic();
    const proofMode: "optimistic" | "payment_intent" = forced
      ? "optimistic"
      : unlockPadSettingsProofModeSelect.value === "optimistic"
        ? "optimistic"
        : "payment_intent";
    unlockPadDraftAmountLuna = luna.toString();
    unlockPadDraftRecipient = recipient;
    unlockPadDraftButtonLabel = buttonLabel.slice(0, 48);
    unlockPadDraftProofMode = proofMode;
    applyUnlockPadDraftToPanelState();
    syncUnlockPadPanelInputsFromState();
    syncUnlockPadDockSummary();
    if (panelObjectEditUnlockPad) {
      emitUnlockPadConfig();
    }
    closeUnlockPadSettingsModal();
  }

  buildDockUnlockPadEditBtn?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    openUnlockPadSettingsModal();
  });
  buildDockUnlockPadSummaryEl?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    openUnlockPadSettingsModal();
  });
  unlockPadSettingsCancelBtn.addEventListener("click", (e) => {
    e.preventDefault();
    closeUnlockPadSettingsModal();
  });
  unlockPadSettingsSaveBtn.addEventListener("click", (e) => {
    e.preventDefault();
    saveUnlockPadSettingsModal();
  });
  unlockPadSettingsOverlay.addEventListener("click", (e) => {
    if (e.target === unlockPadSettingsOverlay) closeUnlockPadSettingsModal();
  });
  unlockPadSettingsOverlay.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      closeUnlockPadSettingsModal();
    }
  });

  function syncUnlockPadPanelInputsFromState(): void {
    if (panelUnlockPadAmountInput) {
      panelUnlockPadAmountInput.value = panelUnlockPadAmount;
    }
    if (panelUnlockPadRecipientInput) {
      panelUnlockPadRecipientInput.value = panelUnlockPadRecipient;
    }
    if (panelUnlockPadButtonLabelInput) {
      panelUnlockPadButtonLabelInput.value = panelUnlockPadButtonLabel;
    }
    if (panelUnlockPadProofModeSelect) {
      panelUnlockPadProofModeSelect.value = panelUnlockPadProofMode;
    }
  }

  function buildLivePanelObstacleProps(): ObstacleProps | null {
    if (
      !panelCollisionToggle ||
      !panelHexCb ||
      !panelPyramidCb ||
      !panelSphereCb ||
      !panelRampCb
    ) {
      return null;
    }
    if (panelObjectEditGate) {
      const dirs: readonly [number, number][] = [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
      ];
      const d = dirs[(panelGateExitDir + 4) % 4]!;
      const ex = panelObjectTileX + d[0];
      const ez = panelObjectTileZ + d[1];
      return {
        passable: false,
        quarter: false,
        half: false,
        hex: false,
        pyramid: false,
        pyramidBaseScale: 1,
        hexRadiusScale: 1,
        sphere: false,
        ramp: false,
        rampDir: 0,
        colorRgb: panelSelectedColorRgb,
        locked: getPanelLocked(),
        gate: {
          adminAddress: panelGateAdminAddress,
          authorizedAddresses: [...panelGateAuthorizedAddresses],
          exitX: ex,
          exitZ: ez,
        },
        gateExitDir: Math.max(0, Math.min(3, Math.floor(panelGateExitDir))),
        editorTileX: panelObjectTileX,
        editorTileY: panelObjectTileY,
        editorTileZ: panelObjectTileZ,
      };
    }
    if (panelObjectEditUnlockPad) {
      return {
        passable: false,
        quarter: false,
        half: false,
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
        colorRgb: panelSelectedColorRgb,
        locked: getPanelLocked(),
        unlockPad: {
          amountLuna: panelUnlockPadAmount,
          recipient: panelUnlockPadRecipient,
          buttonLabel: panelUnlockPadButtonLabel,
          proofMode: panelUnlockPadProofMode,
          instanceId: panelUnlockPadInstanceId,
        },
        editorTileX: panelObjectTileX,
        editorTileY: panelObjectTileY,
        editorTileZ: panelObjectTileZ,
      };
    }
    let quarter = false;
    let half = false;
    const heightInput = buildDockBlockSelectionParamsActive()
      ? tileInspectorHeightInput
      : panelTileInspectorHeightInput ?? tileInspectorHeightInput;
    if (heightInput) {
      const v = Math.min(
        2,
        Math.max(0, Math.floor(Number(heightInput.value)))
      );
      quarter = v <= 0;
      half = v === 1;
    } else if (panelHeightBtns.length > 0) {
      quarter = panelHeightBtns.some(
        (b) =>
          b.dataset.height === "quarter" &&
          b.classList.contains("build-block-bar__height-btn--active")
      );
      const halfMode = panelHeightBtns.some(
        (b) =>
          b.dataset.height === "half" &&
          b.classList.contains("build-block-bar__height-btn--active")
      );
      half = quarter ? false : halfMode;
    } else {
      return null;
    }
    const ramp = panelRampCb.checked;
    const rampDir = Math.max(0, Math.min(3, Math.floor(panelRampDir)));
    const prism = normalizeBlockPrismParts({
      hex: panelHexCb.checked,
      pyramid: panelPyramidCb.checked,
      sphere: panelSphereCb.checked,
      ramp,
    });
    const pyramidBaseInput = buildDockBlockSelectionParamsActive()
      ? tileInspectorPyramidBaseInput
      : panelPyramidBaseInput ?? tileInspectorPyramidBaseInput;
    const pyramidBaseScale = prism.pyramid
      ? clampPyramidBaseScale(
          Number(pyramidBaseInput?.value ?? 100) / 100
        )
      : 1;
    const hexWidthInput = buildDockBlockSelectionParamsActive()
      ? tileInspectorHexWidthInput
      : tileInspectorHexWidthInput;
    const hexRadiusScale = prism.hex
      ? clampHexRadiusScale(Number(hexWidthInput?.value ?? 100) / 100)
      : 1;
    const sphereRadiusScale = prism.sphere
      ? clampSphereRadiusScale(
          Number(tileInspectorSphereSizeInput?.value ?? 100) / 100
        )
      : 1;
    const cubeRot = isPlainCubeTerrain(prism)
      ? normalizeCubeRotation({
          cubeRotX: Number(tileInspectorCubeRotXInput?.value ?? 0),
          cubeRotY: Number(tileInspectorCubeRotYInput?.value ?? 0),
          cubeRotZ: Number(tileInspectorCubeRotZInput?.value ?? 0),
        })
      : { cubeRotX: 0, cubeRotY: 0, cubeRotZ: 0 };
    return {
      passable: getPanelPassable(),
      quarter,
      half,
      hex: prism.hex,
      pyramid: prism.pyramid,
      pyramidBaseScale,
      hexRadiusScale,
      sphere: prism.sphere,
      sphereRadiusScale,
      ramp: prism.ramp,
      rampDir: prism.ramp ? rampDir : 0,
      ...cubeRot,
      colorRgb: panelSelectedColorRgb,
      locked: getPanelLocked(),
      claimable: panelClaimable,
      active: panelClaimableActive,
      editorTileX: panelObjectTileX,
      editorTileY: panelObjectTileY,
      editorTileZ: panelObjectTileZ,
    };
  }

  function emitPanelProps(): void {
    if (!panelOnPropsChange) return;
    const next = buildLivePanelObstacleProps();
    if (!next) return;
    panelOnPropsChange(next);
    inspectorPreviewGameRef?.syncInspectorSelectionTilePreview(next);
    inspectorPreviewGameRef?.refreshGateRepositionPreviewsFromStoredPointer();
    syncBuildDockRotateChrome();
    syncBuildDockPreviewCaption();
  }

  function previewInspectorSelectionFromPanel(): void {
    const next = buildLivePanelObstacleProps();
    if (next) {
      inspectorPreviewGameRef?.syncInspectorSelectionTilePreview(next);
      inspectorPreviewGameRef?.refreshGateRepositionPreviewsFromStoredPointer();
    }
    syncBuildDockPreviewCaption();
  }

  function panelPyramidBaseSliderUiBusy(): boolean {
    const input = buildDockBlockSelectionParamsActive()
      ? tileInspectorPyramidBaseInput
      : panelPyramidBaseInput;
    if (input && document.activeElement === input) return true;
    const dec = buildDockBlockSelectionParamsActive()
      ? tileInspectorPyramidBaseDec
      : null;
    const inc = buildDockBlockSelectionParamsActive()
      ? tileInspectorPyramidBaseInc
      : null;
    return Boolean(dec?.matches(":active") || inc?.matches(":active"));
  }

  /** While ± is held on dock prism size rows, ignore stale server echoes. */
  function tileInspectorPrismSizeStepperUiBusy(): boolean {
    return Boolean(
      tileInspectorHexWidthDec?.matches(":active") ||
        tileInspectorHexWidthInc?.matches(":active") ||
        tileInspectorSphereSizeDec?.matches(":active") ||
        tileInspectorSphereSizeInc?.matches(":active") ||
        tileInspectorCubeRotXDec?.matches(":active") ||
        tileInspectorCubeRotXInc?.matches(":active") ||
        tileInspectorCubeRotYDec?.matches(":active") ||
        tileInspectorCubeRotYInc?.matches(":active") ||
        tileInspectorCubeRotZDec?.matches(":active") ||
        tileInspectorCubeRotZInc?.matches(":active")
    );
  }

  function schedulePanelPyramidBaseCommit(): void {
    if (panelPyramidBaseCommitTimer !== null) {
      clearTimeout(panelPyramidBaseCommitTimer);
    }
    panelPyramidBaseCommitTimer = setTimeout(() => {
      panelPyramidBaseCommitTimer = null;
      emitPanelProps();
    }, 50);
  }

  objectPanelAdvancedPopover.addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement).closest(
      ".tile-inspector__shape-btn"
    ) as HTMLButtonElement | null;
    if (!btn || !objectPanelAdvancedPopover.contains(btn)) return;
    const shape = btn.dataset.shape as DockTerrainShapeId | undefined;
    if (
      !shape ||
      (shape !== "cube" &&
        shape !== "hex" &&
        shape !== "pyramid" &&
        shape !== "sphere" &&
        shape !== "ramp")
    ) {
      return;
    }
    applyPanelTerrainShape(shape);
  });

  function previewPanelColorRgb(rgb: number): void {
    if (!panelHueRing || !panelHueCore) return;
    panelSelectedColorRgb = clampColorRgb(rgb);
    panelLastHueDeg = blockColorRgbToHueDeg(panelSelectedColorRgb);
    panelHueRing.setAttribute("aria-valuenow", String(panelLastHueDeg));
    panelHueCore.style.background = cssHex(panelSelectedColorRgb);
    const next = buildLivePanelObstacleProps();
    if (next) {
      inspectorPreviewGameRef?.syncInspectorSelectionTilePreview(next);
      inspectorPreviewGameRef?.refreshGateRepositionPreviewsFromStoredPointer();
    }
  }

  function applyPanelColorRgb(rgb: number): void {
    previewPanelColorRgb(rgb);
    emitPanelProps();
  }

  function applyPanelHueDegrees(hueDeg: number): void {
    const h = ((hueDeg % 360) + 360) % 360;
    panelLastHueDeg = Math.round(h);
    applyPanelColorRgb(hueDegToBlockColorRgb(h));
  }

  function syncPanelHueVisualFromColorRgb(colorRgb: number): void {
    if (!panelHueRing || !panelHueCore) return;
    panelSelectedColorRgb = clampColorRgb(colorRgb);
    panelLastHueDeg = blockColorRgbToHueDeg(panelSelectedColorRgb);
    panelHueRing.setAttribute("aria-valuenow", String(panelLastHueDeg));
    panelHueCore.style.background = cssHex(panelSelectedColorRgb);
  }

  function hideObjectEditPanel(): void {
    closePaletteHueHexPopover();
    teleporterSelectionDockActive = false;
    syncTeleporterDockSectionVisibility();
    hideGateAclEditor();
    inspectorPreviewGameRef?.bindInspectorTilePreviewCanvas("selection", null);
    inspectorPreviewGameRef?.syncInspectorSelectionTeleporterPreview(null);
    inspectorPreviewGameRef?.syncInspectorSelectionBillboardPreview(null);
    inspectorPreviewGameRef?.syncInspectorSelectionAttentionMarkerPreview(null);
    inspectorPreviewGameRef?.syncInspectorSelectionTilePreview(null);
    inspectorPreviewGameRef?.setTeleporterDestinationDraftHighlight(null);
    if (panelPyramidBaseCommitTimer !== null) {
      clearTimeout(panelPyramidBaseCommitTimer);
      panelPyramidBaseCommitTimer = null;
      if (panelOnPropsChange && (panelPyramidBaseInput || tileInspectorPyramidBaseInput)) {
        emitPanelProps();
      }
    }
    setPanelAdvancedOpen(false);
    objectPanelAdvancedPopover.replaceChildren();
    objectPanelAdvancedPopover.hidden = true;
    objectPanelContextPopover.hidden = true;
    objectPanelContextPopover.replaceChildren();
    objectPanelContextPopover.classList.remove(
      "build-object-panel-context--teleporter",
      "build-object-panel-context--billboard",
      "build-object-panel-context--billboard-readonly"
    );
    teleporterPanelCleanup?.();
    teleporterPanelCleanup = null;
    panelTeleporterRoomRows = null;
    panelTeleporterSelectedRoomId = null;
    panelTeleporterRoomNameEl = null;
    panelTeleporterRoomPicker = null;
    panelTeleporterRoomPickerDocDown = null;
    panelTeleporterRoomPickerKeydown = null;
    panelTeleporterSummaryBtn = null;
    panelTeleporterTileX = 0;
    panelTeleporterTileZ = 0;
    panelTeleporterTileY = 0;
    panelTeleporterDraftRoom = "";
    panelTeleporterCurrentRoomId = "";
    panelTeleporterCommittedRoom = "";
    panelTeleporterCommittedX = 0;
    panelTeleporterCommittedZ = 0;
    panelTeleporterDestX = 0;
    panelTeleporterDestZ = 0;
    teleporterOpenDestinationPicker = null;
    teleporterSetClickHandler = null;
    teleporterPanelEnsureRowForId = null;
    panelTeleporterStatusEl = null;
    panelTeleporterLeadEl = null;
    panelTeleporterEditPending = false;
    panelTeleporterEditBidirectional = false;
    if (objectPanel) {
      objectPanel.remove();
      objectPanel = null;
    }
    if (panelShapeColorRow) {
      panelShapeColorRow.remove();
      panelShapeColorRow = null;
    }
    panelDockHueWrap = null;
    panelTileInspectorHeightInput = null;
    panelTileInspectorHeightVal = null;
    panelTileInspectorResetBtn = null;
    panelPyramidBaseRow = null;
    panelPyramidBaseInput = null;
    panelPyramidBaseVal = null;
    syncHueDockVisibility();
    syncModeSidebarBodyInteractive();
    panelCollisionToggle = null;
    panelLockToggle = null;
    lockOptionBlock = null;
    panelHexCb = null;
    panelPyramidCb = null;
    panelSphereCb = null;
    panelRampCb = null;
    panelHeightBtns = [];
    panelShapeBtns = [];
    rampDirRow = null;
    panelRampRotCCW = null;
    panelRampRotCW = null;
    panelObjectEditGate = false;
    panelObjectEditUnlockPad = false;
    panelObjectEditAttentionMarker = false;
    panelGateEditBlock = null;
    panelGateAclBar = null;
    panelGateAclSummaryEl = null;
    panelGateAclBtn = null;
    panelOnEditGateAcl = null;
    panelOnUnlockPadConfigChange = null;
    panelUnlockPadEditBlock = null;
    panelUnlockPadAmountInput = null;
    panelUnlockPadRecipientInput = null;
    panelUnlockPadButtonLabelInput = null;
    panelUnlockPadProofModeSelect = null;
    panelUnlockPadApplyBtn = null;
    billboardSelectionEditHandler = null;
    billboardSelectionMoveHandler = null;
    billboardSelectionRotateHandler = null;
    syncBuildDockContextParams();
    panelContextHeightRow = null;
    panelAdvancedToggle = null;
    panelHueRingWrap = null;
    panelHueRing = null;
    panelHueCore = null;
    panelOnPropsChange = null;
    panelLockedState = false;
    panelClaimable = false;
    panelClaimableActive = false;
    syncBlockPreviewDockSlots();
    syncBuildDockSelectionChrome();
  }

  function bindTileInspectorPreviewGame(game: Game | null): void {
    dockThumbGlBindGen += 1;
    const prev = inspectorPreviewGameRef;
    inspectorPreviewGameRef = game;
    bindFloorEyedropperGameHandlers(game);
    const unbindDock = (g: Game): void => {
      g.clearDockStripThumbnailCache();
      g.setFloorEyedropperHoverHandler(null);
      g.setFloorEyedropperSampleHandler(null);
      g.setFloorEyedropperActive(false);
    };
    if (prev && prev !== game) {
      prev.bindInspectorTilePreviewCanvas("placement", null);
      prev.bindInspectorTilePreviewCanvas("selection", null);
      unbindDock(prev);
    }
    if (game) {
      const placementCanvas = hueDockBlockPreview.querySelector(
        "#tile-inspector-preview-canvas"
      ) as HTMLCanvasElement | null;
      game.bindInspectorTilePreviewCanvas("placement", placementCanvas);
      syncPlacementInspectorPreviewGame();
      syncBuildDockToolStrip();
      /* Spread out: baked together they hold up entering the first room. */
      runJobsWhenIdle(
        game.dockStripThumbnailJobs(),
        () => inspectorPreviewGameRef === game
      );
    } else if (prev) {
      prev.bindInspectorTilePreviewCanvas("placement", null);
      prev.bindInspectorTilePreviewCanvas("selection", null);
      unbindDock(prev);
    }
  }

  const lastSystemChatAtByText = new Map<string, number>();

  let restartBannerTick: ReturnType<typeof setInterval> | null = null;
  let restartPendingEndMono = 0;
  let restartPendingLastSeq = 0;
  let restartDisconnectExpectActive = false;

  function stopRestartBannerTick(): void {
    if (restartBannerTick) {
      clearInterval(restartBannerTick);
      restartBannerTick = null;
    }
  }

  function syncRestartBannerVisual(): void {
    const remainSec = Math.max(
      0,
      Math.ceil((restartPendingEndMono - performance.now()) / 1000)
    );
    restartBannerLine.textContent = `Server restart in ${remainSec}s`;
    if (performance.now() >= restartPendingEndMono) {
      stopRestartBannerTick();
      restartBanner.hidden = true;
      syncHudLayoutInsets();
    }
  }

  function obstacleHeightMatches(
    a: { quarter: boolean; half: boolean },
    b: { quarter: boolean; half: boolean }
  ): boolean {
    return a.quarter === b.quarter && a.half === b.half;
  }

  function obstaclePyramidBaseMatches(a: number, b: number): boolean {
    return (
      Math.abs(clampPyramidBaseScale(a) - clampPyramidBaseScale(b)) < 0.001
    );
  }

  function obstacleHexWidthMatches(a: number, b: number): boolean {
    return Math.abs(clampHexRadiusScale(a) - clampHexRadiusScale(b)) < 0.001;
  }

  function obstacleSphereSizeMatches(a: number, b: number): boolean {
    return (
      Math.abs(clampSphereRadiusScale(a) - clampSphereRadiusScale(b)) < 0.001
    );
  }

  function applyObjectPanelPropsFromServer(p: ObstacleProps): void {
    if (p.gate) {
      panelClaimable = false;
      panelClaimableActive = false;
      panelObjectEditGate = true;
      panelGateAdminAddress = normalizeWalletKey(p.gate.adminAddress);
      panelGateAuthorizedAddresses = p.gate.authorizedAddresses.map((a) =>
        normalizeWalletKey(String(a))
      );
      if (p.editorTileX !== undefined && p.editorTileZ !== undefined) {
        panelObjectTileX = p.editorTileX;
        panelObjectTileY = p.editorTileY ?? 0;
        panelObjectTileZ = p.editorTileZ;
      }
      panelGateExitDir =
        p.gateExitDir !== undefined && Number.isFinite(p.gateExitDir)
          ? Math.max(0, Math.min(3, Math.floor(p.gateExitDir)))
          : gateExitDirFromTile(panelObjectTileX, panelObjectTileZ, p.gate);
      panelRampDir = Math.max(0, Math.min(3, Math.floor(p.rampDir)));
      panelLockedState = p.locked || false;
      syncPanelLockToggle(panelLockedState);
      panelSelectedColorRgb = resolveBlockColorRgb(p);
      syncPanelHueVisualFromColorRgb(panelSelectedColorRgb);
      if (panelGateAclSummaryEl) {
        const n = panelGateAuthorizedAddresses.length;
        panelGateAclSummaryEl.textContent = `${n} wallet${
          n === 1 ? "" : "s"
        } can open`;
      }
      if (panelGateAclBtn) {
        panelGateAclBtn.disabled = !panelOnEditGateAcl;
        panelGateAclBtn.onclick = panelOnEditGateAcl ?? null;
      }
      if (panelGateEditBlock) panelGateEditBlock.hidden = false;
      if (panelContextHeightRow) panelContextHeightRow.hidden = true;
      const panelAdvShapeSection = objectPanelAdvancedPopover.querySelector(
        "#panel-adv-shape-section"
      ) as HTMLElement | null;
      if (panelAdvShapeSection) panelAdvShapeSection.hidden = true;
      if (panelCollisionToggle) {
        panelCollisionToggle.hidden = true;
        syncPanelCollisionToggle(false);
      }
      if (panelTileInspectorResetBtn) {
        panelTileInspectorResetBtn.hidden = true;
      }
      if (rampDirRow) rampDirRow.hidden = true;
      syncPanelShapeButtons();
      inspectorPreviewGameRef?.syncInspectorSelectionTilePreview(p);
      return;
    }
    if (p.unlockPad) {
      panelClaimable = false;
      panelClaimableActive = false;
      panelObjectEditUnlockPad = true;
      setUnlockPadDraftFromConfig({
        amountLuna: String(p.unlockPad.amountLuna ?? ""),
        recipient: String(p.unlockPad.recipient ?? ""),
        buttonLabel: String(p.unlockPad.buttonLabel ?? ""),
        proofMode:
          p.unlockPad.proofMode === "optimistic"
            ? "optimistic"
            : "payment_intent",
      });
      panelUnlockPadInstanceId = String(p.unlockPad.instanceId ?? "");
      if (p.editorTileX !== undefined && p.editorTileZ !== undefined) {
        panelObjectTileX = p.editorTileX;
        panelObjectTileY = p.editorTileY ?? 0;
        panelObjectTileZ = p.editorTileZ;
      }
      panelRampDir = Math.max(0, Math.min(3, Math.floor(p.rampDir)));
      panelLockedState = p.locked || false;
      syncPanelLockToggle(panelLockedState);
      panelSelectedColorRgb = resolveBlockColorRgb(p);
      syncPanelHueVisualFromColorRgb(panelSelectedColorRgb);
      // Config fields live in the build dock Parameters column.
      if (panelUnlockPadEditBlock) panelUnlockPadEditBlock.hidden = true;
      if (panelGateEditBlock) panelGateEditBlock.hidden = true;
      if (panelGateAclBar) panelGateAclBar.hidden = true;
      if (panelContextHeightRow) panelContextHeightRow.hidden = true;
      const panelAdvShapeSectionUp = objectPanelAdvancedPopover.querySelector(
        "#panel-adv-shape-section"
      ) as HTMLElement | null;
      if (panelAdvShapeSectionUp) panelAdvShapeSectionUp.hidden = true;
      if (panelCollisionToggle) {
        panelCollisionToggle.hidden = true;
        syncPanelCollisionToggle(false);
      }
      if (panelTileInspectorResetBtn) {
        panelTileInspectorResetBtn.hidden = true;
      }
      if (rampDirRow) rampDirRow.hidden = true;
      syncPanelShapeButtons();
      inspectorPreviewGameRef?.syncInspectorSelectionTilePreview(p);
      syncBuildDockContextParams();
      return;
    }
    panelObjectEditGate = false;
    panelObjectEditUnlockPad = false;
    if (panelGateEditBlock) panelGateEditBlock.hidden = true;
    if (panelGateAclBar) panelGateAclBar.hidden = true;
    if (panelUnlockPadEditBlock) panelUnlockPadEditBlock.hidden = true;
    if (panelContextHeightRow) panelContextHeightRow.hidden = false;
    const panelAdvShapeSection = objectPanelAdvancedPopover.querySelector(
      "#panel-adv-shape-section"
    ) as HTMLElement | null;
    if (panelAdvShapeSection) panelAdvShapeSection.hidden = false;
    if (panelCollisionToggle) panelCollisionToggle.hidden = false;
    if (panelTileInspectorResetBtn) panelTileInspectorResetBtn.hidden = false;
    syncPanelCollisionToggle(p.passable);
    panelLockedState = p.locked || false;
    syncPanelLockToggle(panelLockedState);
    const live = buildLivePanelObstacleProps();
    if (!live || obstacleHeightMatches(p, live)) {
      syncPanelHeightButtons(p.quarter, p.quarter ? false : p.half);
    }
    if (panelHexCb) panelHexCb.checked = p.ramp ? false : p.hex;
    if (panelPyramidCb) {
      panelPyramidCb.checked = p.ramp ? false : p.pyramid;
    }
    if (panelSphereCb) {
      panelSphereCb.checked = p.ramp ? false : p.sphere;
    }
    if (panelRampCb) panelRampCb.checked = p.ramp;
    if (!panelPyramidBaseSliderUiBusy()) {
      const serverBase = p.pyramidBaseScale ?? 1;
      if (!live || obstaclePyramidBaseMatches(serverBase, live.pyramidBaseScale)) {
        syncPanelPyramidBaseSliderFromScale(serverBase);
      }
    }
    if (!tileInspectorPrismSizeStepperUiBusy()) {
      const serverHexWidth = p.hexRadiusScale ?? 1;
      if (!live || obstacleHexWidthMatches(serverHexWidth, live.hexRadiusScale)) {
        syncTileInspectorHexWidthSliderFromScale(serverHexWidth);
      }
      const serverSphereSize = p.sphereRadiusScale ?? 1;
      if (
        !live ||
        obstacleSphereSizeMatches(serverSphereSize, live.sphereRadiusScale)
      ) {
        syncTileInspectorSphereSizeSliderFromScale(serverSphereSize);
      }
    }
    panelRampDir = Math.max(0, Math.min(3, Math.floor(p.rampDir)));
    if (!tileInspectorPrismSizeStepperUiBusy()) {
      if (
        isPlainCubeTerrain({
          hex: p.ramp ? false : p.hex,
          pyramid: p.ramp ? false : p.pyramid,
          sphere: p.ramp ? false : p.sphere,
          ramp: p.ramp,
        })
      ) {
        const rot = cubeRotationForPlainCube(
          {
            hex: p.ramp ? false : p.hex,
            pyramid: p.ramp ? false : p.pyramid,
            sphere: p.ramp ? false : p.sphere,
            ramp: p.ramp,
          },
          p
        );
        const liveRot = live
          ? cubeRotationForPlainCube(
              {
                hex: live.ramp ? false : live.hex,
                pyramid: live.ramp ? false : live.pyramid,
                sphere: live.ramp ? false : live.sphere,
                ramp: live.ramp,
              },
              live
            )
          : null;
        if (
          !liveRot ||
          liveRot.cubeRotX !== rot.cubeRotX ||
          liveRot.cubeRotY !== rot.cubeRotY ||
          liveRot.cubeRotZ !== rot.cubeRotZ
        ) {
          syncTileInspectorCubeRotFromSteps(
            rot.cubeRotX,
            rot.cubeRotY,
            rot.cubeRotZ
          );
        }
      } else {
        syncTileInspectorCubeRotFromSteps(0, 0, 0);
      }
    }
    if (rampDirRow) rampDirRow.hidden = !p.ramp;
    syncPanelShapeButtons();
    syncBuildDockContextParams();
    panelSelectedColorRgb = resolveBlockColorRgb(p);
    panelClaimable = Boolean(p.claimable);
    panelClaimableActive = panelClaimable && p.active !== false;
    syncPanelHueVisualFromColorRgb(panelSelectedColorRgb);
    syncBuildDockClaimToggle();
    inspectorPreviewGameRef?.syncInspectorSelectionTilePreview(p);
  }

  return {
    setStatus(s: string, opts?: { sticky?: boolean }) {
      const text = s.trim();
      if (statusTimer) clearTimeout(statusTimer);
      statusTimer = null;
      statusSub.textContent = text;
      statusSub.hidden = !text;
      if (!text || opts?.sticky) return;
      statusTimer = setTimeout(() => {
        statusTimer = null;
        statusSub.hidden = true;
        statusSub.textContent = "";
      }, Math.min(STATUS_MAX_MS, STATUS_BASE_MS + text.length * STATUS_PER_CHAR_MS));
    },
    getStatus(): string {
      return statusSub.textContent ?? "";
    },
    setBuildRooms: (entry) => {
      buildRooms = entry;
    },
    setSpaceChat,
    isSpaceChatChosen: () => spaceOpen && activeChatTab !== "world",
    resetRoomChatDom() {
      setSpaceChat(null, true);
      // Whispers are private, cross-room conversations - let them linger through a room
      // change instead of being wiped. Public/room lines and system lines are room-scoped,
      // so clear those; new room backlog appends after the preserved whispers.
      const keptWhispers = Array.from(
        worldChatLog.querySelectorAll(".chat-line--whisper")
      );
      worldChatLog.replaceChildren(...keptWhispers);
      systemChatLog.replaceChildren();
      lastSystemChatAtByText.clear();
    },
    appendChat(
      from: string,
      text: string,
      opts?: {
        fromAddress?: string | null;
        profileIsSelf?: boolean;
        historical?: boolean;
        skipSystemDedup?: boolean;
        cosmeticBubbleClass?: string | null;
        inSpace?: boolean;
      }
    ) {
      const isSystem = from.trim().toLowerCase() === "system";
      if (isSystem && !opts?.skipSystemDedup) {
        const now = Date.now();
        const key = text.trim();
        const lastAt = lastSystemChatAtByText.get(key) ?? 0;
        // Suppress rapid duplicate system messages (e.g. claim retry spam).
        if (now - lastAt < 2500) {
          return;
        }
        lastSystemChatAtByText.set(key, now);
      }
      const line = document.createElement("div");
      line.className = "chat-line";
      if (opts?.cosmeticBubbleClass) {
        line.classList.add(opts.cosmeticBubbleClass);
      }
      if (opts?.historical) {
        line.classList.add("chat-line--historical");
      }
      const prefix = document.createElement("span");
      prefix.className = "chat-line__prefix";
      prefix.textContent = `${from}: `;
      const body = document.createElement("span");
      body.className = "chat-line__body";
      // Render any country flags as images (Windows shows them as "AT" otherwise); the rest
      // stays plain text. The raw text is preserved in the dataset for translation.
      appendTextWithFlags(body, text);
      line.append(prefix, body);
      line.dataset.chatTranslateText = text;
      line.dataset.chatDisplayName = from;
      const addr = opts?.fromAddress
        ? String(opts.fromAddress).replace(/\s+/g, "").trim()
        : "";
      if (addr) {
        line.dataset.chatFromAddress = addr;
      }
      if (opts?.profileIsSelf) {
        line.dataset.chatProfileSelf = "1";
      }
      const tab: ChatTab = isSystem ? "system" : opts?.inSpace ? "space" : "world";
      if (isSystem) {
        systemChatLog.appendChild(line);
        systemChatLog.scrollTop = systemChatLog.scrollHeight;
      } else addTalkLine(tab, line);
      // Room lines were never marked unread; they are once a space's chat covers them.
      if (activeChatTab !== tab && (isSystem || spaceOpen) && !(opts?.historical && !isSystem)) {
        chatTabParts[tab].btn.classList.add("chat-tabs__btn--has-unread");
      }
      // The player did not close the chat, so the button says that somebody wrote.
      if (gameChat.isFolded() && !isSystem && !opts?.historical && !opts?.profileIsSelf) {
        chatRestoreBtn.classList.add("chat-row__restore--has-unread");
      }
      lastChatLineAt = Date.now();
      chatPanel.classList.remove("chat-panel--log-collapsed");
      clearChatLogCollapseTimers();
      armChatLogIdleCollapse();
    },
    appendWhisper(opts) {
      const { direction, partnerAddress, partnerName, text } = opts;
      const compact = String(partnerAddress).replace(/\s+/g, "").trim();
      const name = partnerName.trim() || walletDisplayName(compact);
      // Remember this counterpart so the /w typeahead and /r fallback can reach them.
      recordWhisperPartner(compact, name);
      const line = document.createElement("div");
      line.className = "chat-line chat-line--whisper";
      line.classList.add(
        direction === "in" ? "chat-line--whisper-in" : "chat-line--whisper-out"
      );
      const prefix = document.createElement("span");
      prefix.className = "chat-line__prefix";
      prefix.textContent =
        direction === "in" ? `${name} whispers: ` : `To ${name}: `;
      const body = document.createElement("span");
      body.className = "chat-line__body";
      appendTextWithFlags(body, text);
      line.append(prefix, body);
      line.dataset.chatTranslateText = text;
      line.dataset.chatDisplayName = name;
      if (compact) line.dataset.chatFromAddress = compact;
      // Flags the chat-line context menu so it offers "Reply" and (for received whispers)
      // keeps "Report Message" available.
      line.dataset.chatWhisper = direction;
      addTalkLine(talkTab(), line);
      lastChatLineAt = Date.now();
      chatPanel.classList.remove("chat-panel--log-collapsed");
      clearChatLogCollapseTimers();
      armChatLogIdleCollapse();
      if (direction === "in") notifyWhisperUnread();
    },
    getWhisperTarget: () =>
      whisperTarget ? { ...whisperTarget } : null,
    clearWhisperTarget() {
      applyDestination(null);
    },
    setWhisperRosterProvider(fn) {
      whisperRosterProvider = fn;
    },
    getChatInput: () => chatInput,
    isChatMinimized: () => chatMinimized,
    setChatMinimized(minimized: boolean) {
      setChatMinimizedState(minimized, true);
    },
    makeRoomForGame(on: boolean) {
      ui.classList.toggle("hud--game-on-phone", on);
      if (on) gameChat.start();
      else gameChat.end();
    },
    setChatHiddenForTutorial(hidden: boolean) {
      setChatHiddenForTutorialState(hidden);
    },
    isChatHiddenForTutorial: () => chatHiddenForTutorial,
    onFullscreenToggle(fn: () => void) {
      fsHandler = fn;
    },
    setReturnHomeVisible(visible: boolean, lastRoom = false) {
      returnHomeBtn.hidden = !visible;
      setReturnHomeText(t(lastRoom ? "playerMenu.returnToLastRoom" : "playerMenu.returnToHub"));
      syncMenuReturnHome();
      playerMenu.setReturnToLastRoom(lastRoom);
    },
    setRoomNavLocked(locked: boolean) {
      playerMenu.setRoomNavLocked(locked);
      actionWheelRoomNavLocked = locked;
      if (!actionWheel.hidden) renderActionWheel();
    },
    setPortalEnterVisible(visible: boolean) {
      if (visible) placePortalEnterBtn();
      portalEnterBtn.hidden = !visible;
    },
    setPortalEnterScreenPosition(x: number, y: number) {
      portalEnterX = x;
      portalEnterY = y;
      // It follows the player on every frame; while hidden, only remember where it goes.
      if (!portalEnterBtn.hidden) placePortalEnterBtn();
    },
    setPortalEnterLabel(text: string) {
      // Called every frame: writing even the same text makes the browser restyle the page.
      if (portalEnterBtn.textContent !== text) portalEnterBtn.textContent = text;
    },
    setGameCalls(calls: readonly GameCall[]) {
      gameCallCards.sync(calls);
    },
    onGameCallAction(fn: GameCallHandler | null) {
      gameCallCards.onAction(fn);
    },
    setTeleporterSetVisible(visible: boolean) {
      // Called every frame, see setPortalEnterLabel.
      if (teleporterSetBtn.hidden === visible) teleporterSetBtn.hidden = !visible;
    },
    setTeleporterSetScreenPosition(x: number, y: number) {
      teleporterSetBtn.style.left = `${x}px`;
      teleporterSetBtn.style.top = `${y}px`;
    },
    onTeleporterSetClick(fn: (() => void) | null) {
      teleporterSetClickHandler = fn;
    },
    triggerTeleporterDestinationOpen() {
      triggerTeleporterDestinationOpen();
    },
    getTeleporterConfigureTile() {
      if (!teleporterSelectionDockActive) return null;
      return {
        x: panelTeleporterTileX,
        z: panelTeleporterTileZ,
        y: panelTeleporterTileY,
      };
    },
    onTeleporterDestinationSummaryClick(fn: (() => void) | null) {
      teleporterSummaryClickHandler = fn;
    },
    showActionWheel(
      anchorX: number,
      anchorY: number,
      handlers: {
        onEmote: (emoji: string) => void;
        onJoinFreePlayField: () => void;
        onToggleChallenge?: () => void;
        onOpenPlaySpace?: () => void;
        onOpenRooms?: () => void;
        roomNavLocked?: boolean;
        challengeActive?: boolean;
        challengeAvailable?: boolean;
        directInviteActive?: boolean;
        isGuest?: boolean;
        gamesAvailable?: boolean;
        soccerAvailable?: boolean;
        mosquitoTag?: {
          available: boolean;
          phase: "idle" | "calling" | "countdown" | "playing" | "result";
          isCaller: boolean;
          isJoiner: boolean;
          canStart: boolean;
          onAction: (
            action: "raise" | "cancel" | "join" | "leave" | "start"
          ) => void;
        };
        onArmDeployable?: (cosmeticSku: string) => void;
        communityGames?: readonly { id: string; icon: string; title: string }[];
        onStartGame?: (id: string) => void;
      },
      openedAtFloor: FloorTile | null = null
    ) {
      closeOtherPlayerUiOverlays();
      closeActionWheel();
      playerMenu.close();
      playerMenu.abortLongPressGesture();
      actionWheelOpenedFloor = openedAtFloor;
      actionWheelEmoteHandler = handlers.onEmote;
      actionWheelJoinFieldHandler = handlers.onJoinFreePlayField;
      actionWheelChallengeHandler = handlers.onToggleChallenge ?? null;
      actionWheelOpenPlaySpaceHandler = handlers.onOpenPlaySpace ?? null;
      actionWheelOpenRoomsHandler = handlers.onOpenRooms ?? null;
      actionWheelRoomNavLocked = handlers.roomNavLocked === true;
      actionWheelArmDeployHandler = handlers.onArmDeployable ?? null;
      actionWheelChallengeActive = handlers.challengeActive ?? false;
      actionWheelChallengeAvailable = handlers.challengeAvailable ?? false;
      actionWheelDirectInviteActive = handlers.directInviteActive ?? false;
      actionWheelIsGuest = handlers.isGuest ?? false;
      actionWheelSoccerAvailable = handlers.soccerAvailable ?? false;
      actionWheelMosquitoTag = handlers.mosquitoTag ?? null;
      actionWheelCommunityGames = handlers.communityGames ?? [];
      actionWheelStartGame = handlers.onStartGame ?? null;
      if (handlers.gamesAvailable !== undefined) {
        actionWheelGamesAvailable = handlers.gamesAvailable;
      } else {
        actionWheelGamesAvailable =
          actionWheelSoccerAvailable ||
          actionWheelMosquitoTag?.available === true;
      }
      actionWheelLevel = "root";
      actionWheelNav = [];
      actionWheelEmotePage = 0;
      positionActionWheel(anchorX, anchorY);
      actionWheel.hidden = false;
      syncActionWheelCanvasBlock();
      portalActionWheelOpen();
      positionActionWheel(anchorX, anchorY);
      actionWheelDismissGraceUntil = performance.now() + 500;
      renderActionWheel();
      requestAnimationFrame(() => {
        actionWheel.classList.add("action-wheel--open");
        bindActionWheelOutside();
      });
    },
    hideActionWheel() {
      closeActionWheel();
    },
    setActionWheelAnchor(
      x: number | null,
      y: number | null,
      currentFloor?: FloorTile | null
    ) {
      if (actionWheel.hidden) return;
      if (
        currentFloor &&
        actionWheelOpenedFloor &&
        (currentFloor.x !== actionWheelOpenedFloor.x ||
          currentFloor.y !== actionWheelOpenedFloor.y)
      ) {
        closeActionWheel();
        return;
      }
      if (
        x != null &&
        y != null &&
        Number.isFinite(x) &&
        Number.isFinite(y)
      ) {
        positionActionWheel(x, y);
      }
    },
    isActionWheelOpen() {
      return !actionWheel.hidden;
    },
    showOtherPlayerContextMenu(
      clientX: number,
      clientY: number,
      targets: Array<{
        address: string;
        displayName: string;
        challengeOpen?: boolean;
        tagCallOpen?: boolean;
        targetIsGameAdmin?: boolean;
        targetFrozen?: boolean;
      }>,
      menuOpts?: {
        emoteRowFirst?: boolean;
        onEmote?: () => void;
        onAcceptChallenge?: (address: string) => void;
        onJoinMosquitoTag?: () => void;
        games?: readonly { id: string; icon: string; title: string }[];
        onPlayGame?: (gameId: string, address: string) => void;
        onFreeze?: (address: string, freeze: boolean) => void;
      }
    ) {
      closeActionWheel();
      worldCtx.close();
      closeOtherPlayerProfile();
      if (targets.length === 0) return;
      otherPlayerAcceptChallengeHandler = menuOpts?.onAcceptChallenge ?? null;
      otherPlayerJoinTagHandler = menuOpts?.onJoinMosquitoTag ?? null;
      otherPlayerGames = menuOpts?.games ?? [];
      otherPlayerPlayGameHandler = menuOpts?.onPlayGame ?? null;
      otherPlayerFreezeHandler = menuOpts?.onFreeze ?? null;
      const emoteBlock =
        menuOpts?.emoteRowFirst && typeof menuOpts.onEmote === "function"
          ? { onEmote: menuOpts.onEmote }
          : undefined;
      if (emoteBlock) {
        openOtherPlayerMultiPicker(targets, emoteBlock);
      } else if (targets.length === 1) {
        otherPlayerCtxMulti.replaceChildren();
        otherPlayerCtxMulti.hidden = true;
        otherPlayerCtxSingle.hidden = false;
        const t = targets[0]!;
        setSingleCtxTarget(t.address, t.displayName, t.challengeOpen ?? false, {
          targetIsGameAdmin: t.targetIsGameAdmin,
          targetFrozen: t.targetFrozen,
          tagCallOpen: t.tagCallOpen,
        });
      } else {
        openOtherPlayerMultiPicker(targets);
      }
      const ariaLabel = emoteBlock
        ? "Emote and nearby players"
        : targets.length > 1
          ? "Players here"
          : "Player actions";
      worldCtx.open({
        kind: "owned",
        clientX,
        clientY,
        ariaLabel,
        element: otherPlayerCtx,
        onOwnedClose: resetOtherPlayerContextMenuVisual,
      });
    },
    hideOtherPlayerContextMenu() {
      closeOtherPlayerContextMenu();
    },
    dismissOtherPlayerOverlays() {
      closeOtherPlayerUiOverlays();
    },
    openOwnPlayerProfile() {
      openOwnPlayerProfileFromBar();
    },
    toggleOwnPlayerProfile() {
      toggleOwnPlayerProfileFromBar();
    },
    openAchievementsPanel() {
      achievementPanel.open();
    },
    toggleAchievementsPanel() {
      toggleAchievementsPanelOpen();
    },
    onPlayerMenuLongPress(fn: () => void) {
      playerMenuLongPressHandler = fn;
    },
    showAchievementUnlock,
    setTelescopeUnlocked(unlocked: boolean) {
      telescopeControl.setUnlocked(unlocked);
    },
    onTelescopeHoldStart(fn: () => void) {
      telescopeControl.onHoldStart(fn);
    },
    onTelescopeHoldEnd(fn: () => void) {
      telescopeControl.onHoldEnd(fn);
    },
    setSelfCountry(code: string | null) {
      const next =
        typeof code === "string" && code.trim()
          ? code.trim().toUpperCase()
          : null;
      selfCountryCode = next;
      // If the player's own profile is open, refresh the chip live; the Emote Wheel reads
      // selfCountryCode lazily when it is next built.
      if (!otherPlayerProfile.hidden && profileMessageKindOpen === "self") {
        renderProfileFlag("self", next);
      }
    },
    onReturnHome(fn: () => void) {
      returnHomeHandler = fn;
    },
    onFinishTutorial(fn: () => void) {
      finishTutorialHandler = fn;
    },
    setFinishTutorialVisible(visible: boolean) {
      playerMenu.setFinishTutorialVisible(visible);
    },
    onResetTutorial(fn: () => void) {
      resetTutorialHandler = fn;
    },
    setResetTutorialVisible(visible: boolean) {
      playerMenu.setResetTutorialVisible(visible);
    },
    showBriefToast,
    showDailyEarnRemainingPulse,
    showTutorialCinematic,
    showDailyEarnLimitCinematic,
    setTutorialStepCoach(state: TutorialCoachState | null) {
      if (!state?.visible) {
        tutorialStepCoach.hidden = true;
        tutorialStepCoach.classList.remove("tutorial-step-coach--pulse");
        if (tutorialStepCoachPulseTimer !== null) {
          clearTimeout(tutorialStepCoachPulseTimer);
          tutorialStepCoachPulseTimer = null;
        }
        requestAnimationFrame(() => syncHudBelowTopWrap());
        return;
      }
      tutorialStepCoach.hidden = false;
      tutorialStepCoachHint.innerHTML = formatTutorialCoachHint(state.hint);
      const completed = new Set(state.completed);
      for (const el of tutorialStepCoachSteps) {
        const step = el.dataset.step as TutorialCoachStep | undefined;
        if (!step) continue;
        const isDone = completed.has(step);
        el.classList.toggle("tutorial-step-coach__step--done", isDone);
        el.classList.toggle(
          "tutorial-step-coach__step--current",
          !isDone && step === state.current
        );
      }
      for (const el of tutorialStepCoachConnectors) {
        const after = el.dataset.after as TutorialCoachStep | undefined;
        el.classList.toggle(
          "tutorial-step-coach__connector--filled",
          Boolean(after && completed.has(after))
        );
      }
      requestAnimationFrame(() => syncHudBelowTopWrap());
    },
    pulseTutorialStepCoach(step: TutorialCoachStep) {
      if (tutorialStepCoach.hidden) return;
      for (const el of tutorialStepCoachSteps) {
        el.classList.toggle(
          "tutorial-step-coach__step--pulse",
          el.dataset.step === step
        );
      }
      tutorialStepCoach.classList.add("tutorial-step-coach--pulse");
      if (tutorialStepCoachPulseTimer !== null) {
        clearTimeout(tutorialStepCoachPulseTimer);
      }
      tutorialStepCoachPulseTimer = setTimeout(() => {
        tutorialStepCoach.classList.remove("tutorial-step-coach--pulse");
        for (const el of tutorialStepCoachSteps) {
          el.classList.remove("tutorial-step-coach__step--pulse");
        }
        tutorialStepCoachPulseTimer = null;
      }, 900);
    },
    onLeaveShaper(fn: () => void) {
      leaveShaperHandler = fn;
    },
    setInShaper(inShaper: boolean) {
      leaveShaperBtn.hidden = !inShaper;
      playerMenu.setInShaper(inShaper);
    },
    onPortalEnter(fn: () => void) {
      portalEnterHandler = fn;
    },
    triggerPortalEnter() {
      portalEnterHandler();
    },
    onReturnToLobby(fn: () => void) {
      lobbyHandler = fn;
    },
    setFriendRequests: playerMenu.setFriendRequests,
    setWorldFeatures(features) {
      worldFeatures = features;
      playerMenu.setWorldFeatures(features);
    },
    onWorldPanel(fn) {
      worldPanelHandler = fn;
    },
    onRoomsOpen(fn: () => void) {
      roomsOpenHandler = fn;
    },
    setGuestToolbarMode(isGuest: boolean) {
      getWalletBtn.hidden = !isGuest;
      buildQuickGuestMode = isGuest;
      applyRoomEditCaps();
      playerMenu.setGuestMode(isGuest);
      usableBagGuestMode = isGuest;
      if (isGuest) usableBag.close();
      telescopeControl.setGuestMode(isGuest);
      if (mobilePlayHost) syncMobilePlayLayoutMode();
    },
    onOnlineMenu(handlers) {
      onlineMenuHandlers = handlers;
    },
    setOnlinePlayers(players, visitsLeft) {
      onlineMenu.setPlayers(players, visitsLeft);
    },
    onMembershipOpen(fn) {
      membershipOpenHandler = fn;
    },
    setMembershipVisible(visible) {
      playerMenu.setMembershipVisible(visible);
    },
    onGetWalletOpen(fn: () => void) {
      getWalletOpenHandler = fn;
    },
    onPlayerMenuLogout(fn: () => void) {
      playerMenuLogoutHandler = fn;
    },
    onPlayerMenuLeave(fn: () => void) {
      playerMenuLeaveHandler = fn;
    },
    setPlaySpaceShareVisible(visible: boolean) {
      playSpaceShareBtn.hidden = !visible;
    },
    onPlaySpaceShareOpen(fn: () => void) {
      playSpaceShareHandler = fn;
    },
    onProfileRoomJoin(fn: (roomId: string) => void) {
      profileRoomJoinHandler = fn;
    },
    onPlayModeSelect(fn: (mode: "walk" | "build" | "floor") => void) {
      playModeHandler = fn;
    },
    setRoomBuildPerms(perms) {
      roomPermCourses = perms.courses;
      bhbExperienceBtn.hidden = !perms.courses;
      bhbExperienceLabel.textContent = t("courses.edit.menu");
      bhbExperienceBtn.title = t("courses.edit.menuAbout");
      const changed =
        roomPermNoWalk !== perms.noWalk ||
        roomPermJoinSpawn !== perms.joinSpawn ||
        roomPermRoomSettings !== perms.roomSettings;
      roomPermNoWalk = perms.noWalk;
      roomPermJoinSpawn = perms.joinSpawn;
      roomPermRoomSettings = perms.roomSettings;
      if (!changed) return;
      if (roomFloorTool === "noWalk" && !roomPermNoWalk) {
        roomFloorTool = "floor";
        exitNoWalkFloorBrushMode();
      }
      if (roomFloorTool === "spawn" && !roomPermJoinSpawn) {
        roomFloorTool = "floor";
        clearRoomEntrySpawnPickUi();
      }
      syncBuildDockToolStrip();
    },
    setRoomEditCaps(caps: {
      allowPlaceBlocks: boolean;
      allowExtraFloor: boolean;
    }) {
      roomAllowPlaceBlocks = caps.allowPlaceBlocks;
      roomAllowExtraFloor = caps.allowExtraFloor;
      applyRoomEditCaps();
      syncBuildDockToolStrip();
      syncHueDockVisibility();
      syncBlockPreviewDockSlots();
    },
    setStreamCinemaMode(
      enabled: boolean,
      opts?: { showChat?: boolean; onLayout?: () => void }
    ) {
      streamCinemaFillViewport = enabled;
      ui.classList.toggle("hud--stream-cinema", enabled);
      ui.classList.toggle(
        "hud--stream-cinema-chat",
        enabled && opts?.showChat === true
      );
      layoutLetterbox(
        frame,
        letter,
        streamCinemaFillViewport,
        enabled ? null : mobilePlayLayoutMode
      );
      opts?.onLayout?.();
    },
    setStreamBroadcastOverlay(opts: {
      visible: boolean;
      roomTitle?: string;
      subtitle?: string;
    }) {
      streamBroadcastOverlay.hidden = !opts.visible;
      streamBroadcastOverlay.setAttribute(
        "aria-hidden",
        opts.visible ? "false" : "true"
      );
      if (streamBroadcastRoomEl) {
        const title = opts.roomTitle?.trim();
        if (title) {
          streamBroadcastRoomEl.textContent = title;
          streamBroadcastRoomEl.hidden = false;
        } else {
          streamBroadcastRoomEl.textContent = "";
          streamBroadcastRoomEl.hidden = true;
        }
      }
      if (streamBroadcastSubtitleEl && opts.subtitle !== undefined) {
        const sub = opts.subtitle.trim();
        streamBroadcastSubtitleEl.textContent = sub;
        streamBroadcastSubtitleEl.hidden = sub === "";
      }
    },
    setStreamFollowBar(opts: {
      visible: boolean;
      playerName?: string;
      progress?: number;
    }) {
      streamFollowBar.hidden = !opts.visible;
      streamFollowBar.setAttribute(
        "aria-hidden",
        opts.visible ? "false" : "true"
      );
      if (!opts.visible) return;
      const name = opts.playerName?.trim() || "someone";
      if (streamFollowBarLabel) {
        streamFollowBarLabel.textContent = `Following ${name}`;
      }
      const p = Math.max(0, Math.min(1, opts.progress ?? 1));
      if (streamFollowBarFill) {
        streamFollowBarFill.style.transform = `scaleX(${p})`;
      }
    },
    setRoomBackgroundHuePanelVisible(visible: boolean) {
      roomBgSettingsAllowed = visible;
      roomBgHuePanel.hidden = false;
      syncBuildDockRoomCategoryChrome();
      syncModeSidebarBodyInteractive();
      syncHueDockVisibility();
    },
    setRoomEntrySpawnPanelVisible(visible: boolean) {
      roomEntrySpawnSettingsAllowed = visible;
      // Guest entry UI was removed from Room settings; Floor → SPAWN remains.
      roomEntrySpawnPanel.hidden = true;
      if (!visible && roomFloorTool === "spawn") {
        roomFloorTool = "floor";
        clearRoomEntrySpawnPickUi();
      }
      syncBuildDockRoomCategoryChrome();
      if (buildDockRoomEditActive() && buildDockRoomCategory === "floor") {
        syncBuildDockToolStrip();
      }
      syncModeSidebarBodyInteractive();
      syncHueDockVisibility();
    },
    onRoomEntrySpawnPickState(fn: ((armed: boolean) => void) | null) {
      roomEntrySpawnPickStateHandler = fn;
    },
    onRoomEntrySpawnUseCenter(fn: (() => void) | null) {
      roomEntrySpawnUseCenterHandler = fn;
    },
    onRoomDeployablesAllowedChange(fn: ((allowed: boolean) => void) | null) {
      roomDeployablesChangeHandler = fn;
    },
    setRoomDeployablesAllowedUi(visible: boolean, allowed: boolean) {
      roomDeployablesRow.hidden = !visible;
      roomDeployablesCheckbox.checked = allowed;
    },
    clearRoomEntrySpawnPickUi,
    isRoomEntrySpawnPickArmed(): boolean {
      return roomEntrySpawnPickArmed;
    },
    isDeployableArmed(): boolean {
      return deployableArmSku != null;
    },
    getArmedDeployableSku(): string | null {
      return deployableArmSku;
    },
    usableBag,
    toggleUsableBag(): boolean {
      if (usableBagGuestMode) return false;
      usableBag.toggle();
      return true;
    },
    clearDeployableArm(): void {
      deployableArmSku = null;
    },
    syncRoomBackgroundHueRing(
      hueDeg: number | null,
      neutral: RoomBackgroundNeutral | null
    ) {
      if (roomBgHueDragging) return;
      roomBgActiveNeutral = neutral;
      const ringDeg =
        hueDeg !== null && Number.isFinite(hueDeg)
          ? Math.round(((hueDeg % 360) + 360) % 360)
          : ROOM_BG_HUE_DEFAULT_RING;
      roomBgLastHueDeg = ringDeg;
      roomBgHueRing.setAttribute("aria-valuenow", String(ringDeg));
      const coreBg =
        neutral === "black"
          ? "#070a0f"
          : neutral === "white"
            ? "#d4dce8"
            : neutral === "gray"
              ? "#2a313c"
              : `hsl(${ringDeg} 42% 11%)`;
      roomBgHueCore.style.background = coreBg;
      syncRoomBgDockSwatchFill();
    },
    onRoomBackgroundHueAdjust(handlers: {
      onHueDeg: (deg: number) => void;
      onPointerUp: () => void;
    }) {
      roomBgHueInputHandler = handlers.onHueDeg;
      roomBgHueUpHandler = handlers.onPointerUp;
    },
    onRoomBackgroundNeutralPick(fn: (neutral: RoomBackgroundNeutral) => void) {
      roomBgNeutralPickHandler = fn;
    },
    onRoomBackgroundNeutralPreview(fn: (neutral: RoomBackgroundNeutral) => void) {
      roomBgNeutralPreviewHandler = fn;
    },
    setPlayModeState(mode: "walk" | "build" | "floor") {
      hudPlayMode = mode;
      const editOn = mode === "build" || mode === "floor";
      buildToggleBtn.classList.toggle(
        "hud-mode-sidebar__tab--active-build",
        editOn
      );
      buildToggleBtn.setAttribute("aria-pressed", editOn ? "true" : "false");
      buildQuickBtn.setAttribute("aria-pressed", editOn ? "true" : "false");
      buildQuickBtn.classList.toggle("build-quick-control--active", editOn);
      if (mode === "walk") {
        resetBuildEditScopeToObjects();
      } else if (mode === "floor") {
        buildEditKindSelect.value = "room";
        syncBuildEditKindTriggerFromSelect();
      } else if (mode === "build") {
        buildEditKindSelect.value = "objects";
        syncBuildEditKindTriggerFromSelect();
      }
      const showKindPicker =
        editOn && roomAllowPlaceBlocks && roomAllowExtraFloor;
      buildEditKindWrap.hidden = !showKindPicker;
      buildModeStrip.setAttribute("aria-labelledby", "hud-mode-tab-build");
      syncHueDockVisibility();
    },
    showObjectEditPanel(opts) {
      hideObjectEditPanel();
      if ("teleporterEdit" in opts) {
        const te = opts.teleporterEdit;
        panelOnPropsChange = null;
        objectPanel = document.createElement("div");
        objectPanel.className =
          "build-object-panel build-object-panel--teleporter";
        objectPanel.hidden = true;
        objectPanel.innerHTML = `<div class="build-object-panel__surface" aria-hidden="true"></div>`;
        modeSidebarBuildMount.appendChild(objectPanel);

        objectPanelContextPopover.classList.remove(
          "build-object-panel-context--billboard"
        );
        objectPanelContextPopover.classList.add(
          "build-object-panel-context--teleporter"
        );
        objectPanelContextPopover.innerHTML = `
          <div class="build-object-panel-context__inner build-object-panel-context__inner--teleporter">
            <div class="build-object-panel-context__tp-head">
              <div class="build-object-panel-context__tp-head-main">
                <span class="build-object-panel-context__tp-title">Teleporter</span>
                <span class="build-object-panel-context__tp-status build-object-panel-context__tp-status--inactive">Inactive</span>
                <span class="build-object-panel-context__tp-coords">(${opts.x}, ${opts.z})</span>
              </div>
              <button type="button" class="build-object-panel__dismiss build-object-panel-context__dismiss build-object-panel-context__dismiss--inline" aria-label="Close teleporter editor">${nimiqIconUseMarkup("nq-cross", { width: 13, height: 13, class: "build-object-panel__dismiss-icon" })}</button>
            </div>
            <p class="build-object-panel-context__tp-lead"></p>
            <div class="build-object-panel-context__actions">
              <button type="button" class="build-object-panel__btn build-object-panel__move">Move</button>
              <button type="button" class="build-object-panel__btn build-object-panel__remove">Delete</button>
            </div>
          </div>`;

        const tpRoot = objectPanelContextPopover;
        panelTeleporterStatusEl = tpRoot.querySelector(
          ".build-object-panel-context__tp-status"
        ) as HTMLElement | null;
        panelTeleporterLeadEl = tpRoot.querySelector(
          ".build-object-panel-context__tp-lead"
        ) as HTMLElement | null;
        syncTeleporterSelectionChrome(te.pending, te.isBidirectionalPair);
        panelTeleporterTileX = opts.x;
        panelTeleporterTileZ = opts.z;
        panelTeleporterTileY = te.y;
        panelTeleporterCurrentRoomId = normalizeRoomId(te.currentRoomId);
        panelTeleporterSummaryBtn = teleporterSection?.querySelector(
          "#dock-tp-summary"
        ) as HTMLButtonElement | null;

        const ensureTeleporterRowForId = (destId: string): void => {
          if (!panelTeleporterRoomRows) return;
          const n = normalizeRoomId(destId);
          if (!n) return;
          if (
            panelTeleporterRoomRows.some((r) => normalizeRoomId(r.id) === n)
          ) {
            return;
          }
          panelTeleporterRoomRows.push({
            id: n,
            displayName: n,
            isPublic: true,
            playerCount: 0,
            isOfficial: false,
            isBuiltin: false,
          });
        };

        panelTeleporterRoomRows = te.roomOptions.map((o) => ({ ...o }));
        panelTeleporterSelectedRoomId = normalizeRoomId(te.destRoomId);
        if (panelTeleporterSelectedRoomId) {
          ensureTeleporterRowForId(panelTeleporterSelectedRoomId);
        }
        teleporterPanelEnsureRowForId = ensureTeleporterRowForId;

        panelTeleporterDestX = te.destX;
        panelTeleporterDestZ = te.destZ;
        if (te.pending || te.isBidirectionalPair) {
          panelTeleporterDraftRoom = TELEPORTER_THIS_ROOM_VALUE;
        } else if (panelTeleporterSelectedRoomId) {
          panelTeleporterDraftRoom = panelTeleporterSelectedRoomId;
        } else {
          panelTeleporterDraftRoom = TELEPORTER_PRIVATE_ROOM_VALUE;
        }

        teleporterOpenDestinationPicker = te.onOpenDestinationPicker;
        const openPicker = te.onOpenDestinationPicker;
        teleporterSetClickHandler = () => {
          openPicker();
        };

        panelSelectedColorRgb = clampColorRgb(te.colorRgb);
        panelOnPropsChange = (p) => {
          if (p.colorRgb !== undefined) {
            te.onRecolor?.(p.colorRgb);
          }
        };
        syncTeleporterSelectionHueUi(te.colorRgb);

        const onSummaryClick = (): void => {
          triggerTeleporterDestinationOpen();
        };
        panelTeleporterSummaryBtn?.addEventListener("click", onSummaryClick);

        teleporterPanelCleanup = () => {
          panelTeleporterSummaryBtn?.removeEventListener("click", onSummaryClick);
          teleporterOpenDestinationPicker = null;
        };

        teleporterSelectionDockActive = true;
        syncTeleporterDockSectionVisibility();
        syncTeleporterCommittedFromDraft();
        syncTeleporterDockSummary();

        objectPanelContextPopover.hidden = false;
        objectPanelContextPopover
          .querySelector(".build-object-panel__move")
          ?.addEventListener("click", () => opts.onMove());
        objectPanelContextPopover
          .querySelector(".build-object-panel__remove")
          ?.addEventListener("click", () => opts.onRemove());
        objectPanelContextPopover
          .querySelector(".build-object-panel-context__dismiss")
          ?.addEventListener("click", () => opts.onClose());

        syncBlockPreviewDockSlots();
        inspectorPreviewGameRef?.bindInspectorTilePreviewCanvas(
          "selection",
          hueDockBlockPreview.querySelector(
            "#panel-tile-inspector-preview-canvas"
          ) as HTMLCanvasElement | null
        );
        inspectorPreviewGameRef?.syncInspectorSelectionTilePreview(null);
        inspectorPreviewGameRef?.syncInspectorSelectionTeleporterPreview({
          pending: te.pending,
          tileX: opts.x,
          tileZ: opts.z,
          tileY: te.y,
        });
        syncHueDockVisibility();
        syncBuildDockSelectionChrome();
        requestAnimationFrame(() => {
          layoutObjectPanelSatellites();
          requestAnimationFrame(() => layoutObjectPanelSatellites());
        });
        return;
      }
      if ("billboardSelection" in opts) {
        const bs = opts.billboardSelection;
        panelOnPropsChange = null;
        billboardSelectionEditHandler = (bs.canModify && bs.onEdit) || null;
        billboardSelectionMoveHandler = bs.canModify ? bs.onMove : null;
        billboardSelectionRotateHandler = (bs.canModify && bs.onRotate) || null;
        objectPanel = document.createElement("div");
        objectPanel.className =
          "build-object-panel build-object-panel--teleporter";
        objectPanel.hidden = true;
        objectPanel.innerHTML = `<div class="build-object-panel__surface" aria-hidden="true"></div>`;
        modeSidebarBuildMount.appendChild(objectPanel);

        objectPanelContextPopover.classList.remove(
          "build-object-panel-context--teleporter"
        );
        objectPanelContextPopover.classList.add(
          "build-object-panel-context--billboard"
        );
        objectPanelContextPopover.classList.toggle(
          "build-object-panel-context--billboard-readonly",
          !bs.canModify
        );
        const dismissMarkup = `${nimiqIconUseMarkup("nq-cross", { width: 13, height: 13, class: "build-object-panel__dismiss-icon" })}`;
        objectPanelContextPopover.innerHTML = bs.canModify
          ? `
          <div class="build-object-panel-context__inner">
            <div class="build-object-panel-context__height-row">
              <div class="build-object-panel-context__height-main">
                <span class="build-object-panel-context__title-text">${bs.title ?? "Billboard"}</span>
                <span class="build-object-panel-context__tp-coords">(${opts.x}, ${opts.z})</span>
              </div>
              <button type="button" class="build-object-panel__dismiss build-object-panel-context__dismiss build-object-panel-context__dismiss--inline" aria-label="${bs.title ? "Close" : "Close billboard menu"}">${dismissMarkup}</button>
            </div>
${bs.onEdit ? `            <div class="build-object-panel-context__advanced build-object-panel-context__advanced--row">
              <button type="button" class="build-object-panel__btn build-object-panel-context__edit-billboard nq-button-pill light-blue">Edit</button>
              <button type="button" class="build-object-panel__advanced-toggle build-block-bar__advanced-toggle tile-inspector__advanced-link" hidden disabled aria-hidden="true">Advanced…</button>
            </div>` : ""}
            <div class="build-object-panel-context__actions">
              <button type="button" class="build-object-panel__btn build-object-panel__move nq-button-pill light-blue">Move</button>
              <button type="button" class="build-object-panel__btn build-object-panel__remove nq-button-pill">Delete</button>
            </div>
          </div>`
          : `
          <div class="build-object-panel-context__inner">
            <div class="build-object-panel-context__height-row">
              <div class="build-object-panel-context__height-main">
                <span class="build-object-panel-context__title-text">${bs.title ?? "Billboard"} (${opts.x}, ${opts.z})</span>
              </div>
              <button type="button" class="build-object-panel__dismiss build-object-panel-context__dismiss build-object-panel-context__dismiss--inline" aria-label="Close">${dismissMarkup}</button>
            </div>
          </div>`;
        objectPanelContextPopover.hidden = false;
        if (bs.canModify) {
          objectPanelContextPopover
            .querySelector(".build-object-panel-context__edit-billboard")
            ?.addEventListener("click", () => bs.onEdit?.());
          objectPanelContextPopover
            .querySelector(".build-object-panel__move")
            ?.addEventListener("click", () => bs.onMove());
          objectPanelContextPopover
            .querySelector(".build-object-panel__remove")
            ?.addEventListener("click", () => bs.onRemove());
        }
        objectPanelContextPopover
          .querySelector(".build-object-panel-context__dismiss")
          ?.addEventListener("click", () => bs.onClose());
        syncBlockPreviewDockSlots();
        inspectorPreviewGameRef?.bindInspectorTilePreviewCanvas(
          "selection",
          hueDockBlockPreview.querySelector(
            "#panel-tile-inspector-preview-canvas"
          ) as HTMLCanvasElement | null
        );
        inspectorPreviewGameRef?.syncInspectorSelectionTilePreview(null);
        inspectorPreviewGameRef?.syncInspectorSelectionTeleporterPreview(null);
        inspectorPreviewGameRef?.syncInspectorSelectionBillboardPreview(bs.id);
        syncHueDockVisibility();
        syncBuildDockSelectionChrome();
        syncBuildDockContextParams();
        requestAnimationFrame(() => {
          layoutObjectPanelSatellites();
          requestAnimationFrame(() => layoutObjectPanelSatellites());
        });
        return;
      }
      if ("saleDisplaySelection" in opts) {
        const sd = opts.saleDisplaySelection;
        panelOnPropsChange = null;
        billboardSelectionEditHandler = () => sd.onEdit();
        objectPanel = document.createElement("div");
        objectPanel.className =
          "build-object-panel build-object-panel--teleporter";
        objectPanel.hidden = true;
        objectPanel.innerHTML = `<div class="build-object-panel__surface" aria-hidden="true"></div>`;
        modeSidebarBuildMount.appendChild(objectPanel);

        objectPanelContextPopover.classList.remove(
          "build-object-panel-context--teleporter"
        );
        objectPanelContextPopover.classList.add(
          "build-object-panel-context--billboard"
        );
        objectPanelContextPopover.classList.remove(
          "build-object-panel-context--billboard-readonly"
        );
        const dismissMarkup = `${nimiqIconUseMarkup("nq-cross", { width: 13, height: 13, class: "build-object-panel__dismiss-icon" })}`;
        objectPanelContextPopover.innerHTML = `
          <div class="build-object-panel-context__inner">
            <div class="build-object-panel-context__height-row">
              <div class="build-object-panel-context__height-main">
                <span class="build-object-panel-context__title-text">Sale Display</span>
                <span class="build-object-panel-context__tp-coords">(${opts.x}, ${opts.z})</span>
              </div>
              <button type="button" class="build-object-panel__dismiss build-object-panel-context__dismiss build-object-panel-context__dismiss--inline" aria-label="Close sale display menu">${dismissMarkup}</button>
            </div>
            <div class="build-object-panel-context__advanced build-object-panel-context__advanced--row">
              <button type="button" class="build-object-panel__btn build-object-panel-context__edit-billboard nq-button-pill light-blue">Edit bind</button>
              <button type="button" class="build-object-panel__advanced-toggle build-block-bar__advanced-toggle tile-inspector__advanced-link" hidden disabled aria-hidden="true">Advanced…</button>
            </div>
            <div class="build-object-panel-context__actions">
              <button type="button" class="build-object-panel__btn build-object-panel__move nq-button-pill light-blue">Move</button>
              <button type="button" class="build-object-panel__btn build-object-panel__remove nq-button-pill">Delete</button>
            </div>
          </div>`;
        objectPanelContextPopover.hidden = false;
        objectPanelContextPopover
          .querySelector(".build-object-panel-context__edit-billboard")
          ?.addEventListener("click", () => sd.onEdit());
        objectPanelContextPopover
          .querySelector(".build-object-panel__move")
          ?.addEventListener("click", () => sd.onMove());
        objectPanelContextPopover
          .querySelector(".build-object-panel__remove")
          ?.addEventListener("click", () => sd.onRemove());
        objectPanelContextPopover
          .querySelector(".build-object-panel-context__dismiss")
          ?.addEventListener("click", () => sd.onClose());
        syncBlockPreviewDockSlots();
        inspectorPreviewGameRef?.bindInspectorTilePreviewCanvas(
          "selection",
          hueDockBlockPreview.querySelector(
            "#panel-tile-inspector-preview-canvas"
          ) as HTMLCanvasElement | null
        );
        inspectorPreviewGameRef?.syncInspectorSelectionTilePreview(null);
        inspectorPreviewGameRef?.syncInspectorSelectionTeleporterPreview(null);
        inspectorPreviewGameRef?.syncInspectorSelectionBillboardPreview(null);
        syncHueDockVisibility();
        syncBuildDockSelectionChrome();
        syncBuildDockContextParams();
        requestAnimationFrame(() => {
          layoutObjectPanelSatellites();
          requestAnimationFrame(() => layoutObjectPanelSatellites());
        });
        return;
      }
      if ("attentionMarkerSelection" in opts) {
        const am = opts.attentionMarkerSelection;
        panelOnPropsChange = null;
        billboardSelectionEditHandler = null;
        billboardSelectionMoveHandler = null;
        billboardSelectionRotateHandler = null;
        panelObjectEditAttentionMarker = true;
        attentionMarkerHoverHeight = Math.max(
          0,
          Math.min(3, Math.floor(am.hoverHeight))
        );
        attentionMarkerSizePercent = Math.max(
          20,
          Math.min(100, Math.round(Number(am.sizePercent ?? 100) / 10) * 10)
        );
        applyPlacementColorRgb(am.colorRgb);
        objectPanel = document.createElement("div");
        objectPanel.className =
          "build-object-panel build-object-panel--teleporter";
        objectPanel.hidden = true;
        objectPanel.innerHTML = `<div class="build-object-panel__surface" aria-hidden="true"></div>`;
        modeSidebarBuildMount.appendChild(objectPanel);

        objectPanelContextPopover.classList.remove(
          "build-object-panel-context--teleporter",
          "build-object-panel-context--billboard",
          "build-object-panel-context--billboard-readonly"
        );
        const dismissMarkup = `${nimiqIconUseMarkup("nq-cross", { width: 13, height: 13, class: "build-object-panel__dismiss-icon" })}`;
        objectPanelContextPopover.innerHTML = `
          <div class="build-object-panel-context__inner">
            <div class="build-object-panel-context__height-row">
              <div class="build-object-panel-context__height-main">
                <span class="build-object-panel-context__title-text">Attention Marker</span>
                <span class="build-object-panel-context__tp-coords">(${opts.x}, ${opts.z})</span>
              </div>
              <button type="button" class="build-object-panel__dismiss build-object-panel-context__dismiss build-object-panel-context__dismiss--inline" aria-label="Close attention marker menu">${dismissMarkup}</button>
            </div>
            <div class="build-object-panel-context__actions">
              <button type="button" class="build-object-panel__btn build-object-panel__move nq-button-pill light-blue">Move</button>
              <button type="button" class="build-object-panel__btn build-object-panel__remove nq-button-pill">Delete</button>
            </div>
          </div>`;
        objectPanelContextPopover.hidden = false;
        objectPanelContextPopover
          .querySelector(".build-object-panel__move")
          ?.addEventListener("click", () => am.onMove());
        objectPanelContextPopover
          .querySelector(".build-object-panel__remove")
          ?.addEventListener("click", () => am.onRemove());
        objectPanelContextPopover
          .querySelector(".build-object-panel-context__dismiss")
          ?.addEventListener("click", () => am.onClose());
        syncBlockPreviewDockSlots();
        inspectorPreviewGameRef?.bindInspectorTilePreviewCanvas(
          "selection",
          hueDockBlockPreview.querySelector(
            "#panel-tile-inspector-preview-canvas"
          ) as HTMLCanvasElement | null
        );
        inspectorPreviewGameRef?.syncInspectorSelectionTilePreview(null);
        inspectorPreviewGameRef?.syncInspectorSelectionTeleporterPreview(null);
        inspectorPreviewGameRef?.syncInspectorSelectionBillboardPreview(null);
        inspectorPreviewGameRef?.syncInspectorSelectionAttentionMarkerPreview({
          hoverHeight: am.hoverHeight,
          sizePercent: am.sizePercent,
          colorRgb: am.colorRgb,
        });
        syncHueDockVisibility();
        syncBuildDockSelectionChrome();
        syncBuildDockContextParams();
        requestAnimationFrame(() => {
          layoutObjectPanelSatellites();
          requestAnimationFrame(() => layoutObjectPanelSatellites());
        });
        return;
      }
      billboardSelectionEditHandler = null;
      billboardSelectionMoveHandler = null;
      billboardSelectionRotateHandler = null;
      objectPanelContextPopover.classList.remove(
        "build-object-panel-context--billboard"
      );
      panelOnPropsChange = opts.onPropsChange;
      const gateEdit = opts.gate !== undefined;
      const unlockPadEdit = opts.unlockPad !== undefined;
      panelObjectEditGate = gateEdit;
      panelObjectEditUnlockPad = unlockPadEdit;
      panelObjectEditAttentionMarker = false;
      if (gateEdit) {
        panelGateAdminAddress = normalizeWalletKey(opts.gate!.adminAddress);
        panelGateAuthorizedAddresses = opts.gate!.authorizedAddresses.map((a) =>
          normalizeWalletKey(String(a))
        );
        panelOnEditGateAcl =
          "onEditGateAcl" in opts && typeof opts.onEditGateAcl === "function"
            ? opts.onEditGateAcl
            : null;
        panelObjectTileX = opts.x;
        panelObjectTileZ = opts.z;
        panelObjectTileY = Math.max(
          0,
          Math.min(2, Math.floor(Number(opts.y ?? 0)))
        );
        panelGateExitDir =
          opts.gateExitDir !== undefined && Number.isFinite(opts.gateExitDir)
            ? Math.max(0, Math.min(3, Math.floor(opts.gateExitDir)))
            : gateExitDirFromTile(opts.x, opts.z, opts.gate!);
        panelRampDir = Math.max(0, Math.min(3, Math.floor(opts.rampDir)));
      } else if (unlockPadEdit) {
        panelOnEditGateAcl = null;
        panelOnUnlockPadConfigChange =
          "onUnlockPadConfigChange" in opts &&
          typeof opts.onUnlockPadConfigChange === "function"
            ? opts.onUnlockPadConfigChange
            : null;
        setUnlockPadDraftFromConfig({
          amountLuna: String(opts.unlockPad!.amountLuna ?? ""),
          recipient: String(opts.unlockPad!.recipient ?? ""),
          buttonLabel: String(opts.unlockPad!.buttonLabel ?? "Unlock"),
          proofMode:
            opts.unlockPad!.proofMode === "optimistic"
              ? "optimistic"
              : "payment_intent",
        });
        panelUnlockPadInstanceId = String(opts.unlockPad!.instanceId ?? "");
        panelObjectTileX = opts.x;
        panelObjectTileZ = opts.z;
        panelObjectTileY = Math.max(
          0,
          Math.min(2, Math.floor(Number(opts.y ?? 0)))
        );
        panelRampDir = Math.max(0, Math.min(3, Math.floor(opts.rampDir)));
      } else {
        panelOnEditGateAcl = null;
        panelOnUnlockPadConfigChange = null;
        panelObjectTileX = opts.x;
        panelObjectTileZ = opts.z;
        panelObjectTileY = Math.max(
          0,
          Math.min(2, Math.floor(Number(opts.y ?? 0)))
        );
      }
      const specialBlockEdit = gateEdit || unlockPadEdit;
      panelSelectedColorRgb = resolveBlockColorRgb(opts);
      panelClaimable = Boolean(opts.claimable);
      panelClaimableActive = panelClaimable && opts.active !== false;
      objectPanel = document.createElement("div");
      objectPanel.className =
        "tile-inspector build-object-panel build-object-panel--rail";
      const lockIcon = opts.locked
        ? '<span class="nq-icon nq-lock-locked build-object-panel__lock-icon" title="This object is locked"></span>'
        : "";
      objectPanel.innerHTML = `
        <div class="build-object-panel__surface">
          <div class="tile-inspector" id="tile-inspector-selection">
            <button type="button" class="tile-inspector__reset-btn" id="panel-tile-inspector-reset">Reset to defaults</button>
          </div>
          <input type="checkbox" class="build-object-panel__hex" tabindex="-1" aria-hidden="true" style="position:absolute;width:0;height:0;opacity:0;pointer-events:none" />
          <input type="checkbox" class="build-object-panel__pyramid" tabindex="-1" aria-hidden="true" style="position:absolute;width:0;height:0;opacity:0;pointer-events:none" />
          <input type="checkbox" class="build-object-panel__sphere" tabindex="-1" aria-hidden="true" style="position:absolute;width:0;height:0;opacity:0;pointer-events:none" />
          <input type="checkbox" class="build-object-panel__ramp" tabindex="-1" aria-hidden="true" style="position:absolute;width:0;height:0;opacity:0;pointer-events:none" />
        </div>
      `;
      objectPanelAdvancedPopover.innerHTML = `
        <div class="build-object-panel-advanced__inner">
          <div id="panel-adv-shape-section" class="build-block-bar-advanced__shape-section" role="region" aria-label="Prism shape">
            ${SHAPE_PICKER_BODY_HTML}
          </div>
          <div class="build-block-bar__popover-divider" aria-hidden="true"></div>
          <div class="build-object-panel-adv__icon-toggles" role="toolbar" aria-label="Block options">
            <button type="button" id="panel-adv-collision-toggle" class="build-object-panel-adv__icon-toggle"></button>
            <div class="build-object-panel-adv__lock-wrap" hidden>
              <button type="button" id="panel-adv-lock-toggle" class="build-object-panel-adv__icon-toggle"></button>
            </div>
          </div>
          <div class="build-block-bar__ramp-dir-row build-block-bar__ramp-dir-row--popover" hidden>
            <span class="build-block-bar__ramp-dir-label">Ramp rotation</span>
            <div class="build-block-bar__ramp-dir-controls">
              <button type="button" class="build-block-bar__ramp-rot build-block-bar__ramp-ccw" title="Rotate counter-clockwise" aria-label="Rotate ramp counter-clockwise">↺</button>
              <button type="button" class="build-block-bar__ramp-rot build-block-bar__ramp-cw" title="Rotate clockwise" aria-label="Rotate ramp clockwise">↻</button>
            </div>
          </div>
        </div>
      `;
      objectPanelContextPopover.innerHTML = `
        <div class="build-object-panel-context__inner">
          <div class="build-object-panel-context__height-row">
            <div class="build-object-panel-context__height-main">
              ${lockIcon}
            </div>
            <button type="button" class="build-object-panel__dismiss build-object-panel-context__dismiss build-object-panel-context__dismiss--inline" aria-label="Close block editor">${nimiqIconUseMarkup("nq-cross", { width: 13, height: 13, class: "build-object-panel__dismiss-icon" })}</button>
          </div>
          <div class="build-object-panel-context__gate-edit-block" id="panel-gate-edit-block" hidden>
            <div class="build-object-panel-context__gate-acl-bar" id="panel-gate-acl-bar" hidden>
              <span class="build-object-panel-context__gate-acl-summary" id="panel-gate-acl-summary"></span>
              <button type="button" class="build-object-panel__btn build-object-panel__btn--secondary" id="panel-gate-acl-open">Permissions</button>
            </div>
          </div>
          <div class="build-object-panel-context__unlock-pad-edit-block" id="panel-unlock-pad-edit-block" hidden>
            <label class="build-object-panel-context__unlock-pad-field">
              <span class="build-object-panel-context__unlock-pad-label">Amount (luna)</span>
              <input type="text" id="panel-unlock-pad-amount" class="build-object-panel-context__unlock-pad-input" autocomplete="off" />
            </label>
            <label class="build-object-panel-context__unlock-pad-field">
              <span class="build-object-panel-context__unlock-pad-label">Recipient</span>
              <input type="text" id="panel-unlock-pad-recipient" class="build-object-panel-context__unlock-pad-input" autocomplete="off" />
            </label>
            <label class="build-object-panel-context__unlock-pad-field">
              <span class="build-object-panel-context__unlock-pad-label">Button label</span>
              <input type="text" id="panel-unlock-pad-button-label" class="build-object-panel-context__unlock-pad-input" autocomplete="off" />
            </label>
            <label class="build-object-panel-context__unlock-pad-field">
              <span class="build-object-panel-context__unlock-pad-label">Proof mode</span>
              <select id="panel-unlock-pad-proof-mode" class="build-object-panel-context__unlock-pad-select">
                <option value="payment_intent">Payment intent</option>
                <option value="optimistic">Optimistic</option>
              </select>
            </label>
            <button type="button" class="build-object-panel__btn build-object-panel__btn--secondary" id="panel-unlock-pad-apply">Apply</button>
          </div>
          <div class="build-object-panel-context__advanced build-object-panel-context__advanced--row">
            <button type="button" class="build-object-panel__advanced-toggle build-block-bar__advanced-toggle tile-inspector__advanced-link" aria-expanded="false" aria-controls="build-object-panel-advanced">Advanced…</button>
          </div>
          <div class="build-object-panel-context__actions">
            <button type="button" class="build-object-panel__btn build-object-panel__move">Move</button>
            <button type="button" class="build-object-panel__btn build-object-panel__remove">Delete</button>
          </div>
        </div>`;
      objectPanelContextPopover.hidden = false;
      modeSidebarBuildMount.appendChild(objectPanel);
      if (panelShapeColorRow) {
        panelShapeColorRow.remove();
        panelShapeColorRow = null;
      }
      panelDockHueWrap = null;
      panelShapeColorRow = document.createElement("div");
      panelShapeColorRow.className =
        "hud-mode-sidebar__shape-color-row hud-mode-sidebar__shape-color-row--selection hud-mode-sidebar__shape-color-row--hue-only";
      const panelHueRingParts = createPaletteHueRing({
        ariaLabel: "Block color",
        title: gateEdit
          ? "Gate color. Drag the ring for hue. Click the center for a custom hex code."
          : unlockPadEdit
            ? "Unlock Pad color. Drag the ring for hue. Click the center for a custom hex code."
            : "Drag the ring for hue. Click the center for a custom hex code.",
      });
      panelDockHueWrap = panelHueRingParts.wrap;
      panelShapeColorRow.appendChild(panelDockHueWrap);
      hueDock.insertBefore(panelShapeColorRow, hueDockPanelShapeInsertRef());
      syncBlockPreviewDockSlots();
      inspectorPreviewGameRef?.bindInspectorTilePreviewCanvas(
        "selection",
        hueDockBlockPreview.querySelector(
          "#panel-tile-inspector-preview-canvas"
        ) as HTMLCanvasElement | null
      );
      syncHueDockVisibility();
      const panelAdvShapeSection = objectPanelAdvancedPopover.querySelector(
        "#panel-adv-shape-section"
      ) as HTMLElement | null;
      if (panelAdvShapeSection) {
        panelAdvShapeSection.hidden = specialBlockEdit;
      }
      panelCollisionToggle = objectPanelAdvancedPopover.querySelector(
        "#panel-adv-collision-toggle"
      ) as HTMLButtonElement;
      panelLockToggle = objectPanelAdvancedPopover.querySelector(
        "#panel-adv-lock-toggle"
      ) as HTMLButtonElement;
      lockOptionBlock = objectPanelAdvancedPopover.querySelector(
        ".build-object-panel-adv__lock-wrap"
      ) as HTMLElement | null;
      rampDirRow = objectPanelAdvancedPopover.querySelector(
        ".build-block-bar__ramp-dir-row"
      ) as HTMLElement;
      panelRampRotCCW = objectPanelAdvancedPopover.querySelector(
        ".build-block-bar__ramp-ccw"
      ) as HTMLButtonElement;
      panelRampRotCW = objectPanelAdvancedPopover.querySelector(
        ".build-block-bar__ramp-cw"
      ) as HTMLButtonElement;
      panelRampDir = Math.max(0, Math.min(3, Math.floor(opts.rampDir)));
      {
        const prism = normalizeBlockPrismParts({
          hex: opts.ramp ? false : opts.hex,
          pyramid: opts.ramp ? false : opts.pyramid,
          sphere: opts.ramp ? false : opts.sphere,
          ramp: opts.ramp,
        });
        if (isPlainCubeTerrain(prism)) {
          const rot = cubeRotationForPlainCube(prism, opts);
          syncTileInspectorCubeRotFromSteps(
            rot.cubeRotX,
            rot.cubeRotY,
            rot.cubeRotZ
          );
        } else {
          syncTileInspectorCubeRotFromSteps(0, 0, 0);
        }
      }
      panelContextHeightRow = objectPanelContextPopover.querySelector(
        ".build-object-panel-context__height-row"
      ) as HTMLElement | null;
      panelGateEditBlock = objectPanelContextPopover.querySelector(
        "#panel-gate-edit-block"
      ) as HTMLElement | null;
      panelGateAclBar = objectPanelContextPopover.querySelector(
        "#panel-gate-acl-bar"
      ) as HTMLElement | null;
      panelGateAclSummaryEl = objectPanelContextPopover.querySelector(
        "#panel-gate-acl-summary"
      ) as HTMLElement | null;
      panelGateAclBtn = objectPanelContextPopover.querySelector(
        "#panel-gate-acl-open"
      ) as HTMLButtonElement | null;
      panelUnlockPadEditBlock = objectPanelContextPopover.querySelector(
        "#panel-unlock-pad-edit-block"
      ) as HTMLElement | null;
      panelUnlockPadAmountInput = objectPanelContextPopover.querySelector(
        "#panel-unlock-pad-amount"
      ) as HTMLInputElement | null;
      panelUnlockPadRecipientInput = objectPanelContextPopover.querySelector(
        "#panel-unlock-pad-recipient"
      ) as HTMLInputElement | null;
      panelUnlockPadButtonLabelInput = objectPanelContextPopover.querySelector(
        "#panel-unlock-pad-button-label"
      ) as HTMLInputElement | null;
      panelUnlockPadProofModeSelect = objectPanelContextPopover.querySelector(
        "#panel-unlock-pad-proof-mode"
      ) as HTMLSelectElement | null;
      panelUnlockPadApplyBtn = objectPanelContextPopover.querySelector(
        "#panel-unlock-pad-apply"
      ) as HTMLButtonElement | null;
      if (gateEdit) {
        if (panelContextHeightRow) panelContextHeightRow.hidden = true;
        if (panelGateEditBlock) panelGateEditBlock.hidden = false;
        if (panelGateAclBar) panelGateAclBar.hidden = false;
        if (panelGateAclSummaryEl) {
          const n = panelGateAuthorizedAddresses.length;
          panelGateAclSummaryEl.textContent = `${n} wallet${
            n === 1 ? "" : "s"
          } can open`;
        }
        if (panelGateAclBtn) {
          panelGateAclBtn.disabled = !panelOnEditGateAcl;
          panelGateAclBtn.onclick = panelOnEditGateAcl ?? null;
        }
        if (rampDirRow) rampDirRow.hidden = true;
      } else if (unlockPadEdit) {
        if (panelContextHeightRow) panelContextHeightRow.hidden = true;
        // Amount / recipient / label / proof live in the dock Parameters column.
        if (panelUnlockPadEditBlock) panelUnlockPadEditBlock.hidden = true;
        if (panelGateEditBlock) panelGateEditBlock.hidden = true;
        if (panelGateAclBar) panelGateAclBar.hidden = true;
        if (rampDirRow) rampDirRow.hidden = true;
      } else {
        if (panelGateEditBlock) panelGateEditBlock.hidden = true;
        if (panelGateAclBar) panelGateAclBar.hidden = true;
        if (panelUnlockPadEditBlock) panelUnlockPadEditBlock.hidden = true;
      }
      panelHeightBtns = [];
      panelShapeBtns = Array.from(
        objectPanelAdvancedPopover.querySelectorAll(".tile-inspector__shape-btn")
      ) as HTMLButtonElement[];
      panelHexCb = objectPanel.querySelector(
        ".build-object-panel__hex"
      ) as HTMLInputElement;
      panelPyramidCb = objectPanel.querySelector(
        ".build-object-panel__pyramid"
      ) as HTMLInputElement;
      panelSphereCb = objectPanel.querySelector(
        ".build-object-panel__sphere"
      ) as HTMLInputElement;
      panelRampCb = objectPanel.querySelector(
        ".build-object-panel__ramp"
      ) as HTMLInputElement;
      panelAdvancedToggle = objectPanelContextPopover.querySelector(
        ".build-object-panel__advanced-toggle"
      ) as HTMLButtonElement;
      panelHueRingWrap = panelDockHueWrap;
      panelHueRing = panelDockHueWrap.querySelector(
        `.${PALETTE_HUE_RING_BAND}`
      ) as HTMLElement;
      panelHueCore = panelDockHueWrap.querySelector(
        `.${PALETTE_HUE_RING_CORE}`
      ) as HTMLElement;
      panelTileInspectorHeightInput = null;
      panelTileInspectorHeightVal = null;
      panelTileInspectorResetBtn = objectPanel.querySelector(
        "#panel-tile-inspector-reset"
      ) as HTMLButtonElement;
      if (specialBlockEdit) {
        panelTileInspectorResetBtn.hidden = true;
      }
      panelPyramidBaseRow = null;
      panelPyramidBaseInput = null;
      panelPyramidBaseVal = null;
      syncPanelCollisionToggle(specialBlockEdit ? false : opts.passable);
      if (specialBlockEdit && panelCollisionToggle) {
        panelCollisionToggle.hidden = true;
      }
      panelLockedState = opts.locked || false;
      syncPanelLockToggle(panelLockedState);
      if (lockOptionBlock) {
        lockOptionBlock.hidden = !opts.isAdmin;
      }
      if (!specialBlockEdit) {
        syncPanelHeightButtons(opts.quarter, opts.quarter ? false : opts.half);
      }
      panelHexCb.checked = opts.ramp ? false : opts.hex;
      panelPyramidCb.checked = opts.ramp ? false : opts.pyramid;
      panelSphereCb.checked = opts.ramp ? false : opts.sphere;
      panelRampCb.checked = opts.ramp;
      rampDirRow.hidden = !opts.ramp || specialBlockEdit;
      syncPanelPyramidBaseSliderFromScale(opts.pyramidBaseScale ?? 1);
      syncTileInspectorHexWidthSliderFromScale(opts.hexRadiusScale ?? 1);
      syncTileInspectorSphereSizeSliderFromScale(opts.sphereRadiusScale ?? 1);
      syncPanelShapeButtons();
      syncBuildDockContextParams();

      panelAdvancedToggle!.addEventListener("click", (e) => {
        e.stopPropagation();
        setPanelAdvancedOpen(objectPanelAdvancedPopover.hidden);
      });
      panelAdvancedToggle!.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && !objectPanelAdvancedPopover.hidden) {
          e.preventDefault();
          setPanelAdvancedOpen(false);
        }
      });
      syncPanelHueVisualFromColorRgb(panelSelectedColorRgb);
      inspectorPreviewGameRef?.syncInspectorSelectionTeleporterPreview(null);
      {
        const live = buildLivePanelObstacleProps();
        if (live) inspectorPreviewGameRef?.syncInspectorSelectionTilePreview(live);
      }

      attachPaletteHueRingPointerHandlers(
        panelHueRingWrap!,
        panelHueRing!,
        (hue) => {
          applyPanelHueDegrees(hue);
        }
      );
      attachPaletteHueRingArrowKeys(
        panelHueRing!,
        () => panelLastHueDeg,
        applyPanelHueDegrees
      );
      attachPaletteHueRingHexPopover({
        wrap: panelHueRingWrap!,
        core: panelHueCore!,
        getRgb: getActiveBlockColorRgb,
        onRgbPreview: previewActiveBlockColorRgb,
        onRgbCommit: commitActiveBlockColorRgb,
        guard: () => panelHueRingWrap !== null && !panelHueRingWrap.hidden,
        triggerTitle: "Custom hex color",
        triggerAriaLabel: "Custom hex color",
      });

      panelCollisionToggle!.addEventListener("click", () => {
        syncPanelCollisionToggle(!getPanelPassable());
        emitPanelProps();
      });
      panelLockToggle!.addEventListener("click", () => {
        const next = !getPanelLocked();
        panelLockedState = next;
        syncPanelLockToggle(next);
        emitPanelProps();
      });
      panelTileInspectorResetBtn!.addEventListener("click", () => {
        if (!panelHexCb || !panelRampCb || !panelPyramidCb || !panelSphereCb) {
          return;
        }
        panelHexCb.checked = false;
        panelPyramidCb.checked = false;
        panelSphereCb.checked = false;
        panelRampCb.checked = false;
        panelRampDir = 0;
        syncTileInspectorCubeRotFromSteps(0, 0, 0);
        if (rampDirRow) rampDirRow.hidden = true;
        panelSelectedColorRgb = DEFAULT_BLOCK_COLOR_RGB;
        syncPanelHeightButtons(false, false);
        syncPanelShapeButtons();
        syncPanelCollisionToggle(false);
        syncPanelHueVisualFromColorRgb(DEFAULT_BLOCK_COLOR_RGB);
        syncPanelPyramidBaseSliderFromScale(1);
        emitPanelProps();
      });
      const rotatePanelRamp = (delta: -1 | 1): void => {
        if (!panelRampCb?.checked) return;
        panelRampDir = (panelRampDir + delta + 4) % 4;
        emitPanelProps();
      };
      panelRampRotCCW!.addEventListener("click", () => rotatePanelRamp(-1));
      panelRampRotCW!.addEventListener("click", () => rotatePanelRamp(1));
      objectPanelContextPopover
        .querySelector(".build-object-panel__move")
        ?.addEventListener("click", () => opts.onMove());
      objectPanelContextPopover
        .querySelector(".build-object-panel__remove")
        ?.addEventListener("click", () => opts.onRemove());
      const dismissPanel = (): void => {
        setPanelAdvancedOpen(false);
        opts.onClose();
      };
      objectPanelContextPopover
        .querySelector(".build-object-panel-context__dismiss")
        ?.addEventListener("click", () => dismissPanel());
      syncBlockPreviewDockSlots();
      syncBuildDockSelectionChrome();
      requestAnimationFrame(() => {
        layoutObjectPanelSatellites();
        requestAnimationFrame(() => layoutObjectPanelSatellites());
      });
    },
    hideObjectEditPanel() {
      hideObjectEditPanel();
    },
    isObjectSelectionActive() {
      return isBuildObjectSelectionActive();
    },
    onObjectSelectionDismiss(fn: (() => void) | null) {
      objectSelectionDismissHandler = fn;
    },
    onSelectedObjectDelete(fn: (() => void) | null) {
      objectSelectionDeleteHandler = fn;
    },
    showGateAclEditor(opts) {
      showGateAclEditor(opts);
    },
    hideGateAclEditor() {
      hideGateAclEditor();
    },
    setTeleporterEditFields(p: {
      destRoomId: string;
      destX: number;
      destZ: number;
    }) {
      const raw = p.destRoomId.trim();
      if (raw === TELEPORTER_THIS_ROOM_VALUE) {
        panelTeleporterDraftRoom = TELEPORTER_THIS_ROOM_VALUE;
      } else {
        const n = normalizeRoomId(raw);
        panelTeleporterSelectedRoomId = n;
        panelTeleporterDraftRoom = n || TELEPORTER_PRIVATE_ROOM_VALUE;
        teleporterPanelEnsureRowForId?.(n);
      }
      panelTeleporterDestX = Math.floor(p.destX);
      panelTeleporterDestZ = Math.floor(p.destZ);
      syncTeleporterDockSummary();
    },
    setObjectPanelProps(p: ObstacleProps) {
      applyObjectPanelPropsFromServer(p);
    },
    refreshTeleporterObjectSelection(opts) {
      if (
        !objectPanelContextPopover.classList.contains(
          "build-object-panel-context--teleporter"
        )
      ) {
        return;
      }
      syncTeleporterSelectionChrome(opts.pending, opts.isBidirectionalPair);
      inspectorPreviewGameRef?.syncInspectorSelectionTeleporterPreview({
        pending: opts.pending,
        tileX: opts.x,
        tileZ: opts.z,
        tileY: opts.y,
      });
      syncTeleporterDockSummary();
    },
    ackTeleporterDestinationBaseline() {
      syncTeleporterCommittedFromDraft();
    },
    rotateRampToward(delta: -1 | 1): boolean {
      return applyBuildDockRotate(delta);
    },
    onBuildPlacementStyle(fn) {
      placementStyleHandler = fn;
    },
    onFloorPlacementColor(fn) {
      floorPlacementColorHandler = fn;
      fn(floorColorRgb);
    },
    onFloorBrushSize(fn) {
      floorBrushSizeHandler = fn;
      fn(floorBrushSize);
    },
    onNoWalkFloorBrush(fn) {
      noWalkFloorBrushHandler = fn;
      fn(noWalkFloorBrushActive);
    },
    selectBuildDockCategory(cat) {
      return applyBuildDockCategory(cat);
    },
    refreshBuildDockToolStrip() {
      syncBuildDockToolStrip();
    },
    selectBuildDockSlot(n) {
      if (buildBottomDock.hidden) return false;
      const card = bhbSlotCards()[n - 1];
      if (!card || card.disabled) return false;
      card.click();
      return true;
    },
    selectBuildDockMenuEntry(n) {
      if (buildBottomDock.hidden) return false;
      const entry = bhbMenuEntries()[n - 1];
      return entry ? bhbSelectEntry(entry) : false;
    },
    toggleBuildOptions() {
      if (buildBottomDock.hidden) return false;
      setBhbOptionsOpen(!bhbOptionsOpen);
      return true;
    },
    dismissBuildTransient() {
      if (buildBottomDock.hidden) return false;
      if (bhbCatMenuOpen) {
        setBhbCatMenuOpen(false);
        return true;
      }
      if (bhbOptionsOpen && !bhbOptionsSticky()) {
        setBhbOptionsOpen(false);
        return true;
      }
      return false;
    },
    setBuildSelectionAnchor(pt) {
      const prev = bhbAnchor;
      bhbAnchor = pt
        ? { x: Math.round(pt.x), y: Math.round(pt.y) }
        : null;
      if (
        prev?.x === bhbAnchor?.x &&
        prev?.y === bhbAnchor?.y
      ) {
        return;
      }
      if (!bhbPill.hidden) placeBhbPill();
    },
    refreshPrefabAuthoringChrome() {
      syncPrefabDockChrome();
      syncBuildDockRotateChrome();
      syncBlockPreviewDockSlots();
      syncBuildDockPreviewCaption();
    },
    setPrefabSnapshotForThumb(fn) {
      prefabSnapshotForThumb = fn;
      if (buildDockCategory === "prefab") {
        syncBuildDockToolStrip();
      }
    },
    setBuildBlockBarState(state) {
      const hideBarForObjectPanel =
        objectPanel !== null &&
        typeof window !== "undefined" &&
        window.matchMedia("(pointer: coarse)").matches;
      const hideForObjectEdit = objectPanel !== null;
      buildBlockBar.hidden =
        !state.visible || hideBarForObjectPanel || hideForObjectEdit;
      if (buildBlockBar.hidden) {
        setBarPopoverOpen(false);
      }
      syncModeSidebarBodyInteractive();
      syncHueDockVisibility();
      if (state.placementAdmin !== undefined) {
        placementIsAdmin = state.placementAdmin === true;
        barExperimentalOnly.hidden = !state.placementAdmin;
        const bbOpt = tileInspectorToolSelect?.querySelector(
          "option[value=\"billboard\"]"
        ) as HTMLOptionElement | null;
        const upOpt = tileInspectorToolSelect?.querySelector(
          "option[value=\"unlock-pad\"]"
        ) as HTMLOptionElement | null;
        if (bbOpt) {
          const admin = state.placementAdmin === true;
          bbOpt.hidden = !admin;
          bbOpt.disabled = !admin;
          if (!admin && billboardModeActive) {
            activateBuildTool("block");
          }
        }
        if (upOpt) {
          const admin = state.placementAdmin === true;
          upOpt.hidden = !admin;
          upOpt.disabled = !admin;
          if (!admin && unlockPadModeActive) {
            activateBuildTool("block");
          }
        }
      }
      syncBarHeightButtons(state.quarter, state.quarter ? false : state.half);
      barHexCb.checked = state.ramp ? false : state.hex;
      barPyramidCb.checked = state.ramp ? false : state.pyramid;
      barSphereCb.checked = state.ramp ? false : state.sphere;
      syncBarPyramidBaseSliderFromScale(state.pyramidBaseScale ?? 1);
      syncBarHexWidthFromScale(state.hexRadiusScale ?? 1);
      syncBarSphereSizeFromScale(state.sphereRadiusScale ?? 1);
      barRampCb.checked = state.ramp;
      barRampDir = Math.max(0, Math.min(3, Math.floor(state.rampDir)));
      barRampDirRow.hidden = !state.ramp;
      if (!buildDockBlockSelectionParamsActive()) {
        const rot = cubeRotationForPlainCube(
          {
            hex: state.ramp ? false : state.hex,
            pyramid: state.ramp ? false : state.pyramid,
            sphere: state.ramp ? false : state.sphere,
            ramp: state.ramp,
          },
          state
        );
        syncTileInspectorCubeRotFromSteps(
          rot.cubeRotX,
          rot.cubeRotY,
          rot.cubeRotZ
        );
      }
      const claim = state.claimable ?? false;
      applyClaimToggleUi(claim);
      syncPlacementColorRgbUi(clampColorRgb(state.colorRgb));
      syncBarShapeButtons();
      syncBuildDockToolStrip();
      syncBuildDockClaimToggle();
      syncPlacementInspectorPreviewGame();
      applyDockTerrainBlockPlacementChrome();
    },
    isSignpostModeActive(): boolean {
      return signpostModeActive;
    },
    getOverlayHost(): HTMLElement {
      return ui;
    },
    isVoxelTextModeActive(): boolean {
      return voxelTextModeActive;
    },
    selectVoxelTextTool(on: boolean) {
      bhbPinnedCategory = null;
      activateBuildTool(on ? "voxel-text" : "block");
    },
    isBillboardModeActive(): boolean {
      return billboardModeActive;
    },
    isTeleporterModeActive(): boolean {
      return teleporterModeActive;
    },
    isWorldcupBallModeActive(): boolean {
      return worldcupBallModeActive;
    },
    isObjectPrefabSaveModeActive(): boolean {
      return objectPrefabAuthoring.isSaveModeActive();
    },
    isObjectPrefabPlaceModeActive(): boolean {
      return objectPrefabAuthoring.isPlaceModeActive();
    },
    isObjectPrefabToolActive(): boolean {
      return prefabToolActive;
    },
    onPrefabPlaceRotate(fn: ((delta: -1 | 1) => void) | null) {
      prefabPlaceRotateHandler = fn;
    },
    onPrefabPlaceConfirm(fn: (() => void) | null) {
      prefabPlaceConfirmHandler = fn;
    },
    onPrefabPlaceCancel(fn: (() => void) | null) {
      prefabPlaceCancelHandler = fn;
    },
    setPrefabPlacePreviewChrome(state: {
      armed: boolean;
      canConfirm: boolean;
    }) {
      prefabPlacePreviewArmed = state.armed;
      prefabPlacePreviewCanConfirm = state.canConfirm;
      syncBuildDockRotateChrome();
    },
    onPrefabDesignManage(fn) {
      prefabDesignManageHandler = fn;
    },
    getObjectPrefabAuthoringUi() {
      return objectPrefabAuthoring;
    },
    isGateModeActive(): boolean {
      return gateModeActive;
    },
    isUnlockPadModeActive(): boolean {
      return unlockPadModeActive;
    },
    deactivateUnlockPadMode() {
      if (!unlockPadModeActive) return;
      unlockPadModeActive = false;
      activateBuildTool("block");
    },
    isAttentionMarkerModeActive(): boolean {
      return attentionMarkerModeActive;
    },
    deactivateAttentionMarkerMode() {
      if (!attentionMarkerModeActive) return;
      attentionMarkerModeActive = false;
      activateBuildTool("block");
    },
    isSaleDisplayModeActive(): boolean {
      return saleDisplayModeActive;
    },
    deactivateSaleDisplayMode() {
      if (!saleDisplayModeActive) return;
      saleDisplayModeActive = false;
      activateBuildTool("block");
    },
    isPatronsBoardModeActive(): boolean {
      return patronsBoardModeActive;
    },
    isDiceModeActive(): boolean {
      return diceModeActive;
    },
    getAttentionMarkerHoverHeight(): number {
      return attentionMarkerHoverHeight;
    },
    setAttentionMarkerHoverHeight(h: number) {
      attentionMarkerHoverHeight = Math.max(0, Math.min(3, Math.floor(h)));
      if (tileInspectorAttentionHoverInput) {
        tileInspectorAttentionHoverInput.value = String(
          attentionMarkerHoverHeight
        );
        tileInspectorAttentionHoverInput.setAttribute(
          "aria-valuetext",
          String(attentionMarkerHoverHeight)
        );
      }
      if (tileInspectorAttentionHoverVal) {
        tileInspectorAttentionHoverVal.textContent = String(
          attentionMarkerHoverHeight
        );
      }
    },
    onAttentionMarkerHoverHeightChange(fn: ((h: number) => void) | null) {
      attentionMarkerHoverHeightHandler = fn;
    },
    getAttentionMarkerSizePercent(): number {
      return attentionMarkerSizePercent;
    },
    setAttentionMarkerSizePercent(p: number) {
      const stepped = Math.round(p / 10) * 10;
      attentionMarkerSizePercent = Math.max(20, Math.min(100, stepped));
      if (tileInspectorAttentionSizeInput) {
        tileInspectorAttentionSizeInput.value = String(
          attentionMarkerSizePercent
        );
        tileInspectorAttentionSizeInput.setAttribute(
          "aria-valuetext",
          `${attentionMarkerSizePercent}%`
        );
      }
      if (tileInspectorAttentionSizeVal) {
        tileInspectorAttentionSizeVal.textContent = `${attentionMarkerSizePercent}%`;
      }
    },
    onAttentionMarkerSizePercentChange(fn: ((p: number) => void) | null) {
      attentionMarkerSizePercentHandler = fn;
    },
    setUnlockPadSettingsRoomId(roomId: string) {
      unlockPadSettingsRoomId = String(roomId ?? "");
      if (unlockPadSettingsForcedOptimistic()) {
        unlockPadDraftProofMode = "optimistic";
        applyUnlockPadDraftToPanelState();
      }
      syncUnlockPadDockSummary();
    },
    getUnlockPadPlacementConfig() {
      if (unlockPadSettingsForcedOptimistic()) {
        unlockPadDraftProofMode = "optimistic";
      }
      return {
        amountLuna: unlockPadDraftAmountLuna.trim() || "100000",
        recipient: unlockPadDraftRecipient.trim(),
        buttonLabel: unlockPadDraftButtonLabel.trim() || "Unlock",
        proofMode: unlockPadDraftProofMode,
      };
    },
    showGateContextMenu(
      clientX: number,
      clientY: number,
      opts: { onOpen: () => void }
    ) {
      closeActionWheel();
      worldCtx.close();
      closeOtherPlayerProfile();
      worldCtx.open({
        kind: "items",
        clientX,
        clientY,
        ariaLabel: "Gate",
        items: [
          {
            id: "open",
            label: "Open gate",
            onSelect: () => {
              opts.onOpen();
            },
          },
        ],
      });
    },
    hideGateContextMenu() {
      worldCtx.close();
    },
    showWorldTileContextMenu(
      clientX: number,
      clientY: number,
      opts: {
        onWalkHere: (() => void) | null;
        onMine: (() => void) | null;
        onReadSign?: (() => void) | null;
      }
    ) {
      closeActionWheel();
      worldCtx.close();
      closeOtherPlayerProfile();
      const items: WorldContextMenuItem[] = [];
      if (opts.onReadSign) {
        items.push({
          id: "read-sign",
          label: "Read Sign",
          onSelect: opts.onReadSign,
        });
      }
      if (opts.onWalkHere) {
        items.push({
          id: "walk",
          label: "Walk here",
          onSelect: opts.onWalkHere,
        });
      }
      if (opts.onMine) {
        items.push({
          id: "mine",
          label: "Mine",
          labelSuffix: " (50% ↑ time)",
          suffixClass: "other-player-ctx__item-suffix--mine-timing",
          onSelect: opts.onMine,
        });
      }
      if (items.length === 0) return;
      worldCtx.open({
        kind: "items",
        clientX,
        clientY,
        ariaLabel: "World",
        items,
      });
    },
    onBuildToolSelect(
      fn: (
        tool: "block" | "signpost" | "voxel-text" | "teleporter" | "billboard" | "gate" | "unlock-pad" | "attention-marker" | "sale-display" | "patrons-board" | "dice" | "prefab"
      ) => void
    ) {
      buildToolChangeHandler = fn;
    },
    deactivateTeleporterMode() {
      activateBuildTool("block");
    },
    deactivateGateMode() {
      activateBuildTool("block");
    },
    deactivateSignpostMode() {
      activateBuildTool("block");
    },
    promptSignpostMessage(x: number, z: number): void {
      signpostPendingTile = { x, z };
      signpostOverlay.hidden = false;
      signpostTextarea.value = "";
      signpostCharCount.textContent = `0 / ${SIGNPOST_MESSAGE_MAX}`;
      signpostCreateBtn.disabled = true;
      // Focus the textarea after a brief delay to ensure the overlay is visible
      setTimeout(() => signpostTextarea.focus(), 100);
    },
    onSignpostPlace(fn: (x: number, z: number, message: string) => void) {
      signpostPlaceHandler = fn;
    },
    onSignpostUpdate(fn: (signboardId: string, message: string) => void) {
      signpostUpdateHandler = fn;
    },
    promptBillboardPlace(
      x: number,
      z: number,
      draft?: {
        orientation: "horizontal" | "vertical";
        yawSteps: number;
        advertId: string;
        advertIds: string[];
        intervalSec: number;
        liveChartRange?: NimBillboardChartRange;
        liveChartFallbackAdvertId?: string;
        liveChartRangeCycle?: boolean;
        liveChartCycleIntervalSec?: number;
        billboardSourceTab?: "images" | "other";
      }
    ): void {
      billboardEditTargetId = null;
      billboardPendingTile = { x, z };
      if (billboardModalTitleEl) {
        billboardModalTitleEl.textContent = "Place billboard";
      }
      if (billboardCreateBtn) billboardCreateBtn.textContent = "Place";
      const orient = draft?.orientation ?? "horizontal";
      setBillboardSizeUi(orient);
      resetBillboardRotationFromDraft(draft);
      const lr =
        draft?.liveChartRange === "24h" || draft?.liveChartRange === "7d"
          ? draft.liveChartRange
          : "24h";
      if (billboardChartRangeSelect) billboardChartRangeSelect.value = lr;
      const fb =
        draft?.liveChartFallbackAdvertId &&
        BILLBOARD_ADVERTS_CATALOG.some(
          (a) => a.id === draft.liveChartFallbackAdvertId
        )
          ? draft.liveChartFallbackAdvertId
          : DEFAULT_BILLBOARD_CHART_FALLBACK_ADVERT_ID;
      if (billboardChartFallbackSelect) billboardChartFallbackSelect.value = fb;
      if (billboardChartRangeCycleInput) {
        billboardChartRangeCycleInput.checked = Boolean(
          draft?.liveChartRangeCycle
        );
      }
      if (billboardChartCycleIntervalInput) {
        const cs = draft?.liveChartCycleIntervalSec;
        billboardChartCycleIntervalInput.value = String(
          cs !== undefined && Number.isFinite(cs)
            ? Math.max(5, Math.min(300, Math.floor(cs)))
            : 20
        );
      }
      syncBillboardChartCycleUi();
      billboardSourceTab =
        draft?.billboardSourceTab === "campaign"
          ? "campaign"
          : draft?.billboardSourceTab === "other"
            ? "other"
            : "images";
      syncBillboardCampaignTabVisibility();
      syncBillboardSourceTabUi();
      if (billboardSourceTab === "campaign") void ensureBillboardRotationSetsLoaded();
      if (billboardSourceTab === "other") void refreshBillboardChartPreview();
      emitBillboardDraftFromForm();
      billboardOverlay.hidden = false;
      syncBillboardPreviewFromRotation();
    },
    promptBillboardEdit(
      id: string,
      spec: Pick<
        BillboardState,
        "orientation" | "advertId" | "advertIds" | "intervalMs" | "liveChart"
      >
    ): void {
      billboardEditTargetId = id;
      billboardPendingTile = null;
      if (billboardModalTitleEl) {
        billboardModalTitleEl.textContent = "Edit billboard";
      }
      if (billboardCreateBtn) billboardCreateBtn.textContent = "Save";
      setBillboardSizeUi(spec.orientation);
      if (
        spec.liveChart?.range === "24h" ||
        spec.liveChart?.range === "7d"
      ) {
        billboardSourceTab = "other";
        if (billboardChartRangeSelect)
          billboardChartRangeSelect.value = spec.liveChart.range;
        if (billboardChartFallbackSelect) {
          const f = spec.liveChart?.fallbackAdvertId;
          billboardChartFallbackSelect.value =
            f && BILLBOARD_ADVERTS_CATALOG.some((a) => a.id === f)
              ? f
              : DEFAULT_BILLBOARD_CHART_FALLBACK_ADVERT_ID;
        }
        if (billboardChartRangeCycleInput) {
          billboardChartRangeCycleInput.checked =
            spec.liveChart.rangeCycle === true;
        }
        if (billboardChartCycleIntervalInput) {
          const cs = spec.liveChart.cycleIntervalSec;
          billboardChartCycleIntervalInput.value = String(
            cs !== undefined && Number.isFinite(cs)
              ? Math.max(5, Math.min(300, Math.floor(cs)))
              : 20
          );
        }
        syncBillboardChartCycleUi();
        syncBillboardSourceTabUi();
        void refreshBillboardChartPreview();
      } else {
        billboardSourceTab = "images";
        syncBillboardSourceTabUi();
        resetBillboardRotationFromDraft({
          advertIds: spec.advertIds,
          advertId: spec.advertId,
          intervalMs: spec.intervalMs,
        });
      }
      emitBillboardDraftFromForm();
      billboardOverlay.hidden = false;
      syncBillboardPreviewFromRotation();
    },
    applyBillboardModalDraft(draft: {
      orientation: "horizontal" | "vertical";
      yawSteps: number;
      advertId: string;
      advertIds: string[];
      intervalSec: number;
      liveChartRange?: NimBillboardChartRange;
      liveChartFallbackAdvertId?: string;
      liveChartRangeCycle?: boolean;
      liveChartCycleIntervalSec?: number;
      billboardSourceTab?: "images" | "other";
    }): void {
      setBillboardSizeUi(draft.orientation);
      resetBillboardRotationFromDraft(draft);
      const lr =
        draft.liveChartRange === "24h" || draft.liveChartRange === "7d"
          ? draft.liveChartRange
          : "24h";
      if (billboardChartRangeSelect) billboardChartRangeSelect.value = lr;
      const fb =
        draft.liveChartFallbackAdvertId &&
        BILLBOARD_ADVERTS_CATALOG.some(
          (a) => a.id === draft.liveChartFallbackAdvertId
        )
          ? draft.liveChartFallbackAdvertId
          : DEFAULT_BILLBOARD_CHART_FALLBACK_ADVERT_ID;
      if (billboardChartFallbackSelect) billboardChartFallbackSelect.value = fb;
      if (billboardChartRangeCycleInput) {
        billboardChartRangeCycleInput.checked = Boolean(
          draft.liveChartRangeCycle
        );
      }
      if (billboardChartCycleIntervalInput) {
        const cs = draft.liveChartCycleIntervalSec;
        billboardChartCycleIntervalInput.value = String(
          cs !== undefined && Number.isFinite(cs)
            ? Math.max(5, Math.min(300, Math.floor(cs)))
            : 20
        );
      }
      syncBillboardChartCycleUi();
      billboardSourceTab =
        draft.billboardSourceTab === "other" ? "other" : "images";
      syncBillboardSourceTabUi();
      if (billboardSourceTab === "other") void refreshBillboardChartPreview();
    },
    onBillboardDraftChange(
      fn: ((
        d: {
          orientation: "horizontal" | "vertical";
          yawSteps: number;
          advertId: string;
          advertIds: string[];
          intervalSec: number;
          liveChartRange: NimBillboardChartRange;
          liveChartFallbackAdvertId: string;
          liveChartRangeCycle: boolean;
          liveChartCycleIntervalSec: number;
          billboardSourceTab: "images" | "other";
        }
      ) => void) | null
    ): void {
      billboardDraftChangeHandler = fn;
    },
    onBillboardPlace(
      fn: (
        x: number,
        z: number,
        opts:
          | {
              orientation: "horizontal" | "vertical";
              advertId: string;
              advertIds: string[];
              intervalSec: number;
            }
          | {
              orientation: "horizontal" | "vertical";
              advertId: string;
              advertIds: string[];
              intervalSec: number;
              liveChart: {
                range: NimBillboardChartRange;
                fallbackAdvertId: string;
                rangeCycle?: boolean;
                cycleIntervalSec?: number;
              };
            }
      ) => void
    ) {
      billboardPlaceHandler = fn;
    },
    onBillboardUpdate(
      fn: (
        id: string,
        opts:
          | {
              orientation: "horizontal" | "vertical";
              advertId: string;
              advertIds: string[];
              intervalSec: number;
            }
          | {
              orientation: "horizontal" | "vertical";
              advertId: string;
              advertIds: string[];
              intervalSec: number;
              liveChart: {
                range: NimBillboardChartRange;
                fallbackAdvertId: string;
                rangeCycle?: boolean;
                cycleIntervalSec?: number;
              };
            }
      ) => void
    ) {
      billboardUpdateHandler = fn;
    },
    showNavigateAwayConfirm(p: NavigateAwayConfirmRequest): void {
      presentNavigateAwayConfirm(p);
    },
    showConfirm(
      p: import("./confirmDialog.js").ConfirmRequest
    ): Promise<boolean> {
      return presentConfirmDialog(p);
    },
    showBillboardExternalVisitConfirm(p: {
      url: string;
      displayName: string;
      onConfirm: () => void;
    }): void {
      presentNavigateAwayConfirm({
        kind: "external",
        url: p.url,
        displayName: p.displayName,
        onConfirm: p.onConfirm,
      });
    },
    setDebugText(text: string) {
      debugPanelText = text;
      if (debugPanelVisible) {
        debugPanel.textContent = text;
      }
    },
    isDebugPanelVisible() {
      return debugPanelVisible;
    },
    setDebugPanelVisible(visible: boolean) {
      applyDebugPanelVisible(visible);
    },
    /** Feed one server round-trip-time sample (ms) into the debug latency graph. */
    pushLatencySample(ms: number) {
      if (!Number.isFinite(ms)) return;
      latencySamples.push(ms);
      if (latencySamples.length > LATENCY_GRAPH_CAP) {
        latencySamples.splice(0, latencySamples.length - LATENCY_GRAPH_CAP);
      }
      if (!latencyGraph.hidden) requestLatencyGraphDraw();
    },
    clearLatencySamples() {
      latencySamples.length = 0;
      if (!latencyGraph.hidden) requestLatencyGraphDraw();
    },
    setCanvasLeaderboardVisible(visible: boolean) {
      canvasLeaderboard.hidden = !visible;
    },
    updateCanvasLeaderboard(leaders: Array<{ address: string; bestMs: number }>) {
      const list = canvasLeaderboard.querySelector(".canvas-leaderboard__list");
      if (!list) return;
      
      // Get existing entries by address for reuse
      const existingEntries = new Map<string, HTMLDivElement>();
      for (const child of Array.from(list.children)) {
        const entry = child as HTMLDivElement;
        const addr = entry.querySelector(".canvas-leaderboard__address");
        if (addr) {
          const fullAddress = addr.getAttribute("title") || "";
          if (fullAddress) {
            existingEntries.set(fullAddress, entry);
          }
        }
      }
      
      // Clear list but keep a reference to existing entries
      list.innerHTML = "";
      
      // Create or reuse entries
      for (let i = 0; i < leaders.length; i++) {
        const leader = leaders[i]!;
        let entry = existingEntries.get(leader.address);
        let isNew = false;
        
        if (entry) {
          // Reuse existing entry - update rank/time
          const rank = entry.querySelector(".canvas-leaderboard__rank");
          const count = entry.querySelector(".canvas-leaderboard__count");
          if (rank) rank.textContent = `${i + 1}.`;
          if (count) count.textContent = `${(leader.bestMs / 1000).toFixed(2)}s`;
        } else {
          // Create new entry
          isNew = true;
          entry = document.createElement("div");
          entry.className = "canvas-leaderboard__entry";
          
          const rank = document.createElement("span");
          rank.className = "canvas-leaderboard__rank";
          rank.textContent = `${i + 1}.`;
          
          const identiconImg = document.createElement("img");
          identiconImg.className = "canvas-leaderboard__identicon";
          
          const addr = document.createElement("span");
          addr.className = "canvas-leaderboard__address";
          // Format: NQ07...ABCD (first 4 + last 4)
          const formatted = leader.address.length >= 8 
            ? `${leader.address.slice(0, 4)}…${leader.address.slice(-4)}`
            : leader.address;
          addr.textContent = formatted;
          addr.title = leader.address;
          
          const count = document.createElement("span");
          count.className = "canvas-leaderboard__count";
          count.textContent = `${(leader.bestMs / 1000).toFixed(2)}s`;

          entry.appendChild(rank);
          entry.appendChild(identiconImg);
          entry.appendChild(addr);
          entry.appendChild(count);
          
          // Load identicon for new entry
          const loadIdenticon = async () => {
            try {
              const { identiconDataUrl } = await import("../game/identiconTexture.js");
              const dataUrl = await identiconDataUrl(leader.address);
              identiconImg.src = dataUrl;
            } catch (err) {
              console.error(`[canvas] Failed to load identicon for leaderboard entry:`, err);
            }
          };
          void loadIdenticon();
        }
        
        list.appendChild(entry);
      }
    },
    setLoadingVisible(
      visible: boolean,
      opts?: { cover?: boolean; curtain?: boolean; quiet?: boolean; onFadeStart?: () => void }
    ) {
      if (visible) {
        clearLoadingOverlayTimers();
        settleLoadingHidePromise();
        loadingOverlay.classList.remove("loading-overlay--fade-out");
        if (opts?.cover) loadingOverlay.classList.add("loading-overlay--cover");
        if (opts?.curtain) loadingOverlay.classList.add("loading-overlay--curtain");
        loadingOverlay.classList.toggle("loading-overlay--quiet", opts?.quiet === true);
        loadingOverlay.hidden = false;
        syncLoadingOverlayTop();
        return Promise.resolve();
      }

      if (
        loadingOverlay.hidden &&
        !loadingOverlay.classList.contains("loading-overlay--fade-out")
      ) {
        opts?.onFadeStart?.();
        return Promise.resolve();
      }

      const hideDone = armLoadingHidePromise();
      clearLoadingOverlayTimers();

      const runFadeOut = (): void => {
        let done = false;
        const complete = (): void => {
          if (done) return;
          done = true;
          if (loadingFadeUnsub) {
            loadingFadeUnsub();
            loadingFadeUnsub = null;
          }
          finishLoadingOverlayDismiss();
        };
        const onTransitionEnd = (ev: TransitionEvent): void => {
          if (ev.target !== loadingOverlay || ev.propertyName !== "opacity") {
            return;
          }
          complete();
        };
        const fallbackTimer = window.setTimeout(complete, LOADING_FADE_FALLBACK_MS);
        loadingOverlay.addEventListener("transitionend", onTransitionEnd);
        loadingFadeUnsub = () => {
          window.clearTimeout(fallbackTimer);
          loadingOverlay.removeEventListener(
            "transitionend",
            onTransitionEnd
          );
        };
        requestAnimationFrame(() => {
          loadingOverlay.classList.add("loading-overlay--fade-out");
          opts?.onFadeStart?.();
        });
      };

      runFadeOut();
      return hideDone;
    },
    setLoadingLabel(text: string) {
      if (loadingOverlayText) loadingOverlayText.textContent = text;
    },
    setLoadingReturnToHubVisible(visible: boolean) {
      if (loadingReturnHubBtn) loadingReturnHubBtn.hidden = !visible;
    },
    setPlayerCount(count: number, roomCount?: number) {
      const countEl = playerCount.querySelector(".hud-player-count__number");
      const room = Number.isFinite(roomCount as number)
        ? Math.max(0, Math.floor(roomCount as number))
        : count;
      const label =
        room === count
          ? `${count} players online`
          : `${room} in this room, ${count} players online total`;
      // Called for every movement update; the label holds both numbers.
      const changed = playerCount.getAttribute("aria-label") !== label;
      if (countEl && changed) {
        if (room === count) {
          countEl.textContent = String(count);
        } else {
          countEl.innerHTML = `<span class="hud-player-count__room-num">${room}</span><span class="hud-player-count__total-wrap" aria-hidden="true"><span class="hud-player-count__total-sep">/</span><span class="hud-player-count__total-num">${count}</span></span>`;
        }
      }
      if (changed) playerCount.setAttribute("aria-label", label);
      repositionOpenHudStatTips();
    },
    showPresenceEvent(
      kind: "enter" | "left",
      info: { address: string; displayName?: string }
    ) {
      pushPresenceEvent(kind, info);
    },
    clearPresenceFeed() {
      clearPresenceFeedNow();
    },
    openPlayerProfile: openPlayerProfileByAddress,
    notifyShopAccessChanged() {
      selfWardrobeMount?.notifyShopAccessChanged();
      achievementPanel.notifyShopAccessChanged();
    },
    setForumToken(token: string) {
      forumPanel.setToken(token);
    },
    async showUpdateSplash({ newPlayer, stillWanted }) {
      const latest = GAME_UPDATES[0];
      if (!latest) return;
      if (newPlayer) return markUpdateSeen(latest.version);
      if (!shouldShowSplash(latest.version)) return;
      if ((await loadFirstCard(latest)) && stillWanted()) {
        openUpdate(latest, { parent: frame, overlayBack: opts?.overlayBack, splash: true, feedback: forumPanel.feedback });
      }
    },
    onForumActivity(activity: { newThread: boolean }) {
      forumPanel.onActivity(activity);
    },
    setFeedbackHandlers(handlers: FeedbackHandlers) {
      feedbackHandlers = handlers;
      if (feedbackUnreadPoll) clearInterval(feedbackUnreadPoll);
      void refreshFeedbackUnreadBadge();
      feedbackUnreadPoll = setInterval(() => void refreshFeedbackUnreadBadge(), 45_000);
    },
    setFeedbackReportRoomId(roomId: string) {
      feedbackReportRoomId = String(roomId || "").trim();
    },
    setNimWalletStatus(status: string) {
      if (nimBalanceValue) {
        nimBalanceValue.textContent = status;
      }
    },
    setBrandLinksPlayerAddress(address: string) {
      brandLinksPlayerAddress = address.replace(/\s+/g, "").trim();
      prefabDockPicker.setWallet(brandLinksPlayerAddress);
      syncBrandLinksWalletAddressDisplay();
      syncTopBarPlayerIdentity();
      if (!brandLinksOverlay.hidden) {
        syncBrandLinksWalletIdenticon();
      }
    },
    setBrandLinksPlayerDisplayName(displayName: string) {
      playerBarDisplayName = String(displayName ?? "").trim();
      syncTopBarPlayerIdentity();
    },
    setReconnectOffer(visible: boolean, opts?: { label?: string }) {
      if (visible) {
        const label = formatDisconnectLabel(opts?.label ?? "Disconnected");
        if (disconnectLabel) disconnectLabel.textContent = label;
        disconnectModal.hidden = false;
        disconnectModal.setAttribute("aria-hidden", "false");
      } else {
        disconnectModal.hidden = true;
        disconnectModal.setAttribute("aria-hidden", "true");
      }
    },
    setServerRestartPendingNotice(p: {
      etaSeconds: number;
      message?: string;
      seq: number;
    }) {
      if (p.seq < restartPendingLastSeq) return;
      restartPendingLastSeq = p.seq;
      const sec = Math.max(
        1,
        Math.min(86400, Math.floor(Number(p.etaSeconds)) || 60)
      );
      restartPendingEndMono = performance.now() + sec * 1000;
      restartDisconnectExpectActive = true;
      if (p.message && p.message.trim()) {
        restartBannerDetail.textContent = p.message.trim();
        restartBannerDetail.hidden = false;
      } else {
        restartBannerDetail.textContent = "";
        restartBannerDetail.hidden = true;
      }
      restartBanner.hidden = false;
      stopRestartBannerTick();
      syncRestartBannerVisual();
      restartBannerTick = setInterval(syncRestartBannerVisual, 400);
      syncHudLayoutInsets();
    },
    consumeRestartDisconnectForStatus() {
      if (!restartDisconnectExpectActive) return false;
      restartDisconnectExpectActive = false;
      return true;
    },
    onReconnect(fn: () => void) {
      reconnectHandler = fn;
    },
    onDisconnectExit(fn: () => void) {
      disconnectExitHandler = fn;
    },
    setNimClaimProgress(
      state: null | {
        progress: number;
        adjacent: boolean;
        hint?: string;
        denied?: boolean;
      },
      opts?: { fadeOutMs?: number }
    ) {
      if (nimClaimFadeTimer !== null) {
        clearTimeout(nimClaimFadeTimer);
        nimClaimFadeTimer = null;
      }
      if (!state) {
        const fadeMs = opts?.fadeOutMs;
        if (
          typeof fadeMs === "number" &&
          fadeMs > 0 &&
          !nimClaimBar.hidden &&
          !nimClaimBar.classList.contains("nim-claim-bar--fading")
        ) {
          nimClaimBar.classList.add("nim-claim-bar--fading");
          nimClaimFadeTimer = window.setTimeout(() => {
            nimClaimFadeTimer = null;
            nimClaimBar.classList.remove(
              "nim-claim-bar--fading",
              "nim-claim-bar--adjacent",
              "nim-claim-bar--denied"
            );
            nimClaimBar.hidden = true;
            clearMiningChallengeWidget();
          }, fadeMs);
          return;
        }
        nimClaimBar.classList.remove(
          "nim-claim-bar--fading",
          "nim-claim-bar--adjacent",
          "nim-claim-bar--denied"
        );
        nimClaimBar.hidden = true;
        clearMiningChallengeWidget();
        return;
      }
      const denied = state.denied === true || Boolean(state.hint?.trim());
      if (!denied) {
        nimClaimBar.classList.remove(
          "nim-claim-bar--fading",
          "nim-claim-bar--adjacent",
          "nim-claim-bar--denied"
        );
        nimClaimBar.hidden = true;
        clearMiningChallengeWidget();
        return;
      }
      nimClaimBar.classList.remove("nim-claim-bar--fading");
      nimClaimBar.hidden = false;
      nimClaimBar.classList.toggle("nim-claim-bar--denied", denied);
      const p = Math.max(0, Math.min(1, state.progress));
      if (nimClaimFill) {
        nimClaimFill.style.width = denied ? "0%" : `${(p * 100).toFixed(2)}%`;
      }
      if (nimClaimHint) {
        const customHint = state.hint?.trim();
        nimClaimHint.textContent = customHint
          ? localizeMiningClaimHint(customHint)
          : state.adjacent
            ? t("mining.hintAdjacent")
            : t("mining.hintApproach");
      }
      nimClaimBar.classList.toggle("nim-claim-bar--adjacent", state.adjacent);
      syncMiningChallengeWidget(state.hint?.trim());
    },
    setMiningChallengeSiteKey(siteKey: string) {
      miningChallengeSiteKey = siteKey.trim();
    },
    setMiningChallengeTokenHandler(handler: (token: string) => void) {
      miningChallengeTokenHandler = handler;
    },
    resetMiningChallengeWidget() {
      clearMiningChallengeWidget();
      syncMiningChallengeWidget(MINING_CHALLENGE_HINT);
    },
    setCanvasTimer(timeRemaining: number) {
      const timerEl = canvasLeaderboard.querySelector(".canvas-leaderboard__timer") as HTMLElement | null;
      if (!timerEl) return;
      
      if (timeRemaining <= 0) {
        timerEl.hidden = true;
        return;
      }
      
      const seconds = Math.ceil(timeRemaining / 1000);
      const minutes = Math.floor(seconds / 60);
      const secs = seconds % 60;
      const timeStr = `${minutes}:${secs.toString().padStart(2, '0')}`;
      
      timerEl.textContent = `⏱ ${timeStr}`;
      timerEl.hidden = false;
    },
    setCanvasCountdown(text: string | null, msRemaining?: number) {
      if (!text) {
        canvasCountdown.hidden = true;
        return;
      }
      canvasCountdown.textContent = text;
      canvasCountdown.hidden = false;
      if (text === "GO!" || (typeof msRemaining === "number" && msRemaining <= 0)) {
        window.setTimeout(() => {
          if (canvasCountdown.textContent === "GO!") {
            canvasCountdown.hidden = true;
          }
        }, 850);
      }
    },
    setSignboardTooltip(
      signboard: {
        id: string;
        x: number;
        z: number;
        message: string;
        createdBy: string;
        createdAt: number;
      } | null
    ) {
      if (!signboard) {
        signboardTooltipActiveId = null;
        signBubbleActive = null;
        signboardTooltip.hidden = true;
        return;
      }
      signBubbleActive = { ...signboard };
      if (
        signboard.id === signboardTooltipActiveId &&
        !signboardTooltip.hidden
      ) {
        if (signboardTooltipMessageEl) {
          signboardTooltipMessageEl.textContent = signboard.message;
        }
        return;
      }
      signboardTooltipActiveId = signboard.id;
      if (signboardTooltipMessageEl) {
        signboardTooltipMessageEl.textContent = signboard.message;
      }
      if (signboardTooltipAuthorEl) {
        const addr = signboard.createdBy.replace(/\s+/g, "").trim().toUpperCase();
        const formatted =
          addr.length >= 8 ? `${addr.slice(0, 4)}…${addr.slice(-4)}` : addr;
        signboardTooltipAuthorEl.textContent = formatted;
        signboardTooltipAuthorEl.title = addr;
      }
      if (signboardTooltipIdenticonEl) {
        const addr = signboard.createdBy.replace(/\s+/g, "").trim().toUpperCase();
        void loadCtxIdenticon(signboardTooltipIdenticonEl, addr);
      }
      signboardTooltip.style.visibility = "hidden";
      signboardTooltip.hidden = false;
    },
    getSignBubbleTile() {
      return signBubbleActive && !signboardTooltip.hidden
        ? { x: signBubbleActive.x, z: signBubbleActive.z }
        : null;
    },
    setSignBubbleAnchor(pt) {
      placeSignBubble(pt);
    },
    showSignReadModal,
    reportSignReadSaveError,
    syncSignReadFromSignboards,
    syncSignboardTooltipFromSignboards,
    isPerfHudEnabled() {
      return perfHudEnabled;
    },
    feedPerfHudFrame(now: number) {
      if (!perfHudEnabled || !perfHudFpsEl) return;
      if (perfHudLastNow > 0) {
        const dt = (now - perfHudLastNow) / 1000;
        if (dt > 1e-6) {
          const inst = 1 / dt;
          perfHudFpsSmoothed = perfHudFpsSmoothed * 0.9 + inst * 0.1;
        }
      }
      perfHudLastNow = now;
      perfHudFpsEl.textContent = `${Math.round(perfHudFpsSmoothed)} fps`;
    },
    setPerfHudLatencyMs(ms: number | null) {
      if (!perfHudMsEl) return;
      perfHudMsEl.textContent =
        ms === null || !Number.isFinite(ms) ? "-" : `${Math.round(ms)} ms`;
    },
    bindTileInspectorPreviewGame,
    configureCosmeticHandlers(handlers) {
      if (handlers.onLoadoutChanged !== undefined) {
        cosmeticHandlers.onLoadoutChanged = handlers.onLoadoutChanged;
      }
      if (handlers.onPreviewSlot !== undefined) {
        cosmeticHandlers.onPreviewSlot = handlers.onPreviewSlot;
      }
      if (handlers.onRevertAllPreview !== undefined) {
        cosmeticHandlers.onRevertAllPreview = handlers.onRevertAllPreview;
      }
      if (handlers.onPreviewCanvas !== undefined) {
        cosmeticHandlers.onPreviewCanvas = handlers.onPreviewCanvas;
      }
      if (handlers.onPreviewCosmeticsChange !== undefined) {
        cosmeticHandlers.onPreviewCosmeticsChange = handlers.onPreviewCosmeticsChange;
      }
      if (handlers.onVisitCosmeticShop !== undefined) {
        cosmeticHandlers.onVisitCosmeticShop = handlers.onVisitCosmeticShop;
      }
    },
    destroy() {
      stopRestartBannerTick();
      disposeHeaderMarquee();
      clearLoadingOverlayTimers();
      finishLoadingOverlayDismiss();
      if (brandLinksTitleEl) {
        brandLinksTitleEl.removeEventListener("click", onBrandLinksTitleSecretClick);
      }
      setPerfHudEnabled(false);
      bindTileInspectorPreviewGame(null);
      closeActionWheel();
      closeOtherPlayerProfile();
      worldCtx.close();
      chatHoverZone.removeEventListener("contextmenu", onChatHoverZoneContextMenu);
      hideBrandLinksOverlay();
      hideFeedbackOverlay();
      if (statusTimer) clearTimeout(statusTimer);
      offWindowsChanged();
      closeWindows();
      forumPanel.destroy();
      hideSignReadModal();
      if (translateClipboardHintTimer) {
        clearTimeout(translateClipboardHintTimer);
        translateClipboardHintTimer = null;
      }
      clearPresenceFeedNow();
      clearChatLogCollapseTimers();
      chatHoverZone.removeEventListener("pointerenter", onChatPointerEnter);
      chatHoverZone.removeEventListener("pointerleave", onChatPointerLeave);
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      document.removeEventListener("nspace-pseudo-fullscreen-change", onFullscreenChange);
      document.removeEventListener("click", closeHudTooltips);
      document.removeEventListener("pointerdown", closeHudAdvancedPopoversOnOutside);
      hideObjectEditPanel();
      teleporterSetBtn.remove();
      hideLobbyConfirm();
      if (nimClaimFadeTimer !== null) {
        clearTimeout(nimClaimFadeTimer);
        nimClaimFadeTimer = null;
      }
      nimClaimBar.classList.remove("nim-claim-bar--fading", "nim-claim-bar--adjacent");
      nimClaimBar.hidden = true;
      canvasCountdown.hidden = true;
      if (onMobilePlayViewportChange) {
        window.visualViewport?.removeEventListener("resize", onMobilePlayViewportChange);
        window.visualViewport?.removeEventListener("scroll", onMobilePlayViewportChange);
        document.removeEventListener(
          "nspace-pseudo-fullscreen-change",
          onMobilePlayViewportChange
        );
      }
      ro.disconnect();
    },
  };
}

function layoutLetterbox(
  frame: HTMLElement,
  letter: HTMLElement,
  fillViewport = false,
  payMode: "portrait" | "landscape" | null = null
): void {
  const fw = frame.clientWidth;
  const fh = frame.clientHeight;
  if (!fw || !fh) return;
  if (fillViewport || payMode === "portrait") {
    letter.style.width = `${fw}px`;
    letter.style.height = `${fh}px`;
    letter.style.removeProperty("--hud-letterbox-crop-x");
    return;
  }
  const targetAspect = DESIGN_WIDTH / DESIGN_HEIGHT;
  const viewAspect = fw / fh;
  let w: number;
  let h: number;
  if (payMode === "landscape") {
    h = fh;
    w = Math.min(fh * targetAspect, fw);
  } else if (viewAspect > targetAspect) {
    h = fh;
    w = fh * targetAspect;
  } else {
    w = fw;
    h = fw / targetAspect;
  }
  letter.style.width = `${w}px`;
  letter.style.height = `${h}px`;
  letter.style.removeProperty("--hud-letterbox-crop-x");
}
