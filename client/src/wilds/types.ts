/** Wire types for the Wilds dev room - mirrors `server/src/wilds/engine.ts`. */

/** Zone 1. Later zones are `dev-wilds-2`, `dev-wilds-3`, ... reached through waystones. */
export const WILDS_ROOM_ID = "dev-wilds";

export function isWildsRoomId(roomId: string | null | undefined): boolean {
  return !!roomId && (roomId === WILDS_ROOM_ID || /^dev-wilds-\d+$/.test(roomId));
}

export type Inventory = Partial<Record<string, number>>;

export type ItemDefWire = { name: string; icon: string };
export type RecipeWire = { name: string; cost: Inventory; colorRgb: number };

export type WildsDefs = {
  items: Record<string, ItemDefWire>;
  recipes: Record<string, RecipeWire>;
  nodes: Record<string, { name: string; verb: string }>;
  enemies: Record<string, { name: string; maxHp: number }>;
  abilities: Record<string, AbilityDefWire>;
  foods: Record<string, { heal: number }>;
};

export type AbilityDefWire = { name: string; icon: string; desc: string; maxStacks: number };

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
export type WallStyle = "water" | "hedge" | "rock" | "crystal" | "lava" | "ice";

export type NodeWire = { id: string; kind: NodeKind; x: number; z: number; available: boolean };
export type EnemyWire = {
  id: string;
  kind: EnemyKind;
  alive: boolean;
  x: number;
  z: number;
  fromX: number;
  fromZ: number;
  stepMs: number;
  hp: number;
  maxHp: number;
  mode: "idle" | "chase" | "return" | "windup";
  target: string | null;
};
export type BagWire = {
  id: string;
  kind: "drop" | "grave";
  x: number;
  z: number;
  mine: boolean;
  count: number;
  expiresInMs: number;
};
export type GateWire = {
  id: string;
  kind: "barrier" | "return";
  name: string;
  x: number;
  z: number;
  toX: number;
  toZ: number;
  cost: Inventory;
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
  unlocked: boolean;
};
export type TileRect = { minX: number; maxX: number; minZ: number; maxZ: number };
export type ZoneWire = {
  index: number;
  total: number;
  name: string;
  blurb: string;
  bounds: TileRect;
  /** Safe camp around the entrance (inclusive tiles). */
  safe: TileRect;
  walls: Array<{ x: number; z: number; style: WallStyle }>;
  waystone: WaystoneWire;
  /** Camp stone: fast travel, ranked run, leaderboard. */
  campStone: { id: string; x: number; z: number };
};
/** The attack that knocked a player out: who, from where, and the tiles of each of its stages. */
export type FinalBlow = {
  enemyId: string;
  kind: EnemyKind;
  x: number;
  z: number;
  strikes: Array<{ tiles: Array<[number, number]>; windupMs: number }>;
};
export type HitProc = "crit" | "cleave" | "storm" | "burn" | "echo" | "thorns";

export type Engage =
  | { kind: "node" | "enemy" | "gate" | "bag" | "waystone" | "campstone"; id: string }
  | { kind: "place"; recipe: string; x: number; z: number }
  | { kind: "remove"; x: number; z: number };
export type SelfWire = {
  hp: number;
  maxHp: number;
  inv: Inventory;
  engage: Engage | null;
  action: { verb: string; durationMs: number; elapsedMs: number } | null;
  run: {
    zone: number;
    abilities: Record<string, number>;
    offer: string[] | null;
    /** "zone": first visit to this zone; "level": a hidden level-up. */
    offerKind: "zone" | "level";
    level: number;
    /** Experience toward the next level. */
    xp: number;
    /** Experience the next level needs; 0 at the (unnamed) cap. */
    xpNext: number;
    /** Share of a kill's experience this zone gives at your level (1 = full). */
    xpMult: number;
  };
  eatInMs: number;
  /** Cleared the summit once: every zone stays open for camp-stone travel. */
  cleared: boolean;
  ranked: { active: boolean; elapsedMs: number; availableToday: boolean };
  travel: { zones: Array<{ index: number; name: string }>; locked: "ranked" | "grave" | null };
};

export type RankedOutcomeWire = {
  depth: number;
  zoneName: string;
  cleared: boolean;
  timeMs: number;
  end: "cleared" | "knockout" | "left" | "abandoned";
  rankToday: number;
  personalBest: boolean;
};

export type CampZoneWire = { index: number; name: string; state: "here" | "open" | "locked" };

export type RankedScoreWire = {
  depth: number;
  zoneName: string;
  cleared: boolean;
  timeMs: number;
  rank: number;
};

export type BoardRowWire = {
  rank: number;
  name: string;
  depth: number;
  zoneName: string;
  cleared: boolean;
  timeMs: number;
  me: boolean;
  day: string;
};

export type BoardWire = {
  day: string;
  today: BoardRowWire[];
  allTime: BoardRowWire[];
  myToday: BoardRowWire | null;
  myBest: BoardRowWire | null;
};

export type WildsServerMsg =
  | {
      type: "wildsWelcome";
      roomId: string;
      defs: WildsDefs;
      combat: { meleeRange: number; attackCooldownMs: number; buildRange: number };
      /** Block building allowed in this zone (off for now). */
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
  | { type: "wildsCleared"; abilities: number; first: boolean }
  | { type: "wildsRanked"; result: RankedOutcomeWire }
  | {
      type: "wildsCampStone";
      zones: CampZoneWire[];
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
  | { type: "wildsGain"; items: Inventory; x: number; z: number; note?: string; noteKey?: string }
  | { type: "wildsXp"; amount: number }
  | { type: "wildsNotice"; text: string; tone: "info" | "warn"; key?: string; params?: Record<string, string> }
  | { type: "wildsDeath"; lost: Inventory; x: number; z: number; blow: FinalBlow | null }
  | { type: "wildsAscend"; address: string; ms: number }
  | { type: "wildsPing"; t: number; rttMs: number };

export function isWildsServerMsg(msg: { type?: unknown }): msg is WildsServerMsg {
  return typeof msg.type === "string" && msg.type.startsWith("wilds");
}

export function sendWilds(ws: WebSocket | null, payload: Record<string, unknown>): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify(payload));
}
