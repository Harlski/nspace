/** Wire types for the Land map - mirrors `server/src/land/world.ts`. */
import type { ObstacleProps } from "../net/ws.js";
import type { LandRect } from "./rules.js";

export const LAND_ROOM_ID = "land";

/** Zoom on arrival, which is also the furthest out. Wider than other rooms, to show the zones around you. */
export const LAND_MAX_ZOOM_FRUSTUM = 30;

/** The Land map, and official rooms the server said have land (`welcome.land`). */
const landRooms = new Set([LAND_ROOM_ID]);

export function noteLandRoom(roomId: string, land: boolean): void {
  if (land) landRooms.add(roomId);
  else if (roomId !== LAND_ROOM_ID) landRooms.delete(roomId);
}

export function isLandRoomId(roomId: string | null | undefined): boolean {
  return landRooms.has(roomId ?? "");
}

export type LandZoneWire = {
  id: number;
  owner: string;
  ownerName: string;
  /** What the owner calls it, if anything. */
  name?: string;
  /** Its tiles, as rectangles that do not overlap. */
  parts: LandRect[];
};

export type LandRoomChoice = { id: string; name: string; w: number; h: number };

/** Land set aside for you, waiting for your payment. */
export type LandOrderWire = {
  id: string;
  parts: LandRect[];
  tiles: number;
  amountLuna: string;
  recipient: string;
  memo: string;
  /** Time left when this was sent. */
  holdMsLeft: number;
  /** Stand-in payment: no wallet, no NIM. */
  test: boolean;
};

/** Price of one tile now, and without any discount. */
export type LandPriceWire = { luna: number; fullLuna: number };

export type LandChatLine = { from: string; fromAddress: string; text: string; at: number };

/** Someone in one of your zones, or whom you muted or blocked, or who spoke there lately. */
export type LandVisitorWire = { address: string; name: string; here: boolean; state: "muted" | "blocked" | null };

/** What copying a room would put down, counted from its corner: `[x, z, level, props]` and `[x, z, colour]`. */
export type LandRoomPreview = {
  type: "landRoomPreview";
  roomId: string;
  blocks: Array<[number, number, number, ObstacleProps]>;
  floor: Array<[number, number, number]>;
};

export type LandServerMsg =
  | {
      type: "landState";
      /** The public middle, which is never sold. */
      plaza: LandRect;
      /** Whether you may build on the plaza. */
      buildPlaza: boolean;
      /** False while an admin has stopped sales here. */
      selling: boolean;
      zones: LandZoneWire[];
      held: LandRect[];
      rooms: LandRoomChoice[];
      price: LandPriceWire;
      order: LandOrderWire | null;
    }
  | { type: "landPrice"; price: LandPriceWire }
  | { type: "landSelling"; selling: boolean }
  /** `replaces`: zones that are now part of this one. */
  | { type: "landZone"; zone: LandZoneWire; replaces?: number[] }
  /** Everything set aside right now, whoever for. */
  | { type: "landHeld"; held: LandRect[] }
  | { type: "landOrder"; order: LandOrderWire | null }
  | { type: "landRooms"; rooms: LandRoomChoice[] }
  | LandRoomPreview
  /** `undoMs`: how long it can still be undone. */
  | { type: "landRoomPlaced"; undoMs: number }
  | { type: "landUndoGone" }
  /** The chat of the zone you stand in, or `zoneId` 0 out on the paths. */
  | { type: "landChat"; zoneId: number; lines: LandChatLine[] }
  | { type: "landVisitors"; people: LandVisitorWire[] }
  | { type: "landNotice"; key: string; tone: "info" | "warn"; params?: Record<string, string | number> };

const TYPES = new Set(["landState", "landPrice", "landSelling", "landZone", "landHeld", "landOrder", "landRooms", "landRoomPreview", "landRoomPlaced", "landUndoGone", "landChat", "landVisitors", "landNotice"]);

export function isLandServerMsg(msg: { type: string }): msg is LandServerMsg {
  return TYPES.has(msg.type);
}
