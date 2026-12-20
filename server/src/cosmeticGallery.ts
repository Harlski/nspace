/**
 * The Shaper room identity (join code SPACER) and retired auto Preset gallery helpers.
 * In-world merchandising uses Sale Displays (ADR 0015); welcome no longer injects the
 * one-showcase-per-Preset grid.
 */
import {
  listCosmeticPresets,
  type CosmeticPreset,
  type CosmeticSlot,
} from "./cosmeticPresets.js";
import { getShaperModeSetting } from "./adminRuntimeSettingsStore.js";
import { isAdmin } from "./config.js";
import { normalizeJoinCode } from "./joinCode.js";
import { isShopPubliclyOpen } from "./shopAccess.js";
import {
  ATELIER_BOUNDS,
  ATELIER_SPAWN,
  buildAtelierShowcases,
  buildAtelierWire,
  type AtelierFeatured,
  type AtelierWire,
} from "./shaperAtelier.js";

export const COSMETIC_GALLERY_ROOM_ID = "cosmetic-gallery";
export const COSMETIC_GALLERY_JOIN_CODE = "SPACER";

/** The Atelier layout (see `shaperAtelier.ts`). */
export const COSMETIC_GALLERY_BOUNDS = ATELIER_BOUNDS;

/** Visitor spawn at the Atelier entry, facing Hexley's counter. */
export const COSMETIC_GALLERY_DEFAULT_SPAWN = ATELIER_SPAWN;

/** Parallel lanes along map length (+Z); tighter spacing between lanes (+X). */
const TRAIL_LANE_SPACING = 1.8;
const TRAIL_LANE_Z_MIN = -14;
const TRAIL_LANE_Z_MAX = 26;
/** How far each trail mannequin paces along +Z from its lane start (quarter of map length). */
const TRAIL_PACE_SPAN = (TRAIL_LANE_Z_MAX - TRAIL_LANE_Z_MIN) / 4;
/** Tiles south of lane start where the try-on prompt appears. */
const TRY_ON_SOUTH_OFFSET = 2.2;

const OTHER_COLUMNS = 3;
const OTHER_COLUMN_SPACING = 5;
const OTHER_ROW_SPACING = 5;
const OTHER_ORIGIN_X = -8;
const OTHER_ORIGIN_Z = 0;

export type CosmeticGalleryShowcaseWire = {
  id: string;
  presetId: string;
  label: string;
  slot: CosmeticSlot;
  fakeAddress: string;
  x: number;
  z: number;
  kind: "mannequin" | "floor";
  trailPaceTiles?: number;
  tryOnX?: number;
  tryOnZ?: number;
};

export type CosmeticGalleryWire = {
  showcases: CosmeticGalleryShowcaseWire[];
  /** The Atelier furniture, vendor NPC and interaction spots. */
  atelier?: AtelierWire;
};

/**
 * Who can use The Shaper. `public` = everyone (still requires Shop open); `admin` = system
 * admins only, for testing in production (players see it exactly as if it were off, admins can
 * enter and buy even while the Shop is closed); `off`.
 *
 * Set live in `/admin/settings`. Until it has been set there, deploy env `SHAPER_ENABLED`
 * decides: `1` = public, `admin` = admin, anything else = off.
 */
export type ShaperMode = "public" | "admin" | "off";

export function shaperModeFromEnv(): ShaperMode {
  const v = String(process.env.SHAPER_ENABLED ?? "").trim().toLowerCase();
  if (v === "1" || v === "on") return "public";
  if (v === "admin") return "admin";
  return "off";
}

export function shaperMode(): ShaperMode {
  const setting = getShaperModeSetting();
  if (setting === "on") return "public";
  if (setting === "admin" || setting === "off") return setting;
  return shaperModeFromEnv();
}

/**
 * The Shaper (room id `cosmetic-gallery`, join code `SPACER`) is the player-facing in-world
 * cosmetic showroom. True when the room exists at all (public or admin-only); who may enter
 * is `canEnterShaper`. It is not listed in the public room browser. While not publicly
 * reachable, shaper-dependent achievements show Temporarily unavailable.
 */
export function isCosmeticGalleryEnabled(): boolean {
  return shaperMode() !== "off";
}

/** Open to players: public mode and Shop open. Drives the Chamber door and achievements. */
export function isShaperReachable(): boolean {
  return shaperMode() === "public" && isShopPubliclyOpen();
}

/** Whether this wallet may enter The Shaper / buy from it right now. */
export function canEnterShaper(address: string | null | undefined): boolean {
  if (isShaperReachable()) return true;
  return shaperMode() === "admin" && Boolean(address) && isAdmin(String(address));
}

export function isCosmeticGalleryRoom(roomId: string): boolean {
  if (!isCosmeticGalleryEnabled()) return false;
  return roomId.trim().toLowerCase() === COSMETIC_GALLERY_ROOM_ID;
}

/** Join code `SPACER` → room id, for wallets allowed in (`canEnterShaper`). */
export function resolveCosmeticGalleryJoinCode(raw: string, address?: string | null): string | null {
  if (!canEnterShaper(address)) return null;
  if (normalizeJoinCode(raw) !== COSMETIC_GALLERY_JOIN_CODE) return null;
  return COSMETIC_GALLERY_ROOM_ID;
}

export function galleryFakeAddress(presetId: string, index: number): string {
  const slug = presetId.replace(/[^a-zA-Z0-9]/g, "").slice(0, 8);
  const padded = (slug + "xxxxxxxx").slice(0, 8);
  const idx = String(index).padStart(2, "0");
  return `NQ07GALL${padded}${idx}PRESET00000000`.slice(0, 36);
}

function pushShowcase(
  showcases: CosmeticGalleryShowcaseWire[],
  preset: CosmeticPreset,
  index: number,
  x: number,
  z: number,
  opts?: {
    trailPaceTiles?: number;
    tryOnX?: number;
    tryOnZ?: number;
  }
): void {
  const deployable = preset.slot === "deployable";
  showcases.push({
    id: `gallery-${preset.presetId}`,
    presetId: preset.presetId,
    label: preset.label,
    slot: preset.slot,
    fakeAddress: galleryFakeAddress(preset.presetId, index),
    x,
    z,
    kind: deployable ? "floor" : "mannequin",
    ...(opts?.trailPaceTiles ? { trailPaceTiles: opts.trailPaceTiles } : {}),
    ...(opts?.tryOnX !== undefined ? { tryOnX: opts.tryOnX } : {}),
    ...(opts?.tryOnZ !== undefined ? { tryOnZ: opts.tryOnZ } : {}),
  });
}

export function buildCosmeticGalleryPayload(): CosmeticGalleryWire {
  const presets = listCosmeticPresets();
  const trails = presets.filter((p) => p.slot === "trail");
  const others = presets.filter((p) => p.slot !== "trail");
  const showcases: CosmeticGalleryShowcaseWire[] = [];
  let index = 0;

  const trailCount = trails.length;
  const trailSpan = Math.max(0, (trailCount - 1) * TRAIL_LANE_SPACING);
  const trailOriginX = -trailSpan / 2;
  for (let i = 0; i < trails.length; i++) {
    const laneX = trailOriginX + i * TRAIL_LANE_SPACING;
    pushShowcase(showcases, trails[i]!, index++, laneX, TRAIL_LANE_Z_MIN, {
      trailPaceTiles: TRAIL_PACE_SPAN,
      tryOnX: laneX,
      tryOnZ: TRAIL_LANE_Z_MIN - TRY_ON_SOUTH_OFFSET,
    });
  }

  for (let i = 0; i < others.length; i++) {
    const preset = others[i]!;
    const col = i % OTHER_COLUMNS;
    const row = Math.floor(i / OTHER_COLUMNS);
    const ox = OTHER_ORIGIN_X + col * OTHER_COLUMN_SPACING;
    const oz = OTHER_ORIGIN_Z + row * OTHER_ROW_SPACING;
    pushShowcase(showcases, preset, index++, ox, oz, {
      tryOnX: ox,
      tryOnZ: oz + TRY_ON_SOUTH_OFFSET,
    });
  }

  return { showcases };
}

export function cosmeticGalleryWelcomeExtras(
  roomId: string,
  /** Today's Daily Deal for the pedestal (`dailyShaperDealFeatured()`); static fallback when absent. */
  featured?: AtelierFeatured | null
): { cosmeticGallery?: CosmeticGalleryWire } {
  // The Atelier: code-defined mannequins per Shaper Look plus the vendor (Hexley). Curated Sale
  // Displays (ADR 0015) still work on top of it.
  if (!isCosmeticGalleryRoom(roomId)) return {};
  return {
    cosmeticGallery: { showcases: buildAtelierShowcases(featured), atelier: buildAtelierWire() },
  };
}
