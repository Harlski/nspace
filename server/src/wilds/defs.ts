/** Static Wilds content: items, gatherable nodes, enemies, block recipes, combat tuning. */

export type ItemId =
  | "wood"
  | "stone"
  | "copper"
  | "fish"
  | "cookedFish"
  | "gel"
  | "cap"
  | "shell"
  | "reed"
  | "peat"
  | "toadSkin"
  | "wispDust"
  | "crystal"
  | "iron"
  | "batWing"
  | "coreShard"
  | "obsidian"
  | "ember"
  | "horn"
  | "wolfPelt"
  | "frostHeart"
  | "stormFeather"
  | "thunderCore";

export type Inventory = Partial<Record<ItemId, number>>;

export type ItemDef = { name: string; icon: string };

export const ITEMS: Record<ItemId, ItemDef> = {
  wood: { name: "Wood", icon: "🪵" },
  stone: { name: "Stone", icon: "🪨" },
  copper: { name: "Copper ore", icon: "🟠" },
  fish: { name: "Raw fish", icon: "🐟" },
  // No cooked-fish emoji exists (🍤 is shrimp); the client draws its own icon, this is the text fallback.
  cookedFish: { name: "Cooked fish", icon: "🐟" },
  gel: { name: "Slime gel", icon: "🟢" },
  cap: { name: "Mushroom cap", icon: "🍄" },
  shell: { name: "Beetle shell", icon: "🪲" },
  reed: { name: "Reed", icon: "🌾" },
  peat: { name: "Peat", icon: "🟫" },
  toadSkin: { name: "Toad skin", icon: "🐸" },
  wispDust: { name: "Wisp dust", icon: "✨" },
  crystal: { name: "Crystal", icon: "💎" },
  iron: { name: "Iron ore", icon: "⛓️" },
  batWing: { name: "Bat wing", icon: "🦇" },
  coreShard: { name: "Golem core", icon: "🔷" },
  obsidian: { name: "Obsidian", icon: "⬛" },
  ember: { name: "Ember", icon: "🔥" },
  horn: { name: "Magma horn", icon: "🦏" },
  wolfPelt: { name: "Wolf pelt", icon: "🐺" },
  frostHeart: { name: "Frost heart", icon: "🧊" },
  stormFeather: { name: "Storm feather", icon: "🪶" },
  thunderCore: { name: "Thunder core", icon: "⚡" },
};

/** Food: cook raw fish at a campfire, then eat it to heal. Passive regen is slow on purpose. */
export const FOODS: Partial<Record<ItemId, { heal: number }>> = {
  cookedFish: { heal: 30 },
};
/** Minimum time between two bites, so food is a decision in a fight, not a full heal. */
export const EAT_COOLDOWN_MS = 4000;

export const ITEM_IDS = Object.keys(ITEMS) as ItemId[];
export const MAX_STACK = 999;

export function isItemId(v: unknown): v is ItemId {
  return typeof v === "string" && Object.prototype.hasOwnProperty.call(ITEMS, v);
}

export type YieldRoll = {
  item: ItemId;
  min: number;
  max: number;
  /** 0..1 chance this line drops at all. */
  chance: number;
};

export type NodeKind =
  | "tree"
  | "rock"
  | "copperRock"
  | "fishingSpot"
  | "campfire"
  | "reedBed"
  | "peatBank"
  | "ironVein"
  | "crystalCluster"
  | "obsidianRock";

export type NodeDef = {
  name: string;
  /** Shown while the action runs, e.g. "Chopping". */
  verb: string;
  cycleMs: number;
  /** Successful yields before the node depletes (inclusive range). */
  charges: [number, number];
  respawnMs: number;
  yields: YieldRoll[];
  /**
   * When true a cycle may produce nothing (fishing); empty cycles do not use a charge.
   */
  mayMiss: boolean;
  /** Base NIM reward per successful cycle, in luna, before WILDS_NIM_REWARD_SCALE. */
  nimLuna: number;
  /** Crafting station: each cycle turns one `input` into one `output`; never depletes. */
  cook?: { input: ItemId; output: ItemId };
};

const mine = (
  name: string,
  item: ItemId,
  cycleMs: number,
  charges: [number, number],
  respawnMs: number,
  verb = "Mining",
  extra: YieldRoll[] = []
): NodeDef => ({
  name,
  verb,
  cycleMs,
  charges,
  respawnMs,
  yields: [{ item, min: 1, max: 1, chance: 1 }, ...extra],
  mayMiss: false,
  nimLuna: 0,
});

export const NODES: Record<NodeKind, NodeDef> = {
  tree: mine("Tree", "wood", 2400, [3, 5], 25_000, "Chopping"),
  rock: mine("Rock", "stone", 2800, [3, 5], 30_000),
  copperRock: mine("Copper vein", "copper", 3600, [2, 3], 45_000, "Mining", [
    { item: "stone", min: 1, max: 1, chance: 0.3 },
  ]),
  fishingSpot: {
    name: "Fishing spot",
    verb: "Fishing",
    cycleMs: 3000,
    charges: [4, 6],
    respawnMs: 30_000,
    yields: [{ item: "fish", min: 1, max: 1, chance: 0.55 }],
    mayMiss: true,
    nimLuna: 0,
  },
  campfire: {
    name: "Campfire",
    verb: "Cooking",
    cycleMs: 2000,
    charges: [1, 1],
    respawnMs: 0,
    yields: [],
    mayMiss: false,
    nimLuna: 0,
    cook: { input: "fish", output: "cookedFish" },
  },
  reedBed: mine("Reed bed", "reed", 2400, [3, 5], 25_000, "Cutting"),
  peatBank: mine("Peat bank", "peat", 3000, [2, 4], 35_000, "Digging"),
  ironVein: mine("Iron vein", "iron", 3400, [2, 4], 40_000, "Mining", [
    { item: "stone", min: 1, max: 1, chance: 0.3 },
  ]),
  crystalCluster: mine("Crystal cluster", "crystal", 3800, [2, 3], 45_000),
  obsidianRock: mine("Obsidian", "obsidian", 3800, [2, 4], 40_000),
};

export type EnemyKind =
  | "slime"
  | "mushroom"
  | "beetle"
  | "toad"
  | "wisp"
  | "bat"
  | "golem"
  | "imp"
  | "brute"
  | "wolf"
  | "yeti"
  | "hawk"
  | "titan";

/**
 * Tiles an attack covers, fixed when the wind-up starts so the telegraph is exactly what lands.
 * - `target`: square of `radius` around the target's tile (0 = that tile only).
 * - `line`: from the enemy toward the target (8 directions), `length` tiles, `width` 1 or 3.
 * - `ring`: tiles whose Chebyshev distance from the enemy is in [inner, outer]: hug it to dodge.
 * - `cross`: the four orthogonal arms of `arm` tiles out from the enemy.
 */
export type AttackPattern =
  | { kind: "target"; radius: number }
  | { kind: "line"; length: number; width: 1 | 3 }
  | { kind: "ring"; inner: number; outer: number }
  | { kind: "cross"; arm: number };

export type EnemyDef = {
  name: string;
  maxHp: number;
  damage: [number, number];
  /** Telegraph length before damage lands. Longer = easier to dodge. */
  windupMs: number;
  /** Time from one wind-up start to the next. */
  attackCooldownMs: number;
  pattern: AttackPattern;
  /** Starts a wind-up once the target is within this many tiles (Chebyshev). 1 = melee. */
  attackRange: number;
  /**
   * A second telegraph right after the first lands. `target` patterns re-aim at where the
   * target stands then, so stepping out once is not enough.
   */
  followUp?: { pattern: AttackPattern; windupMs: number };
  /** Time per tile step. */
  stepMs: number;
  aggroRadius: number;
  /** Beyond this distance from home the enemy gives up and walks back (healing). */
  leashRadius: number;
  wanderRadius: number;
  respawnMs: number;
  drops: YieldRoll[];
  nimLuna: number;
  /** Hidden experience for everyone who hurt it (see {@link xpToNext}). */
  xp: number;
};

const drop = (item: ItemId, min = 1, max = 1, chance = 1): YieldRoll => ({ item, min, max, chance });

export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  // Zone 1 - Meadow
  slime: {
    name: "Green Slime",
    maxHp: 30,
    damage: [4, 7],
    windupMs: 750,
    attackCooldownMs: 2200,
    pattern: { kind: "target", radius: 0 },
    attackRange: 1,
    stepMs: 700,
    aggroRadius: 3.5,
    leashRadius: 7,
    wanderRadius: 2,
    respawnMs: 15_000,
    drops: [drop("gel", 1, 2)],
    nimLuna: 0,
    xp: 6,
  },
  mushroom: {
    name: "Mushroom",
    maxHp: 45,
    damage: [7, 10],
    windupMs: 1200,
    attackCooldownMs: 3000,
    pattern: { kind: "target", radius: 1 },
    attackRange: 1,
    stepMs: 1100,
    aggroRadius: 3,
    leashRadius: 5,
    wanderRadius: 1,
    respawnMs: 25_000,
    drops: [drop("cap", 1, 2)],
    nimLuna: 0,
    xp: 9,
  },
  beetle: {
    name: "Stone Beetle",
    maxHp: 90,
    damage: [10, 14],
    windupMs: 900,
    attackCooldownMs: 2400,
    pattern: { kind: "target", radius: 0 },
    attackRange: 1,
    stepMs: 650,
    aggroRadius: 4,
    leashRadius: 8,
    wanderRadius: 2,
    respawnMs: 40_000,
    drops: [drop("shell"), drop("copper", 1, 2, 0.4)],
    nimLuna: 0,
    xp: 18,
  },
  // Zone 2 - Mire: lines and rings
  toad: {
    name: "Bog Toad",
    maxHp: 75,
    damage: [11, 15],
    windupMs: 1000,
    attackCooldownMs: 2800,
    pattern: { kind: "line", length: 3, width: 1 },
    attackRange: 3,
    stepMs: 850,
    aggroRadius: 4,
    leashRadius: 7,
    wanderRadius: 2,
    respawnMs: 25_000,
    drops: [drop("toadSkin")],
    nimLuna: 0,
    xp: 15,
  },
  wisp: {
    name: "Marsh Wisp",
    maxHp: 60,
    damage: [12, 16],
    windupMs: 1100,
    attackCooldownMs: 3200,
    pattern: { kind: "ring", inner: 2, outer: 3 },
    attackRange: 2,
    stepMs: 800,
    aggroRadius: 3.5,
    leashRadius: 6,
    wanderRadius: 2,
    respawnMs: 25_000,
    drops: [drop("wispDust", 1, 2)],
    nimLuna: 0,
    xp: 13,
  },
  // Zone 3 - Crystal Hollow: fast bites and two-stage slams
  bat: {
    name: "Cave Bat",
    maxHp: 45,
    damage: [9, 13],
    windupMs: 600,
    attackCooldownMs: 1700,
    pattern: { kind: "target", radius: 0 },
    attackRange: 1,
    stepMs: 450,
    aggroRadius: 5,
    leashRadius: 8,
    wanderRadius: 3,
    respawnMs: 20_000,
    drops: [drop("batWing")],
    nimLuna: 0,
    xp: 10,
  },
  golem: {
    name: "Crystal Golem",
    maxHp: 200,
    damage: [16, 22],
    windupMs: 1300,
    attackCooldownMs: 4200,
    pattern: { kind: "cross", arm: 3 },
    attackRange: 2,
    followUp: { pattern: { kind: "target", radius: 1 }, windupMs: 800 },
    stepMs: 1200,
    aggroRadius: 3,
    leashRadius: 5,
    wanderRadius: 1,
    respawnMs: 45_000,
    drops: [drop("coreShard"), drop("crystal", 1, 2, 0.5)],
    nimLuna: 0,
    xp: 45,
  },
  // Zone 4 - Ember Ridge: ranged fire and a charging brute
  imp: {
    name: "Ember Imp",
    maxHp: 70,
    damage: [14, 18],
    windupMs: 1100,
    attackCooldownMs: 2600,
    pattern: { kind: "target", radius: 1 },
    attackRange: 4,
    stepMs: 600,
    aggroRadius: 5.5,
    leashRadius: 8,
    wanderRadius: 2,
    respawnMs: 25_000,
    drops: [drop("ember", 1, 2)],
    nimLuna: 0,
    xp: 15,
  },
  brute: {
    name: "Magma Brute",
    maxHp: 280,
    damage: [22, 30],
    windupMs: 1300,
    attackCooldownMs: 4200,
    pattern: { kind: "line", length: 5, width: 3 },
    attackRange: 3,
    followUp: { pattern: { kind: "cross", arm: 2 }, windupMs: 900 },
    stepMs: 1000,
    aggroRadius: 3.5,
    leashRadius: 6,
    wanderRadius: 1,
    respawnMs: 60_000,
    drops: [drop("horn"), drop("obsidian", 1, 2, 0.5)],
    nimLuna: 0,
    xp: 60,
  },
  // Zone 5 - Frostfell (open): fast double bites and a two-stage elite
  wolf: {
    name: "Frost Wolf",
    maxHp: 180,
    damage: [16, 22],
    windupMs: 600,
    attackCooldownMs: 1800,
    pattern: { kind: "target", radius: 0 },
    attackRange: 1,
    followUp: { pattern: { kind: "target", radius: 0 }, windupMs: 550 },
    stepMs: 400,
    aggroRadius: 5.5,
    leashRadius: 9,
    wanderRadius: 3,
    respawnMs: 25_000,
    drops: [drop("wolfPelt")],
    nimLuna: 0,
    xp: 40,
  },
  yeti: {
    name: "Yeti",
    maxHp: 520,
    damage: [28, 38],
    windupMs: 1200,
    attackCooldownMs: 4200,
    pattern: { kind: "line", length: 4, width: 3 },
    attackRange: 2,
    followUp: { pattern: { kind: "ring", inner: 2, outer: 3 }, windupMs: 900 },
    stepMs: 900,
    aggroRadius: 4,
    leashRadius: 7,
    wanderRadius: 1,
    respawnMs: 60_000,
    drops: [drop("frostHeart"), drop("crystal", 1, 2, 0.5)],
    nimLuna: 0,
    xp: 120,
  },
  // Zone 6 - Stormcrown (open): long-range dives and a thunder titan
  hawk: {
    name: "Storm Hawk",
    maxHp: 170,
    damage: [20, 28],
    windupMs: 900,
    attackCooldownMs: 2300,
    pattern: { kind: "line", length: 6, width: 1 },
    attackRange: 5,
    followUp: { pattern: { kind: "target", radius: 1 }, windupMs: 700 },
    stepMs: 380,
    aggroRadius: 7,
    leashRadius: 10,
    wanderRadius: 3,
    respawnMs: 25_000,
    drops: [drop("stormFeather")],
    nimLuna: 0,
    xp: 45,
  },
  titan: {
    name: "Storm Titan",
    maxHp: 900,
    damage: [36, 48],
    windupMs: 1300,
    attackCooldownMs: 4600,
    pattern: { kind: "cross", arm: 4 },
    attackRange: 2,
    followUp: { pattern: { kind: "target", radius: 2 }, windupMs: 950 },
    stepMs: 1100,
    aggroRadius: 4,
    leashRadius: 6,
    wanderRadius: 1,
    respawnMs: 90_000,
    drops: [drop("thunderCore"), drop("iron", 1, 2, 0.5)],
    nimLuna: 0,
    xp: 220,
  },
};

export type RecipeId =
  | "woodBlock"
  | "stoneBlock"
  | "copperBlock"
  | "gelBlock"
  | "capBlock"
  | "reedBlock"
  | "crystalBlock"
  | "obsidianBlock";

export type RecipeDef = { name: string; cost: Inventory; colorRgb: number };

export const RECIPES: Record<RecipeId, RecipeDef> = {
  woodBlock: { name: "Wood block", cost: { wood: 2 }, colorRgb: 0x8b5a2b },
  stoneBlock: { name: "Stone block", cost: { stone: 2 }, colorRgb: 0x8a8f98 },
  copperBlock: { name: "Copper block", cost: { copper: 2 }, colorRgb: 0xc8742f },
  gelBlock: { name: "Gel block", cost: { gel: 3 }, colorRgb: 0x6fdc6f },
  capBlock: { name: "Mushroom block", cost: { cap: 2, wood: 1 }, colorRgb: 0xd2453c },
  reedBlock: { name: "Reed block", cost: { reed: 3 }, colorRgb: 0xc9b458 },
  crystalBlock: { name: "Crystal block", cost: { crystal: 2 }, colorRgb: 0x8fd3ff },
  obsidianBlock: { name: "Obsidian block", cost: { obsidian: 2 }, colorRgb: 0x2a2233 },
};

export function isRecipeId(v: unknown): v is RecipeId {
  return typeof v === "string" && Object.prototype.hasOwnProperty.call(RECIPES, v);
}

/** Player combat tuning. Attacks are server-timed so every client gets the same cadence. */
export const PLAYER_COMBAT = {
  maxHp: 100,
  damage: [6, 10] as [number, number],
  attackCooldownMs: 1100,
  /** Delay before the first swing once in range, so walking into range never lands an instant hit. */
  firstSwingDelayMs: 300,
  /**
   * Melee reach from the player's server pose to the enemy tile centre. 1.5 covers diagonal
   * neighbours (√2); the extra slack absorbs the remote client's view of an enemy mid-step.
   */
  meleeRange: 1.75,
  /** Slow on purpose: cooked food is the real way to heal between and during fights. */
  regenPerSec: 1,
  regenDelayMs: 8000,
} as const;

/**
 * Lag compensation for dodging enemy telegraphs: each player's hit check is delayed by their
 * measured round trip (capped), so a client with 150 ms RTT still gets the full wind-up on its
 * own screen to step out. Capped so a client cannot claim an unlimited dodge window.
 */
export const DODGE_RTT_CAP_MS = 200;

/** Reach for gathering, gates and bags (Chebyshev, tile units, from the server pose). */
export const INTERACT_RANGE = 1.35;
/** Max distance from the player to a tile they place or remove a block on. */
export const BUILD_RANGE = 3.2;
/**
 * Resource-cost block building in the Wilds. Off for now (it doesn't fit the zones); kept for
 * future abilities such as temporary blocks. Engines read this as their default.
 */
export const WILDS_BUILDING_ENABLED = false;
/** Graves are picked up automatically when their owner steps onto the spot. */
export const BAG_PICKUP_RANGE = 0.9;
/** Kill loot is collected from melee range (it lands on the enemy's tile, next to you). */
export const DROP_PICKUP_RANGE = 1.9;
/** Enemy drops are owner-locked loot piles that vanish after this long. */
export const DROP_TTL_MS = 2 * 60_000;
/** Items lost on death stay where the player fell for this long. */
export const GRAVE_TTL_MS = 20 * 60_000;
/** Refund fraction when removing your own block (rounded down, min 1 per cost line). */
export const BLOCK_REFUND_FRACTION = 0.5;

export function rollYields(
  rolls: readonly YieldRoll[],
  rng: () => number,
  multiplier = 1
): Inventory {
  const out: Inventory = {};
  for (const r of rolls) {
    if (rng() >= r.chance) continue;
    const n = r.min + Math.floor(rng() * (r.max - r.min + 1));
    const q = Math.max(0, Math.round(n * multiplier));
    if (q > 0) out[r.item] = (out[r.item] ?? 0) + q;
  }
  return out;
}

export function inventoryCount(inv: Inventory): number {
  let n = 0;
  for (const id of ITEM_IDS) n += inv[id] ?? 0;
  return n;
}

export function canAfford(inv: Inventory, cost: Inventory): boolean {
  for (const id of ITEM_IDS) {
    if ((inv[id] ?? 0) < (cost[id] ?? 0)) return false;
  }
  return true;
}

/** Mutates `inv`. Caller checks {@link canAfford} first. */
export function spend(inv: Inventory, cost: Inventory): void {
  for (const id of ITEM_IDS) {
    const c = cost[id] ?? 0;
    if (c <= 0) continue;
    const left = (inv[id] ?? 0) - c;
    if (left > 0) inv[id] = left;
    else delete inv[id];
  }
}

/** Mutates `inv`; returns what actually fit under {@link MAX_STACK}. */
export function addItems(inv: Inventory, gain: Inventory): Inventory {
  const added: Inventory = {};
  for (const id of ITEM_IDS) {
    const g = gain[id] ?? 0;
    if (g <= 0) continue;
    const have = inv[id] ?? 0;
    const fit = Math.max(0, Math.min(g, MAX_STACK - have));
    if (fit > 0) {
      inv[id] = have + fit;
      added[id] = fit;
    }
  }
  return added;
}

export function sanitizeInventory(raw: unknown): Inventory {
  const out: Inventory = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!isItemId(k)) continue;
    const n = Math.floor(Number(v));
    if (Number.isFinite(n) && n > 0) out[k] = Math.min(MAX_STACK, n);
  }
  return out;
}

export function refundFor(cost: Inventory): Inventory {
  const out: Inventory = {};
  for (const id of ITEM_IDS) {
    const c = cost[id] ?? 0;
    if (c <= 0) continue;
    out[id] = Math.max(1, Math.floor(c * BLOCK_REFUND_FRACTION));
  }
  return out;
}

// ---------------------------------------------------------------- run abilities

/**
 * Roguelike boons. A run starts when you enter the Wilds and ends on a knockout or when you
 * leave for a non-Wilds room. Entering each zone for the first time in a run offers three of
 * these; you keep one. A hidden experience track (kills, a little from gathering) offers one
 * more at every unseen level-up, so grinding a zone makes you stronger before the next one.
 * The level and an XP bar are shown in the HUD; the level cap is not (players find it).
 */
export type AbilityId =
  | "reach"
  | "frost"
  | "sharp"
  | "quick"
  | "hearty"
  | "forager"
  | "lucky"
  | "thick"
  | "vampire"
  | "secondWind"
  | "storm"
  | "cleave"
  | "crit"
  | "burn"
  | "execute"
  | "thorns"
  | "echo"
  | "fury";

export type AbilityDef = { name: string; icon: string; desc: string; maxStacks: number };

export const ABILITIES: Record<AbilityId, AbilityDef> = {
  reach: { name: "Hex Pulse", icon: "💠", desc: "Strike from one tile further away with a hexagon pulse.", maxStacks: 2 },
  frost: {
    name: "Frost Aura",
    icon: "❄️",
    desc: "Enemies near you move 40% slower and wind up 25% longer.",
    maxStacks: 2,
  },
  sharp: { name: "Sharpened", icon: "⚔️", desc: "+30% damage.", maxStacks: 3 },
  quick: { name: "Quick Hands", icon: "💨", desc: "Attack 20% faster.", maxStacks: 2 },
  hearty: { name: "Hearty", icon: "❤️", desc: "+25 max HP.", maxStacks: 3 },
  forager: { name: "Forager", icon: "🧺", desc: "Gather and cook 25% faster.", maxStacks: 2 },
  lucky: { name: "Lucky Find", icon: "🍀", desc: "30% chance to gather double.", maxStacks: 2 },
  thick: { name: "Thick Skin", icon: "🛡️", desc: "Take 20% less damage.", maxStacks: 2 },
  vampire: { name: "Leech", icon: "🩸", desc: "Heal 15% of the damage you deal.", maxStacks: 2 },
  secondWind: {
    name: "Second Wind",
    icon: "🌬️",
    desc: "Once per run, a knockout blow leaves you at 30% HP instead.",
    maxStacks: 1,
  },
  // Auto-attack procs: everything below rides on your normal swings.
  storm: {
    name: "Storm Call",
    icon: "⚡",
    desc: "20% of swings call lightning: 150% damage that arcs to another enemy nearby.",
    maxStacks: 3,
  },
  cleave: {
    name: "Cleave",
    icon: "🌀",
    desc: "Swings also hit enemies next to your target for 40% damage.",
    maxStacks: 2,
  },
  crit: { name: "Keen Eye", icon: "🎯", desc: "15% chance to hit for double damage.", maxStacks: 3 },
  burn: {
    name: "Ember Edge",
    icon: "🔥",
    desc: "Hits set the enemy burning for 3 damage a second over 4 s.",
    maxStacks: 2,
  },
  execute: {
    name: "Executioner",
    icon: "💀",
    desc: "+50% damage to enemies under 30% HP.",
    maxStacks: 2,
  },
  thorns: {
    name: "Bramble Hide",
    icon: "🌵",
    desc: "Reflect 30% of the damage you take back at the attacker.",
    maxStacks: 2,
  },
  echo: { name: "Double Strike", icon: "🔁", desc: "15% chance to swing twice.", maxStacks: 2 },
  fury: {
    name: "Momentum",
    icon: "💢",
    desc: "Each hit in a row on the same enemy deals 6% more (up to 5 hits).",
    maxStacks: 2,
  },
};

export const ABILITY_IDS = Object.keys(ABILITIES) as AbilityId[];
export const ABILITY_CHOICES = 3;
export const FROST_RADIUS = 2.5;

export function isAbilityId(v: unknown): v is AbilityId {
  return typeof v === "string" && Object.prototype.hasOwnProperty.call(ABILITIES, v);
}

export type AbilityStacks = Partial<Record<AbilityId, number>>;

/** Everything an ability changes, derived from the run's stacks. */
export function abilityStats(a: AbilityStacks) {
  const n = (id: AbilityId): number => a[id] ?? 0;
  return {
    maxHp: PLAYER_COMBAT.maxHp + 25 * n("hearty"),
    meleeRange: PLAYER_COMBAT.meleeRange + n("reach"),
    /** Chebyshev radius the player tries to fight from. */
    fightRadius: 1 + n("reach"),
    damageMult: 1 + 0.3 * n("sharp"),
    cooldownMult: Math.pow(0.8, n("quick")),
    gatherMult: Math.pow(0.75, n("forager")),
    luckyChance: Math.min(0.9, 0.3 * n("lucky")),
    damageTakenMult: Math.pow(0.8, n("thick")),
    leech: 0.15 * n("vampire"),
    frost: n("frost"),
    secondWind: n("secondWind") > 0,
    stormChance: Math.min(0.9, 0.2 * n("storm")),
    cleave: 0.4 * n("cleave"),
    critChance: Math.min(0.9, 0.15 * n("crit")),
    /** Burn damage per second while burning (0 = no burn). */
    burnDps: 3 * n("burn"),
    executeMult: 1 + 0.5 * n("execute"),
    thorns: 0.3 * n("thorns"),
    echoChance: Math.min(0.9, 0.15 * n("echo")),
    /** Extra damage per consecutive hit on the same enemy. */
    furyPerHit: 0.06 * n("fury"),
  };
}

export const STORM_ARC_RANGE = 3;
export const BURN_MS = 4000;
export const EXECUTE_BELOW = 0.3;
export const FURY_MAX_HITS = 5;

// ---------------------------------------------------------------- experience

/**
 * Level cap (each level-up is one ability pick). Never shown: at the cap the XP bar just stays
 * full. Reachable by a thorough player: one pass through every zone lands around level 11-12,
 * a few more sweeps of the last zones reach it.
 */
export const MAX_LEVEL = 15;
/** Gathering gives a trickle so a gatherer still grows a little. */
export const GATHER_XP = 1;

/**
 * The level each zone is meant for, roughly what you have on arriving there. Enemies of a zone
 * you have outgrown give less experience (see {@link xpMultiplier}).
 */
export const ZONE_XP_LEVEL: Readonly<Record<number, number>> = { 1: 1, 2: 3, 3: 5, 4: 6, 5: 9, 6: 11 };

/**
 * Share of an enemy's experience you get: full up to 2 levels above its zone's level, then
 * 50% / 25% / 10%. Gathering is not affected.
 */
export function xpMultiplier(playerLevel: number, zoneIndex: number): number {
  const over = playerLevel - (ZONE_XP_LEVEL[zoneIndex] ?? 1);
  if (over <= 2) return 1;
  if (over === 3) return 0.5;
  if (over === 4) return 0.25;
  return 0.1;
}

/** Experience needed to go from `level` to `level + 1`. */
export function xpToNext(level: number): number {
  return Math.round(40 * Math.pow(1.35, Math.max(0, level - 1)));
}

// ---------------------------------------------------------------- safe camp

/** In the entrance camp you regenerate faster, and no attack lands in or out of it. */
export const CAMP_REGEN_PER_SEC = 4;
export const CAMP_REGEN_DELAY_MS = 2000;
