/**
 * Wilds engine: server-authoritative gathering, building and PvE combat for one zone (room).
 * Player bags, HP and run state live in the shared {@link WildsWorldLink}; a zone owns only what
 * lies on its ground (nodes, enemies, bags, telegraphs, placed blocks).
 *
 * Latency model (why combat is tick-based, not twitch):
 * - Clients only send *intents* ("engage this tree / slime", "place here"). The server walks the
 *   player into range, times every swing, and rolls every hit. Nobody's ping changes their
 *   damage output or attack rate.
 * - Enemy attacks are telegraphed tiles. Each player's hit check is delayed by their own
 *   measured round trip (capped at {@link DODGE_RTT_CAP_MS}), so every client sees the full
 *   wind-up on its own screen before the server decides whether they stepped out.
 * - Melee reach has slack for the remote view of an enemy mid-step.
 *
 * Safe camp: the zone's entrance rectangle. Enemies never step into it or keep a target
 * standing in it, telegraph tiles inside it are dropped, and players do not swing from it.
 */
import { WILDS_DEV_COMMANDS } from "./config.js";
import {
  ABILITIES,
  BAG_PICKUP_RANGE,
  BUILD_RANGE,
  BURN_MS,
  CAMP_REGEN_DELAY_MS,
  CAMP_REGEN_PER_SEC,
  EXECUTE_BELOW,
  FURY_MAX_HITS,
  GATHER_XP,
  MAX_LEVEL,
  xpMultiplier,
  xpToNext,
  STORM_ARC_RANGE,
  WILDS_BUILDING_ENABLED,
  DROP_PICKUP_RANGE,
  DODGE_RTT_CAP_MS,
  DROP_TTL_MS,
  EAT_COOLDOWN_MS,
  ENEMIES,
  FOODS,
  FROST_RADIUS,
  GRAVE_TTL_MS,
  INTERACT_RANGE,
  ITEMS,
  NODES,
  PLAYER_COMBAT,
  RECIPES,
  abilityStats,
  addItems,
  canAfford,
  isAbilityId,
  inventoryCount,
  isRecipeId,
  refundFor,
  rollYields,
  sanitizeInventory,
  spend,
  type AbilityId,
  type AttackPattern,
  type EnemyKind,
  type Inventory,
  type ItemId,
  type NodeKind,
  type RecipeId,
} from "./defs.js";
import {
  WILDS_CAMP_STONE,
  WILDS_HUB_DOOR,
  WILDS_SPAWN,
  WILDS_ZONE_COUNT,
  ZONE_NIM_MULTIPLIER,
  inRect,
  regionAt,
  waystoneUnlockId,
  ZONES,
  zoneByIndex,
  type EnemySeed,
  type GateSeed,
  type NodeSeed,
  type TileRect,
  type WallStyle,
  type WildsBounds,
  type ZoneDef,
} from "./layout.js";
import { GAIN_NOTE_EN, noticeText, type GainNoteKey, type Notice, type NoticeKey, type NoticeParams } from "./notices.js";
import { CLOSE_CALL_HP, ELITE_ENEMIES, type WildsProgressEvent } from "./progress.js";
import { utcDay, type RankedBoard, type RankedEnd, type RankedResult } from "./ranked.js";
import { LEVEL_OFFER, addXp, isMaxedStack, maxHpOf, nextOffer, type WildsProfile } from "./run.js";

/** What a zone needs from the rest of the Wilds (other zones, shared player profiles). */
export interface WildsWorldLink {
  profile(address: string): WildsProfile;
  /** Knockout or leaving the Wilds: abilities and unlocks reset; a ranked run is recorded. */
  endRun(address: string, why: "knockout" | "left", now: number): RankedOutcomeWire | null;
  /** True when the player has a grave in a zone after `zoneIndex`. */
  hasGraveInLaterZone(address: string, zoneIndex: number): boolean;
  /** Summit reached: cleared for good, the run carries on; a ranked run is recorded. */
  clearSummit(address: string, now: number): RankedOutcomeWire | null;
  /** Cleared and not on a ranked run: barriers and attunements are free. */
  freePassage(address: string): boolean;
  travelZones(address: string, fromZone: number): number[];
  travelLock(address: string): "ranked" | "grave" | null;
  rankedAvailable(address: string, now: number): boolean;
  startRanked(address: string, now: number): NoticeKey | null;
  noteZoneReached(address: string, zoneIndex: number, now: number): void;
  /** Something worth keeping count of happened (achievements). */
  progress(address: string, ev: WildsProgressEvent): void;
  readonly board: RankedBoard;
}

/** How a ranked run ended, sent to its player. */
export type RankedOutcomeWire = {
  depth: number;
  zoneName: string;
  cleared: boolean;
  timeMs: number;
  end: RankedEnd;
  /** 1-based rank on that day's board. */
  rankToday: number;
  personalBest: boolean;
};

export type BoardRowWire = {
  rank: number;
  name: string;
  depth: number;
  zoneName: string;
  cleared: boolean;
  timeMs: number;
  /** This row is the viewer's. */
  me: boolean;
  day: string;
};

export type CampZoneWire = {
  index: number;
  name: string;
  /** here: this zone; open: camp-stone travel goes there; locked: not yet (or travel locked). */
  state: "here" | "open" | "locked";
};

export type RankedScoreWire = {
  depth: number;
  zoneName: string;
  cleared: boolean;
  timeMs: number;
  rank: number;
};

export type BoardWire = {
  day: string;
  today: BoardRowWire[];
  allTime: BoardRowWire[];
  /** The viewer's own rows when they fall outside the top lists. */
  myToday: BoardRowWire | null;
  myBest: BoardRowWire | null;
};

export type WildsPlayerView = {
  address: string;
  x: number;
  z: number;
  /** True while a server path walk is still in flight. */
  moving: boolean;
};

export interface WildsHost {
  now(): number;
  rng(): number;
  /** Players currently in the Wilds room, with their analytic server pose at `nowMs`. */
  players(nowMs: number): WildsPlayerView[];
  /** Base floor present and not No-Walk (water, nodes and gates are No-Walk). */
  isFloorWalkable(x: number, z: number): boolean;
  /** Any placed block on this tile. */
  hasBlock(x: number, z: number): boolean;
  /** Topmost placed block on this tile, if any. */
  topBlockKey(x: number, z: number): string | null;
  send(address: string, msg: WildsOutMsg): void;
  broadcast(msg: WildsOutMsg): void;
  /** Start a server-side grid walk. False when no path exists. */
  walkTo(address: string, x: number, z: number): boolean;
  /** Reposition inside the Wilds room (gate travel). */
  teleportInRoom(address: string, x: number, z: number): void;
  /** Knocked out: take the player up to the Overspace (see ./overspace.ts). */
  sendToOverspace(address: string): void;
  /** Waystone: move the player to another Wilds zone room at (x,z). */
  travelToZone(address: string, roomId: string, x: number, z: number): void;
  /** Place a coloured block on the next open stack level; returns its key or null. */
  placeBlock(x: number, z: number, colorRgb: number): string | null;
  removeBlock(key: string): boolean;
  /** Display name for leaderboards (username when set). */
  displayName?(address: string): string;
  /** NIM reward seam; only called when the scaled amount is at least 1 luna. */
  creditNim?(address: string, luna: number, reason: string): void;
  /** Debounced persistence of {@link WildsEngine.snapshot}. */
  persist(): void;
}

export type BagKind = "drop" | "grave";

export type Bag = {
  id: string;
  kind: BagKind;
  owner: string;
  x: number;
  z: number;
  items: Inventory;
  expiresAt: number;
};

export type Engage =
  | { kind: "node"; id: string }
  | { kind: "enemy"; id: string }
  | { kind: "gate"; id: string }
  | { kind: "waystone"; id: string }
  | { kind: "campstone"; id: string }
  | { kind: "bag"; id: string }
  | { kind: "place"; recipe: RecipeId; x: number; z: number }
  | { kind: "remove"; x: number; z: number };

type PlayerRec = {
  /** Shared across zones: bag, HP, run. */
  prof: WildsProfile;
  present: boolean;
  nextEatAt: number;
  lastDamagedAt: number;
  regenCarry: number;
  lastSelfSentAt: number;
  engage: Engage | null;
  channel: { nodeId: string; startedAt: number; durationMs: number } | null;
  nextAttackAt: number;
  inRange: boolean;
  /**
   * Mid-fight sidestep: the player walked by hand (floor tap / joystick) while fighting an
   * enemy. The fight stays locked on; no swings or auto-chase until they stop, then it resumes
   * from wherever they land (see processFight).
   */
  sidestep: boolean;
  nextPathAt: number;
  walkGoal: { x: number; z: number } | null;
  rttMs: number;
  /** Momentum: consecutive hits on the same enemy. */
  furyTarget: string | null;
  furyHits: number;
};

type NodeState = { seed: NodeSeed; charges: number; respawnAt: number | null };

type EnemyState = {
  seed: EnemySeed;
  kind: EnemyKind;
  alive: boolean;
  respawnAt: number;
  hp: number;
  x: number;
  z: number;
  fromX: number;
  fromZ: number;
  stepEndsAt: number;
  nextStepAt: number;
  nextAttackAt: number;
  nextWanderAt: number;
  mode: "idle" | "chase" | "return" | "windup";
  target: string | null;
  windupId: string | null;
  damageBy: Map<string, number>;
  /** Players it has hit during this fight. */
  hurt: Set<string>;
  /**
   * Lost its target hurt: it heals back to full only at this time (and only if nobody has picked
   * the fight back up), so a player who runs out of range has a moment to come back and finish it.
   */
  healAt: number | null;
  /** Ember Edge damage over time. */
  burn: { by: string; dps: number; until: number; nextAt: number } | null;
};

/** Why an enemy took damage beyond a plain swing (client colours the number / draws the fx). */
export type HitProc = "crit" | "cleave" | "storm" | "burn" | "echo" | "thorns";

type Telegraph = {
  id: string;
  enemyId: string;
  tiles: Set<string>;
  startedAt: number;
  windupMs: number;
  damage: number;
  /** Second stage of a two-part attack (no further follow-up). */
  followUp: boolean;
  /** Per-player lag-compensated resolve time. */
  pending: Map<string, number>;
};

/** The attack that knocked a player out: who, from where, and the tiles of each of its stages. */
export type FinalBlow = {
  enemyId: string;
  kind: EnemyKind;
  x: number;
  z: number;
  strikes: Array<{ tiles: Array<[number, number]>; windupMs: number }>;
};

export type NodeWire = { id: string; kind: NodeKind; x: number; z: number; available: boolean };
export type EnemyWire = {
  id: string;
  kind: EnemyKind;
  alive: boolean;
  x: number;
  z: number;
  fromX: number;
  fromZ: number;
  /** Remaining step animation at send time. */
  stepMs: number;
  hp: number;
  maxHp: number;
  mode: EnemyState["mode"];
  target: string | null;
};
export type BagWire = {
  id: string;
  kind: BagKind;
  x: number;
  z: number;
  mine: boolean;
  count: number;
  expiresInMs: number;
};
export type GateWire = {
  id: string;
  kind: GateSeed["kind"];
  name: string;
  x: number;
  z: number;
  toX: number;
  toZ: number;
  cost: Inventory;
  /** Paid this run (per player). */
  unlocked: boolean;
};
export type WaystoneWire = {
  id: string;
  name: string;
  x: number;
  z: number;
  toName: string | null;
  /** Attunement cost (open zones); empty when free. */
  cost: Inventory;
  /** Attuned this run (or free). */
  unlocked: boolean;
};
/** For recordings, where any player may be the one looking. */
export type RecordedBag = BagWire & { owner: string };

export type ZoneWire = {
  index: number;
  total: number;
  name: string;
  blurb: string;
  bounds: WildsBounds;
  /** Safe camp rectangle (inclusive tiles). */
  safe: TileRect;
  walls: Array<{ x: number; z: number; style: WallStyle }>;
  waystone: WaystoneWire;
  /** Camp stone: fast travel, ranked run, leaderboard. */
  campStone: { id: string; x: number; z: number };
};
export type SelfWire = {
  hp: number;
  maxHp: number;
  inv: Inventory;
  engage: Engage | null;
  action: { verb: string; durationMs: number; elapsedMs: number } | null;
  run: {
    zone: number;
    abilities: Partial<Record<AbilityId, number>>;
    offer: AbilityId[] | null;
    /** "zone": first visit to this zone; "level": a level-up. */
    offerKind: "zone" | "level";
    level: number;
    /** Experience toward the next level. */
    xp: number;
    /** Experience the next level needs; 0 at the cap. */
    xpNext: number;
    /** Share of a kill's experience this zone gives at your level (1 = full). */
    xpMult: number;
  };
  /** Until the next bite is allowed (0 = now). */
  eatInMs: number;
  /** Cleared the summit once: every zone stays open for camp-stone travel. */
  cleared: boolean;
  ranked: {
    /** A ranked run is in progress. */
    active: boolean;
    /** Time on the ranked clock (0 when not active). */
    elapsedMs: number;
    /** Today's ranked run has not been used yet. */
    availableToday: boolean;
  };
  travel: {
    /** Where the camp stone can take you from here. */
    zones: Array<{ index: number; name: string }>;
    /** Why travel is closed right now. */
    locked: "ranked" | "grave" | null;
  };
};

export type WildsOutMsg =
  | { type: "wildsXp"; amount: number }
  | {
      type: "wildsWelcome";
      roomId: string;
      defs: {
        items: typeof ITEMS;
        recipes: Record<string, { name: string; cost: Inventory; colorRgb: number }>;
        nodes: Record<string, { name: string; verb: string }>;
        enemies: Record<string, { name: string; maxHp: number }>;
        abilities: typeof ABILITIES;
        foods: typeof FOODS;
      };
      combat: { meleeRange: number; attackCooldownMs: number; buildRange: number };
      building: boolean;
      zone: ZoneWire;
      nodes: NodeWire[];
      enemies: EnemyWire[];
      gates: GateWire[];
      bags: BagWire[];
      ownedBlocks: string[];
      self: SelfWire;
    }
  | { type: "wildsSelf"; self: SelfWire }
  | { type: "wildsNodes"; nodes: NodeWire[] }
  | { type: "wildsEnemies"; enemies: EnemyWire[] }
  | { type: "wildsBags"; bags: BagWire[] }
  | { type: "wildsBlocks"; ownedBlocks: string[] }
  | { type: "wildsGates"; gates: GateWire[] }
  | { type: "wildsHeal"; address: string; amount: number; hp: number; maxHp: number; x: number; z: number }
  /** Summit reached. `first`: the Wilds were cleared for the first time. */
  | { type: "wildsCleared"; abilities: number; first: boolean }
  | { type: "wildsRanked"; result: RankedOutcomeWire }
  /** Reached the camp stone: open its panel. */
  | {
      type: "wildsCampStone";
      zones: CampZoneWire[];
      /** The viewer's ranked score today and yesterday (UTC days). */
      today: RankedScoreWire | null;
      yesterday: RankedScoreWire | null;
    }
  | { type: "wildsBoard"; board: BoardWire }
  | {
      type: "wildsTelegraph";
      id: string;
      enemyId: string;
      tiles: Array<[number, number]>;
      windupMs: number;
    }
  | { type: "wildsTelegraphEnd"; id: string; cancelled: boolean }
  | {
      type: "wildsHit";
      target: "enemy";
      enemyId: string;
      by: string;
      dmg: number;
      hp: number;
      maxHp: number;
      proc?: HitProc;
    }
  | {
      type: "wildsHit";
      target: "player";
      address: string;
      by: string;
      dmg: number;
      hp: number;
      maxHp: number;
      x: number;
      z: number;
    }
  | { type: "wildsSwing"; address: string; enemyId: string; cdMs: number }
  /** Visual only: a lightning bolt on a tile, an arc between two tiles, or a level-up glow. */
  | {
      type: "wildsFx";
      fx: "bolt" | "arc" | "levelUp";
      x: number;
      z: number;
      x2?: number;
      z2?: number;
      address?: string;
      /** levelUp: the level just reached. */
      level?: number;
    }
  | { type: "wildsGateShort"; gateId: string }
  | { type: "wildsGain"; items: Inventory; x: number; z: number; note?: string; noteKey?: GainNoteKey }
  | { type: "wildsNotice"; text: string; tone: "info" | "warn"; key?: NoticeKey; params?: NoticeParams }
  /** `blow`: what did it, for the replay in the Overspace. */
  | { type: "wildsDeath"; lost: Inventory; x: number; z: number; blow: FinalBlow | null }
  /** Overspace: this player asked to leave and is gone after `ms` (stuck in the portal until then). */
  | { type: "wildsAscend"; address: string; ms: number }
  | { type: "wildsPing"; t: number; rttMs: number };

const PING_INTERVAL_MS = 2000;
/** How long after the last hit taken the player counts as "in combat". */
export const COMBAT_LOCK_MS = 6000;
const SELF_REGEN_SEND_MS = 500;
/** A sidestep that ends further than this past melee reach counts as walking away from the fight. */
const SIDESTEP_KEEP_TILES = 2.5;
/** How long a hurt enemy keeps its damage after losing its target before healing to full. */
export const ENEMY_HEAL_GRACE_MS = 7000;
const PATH_RETRY_MS = 450;

const k2 = (x: number, z: number): string => `${x},${z}`;
const cheb = (ax: number, az: number, bx: number, bz: number): number =>
  Math.max(Math.abs(ax - bx), Math.abs(az - bz));
const dist = (ax: number, az: number, bx: number, bz: number): number =>
  Math.hypot(ax - bx, az - bz);
const tileOf = (v: number): number => Math.round(v);
const tilesOf = (keys: Iterable<string>): Array<[number, number]> =>
  [...keys].map((k) => k.split(",").map(Number) as [number, number]);

/** Tiles `pattern` covers for an enemy at (ex, ez) attacking (tx, tz), wherever that is. */
function patternShape(pattern: AttackPattern, ex: number, ez: number, tx: number, tz: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  switch (pattern.kind) {
    case "target":
      for (let dx = -pattern.radius; dx <= pattern.radius; dx++)
        for (let dz = -pattern.radius; dz <= pattern.radius; dz++) out.push([tx + dx, tz + dz]);
      break;
    case "line": {
      let dx = Math.sign(tx - ex);
      const dz = Math.sign(tz - ez);
      if (dx === 0 && dz === 0) dx = 1;
      const px = -dz;
      const pz = dx;
      for (let i = 1; i <= pattern.length; i++) {
        const cx = ex + dx * i;
        const cz = ez + dz * i;
        out.push([cx, cz]);
        if (pattern.width === 3) out.push([cx + px, cz + pz], [cx - px, cz - pz]);
      }
      break;
    }
    case "ring":
      for (let dx = -pattern.outer; dx <= pattern.outer; dx++)
        for (let dz = -pattern.outer; dz <= pattern.outer; dz++) {
          const c = Math.max(Math.abs(dx), Math.abs(dz));
          if (c >= pattern.inner && c <= pattern.outer) out.push([ex + dx, ez + dz]);
        }
      break;
    case "cross":
      for (let i = 1; i <= pattern.arm; i++) out.push([ex + i, ez], [ex - i, ez], [ex, ez + i], [ex, ez - i]);
      break;
  }
  return out;
}

function formatCost(cost: Inventory): string {
  return Object.entries(cost)
    .map(([id, n]) => `${n} ${ITEMS[id as keyof typeof ITEMS]?.name.toLowerCase() ?? id}`)
    .join(", ");
}

/** What a zone persists: graves and block ownership. Player state lives in the world store. */
export type WildsZoneSnapshot = {
  graves: Bag[];
  blocks: Record<string, { owner: string; recipe: RecipeId }>;
};

export class WildsEngine {
  private readonly players = new Map<string, PlayerRec>();
  private readonly nodes = new Map<string, NodeState>();
  private readonly enemies = new Map<string, EnemyState>();
  private readonly gates = new Map<string, GateSeed>();
  private readonly bags = new Map<string, Bag>();
  private readonly blocks = new Map<string, { owner: string; recipe: RecipeId }>();
  private readonly telegraphs = new Map<string, Telegraph>();
  private readonly dirtyEnemies = new Set<string>();
  private seq = 0;
  /** Monsters defeated here since the server started; tells how many fell to one swing. */
  private kills = 0;
  private lastPingAt = 0;
  private views = new Map<string, WildsPlayerView>();

  readonly roomId: string;

  /** Block placing / removing (see WILDS_BUILDING_ENABLED). Tests switch it on. */
  buildingEnabled = WILDS_BUILDING_ENABLED;

  constructor(
    private readonly host: WildsHost,
    readonly zone: ZoneDef,
    private readonly world: WildsWorldLink,
    snapshot?: WildsZoneSnapshot | null,
    /** WILDS_NIM_REWARD_SCALE; 0 means no NIM is ever credited. */
    private readonly nimScale = 0
  ) {
    this.roomId = zone.roomId;
    const now = host.now();
    for (const s of zone.nodes) {
      this.nodes.set(s.id, { seed: s, charges: this.rollCharges(s.kind), respawnAt: null });
    }
    for (const s of zone.enemies) this.enemies.set(s.id, this.freshEnemy(s, now));
    for (const g of zone.gates) this.gates.set(g.id, g);
    if (snapshot) this.hydrate(snapshot, now);
  }

  // ---------------------------------------------------------------- persistence

  snapshot(): WildsZoneSnapshot {
    return {
      graves: [...this.bags.values()].filter((b) => b.kind === "grave"),
      blocks: Object.fromEntries(this.blocks),
    };
  }

  private hydrate(s: WildsZoneSnapshot, now: number): void {
    for (const b of s.graves ?? []) {
      if (!b || typeof b.id !== "string" || !(b.expiresAt > now)) continue;
      const items = sanitizeInventory(b.items);
      if (inventoryCount(items) === 0) continue;
      this.bags.set(b.id, { ...b, kind: "grave", items });
      const n = Number(String(b.id).split(":")[1]);
      if (Number.isFinite(n)) this.seq = Math.max(this.seq, n);
    }
    for (const [key, row] of Object.entries(s.blocks ?? {})) {
      if (row && typeof row.owner === "string" && isRecipeId(row.recipe)) {
        this.blocks.set(key, { owner: row.owner, recipe: row.recipe });
      }
    }
  }

  /** The player has a grave in this zone at or past `minRegion`. */
  hasGrave(address: string, minRegion = 0): boolean {
    for (const b of this.bags.values()) {
      if (b.kind === "grave" && b.owner === address && regionAt(b.x) >= minRegion) return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- lifecycle hooks

  onEnter(address: string): void {
    const p = this.ensurePlayer(address);
    p.present = true;
    p.engage = null;
    p.channel = null;
    p.walkGoal = null;
    const run = p.prof.run;
    if (run.reached === 0) run.reached = this.zone.index;
    run.reached = Math.max(run.reached, this.zone.index);
    this.world.noteZoneReached(address, this.zone.index, this.host.now());
    // Every zone offers one ability per run, the first time you set foot in it; queued
    // level-up picks follow.
    nextOffer(run, this.zone.index, () => this.host.rng());
    p.prof.hp = Math.min(p.prof.hp, maxHpOf(p.prof));
    this.host.persist();
    this.host.send(address, this.welcome(address));
    this.ping(address, this.host.now());
  }

  onLeave(address: string): void {
    const p = this.players.get(address);
    if (!p) return;
    p.present = false;
    p.engage = null;
    p.channel = null;
    p.walkGoal = null;
    for (const t of this.telegraphs.values()) t.pending.delete(address);
    for (const e of this.enemies.values()) {
      if (e.target === address) this.dropTarget(e);
    }
    this.host.persist();
  }

  /** A manual walk (floor tap) cancels whatever the player was doing. */
  onManualMove(address: string): void {
    const p = this.players.get(address);
    if (!p || !p.present) return;
    if (!p.engage && !p.channel) return;
    // Dodging mid-fight keeps the target: no re-tapping a moving enemy after every step.
    if (p.engage?.kind === "enemy" && this.enemies.get(p.engage.id)?.alive) {
      p.sidestep = true;
      p.inRange = false;
      p.walkGoal = null;
      return;
    }
    p.engage = null;
    p.channel = null;
    p.walkGoal = null;
    this.sendSelf(address, p);
  }

  /** Recently hit: room menu / Leave are refused so a fight can't be escaped by warping out. */
  inCombat(address: string): boolean {
    const p = this.players.get(address);
    if (!p || !p.present || this.host.now() - p.lastDamagedAt >= COMBAT_LOCK_MS) return false;
    // Back in the safe camp the fight is over: leaving is allowed again.
    return !this.playerInCamp(address);
  }

  /** Tile (x,z) is inside this zone's safe camp. */
  inSafe(x: number, z: number): boolean {
    return inRect(this.zone.safe, x, z);
  }

  private playerInCamp(address: string): boolean {
    const v = this.views.get(address);
    return !!v && this.inSafe(tileOf(v.x), tileOf(v.z));
  }

  isPresent(address: string): boolean {
    return this.players.get(address)?.present === true;
  }

  // ---------------------------------------------------------------- client intents

  handleMessage(address: string, msg: Record<string, unknown>): void {
    const p = this.players.get(address);
    if (!p || !p.present) return;
    const now = this.host.now();
    switch (msg.type) {
      case "wildsPong": {
        const t = Number(msg.t);
        const rtt = now - t;
        if (Number.isFinite(rtt) && rtt >= 0 && rtt < 5000) {
          p.rttMs = p.rttMs * 0.7 + rtt * 0.3;
        }
        return;
      }
      case "wildsEngage": {
        const target = msg.target as Record<string, unknown> | null | undefined;
        if (!target || typeof target !== "object") {
          this.onManualMove(address);
          return;
        }
        this.engage(address, p, target, now);
        return;
      }
      case "wildsPlace": {
        if (!this.buildingEnabled) return;
        const recipe = msg.recipe;
        const x = Math.round(Number(msg.x));
        const z = Math.round(Number(msg.z));
        if (!isRecipeId(recipe) || !Number.isFinite(x) || !Number.isFinite(z)) return;
        const why = this.placeBlockedReason(address, p, recipe, x, z, now);
        if (why) {
          this.notice(address, why, "warn");
          return;
        }
        this.setEngage(address, p, { kind: "place", recipe, x, z }, now);
        return;
      }
      case "wildsPickAbility": {
        const id = msg.id;
        const run = p.prof.run;
        if (!isAbilityId(id) || !run.offer || !run.offer.options.includes(id)) return;
        // Abilities are chosen at a safe camp, never mid-fight.
        if (!this.playerInCamp(address)) {
          this.notice(address, "pickAtCamp", "warn");
          return;
        }
        const hpBefore = maxHpOf(p.prof);
        run.abilities[id] = (run.abilities[id] ?? 0) + 1;
        if (isMaxedStack(run, id)) this.world.progress(address, { type: "abilityMaxed" });
        if (run.offer.zone !== LEVEL_OFFER && !run.picked.includes(run.offer.zone)) {
          run.picked.push(run.offer.zone);
        }
        run.offer = null;
        nextOffer(run, this.zone.index, () => this.host.rng());
        // Hearty: the extra max HP arrives filled.
        p.prof.hp += Math.max(0, maxHpOf(p.prof) - hpBefore);
        this.notice(address, { key: "abilityPicked", params: { icon: ABILITIES[id].icon, ability: id } }, "info");
        this.sendSelf(address, p);
        this.host.persist();
        return;
      }
      case "wildsEat": {
        this.eat(address, p, now);
        return;
      }
      case "wildsTravel": {
        this.travel(address, p, Math.floor(Number(msg.zone)));
        return;
      }
      case "wildsRankedStart": {
        this.startRanked(address, p, now);
        return;
      }
      case "wildsDevKnockout": {
        // The FX lab's way to the Overspace, without finding something to lose a fight to.
        const view = WILDS_DEV_COMMANDS ? this.host.players(now).find((v) => v.address === address) : undefined;
        if (view) this.killPlayer(address, p, view, now, this.staged(msg.enemy, tileOf(view.x), tileOf(view.z)));
        return;
      }
      case "wildsBoard": {
        this.host.send(address, { type: "wildsBoard", board: this.boardFor(address, now) });
        return;
      }
      case "wildsRemove": {
        if (!this.buildingEnabled) return;
        const x = Math.round(Number(msg.x));
        const z = Math.round(Number(msg.z));
        if (!Number.isFinite(x) || !Number.isFinite(z)) return;
        const key = this.host.topBlockKey(x, z);
        const owned = key ? this.blocks.get(key) : undefined;
        if (!key || !owned || owned.owner !== address) {
          this.notice(address, "ownBlocksOnly", "warn");
          return;
        }
        this.setEngage(address, p, { kind: "remove", x, z }, now);
        return;
      }
      default:
        return;
    }
  }

  private engage(
    address: string,
    p: PlayerRec,
    target: Record<string, unknown>,
    now: number
  ): void {
    const id = String(target.id ?? "");
    switch (target.kind) {
      case "node": {
        const n = this.nodes.get(id);
        if (!n) return;
        if (n.respawnAt !== null) {
          this.notice(address, { key: "nodeDepleted", params: { node: n.seed.kind } }, "warn");
          return;
        }
        this.setEngage(address, p, { kind: "node", id }, now);
        return;
      }
      case "enemy": {
        const e = this.enemies.get(id);
        if (!e || !e.alive) return;
        this.setEngage(address, p, { kind: "enemy", id }, now);
        return;
      }
      case "gate": {
        if (!this.gates.has(id)) return;
        this.setEngage(address, p, { kind: "gate", id }, now);
        return;
      }
      case "waystone": {
        if (id !== this.zone.waystone.id) return;
        this.setEngage(address, p, { kind: "waystone", id }, now);
        return;
      }
      case "campstone": {
        if (id !== WILDS_CAMP_STONE.id) return;
        this.setEngage(address, p, { kind: "campstone", id }, now);
        return;
      }
      case "bag": {
        const b = this.bags.get(id);
        if (!b) return;
        if (b.owner !== address) {
          this.notice(address, "notYourBag", "warn");
          return;
        }
        this.setEngage(address, p, { kind: "bag", id }, now);
        return;
      }
      default:
        return;
    }
  }

  private setEngage(address: string, p: PlayerRec, e: Engage, now: number): void {
    const same =
      p.engage &&
      p.engage.kind === e.kind &&
      JSON.stringify(p.engage) === JSON.stringify(e);
    p.sidestep = false;
    if (!same) {
      p.channel = null;
      p.inRange = false;
      p.walkGoal = null;
      p.nextPathAt = 0;
    }
    p.engage = e;
    // Instant feedback for in-range one-shots (build taps on mobile feel laggy otherwise).
    this.processEngage(address, p, this.views.get(address) ?? null, now);
    if (p.engage) this.sendSelf(address, p);
  }

  // ---------------------------------------------------------------- tick

  tick(): void {
    const now = this.host.now();
    this.views = new Map(this.host.players(now).map((v) => [v.address, v]));
    for (const [addr, p] of this.players) {
      if (p.present && !this.views.has(addr)) this.onLeave(addr);
    }
    this.tickNodes(now);
    this.tickEnemies(now);
    this.tickTelegraphs(now);
    for (const [addr, p] of this.players) {
      if (!p.present) continue;
      const view = this.views.get(addr) ?? null;
      this.processEngage(addr, p, view, now);
      this.autoPickup(addr, p, view);
      this.regen(addr, p, now);
    }
    this.tickBags(now);
    if (this.dirtyEnemies.size > 0) {
      const enemies = [...this.dirtyEnemies]
        .map((id) => this.enemies.get(id))
        .filter((e): e is EnemyState => !!e)
        .map((e) => this.enemyWire(e, now));
      this.dirtyEnemies.clear();
      this.host.broadcast({ type: "wildsEnemies", enemies });
    }
    if (now - this.lastPingAt >= PING_INTERVAL_MS) {
      this.lastPingAt = now;
      for (const [addr, p] of this.players) if (p.present) this.ping(addr, now);
    }
  }

  private ping(address: string, now: number): void {
    const p = this.players.get(address);
    this.host.send(address, { type: "wildsPing", t: now, rttMs: Math.round(p?.rttMs ?? 0) });
  }

  // ---------------------------------------------------------------- engagement

  private processEngage(
    address: string,
    p: PlayerRec,
    view: WildsPlayerView | null,
    now: number
  ): void {
    const e = p.engage;
    if (!e || !view) return;
    switch (e.kind) {
      case "node":
        return this.processGather(address, p, view, e.id, now);
      case "enemy":
        return this.processFight(address, p, view, e.id, now);
      case "gate": {
        const g = this.gates.get(e.id);
        if (!g) return this.clearEngage(address, p);
        if (cheb(view.x, view.z, g.x, g.z) > INTERACT_RANGE || view.moving) {
          if (!view.moving) this.approach(address, p, view, g.x, g.z, false, now);
          return;
        }
        this.useGate(address, p, g);
        return;
      }
      case "waystone": {
        const w = this.zone.waystone;
        if (cheb(view.x, view.z, w.x, w.z) > INTERACT_RANGE || view.moving) {
          if (!view.moving) this.approach(address, p, view, w.x, w.z, false, now);
          return;
        }
        this.useWaystone(address, p);
        return;
      }
      case "campstone": {
        const c = WILDS_CAMP_STONE;
        if (cheb(view.x, view.z, c.x, c.z) > INTERACT_RANGE || view.moving) {
          if (!view.moving) this.approach(address, p, view, c.x, c.z, false, now);
          return;
        }
        this.clearEngage(address, p);
        this.host.send(address, this.campStoneFor(address, now));
        return;
      }
      case "bag": {
        const b = this.bags.get(e.id);
        if (!b) return this.clearEngage(address, p);
        const reach = b.kind === "drop" ? DROP_PICKUP_RANGE : BAG_PICKUP_RANGE;
        if (dist(view.x, view.z, b.x, b.z) > reach) {
          if (!view.moving) this.walkOnce(address, p, view, b.x, b.z, now);
          return;
        }
        this.collectBag(address, p, b);
        this.clearEngage(address, p);
        return;
      }
      case "place": {
        if (dist(view.x, view.z, e.x, e.z) > BUILD_RANGE) {
          if (!view.moving) this.approach(address, p, view, e.x, e.z, false, now);
          return;
        }
        const why = this.placeBlockedReason(address, p, e.recipe, e.x, e.z, now);
        if (why) {
          this.notice(address, why, "warn");
          return this.clearEngage(address, p);
        }
        this.doPlace(address, p, e.recipe, e.x, e.z);
        this.clearEngage(address, p);
        return;
      }
      case "remove": {
        if (dist(view.x, view.z, e.x, e.z) > BUILD_RANGE) {
          if (!view.moving) this.approach(address, p, view, e.x, e.z, false, now);
          return;
        }
        this.doRemove(address, p, e.x, e.z);
        this.clearEngage(address, p);
        return;
      }
    }
  }

  private clearEngage(address: string, p: PlayerRec): void {
    p.engage = null;
    p.sidestep = false;
    p.channel = null;
    p.walkGoal = null;
    p.inRange = false;
    this.sendSelf(address, p);
  }

  /** Walk to the best free tile next to (tx,tz). Throttled; gives up when unreachable. */
  /**
   * `radius` > 1 (Hex Pulse) fights from further out: any free tile within that Chebyshev
   * ring and within `maxDist` of the target, nearest to the player first.
   */
  private approach(
    address: string,
    p: PlayerRec,
    view: WildsPlayerView,
    tx: number,
    tz: number,
    chasing: boolean,
    now: number,
    radius = 1,
    maxDist = Infinity,
    avoidSafe = false
  ): void {
    if (now < p.nextPathAt) return;
    p.nextPathAt = now + PATH_RETRY_MS;
    const here = { x: tileOf(view.x), z: tileOf(view.z) };
    const candidates: Array<{ x: number; z: number; d: number }> = [];
    for (let dx = -radius; dx <= radius; dx++) {
      for (let dz = -radius; dz <= radius; dz++) {
        if (dx === 0 && dz === 0) continue;
        const x = tx + dx;
        const z = tz + dz;
        if (dist(x, z, tx, tz) > maxDist) continue;
        if (avoidSafe && this.inSafe(x, z)) continue;
        if (!this.playerStandable(x, z, address)) continue;
        // Orthogonal neighbours first: diagonal reach is fine, but it reads oddly on screen.
        const diag = dx !== 0 && dz !== 0 ? 0.35 : 0;
        candidates.push({ x, z, d: dist(here.x, here.z, x, z) + diag });
      }
    }
    candidates.sort((a, b) => a.d - b.d);
    if (p.walkGoal && candidates.some((c) => c.x === p.walkGoal!.x && c.z === p.walkGoal!.z)) {
      if (view.moving) return;
    }
    for (const c of candidates.slice(0, 4)) {
      if (c.x === here.x && c.z === here.z) return;
      if (this.host.walkTo(address, c.x, c.z)) {
        p.walkGoal = { x: c.x, z: c.z };
        return;
      }
    }
    if (!chasing) {
      this.notice(address, "cantReach", "warn");
      this.clearEngage(address, p);
    }
  }

  private walkOnce(
    address: string,
    p: PlayerRec,
    view: WildsPlayerView,
    x: number,
    z: number,
    now: number
  ): void {
    if (now < p.nextPathAt) return;
    p.nextPathAt = now + PATH_RETRY_MS;
    if (tileOf(view.x) === x && tileOf(view.z) === z) return;
    if (!this.host.walkTo(address, x, z)) {
      this.notice(address, "cantReach", "warn");
      this.clearEngage(address, p);
    }
  }

  private processGather(
    address: string,
    p: PlayerRec,
    view: WildsPlayerView,
    nodeId: string,
    now: number
  ): void {
    const n = this.nodes.get(nodeId);
    if (!n) return this.clearEngage(address, p);
    if (n.respawnAt !== null) {
      this.notice(address, { key: "nodeDepleted", params: { node: n.seed.kind } }, "info");
      return this.clearEngage(address, p);
    }
    const inRange = cheb(view.x, view.z, n.seed.x, n.seed.z) <= INTERACT_RANGE;
    if (!inRange || view.moving) {
      if (p.channel) {
        p.channel = null;
        this.sendSelf(address, p);
      }
      if (!view.moving && !inRange) this.approach(address, p, view, n.seed.x, n.seed.z, false, now);
      return;
    }
    const def = NODES[n.seed.kind];
    const stats = abilityStats(p.prof.run.abilities);
    const cycleMs = Math.round(def.cycleMs * stats.gatherMult);
    if (def.cook && (p.prof.inv[def.cook.input] ?? 0) <= 0) {
      const params = { itemLower: def.cook.input };
      this.notice(address, { key: p.channel ? "outOf" : "noneToCook", params }, "info");
      return this.clearEngage(address, p);
    }
    if (!p.channel || p.channel.nodeId !== nodeId) {
      p.channel = { nodeId, startedAt: now, durationMs: cycleMs };
      this.sendSelf(address, p);
      return;
    }
    if (now < p.channel.startedAt + p.channel.durationMs) return;
    if (def.cook) {
      spend(p.prof.inv, { [def.cook.input]: 1 });
      const cooked = addItems(p.prof.inv, { [def.cook.output]: 1 });
      this.host.send(address, { type: "wildsGain", items: cooked, x: n.seed.x, z: n.seed.z });
      this.world.progress(address, { type: "cook" });
      this.gotItems(address, cooked);
      this.host.persist();
      p.channel = { nodeId, startedAt: now, durationMs: cycleMs };
      this.sendSelf(address, p);
      return;
    }
    const gain = rollYields(def.yields, () => this.host.rng());
    if (inventoryCount(gain) > 0 && this.host.rng() < stats.luckyChance) {
      for (const id of Object.keys(gain) as ItemId[]) gain[id] = (gain[id] ?? 0) * 2;
    }
    const added = addItems(p.prof.inv, gain);
    if (inventoryCount(gain) > 0) {
      n.charges -= 1;
      this.host.send(address, { type: "wildsGain", items: added, x: n.seed.x, z: n.seed.z });
      this.reward(address, def.nimLuna, `gather:${n.seed.kind}`);
      this.gainXp(address, p, GATHER_XP);
      const kept = inventoryCount(added);
      if (kept > 0) this.world.progress(address, { type: "gather", count: kept });
      this.gotItems(address, added);
      if (inventoryCount(added) < inventoryCount(gain)) {
        this.notice(address, "bagFull", "warn");
      }
      this.host.persist();
    } else {
      this.host.send(address, {
        type: "wildsGain",
        items: {},
        x: n.seed.x,
        z: n.seed.z,
        note: GAIN_NOTE_EN[def.mayMiss ? "nothingBit" : "nothing"],
        noteKey: def.mayMiss ? "nothingBit" : "nothing",
      });
    }
    if (n.charges <= 0) {
      n.respawnAt = now + def.respawnMs;
      this.host.broadcast({ type: "wildsNodes", nodes: [this.nodeWire(n)] });
      for (const [addr, other] of this.players) {
        if (other.engage?.kind === "node" && other.engage.id === nodeId) {
          this.clearEngage(addr, other);
        }
      }
      return;
    }
    p.channel = { nodeId, startedAt: now, durationMs: cycleMs };
    this.sendSelf(address, p);
  }

  private gotItems(address: string, items: Inventory): void {
    const ids = (Object.keys(items) as ItemId[]).filter((id) => (items[id] ?? 0) > 0);
    if (ids.length > 0) this.world.progress(address, { type: "items", ids });
  }

  private processFight(
    address: string,
    p: PlayerRec,
    view: WildsPlayerView,
    enemyId: string,
    now: number
  ): void {
    const e = this.enemies.get(enemyId);
    if (!e || !e.alive) return this.clearEngage(address, p);
    const stats = abilityStats(p.prof.run.abilities);
    // No swinging out of the safe camp: step out to fight.
    const inCamp = this.inSafe(tileOf(view.x), tileOf(view.z));
    const d = dist(view.x, view.z, e.x, e.z);
    const inRange = !inCamp && d <= stats.meleeRange;
    if (p.sidestep) {
      // Still walking: the player is steering, never fight it.
      if (view.moving) return;
      // Stopped well clear (or in camp): they walked away, the fight is over.
      if (inCamp || d > stats.meleeRange + SIDESTEP_KEEP_TILES) return this.clearEngage(address, p);
      // Stopped just out of reach while the blow is still coming: hold, don't walk back into it.
      if (!inRange && e.mode === "windup") return;
      p.sidestep = false;
    }
    if (!inRange) {
      p.inRange = false;
      // Chase: re-path when idle, or when the enemy has drifted away from our walk goal.
      const goalStale =
        !p.walkGoal || cheb(p.walkGoal.x, p.walkGoal.z, e.x, e.z) > stats.fightRadius;
      if (!view.moving || goalStale) {
        this.approach(
          address,
          p,
          view,
          e.x,
          e.z,
          true,
          now,
          stats.fightRadius,
          stats.meleeRange - 0.2,
          true
        );
      }
      return;
    }
    if (!p.inRange) {
      p.inRange = true;
      p.nextAttackAt = Math.max(p.nextAttackAt, now + PLAYER_COMBAT.firstSwingDelayMs);
    }
    if (now < p.nextAttackAt) return;
    const cdMs = Math.round(PLAYER_COMBAT.attackCooldownMs * stats.cooldownMult);
    p.nextAttackAt = now + cdMs;
    this.host.broadcast({ type: "wildsSwing", address, enemyId, cdMs });
    let dealt = this.swingAt(address, p, e, stats, now);
    // Double Strike: a free second swing at the same target.
    if (e.alive && stats.echoChance > 0 && this.host.rng() < stats.echoChance) {
      dealt += this.swingAt(address, p, e, stats, now, "echo");
    }
    if (stats.leech > 0 && dealt > 0) this.heal(address, p, Math.max(1, Math.round(dealt * stats.leech)), view);
  }

  /**
   * One auto-attack and everything that rides on it: Momentum, Executioner, Keen Eye, Cleave,
   * Ember Edge and Storm Call. Chance rolls only happen for abilities you have, so a plain
   * character's damage rolls are unchanged. Returns total damage dealt.
   */
  private swingAt(
    address: string,
    p: PlayerRec,
    e: EnemyState,
    stats: ReturnType<typeof abilityStats>,
    now: number,
    proc?: HitProc
  ): number {
    const def = ENEMIES[e.kind];
    const [lo, hi] = PLAYER_COMBAT.damage;
    const base = (lo + Math.floor(this.host.rng() * (hi - lo + 1))) * stats.damageMult;
    let mult = 1;
    if (stats.furyPerHit > 0) {
      if (p.furyTarget === e.seed.id) p.furyHits = Math.min(FURY_MAX_HITS, p.furyHits + 1);
      else {
        p.furyTarget = e.seed.id;
        p.furyHits = 0;
      }
      mult *= 1 + stats.furyPerHit * p.furyHits;
    }
    if (stats.executeMult > 1 && e.hp / def.maxHp < EXECUTE_BELOW) mult *= stats.executeMult;
    let kind = proc;
    if (stats.critChance > 0 && this.host.rng() < stats.critChance) {
      mult *= 2;
      kind = "crit";
    }
    const dmg = Math.max(1, Math.round(base * mult));
    const ex = e.x;
    const ez = e.z;
    const killsBefore = this.kills;
    let dealt = this.damageEnemy(e, address, dmg, now, kind);
    if (stats.cleave > 0) {
      const splash = Math.max(1, Math.round(dmg * stats.cleave));
      for (const o of this.enemies.values()) {
        if (o === e || !o.alive || cheb(o.x, o.z, ex, ez) > 1) continue;
        dealt += this.damageEnemy(o, address, splash, now, "cleave");
      }
    }
    if (stats.burnDps > 0 && e.alive) {
      e.burn = { by: address, dps: stats.burnDps, until: now + BURN_MS, nextAt: now + 1000 };
    }
    if (stats.stormChance > 0 && this.host.rng() < stats.stormChance) {
      const bolt = Math.max(1, Math.round(base * 1.5));
      this.host.broadcast({ type: "wildsFx", fx: "bolt", x: ex, z: ez });
      if (e.alive) dealt += this.damageEnemy(e, address, bolt, now, "storm");
      let arc: EnemyState | null = null;
      let best = Infinity;
      for (const o of this.enemies.values()) {
        if (o === e || !o.alive) continue;
        const d = dist(o.x, o.z, ex, ez);
        if (d <= STORM_ARC_RANGE && d < best) {
          best = d;
          arc = o;
        }
      }
      if (arc) {
        this.host.broadcast({ type: "wildsFx", fx: "arc", x: ex, z: ez, x2: arc.x, z2: arc.z });
        dealt += this.damageEnemy(arc, address, Math.max(1, Math.round(bolt * 0.75)), now, "storm");
      }
    }
    if (this.kills - killsBefore >= 2) this.world.progress(address, { type: "multiKill" });
    return dealt;
  }

  /** Experience (shown as the XP bar); a level-up queues an ability pick (shown when nothing else is). */
  private gainXp(address: string, p: PlayerRec, amount: number): void {
    const run = p.prof.run;
    if (run.reached === 0 || run.level >= MAX_LEVEL || !(amount > 0)) return;
    const levels = addXp(run, amount);
    this.host.send(address, { type: "wildsXp", amount });
    if (levels <= 0) {
      this.sendSelf(address, p);
      return;
    }
    this.world.progress(address, { type: "level", level: run.level, last: run.level >= MAX_LEVEL });
    nextOffer(run, this.zone.index, () => this.host.rng());
    const v = this.views.get(address);
    this.host.broadcast({ type: "wildsFx", fx: "levelUp", address, level: run.level, x: v?.x ?? 0, z: v?.z ?? 0 });
    this.notice(address, "stronger", "info");
    this.sendSelf(address, p);
    this.host.persist();
  }

  private damageEnemy(e: EnemyState, by: string, dmg: number, now: number, proc?: HitProc): number {
    const def = ENEMIES[e.kind];
    const dealt = Math.min(dmg, e.hp);
    e.hp -= dealt;
    e.damageBy.set(by, (e.damageBy.get(by) ?? 0) + dealt);
    if (e.hp > 0) e.healAt = null;
    if (!e.target && e.hp > 0) {
      e.target = by;
      if (e.mode !== "windup") e.mode = "chase";
    }
    this.host.broadcast({
      type: "wildsHit",
      target: "enemy",
      enemyId: e.seed.id,
      by,
      dmg: dealt,
      hp: e.hp,
      maxHp: def.maxHp,
      ...(proc ? { proc } : {}),
    });
    if (e.hp <= 0) this.killEnemy(e, by, now);
    else this.dirtyEnemies.add(e.seed.id);
    return dealt;
  }

  private killEnemy(e: EnemyState, by: string, now: number): void {
    this.kills += 1;
    let interrupted = false;
    const def = ENEMIES[e.kind];
    e.alive = false;
    e.respawnAt = now + def.respawnMs;
    e.mode = "idle";
    e.target = null;
    e.burn = null;
    if (e.windupId) {
      const t = this.telegraphs.get(e.windupId);
      // Killing an enemy before its wind-up finishes cancels the attack: a reward for fast kills.
      if (t && now < t.startedAt + t.windupMs) {
        this.telegraphs.delete(t.id);
        this.host.broadcast({ type: "wildsTelegraphEnd", id: t.id, cancelled: true });
        interrupted = true;
      }
      e.windupId = null;
    }
    let top: string | null = null;
    let best = -1;
    for (const [addr, d] of e.damageBy) {
      if (d > best && this.players.get(addr)?.present) {
        best = d;
        top = addr;
      }
    }
    // Everyone who hurt it (and is still here) shares its full experience.
    const helpers = [...e.damageBy.keys()];
    const shared = helpers.filter((a) => this.players.get(a)?.present).length >= 2;
    const alone = ELITE_ENEMIES.has(e.kind) && helpers.length === 1;
    const hurt = e.hurt;
    e.hurt = new Set();
    e.damageBy.clear();
    this.dirtyEnemies.add(e.seed.id);
    for (const [addr, p] of this.players) {
      if (p.engage?.kind === "enemy" && p.engage.id === e.seed.id) this.clearEngage(addr, p);
    }
    for (const addr of helpers) {
      const hp = this.players.get(addr);
      // Outgrown zones give less (see xpMultiplier); never less than 1.
      if (hp?.present) {
        const mult = xpMultiplier(hp.prof.run.level, this.zone.index);
        this.gainXp(addr, hp, Math.max(1, Math.round(def.xp * mult)));
        this.world.progress(addr, {
          type: "kill",
          enemy: e.kind,
          interrupted: interrupted && addr === by,
          shared,
          untouched: alone && !hurt.has(addr),
        });
      }
    }
    if (!top) return;
    const items = rollYields(def.drops, () => this.host.rng());
    if (inventoryCount(items) > 0) {
      this.addBag({
        id: `drop:${++this.seq}`,
        kind: "drop",
        owner: top,
        x: e.x,
        z: e.z,
        items,
        expiresAt: now + DROP_TTL_MS,
      });
    }
    this.reward(top, def.nimLuna, `kill:${e.kind}`);
  }

  private reward(address: string, baseLuna: number, reason: string): void {
    if (baseLuna <= 0 || !this.host.creditNim) return;
    const mult = ZONE_NIM_MULTIPLIER[this.zone.index] ?? 1;
    const luna = Math.floor(baseLuna * mult * this.nimScale);
    if (luna >= 1) this.host.creditNim(address, luna, `z${this.zone.index}:${reason}`);
  }

  /**
   * A knockout empties your bag, so you could never pay your way back to the grave. While you
   * own a grave past this crossing (further into this zone, or in a later zone) it lets you
   * through for free - without unlocking it for the run.
   */
  private hasGraveBeyond(address: string, g: GateSeed): boolean {
    return (
      this.hasGrave(address, g.toRegion) ||
      this.world.hasGraveInLaterZone(address, this.zone.index)
    );
  }

  private crossTo(address: string, p: PlayerRec, x: number, z: number): void {
    p.engage = null;
    p.channel = null;
    p.walkGoal = null;
    for (const e of this.enemies.values()) if (e.target === address) this.dropTarget(e);
    this.host.teleportInRoom(address, x, z);
  }

  private useGate(address: string, p: PlayerRec, g: GateSeed): void {
    const run = p.prof.run;
    const open =
      g.kind === "return" || run.unlocked.includes(g.unlockId) || this.world.freePassage(address);
    if (open) {
      this.crossTo(address, p, g.toX, g.toZ);
      this.sendSelf(address, p);
      return;
    }
    if (this.hasGraveBeyond(address, g)) {
      this.crossTo(address, p, g.toX, g.toZ);
      this.notice(address, { key: "gateOpenBagAhead", params: { gate: g.id }, en: { gate: g.name } }, "info");
      this.sendSelf(address, p);
      return;
    }
    if (!canAfford(p.prof.inv, g.cost)) {
      // The cost label above the gate already shows what's missing (in red).
      this.host.send(address, { type: "wildsGateShort", gateId: g.id });
      return this.clearEngage(address, p);
    }
    spend(p.prof.inv, g.cost);
    run.unlocked.push(g.unlockId);
    this.world.progress(address, { type: "barrier" });
    this.crossTo(address, p, g.toX, g.toZ);
    this.notice(address, { key: "gateOpened", params: { gate: g.id }, en: { gate: g.name } }, "info");
    this.host.send(address, { type: "wildsGates", gates: this.gatesFor(address) });
    this.sendSelf(address, p);
    this.host.persist();
  }

  /** Open zones: pay the attunement once per run (free while your grave lies further on). */
  private attuneWaystone(address: string, p: PlayerRec): boolean {
    const w = this.zone.waystone;
    const run = p.prof.run;
    const id = waystoneUnlockId(this.zone.index);
    if (!w.cost || inventoryCount(w.cost) === 0 || run.unlocked.includes(id)) return true;
    if (this.world.freePassage(address)) return true;
    if (this.world.hasGraveInLaterZone(address, this.zone.index)) return true;
    if (!canAfford(p.prof.inv, w.cost)) {
      this.host.send(address, { type: "wildsGateShort", gateId: w.id });
      this.clearEngage(address, p);
      return false;
    }
    spend(p.prof.inv, w.cost);
    run.unlocked.push(id);
    this.notice(address, { key: "waystoneAttuned", params: { waystone: w.id }, en: { waystone: w.name } }, "info");
    return true;
  }

  private useWaystone(address: string, p: PlayerRec): void {
    if (!this.attuneWaystone(address, p)) return;
    const next = zoneByIndex(this.zone.index + 1);
    p.engage = null;
    p.channel = null;
    p.walkGoal = null;
    for (const e of this.enemies.values()) if (e.target === address) this.dropTarget(e);
    for (const t of this.telegraphs.values()) t.pending.delete(address);
    const run = p.prof.run;
    if (!next) {
      // Summit: the Wilds stay cleared for good and the run carries on (free play). Every
      // zone is open from the camp stones from now on.
      const first = !p.prof.cleared;
      const ranked = !!p.prof.ranked;
      this.world.clearSummit(address, this.host.now());
      if (first || ranked) {
        const abilities = Object.values(run.abilities).reduce((a, b) => a + (b ?? 0), 0);
        this.host.send(address, { type: "wildsCleared", abilities, first });
      } else {
        this.notice(address, "summit", "info");
      }
      this.sendSelf(address, p);
      this.host.persist();
      return;
    }
    run.reached = Math.max(run.reached, next.index);
    this.host.persist();
    p.present = false;
    // Its west door leads back here: arrive on it.
    this.host.travelToZone(address, next.roomId, WILDS_HUB_DOOR.x, WILDS_HUB_DOOR.z);
  }

  // ---------------------------------------------------------------- camp stone

  /** Standing in the safe camp (where the fight is over): the camp stone's actions work. */
  private atCamp(address: string): boolean {
    if (this.playerInCamp(address)) return true;
    this.notice(address, "standInCamp", "warn");
    return false;
  }

  /** Camp-stone fast travel to another zone you have reached (any zone once cleared). */
  private travel(address: string, p: PlayerRec, zoneIndex: number): void {
    if (!this.atCamp(address)) return;
    const lock = this.world.travelLock(address);
    if (lock === "ranked") {
      this.notice(address, "noTravelRanked", "warn");
      return;
    }
    if (lock === "grave") {
      this.notice(address, "bagFirst", "warn");
      return;
    }
    const target = zoneByIndex(zoneIndex);
    if (!target || !this.world.travelZones(address, this.zone.index).includes(zoneIndex)) {
      this.notice(address, "zoneNotReached", "warn");
      return;
    }
    p.engage = null;
    p.channel = null;
    p.walkGoal = null;
    for (const e of this.enemies.values()) if (e.target === address) this.dropTarget(e);
    for (const t of this.telegraphs.values()) t.pending.delete(address);
    const run = p.prof.run;
    run.reached = Math.max(run.reached, target.index);
    this.host.persist();
    p.present = false;
    this.host.travelToZone(address, target.roomId, WILDS_SPAWN.x, WILDS_SPAWN.z);
  }

  /** Today's ranked run: zone 1's camp stone, once per UTC day. */
  private startRanked(address: string, p: PlayerRec, now: number): void {
    if (this.zone.index !== 1) {
      this.notice(address, "rankedInMeadow", "warn");
      return;
    }
    if (!this.atCamp(address)) return;
    const why = this.world.startRanked(address, now);
    if (why) {
      this.notice(address, why, "warn");
      return;
    }
    p.engage = null;
    p.channel = null;
    p.walkGoal = null;
    nextOffer(p.prof.run, this.zone.index, () => this.host.rng());
    this.notice(address, "rankedStarted", "info");
    this.host.send(address, { type: "wildsGates", gates: this.gatesFor(address) });
    this.sendSelf(address, p);
    this.host.persist();
  }

  private campStoneFor(address: string, now: number): WildsOutMsg {
    const open = new Set(this.world.travelZones(address, this.zone.index));
    const board = this.world.board;
    const score = (day: string): RankedScoreWire | null => {
      const r = board.resultOn(day, address);
      if (!r) return null;
      return {
        depth: r.depth,
        zoneName: zoneByIndex(r.depth)?.name ?? `Zone ${r.depth}`,
        cleared: r.cleared,
        timeMs: r.timeMs,
        rank: board.rankOn(day, address) ?? 0,
      };
    };
    return {
      type: "wildsCampStone",
      zones: ZONES.map((z) => ({
        index: z.index,
        name: z.name,
        state: z.index === this.zone.index ? "here" : open.has(z.index) ? "open" : "locked",
      })),
      today: score(utcDay(now)),
      yesterday: score(utcDay(now - 24 * 60 * 60 * 1000)),
    };
  }

  private boardRow(r: RankedResult, rank: number, viewer: string): BoardRowWire {
    const name = this.host.displayName?.(r.address) ?? `${r.address.slice(0, 9)}…`;
    return {
      rank,
      name,
      depth: r.depth,
      zoneName: zoneByIndex(r.depth)?.name ?? `Zone ${r.depth}`,
      cleared: r.cleared,
      timeMs: r.timeMs,
      me: r.address === viewer,
      day: r.day,
    };
  }

  private boardFor(address: string, now: number): BoardWire {
    const board = this.world.board;
    const day = utcDay(now);
    const today = board.day(day, 10).map((r, i) => this.boardRow(r, i + 1, address));
    const allTime = board.allTime(10).map((r, i) => this.boardRow(r, i + 1, address));
    const mine = board.resultOn(day, address);
    const best = board.bestOf(address);
    return {
      day,
      today,
      allTime,
      myToday:
        mine && !today.some((r) => r.me)
          ? this.boardRow(mine, board.rankOn(day, address) ?? 0, address)
          : null,
      myBest:
        best && !allTime.some((r) => r.me)
          ? this.boardRow(best, board.rankAllTime(address) ?? 0, address)
          : null,
    };
  }

  // ---------------------------------------------------------------- building

  private placeBlockedReason(
    address: string,
    p: PlayerRec,
    recipe: RecipeId,
    x: number,
    z: number,
    now: number
  ): Notice | NoticeKey | null {
    const r = RECIPES[recipe];
    if (!canAfford(p.prof.inv, r.cost)) {
      return { key: "cantAfford", params: { recipe, cost: formatCost(r.cost) }, en: { recipe: r.name } };
    }
    if (!this.inBounds(x, z) || !this.host.isFloorWalkable(x, z)) return "cantBuildThere";
    if (x === WILDS_HUB_DOOR.x && z === WILDS_HUB_DOOR.z) return "keepExitClear";
    if (cheb(x, z, WILDS_SPAWN.x, WILDS_SPAWN.z) <= 1) return "keepArrivalClear";
    if (this.enemyOn(x, z)) return "somethingInWay";
    for (const b of this.bags.values()) if (b.x === x && b.z === z) return "bagThere";
    for (const [addr, v] of this.views) {
      if (tileOf(v.x) === x && tileOf(v.z) === z) {
        return addr === address ? "stepOff" : "someoneThere";
      }
    }
    void now;
    return null;
  }

  private doPlace(address: string, p: PlayerRec, recipe: RecipeId, x: number, z: number): void {
    const r = RECIPES[recipe];
    const key = this.host.placeBlock(x, z, r.colorRgb);
    if (!key) {
      this.notice(address, "stackFull", "warn");
      return;
    }
    spend(p.prof.inv, r.cost);
    this.blocks.set(key, { owner: address, recipe });
    this.host.send(address, { type: "wildsBlocks", ownedBlocks: this.ownedBlocks(address) });
    this.host.persist();
  }

  private doRemove(address: string, p: PlayerRec, x: number, z: number): void {
    const key = this.host.topBlockKey(x, z);
    const owned = key ? this.blocks.get(key) : undefined;
    if (!key || !owned || owned.owner !== address) {
      this.notice(address, "ownBlocksOnly", "warn");
      return;
    }
    if (!this.host.removeBlock(key)) return;
    this.blocks.delete(key);
    const refund = addItems(p.prof.inv, refundFor(RECIPES[owned.recipe].cost));
    this.host.send(address, { type: "wildsGain", items: refund, x, z });
    this.host.send(address, { type: "wildsBlocks", ownedBlocks: this.ownedBlocks(address) });
    this.host.persist();
  }

  private ownedBlocks(address: string): string[] {
    const out: string[] = [];
    for (const [k, b] of this.blocks) if (b.owner === address) out.push(k);
    return out;
  }

  // ---------------------------------------------------------------- bags

  private addBag(b: Bag): void {
    this.bags.set(b.id, b);
    this.broadcastBags();
  }

  private autoPickup(address: string, p: PlayerRec, view: WildsPlayerView | null): void {
    if (!view) return;
    for (const b of this.bags.values()) {
      if (b.owner !== address) continue;
      const reach = b.kind === "drop" ? DROP_PICKUP_RANGE : BAG_PICKUP_RANGE;
      if (dist(view.x, view.z, b.x, b.z) > reach) continue;
      this.collectBag(address, p, b);
    }
  }

  private collectBag(address: string, p: PlayerRec, b: Bag): void {
    const added = addItems(p.prof.inv, b.items);
    for (const [id, n] of Object.entries(added)) {
      const left = (b.items[id as keyof Inventory] ?? 0) - (n ?? 0);
      if (left > 0) b.items[id as keyof Inventory] = left;
      else delete b.items[id as keyof Inventory];
    }
    if (inventoryCount(added) > 0) {
      this.host.send(address, {
        type: "wildsGain",
        items: added,
        x: b.x,
        z: b.z,
        ...(b.kind === "grave" ? { note: GAIN_NOTE_EN.recovered, noteKey: "recovered" as const } : {}),
      });
      this.sendSelf(address, p);
      this.host.persist();
      if (b.kind === "grave") this.world.progress(address, { type: "bagRecovered" });
      this.gotItems(address, added);
    }
    if (inventoryCount(b.items) === 0) {
      this.bags.delete(b.id);
      this.broadcastBags();
    }
  }

  private tickBags(now: number): void {
    let changed = false;
    for (const [id, b] of this.bags) {
      if (b.expiresAt <= now) {
        this.bags.delete(id);
        changed = true;
      }
    }
    if (changed) {
      this.broadcastBags();
      this.host.persist();
    }
  }

  private broadcastBags(): void {
    for (const [addr, p] of this.players) {
      if (p.present) this.host.send(addr, { type: "wildsBags", bags: this.bagsFor(addr) });
    }
  }

  /** `address`: whose own bags to mark; null marks none. */
  private bagsFor(address: string | null): BagWire[] {
    const now = this.host.now();
    return [...this.bags.values()].map((b) => ({
      id: b.id,
      kind: b.kind,
      x: b.x,
      z: b.z,
      mine: b.owner === address,
      count: inventoryCount(b.items),
      expiresInMs: Math.max(0, b.expiresAt - now),
    }));
  }

  // ---------------------------------------------------------------- player HP

  private regen(address: string, p: PlayerRec, now: number): void {
    const maxHp = maxHpOf(p.prof);
    if (p.prof.hp >= maxHp) return;
    // Resting in the safe camp heals much faster than out in the open.
    const camp = this.playerInCamp(address);
    const delay = camp ? CAMP_REGEN_DELAY_MS : PLAYER_COMBAT.regenDelayMs;
    if (now - p.lastDamagedAt < delay) return;
    p.regenCarry += ((camp ? CAMP_REGEN_PER_SEC : PLAYER_COMBAT.regenPerSec) * 100) / 1000;
    if (p.regenCarry < 1) return;
    const whole = Math.floor(p.regenCarry);
    p.regenCarry -= whole;
    p.prof.hp = Math.min(maxHp, p.prof.hp + whole);
    if (now - p.lastSelfSentAt >= SELF_REGEN_SEND_MS || p.prof.hp >= maxHp) {
      this.sendSelf(address, p);
    }
  }

  private heal(address: string, p: PlayerRec, amount: number, view: WildsPlayerView | null): number {
    const maxHp = maxHpOf(p.prof);
    const healed = Math.max(0, Math.min(amount, maxHp - p.prof.hp));
    if (healed <= 0) return 0;
    p.prof.hp += healed;
    const v = view ?? this.views.get(address);
    this.host.broadcast({
      type: "wildsHeal",
      address,
      amount: healed,
      hp: p.prof.hp,
      maxHp,
      x: v?.x ?? 0,
      z: v?.z ?? 0,
    });
    this.sendSelf(address, p);
    return healed;
  }

  /** Eat the best food you carry. Allowed mid-fight; a short cooldown keeps it a decision. */
  private eat(address: string, p: PlayerRec, now: number): void {
    const food = (Object.keys(FOODS) as ItemId[])
      .filter((id) => (p.prof.inv[id] ?? 0) > 0)
      .sort((a, b) => (FOODS[b]?.heal ?? 0) - (FOODS[a]?.heal ?? 0))[0];
    if (!food) {
      const raw = (p.prof.inv.fish ?? 0) > 0;
      this.notice(address, raw ? "cookAtCampfire" : "nothingToEat", "warn");
      return;
    }
    if (p.prof.hp >= maxHpOf(p.prof)) {
      this.notice(address, "fullHealth", "info");
      return;
    }
    if (now < p.nextEatAt) return;
    p.nextEatAt = now + EAT_COOLDOWN_MS;
    if (p.prof.hp <= CLOSE_CALL_HP) this.world.progress(address, { type: "closeCall" });
    spend(p.prof.inv, { [food]: 1 });
    this.heal(address, p, FOODS[food]!.heal, null);
    this.host.persist();
  }

  private damagePlayer(address: string, by: EnemyState, attack: Telegraph, now: number): void {
    const p = this.players.get(address);
    const view = this.views.get(address);
    if (!p || !p.present || !view) return;
    if (this.inSafe(tileOf(view.x), tileOf(view.z))) return;
    const stats = abilityStats(p.prof.run.abilities);
    const dmg = Math.max(1, Math.round(attack.damage * stats.damageTakenMult));
    p.prof.hp = Math.max(0, p.prof.hp - dmg);
    p.lastDamagedAt = now;
    p.regenCarry = 0;
    by.hurt.add(address);
    let secondWind = false;
    if (p.prof.hp <= 0 && stats.secondWind && !p.prof.run.secondWindUsed) {
      p.prof.run.secondWindUsed = true;
      p.prof.hp = Math.round(stats.maxHp * 0.3);
      secondWind = true;
    }
    this.host.broadcast({
      type: "wildsHit",
      target: "player",
      address,
      by: by.seed.id,
      dmg,
      hp: p.prof.hp,
      maxHp: stats.maxHp,
      x: view.x,
      z: view.z,
    });
    if (secondWind) {
      this.notice(address, "secondWind", "info");
      this.world.progress(address, { type: "secondWind" });
    }
    if (stats.thorns > 0 && by.alive) {
      this.damageEnemy(by, address, Math.max(1, Math.round(dmg * stats.thorns)), now, "thorns");
    }
    if (p.prof.hp <= 0) {
      this.killPlayer(address, p, view, now, this.finalBlow(by, attack, tileOf(view.x), tileOf(view.z)));
      return;
    }
    // Auto-retaliate: a hit pulls you into the fight when idle or gathering - never while
    // you are walking away, building, or already fighting something else.
    const busy = p.engage && p.engage.kind !== "node";
    if (!busy && !view.moving) {
      p.engage = { kind: "enemy", id: by.seed.id };
      p.channel = null;
      p.inRange = false;
      p.walkGoal = null;
    }
    this.sendSelf(address, p);
  }

  private finalBlow(e: EnemyState, attack: Telegraph, x: number, z: number): FinalBlow {
    const def = ENEMIES[e.kind];
    const last = { tiles: tilesOf(attack.tiles), windupMs: attack.windupMs };
    // The second stage of a combo makes no sense without the first; that one is over, so it is
    // drawn up again, aimed at where the player ended.
    const first = { tiles: tilesOf(this.patternTiles(def.pattern, e, x, z)), windupMs: def.windupMs };
    return { enemyId: e.seed.id, kind: e.kind, x: e.x, z: e.z, strikes: attack.followUp ? [first, last] : [last] };
  }

  /** What `kind`, or the nearest enemy, would have done to somebody at (x, z). Development only. */
  private staged(kind: unknown, x: number, z: number): FinalBlow | null {
    const near = [...this.enemies.values()]
      .filter((e) => (typeof kind === "string" ? e.kind === kind : e.alive))
      .sort((a, b) => dist(a.x, a.z, x, z) - dist(b.x, b.z, x, z))[0];
    if (!near) return null;
    const def = ENEMIES[near.kind];
    const ex = x + (near.x >= x ? 1 : -1) * def.attackRange;
    const strikes = [def, ...(def.followUp ? [def.followUp] : [])].map((s) => ({
      tiles: patternShape(s.pattern, ex, z, x, z),
      windupMs: s.windupMs,
    }));
    return { enemyId: near.seed.id, kind: near.kind, x: ex, z, strikes };
  }

  private killPlayer(address: string, p: PlayerRec, view: WildsPlayerView, now: number, blow: FinalBlow | null): void {
    const lost = { ...p.prof.inv };
    const x = tileOf(view.x);
    const z = tileOf(view.z);
    if (inventoryCount(lost) > 0) {
      this.addBag({
        id: `grave:${++this.seq}`,
        kind: "grave",
        owner: address,
        x,
        z,
        items: lost,
        expiresAt: now + GRAVE_TTL_MS,
      });
    }
    p.prof.inv = {};
    // Knockout ends the run: abilities and barrier unlocks are gone, HP back to base.
    this.world.endRun(address, "knockout", now);
    this.world.progress(address, { type: "knockout" });
    p.prof.hp = PLAYER_COMBAT.maxHp;
    p.lastDamagedAt = 0; // the fight is over: no room-menu lock when they come back
    p.engage = null;
    p.channel = null;
    p.walkGoal = null;
    for (const e of this.enemies.values()) if (e.target === address) this.dropTarget(e);
    for (const t of this.telegraphs.values()) t.pending.delete(address);
    this.host.send(address, { type: "wildsDeath", lost, x, z, blow });
    this.host.persist();
    p.present = false;
    this.host.sendToOverspace(address);
  }

  // ---------------------------------------------------------------- nodes

  private rollCharges(kind: NodeKind): number {
    const [lo, hi] = NODES[kind].charges;
    return lo + Math.floor(this.host.rng() * (hi - lo + 1));
  }

  private tickNodes(now: number): void {
    const back: NodeWire[] = [];
    for (const n of this.nodes.values()) {
      if (n.respawnAt !== null && now >= n.respawnAt) {
        n.respawnAt = null;
        n.charges = this.rollCharges(n.seed.kind);
        back.push(this.nodeWire(n));
      }
    }
    if (back.length > 0) this.host.broadcast({ type: "wildsNodes", nodes: back });
  }

  // ---------------------------------------------------------------- enemies

  private freshEnemy(seed: EnemySeed, now: number): EnemyState {
    return {
      seed,
      kind: seed.kind,
      alive: true,
      respawnAt: 0,
      hp: ENEMIES[seed.kind].maxHp,
      x: seed.x,
      z: seed.z,
      fromX: seed.x,
      fromZ: seed.z,
      stepEndsAt: now,
      nextStepAt: now,
      nextAttackAt: now,
      nextWanderAt: now + 2000 + this.host.rng() * 4000,
      mode: "idle",
      target: null,
      windupId: null,
      damageBy: new Map(),
      hurt: new Set(),
      healAt: null,
      burn: null,
    };
  }

  private dropTarget(e: EnemyState): void {
    e.target = null;
    if (e.hp < ENEMIES[e.kind].maxHp) e.healAt = this.host.now() + ENEMY_HEAL_GRACE_MS;
    else e.hurt.clear();
    if (e.mode === "chase") e.mode = "return";
    this.dirtyEnemies.add(e.seed.id);
  }

  private enemyOn(x: number, z: number, exceptId?: string): boolean {
    for (const e of this.enemies.values()) {
      if (e.alive && e.seed.id !== exceptId && e.x === x && e.z === z) return true;
    }
    return false;
  }

  private inBounds(x: number, z: number): boolean {
    const b = this.zone.bounds;
    return x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
  }

  private playerStandable(x: number, z: number, _address?: string): boolean {
    return (
      this.inBounds(x, z) &&
      this.host.isFloorWalkable(x, z) &&
      !this.host.hasBlock(x, z) &&
      !this.enemyOn(x, z)
    );
  }

  private enemyStandable(x: number, z: number, selfId: string): boolean {
    if (!this.inBounds(x, z)) return false;
    if (x === WILDS_HUB_DOOR.x && z === WILDS_HUB_DOOR.z) return false;
    if (cheb(x, z, WILDS_SPAWN.x, WILDS_SPAWN.z) <= 2) return false;
    if (this.inSafe(x, z)) return false;
    if (!this.host.isFloorWalkable(x, z) || this.host.hasBlock(x, z)) return false;
    if (this.enemyOn(x, z, selfId)) return false;
    for (const v of this.views.values()) {
      if (tileOf(v.x) === x && tileOf(v.z) === z) return false;
    }
    return true;
  }

  /** BFS one step from (x,z) toward any goal tile; null when stuck. */
  private nextStep(
    e: EnemyState,
    goals: Set<string>,
    maxNodes = 900
  ): { x: number; z: number } | null {
    if (goals.has(k2(e.x, e.z))) return null;
    const start = k2(e.x, e.z);
    const prev = new Map<string, string>([[start, ""]]);
    const queue: Array<[number, number]> = [[e.x, e.z]];
    let found: string | null = null;
    while (queue.length > 0 && prev.size < maxNodes) {
      const [cx, cz] = queue.shift()!;
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const nx = cx + dx;
        const nz = cz + dz;
        const nk = k2(nx, nz);
        if (prev.has(nk)) continue;
        if (!this.enemyStandable(nx, nz, e.seed.id)) continue;
        prev.set(nk, k2(cx, cz));
        if (goals.has(nk)) {
          found = nk;
          queue.length = 0;
          break;
        }
        queue.push([nx, nz]);
      }
    }
    if (!found) return null;
    let cur = found;
    while (prev.get(cur) !== start) {
      const p = prev.get(cur);
      if (!p) return null;
      cur = p;
    }
    const [x, z] = cur.split(",").map(Number);
    return { x: x!, z: z! };
  }

  /** Strongest Frost Aura stack among present players within {@link FROST_RADIUS} of (x,z). */
  private frostAt(x: number, z: number): number {
    let best = 0;
    for (const [addr, v] of this.views) {
      const p = this.players.get(addr);
      if (!p?.present) continue;
      const f = p.prof.run.abilities.frost ?? 0;
      if (f > best && dist(v.x, v.z, x, z) <= FROST_RADIUS) best = f;
    }
    return best;
  }

  private stepTo(e: EnemyState, x: number, z: number, now: number): void {
    const def = ENEMIES[e.kind];
    const stepMs = Math.round(def.stepMs * (1 + 0.4 * this.frostAt(e.x, e.z)));
    e.fromX = e.x;
    e.fromZ = e.z;
    e.x = x;
    e.z = z;
    e.stepEndsAt = now + stepMs;
    e.nextStepAt = now + stepMs;
    this.dirtyEnemies.add(e.seed.id);
  }

  private tickEnemies(now: number): void {
    for (const e of this.enemies.values()) {
      const def = ENEMIES[e.kind];
      if (!e.alive) {
        if (now >= e.respawnAt && this.enemyStandable(e.seed.x, e.seed.z, e.seed.id)) {
          Object.assign(e, this.freshEnemy(e.seed, now));
          this.dirtyEnemies.add(e.seed.id);
        }
        continue;
      }
      if (e.burn && now >= e.burn.nextAt) {
        const b = e.burn;
        b.nextAt += 1000;
        if (now >= b.until) e.burn = null;
        this.damageEnemy(e, b.by, b.dps, now, "burn");
        if (!e.alive) continue;
      }
      if (e.mode === "windup") continue;

      // Left alone long enough after losing its target: back to full.
      if (e.healAt !== null && !e.target && now >= e.healAt) {
        e.healAt = null;
        e.hp = def.maxHp;
        e.burn = null;
        e.damageBy.clear();
        e.hurt.clear();
        this.dirtyEnemies.add(e.seed.id);
      }

      // Validate / acquire a target. Nobody in the safe camp can be chased or attacked.
      if (e.target) {
        const v = this.views.get(e.target);
        const tp = this.players.get(e.target);
        if (
          !v ||
          !tp?.present ||
          dist(v.x, v.z, e.seed.x, e.seed.z) > def.leashRadius + 1.5 ||
          this.inSafe(tileOf(v.x), tileOf(v.z))
        ) {
          this.dropTarget(e);
        }
      }
      if (!e.target && e.mode !== "return") {
        let best: string | null = null;
        let bestD = def.aggroRadius;
        for (const [addr, v] of this.views) {
          if (!this.players.get(addr)?.present) continue;
          if (this.inSafe(tileOf(v.x), tileOf(v.z))) continue;
          const d = dist(v.x, v.z, e.x, e.z);
          if (d <= bestD && dist(v.x, v.z, e.seed.x, e.seed.z) <= def.leashRadius) {
            best = addr;
            bestD = d;
          }
        }
        if (best) {
          e.target = best;
          e.healAt = null;
          e.mode = "chase";
          e.nextAttackAt = Math.max(e.nextAttackAt, now + 500);
          this.dirtyEnemies.add(e.seed.id);
        }
      }

      if (e.target) {
        const v = this.views.get(e.target)!;
        const tx = tileOf(v.x);
        const tz = tileOf(v.z);
        const inReach = cheb(e.x, e.z, tx, tz) <= def.attackRange;
        if (inReach && now >= e.nextAttackAt && now >= e.stepEndsAt) {
          this.startWindup(e, tx, tz, now);
          continue;
        }
        // Ranged enemies hold their ground once in reach; melee ones close to adjacent.
        if (!inReach && now >= e.nextStepAt) {
          const goals = new Set<string>();
          for (let dx = -1; dx <= 1; dx++)
            for (let dz = -1; dz <= 1; dz++) if (dx || dz) goals.add(k2(tx + dx, tz + dz));
          const step = this.nextStep(e, goals);
          if (step && dist(step.x, step.z, e.seed.x, e.seed.z) <= def.leashRadius) {
            this.stepTo(e, step.x, step.z, now);
          } else if (!step) {
            e.nextStepAt = now + def.stepMs;
          } else {
            this.dropTarget(e);
          }
        }
        continue;
      }

      if (e.mode === "return" || (e.mode === "chase" && !e.target)) {
        e.mode = "return";
        if (e.healAt === null && e.hp < def.maxHp) e.healAt = now + ENEMY_HEAL_GRACE_MS;
        if (e.x === e.seed.x && e.z === e.seed.z) {
          e.mode = "idle";
          this.dirtyEnemies.add(e.seed.id);
          continue;
        }
        if (now >= e.nextStepAt) {
          const step = this.nextStep(e, new Set([k2(e.seed.x, e.seed.z)]));
          if (step) this.stepTo(e, step.x, step.z, now);
          else {
            e.nextStepAt = now + def.stepMs;
            if (cheb(e.x, e.z, e.seed.x, e.seed.z) <= 1) {
              e.mode = "idle";
              this.dirtyEnemies.add(e.seed.id);
            }
          }
        }
        continue;
      }

      // Idle wander near home.
      if (now >= e.nextWanderAt && now >= e.nextStepAt) {
        e.nextWanderAt = now + 2500 + this.host.rng() * 4000;
        const dirs = [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const;
        const [dx, dz] = dirs[Math.floor(this.host.rng() * dirs.length)]!;
        const nx = e.x + dx;
        const nz = e.z + dz;
        if (
          cheb(nx, nz, e.seed.x, e.seed.z) <= def.wanderRadius &&
          this.enemyStandable(nx, nz, e.seed.id)
        ) {
          this.stepTo(e, nx, nz, now);
        }
      }
    }
  }

  /**
   * Tiles an attack covers, clipped to the zone and cut off at the safe camp (an attack that
   * would spill into it simply doesn't reach there). Fixed at wind-up start.
   */
  private patternTiles(pattern: AttackPattern, e: EnemyState, tx: number, tz: number): Set<string> {
    const tiles = new Set<string>();
    for (const [x, z] of patternShape(pattern, e.x, e.z, tx, tz)) {
      if (this.inBounds(x, z) && !this.inSafe(x, z)) tiles.add(k2(x, z));
    }
    return tiles;
  }

  private startWindup(e: EnemyState, tx: number, tz: number, now: number): void {
    const def = ENEMIES[e.kind];
    e.nextAttackAt = now + def.attackCooldownMs;
    this.startTelegraph(e, def.pattern, def.windupMs, tx, tz, false, now);
  }

  private startTelegraph(
    e: EnemyState,
    pattern: AttackPattern,
    baseWindupMs: number,
    tx: number,
    tz: number,
    followUp: boolean,
    now: number
  ): void {
    const def = ENEMIES[e.kind];
    // Frost Aura stretches the wind-up: more time to step out, for everyone nearby.
    const windupMs = Math.round(baseWindupMs * (1 + 0.25 * this.frostAt(e.x, e.z)));
    const tiles = this.patternTiles(pattern, e, tx, tz);
    const [lo, hi] = def.damage;
    const t: Telegraph = {
      id: `tg:${++this.seq}`,
      enemyId: e.seed.id,
      tiles,
      startedAt: now,
      windupMs,
      damage: lo + Math.floor(this.host.rng() * (hi - lo + 1)),
      followUp,
      pending: new Map(),
    };
    for (const [addr, p] of this.players) {
      if (!p.present) continue;
      const comp = Math.min(DODGE_RTT_CAP_MS, Math.max(0, p.rttMs));
      t.pending.set(addr, now + windupMs + comp);
    }
    this.telegraphs.set(t.id, t);
    e.mode = "windup";
    e.windupId = t.id;
    this.dirtyEnemies.add(e.seed.id);
    this.host.broadcast({
      type: "wildsTelegraph",
      id: t.id,
      enemyId: e.seed.id,
      tiles: tilesOf(tiles),
      windupMs,
    });
  }

  private tickTelegraphs(now: number): void {
    for (const t of [...this.telegraphs.values()]) {
      const e = this.enemies.get(t.enemyId);
      if (e && e.windupId === t.id && now >= t.startedAt + t.windupMs) {
        // The enemy recovers when its own wind-up ends; per-player checks may still be pending.
        e.windupId = null;
        const follow = ENEMIES[e.kind].followUp;
        if (e.alive && follow && !t.followUp) {
          // Second stage: `target` patterns re-aim at where the target stands now.
          const v = e.target ? this.views.get(e.target) : undefined;
          const [ax, az] = v ? [tileOf(v.x), tileOf(v.z)] : [e.x, e.z];
          this.startTelegraph(e, follow.pattern, follow.windupMs, ax, az, true, now);
        } else if (e.alive) {
          e.mode = e.target ? "chase" : "return";
          e.nextStepAt = Math.max(e.nextStepAt, now + 250);
          this.dirtyEnemies.add(e.seed.id);
        }
      }
      for (const [addr, due] of [...t.pending]) {
        if (now < due) continue;
        t.pending.delete(addr);
        const v = this.views.get(addr);
        if (!v || !this.players.get(addr)?.present || !e) continue;
        if (t.tiles.has(k2(tileOf(v.x), tileOf(v.z)))) this.damagePlayer(addr, e, t, now);
      }
      if (t.pending.size === 0 && now >= t.startedAt + t.windupMs) {
        this.telegraphs.delete(t.id);
        this.host.broadcast({ type: "wildsTelegraphEnd", id: t.id, cancelled: false });
      }
    }
  }

  // ---------------------------------------------------------------- wire

  private nodeWire(n: NodeState): NodeWire {
    return {
      id: n.seed.id,
      kind: n.seed.kind,
      x: n.seed.x,
      z: n.seed.z,
      available: n.respawnAt === null,
    };
  }

  private enemyWire(e: EnemyState, now: number): EnemyWire {
    return {
      id: e.seed.id,
      kind: e.kind,
      alive: e.alive,
      x: e.x,
      z: e.z,
      fromX: e.fromX,
      fromZ: e.fromZ,
      stepMs: Math.max(0, e.stepEndsAt - now),
      hp: e.hp,
      maxHp: ENEMIES[e.kind].maxHp,
      mode: e.mode,
      target: e.target,
    };
  }

  private selfWire(address: string, p: PlayerRec): SelfWire {
    const now = this.host.now();
    let action: SelfWire["action"] = null;
    if (p.channel) {
      const n = this.nodes.get(p.channel.nodeId);
      action = {
        verb: n ? NODES[n.seed.kind].verb : "Working",
        durationMs: p.channel.durationMs,
        elapsedMs: Math.max(0, now - p.channel.startedAt),
      };
    }
    const run = p.prof.run;
    return {
      hp: Math.round(p.prof.hp),
      maxHp: maxHpOf(p.prof),
      inv: { ...p.prof.inv },
      engage: p.engage,
      action,
      run: {
        zone: this.zone.index,
        abilities: { ...run.abilities },
        offer:
          run.offer && (run.offer.zone === LEVEL_OFFER || run.offer.zone === this.zone.index)
            ? [...run.offer.options]
            : null,
        offerKind: run.offer?.zone === LEVEL_OFFER ? "level" : "zone",
        level: run.level,
        xp: run.xp,
        // 0 at the cap (the bar stays full; the cap itself is never named).
        xpNext: run.level >= MAX_LEVEL ? 0 : xpToNext(run.level),
        xpMult: xpMultiplier(run.level, this.zone.index),
      },
      eatInMs: Math.max(0, p.nextEatAt - now),
      cleared: p.prof.cleared,
      ranked: {
        active: !!p.prof.ranked,
        elapsedMs: p.prof.ranked ? Math.max(0, now - p.prof.ranked.startedAt) : 0,
        availableToday: this.world.rankedAvailable(address, now),
      },
      travel: {
        zones: this.world.travelZones(address, this.zone.index).map((i) => ({
          index: i,
          name: zoneByIndex(i)?.name ?? `Zone ${i}`,
        })),
        locked: this.world.travelLock(address),
      },
    };
  }

  private sendSelf(address: string, p: PlayerRec): void {
    p.lastSelfSentAt = this.host.now();
    this.host.send(address, { type: "wildsSelf", self: this.selfWire(address, p) });
  }

  private notice(address: string, n: NoticeKey | Notice, tone: "info" | "warn"): void {
    const { key, params, en } = typeof n === "string" ? { key: n, params: undefined, en: undefined } : n;
    const text = noticeText(key, params, en);
    this.host.send(address, { type: "wildsNotice", text, tone, key, ...(params ? { params } : {}) });
  }

  private welcome(address: string): WildsOutMsg {
    const now = this.host.now();
    const p = this.ensurePlayer(address);
    return {
      type: "wildsWelcome",
      roomId: this.roomId,
      defs: {
        items: ITEMS,
        recipes: Object.fromEntries(
          Object.entries(RECIPES).map(([id, r]) => [id, { name: r.name, cost: r.cost, colorRgb: r.colorRgb }])
        ),
        nodes: Object.fromEntries(
          Object.entries(NODES).map(([id, d]) => [id, { name: d.name, verb: d.verb }])
        ),
        enemies: Object.fromEntries(
          Object.entries(ENEMIES).map(([id, d]) => [id, { name: d.name, maxHp: d.maxHp }])
        ),
        abilities: ABILITIES,
        foods: FOODS,
      },
      combat: {
        meleeRange: PLAYER_COMBAT.meleeRange,
        attackCooldownMs: PLAYER_COMBAT.attackCooldownMs,
        buildRange: BUILD_RANGE,
      },
      building: this.buildingEnabled,
      nodes: [...this.nodes.values()].map((n) => this.nodeWire(n)),
      enemies: [...this.enemies.values()].map((e) => this.enemyWire(e, now)),
      zone: this.zoneWire(address),
      gates: this.gatesFor(address),
      bags: this.bagsFor(address),
      ownedBlocks: this.ownedBlocks(address),
      self: this.selfWire(address, p),
    };
  }

  /** `address`: as this player finds them; null for one who opened none. */
  private gatesFor(address: string | null): GateWire[] {
    return [...this.gates.values()].map((g) => ({
      id: g.id,
      kind: g.kind,
      name: g.name,
      x: g.x,
      z: g.z,
      toX: g.toX,
      toZ: g.toZ,
      cost: g.cost,
      unlocked: g.kind === "return" || (address !== null && this.passes(address, g.unlockId)),
    }));
  }

  private passes(address: string, unlockId: string): boolean {
    return this.world.profile(address).run.unlocked.includes(unlockId) || this.world.freePassage(address);
  }

  private zoneWire(address: string | null): ZoneWire {
    const { waystone } = this.zone;
    return {
      index: this.zone.index,
      total: WILDS_ZONE_COUNT,
      name: this.zone.name,
      blurb: this.zone.blurb,
      bounds: { ...this.zone.bounds },
      safe: { ...this.zone.safe },
      walls: this.zone.walls.map((w) => ({ ...w })),
      waystone: {
        id: waystone.id,
        name: waystone.name,
        x: waystone.x,
        z: waystone.z,
        toName: zoneByIndex(this.zone.index + 1)?.name ?? null,
        cost: { ...(waystone.cost ?? {}) },
        unlocked: inventoryCount(waystone.cost ?? {}) === 0 || (address !== null && this.passes(address, waystoneUnlockId(this.zone.index))),
      },
      campStone: { ...WILDS_CAMP_STONE },
    };
  }

  recordedBags(): RecordedBag[] {
    return this.bagsFor(null).map((b) => ({ ...b, owner: this.bags.get(b.id)!.owner }));
  }

  /** For a Room Recording: the zone as it is now, for everybody and nobody in particular. */
  recording(): {
    zone: ZoneWire;
    /** Pictures of what can be picked up. */
    items: typeof ITEMS;
    nodes: NodeWire[];
    enemies: EnemyWire[];
    gates: GateWire[];
    bags: RecordedBag[];
    players: Array<{ address: string; open: string[]; self: SelfWire }>;
  } {
    const now = this.host.now();
    return {
      zone: this.zoneWire(null),
      items: ITEMS,
      nodes: [...this.nodes.values()].map((n) => this.nodeWire(n)),
      enemies: [...this.enemies.values()].map((e) => this.enemyWire(e, now)),
      gates: this.gatesFor(null),
      bags: this.recordedBags(),
      players: [...this.players]
        .filter(([, p]) => p.present)
        .map(([address, p]) => ({
          address,
          open: this.gatesFor(address).filter((g) => g.unlocked).map((g) => g.id),
          self: this.selfWire(address, p),
        })),
    };
  }

  private ensurePlayer(address: string): PlayerRec {
    let p = this.players.get(address);
    if (!p) {
      p = {
        prof: this.world.profile(address),
        present: false,
        nextEatAt: 0,
        lastDamagedAt: 0,
        regenCarry: 0,
        lastSelfSentAt: 0,
        engage: null,
        channel: null,
        nextAttackAt: 0,
        inRange: false,
        sidestep: false,
        nextPathAt: 0,
        walkGoal: null,
        rttMs: 100,
        furyTarget: null,
        furyHits: 0,
      };
      this.players.set(address, p);
    }
    return p;
  }

  // ---------------------------------------------------------------- test helpers

  /** @internal */
  _debug(): {
    players: Map<string, PlayerRec>;
    enemies: Map<string, EnemyState>;
    nodes: Map<string, NodeState>;
    bags: Map<string, Bag>;
    telegraphs: Map<string, Telegraph>;
  } {
    return {
      players: this.players,
      enemies: this.enemies,
      nodes: this.nodes,
      bags: this.bags,
      telegraphs: this.telegraphs,
    };
  }
}
