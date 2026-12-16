/**
 * The Atelier: the code-defined layout of The Shaper room (`cosmetic-gallery`, join SPACER).
 *
 * One vendor (Hexley, behind the counter at the back), a station per slot and a walkway from
 * the entry at the front:
 *
 *        Trophy  [ Hexley's counter ]       Nameplate Wall
 *   Aura Circle      Fitting Mirror        Bubble Booth
 *   Trail Runway     Featured pedestal     Usables Workshop
 *                         Entry
 *
 * Everything here is static (re-applied on every welcome, like the Wilds zones): floor tints,
 * No-Walk tiles for the furniture, mannequin positions and interaction spots. The client draws
 * the furniture and Hexley from {@link AtelierWire}; mannequins reuse the gallery showcase path.
 */
import { listCosmeticPresets, type CosmeticSlot } from "./cosmeticPresets.js";
import { SHAPER_CATALOG, type ShaperCatalogRow } from "./shaperCatalog.js";

export const ATELIER_BOUNDS = { minX: -11, maxX: 11, minZ: -8, maxZ: 8 } as const;

/** Door tile under the entry arch, back to the Hub. */
export const ATELIER_EXIT_DOOR = { x: 0, z: 8 } as const;

/** Players arrive at the entry, facing the counter. */
export const ATELIER_SPAWN = { x: 0, z: 6 } as const;

export type AtelierStationKind =
  | "aura"
  | "trail"
  | "nameplate"
  | "chatBubble"
  | "deployable"
  | "featured";

export type AtelierInteractKind = "vendor" | "mirror" | "trophy";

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
  kind: "mannequin" | "floor";
  trailPaceTiles?: number;
  tryOnX?: number;
  tryOnZ?: number;
};

export type AtelierStationWire = {
  kind: AtelierStationKind;
  title: string;
  /** Centre of the station's floor pad (sign floats above it). */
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
  trophy: { x0: number; x1: number; z: number };
  mirror: { x: number; z: number };
  pedestal: { x: number; z: number };
  stations: AtelierStationWire[];
  interacts: AtelierInteractWire[];
};

/** The vendor's display name (shown over his head, on the prompt and in the Vendor Menu). */
export const ATELIER_NPC_NAME = "Hexley";

export const ATELIER_NPC_ADDRESS = "NQ07SHAPERMIRAVENDOR0000000000000000";

const COUNTER = { x0: -2, x1: 2, z: -6 } as const;
const TROPHY = { x0: -5, x1: -4, z: -7 } as const;
const MIRROR = { x: 0, z: -3 } as const;
const PEDESTAL = { x: 0, z: 1 } as const;

const AURA_CENTER = { x: -7, z: -4 } as const;
const AURA_RADIUS = 2.4;
const TRAIL_LANES_X = [-10.2, -8.4, -6.6, -4.8, -3] as const;
const TRAIL_LANE_Z = 1.5;
const TRAIL_PACE = 4.5;
const NAMEPLATE_SPOTS = [
  { x: 3.5, z: -7.2 },
  { x: 6.2, z: -7.2 },
  { x: 8.9, z: -7.2 },
  { x: 4.85, z: -5.2 },
  { x: 7.55, z: -5.2 },
] as const;
const BUBBLE_SPOTS = [
  { x: 5.5, z: -1.4 },
  { x: 8.7, z: -1.4 },
  { x: 4.2, z: 0.9 },
  { x: 7.1, z: 0.9 },
  { x: 10, z: 0.9 },
] as const;
const USABLE_SPOTS = [
  { x: 4.5, z: 3.5 },
  { x: 7, z: 3.5 },
  { x: 9.5, z: 3.5 },
  { x: 4.5, z: 6 },
  { x: 7, z: 6 },
  { x: 9.5, z: 6 },
] as const;

/** Featured pedestal shows the collection's legendary aura. */
const FEATURED_PRESET = "aura-shaper-prismatic";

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
export function buildAtelierShowcases(): AtelierShowcaseWire[] {
  const out: AtelierShowcaseWire[] = [];
  let index = 0;
  const push = (
    row: ShaperCatalogRow,
    x: number,
    z: number,
    extra: Partial<AtelierShowcaseWire> = {}
  ): void => {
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
      tryOnZ: z + 1.1,
      ...extra,
    });
  };

  const auras = rowsFor("aura");
  auras.forEach((row, i) => {
    const a = (i / Math.max(1, auras.length)) * Math.PI * 2 - Math.PI / 2;
    push(
      row,
      round2(AURA_CENTER.x + Math.cos(a) * AURA_RADIUS),
      round2(AURA_CENTER.z + Math.sin(a) * AURA_RADIUS)
    );
  });

  rowsFor("trail").forEach((row, i) => {
    const x = TRAIL_LANES_X[i % TRAIL_LANES_X.length]!;
    push(row, x, TRAIL_LANE_Z, {
      trailPaceTiles: TRAIL_PACE,
      tryOnZ: TRAIL_LANE_Z - 1.1,
    });
  });

  rowsFor("nameplate").forEach((row, i) => {
    const s = NAMEPLATE_SPOTS[i % NAMEPLATE_SPOTS.length]!;
    push(row, s.x, s.z, { tryOnZ: s.z + 0.9 });
  });

  rowsFor("chatBubble").forEach((row, i) => {
    const s = BUBBLE_SPOTS[i % BUBBLE_SPOTS.length]!;
    push(row, s.x, s.z);
  });

  rowsFor("deployable").forEach((row, i) => {
    const s = USABLE_SPOTS[i % USABLE_SPOTS.length]!;
    push(row, s.x, s.z, { tryOnZ: s.z + 1 });
  });

  const featured = SHAPER_CATALOG.find((r) => r.presetId === FEATURED_PRESET);
  if (featured) {
    out.push({
      id: "atelier-featured",
      presetId: featured.presetId,
      label: `Featured: ${featured.displayName}`,
      slot: featured.slot,
      fakeAddress: fakeAddress("featured", 99),
      x: PEDESTAL.x,
      z: PEDESTAL.z,
      kind: "mannequin",
      tryOnX: PEDESTAL.x,
      tryOnZ: PEDESTAL.z + 1.3,
    });
  }
  return out;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function buildAtelierWire(): AtelierWire {
  return {
    version: 1,
    npc: {
      name: ATELIER_NPC_NAME,
      title: "The Shaper",
      x: 0,
      z: COUNTER.z - 1,
      fakeAddress: ATELIER_NPC_ADDRESS,
    },
    counter: { ...COUNTER },
    trophy: { ...TROPHY },
    mirror: { ...MIRROR },
    pedestal: { ...PEDESTAL },
    stations: [
      { kind: "aura", title: "Aura Circle", x: AURA_CENTER.x, z: AURA_CENTER.z, hx: 3.2, hz: 3.2, color: 0xa78bfa, tab: "aura" },
      { kind: "trail", title: "Trail Runway", x: -6.6, z: 3.9, hx: 4.4, hz: 3, color: 0x38bdf8, tab: "trail" },
      { kind: "nameplate", title: "Nameplate Wall", x: 6.25, z: -6, hx: 4, hz: 1.9, color: 0xfbbf24, tab: "nameplate" },
      { kind: "chatBubble", title: "Bubble Booth", x: 7.1, z: 0, hx: 3.8, hz: 2, color: 0xf472b6, tab: "chatBubble" },
      { kind: "deployable", title: "Usables Workshop", x: 7, z: 5.1, hx: 3.6, hz: 2.4, color: 0x34d399, tab: "deployable" },
      { kind: "featured", title: "Today's Featured", x: PEDESTAL.x, z: PEDESTAL.z, hx: 1.2, hz: 1.2, color: 0xf9a8d4, tab: "featured" },
    ],
    interacts: [
      { id: "vendor", kind: "vendor", label: `Talk to ${ATELIER_NPC_NAME}`, x: 0, z: COUNTER.z + 1.2, radius: 2.4, tab: "featured" },
      { id: "mirror", kind: "mirror", label: "Use the Fitting Mirror", x: MIRROR.x, z: MIRROR.z, radius: 1.2, tab: "aura" },
      { id: "trophy", kind: "trophy", label: "Trophy Case: earned Looks", x: (TROPHY.x0 + TROPHY.x1) / 2, z: TROPHY.z + 1.3, radius: 1.5, tab: "earned" },
    ],
  };
}

/** Furniture tiles players walk around (counter + Hexley's back room + trophy case + pedestal). */
export function atelierBlockedTiles(): Array<{ x: number; z: number }> {
  const out: Array<{ x: number; z: number }> = [];
  for (let x = COUNTER.x0; x <= COUNTER.x1; x++) {
    out.push({ x, z: COUNTER.z });
    out.push({ x, z: COUNTER.z - 1 });
    out.push({ x, z: COUNTER.z - 2 });
  }
  for (let x = TROPHY.x0; x <= TROPHY.x1; x++) out.push({ x, z: TROPHY.z });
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
    if (s.kind === "featured") continue;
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
  for (const lx of TRAIL_LANES_X) {
    const x = Math.round(lx);
    for (let z = Math.round(TRAIL_LANE_Z); z <= Math.round(TRAIL_LANE_Z + TRAIL_PACE); z++) {
      set(x, z, mix(FLOOR_BASE, 0x38bdf8, 0.45));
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
