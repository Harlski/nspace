/** Gold room messages. Mirrors `server/src/goldRoom/engine.ts`. */
import type { LandRect } from "../land/rules.js";

export type GoldNow = {
  phase: "soon" | "gold";
  roomId: string;
  roomName: string;
  /** 0: the public middle of the room. */
  zoneId: number;
  spaceName: string;
  ownerName: string;
  parts: LandRect[];
  by: string;
  msLeft: number;
  /** How long this phase lasts in all. */
  totalMs: number;
  nextWaveMs: number;
  lit: number;
  perBlockLuna: number;
  leftLuna: number;
  players: number;
  /** You already mined in this wave. */
  mined: boolean;
};

/** Thanks for a Twitch sub, over the Resident's head. */
export type GoldThanks = {
  /** The Resident. */
  wallet: string;
  by: string;
  /** The gold room right now is the one for this sub. */
  room: boolean;
};

export type GoldGift = {
  id: string;
  state: "open" | "queued" | "soon" | "gold" | "done";
  roomId: string;
  zoneId: number;
  spaceName: string;
  minutes: number;
  by: string;
  amountLuna: string;
  recipient: string;
  memo: string;
  test: boolean;
  payMsLeft: number;
  waitMs: number;
  players: number;
  minedLuna: string;
  onPlaza: boolean;
};

export type GoldSpace = {
  id: number;
  name: string;
  owner: string;
  ownerName: string;
  parts: LandRect[];
  players: number;
  no?: "off" | "small";
};

export type GoldPlaces = {
  type: "goldPlaces";
  rooms: Array<{ id: string; name: string; plaza: LandRect; spaces: GoldSpace[] }>;
  prices: Array<{ minutes: number; usd: number; luna: number }>;
  waitMs: number;
  allow: boolean | null;
};

export type GoldServerMsg =
  | { type: "goldRoom"; enabled: boolean; now: GoldNow | null; thanks: GoldThanks | null }
  | GoldPlaces
  | { type: "goldGift"; gift: GoldGift | null }
  | { type: "goldNotice"; key: string; tone: "info" | "warn" };

const TYPES = new Set(["goldRoom", "goldPlaces", "goldGift", "goldNotice"]);

export function isGoldServerMsg(msg: { type: string }): msg is GoldServerMsg {
  return TYPES.has(msg.type);
}
