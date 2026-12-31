import type { AddonCall, GamesMsg, GamesWelcome } from "../communityGames/types.js";
import type { DayNightState } from "../dayNight/sky.js";
import type { DieWire } from "../dice/die.js";
import type { HolidayState } from "../holiday/theme.js";
import type { LandServerMsg } from "../land/types.js";
import type { GoldServerMsg } from "../goldRoom/types.js";
import type { WildsServerMsg } from "../wilds/types.js";
import type { PlayTraceBatch } from "../playTrace.js";
import type { PlayerState } from "../types.js";
import type { CosmeticGalleryWire } from "../cosmetics/galleryTypes.js";
import type { SaleDisplayWire } from "../cosmetics/saleDisplayTypes.js";
import {
  clampColorRgb,
  cubeRotationForPlainCube,
  clampHexRadiusScale,
  clampPyramidBaseScale,
  clampSphereRadiusScale,
  DEFAULT_BLOCK_COLOR_RGB,
  DEFAULT_GATE_BLOCK_COLOR_RGB,
  resolveBlockColorRgb,
} from "../game/blockStyle.js";
import { diedWaiting } from "./connectionWatch.js";
import { enterThrough, neverEntered, takeEntrySocket } from "./entrySocket.js";
import { loginNotRead, openGameSocket } from "./gameSocket.js";
import type {
  VoxelTextErrorCode,
  VoxelTextFields,
  VoxelTextSpec,
} from "../voxelText/spec.js";

export type ObstacleTile = {
  x: number;
  z: number;
  /** Vertical stack level (0..2). */
  y: number;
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
  cubeRotX: number;
  cubeRotY: number;
  cubeRotZ: number;
  colorRgb: number;
  /** Legacy wire field (migration). */
  colorId?: number;
  signboardId?: string;
  locked?: boolean;
  teleporter?:
    | { pending: true }
    | {
        /** Empty for a private room you neither own nor build in. `enterPortal` takes you there. */
        targetRoomId: string;
        targetX: number;
        targetZ: number;
        targetRoomDisplayName?: string;
        targetRoomOwnerAddress?: string;
        targetRoomPlayerCount?: number;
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
  /** Sale Display foot — exclusive tile claim. */
  saleDisplayId?: string;
  die?: DieWire;
  claimable?: boolean;
  tutorialMineSlot?: boolean;
  active?: boolean;
  cooldownMs?: number;
  lastClaimedAt?: number;
  claimedBy?: string;
};

export type ObstacleProps = {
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
  cubeRotX: number;
  cubeRotY: number;
  cubeRotZ: number;
  colorRgb: number;
  /** Legacy client field; not sent on wire. */
  colorId?: number;
  locked?: boolean;
  /** Placed gate: ACL + exit/swing edited via object panel / ACL menu. */
  gate?: {
    adminAddress: string;
    authorizedAddresses: string[];
    exitX: number;
    exitZ: number;
  };
  /** Gate only: cardinal exit index 0–3 (+X,+Z,−X,−Z from gate tile). */
  gateExitDir?: number;
  /** Placed unlock pad: payment config edited via object panel. */
  unlockPad?: {
    amountLuna: string;
    recipient: string;
    buttonLabel: string;
    proofMode: "optimistic" | "payment_intent";
    instanceId: string;
  };
  /** Sale Display foot id (select / move / remove). */
  saleDisplayId?: string;
  die?: { face: number };
  /** Client-only: tile being edited (inspector preview). Not sent on the wire. */
  editorTileX?: number;
  editorTileY?: number;
  editorTileZ?: number;
  /** Claimable / minable (gold) block. Sent on the wire for `setObstacleProps` edits. */
  claimable?: boolean;
  active?: boolean;
};

export type ExtraFloorTile = { x: number; z: number; colorRgb?: number };
export type BillboardState = {
  id: string;
  anchorX: number;
  anchorZ: number;
  orientation: "horizontal" | "vertical";
  yawSteps: number;
  slides: string[];
  intervalMs: number;
  advertId: string;
  /** Catalog ids for rotation (parallel to `slides` when from server). */
  advertIds?: string[];
  /** Millisecond epoch for slideshow phase (defaults to `createdAt`). */
  slideshowEpochMs?: number;
  visitName: string;
  visitUrl: string;
  /** HTTPS mini-app target; client opens `nimiqpay://` deeplink in Nimiq Pay. */
  miniappTargetUrl?: string;
  campaignId?: string;
  rotationSetId?: string;
  rotationRevision?: number;
  slideDurationsMs?: number[];
  slideVisitNames?: string[];
  slideVisitUrls?: string[];
  slideMiniappTargetUrls?: string[];
  slideCampaignIds?: string[];
  billboardKind?: string;
  /** Only for the banner of a game: the id of its addon. */
  gameId?: string;
  /** Live NIM OHLC chart; client loads data from nim-chart-service. */
  liveChart?: {
    range: "24h" | "7d";
    fallbackAdvertId: string;
    rangeCycle?: boolean;
    cycleIntervalSec?: number;
  };
  createdBy: string;
  createdAt: number;
};

export type RoomBounds = {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
};

/** worldcup: dynamic soccer ball wire shape (seasonal). */
export type BallWire = {
  id: string;
  x: number;
  z: number;
  vx: number;
  vz: number;
};

/** worldcup: a 1v1 spectate portal in a room - "{identicon} vs {identicon}", click to watch. */
export type WorldcupPortalWire = {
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
};

export type RoomDoor = {
  x: number;
  z: number;
  targetRoomId: string;
  spawnX: number;
  spawnZ: number;
};

/** Dynamic room solid background (overrides hue when set on server). */
/** A fixed background: a color (`#rrggbb`), or one of the three there were before. */
export type RoomBackgroundNeutral = "black" | "white" | "gray" | `#${string}`;

export type RoomCatalogEntry = {
  id: string;
  displayName: string;
  /** Player-created rooms only; built-in official rooms use `null`. */
  ownerAddress: string | null;
  playerCount: number;
  isPublic: boolean;
  /** Hub, Chamber, Canvas. */
  isBuiltin: boolean;
  /** Admin-created official room (random code); shown under Official rooms. */
  isOfficial?: boolean;
  /** Server allows editing name / visibility (room owner or admin). */
  canEdit: boolean;
  /** Soft-deleted; admin can restore. */
  isDeleted?: boolean;
  canDelete?: boolean;
  canRestore?: boolean;
  /** Dynamic rooms: custom scene background hue; null = default water tone. */
  backgroundHueDeg?: number | null;
  /** Dynamic rooms: solid neutral sky; null/omitted = use hue or default water. */
  backgroundNeutral?: RoomBackgroundNeutral | null;
  /** Placed builds toward the public visibility gate. */
  buildScore: number;
  thumbsUpCount: number;
  viewerThumbedUp: boolean;
  /** Your own public rooms, while the server tells about new likes: how many you know about. */
  likesSeen?: { count: number; agoMs?: number };
};

/** Mosquito Tag room snapshot (Tag Call / Tag Round). */
export type MosquitoTagWire = {
  phase: "idle" | "calling" | "countdown" | "playing" | "result";
  caller: string | null;
  joiners: string[];
  participants: string[];
  holder: string | null;
  outcome:
    | null
    | { type: "stung"; playerId: string }
    | { type: "last_remaining"; playerId: string };
  countdownRemainingMs: number;
  roundRemainingMs: number;
  resultRemainingMs: number;
  boostPads: Array<{ x: number; z: number; cooling: boolean }>;
  holderBoostUntilMs: number;
  stungPlayerId?: string | null;
  stungRemainingMs?: number;
};

export type ServerMessage =
  | import("../connected/atlas.js").AtlasMessage
  | import("../connected/shared.js").WorldFeaturesMsg
  | import("../connected/friends.js").FriendsMessage
  | import("../connected/homes.js").HomesMessage
  | import("../connected/courses.js").CoursesMessage
  | import("../connected/hall.js").HallMessage
  // wilds: dev gathering / combat room messages (see client/src/wilds)
  | WildsServerMsg
  // land: shared map of player-owned zones (see client/src/land)
  | LandServerMsg
  // goldRoom: a gifted Space turned gold (see client/src/goldRoom)
  | GoldServerMsg
  | {
      type: "welcome";
      /** land: players can own land in this room. */
      land?: true;
      /** The server wants the Pointer Trail and Player View (`playTrace`). */
      playTrace?: true;
      self: PlayerState;
      others: PlayerState[];
      /** A `moveTo` with a `seq` gets a `moveAck`. */
      moveAck?: boolean;
      moveOrders?: Array<{
        type: "moveOrder";
        address: string;
        path: Array<{ x: number; z: number; layer: 0 | 1 }>;
        startX: number;
        startZ: number;
        startAtMs: number;
        speed: number;
        serverNowMs?: number;
        walkId?: number;
      }>;
      roomId: string;
      /** Set when this session arrived through a teleporter and can step back onto it. */
      canReturnToLastRoom?: boolean;
      roomBounds: RoomBounds;
      doors: RoomDoor[];
      /** Max horizontal distance from player to tile for place/move; 0 = unlimited. */
      placeRadiusBlocks: number;
      obstacles: ObstacleTile[];
      extraFloorTiles: ExtraFloorTile[];
      baseFloorColorTiles?: ExtraFloorTile[];
      removedBaseFloorTiles?: ExtraFloorTile[];
      /** Soft-blocked floor tiles (No-Walk Floor); mesh stays, walk rejects (ADR 0011). */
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
      attentionMarkers?: Array<{
        x: number;
        z: number;
        hoverHeight: number;
        sizePercent?: number;
        colorRgb: number;
      }>;
      billboards?: BillboardState[];
      voxelTexts?: VoxelTextSpec[];
      /** May change everyone's voxel text here, not only their own. */
      managesVoxelText?: boolean;
      /** Texts this player may have here; null when only the room's limit applies. */
      voxelTextOwnLimit?: number | null;
      /** Real players online across all rooms (NPCs excluded). */
      onlinePlayerCount?: number;
      /**
       * Public Directory only. Next popularity rebind so the hint strip can
       * count down with the server.
       */
      directoryRanking?: {
        nextAtMs: number;
        serverNowMs: number;
        intervalMs: number;
      };
      /** Omitted on older servers; client defaults to true. */
      allowPlaceBlocks?: boolean;
      allowPublishDesign?: boolean;
      allowExtraFloor?: boolean;
      /** Cinema `?stream=1` - observer session, not shown as a player. */
      streamObserver?: boolean;
      /** Dynamic rooms: this player may send `updateRoom` background hue patches. */
      allowRoomBackgroundHueEdit?: boolean;
      /** Dynamic rooms: custom sky hue (0–359); null when neutral or default water. */
      roomBackgroundHueDeg?: number | null;
      /** Dynamic rooms: solid black / white / gray; overrides hue when non-null. */
      roomBackgroundNeutral?: RoomBackgroundNeutral | null;
      /** Seasonal decorations; null = none right now, omitted = this room never has any. */
      holiday?: HolidayState | null;
      /** Time of day; null = switched off, omitted = this room keeps its own sky. */
      dayNight?: DayNightState | null;
      /** Dynamic rooms: default visitor spawn tile (custom or geometric center). */
      roomJoinSpawn?: { x: number; z: number; customized: boolean };
      /** Wallet rooms + Tutorial Room: client may send `updateRoom` with `joinSpawn`. */
      allowRoomJoinSpawnEdit?: boolean;
      roomDeployablesAllowed?: boolean;
      allowRoomDeployablesEdit?: boolean;
      /** This player may paint No-Walk Floor in this room; omit on older servers. */
      allowNoWalkFloorPaint?: boolean;
      /** Recent room chat for reconnect / room switch; omit on older servers. */
      chatBacklog?: Array<{
        from: string;
        fromAddress: string;
        text: string;
        at: number;
      }>;
      /** The server answers a numbered line with `chatDone`; the last one it took from us, or 0. */
      lastChatSeq?: number;
      /** worldcup: balls currently in this room (seasonal soccer). */
      balls?: BallWire[];
      /** worldcup: this player's chosen country (null until picked). */
      worldcupSelfCountry?: string | null;
      /** worldcup: leading countries for the in-room scoreboard (today, UTC). */
      worldcupTopCountries?: Array<{ code: string; goals: number }>;
      /** worldcup: previous UTC day's winning country (crowd waves this flag). */
      worldcupPrevWinnerCountry?: string | null;
      /** worldcup: live 1v1 spectate portals in this room (click to watch the Match). */
      worldcupPortals?: WorldcupPortalWire[];
      /** Dev-only Preset Gallery (`cosmetic-gallery` / join code SPACER). */
      cosmeticGallery?: CosmeticGalleryWire;
      /** Sale Displays in this room (viewer-filtered). */
      saleDisplays?: SaleDisplayWire[];
      mosquitoTag?: MosquitoTagWire;
      addons?: GamesWelcome;
      /** When set, this wallet cannot earn NIM from block claims (guest, restriction, or challenge). */
      blockClaimDeniedReason?: string;
      /** Public Turnstile site key for a Mining Challenge captcha. */
      turnstileSiteKey?: string;
      /** Unlock Pad instance ids already unlocked for this wallet in this room. */
      unlockedPadInstanceIds?: string[];
      /** Nimiq Pay first-contact tutorial (lesson or sandbox). */
      tutorial?: {
        needsTutorial: boolean;
        completedAt?: number;
        mode: "lesson" | "sandbox";
        session?: {
          mineSlotTile?: string;
          mineCompletedAt?: number;
          doorPaidAt?: number;
          gateUnstuckAt?: number;
          lastStep?: "mine" | "pay" | "exit";
        };
        mineTile?: string;
        lessonMode?: boolean;
      };
      /** Learner tutorial flow live (env + admin toggle). */
      tutorialEnabled?: boolean;
      /** Shop open for this session (env kill switch and admin checkbox). */
      shopOpen?: boolean;
      /** The Shaper joinable (Shop open and SHAPER_ENABLED=1). */
      shaperReachable?: boolean;
      /** The server answers a numbered edit (`editSeq`) with `editDone`. */
      answersEdits?: boolean;
      /** Undo is on for us: the steps we can still take back here, oldest first. */
      undoSteps?: number[];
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
      adminInvisible?: boolean;
    }
  | { type: "state"; players: PlayerState[] }
  | { type: "stateDelta"; players: PlayerState[] }
  | {
      type: "moveOrder";
      address: string;
      path: Array<{ x: number; z: number; layer: 0 | 1 }>;
      startX: number;
      startZ: number;
      startAtMs: number;
      speed: number;
      serverNowMs?: number;
      walkId?: number;
    }
  | { type: "moveAck"; seq: number; walkId?: number }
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
  | {
      type: "poseHeartbeat";
      players: Array<{
        address: string;
        x: number;
        y: number;
        z: number;
        vx: number;
        vz: number;
        walkId: number;
        walking: boolean;
        serverNowMs: number;
      }>;
    }
  | {
      type: "movementWatchSnapshot";
      walks: Array<{
        address: string;
        displayName: string;
        goalX: number;
        goalZ: number;
        goalLayer: 0 | 1;
        path: Array<{ x: number; z: number; layer: 0 | 1 }>;
        startX: number;
        startZ: number;
        startAtMs: number;
        speed: number;
      }>;
    }
  | {
      type: "movementWatchClick";
      address: string;
      displayName: string;
      x: number;
      z: number;
      layer: 0 | 1;
      accepted: boolean;
      showMarker: boolean;
      reason?: "rate_limited" | "no_path" | "mine" | "mine_empty";
      path?: Array<{ x: number; z: number; layer: 0 | 1 }>;
      startX?: number;
      startZ?: number;
      startAtMs?: number;
      speed?: number;
      clickIntervalSec?: number;
    }
  | { type: "movementWatchClear"; address: string }
  | { type: "movementWatchActive"; active: boolean }
  | { type: "onlineCount"; count: number; guests?: number }
  /** `visitsLeft`: trips left today without a membership; omitted when there is no limit. */
  | { type: "onlinePlayers"; players: OnlinePlayerWire[]; visitsLeft?: number }
  /** Everybody you blocked, newest first. Null: nobody can block any more. Not sent while switched off. */
  | { type: "blockedPeople"; people: { address: string; name: string }[] | null }
  | { type: "membershipChanged"; level: "supporter" | "member" | "patron" | null; paid: boolean }
  | { type: "obstacles"; roomId: string; tiles: ObstacleTile[] }
  /** Our edit with this number is done or refused. `tooSoon`: send it again, a little later. */
  | {
      type: "editDone";
      editSeq: number;
      tooSoon?: boolean;
      /** The step to take it back with. 0: that never comes back; null: nothing changed; omitted: not done. */
      undoStep?: number | null;
    }
  /** What became of `undoBuild`, in tiles. `kept`: nothing happened, the step can be taken back later. */
  | {
      type: "undoResult";
      ok: boolean;
      step: number;
      restored: number;
      skipped: number;
      kept?: boolean;
      code?: string;
    }
  | {
      type: "obstaclesDelta";
      roomId: string;
      add: ObstacleTile[];
      /** Block keys ("x,z,y") that should be removed from the room. */
      remove: string[];
      /** Public Directory: updated hall bounds when slots grow while people are inside. */
      roomBounds?: {
        minX: number;
        maxX: number;
        minZ: number;
        maxZ: number;
      };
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
      /** Spatial rooms: materialize default floor for these 32×32 chunks (add may be empty). */
      loadChunks?: string[];
    }
  | {
      type: "removedBaseFloorDelta";
      roomId: string;
      add: string[];
      remove: string[];
    }
  | {
      type: "noWalkFloorDelta";
      roomId: string;
      /** Tile keys ("x,z") marked No-Walk Floor. */
      add: string[];
      /** Tile keys ("x,z") cleared of No-Walk Floor. */
      remove: string[];
    }
  | { type: "canvasClaim"; x: number; z: number; address: string }
  | { type: "canvasTimer"; timeRemaining: number }
  | { type: "canvasCountdown"; text: string; msRemaining: number }
  | {
      type: "directoryRanking";
      nextAtMs: number;
      serverNowMs: number;
      intervalMs: number;
    }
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
      attentionMarkers: Array<{
        x: number;
        z: number;
        hoverHeight: number;
        sizePercent?: number;
        colorRgb: number;
      }>;
    }
  | {
      type: "saleDisplays";
      roomId: string;
      saleDisplays: SaleDisplayWire[];
    }
  | {
      type: "billboards";
      roomId: string;
      billboards: BillboardState[];
    }
  | {
      type: "voxelTextDelta";
      roomId: string;
      upsert?: VoxelTextSpec[];
      remove?: string[];
    }
  | {
      /** Answer to this client's own voxel text command, matched by `ref`. */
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
      bubbleOnly?: boolean;
      /** Admin Invisibility: chat log yes, speech bubble no. */
      suppressBubble?: boolean;
      /** land: said inside this space, to the players in it. */
      landZoneId?: number;
    }
  | {
      /**
       * Private whisper (WoW-style), never broadcast. `direction: "in"` = received
       * (partner is the sender); `direction: "out"` = echo of a whisper you sent
       * (partner is the recipient).
       */
      type: "whisper";
      direction: "in" | "out";
      partnerAddress: string;
      partnerName: string;
      text: string;
      at: number;
    }
  /** Our line or whisper with this number was said or refused. `waitMs`: too soon, send it again. */
  | { type: "chatDone"; chatSeq: number; said: boolean; waitMs?: number }
  | { type: "gateWalkBlocked"; x: number; z: number; y: number }
  | { type: "error"; code: string }
  | { type: "designPublished"; design: DesignWire }
  | { type: "designDeleted"; designId: string }
  | { type: "designUpdated"; design: DesignWire }
  | {
      type: "designStampResult";
      ok: boolean;
      code?: string;
      obstacleCount?: number;
    }
  | {
      type: "joinRoomFailed";
      roomId: string;
      reason: "not_found" | "forbidden" | "tag_round" | "same_room" | "visit_limit";
    }
  | { type: "shaperReturnFailed"; reason: "not_in_shaper" }
  | {
      type: "roomActionResult";
      action: "deleteRoom" | "restoreRoom";
      ok: boolean;
      roomId?: string;
      reason?: string;
    }
  | { type: "roomCatalog"; rooms: RoomCatalogEntry[] }
  | {
      type: "roomThumbsUpResult";
      roomId: string;
      ok: boolean;
      thumbsUpCount?: number;
      viewerThumbedUp?: boolean;
      reason?: string;
    }
  | {
      type: "blockClaimOffered";
      claimId: string;
      x: number;
      z: number;
      /** Stack level in `blockKey` (0..2). */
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
  | ({ type: "adminBots" } & RoomBots)
  | {
      type: "blockClaimResult";
      ok: boolean;
      reason?: string;
      recoverable?: boolean;
      x?: number;
      z?: number;
      /** Stack level of the mined block. */
      y?: number;
      amountNim?: string;
      /** True when Daily Earn Allowance partial-filled or zeroed this claim. */
      dailyEarnAllowanceBound?: boolean;
      /** Nothing remains today: the claim is refused, or this one was the last. */
      dailyEarnAllowanceExhausted?: boolean;
      /** After a successful capped earn: remaining NIM toward today's ceiling. */
      dailyEarnRemainingNim?: string;
      /** After a successful capped earn: today's ceiling NIM. */
      dailyEarnCeilingNim?: string;
      /** Tutorial Room: mine completed Step 1 - advance Step Coach to Pay. */
      tutorialMineComplete?: boolean;
    }
  | { type: "clientPong"; id: number }
  /** The next message is this long and may take a while on a slow line: see `connectionWatch.ts`. */
  | { type: "bigMessageNext"; chars: number }
  // worldcup: dynamic ball positions (throttled) + goal celebration
  | { type: "ballState"; roomId: string; balls: BallWire[] }
  /** worldcup: server-controlled Goalie positions (one per goal), alongside the ball stream. */
  | {
      type: "goalieState";
      roomId: string;
      goalies: Array<{ id: string; x: number; z: number }>;
    }
  | {
      type: "goalScored";
      roomId: string;
      goalId: string;
      scorerAddress: string | null;
      scorerName: string | null;
      country: string | null;
      topCountries: Array<{ code: string; goals: number }>;
    }
  // worldcup: per-scorer NIM reward outcome for a Free Play Field goal (only the scorer
  // receives this - the reward cap/budget is personal, not public).
  | {
      type: "goalRewardOutcome";
      roomId: string;
      reason: "ok" | "wallet_cap" | "budget_exhausted";
      /** Set only when `reason === "ok"` - the NIM credited, e.g. "0.25". */
      amountNim?: string;
    }
  // worldcup: pre-teleport handshake countdown shown in the origin room
  | {
      type: "matchCountdown";
      roomId: string;
      durationMs: number;
      opponentAddress: string;
      opponentCountry: string | null;
      selfCountry: string | null;
    }
  // worldcup: spawn / remove a 1v1 spectate portal in a room (room-scoped)
  | ({ type: "matchPortalSpawn"; roomId: string } & WorldcupPortalWire)
  | { type: "matchPortalRemove"; roomId: string; matchId: string }
  // worldcup: 1v1 Match live state + terminal result (Match Pitch rooms only)
  | {
      type: "matchState";
      roomId: string;
      matchId: string;
      scoreA: number;
      scoreB: number;
      phase: "regulation" | "golden" | "ended";
      /** Remaining ms in the current phase (regulation, then golden goal). */
      remainingMs: number;
      /** Post-goal kickoff freeze remaining (0 = movement allowed). */
      kickoffRemainingMs: number;
      /** Wallet of side a (challenger) / side b (accepter). */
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
      outcome:
        | null
        | { result: "win"; winner: "a" | "b"; reason: "score" | "opponent_left" }
        | { result: "draw" };
      scoreA: number;
      scoreB: number;
      aAddress: string;
      bAddress: string;
      aCountry: string | null;
      bCountry: string | null;
      /** ms before entrants are returned home (Match Result Overlay countdown). */
      resultLingerMs: number;
    }
  | ({ type: "mosquitoTag"; roomId: string } & MosquitoTagWire)
  | GamesMsg
  // worldcup: a goal in a 1v1 Match - flash "GOAL!" + (optionally) run the kickoff countdown
  | {
      type: "matchGoal";
      roomId: string;
      matchId: string;
      side: "a" | "b";
      scoreA: number;
      scoreB: number;
      country: string | null;
      /** ms both players are frozen at kickoff (0 = this goal ended the Match). */
      kickoffMs: number;
    }
  | {
      type: "worldcupLeaderboard";
      roomId: string;
      selfCountry: string | null;
      topCountries: Array<{ code: string; goals: number }>;
      /** Previous UTC day's winning country (crowd flag); null if none yet. */
      prevWinnerCountry?: string | null;
      /** True when this update was triggered by the daily UTC reset. */
      dailyReset?: boolean;
    }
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
      /** A paid Cosmetic Unlock was confirmed on chain and granted (server watcher or sync). */
      type: "cosmeticUnlockGranted";
      cosmeticSku: string;
      presetId: string;
      displayName: string;
      intentId: string;
    }
  | {
      /** Something in the forum concerns this player: refetch the forum summary. */
      type: "forumActivity";
      /** Sent to everyone because a topic opened: spread the refetch out. */
      newThread: boolean;
    }
  | {
      /** Header Announcement (e.g. a Nimiq Live draw winner) for the header marquee. */
      type: "headerAnnouncement";
      id: string;
      text: string;
      durationMs: number;
    }
  | {
      type: "serverNotice";
      kind: "restart_pending";
      etaSeconds: number;
      message?: string;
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
      /** Somebody waves. Without `toAddress`: at nobody who wants to know. */
      type: "wave";
      fromAddress: string;
      toAddress?: string;
      back: boolean;
    }
  | {
      /** Somebody likes this room. It does not say who. */
      type: "roomLiked";
      x: number;
      z: number;
    }
  | {
      /** Someone else in the room mined a gold block. */
      type: "mineBurst";
      x: number;
      z: number;
      y: number;
      minerAddress: string;
    }
  | {
      type: "shopAccess";
      shopOpen: boolean;
      shaperReachable: boolean;
    };

export type ConnectGameWsOptions = {
  spawnX?: number;
  spawnZ?: number;
  /** Cinema observer - server omits player from room presence. */
  stream?: boolean;
  /** Restore last room + tile when disconnect was within server grace window. */
  resume?: boolean;
  /** Fresh sign-in entry (first WS after wallet auth or guest invite — not reconnect). */
  signIn?: boolean;
  /** The guest they were until now: they appear where that one stood. */
  was?: string;
  /** Their session as that guest, which shows that it was them. */
  wasToken?: string;
  /** Where they chose to begin, on the login card. */
  start?: "hub" | "arcade";
  /** Admin Invisibility at connect (server requires isAdmin). */
  adminInvisible?: boolean;
  /** This game window: the server keeps one per account, the last one opened. */
  windowId: string;
  /** Grows with every connect of this window, so a late one cannot replace a newer one. */
  attempt: number;
  /** Nobody asked for this connect, so it must not take over from another window. */
  autoReconnect?: boolean;
};

/** Close code: the account was opened in another window or on another device. */
export const WS_OPENED_ELSEWHERE = 4010;

/** Close code of the WebSocket standard: a message was larger than the server accepts. */
export const WS_MESSAGE_TOO_BIG = 1009;

export function connectGameWs(
  token: string,
  room: string,
  onMessage: (msg: ServerMessage) => void,
  /** `again`: this socket was no use, but connecting once more opens another kind. */
  onClose: (ev: CloseEvent, again: boolean) => void,
  opts?: ConnectGameWsOptions
): WebSocket {
  const q = new URLSearchParams({ room });
  if (opts?.resume) {
    q.set("resume", "1");
  } else if (
    opts &&
    Number.isFinite(opts.spawnX) &&
    Number.isFinite(opts.spawnZ)
  ) {
    q.set("sx", String(opts.spawnX));
    q.set("sz", String(opts.spawnZ));
  }
  if (opts?.stream) {
    q.set("stream", "1");
  }
  if (opts?.adminInvisible) {
    q.set("adminInvisible", "1");
  }
  if (opts?.was) {
    q.set("was", opts.was);
    if (opts.wasToken) q.set("wasToken", opts.wasToken);
  }
  if (opts?.start) {
    q.set("start", opts.start);
  }
  if (opts?.signIn) {
    q.set("signIn", "1");
  }
  if (opts) {
    q.set("win", opts.windowId);
    q.set("try", String(opts.attempt));
    if (opts.autoReconnect) q.set("auto", "1");
  }
  const entry = takeEntrySocket(token);
  const ws = entry ?? openGameSocket("/ws", token, q);
  let answered = false;
  ws.addEventListener("message", (ev) => {
    answered = true;
    try {
      const data = JSON.parse(String(ev.data)) as ServerMessage;
      onMessage(data);
    } catch {
      /* ignore */
    }
  });
  ws.addEventListener("close", (ev) =>
    onClose(ev, (!!entry && !answered && neverEntered(ev.code)) || loginNotRead(ws, ev.code))
  );
  if (entry) {
    enterThrough(entry, q);
    void diedWaiting(entry, () => answered).then((dead) => {
      // On a dead connection the browser holds the close event back, so say it ourselves.
      if (dead) entry.dispatchEvent(new CloseEvent("close", { code: 1006 }));
    });
  }
  return ws;
}

function movementDebugEnabled(): boolean {
  try {
    return (
      typeof localStorage !== "undefined" &&
      localStorage.getItem("NSPACE_DEBUG_MOVEMENT") === "1"
    );
  } catch {
    return false;
  }
}

export function sendMoveTo(
  ws: WebSocket,
  x: number,
  z: number,
  layer: 0 | 1 = 0,
  /** Asks for a `moveAck`. */
  seq?: number
): boolean {
  if (ws.readyState !== WebSocket.OPEN) return false;
  if (movementDebugEnabled()) {
    console.log("[movement] client sendMoveTo", {
      x,
      z,
      layer,
      t: Date.now(),
    });
  }
  ws.send(JSON.stringify({ type: "moveTo", x, z, layer, seq }));
  return true;
}

/** Walk to a spot picked on the minimap; the server stops at the closest tile it can reach. */
export function sendMoveNear(ws: WebSocket, x: number, z: number): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "moveTo", x, z, layer: 0, nearest: true }));
}

/**
 * Stop the player immediately (clears the server path). Used on touch-joystick release so the
 * player halts the moment the finger lifts; unlike a regular `moveTo` it is never rate-limited.
 */
export function sendStopMove(ws: WebSocket): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "moveTo", stop: true }));
}

/** Admin Movement Watch opt-in / opt-out (server gates with isAdmin). */
export function sendMovementWatch(ws: WebSocket, enabled: boolean): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "movementWatch", enabled }));
}

/** Admin Invisibility opt-in / opt-out (server gates with isAdmin). */
export function sendAdminInvisible(ws: WebSocket, enabled: boolean): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "adminInvisible", enabled }));
}

/** `count` of the room's `total` bots may be there; `here` are right now. */
export type RoomBots = { roomId: string; total: number; count: number; here: number };

/** Admin > Bots: ask about this room's bots, or limit them to `count` (server gates with isAdmin). */
export function sendAdminBots(ws: WebSocket, count?: number): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "adminBots", count }));
}

/** Admin Freeze / Unfreeze another player in the room (server gates with isAdmin). */
export function sendAdminFreeze(
  ws: WebSocket,
  targetAddress: string,
  enabled: boolean
): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(
    JSON.stringify({ type: "adminFreeze", address: targetAddress, enabled })
  );
}

/** Client-only click intents for Movement Watch (unwalkable / mine). Server fans to subscribers. */
export function sendMovementWatchClickIntent(
  ws: WebSocket,
  args: {
    x: number;
    z: number;
    layer?: 0 | 1;
    reason: "no_path" | "mine" | "mine_empty";
  }
): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(
    JSON.stringify({
      type: "movementWatchClickIntent",
      x: args.x,
      z: args.z,
      layer: args.layer ?? 0,
      reason: args.reason,
    })
  );
}

export function sendEnterPortal(ws: WebSocket): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "enterPortal" }));
}

export function sendPlacePendingTeleporter(
  ws: WebSocket,
  x: number,
  z: number,
  colorRgb?: number
): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  const body: Record<string, unknown> = { type: "placePendingTeleporter", x, z };
  if (colorRgb !== undefined) {
    body.colorRgb = resolveBlockColorRgb({ colorRgb });
  }
  ws.send(JSON.stringify(body));
}

export function sendPlaceDie(ws: WebSocket, x: number, z: number): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "placeDie", x, z }));
}

export function sendPlacePendingGate(
  ws: WebSocket,
  x: number,
  z: number,
  exitDir: number,
  faceDir: number,
  colorRgb?: number,
  legacyColorId?: number
): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  const rgb = resolveBlockColorRgb({
    colorRgb,
    colorId: legacyColorId ?? 7,
  });
  const gateRgb =
    rgb === DEFAULT_BLOCK_COLOR_RGB ? DEFAULT_GATE_BLOCK_COLOR_RGB : rgb;
  ws.send(
    JSON.stringify({
      type: "placePendingGate",
      x,
      z,
      exitDir: Math.max(0, Math.min(3, Math.floor(exitDir))),
      faceDir: Math.max(0, Math.min(3, Math.floor(faceDir))),
      colorRgb: gateRgb,
    })
  );
}

export function sendPlaceUnlockPad(
  ws: WebSocket,
  x: number,
  z: number,
  opts?: {
    colorRgb?: number;
    amountLuna?: string;
    recipient?: string;
    buttonLabel?: string;
    proofMode?: "optimistic" | "payment_intent";
  }
): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  const body: Record<string, unknown> = {
    type: "placeUnlockPad",
    x,
    z,
  };
  if (opts?.colorRgb !== undefined) body.colorRgb = opts.colorRgb;
  if (opts?.amountLuna !== undefined) body.amountLuna = opts.amountLuna;
  if (opts?.recipient !== undefined) body.recipient = opts.recipient;
  if (opts?.buttonLabel !== undefined) body.buttonLabel = opts.buttonLabel;
  if (opts?.proofMode !== undefined) body.proofMode = opts.proofMode;
  ws.send(JSON.stringify(body));
}

export function sendPlaceAttentionMarker(
  ws: WebSocket,
  x: number,
  z: number,
  opts?: { colorRgb?: number; hoverHeight?: number; sizePercent?: number }
): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  const body: Record<string, unknown> = {
    type: "placeAttentionMarker",
    x,
    z,
  };
  if (opts?.colorRgb !== undefined) body.colorRgb = opts.colorRgb;
  if (opts?.hoverHeight !== undefined) body.hoverHeight = opts.hoverHeight;
  if (opts?.sizePercent !== undefined) body.sizePercent = opts.sizePercent;
  ws.send(JSON.stringify(body));
}

export function sendPlaceSaleDisplay(ws: WebSocket, x: number, z: number): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "placeSaleDisplay", x, z }));
}

export function sendBindSaleDisplay(
  ws: WebSocket,
  id: string,
  cosmeticSku: string
): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "bindSaleDisplay", id, cosmeticSku }));
}

export function sendClearSaleDisplayBind(ws: WebSocket, id: string): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "clearSaleDisplayBind", id }));
}

export function sendMoveSaleDisplay(
  ws: WebSocket,
  id: string,
  x: number,
  z: number
): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "moveSaleDisplay", id, x, z }));
}

export function sendDeleteSaleDisplay(ws: WebSocket, id: string): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "deleteSaleDisplay", id }));
}

export function sendSetSaleDisplayWalk(
  ws: WebSocket,
  id: string,
  walk: { enabled: boolean; tiles: { x: number; z: number }[] }
): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(
    JSON.stringify({
      type: "setSaleDisplayWalk",
      id,
      enabled: walk.enabled,
      tiles: walk.tiles,
    })
  );
}


export function sendSetAttentionMarkerProps(
  ws: WebSocket,
  x: number,
  z: number,
  props: { colorRgb?: number; hoverHeight?: number; sizePercent?: number }
): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(
    JSON.stringify({
      type: "setAttentionMarkerProps",
      x,
      z,
      ...props,
    })
  );
}

export function sendMoveAttentionMarker(
  ws: WebSocket,
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number
): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(
    JSON.stringify({
      type: "moveAttentionMarker",
      fromX,
      fromZ,
      toX,
      toZ,
    })
  );
}

export function sendRemoveAttentionMarker(
  ws: WebSocket,
  x: number,
  z: number
): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "removeAttentionMarker", x, z }));
}

export function sendSetUnlockPadConfig(
  ws: WebSocket,
  x: number,
  z: number,
  y: number,
  config: {
    amountLuna?: string;
    recipient?: string;
    buttonLabel?: string;
    proofMode?: "optimistic" | "payment_intent";
  }
): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(
    JSON.stringify({
      type: "setUnlockPadConfig",
      x,
      z,
      y: Math.max(0, Math.min(2, Math.floor(y))),
      ...config,
    })
  );
}

export function sendOpenGate(
  ws: WebSocket,
  x: number,
  z: number,
  y: number
): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(
    JSON.stringify({
      type: "openGate",
      x,
      z,
      y: Math.max(0, Math.min(2, Math.floor(y))),
    })
  );
}

export function sendSetGateAuthorizedAddresses(
  ws: WebSocket,
  x: number,
  z: number,
  y: number,
  addresses: string[]
): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(
    JSON.stringify({
      type: "setGateAuthorizedAddresses",
      x,
      z,
      y: Math.max(0, Math.min(2, Math.floor(y))),
      addresses,
    })
  );
}

export function sendConfigureTeleporter(
  ws: WebSocket,
  x: number,
  z: number,
  y: number,
  destRoomId: string,
  destX: number,
  destZ: number
): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(
    JSON.stringify({
      type: "configureTeleporter",
      x,
      z,
      y,
      destRoomId,
      destX,
      destZ,
    })
  );
}

export function sendPlaceTeleporterBidirectionalPair(
  ws: WebSocket,
  x: number,
  z: number,
  y: number,
  destX: number,
  destZ: number
): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(
    JSON.stringify({
      type: "placeTeleporterBidirectionalPair",
      x,
      z,
      y: Math.max(0, Math.min(2, Math.floor(y))),
      destX,
      destZ,
    })
  );
}

/** One row of the Online menu (server `OnlinePlayerWire`). */
export type OnlinePlayerWire = {
  /** Wallet; "" for guests. */
  address: string;
  displayName: string;
  /** Null when the room is private to the viewer. */
  roomName: string | null;
  self: boolean;
  here: boolean;
  canJoin: boolean;
};

export function sendListRooms(ws: WebSocket): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "listRooms" }));
}

/** Ask who is online (Online menu); answered with `onlinePlayers`. */
export function sendListOnlinePlayers(ws: WebSocket): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "listOnlinePlayers" }));
}

/** Go to the room this player is in now. The server refuses rooms that can't be followed into. */
export function sendJoinPlayer(ws: WebSocket, address: string): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "joinPlayer", address }));
}

/** Block a person, or unblock them. Answered with `blockedPeople`, or an `error` of `block_*`. */
export function sendBlockPlayer(ws: WebSocket, address: string, on: boolean): boolean {
  if (ws.readyState !== WebSocket.OPEN) return false;
  ws.send(JSON.stringify({ type: "blockPlayer", address, on }));
  return true;
}

export function sendJoinRoom(ws: WebSocket, roomId: string): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "joinRoom", roomId }));
}

/**
 * Leave The Shaper. The server uses the origin it recorded when the player entered (not any
 * client-supplied room/coordinates), re-validates room access, and clamps to a walkable tile.
 */
export function sendReturnFromShaper(ws: WebSocket): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "returnFromShaper" }));
}

export function sendReturnToLastRoom(ws: WebSocket): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "returnToLastRoom" }));
}

export function sendCreateRoom(
  ws: WebSocket,
  widthTiles: number,
  heightTiles: number,
  options?: { displayName?: string; isPublic?: boolean }
): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(
    JSON.stringify({
      type: "createRoom",
      widthTiles,
      heightTiles,
      ...(options?.displayName !== undefined
        ? { displayName: options.displayName }
        : {}),
      ...(options?.isPublic !== undefined ? { isPublic: options.isPublic } : {}),
    })
  );
}

/** Admin only: official dynamic room (no owner cap); server rejects if not admin. */
export function sendCreateOfficialRoom(
  ws: WebSocket,
  widthTiles: number,
  heightTiles: number,
  options: { displayName: string; isPublic?: boolean; land?: boolean }
): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(
    JSON.stringify({
      type: "createOfficialRoom",
      ...(options.land ? { land: true } : {}),
      widthTiles,
      heightTiles,
      displayName: options.displayName,
      ...(options.isPublic !== undefined ? { isPublic: options.isPublic } : {}),
    })
  );
}

export function sendUpdateRoom(
  ws: WebSocket,
  roomId: string,
  patch: {
    displayName?: string;
    isPublic?: boolean;
    backgroundHueDeg?: number | null;
    backgroundNeutral?: RoomBackgroundNeutral | null;
    /** Set walkable tile for default visitors; null clears to room center. */
    joinSpawn?: { x: number; z: number } | null;
    deployablesAllowed?: boolean;
  }
): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(
    JSON.stringify({
      type: "updateRoom",
      roomId,
      ...patch,
    })
  );
}

export function sendDeleteRoom(ws: WebSocket, roomId: string): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "deleteRoom", roomId }));
}

export function sendThumbRoom(ws: WebSocket, roomId: string): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "thumbRoom", roomId }));
}

/** Like counts of your own rooms that are on the screen. */
export function sendRoomLikesSeen(ws: WebSocket, rooms: { roomId: string; count: number }[]): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "roomLikesSeen", rooms }));
}

export type DesignWire = {
  id: string;
  kind: "object" | "room";
  creatorWallet: string;
  name: string;
  description: string;
  tags: string[];
  version: number;
  footprintW: number;
  footprintD: number;
  priceLuna: string;
  hubStampAllowed: boolean;
  visibility: "private" | "public";
  updatedAt: number;
};

export function sendPublishDesign(
  socket: WebSocket,
  payload: {
    kind: "object" | "room";
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    name: string;
    description?: string;
    tags?: string[];
    visibility?: "private" | "public";
    priceLuna?: string;
    hubStampAllowed?: boolean;
  }
): void {
  socket.send(
    JSON.stringify({
      type: "publishDesign",
      ...payload,
    })
  );
}

export function sendDeleteDesign(socket: WebSocket, designId: string): void {
  if (socket.readyState !== WebSocket.OPEN) return;
  socket.send(JSON.stringify({ type: "deleteDesign", designId }));
}

export function sendUpdateDesignVisibility(
  socket: WebSocket,
  designId: string,
  visibility: "private" | "public"
): void {
  if (socket.readyState !== WebSocket.OPEN) return;
  socket.send(
    JSON.stringify({ type: "updateDesignVisibility", designId, visibility })
  );
}

export function sendPlaceDesignInRoom(
  socket: WebSocket,
  payload: {
    designId: string;
    anchorX: number;
    anchorZ: number;
    yawSteps: number;
  }
): void {
  if (socket.readyState !== WebSocket.OPEN) return;
  socket.send(
    JSON.stringify({
      type: "placeDesignInRoom",
      designId: payload.designId,
      anchorX: payload.anchorX,
      anchorZ: payload.anchorZ,
      yawSteps: payload.yawSteps,
    })
  );
}

export function placeBlockBody(
  x: number,
  z: number,
  style?: {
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
  }
) {
  const quarter = style?.quarter ?? false;
  const half = quarter ? false : (style?.half ?? false);
  const ramp = Boolean(style?.ramp);
  const rampDir = Math.max(0, Math.min(3, Math.floor(style?.rampDir ?? 0)));
  const hex = ramp ? false : Boolean(style?.hex);
  const pyramid = ramp ? false : Boolean(style?.pyramid);
  const sphere = ramp ? false : Boolean(style?.sphere);
  const claimable = Boolean(style?.claimable);
  const pyramidBaseScale = pyramid
    ? clampPyramidBaseScale(Number(style?.pyramidBaseScale ?? 1))
    : 1;
  const hexRadiusScale = hex
    ? clampHexRadiusScale(Number(style?.hexRadiusScale ?? 1))
    : 1;
  const sphereRadiusScale = sphere
    ? clampSphereRadiusScale(Number(style?.sphereRadiusScale ?? 1))
    : 1;
  const cubeRot = cubeRotationForPlainCube(
    { hex, pyramid, sphere, ramp },
    style ?? {}
  );
  return {
    type: "placeBlock",
    x,
    z,
    half,
    quarter,
    hex,
    pyramid,
    pyramidBaseScale,
    hexRadiusScale,
    sphere,
    sphereRadiusScale,
    ramp,
    rampDir: ramp ? rampDir : 0,
    ...cubeRot,
    colorRgb: clampColorRgb(style?.colorRgb ?? DEFAULT_BLOCK_COLOR_RGB),
    claimable,
  };
}

export function sendPlacePatronsBoard(ws: WebSocket, x: number, z: number): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "placeBillboard", kind: "patrons", x, z, orientation: "horizontal" }));
}

/** The way into a game with a world of its own. */
export function sendPlaceGameBanner(ws: WebSocket, x: number, z: number, gameId: string): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "placeBillboard", kind: "game", gameId, x, z, orientation: "horizontal" }));
}

/** Another game behind the same banner. */
export function sendBannerGame(ws: WebSocket, billboardId: string, gameId: string): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "updateBillboard", billboardId, gameId }));
}

export function sendPlaceBillboard(
  ws: WebSocket,
  payload: {
    x: number;
    z: number;
    orientation: "horizontal" | "vertical";
    advertId?: string;
    advertIds?: string[];
    intervalMs?: number;
    rotationSetId?: string;
    liveChart?: {
    range: "24h" | "7d";
    fallbackAdvertId: string;
    rangeCycle?: boolean;
    cycleIntervalSec?: number;
  };
  }
): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  const body: Record<string, unknown> = {
    type: "placeBillboard",
    x: payload.x,
    z: payload.z,
    orientation: payload.orientation,
  };
  if (payload.rotationSetId) {
    body.rotationSetId = payload.rotationSetId;
  } else {
    body.advertId = payload.advertId ?? "";
    body.advertIds = payload.advertIds ?? [];
    body.intervalMs = payload.intervalMs ?? 8000;
  }
  if (payload.liveChart) {
    body.liveChart = payload.liveChart;
  }
  ws.send(JSON.stringify(body));
}

export function sendUpdateBillboard(
  ws: WebSocket,
  payload: {
    billboardId: string;
    orientation: "horizontal" | "vertical";
    advertId: string;
    advertIds: string[];
    intervalMs: number;
    yawSteps?: number;
    liveChart?: {
    range: "24h" | "7d";
    fallbackAdvertId: string;
    rangeCycle?: boolean;
    cycleIntervalSec?: number;
  };
  }
): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  const body: Record<string, unknown> = {
    type: "updateBillboard",
    billboardId: payload.billboardId,
    orientation: payload.orientation,
    advertId: payload.advertId,
    advertIds: payload.advertIds,
    intervalMs: payload.intervalMs,
  };
  if (payload.yawSteps !== undefined) {
    body.yawSteps = payload.yawSteps;
  }
  if (payload.liveChart) {
    body.liveChart = payload.liveChart;
  }
  ws.send(JSON.stringify(body));
}

export function sendSetObstacleProps(
  ws: WebSocket,
  x: number,
  z: number,
  y: number,
  props: ObstacleProps
): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify(obstaclePropsBody(x, z, y, props)));
}

export function obstaclePropsBody(
  x: number,
  z: number,
  y: number,
  props: ObstacleProps
) {
  const quarter = props.quarter;
  const half = quarter ? false : props.half;
  const ramp = props.ramp;
  const rampDir = Math.max(0, Math.min(3, Math.floor(props.rampDir)));
  const hex = ramp ? false : props.hex;
  const pyramid = ramp ? false : props.pyramid;
  const sphere = ramp ? false : props.sphere;
  const locked = props.locked || false;
  const pyramidBaseScale = pyramid
    ? clampPyramidBaseScale(Number(props.pyramidBaseScale ?? 1))
    : 1;
  const hexRadiusScale = hex
    ? clampHexRadiusScale(Number(props.hexRadiusScale ?? 1))
    : 1;
  const sphereRadiusScale = sphere
    ? clampSphereRadiusScale(Number(props.sphereRadiusScale ?? 1))
    : 1;
  const cubeRot = cubeRotationForPlainCube(
    { hex, pyramid, sphere, ramp },
    props
  );

  return {
    type: "setObstacleProps",
    x,
    z,
    y,
    passable: props.passable,
    half,
    quarter,
    hex,
    pyramid,
    pyramidBaseScale,
    hexRadiusScale,
    sphere,
    sphereRadiusScale,
    ramp,
    ...cubeRot,
    colorRgb: clampColorRgb(props.colorRgb),
    locked,
    claimable: Boolean(props.claimable),
    active: props.active !== false,
    rampDir: props.gate || ramp ? rampDir : 0,
    ...(props.gate
      ? {
          gateExitDir: Math.max(
            0,
            Math.min(3, Math.floor(Number(props.gateExitDir ?? 0)))
          ),
        }
      : {}),
  };
}

export function sendRemoveObstacleAt(
  ws: WebSocket,
  x: number,
  z: number,
  y: number
): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "removeObstacle", x, z, y }));
}

export function sendBeginBlockClaim(
  ws: WebSocket,
  x: number,
  z: number,
  y = 0,
  claimIntent?: string
): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  const payload: {
    type: string;
    x: number;
    z: number;
    y?: number;
    claimIntent?: string;
  } = {
    type: "beginBlockClaim",
    x,
    z,
  };
  if (y !== 0) payload.y = y;
  if (claimIntent) payload.claimIntent = claimIntent;
  ws.send(JSON.stringify(payload));
}

export function sendBlockClaimTick(ws: WebSocket, claimId: string): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "blockClaimTick", claimId }));
}

export function sendCompleteBlockClaim(ws: WebSocket, claimId: string): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "completeBlockClaim", claimId }));
}

export function sendMiningChallengeVerify(ws: WebSocket, token: string): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "miningChallengeVerify", token }));
}

export function sendMiningChallengeSelf(
  ws: WebSocket,
  action: "open" | "clear"
): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(
    JSON.stringify({
      type: action === "open" ? "miningChallengeSelfOpen" : "miningChallengeSelfClear",
    })
  );
}

export function sendPlaceExtraFloor(
  ws: WebSocket,
  x: number,
  z: number,
  colorRgb: number,
  brushSize?: 1 | 2
): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  const payload: Record<string, unknown> = {
    type: "placeExtraFloor",
    x,
    z,
    colorRgb,
  };
  if (brushSize && brushSize > 1) payload.brushSize = brushSize;
  ws.send(JSON.stringify(payload));
}

export function sendRemoveExtraFloor(ws: WebSocket, x: number, z: number): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "removeExtraFloor", x, z }));
}

export function sendPaintNoWalkFloor(
  ws: WebSocket,
  x: number,
  z: number,
  brushSize?: 1 | 2
): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  const payload: Record<string, unknown> = {
    type: "paintNoWalkFloor",
    x,
    z,
  };
  if (brushSize && brushSize > 1) payload.brushSize = brushSize;
  ws.send(JSON.stringify(payload));
}

export function sendClearNoWalkFloor(
  ws: WebSocket,
  x: number,
  z: number,
  brushSize?: 1 | 2
): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  const payload: Record<string, unknown> = {
    type: "clearNoWalkFloor",
    x,
    z,
  };
  if (brushSize && brushSize > 1) payload.brushSize = brushSize;
  ws.send(JSON.stringify(payload));
}

export function sendMoveObstacle(
  ws: WebSocket,
  fromX: number,
  fromZ: number,
  fromY: number,
  toX: number,
  toZ: number,
  toY: number,
  yawSteps?: number
): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  const payload: Record<string, unknown> = {
    type: "moveObstacle",
    fromX,
    fromZ,
    fromY,
    toX,
    toZ,
    toY,
  };
  if (yawSteps !== undefined) payload.yawSteps = yawSteps;
  ws.send(JSON.stringify(payload));
}

export function sendNimSendIntent(ws: WebSocket, active: boolean): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "nimSendIntent", active }));
}

export function sendChatTyping(ws: WebSocket, active: boolean): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "chatTyping", active }));
}

/** Reports camera view bounds for spatial tile sync in large rooms. */
export function sendViewInterest(
  ws: WebSocket,
  rect: {
    centerX: number;
    centerZ: number;
    halfW: number;
    halfH: number;
  },
  opts?: { retainLoaded?: boolean }
): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(
    JSON.stringify({
      type: "setViewInterest",
      centerX: rect.centerX,
      centerZ: rect.centerZ,
      halfW: rect.halfW,
      halfH: rect.halfH,
      ...(opts?.retainLoaded ? { retainLoaded: true } : {}),
    })
  );
}

/** Pointer Trail and Player View, only after a `welcome` with `playTrace`. */
export function sendPlayTrace(ws: WebSocket, batch: PlayTraceBatch): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "playTrace", ...batch }));
}

/** Lightweight RTT probe; server replies with `{ type: "clientPong", id }`. */
export function sendClientPing(ws: WebSocket, id: number): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "clientPing", id }));
}

/** Batched on-screen visibility for funded campaign slides (server aggregates per wallet). */
export function sendCampaignImpressions(
  ws: WebSocket,
  items: Array<{ campaignId: string; visibleMs: number }>
): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  if (!Array.isArray(items) || items.length === 0) return;
  ws.send(JSON.stringify({ type: "campaignImpression", items }));
}

/** Player confirmed a billboard visit link for a campaign slide. */
export function sendCampaignLinkClick(
  ws: WebSocket,
  payload: { campaignId: string; billboardId?: string }
): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  const campaignId = String(payload.campaignId ?? "").trim();
  if (!campaignId) return;
  const body: Record<string, string> = { type: "campaignLinkClick", campaignId };
  const billboardId = String(payload.billboardId ?? "").trim();
  if (billboardId) body.billboardId = billboardId;
  ws.send(JSON.stringify(body));
}

/**
 * `landZoneId`: say it inside that Land space only. With a `chatSeq` the server answers with
 * `chatDone` (see `ownChat.ts`) and only says it in `chatRoom`. False without a connection.
 */
export function sendChat(
  ws: WebSocket,
  text: string,
  landZoneId?: number,
  chatSeq?: number,
  chatRoom?: string
): boolean {
  if (ws.readyState !== WebSocket.OPEN) return false;
  ws.send(
    JSON.stringify({ type: "chat", text, chatSeq, chatRoom, ...(landZoneId ? { landZoneId } : {}) })
  );
  return true;
}

/**
 * Send a private whisper. Provide exactly one target:
 * - `toAddress` (right-click / active whisper chip, works for any wallet player),
 * - `toName` (typed `/w name`, resolves only globally-unique custom usernames), or
 * - `reply: true` (typed `/r`, targets the server-tracked last whisper partner).
 * The server validates the target, echoes the sent message back, and never broadcasts.
 */
export function sendWhisper(
  ws: WebSocket,
  target: { toAddress?: string; toName?: string; reply?: boolean },
  text: string,
  chatSeq?: number
): boolean {
  if (ws.readyState !== WebSocket.OPEN) return false;
  const body: Record<string, unknown> = { type: "whisper", text, chatSeq };
  if (target.reply) {
    body.reply = true;
  } else if (target.toAddress) {
    body.toAddress = target.toAddress;
  } else if (target.toName) {
    body.toName = target.toName;
  } else {
    return false;
  }
  ws.send(JSON.stringify(body));
  return true;
}

/** worldcup: set/change the player's country (ISO 3166-1 alpha-2). */
export function sendSetCountry(ws: WebSocket, code: string): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "setCountry", code }));
}

/** worldcup: place a kickable soccer ball at a tile in the current room (builders). */
export function sendDeployCosmetic(
  ws: WebSocket,
  cosmeticSku: string,
  x: number,
  z: number
): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "deployCosmetic", cosmeticSku, x, z }));
}

export function sendPlaceBall(ws: WebSocket, x: number, z: number): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "placeBall", x, z }));
}

/** worldcup: raise (or cancel) an open 1v1 Challenge above the player. */
export function sendSetChallenge(ws: WebSocket, active: boolean): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "setChallenge", active }));
}

/** worldcup: accept another player's open Challenge (starts a 1v1 Match). */
export function sendAcceptChallenge(ws: WebSocket, targetAddress: string): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "acceptChallenge", targetAddress }));
}

export function sendMosquitoTag(
  ws: WebSocket,
  action: "raise" | "cancel" | "join" | "leave" | "start"
): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "mosquitoTag", action }));
}

/** Wave at somebody in this room, or wave back. `noMore`: no more waves from them for a day. */
export function sendWave(ws: WebSocket, toAddress: string, noMore = false): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "wave", toAddress, ...(noMore && { noMore }) }));
}

/** A call to the community games on the server. False when it could not be sent. */
export function sendAddonCall(ws: WebSocket, call: AddonCall): boolean {
  if (ws.readyState !== WebSocket.OPEN) return false;
  ws.send(JSON.stringify({ type: "addonCall", ...call }));
  return true;
}

/** worldcup: leave the current 1v1 Match (forfeits to the opponent). */
export function sendLeaveMatch(ws: WebSocket): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "leaveMatch" }));
}

/** worldcup: ask to spectate a live 1v1 (drop into its stands). `matchId` is the pitch room id. */
export function sendRequestSpectate(ws: WebSocket, matchId: string): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "requestSpectate", matchId }));
}

/** directInvite: leave the Play Space (host's Leave button). */
export function sendCancelDirectInvite(ws: WebSocket): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: "cancelDirectInvite" }));
}

export type VoxelTextCommand =
  | { type: "placeVoxelText"; ref: number; fields: VoxelTextFields }
  | { type: "updateVoxelText"; ref: number; id: string; fields: Partial<VoxelTextFields> }
  | { type: "removeVoxelText"; ref: number; id: string };

/** False when the connection is down (nothing was sent). */
export function sendVoxelTextCommand(ws: WebSocket, cmd: VoxelTextCommand): boolean {
  if (ws.readyState !== WebSocket.OPEN) return false;
  ws.send(JSON.stringify(cmd));
  return true;
}

export function sendAchievementSignal(
  ws: WebSocket,
  kind:
    | "open_profile"
    | "open_wardrobe"
    | "send_emote"
    | "flag_emote"
    | "mine_cooldown_attempt"
    | "view_other_profile"
    | "open_shop"
    | "try_sale_display",
  detail?: { profileAddress?: string }
): void;
export function sendAchievementSignal(
  ws: WebSocket,
  kind: "open_signboard",
  detail: { signboardId: string; authorAddress: string }
): void;
export function sendAchievementSignal(
  ws: WebSocket,
  kind:
    | "open_profile"
    | "open_wardrobe"
    | "send_emote"
    | "flag_emote"
    | "open_signboard"
    | "mine_cooldown_attempt"
    | "view_other_profile"
    | "open_shop"
    | "try_sale_display",
  detail?: {
    signboardId?: string;
    authorAddress?: string;
    profileAddress?: string;
  }
): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  if (kind === "open_signboard") {
    if (!detail?.signboardId || !detail.authorAddress) return;
    ws.send(
      JSON.stringify({
        type: "achievementSignal",
        kind,
        signboardId: detail.signboardId,
        authorAddress: detail.authorAddress,
      })
    );
    return;
  }
  if (kind === "view_other_profile") {
    if (!detail?.profileAddress) return;
    ws.send(
      JSON.stringify({
        type: "achievementSignal",
        kind,
        profileAddress: detail.profileAddress,
      })
    );
    return;
  }
  ws.send(JSON.stringify({ type: "achievementSignal", kind }));
}
