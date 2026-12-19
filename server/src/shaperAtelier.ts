/**
 * The Atelier: the code-defined layout of The Shaper room (`cosmetic-gallery`, join SPACER).
 *
 * One vendor (Hexley, behind the counter at the back), a station per slot and a walkway from
 * the entry at the front:
 *
 *                [ counter ] Hexley         Nameplates
 *   Auras            Fitting Mirror        Bubbles
 *   Trails           Featured pedestal     Usables
 *                         Entry
 *
 * Stations are told apart by their floor tint and mannequins, not by signs; every place a
 * player can stand to act (try-on spots, Hexley's counter, the mirror) gets a floor marker.
 *
 * Everything here is static (re-applied on every welcome, like the Wilds zones): floor tints,
 * No-Walk tiles for the furniture, mannequin positions and interaction spots. The client draws
 * the furniture and Hexley from {@link AtelierWire}; mannequins reuse the gallery showcase path.
 */
import { listCosmeticPresets, type CosmeticSlot } from "./cosmeticPresets.js";
import { SHAPER_CATALOG, type ShaperCatalogRow } from "./shaperCatalog.js";

export const ATELIER_BOUNDS = { minX: -22, maxX: 22, minZ: -17, maxZ: 17 } as const;

/** Door tile under the entry arch, back to the Hub. */
export const ATELIER_EXIT_DOOR = { x: 0, z: 17 } as const;

/** Players arrive at the entry, facing the counter. */
export const ATELIER_SPAWN = { x: 0, z: 15 } as const;

export type AtelierStationKind =
  | "aura"
  | "trail"
  | "nameplate"
  | "chatBubble"
  | "deployable";

export type AtelierInteractKind = "vendor" | "mirror";

/** Which vendor-menu tab a station / interaction opens. */
export type AtelierTab =
  | "featured"
  | "aura"
  | "trail"
  | "nameplate"
  | "chatBubble"
  | "deployable"
  | "earned";

export type AtelierShowcaseWire = {
  id: string;
  presetId: string;
  label: string;
  slot: CosmeticSlot;
  fakeAddress: string;
  x: number;
  z: number;
  /** Height the mannequin stands at (the featured one stands on its pedestal). */
  y?: number;
  kind: "mannequin" | "floor";
  trailPaceTiles?: number;
  tryOnX?: number;
  tryOnZ?: number;
};

export type AtelierStationWire = {
  kind: AtelierStationKind;
  title: string;
  /** Centre of the station's floor pad. */
  x: number;
  z: number;
  /** Half-extents of the pad in tiles. */
  hx: number;
  hz: number;
  /** Accent colour (0xRRGGBB). */
  color: number;
  tab: AtelierTab;
};

export type AtelierInteractWire = {
  id: string;
  kind: AtelierInteractKind;
  label: string;
  x: number;
  z: number;
  radius: number;
  tab: AtelierTab;
};

export type AtelierWire = {
  version: 1;
  npc: { name: string; title: string; x: number; z: number; fakeAddress: string };
  counter: { x0: number; x1: number; z: number };
  mirror: { x: number; z: number };
  pedestal: { x: number; z: number };
  /** Entry arch over the exit door. */
  entry: { x: number; z: number };
  stations: AtelierStationWire[];
  interacts: AtelierInteractWire[];
};

/** The vendor's display name (shown over his head, on the prompt and in the Vendor Menu). */
export const ATELIER_NPC_NAME = "Hexley";

export const ATELIER_NPC_ADDRESS = "NQ07SHAPERMIRAVENDOR0000000000000000";

const COUNTER = { x0: -2, x1: 2, z: -15 } as const;
/** Hexley stands in front of his counter, facing the room (on a tile centre). */
const NPC_Z = COUNTER.z + 1;
const MIRROR = { x: 0, z: -9 } as const;
const PEDESTAL = { x: 0, z: 2 } as const;
/** Top of the pedestal; the featured mannequin stands on it. */
const PEDESTAL_TOP_Y = 0.3;

const AURA_CENTER = { x: -12, z: -9 } as const;
const AURA_RADIUS = 5.5;
/** Two rows of runway lanes; mannequins pace +z from the start of their lane. */
const TRAIL_LANES_X = [-19, -16, -13, -10, -7] as const;
const TRAIL_ROWS_Z = [3, 10] as const;
const TRAIL_PACE = 4.5;
const NAMEPLATE_SPOTS = [
  { x: 6, z: -14 },
  { x: 10, z: -14 },
  { x: 14, z: -14 },
  { x: 18, z: -14 },
  // Second row is staggered so the labels don't stack on the row behind.
  { x: 4, z: -10 },
  { x: 8, z: -10 },
  { x: 12, z: -10 },
  { x: 16, z: -10 },
  { x: 20, z: -10 },
] as const;
const BUBBLE_SPOTS = [
  { x: 5, z: -5 },
  { x: 9, z: -5 },
  { x: 13, z: -5 },
  { x: 17, z: -5 },
  { x: 7, z: -1 },
  { x: 11, z: -1 },
  { x: 15, z: -1 },
  { x: 19, z: -1 },
] as const;
const USABLE_SPOTS = [
  { x: 6, z: 4 },
  { x: 10, z: 4 },
  { x: 14, z: 4 },
  { x: 18, z: 4 },
  { x: 6, z: 8 },
  { x: 10, z: 8 },
  { x: 14, z: 8 },
  { x: 18, z: 8 },
  { x: 6, z: 12 },
  { x: 10, z: 12 },
  { x: 14, z: 12 },
  { x: 18, z: 12 },
] as const;

/** What the pedestal shows when there is no Daily Deal (nothing published yet). */
const FEATURED_FALLBACK_PRESET = "aura-shaper-prismatic";

/** The pedestal's item: today's Shaper Daily Deal, labelled with its old and new price (NIM). */
export type AtelierFeatured = { presetId: string; listPriceNim?: string; priceNim?: string };

/** Canvas labels have no strikethrough style: overlay U+0336 on each character. */
function struck(text: string): string {
  return [...text].map((c) => `${c}\u0336`).join("");
}

function fakeAddress(tag: string, index: number): string {
  const slug = (tag.replace(/[^a-zA-Z0-9]/g, "").toUpperCase() + "XXXXXXXX").slice(0, 8);
  return `NQ07ATEL${slug}${String(index).padStart(2, "0")}00000000000000000000`.slice(0, 36);
}

function rowsFor(slot: CosmeticSlot): ShaperCatalogRow[] {
  const known = new Set(listCosmeticPresets().map((p) => p.presetId));
  return SHAPER_CATALOG.filter((r) => r.slot === slot && known.has(r.presetId)).sort(
    (a, b) => a.sortOrder - b.sortOrder
  );
}

/** Mannequins (and usable floor demos) for every Shaper Look, placed at its station. */
export function buildAtelierShowcases(featuredPick?: AtelierFeatured | null): AtelierShowcaseWire[] {
  const out: AtelierShowcaseWire[] = [];
  let index = 0;
  /**
   * Players stand on whole tiles, so every mannequin and its try-on spot sit on tile centres:
   * the mannequin on (x, z) rounded, its try-on tile `tryDz` tiles in front (+z, towards the
   * camera) unless the station says otherwise.
   */
  const push = (
    row: ShaperCatalogRow,
    rawX: number,
    rawZ: number,
    extra: Partial<AtelierShowcaseWire> & { tryDz?: number } = {}
  ): void => {
    const { tryDz = 1, ...rest } = extra;
    const x = Math.round(rawX);
    const z = Math.round(rawZ);
    out.push({
      id: `atelier-${row.presetId}`,
      presetId: row.presetId,
      label: row.displayName,
      slot: row.slot,
      fakeAddress: fakeAddress(row.presetId.replace(/^.*-shaper-/, ""), index++),
      x,
      z,
      kind: row.slot === "deployable" ? "floor" : "mannequin",
      tryOnX: x,
      tryOnZ: z + tryDz,
      ...rest,
    });
  };

  const auras = rowsFor("aura");
  auras.forEach((row, i) => {
    const a = (i / Math.max(1, auras.length)) * Math.PI * 2 - Math.PI / 2;
    push(row, AURA_CENTER.x + Math.cos(a) * AURA_RADIUS, AURA_CENTER.z + Math.sin(a) * AURA_RADIUS);
  });

  rowsFor("trail").forEach((row, i) => {
    const x = TRAIL_LANES_X[i % TRAIL_LANES_X.length]!;
    const z = TRAIL_ROWS_Z[Math.floor(i / TRAIL_LANES_X.length) % TRAIL_ROWS_Z.length]!;
    // Trail mannequins pace away from you along +z, so you stand at the start of the lane.
    push(row, x, z, { trailPaceTiles: TRAIL_PACE, tryDz: -1 });
  });

  rowsFor("nameplate").forEach((row, i) => {
    const s = NAMEPLATE_SPOTS[i % NAMEPLATE_SPOTS.length]!;
    push(row, s.x, s.z);
  });

  rowsFor("chatBubble").forEach((row, i) => {
    const s = BUBBLE_SPOTS[i % BUBBLE_SPOTS.length]!;
    push(row, s.x, s.z);
  });

  rowsFor("deployable").forEach((row, i) => {
    const s = USABLE_SPOTS[i % USABLE_SPOTS.length]!;
    push(row, s.x, s.z);
  });

  const featuredId = featuredPick?.presetId ?? FEATURED_FALLBACK_PRESET;
  const featured = SHAPER_CATALOG.find((r) => r.presetId === featuredId);
  if (featured) {
    const list = featuredPick?.listPriceNim;
    const now = featuredPick?.priceNim;
    out.push({
      id: "atelier-featured",
      presetId: featured.presetId,
      label: list && now ? `${featured.displayName} · ${struck(list)} ${now} NIM` : featured.displayName,
      slot: featured.slot,
      fakeAddress: fakeAddress("featured", 99),
      x: PEDESTAL.x,
      z: PEDESTAL.z,
      y: PEDESTAL_TOP_Y,
      kind: featured.slot === "deployable" ? "floor" : "mannequin",
      tryOnX: PEDESTAL.x,
      tryOnZ: PEDESTAL.z + 1,
    });
  }
  return out;
}

export function buildAtelierWire(): AtelierWire {
  return {
    version: 1,
    npc: {
      name: ATELIER_NPC_NAME,
      title: "The Shaper",
      x: 0,
      z: NPC_Z,
      fakeAddress: ATELIER_NPC_ADDRESS,
    },
    counter: { ...COUNTER },
    mirror: { ...MIRROR },
    pedestal: { ...PEDESTAL },
    entry: { ...ATELIER_EXIT_DOOR },
    stations: [
      { kind: "aura", title: "Auras", x: AURA_CENTER.x, z: AURA_CENTER.z, hx: 7, hz: 7, color: 0xa78bfa, tab: "aura" },
      { kind: "trail", title: "Trails", x: -13, z: 8.5, hx: 7.5, hz: 6.5, color: 0x38bdf8, tab: "trail" },
      { kind: "nameplate", title: "Nameplates", x: 12, z: -12, hx: 9.6, hz: 3.4, color: 0xfbbf24, tab: "nameplate" },
      { kind: "chatBubble", title: "Bubbles", x: 12, z: -3, hx: 8.6, hz: 3.4, color: 0xf472b6, tab: "chatBubble" },
      { kind: "deployable", title: "Usables", x: 12, z: 8, hx: 7.6, hz: 5.6, color: 0x34d399, tab: "deployable" },
    ],
    interacts: [
      { id: "vendor", kind: "vendor", label: `Talk to ${ATELIER_NPC_NAME}`, x: 0, z: NPC_Z + 1, radius: 0.6, tab: "featured" },
      { id: "mirror", kind: "mirror", label: "Use the Fitting Mirror", x: MIRROR.x, z: MIRROR.z, radius: 0.6, tab: "aura" },
    ],
  };
}

/** Furniture tiles players walk around (counter + shelf, Hexley, pedestal). */
export function atelierBlockedTiles(): Array<{ x: number; z: number }> {
  const out: Array<{ x: number; z: number }> = [];
  for (let x = COUNTER.x0; x <= COUNTER.x1; x++) {
    out.push({ x, z: COUNTER.z });
    out.push({ x, z: COUNTER.z - 1 });
    out.push({ x, z: COUNTER.z - 2 });
  }
  // Hexley's own tile, so nobody walks through him.
  out.push({ x: 0, z: Math.round(NPC_Z) });
  out.push({ x: PEDESTAL.x, z: PEDESTAL.z });
  return out;
}

const FLOOR_BASE = 0x2a2238;
const FLOOR_AISLE = 0x3b2f52;

/** Floor tint: dark velvet room, a lighter aisle from the entry to the counter, station pads. */
export function atelierFloorColors(): Array<{ x: number; z: number; colorRgb: number }> {
  const colors = new Map<string, { x: number; z: number; colorRgb: number }>();
  const set = (x: number, z: number, colorRgb: number): void => {
    colors.set(`${x},${z}`, { x, z, colorRgb });
  };
  for (let x = ATELIER_BOUNDS.minX; x <= ATELIER_BOUNDS.maxX; x++) {
    for (let z = ATELIER_BOUNDS.minZ; z <= ATELIER_BOUNDS.maxZ; z++) set(x, z, FLOOR_BASE);
  }
  for (let z = COUNTER.z + 1; z <= ATELIER_BOUNDS.maxZ; z++) {
    for (let x = -1; x <= 1; x++) set(x, z, FLOOR_AISLE);
  }
  const wire = buildAtelierWire();
  for (const s of wire.stations) {
    const tint = mix(FLOOR_BASE, s.color, 0.28);
    const edge = mix(FLOOR_BASE, s.color, 0.55);
    const x0 = Math.ceil(s.x - s.hx);
    const x1 = Math.floor(s.x + s.hx);
    const z0 = Math.ceil(s.z - s.hz);
    const z1 = Math.floor(s.z + s.hz);
    for (let x = x0; x <= x1; x++) {
      for (let z = z0; z <= z1; z++) {
        const onEdge = x === x0 || x === x1 || z === z0 || z === z1;
        set(x, z, onEdge ? edge : tint);
      }
    }
  }
  // Trail runway: a bright strip under each lane.
  for (const lz of TRAIL_ROWS_Z) {
    for (const lx of TRAIL_LANES_X) {
      for (let z = lz; z <= Math.round(lz + TRAIL_PACE); z++) {
        set(lx, z, mix(FLOOR_BASE, 0x38bdf8, 0.45));
      }
    }
  }
  set(MIRROR.x, MIRROR.z, 0x9fb7d9);
  return [...colors.values()];
}

function mix(a: number, b: number, t: number): number {
  const ch = (v: number, s: number) => (v >> s) & 0xff;
  const m = (s: number) => Math.round(ch(a, s) + (ch(b, s) - ch(a, s)) * t);
  return (m(16) << 16) | (m(8) << 8) | m(0);
}
