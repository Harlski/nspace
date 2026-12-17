/**
 * The Shaper collection - aura and trail Looks built from procedural glyphs only.
 *
 * Each design is pure data: the renderer in `cosmeticPrefabFactory.ts` has no per-preset code.
 * Server-side metadata (label, Slot, price, rarity) lives in `server/src/shaperCatalog.ts`; a
 * parity test keeps both lists in sync.
 */
import type { AuraPrefabDef, TrailPrefabDef } from "./cosmeticPrefabRegistry.js";

// ---------------------------------------------------------------- Auras

/** Emberheart - smouldering flame-petal sigil with embers rising off the floor. */
export const AURA_SHAPER_EMBERHEART: AuraPrefabDef = {
  slot: "aura",
  presetId: "aura-shaper-emberheart",
  yOffset: 0.04,
  glow: { softSplat: true, tint: 0xff6a1a, opacity: 0.62, size: 2.3, pulseHz: 3.1 },
  twirl: {
    glyph: "sigilEmber",
    tint: 0xffa040,
    opacity: 0.85,
    size: 1.55,
    additive: true,
    spinHz: 0.18,
    pulseHz: 1.4,
    pulseScale: 0.08,
  },
  rise: [
    {
      sprite: { glyph: "ember", tint: 0xffb347, opacity: 1, size: 0.2 },
      count: 22,
      radius: 0.62,
      height: 1.7,
      periodSec: 2.1,
      direction: "up",
      sway: 0.08,
      swirl: 0.6,
    },
    {
      sprite: { glyph: "flame", tint: 0xff5a14, opacity: 0.9, size: 0.26 },
      count: 8,
      radius: 0.45,
      height: 0.8,
      periodSec: 1.3,
      direction: "up",
      sway: 0.04,
    },
  ],
};

/** Frostbloom - crystalline hex sigil, snow drifting down, slow cold ripples. */
export const AURA_SHAPER_FROSTBLOOM: AuraPrefabDef = {
  slot: "aura",
  presetId: "aura-shaper-frostbloom",
  yOffset: 0.04,
  glow: { softSplat: true, tint: 0x4cc9ff, opacity: 0.5, size: 2.4, pulseHz: 1.2 },
  twirl: {
    glyph: "sigilFrost",
    tint: 0xbff0ff,
    opacity: 0.9,
    size: 1.6,
    additive: true,
    spinHz: -0.06,
    pulseHz: 0.4,
    pulseScale: 0.05,
  },
  ripples: { count: 2, periodMs: 2600, minRadius: 0.5, maxRadius: 1.25, color: 0x9be7ff, opacity: 0.45 },
  rise: [
    {
      sprite: { glyph: "snowflake", tint: 0xe8fbff, opacity: 0.95, size: 0.2 },
      count: 18,
      radius: 0.75,
      height: 1.9,
      periodSec: 4.2,
      direction: "down",
      sway: 0.14,
      swirl: 0.25,
    },
  ],
};

/** Hexfield - Nimiq gold: nested counter-rotating hex sigils, hex motes and a light column. */
export const AURA_SHAPER_HEXFIELD: AuraPrefabDef = {
  slot: "aura",
  presetId: "aura-shaper-hexfield",
  yOffset: 0.04,
  glow: { softSplat: true, tint: 0xffb21a, opacity: 0.58, size: 2.45, pulseHz: 1.8 },
  twirl: {
    glyph: "sigilHex",
    tint: 0xffd36b,
    opacity: 0.9,
    size: 1.65,
    additive: true,
    spinHz: 0.1,
    pulseHz: 0.5,
    pulseScale: 0.04,
  },
  sigils: [
    {
      glyph: "hexRing",
      tint: 0xffc240,
      opacity: 0.55,
      size: 2.05,
      additive: true,
      spinHz: -0.07,
      pulseHz: 0.9,
      pulseScale: 0.06,
    },
  ],
  orbits: [
    {
      sprite: { glyph: "hexDot", tint: 0xffe08a, opacity: 1, size: 0.3 },
      count: 6,
      radius: 0.82,
      speedMul: 0.7,
    },
  ],
  beam: { tint: 0xffc23a, opacity: 0.32, height: 2.3, radius: 0.55, pulseHz: 0.8 },
};

/** Void Rift - inward-collapsing rings around a spiral sigil, dark stars whipping round. */
export const AURA_SHAPER_VOID_RIFT: AuraPrefabDef = {
  slot: "aura",
  presetId: "aura-shaper-void-rift",
  yOffset: 0.04,
  glow: { softSplat: true, tint: 0x6a1bff, opacity: 0.66, size: 2.2, pulseHz: 2.6 },
  twirl: {
    glyph: "sigilVoid",
    tint: 0xc38bff,
    opacity: 0.9,
    size: 1.5,
    additive: true,
    spinHz: -0.45,
    pulseHz: 0.8,
    pulseScale: 0.12,
  },
  ripples: { count: 3, periodMs: 1500, minRadius: 1.3, maxRadius: 0.25, color: 0xb070ff, opacity: 0.6 },
  orbits: [
    {
      sprite: { glyph: "sparkle", tint: 0xe6d2ff, opacity: 1, size: 0.34 },
      count: 9,
      radius: 0.78,
      speedMul: 2.4,
    },
    {
      sprite: { glyph: "ember", tint: 0x8a3dff, opacity: 1, size: 0.24 },
      count: 12,
      radius: 0.5,
      speedMul: -1.8,
    },
  ],
};

/** Sakura Drift - a blooming floor mandala and petals tumbling around you. */
export const AURA_SHAPER_SAKURA: AuraPrefabDef = {
  slot: "aura",
  presetId: "aura-shaper-sakura",
  yOffset: 0.04,
  glow: { softSplat: true, tint: 0xff7eb6, opacity: 0.48, size: 2.3, pulseHz: 1.4 },
  twirl: {
    glyph: "sigilBloom",
    tint: 0xffc2dc,
    opacity: 0.82,
    size: 1.55,
    additive: true,
    spinHz: 0.05,
    pulseHz: 0.35,
    pulseScale: 0.1,
  },
  rise: [
    {
      sprite: { glyph: "petal", tint: 0xffa6cc, opacity: 1, size: 0.22 },
      count: 16,
      radius: 0.85,
      height: 1.8,
      periodSec: 5,
      direction: "down",
      sway: 0.22,
      swirl: 0.7,
    },
  ],
};

/** Prismatic - legendary rainbow: storm sigil cycling through the hue wheel. */
export const AURA_SHAPER_PRISMATIC: AuraPrefabDef = {
  slot: "aura",
  presetId: "aura-shaper-prismatic",
  yOffset: 0.04,
  hueCycleHz: 0.12,
  glow: { softSplat: true, tint: 0xff4d4d, opacity: 0.55, size: 2.35, pulseHz: 2 },
  twirl: {
    glyph: "sigilStorm",
    tint: 0xffffff,
    opacity: 0.85,
    size: 1.55,
    additive: true,
    spinHz: 0.22,
    pulseHz: 0.7,
    pulseScale: 0.08,
  },
  orbits: [
    {
      sprite: { glyph: "sparkle", tint: 0xffffff, opacity: 1, size: 0.32 },
      count: 7,
      radius: 0.8,
      speedMul: 1.3,
    },
  ],
  beam: { tint: 0xffffff, opacity: 0.18, height: 1.8, radius: 0.5, pulseHz: 1.3 },
};

/** Tidecaller - a wave sigil, rings rolling outward and bubbles rising past you. */
export const AURA_SHAPER_TIDECALLER: AuraPrefabDef = {
  slot: "aura",
  presetId: "aura-shaper-tidecaller",
  yOffset: 0.04,
  glow: { softSplat: true, tint: 0x0fb5c9, opacity: 0.52, size: 2.4, pulseHz: 0.9 },
  twirl: {
    glyph: "sigilWave",
    tint: 0x8ff3ff,
    opacity: 0.85,
    size: 1.6,
    additive: true,
    spinHz: 0.09,
    pulseHz: 0.45,
    pulseScale: 0.06,
  },
  ripples: { count: 3, periodMs: 2200, minRadius: 0.45, maxRadius: 1.35, color: 0x5ee6ff, opacity: 0.5 },
  rise: [
    {
      sprite: { glyph: "bubble", tint: 0xd8fbff, opacity: 0.95, size: 0.22 },
      count: 14,
      radius: 0.7,
      height: 1.9,
      periodSec: 3.2,
      direction: "up",
      sway: 0.12,
      swirl: 0.3,
    },
  ],
};

/** Starfall - a constellation sigil under a slow shower of falling stars. */
export const AURA_SHAPER_STARFALL: AuraPrefabDef = {
  slot: "aura",
  presetId: "aura-shaper-starfall",
  yOffset: 0.04,
  glow: { softSplat: true, tint: 0x3b3bd6, opacity: 0.6, size: 2.35, pulseHz: 1.1 },
  twirl: {
    glyph: "sigilStar",
    tint: 0xdcd8ff,
    opacity: 0.88,
    size: 1.6,
    additive: true,
    spinHz: -0.05,
    pulseHz: 0.6,
    pulseScale: 0.05,
  },
  rise: [
    {
      sprite: { glyph: "star5", tint: 0xfff3b0, opacity: 1, size: 0.24 },
      count: 12,
      radius: 0.8,
      height: 2.1,
      periodSec: 3.6,
      direction: "down",
      sway: 0.05,
      swirl: 0.15,
    },
  ],
  orbits: [
    {
      sprite: { glyph: "sparkle", tint: 0xb9c2ff, opacity: 1, size: 0.26 },
      count: 5,
      radius: 0.85,
      speedMul: 0.6,
    },
  ],
};

/** Encore - music notes float up and spin around you. */
export const AURA_SHAPER_ENCORE: AuraPrefabDef = {
  slot: "aura",
  presetId: "aura-shaper-encore",
  yOffset: 0.04,
  glow: { softSplat: true, tint: 0xe0359b, opacity: 0.45, size: 2.2, pulseHz: 2.4 },
  twirl: {
    glyph: "ring",
    tint: 0xff9ad5,
    opacity: 0.7,
    size: 1.45,
    additive: true,
    spinHz: 0,
    pulseHz: 2.4,
    pulseScale: 0.14,
  },
  rise: [
    {
      sprite: { glyph: "note", tint: 0xffd1ec, opacity: 1, size: 0.3 },
      count: 8,
      radius: 0.7,
      height: 1.6,
      periodSec: 2.6,
      direction: "up",
      sway: 0.15,
      swirl: 0.5,
    },
  ],
  orbits: [
    {
      sprite: { glyph: "note", tint: 0x8fe7ff, opacity: 1, size: 0.28 },
      count: 3,
      radius: 0.8,
      speedMul: 1.2,
    },
  ],
};

/** Yuletide - a holly wreath underfoot, red and green lights circling you, snow falling. */
export const AURA_SHAPER_YULETIDE: AuraPrefabDef = {
  slot: "aura",
  presetId: "aura-shaper-yuletide",
  yOffset: 0.04,
  glow: { softSplat: true, tint: 0x14a44a, opacity: 0.5, size: 2.3, pulseHz: 0.8 },
  twirl: {
    glyph: "sigilWreath",
    tint: 0x3ddc6a,
    opacity: 0.9,
    size: 1.6,
    additive: true,
    spinHz: 0.05,
    pulseHz: 0.5,
    pulseScale: 0.04,
  },
  sigils: [{ glyph: "ring", tint: 0xff3348, opacity: 0.55, size: 1.95, additive: true, spinHz: 0, pulseHz: 1.6, pulseScale: 0.05 }],
  orbits: [
    { sprite: { glyph: "bulb", tint: 0xff2d3f, opacity: 1, size: 0.26, additive: true }, count: 5, radius: 0.82, speedMul: 0.55 },
    { sprite: { glyph: "bulb", tint: 0x3dff6e, opacity: 1, size: 0.26, additive: true }, count: 5, radius: 0.95, speedMul: -0.55 },
  ],
  rise: [
    {
      sprite: { glyph: "snowflake", tint: 0xffffff, opacity: 0.95, size: 0.16 },
      count: 12,
      radius: 0.75,
      height: 2,
      periodSec: 4,
      direction: "down",
      sway: 0.1,
      swirl: 0.2,
    },
  ],
};

export const SHAPER_AURA_PRESETS: ReadonlyArray<AuraPrefabDef> = [
  AURA_SHAPER_EMBERHEART,
  AURA_SHAPER_FROSTBLOOM,
  AURA_SHAPER_HEXFIELD,
  AURA_SHAPER_VOID_RIFT,
  AURA_SHAPER_SAKURA,
  AURA_SHAPER_PRISMATIC,
  AURA_SHAPER_TIDECALLER,
  AURA_SHAPER_STARFALL,
  AURA_SHAPER_ENCORE,
  AURA_SHAPER_YULETIDE,
];

// ---------------------------------------------------------------- Trails

/** Comet Tail - bright blue-white streak with sparkles lifting off it. */
export const TRAIL_SHAPER_COMET: TrailPrefabDef = {
  slot: "trail",
  presetId: "trail-shaper-comet",
  movementGated: true,
  spawnIntervalMs: 80,
  groundTtlMs: 950,
  groundStep: 0.18,
  groundMaxPerTick: 18,
  groundY: 0.05,
  groundSize: 1.05,
  ground: {
    splat: { tint: 0x3fb4ff, opacity: 0.7, size: 1.05 },
    glow: { glyph: "soft", tint: 0xd8f3ff, opacity: 0.35, size: 0.6, scale: 0.55, additive: true },
  },
  rise: { sprite: { glyph: "sparkle", tint: 0xffffff, opacity: 1, size: 0.22 }, every: 3, height: 0.55, drift: 0.2 },
};

/** Ember Steps - glowing footprints that smoulder and shed embers. */
export const TRAIL_SHAPER_EMBER_STEPS: TrailPrefabDef = {
  slot: "trail",
  presetId: "trail-shaper-ember-steps",
  movementGated: true,
  spawnIntervalMs: 120,
  groundTtlMs: 1400,
  groundStep: 0.42,
  groundMaxPerTick: 6,
  groundY: 0.05,
  groundSize: 0.42,
  footprints: { offset: 0.13 },
  ground: {
    orientToMotion: true,
    sprite: { glyph: "footprint", tint: 0xff7a1f, opacity: 0.9, size: 0.42, additive: true },
    glow: { glyph: "soft", tint: 0xff3d00, opacity: 0.4, size: 0.42, scale: 1.8, additive: true },
  },
  rise: { sprite: { glyph: "ember", tint: 0xffc04a, opacity: 1, size: 0.16 }, every: 1, height: 0.8, drift: 0.12 },
};

/** Prism Ribbon - a continuous ribbon whose colour walks the rainbow as you move. */
export const TRAIL_SHAPER_PRISM: TrailPrefabDef = {
  slot: "trail",
  presetId: "trail-shaper-prism",
  movementGated: true,
  spawnIntervalMs: 80,
  groundTtlMs: 1400,
  groundStep: 0.16,
  groundMaxPerTick: 20,
  groundY: 0.05,
  groundSize: 0.85,
  hueCycle: { hz: 0.6, saturation: 1, lightness: 0.55 },
  ground: {
    splat: { tint: 0xffffff, opacity: 0.8, size: 0.9 },
  },
  rise: { sprite: { glyph: "sparkle", tint: 0xffffff, opacity: 0.9, size: 0.18 }, every: 5, height: 0.4, drift: 0.25 },
};

/** Frost Prints - snowflakes crystallise where you step and linger before melting. */
export const TRAIL_SHAPER_FROST: TrailPrefabDef = {
  slot: "trail",
  presetId: "trail-shaper-frost",
  movementGated: true,
  spawnIntervalMs: 110,
  groundTtlMs: 1800,
  groundStep: 0.34,
  groundMaxPerTick: 8,
  groundY: 0.05,
  groundSize: 0.5,
  scatter: 0.14,
  ground: {
    sprite: { glyph: "snowflake", tint: 0xd6f6ff, opacity: 0.95, size: 0.5, additive: true },
    glow: { glyph: "soft", tint: 0x3fb8ff, opacity: 0.32, size: 0.5, scale: 1.7, additive: true },
  },
};

/** Petal Path - scattered blossoms in three pinks that tumble where you walk. */
export const TRAIL_SHAPER_PETALS: TrailPrefabDef = {
  slot: "trail",
  presetId: "trail-shaper-petals",
  movementGated: true,
  spawnIntervalMs: 110,
  groundTtlMs: 1600,
  groundStep: 0.22,
  groundMaxPerTick: 10,
  groundY: 0.05,
  groundSize: 0.3,
  scatter: 0.3,
  palette: [0xff8fc0, 0xffc4dc, 0xff5c9e, 0xfff0f6],
  ground: {
    sprite: { glyph: "petal", tint: 0xff8fc0, opacity: 0.95, size: 0.3 },
  },
  rise: { sprite: { glyph: "petal", tint: 0xffb3d3, opacity: 0.95, size: 0.18 }, every: 4, height: 0.5, drift: 0.3 },
};

/** Starlight Steps - little stars land where you step and twinkle out. */
export const TRAIL_SHAPER_STARLIGHT: TrailPrefabDef = {
  slot: "trail",
  presetId: "trail-shaper-starlight",
  movementGated: true,
  spawnIntervalMs: 120,
  groundTtlMs: 1300,
  groundStep: 0.38,
  groundMaxPerTick: 6,
  groundY: 0.05,
  groundSize: 0.38,
  footprints: { offset: 0.12 },
  palette: [0xfff3b0, 0xffe066, 0xcfd8ff],
  ground: {
    sprite: { glyph: "star5", tint: 0xfff3b0, opacity: 0.95, size: 0.38, additive: true },
    glow: { glyph: "soft", tint: 0x7d8bff, opacity: 0.35, size: 0.38, scale: 1.8, additive: true },
  },
  rise: { sprite: { glyph: "sparkle", tint: 0xffffff, opacity: 1, size: 0.16 }, every: 2, height: 0.5, drift: 0.15 },
};

/** Bubble Wake - a fizz of bubbles that pop up behind you. */
export const TRAIL_SHAPER_BUBBLE_WAKE: TrailPrefabDef = {
  slot: "trail",
  presetId: "trail-shaper-bubble-wake",
  movementGated: true,
  spawnIntervalMs: 90,
  groundTtlMs: 900,
  groundStep: 0.2,
  groundMaxPerTick: 10,
  groundY: 0.05,
  groundSize: 0.28,
  scatter: 0.22,
  palette: [0xbfefff, 0xffd6f5, 0xd9ffe8],
  ground: {
    sprite: { glyph: "bubble", tint: 0xbfefff, opacity: 0.85, size: 0.28 },
  },
  rise: { sprite: { glyph: "bubble", tint: 0xe6fbff, opacity: 0.9, size: 0.22 }, every: 1, height: 0.9, drift: 0.18 },
};

/** Hexwalk - Nimiq-gold hexes light up under every step. */
export const TRAIL_SHAPER_HEXWALK: TrailPrefabDef = {
  slot: "trail",
  presetId: "trail-shaper-hexwalk",
  movementGated: true,
  spawnIntervalMs: 110,
  groundTtlMs: 1700,
  groundStep: 0.36,
  groundMaxPerTick: 6,
  groundY: 0.05,
  groundSize: 0.55,
  ground: {
    sprite: { glyph: "hexRing", tint: 0xffc23a, opacity: 0.95, size: 0.55, additive: true },
    glow: { glyph: "hexDot", tint: 0xffe08a, opacity: 0.55, size: 0.55, scale: 0.45, additive: true },
  },
  rise: { sprite: { glyph: "hexDot", tint: 0xffd36b, opacity: 1, size: 0.14 }, every: 2, height: 0.7, drift: 0.1 },
};

/** Merry Steps - red, green and gold Christmas bulbs light up where you walk. */
export const TRAIL_SHAPER_MERRY: TrailPrefabDef = {
  slot: "trail",
  presetId: "trail-shaper-merry",
  movementGated: true,
  spawnIntervalMs: 110,
  groundTtlMs: 1500,
  groundStep: 0.3,
  groundMaxPerTick: 7,
  groundY: 0.05,
  groundSize: 0.36,
  scatter: 0.16,
  palette: [0xff2d3f, 0x2fe06a, 0xffd54a, 0xff2d3f, 0x2fe06a],
  ground: {
    sprite: { glyph: "bulb", tint: 0xff2d3f, opacity: 1, size: 0.36, additive: true },
    glow: { glyph: "soft", tint: 0xfff1c4, opacity: 0.3, size: 0.36, scale: 1.6, additive: true },
  },
  rise: { sprite: { glyph: "snowflake", tint: 0xffffff, opacity: 0.9, size: 0.14 }, every: 3, height: 0.5, drift: 0.15 },
};

export const SHAPER_TRAIL_PRESETS: ReadonlyArray<TrailPrefabDef> = [
  TRAIL_SHAPER_COMET,
  TRAIL_SHAPER_EMBER_STEPS,
  TRAIL_SHAPER_PRISM,
  TRAIL_SHAPER_FROST,
  TRAIL_SHAPER_PETALS,
  TRAIL_SHAPER_STARLIGHT,
  TRAIL_SHAPER_BUBBLE_WAKE,
  TRAIL_SHAPER_HEXWALK,
  TRAIL_SHAPER_MERRY,
];
