/** Wire payload for the dev-only Preset Gallery room (`cosmetic-gallery` / join code SPACER). */

export type CosmeticGallerySlot =
  | "aura"
  | "nameplate"
  | "chatBubble"
  | "trail"
  | "deployable";

export type CosmeticGalleryShowcaseWire = {
  id: string;
  presetId: string;
  label: string;
  slot: CosmeticGallerySlot;
  fakeAddress: string;
  x: number;
  z: number;
  /** Height the mannequin stands at (the Atelier's featured one is on a pedestal). */
  y?: number;
  kind: "mannequin" | "floor";
  /** Trail mannequins pace this many tiles along +X and back. */
  trailPaceTiles?: number;
  /** Stand here (south of the mannequin) to try on - gallery room only. */
  tryOnX?: number;
  tryOnZ?: number;
  /** Pedestal only: today's deal price in NIM (decimal strings), drawn as a tag above the head. */
  price?: { was: string; now: string };
};

/** Vendor-menu tab a station / interaction opens. */
export type AtelierTab =
  | "featured"
  | "aura"
  | "trail"
  | "nameplate"
  | "chatBubble"
  | "deployable"
  | "earned";

export type AtelierStationWire = {
  kind: "aura" | "trail" | "nameplate" | "chatBubble" | "deployable";
  title: string;
  x: number;
  z: number;
  hx: number;
  hz: number;
  color: number;
  tab: AtelierTab;
};

export type AtelierInteractWire = {
  id: string;
  kind: "vendor" | "mirror";
  label: string;
  x: number;
  z: number;
  radius: number;
  tab: AtelierTab;
};

/** The Atelier layout of The Shaper (server `shaperAtelier.ts`). */
export type AtelierWire = {
  version: 1;
  npc: { name: string; title: string; x: number; z: number; fakeAddress: string };
  counter: { x0: number; x1: number; z: number };
  mirror: { x: number; z: number };
  pedestal: { x: number; z: number };
  entry: { x: number; z: number };
  stations: AtelierStationWire[];
  interacts: AtelierInteractWire[];
};

export type CosmeticGalleryWire = {
  showcases: CosmeticGalleryShowcaseWire[];
  atelier?: AtelierWire;
};

/** Join code for the in-world cosmetic shop (The Shaper room). */
export const COSMETIC_SHOP_JOIN_CODE = "SPACER";

/** Resolved room id of The Shaper (server `cosmetic-gallery`); used to detect arrival. */
export const COSMETIC_SHOP_ROOM_ID = "cosmetic-gallery";

/** Camera zoom (ortho half-height) on entering The Shaper: about a third of the room in view. */
export const SHAPER_ENTRY_ZOOM_FRUSTUM = 16;

/** True when a resolved room id is The Shaper. */
export function isCosmeticShopRoomId(roomId: string): boolean {
  return roomId.trim().toLowerCase() === COSMETIC_SHOP_ROOM_ID;
}
