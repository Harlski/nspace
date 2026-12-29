/**
 * The Shaper room identity (join code SPACER) and who may enter. In-world merchandising uses
 * the Atelier mannequins and Sale Displays (ADR 0015).
 */
import type { CosmeticSlot } from "./cosmeticPresets.js";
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
