/**
 * The Shaper collection - shop-unlockable cosmetics (Cosmetic Unlock with NIM).
 *
 * Code-defined: each row names its Preset (rendered on the client from
 * `client/src/cosmetics/shaperPrefabs.ts` / `cosmeticLooks.ts`), a Rarity and a launch price.
 * `seedShaperCatalog()` creates any missing Catalog Entry at boot; after that the row belongs to
 * operators (`/admin/cosmetics`) - price, copy, Draft / Published / Archived edits are never
 * overwritten by a later boot.
 *
 * Achievement rewards stay in `achievementDefinitions.ts` (`ACHIEVEMENT_REWARD_CATALOG`).
 */
import type { CosmeticPreset, CosmeticRarity, DeployDefaults } from "./cosmeticPresets.js";

export const SHAPER_COLLECTION = "The Shaper";
export const SHAPER_SEED_ACTOR = "SYSTEM:SHAPER";

/** Launch price per Rarity (whole NIM). Operators can reprice any row later. */
export const SHAPER_RARITY_PRICE_NIM: Record<CosmeticRarity, number> = {
  common: 10,
  rare: 25,
  epic: 50,
  legendary: 100,
};

export type ShaperCatalogRow = {
  cosmeticSku: string;
  presetId: string;
  slot: CosmeticPreset["slot"];
  displayName: string;
  description: string;
  rarity: CosmeticRarity;
  sortOrder: number;
  deployDefaults?: DeployDefaults;
};

const usable = (cooldownSec: number, durationSec: number, roomCap = 4): DeployDefaults => ({
  cooldownSec,
  durationSec,
  roomCap,
  deployRange: 4,
});

export const SHAPER_CATALOG: ReadonlyArray<ShaperCatalogRow> = [
  // Auras
  {
    cosmeticSku: "shaper-aura-emberheart",
    presetId: "aura-shaper-emberheart",
    slot: "aura",
    displayName: "Emberheart",
    description: "A smouldering flame sigil with embers drifting up around you.",
    rarity: "epic",
    sortOrder: 100,
  },
  {
    cosmeticSku: "shaper-aura-frostbloom",
    presetId: "aura-shaper-frostbloom",
    slot: "aura",
    displayName: "Frostbloom",
    description: "A crystal sigil, cold ripples, and snow falling where you stand.",
    rarity: "rare",
    sortOrder: 110,
  },
  {
    cosmeticSku: "shaper-aura-hexfield",
    presetId: "aura-shaper-hexfield",
    slot: "aura",
    displayName: "Hexfield",
    description: "Gold hex sigils turning against each other under a column of light.",
    rarity: "legendary",
    sortOrder: 120,
  },
  {
    cosmeticSku: "shaper-aura-void-rift",
    presetId: "aura-shaper-void-rift",
    slot: "aura",
    displayName: "Void Rift",
    description: "Rings collapse inward around a spinning spiral while dark stars circle you.",
    rarity: "epic",
    sortOrder: 130,
  },
  {
    cosmeticSku: "shaper-aura-sakura",
    presetId: "aura-shaper-sakura",
    slot: "aura",
    displayName: "Sakura Drift",
    description: "A blooming floor mandala with petals tumbling around you.",
    rarity: "rare",
    sortOrder: 140,
  },
  {
    cosmeticSku: "shaper-aura-prismatic",
    presetId: "aura-shaper-prismatic",
    slot: "aura",
    displayName: "Prismatic",
    description: "A storm sigil that cycles through every colour of the rainbow.",
    rarity: "legendary",
    sortOrder: 150,
  },
  {
    cosmeticSku: "shaper-aura-tidecaller",
    presetId: "aura-shaper-tidecaller",
    slot: "aura",
    displayName: "Tidecaller",
    description: "A wave sigil, rings rolling outward and bubbles rising past you.",
    rarity: "rare",
    sortOrder: 160,
  },
  {
    cosmeticSku: "shaper-aura-starfall",
    presetId: "aura-shaper-starfall",
    slot: "aura",
    displayName: "Starfall",
    description: "A star sigil under a slow shower of falling stars.",
    rarity: "epic",
    sortOrder: 170,
  },
  {
    cosmeticSku: "shaper-aura-encore",
    presetId: "aura-shaper-encore",
    slot: "aura",
    displayName: "Encore",
    description: "Music notes float up and spin around you.",
    rarity: "common",
    sortOrder: 180,
  },
  {
    cosmeticSku: "shaper-aura-yuletide",
    presetId: "aura-shaper-yuletide",
    slot: "aura",
    displayName: "Yuletide",
    description: "A holly wreath at your feet, red and green lights circling you and snow falling.",
    rarity: "epic",
    sortOrder: 190,
  },
  // Trails
  {
    cosmeticSku: "shaper-trail-comet",
    presetId: "trail-shaper-comet",
    slot: "trail",
    displayName: "Comet Tail",
    description: "A bright blue streak with sparkles lifting off behind you.",
    rarity: "rare",
    sortOrder: 200,
  },
  {
    cosmeticSku: "shaper-trail-ember-steps",
    presetId: "trail-shaper-ember-steps",
    slot: "trail",
    displayName: "Ember Steps",
    description: "Glowing footprints that smoulder and throw off embers.",
    rarity: "epic",
    sortOrder: 210,
  },
  {
    cosmeticSku: "shaper-trail-prism",
    presetId: "trail-shaper-prism",
    slot: "trail",
    displayName: "Prism Ribbon",
    description: "A ribbon that runs through the rainbow as you walk.",
    rarity: "legendary",
    sortOrder: 220,
  },
  {
    cosmeticSku: "shaper-trail-frost",
    presetId: "trail-shaper-frost",
    slot: "trail",
    displayName: "Frost Prints",
    description: "Snowflakes form where you step and stay a moment before melting.",
    rarity: "rare",
    sortOrder: 230,
  },
  {
    cosmeticSku: "shaper-trail-petals",
    presetId: "trail-shaper-petals",
    slot: "trail",
    displayName: "Petal Path",
    description: "Pink petals scatter behind you as you walk.",
    rarity: "common",
    sortOrder: 240,
  },
  {
    cosmeticSku: "shaper-trail-starlight",
    presetId: "trail-shaper-starlight",
    slot: "trail",
    displayName: "Starlight Steps",
    description: "Little stars land where you step and twinkle out.",
    rarity: "rare",
    sortOrder: 250,
  },
  {
    cosmeticSku: "shaper-trail-bubble-wake",
    presetId: "trail-shaper-bubble-wake",
    slot: "trail",
    displayName: "Bubble Wake",
    description: "A fizz of bubbles that pop up behind you.",
    rarity: "common",
    sortOrder: 260,
  },
  {
    cosmeticSku: "shaper-trail-hexwalk",
    presetId: "trail-shaper-hexwalk",
    slot: "trail",
    displayName: "Hexwalk",
    description: "Nimiq-gold hexes light up under every step.",
    rarity: "legendary",
    sortOrder: 270,
  },
  {
    cosmeticSku: "shaper-trail-merry",
    presetId: "trail-shaper-merry",
    slot: "trail",
    displayName: "Merry Steps",
    description: "Red, green and gold Christmas lights glow where you walk.",
    rarity: "rare",
    sortOrder: 280,
  },
  // Nameplates
  {
    cosmeticSku: "shaper-nameplate-gilded",
    presetId: "nameplate-shaper-gilded",
    slot: "nameplate",
    displayName: "Gilded Crest",
    description: "Midnight blue with a gold rim and star caps.",
    rarity: "epic",
    sortOrder: 300,
  },
  {
    cosmeticSku: "shaper-nameplate-neon-circuit",
    presetId: "nameplate-shaper-neon-circuit",
    slot: "nameplate",
    displayName: "Neon Circuit",
    description: "A magenta-to-cyan neon tube with circuit traces at each end.",
    rarity: "rare",
    sortOrder: 310,
  },
  {
    cosmeticSku: "shaper-nameplate-frostbite",
    presetId: "nameplate-shaper-frostbite",
    slot: "nameplate",
    displayName: "Frostbite",
    description: "A frosted ice plate with snowflake caps.",
    rarity: "rare",
    sortOrder: 320,
  },
  {
    cosmeticSku: "shaper-nameplate-inferno",
    presetId: "nameplate-shaper-inferno",
    slot: "nameplate",
    displayName: "Inferno",
    description: "Dark red and gold with a flame at each end.",
    rarity: "epic",
    sortOrder: 330,
  },
  {
    cosmeticSku: "shaper-nameplate-hexcore",
    presetId: "nameplate-shaper-hexcore",
    slot: "nameplate",
    displayName: "Hexcore",
    description: "Nimiq gold on a hex-mesh plate with hexagon caps.",
    rarity: "legendary",
    sortOrder: 340,
  },
  {
    cosmeticSku: "shaper-nameplate-sakura",
    presetId: "nameplate-shaper-sakura",
    slot: "nameplate",
    displayName: "Sakura",
    description: "Soft pink with cherry blossoms at either end.",
    rarity: "rare",
    sortOrder: 350,
  },
  {
    cosmeticSku: "shaper-nameplate-cosmos",
    presetId: "nameplate-shaper-cosmos",
    slot: "nameplate",
    displayName: "Cosmos",
    description: "Deep space, a nebula edge and a star on each side.",
    rarity: "epic",
    sortOrder: 360,
  },
  {
    cosmeticSku: "shaper-nameplate-tidal",
    presetId: "nameplate-shaper-tidal",
    slot: "nameplate",
    displayName: "Tidal",
    description: "Ocean teal with a drop at each end.",
    rarity: "common",
    sortOrder: 370,
  },
  {
    cosmeticSku: "shaper-nameplate-holly",
    presetId: "nameplate-shaper-holly",
    slot: "nameplate",
    displayName: "Holly",
    description: "Evergreen with a red-and-gold trim and holly sprigs at each end.",
    rarity: "rare",
    sortOrder: 380,
  },
  // Chat bubbles
  {
    cosmeticSku: "shaper-bubble-comic",
    presetId: "bubble-shaper-comic",
    slot: "chatBubble",
    displayName: "Comic Pop",
    description: "A bold yellow comic panel with halftone dots.",
    rarity: "rare",
    sortOrder: 400,
  },
  {
    cosmeticSku: "shaper-bubble-terminal",
    presetId: "bubble-shaper-terminal",
    slot: "chatBubble",
    displayName: "Terminal",
    description: "Green monospace text on a black screen with scanlines.",
    rarity: "rare",
    sortOrder: 410,
  },
  {
    cosmeticSku: "shaper-bubble-bubblegum",
    presetId: "bubble-shaper-bubblegum",
    slot: "chatBubble",
    displayName: "Bubblegum",
    description: "A glossy pink bubble.",
    rarity: "common",
    sortOrder: 430,
  },
  {
    cosmeticSku: "shaper-bubble-starlit",
    presetId: "bubble-shaper-starlit",
    slot: "chatBubble",
    displayName: "Starlit",
    description: "A deep-blue night sky with scattered stars.",
    rarity: "epic",
    sortOrder: 440,
  },
  {
    cosmeticSku: "shaper-bubble-blueprint",
    presetId: "bubble-shaper-blueprint",
    slot: "chatBubble",
    displayName: "Blueprint",
    description: "Drafting-paper blue with a fine grid.",
    rarity: "rare",
    sortOrder: 450,
  },
  {
    cosmeticSku: "shaper-bubble-sunset",
    presetId: "bubble-shaper-sunset",
    slot: "chatBubble",
    displayName: "Sunset",
    description: "Warm orange-to-pink with a setting sun.",
    rarity: "common",
    sortOrder: 460,
  },
  {
    cosmeticSku: "shaper-bubble-glacier",
    presetId: "bubble-shaper-glacier",
    slot: "chatBubble",
    displayName: "Glacier",
    description: "Frosted ice with snowflakes in the corners.",
    rarity: "epic",
    sortOrder: 470,
  },
  {
    cosmeticSku: "shaper-bubble-fairy-lights",
    presetId: "bubble-shaper-fairy-lights",
    slot: "chatBubble",
    displayName: "Fairy Lights",
    description: "Festive red with a string of Christmas lights along the top.",
    rarity: "rare",
    sortOrder: 480,
  },
  // Usable items (Deployables) - cosmetic only, used from Action Wheel → Items.
  {
    cosmeticSku: "shaper-usable-confetti",
    presetId: "usable-shaper-confetti",
    slot: "deployable",
    displayName: "Confetti Cannon",
    description: "Fires a burst of tumbling confetti over a tile.",
    rarity: "common",
    sortOrder: 500,
    deployDefaults: usable(30, 5),
  },
  {
    cosmeticSku: "shaper-usable-firework",
    presetId: "usable-shaper-firework",
    slot: "deployable",
    displayName: "Skyburst Firework",
    description: "Launches a rocket that bursts into coloured sparks.",
    rarity: "rare",
    sortOrder: 510,
    deployDefaults: usable(45, 4),
  },
  {
    cosmeticSku: "shaper-usable-bubbles",
    presetId: "usable-shaper-bubbles",
    slot: "deployable",
    displayName: "Bubble Machine",
    description: "Places a small machine that blows bubbles for a few seconds.",
    rarity: "common",
    sortOrder: 520,
    deployDefaults: usable(40, 9),
  },
  {
    cosmeticSku: "shaper-usable-raincloud",
    presetId: "usable-shaper-raincloud",
    slot: "deployable",
    displayName: "Personal Raincloud",
    description: "Puts a small raincloud over a tile.",
    rarity: "rare",
    sortOrder: 530,
    deployDefaults: usable(60, 8, 3),
  },
  {
    cosmeticSku: "shaper-usable-disco",
    presetId: "usable-shaper-disco",
    slot: "deployable",
    displayName: "Disco Ball",
    description: "Hangs a spinning mirror ball that sweeps coloured lights across the floor.",
    rarity: "epic",
    sortOrder: 540,
    deployDefaults: usable(90, 10, 2),
  },
  {
    cosmeticSku: "shaper-usable-hearts",
    presetId: "usable-shaper-hearts",
    slot: "deployable",
    displayName: "Heart Burst",
    description: "Releases a stream of floating hearts.",
    rarity: "common",
    sortOrder: 550,
    deployDefaults: usable(30, 5),
  },
  {
    cosmeticSku: "shaper-usable-snow",
    presetId: "usable-shaper-snow",
    slot: "deployable",
    displayName: "Snow Flurry",
    description: "A swirl of snow falls all around you.",
    rarity: "rare",
    sortOrder: 560,
    deployDefaults: usable(45, 6),
  },
  {
    cosmeticSku: "shaper-usable-lanterns",
    presetId: "usable-shaper-lanterns",
    slot: "deployable",
    displayName: "Sky Lanterns",
    description: "Glowing lanterns drift up into the night.",
    rarity: "epic",
    sortOrder: 570,
    deployDefaults: usable(60, 7),
  },
  {
    cosmeticSku: "shaper-usable-sparkler",
    presetId: "usable-shaper-sparkler",
    slot: "deployable",
    displayName: "Sparkler Fountain",
    description: "A fountain of sparks showers down around you.",
    rarity: "common",
    sortOrder: 580,
    deployDefaults: usable(30, 5),
  },
  {
    cosmeticSku: "shaper-usable-christmas-lights",
    presetId: "usable-shaper-christmas-lights",
    slot: "deployable",
    displayName: "Christmas Lights",
    description: "A string of red and green lights spirals up around you like a tree, with a star on top.",
    rarity: "epic",
    sortOrder: 590,
    deployDefaults: usable(60, 7),
  },
];

/**
 * Rows removed from the collection. Seeding archives them if a database still has them
 * published (owners keep the Entitlement; the shop stops selling it).
 */
export const SHAPER_RETIRED_SKUS: ReadonlyArray<string> = ["shaper-bubble-royal-scroll"];

/** Shaper rows as code Presets (registered in `cosmeticPresets.ts`). */
export function shaperPresets(): CosmeticPreset[] {
  return SHAPER_CATALOG.map((row) => ({
    presetId: row.presetId,
    label: row.displayName,
    slot: row.slot,
    rarity: row.rarity,
    ...(row.deployDefaults ? { deployDefaults: row.deployDefaults } : {}),
  }));
}

export type ShaperSeedMode = "publish" | "draft" | "off";

/**
 * `SHAPER_CATALOG_SEED`: `publish` (default outside production), `draft` (default in
 * production - operators publish from `/admin/cosmetics`), or `off`.
 */
export function shaperSeedModeFromEnv(
  raw: string | undefined = process.env.SHAPER_CATALOG_SEED,
  nodeEnv: string | undefined = process.env.NODE_ENV
): ShaperSeedMode {
  const v = String(raw ?? "").trim().toLowerCase();
  if (v === "publish" || v === "draft" || v === "off") return v;
  return nodeEnv === "production" ? "draft" : "publish";
}

export function shaperPriceLuna(rarity: CosmeticRarity): bigint {
  return BigInt(SHAPER_RARITY_PRICE_NIM[rarity]) * 100_000n;
}
