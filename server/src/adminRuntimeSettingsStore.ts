import fs from "node:fs";
import path from "node:path";
import { checkStoreFile } from "./storeGuard.js";
import {
  invalidateStreamObserverAllowlistCache,
} from "./streamObserverAllowlist.js";
import { DEFAULT_LAND_PRICING, type LandPricing } from "./land/pricing.js";
import { DATA_FOLDER } from "./dataFolder.js";
import { HALL_GAMES, hallGameSwitch, type HallGameSwitch } from "./hall/catalog.js";

function storeFilePath(): string {
  return process.env.ADMIN_RUNTIME_SETTINGS_FILE
    ? path.resolve(process.env.ADMIN_RUNTIME_SETTINGS_FILE)
    : path.join(DATA_FOLDER, "admin-runtime-settings.json");
}

export type AdminRuntimeSettings = {
  /** When true, signed-in players may set their own username. When false, only admins may assign names (moderation API or own wallet as admin). */
  playerUsernameSelfServiceEnabled: boolean;
  /** Comma-separated Nimiq wallets allowed for cinema `?stream=1` (merged with `STREAM_OBSERVER_ADDRESSES` env). */
  streamObserverAddresses: string;
  /**
   * Nimiq Pay first-contact tutorial. Off by default; also requires env
   * `TUTORIAL_ENABLED=1` (env unset/0 hard-disables regardless of this flag).
   */
  tutorialEnabled: boolean;
  /**
   * Player-facing Shop. On by default; still hard-closed when `SHOP_ENABLED=0`.
   */
  shopEnabled: boolean;
  /**
   * Automatic and person-opened Mining Challenges. Off until an admin enables it,
   * so a deploy does not pause mining.
   */
  miningChallengeEnabled: boolean;
  /**
   * When true, a game admin can open a Mining Challenge on their own wallet from
   * the in-game Admin menu. Does not challenge other players.
   */
  miningChallengeAdminSelfCheck: boolean;
  /**
   * The Shaper: `off`, `admin` (system admins only, for testing) or `on` (everyone, while the
   * Shop is open). `null` = never set here: follow deploy env `SHAPER_ENABLED`.
   */
  shaperMode: ShaperModeSetting | null;
  /** The Land map: like `shaperMode`, falling back to deploy env `LAND_ENABLED`. */
  landMode: LandModeSetting | null;
  /** Paid membership: `off`, `admin` (admins only, for testing) or `on`. Off until an admin opens it. */
  membershipMode: ShaperModeSetting;
  /** Friends and parties, homes, experiences, the World map and the Experience Hall (`connected/access.ts`). Off until an admin opens them. */
  friendsMode: ShaperModeSetting;
  homesMode: ShaperModeSetting;
  coursesMode: ShaperModeSetting;
  atlasMode: ShaperModeSetting;
  hallMode: ShaperModeSetting;
  /** The Arcade, and playing in it without an account (`guests/`). `admin`: admins can visit it, and try it as a guest. */
  guestMode: ShaperModeSetting;
  /** Undo while building: like `shaperMode`, falling back to deploy env `BUILD_UNDO_ENABLED`. */
  buildUndoMode: BuildUndoModeSetting | null;
  /** Land: what rooms without a price of their own charge. Set in `/admin/land`. */
  landDefaults: LandPricing;
  /** The Public Rooms hall (`directory`) and its Commons door. On by default. */
  publicRoomsHallEnabled: boolean;
  /**
   * Holiday decorations: `auto` follows the calendar in `holidayCalendar.ts`, `off` hides
   * them, a theme name shows that theme on any date.
   */
  holidayMode: HolidayModeSetting;
  /** Day and night in the Hub and the Commons (`dayNight.ts`). */
  dayNightMode: DayNightModeSetting;
  /** Room Recording: keep what every room is told, to look back on it (ADR 0032). */
  roomRecordingEnabled: boolean;
  /** Pointer Trail and Player View: where the mouse was and what was on screen. */
  playTraceEnabled: boolean;
  /** An AI service may read how people play when an admin asks it to (ADR 0033). */
  aiReviewEnabled: boolean;
  /** Players can block a person (`playerBlocks.ts`). */
  playerBlocksEnabled: boolean;
} & Record<HallGameSwitch, ShaperModeSetting>;

/** Plain switches that are off until an admin turns them on. */
export const PLAIN_SWITCHES = ["roomRecordingEnabled", "playTraceEnabled", "aiReviewEnabled", "playerBlocksEnabled"] as const;

/** One for each game of the Experience Hall. */
const HALL_GAME_SWITCHES = HALL_GAMES.map((g) => hallGameSwitch(g.id));
export const CONNECTED_MODES = ["friendsMode", "homesMode", "coursesMode", "atlasMode", "hallMode", "guestMode", ...HALL_GAME_SWITCHES] as const;
export type ConnectedModeKey = (typeof CONNECTED_MODES)[number];

/** `auto` follows the clock, `fast` is a one-minute day for testing, the rest stand still. */
const DAY_NIGHT_MODES = ["auto", "fast", "day", "sunset", "night", "sunrise", "off"] as const;
export type DayNightModeSetting = (typeof DAY_NIGHT_MODES)[number];

export function parseDayNightModeSetting(v: unknown): DayNightModeSetting | null {
  return DAY_NIGHT_MODES.includes(v as DayNightModeSetting) ? (v as DayNightModeSetting) : null;
}

/** On everywhere but the live server, where an admin decides. */
export function defaultDayNightMode(nodeEnv: string | undefined): DayNightModeSetting {
  return nodeEnv === "production" ? "off" : "auto";
}

export type HolidayModeSetting = "auto" | "off" | "christmas" | "new-year";

export function parseHolidayModeSetting(v: unknown): HolidayModeSetting | null {
  return v === "auto" || v === "off" || v === "christmas" || v === "new-year" ? v : null;
}

export type ShaperModeSetting = "off" | "admin" | "on";

export function parseShaperModeSetting(v: unknown): ShaperModeSetting | null {
  return v === "off" || v === "admin" || v === "on" ? v : null;
}

export type LandModeSetting = ShaperModeSetting;
export type BuildUndoModeSetting = ShaperModeSetting;

export const parseLandModeSetting: (v: unknown) => LandModeSetting | null = parseShaperModeSetting;

const DEFAULTS: AdminRuntimeSettings = {
  playerUsernameSelfServiceEnabled: true,
  streamObserverAddresses: "",
  tutorialEnabled: false,
  shopEnabled: true,
  miningChallengeEnabled: false,
  miningChallengeAdminSelfCheck: true,
  shaperMode: null,
  landMode: null,
  membershipMode: "off",
  friendsMode: "off",
  homesMode: "off",
  coursesMode: "off",
  atlasMode: "off",
  hallMode: "off",
  guestMode: "off",
  ...(Object.fromEntries(HALL_GAME_SWITCHES.map((key) => [key, "off"])) as Record<HallGameSwitch, "off">),
  buildUndoMode: null,
  landDefaults: DEFAULT_LAND_PRICING,
  publicRoomsHallEnabled: true,
  holidayMode: "auto",
  dayNightMode: defaultDayNightMode(process.env.NODE_ENV),
  roomRecordingEnabled: false,
  playTraceEnabled: false,
  aiReviewEnabled: false,
  playerBlocksEnabled: false,
};

type StoreFile = { settings: AdminRuntimeSettings };

function ensureDir(): void {
  const dir = path.dirname(storeFilePath());
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function readStore(): StoreFile {
  if (!fs.existsSync(storeFilePath())) return { settings: { ...DEFAULTS } };
  try {
    const raw = fs.readFileSync(storeFilePath(), "utf8");
    const j = JSON.parse(raw) as unknown;
    if (!j || typeof j !== "object") return { settings: { ...DEFAULTS } };
    const o = j as Record<string, unknown>;
    const s = o.settings;
    if (!s || typeof s !== "object") return { settings: { ...DEFAULTS } };
    const merged: AdminRuntimeSettings = {
      ...DEFAULTS,
      ...(s as Partial<AdminRuntimeSettings>),
    };
    merged.playerUsernameSelfServiceEnabled =
      Boolean((s as AdminRuntimeSettings).playerUsernameSelfServiceEnabled);
    merged.streamObserverAddresses =
      typeof (s as AdminRuntimeSettings).streamObserverAddresses === "string"
        ? (s as AdminRuntimeSettings).streamObserverAddresses
        : DEFAULTS.streamObserverAddresses;
    merged.tutorialEnabled = Boolean(
      (s as AdminRuntimeSettings).tutorialEnabled ?? DEFAULTS.tutorialEnabled
    );
    merged.shopEnabled = Boolean(
      (s as AdminRuntimeSettings).shopEnabled ?? DEFAULTS.shopEnabled
    );
    merged.miningChallengeEnabled = Boolean(
      (s as AdminRuntimeSettings).miningChallengeEnabled ??
        DEFAULTS.miningChallengeEnabled
    );
    merged.miningChallengeAdminSelfCheck = Boolean(
      (s as AdminRuntimeSettings).miningChallengeAdminSelfCheck ??
        DEFAULTS.miningChallengeAdminSelfCheck
    );
    merged.shaperMode = parseShaperModeSetting((s as AdminRuntimeSettings).shaperMode);
    merged.landMode = parseLandModeSetting((s as AdminRuntimeSettings).landMode);
    merged.membershipMode =
      parseShaperModeSetting((s as AdminRuntimeSettings).membershipMode) ?? DEFAULTS.membershipMode;
    for (const key of CONNECTED_MODES) {
      merged[key] = parseShaperModeSetting((s as AdminRuntimeSettings)[key]) ?? DEFAULTS[key];
    }
    merged.buildUndoMode = parseShaperModeSetting((s as AdminRuntimeSettings).buildUndoMode);
    merged.landDefaults = { ...DEFAULT_LAND_PRICING, ...(s as Partial<AdminRuntimeSettings>).landDefaults };
    merged.publicRoomsHallEnabled =
      (s as AdminRuntimeSettings).publicRoomsHallEnabled !== false;
    merged.holidayMode =
      parseHolidayModeSetting((s as AdminRuntimeSettings).holidayMode) ?? DEFAULTS.holidayMode;
    merged.dayNightMode =
      parseDayNightModeSetting((s as AdminRuntimeSettings).dayNightMode) ?? DEFAULTS.dayNightMode;
    for (const key of PLAIN_SWITCHES) merged[key] = (s as AdminRuntimeSettings)[key] === true;
    return { settings: merged };
  } catch {
    checkStoreFile(storeFilePath());
    return { settings: { ...DEFAULTS } };
  }
}

function writeStore(data: StoreFile): void {
  ensureDir();
  const file = storeFilePath();
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 0), "utf8");
  fs.renameSync(tmp, file);
  hotSettingsCache = null;
}

/**
 * Cached read for hot paths (room checks run per message / tick); the file
 * is re-read at most every 5 s and immediately after a save through this module.
 */
let hotSettingsCache: { file: string; at: number; value: AdminRuntimeSettings } | null = null;

function hotSettings(): AdminRuntimeSettings {
  const file = storeFilePath();
  const now = Date.now();
  if (hotSettingsCache && hotSettingsCache.file === file && now - hotSettingsCache.at < 5000) {
    return hotSettingsCache.value;
  }
  const value = readStore().settings;
  hotSettingsCache = { file, at: now, value };
  return value;
}

export function getShaperModeSetting(): ShaperModeSetting | null {
  return hotSettings().shaperMode;
}

export function getLandModeSetting(): LandModeSetting | null {
  return hotSettings().landMode;
}

export function getMembershipModeSetting(): ShaperModeSetting {
  return hotSettings().membershipMode;
}

export function getConnectedModeSetting(key: ConnectedModeKey): ShaperModeSetting {
  return hotSettings()[key];
}

export function getBuildUndoModeSetting(): BuildUndoModeSetting | null {
  return hotSettings().buildUndoMode;
}

export function getLandDefaults(): LandPricing {
  return hotSettings().landDefaults;
}

export function isPublicRoomsHallEnabled(): boolean {
  return hotSettings().publicRoomsHallEnabled;
}

export function getHolidayModeSetting(): HolidayModeSetting {
  return hotSettings().holidayMode;
}

export function getDayNightModeSetting(): DayNightModeSetting {
  return hotSettings().dayNightMode;
}

export function isRoomRecordingEnabled(): boolean {
  return hotSettings().roomRecordingEnabled;
}

export function isPlayTraceEnabled(): boolean {
  return hotSettings().playTraceEnabled;
}

export function isPlayerBlocksEnabled(): boolean {
  return hotSettings().playerBlocksEnabled;
}

export function getAdminRuntimeSettings(): AdminRuntimeSettings {
  return { ...readStore().settings };
}

export function patchAdminRuntimeSettings(
  patch: Partial<AdminRuntimeSettings>
): AdminRuntimeSettings {
  const cur = readStore().settings;
  const next: AdminRuntimeSettings = {
    ...cur,
    ...patch,
  };
  if (patch.playerUsernameSelfServiceEnabled !== undefined) {
    next.playerUsernameSelfServiceEnabled = Boolean(patch.playerUsernameSelfServiceEnabled);
  }
  if (patch.streamObserverAddresses !== undefined) {
    next.streamObserverAddresses = patch.streamObserverAddresses;
  }
  if (patch.tutorialEnabled !== undefined) {
    next.tutorialEnabled = Boolean(patch.tutorialEnabled);
  }
  if (patch.shopEnabled !== undefined) {
    next.shopEnabled = Boolean(patch.shopEnabled);
  }
  if (patch.miningChallengeEnabled !== undefined) {
    next.miningChallengeEnabled = Boolean(patch.miningChallengeEnabled);
  }
  if (patch.miningChallengeAdminSelfCheck !== undefined) {
    next.miningChallengeAdminSelfCheck = Boolean(patch.miningChallengeAdminSelfCheck);
  }
  if (patch.shaperMode !== undefined) {
    next.shaperMode = parseShaperModeSetting(patch.shaperMode);
  }
  if (patch.landMode !== undefined) {
    next.landMode = parseLandModeSetting(patch.landMode);
  }
  if (patch.membershipMode !== undefined) {
    next.membershipMode = parseShaperModeSetting(patch.membershipMode) ?? cur.membershipMode;
  }
  for (const key of CONNECTED_MODES) {
    if (patch[key] !== undefined) next[key] = parseShaperModeSetting(patch[key]) ?? cur[key];
  }
  if (patch.buildUndoMode !== undefined) {
    next.buildUndoMode = parseShaperModeSetting(patch.buildUndoMode);
  }
  if (patch.publicRoomsHallEnabled !== undefined) {
    next.publicRoomsHallEnabled = Boolean(patch.publicRoomsHallEnabled);
  }
  if (patch.holidayMode !== undefined) {
    next.holidayMode = parseHolidayModeSetting(patch.holidayMode) ?? cur.holidayMode;
  }
  if (patch.dayNightMode !== undefined) {
    next.dayNightMode = parseDayNightModeSetting(patch.dayNightMode) ?? cur.dayNightMode;
  }
  for (const key of PLAIN_SWITCHES) if (patch[key] !== undefined) next[key] = patch[key] === true;
  writeStore({ settings: next });
  if (patch.streamObserverAddresses !== undefined) {
    invalidateStreamObserverAllowlistCache();
  }
  return next;
}
