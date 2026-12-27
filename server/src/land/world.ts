/**
 * Land rules engine: who owns what, buying land, what may be built where, and copying rooms onto
 * it. Talks to the game through `LandHost`; `rooms.ts` is the adapter.
 */
import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import type { TerrainProps } from "../grid.js";
import { censorChat, isEmptyAfterCensor } from "../profanityFilter.js";
import {
  LAND_CHAT_MAX_LINES,
  LAND_CHAT_WINDOW_MS,
  LAND_HOLD_MS,
  LAND_MAX_RESTRICTED,
  LAND_NAME_MAX,
  LAND_PATH_COLOR_RGB,
  LAND_PLAZA_COLOR_RGB,
} from "./config.js";
import { rotatedFootprint } from "../designSnapshot.js";
import { copyRoom, type RoomContents, type RoomCopy, type SignText } from "./roomCopy.js";
import type { LandPayments } from "./payments.js";
import { changePricing, currentPriceLuna, discountPercent, type LandPricing } from "./pricing.js";
import {
  LAND_GAP,
  LAND_PLAZA,
  LandGrid,
  landOwnerHue,
  partsTiles,
  rectDepth,
  rectFrom,
  rectHas,
  rectTiles,
  rectWidth,
  tilesToParts,
  type LandRect,
  type LandTile,
} from "./rules.js";
import type { LandChatLine, LandOrder, LandRestriction, LandStore, LandZone } from "./store.js";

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

/** Land set aside for the player reading this, waiting for their payment. */
export type LandOrderWire = {
  id: string;
  parts: LandRect[];
  tiles: number;
  amountLuna: string;
  recipient: string;
  memo: string;
  /** Time left when this was sent, so clocks need not agree. */
  holdMsLeft: number;
  /** Stand-in payment: no wallet, no NIM. */
  test: boolean;
};

/** Price of one tile now, and without any discount. */
export type LandPriceWire = { luna: number; fullLuna: number };

/** What the admin page shows. */
export type LandPricingView = Omit<LandPricing, "since"> & {
  nowLuna: number;
  nowPercentOff: number;
  /** Days since the last sale (or since the discount was turned on). */
  waitedDays: number;
  /** The room has no price of its own and follows the default. */
  usesDefault: boolean;
};

/** One room with land, for `/admin/land`. */
export type LandAdminView = {
  plaza: LandRect;
  selling: boolean;
  pricing: LandPricingView;
  zones: Array<{
    id: number;
    owner: string;
    ownerName: string;
    name: string;
    tiles: number;
    parts: LandRect[];
    hue: number;
    since: number | null;
  }>;
  sales: {
    count: number;
    luna: number;
    latest: Array<{ owner: string; ownerName: string; tiles: number; amountLuna: string; at: number }>;
  };
};

/** Someone an owner may want to mute or block. */
export type LandVisitorWire = { address: string; name: string; here: boolean; state: LandRestriction | null };

/** A payment that came after the land had gone to someone else. */
export type LandLateOrder = {
  id: string;
  owner: string;
  ownerName: string;
  tiles: number;
  amountLuna: string;
  intentId: string | null;
  createdAt: number;
  refundedAt: number | null;
};

export type LandOutMsg =
  | {
      type: "landState";
      /** The public middle, which is never sold. */
      plaza: LandRect;
      /** Whether this player may build on the plaza. */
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
  /** What copying this room would put down, counted from its corner: `[x, z, level, props]` and `[x, z, colour]`. */
  | {
      type: "landRoomPreview";
      roomId: string;
      blocks: Array<[number, number, number, TerrainProps & { signboardId?: string }]>;
      floor: Array<[number, number, number]>;
    }
  /** `undoMs`: how long it can still be undone. */
  | { type: "landRoomPlaced"; undoMs: number }
  /** The last room placed can no longer be undone, or just was. */
  | { type: "landUndoGone" }
  /** The chat of the zone the player stands in, or `zoneId` 0 out on the paths. */
  | { type: "landChat"; zoneId: number; lines: LandChatLine[] }
  | { type: "landVisitors"; people: LandVisitorWire[] }
  | { type: "landNotice"; key: string; tone: "info" | "warn"; params?: Record<string, string | number> };

/** One batch of changes to the Land room. Every list is in map tiles. */
export type LandEdits = {
  setBlocks: Array<[string, TerrainProps]>;
  removeBlocks: string[];
  setFloor: Array<[string, number]>;
  removeFloor: string[];
  addNoWalk: string[];
  removeNoWalk: string[];
};

export type LandHost = {
  /** The room whose land this is. */
  readonly roomId: string;
  /** Its public middle, never sold. */
  readonly plaza: LandRect;
  mayBuildOnPlaza(address: string): boolean;
  /** What rooms without a price of their own charge. */
  defaultPricing(): LandPricing;
  /** Percent off land for this player (membership). */
  memberPercent?(address: string): number;
  blocks(): ReadonlyMap<string, TerrainProps>;
  floor(): ReadonlyMap<string, number>;
  noWalk(): ReadonlySet<string>;
  /** Apply, broadcast and save. */
  apply(edits: LandEdits): void;
  signs(area: LandRect): SignText[];
  /** Replace the signs inside `area`. */
  replaceSigns(area: LandRect, signs: SignText[]): void;
  /** Null when the room is gone (deleted or never existed). */
  room(roomId: string): { owner: string | null; contents: () => RoomContents } | null;
  roomsOwnedBy(owner: string): LandRoomChoice[];
  mayExposeRoom(roomId: string): boolean;
  displayName(owner: string): string;
  /** Wallets on the map right now. */
  viewers(): string[];
  send(address: string, msg: LandOutMsg): void;
  /** Said to everybody in the room; for its Room Recording. */
  record?(msg: LandOutMsg): void;
  /** Lines this player had not been shown before, for the moderation log. */
  chatShown(address: string, lines: LandChatLine[]): void;
  isAdmin(address: string): boolean;
  position(address: string): { x: number; z: number } | null;
  moveTo(address: string, x: number, z: number): void;
  /** Move everyone in `area` who can no longer stand where they are. */
  rescueStuck(area: LandRect, to: () => LandTile): void;
  /** This tile belongs to a Space that is a gold room right now: hands off until it is over. */
  frozen?(x: number, z: number): boolean;
  /** Something worth keeping count of (achievements). Wallets come compact. */
  progress?(owner: string, what: LandProgress): void;
};

export type LandProgress = { type: "owner" | "roomPlaced" | "named" } | { type: "visitor"; visitor: string };

/** Why a tile cannot be edited; doubles as the notice key. */
export type LandEditProblem = "path" | "notYours" | "goldRoom";

const compact = (a: string): string => a.replace(/\s+/g, "").toUpperCase();
const key = (t: { x: number; z: number }): string => `${t.x},${t.z}`;

const wantsDefault = (raw: unknown): boolean => (raw as { useDefault?: unknown } | null)?.useDefault === true;

function noEdits(): LandEdits {
  return { setBlocks: [], removeBlocks: [], setFloor: [], removeFloor: [], addNoWalk: [], removeNoWalk: [] };
}

function isEmpty(e: LandEdits): boolean {
  return Object.values(e).every((list) => list.length === 0);
}

/** Starting floor of a zone: a quiet tint of its owner's colour. */
export function zoneFloorRgb(owner: string): number {
  const h = landOwnerHue(owner) / 60;
  const s = 0.24;
  const l = 0.34;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs((h % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] =
    h < 1 ? [c, x, 0] : h < 2 ? [x, c, 0] : h < 3 ? [0, c, x] : h < 4 ? [0, x, c] : h < 5 ? [x, 0, c] : [c, 0, x];
  const byte = (v: number) => Math.round((v + m) * 255);
  return (byte(r!) << 16) | (byte(g!) << 8) | byte(b!);
}

/** How often an unpaid order asks whether its payment arrived. */
const PAYMENT_CHECK_MS = 4_000;
/** Keep asking a little past expiry: a payment sent just before it can confirm after. */
const PAYMENT_GRACE_MS = 3 * 60_000;
/** Stay this long before a zone's chat opens, so running past does not load every one of them. */
const CHAT_SETTLE_MS = 300;
/** And this long on a path before it closes: crossing to the next zone goes straight from chat to chat. */
const CHAT_LEAVE_MS = 900;
/** How long a player can take back the room they just placed. */
const UNDO_MS = 20_000;
/** Allowance for a click made at the last moment. */
const UNDO_GRACE_MS = 3_000;
/** Tell a blocked player why they are being sent back at most this often. */
const BLOCKED_NOTICE_MS = 3000;
/** Unpaid orders one wallet may leave behind, so nobody can flood the payment service. */
const MAX_OPEN_ORDERS = 5;

export class LandWorld {
  private readonly grid: LandGrid;
  private readonly zones = new Map<number, LandZone>();
  /** Orders that may still be paid. The ones with `holdUntil` set also keep their land aside. */
  private readonly orders = new Map<string, LandOrder>();
  private readonly checking = new Set<string>();
  /** Whose chat each player on the map has open (0: the public one, -1: just arrived), and where they seem to be going. */
  private readonly listeners = new Map<string, { zoneId: number; next: number; since: number; seen: Map<number, number> }>();
  /** Who may not speak in, or enter, the zones of each owner. */
  private readonly restricted = new Map<string, Map<string, LandRestriction>>();
  /** Where each player last stood on a path, to send the blocked back to. */
  private readonly lastOnPath = new Map<string, LandTile>();
  private readonly blockedToldAt = new Map<string, number>();
  /** Owners with the visitor list open, and what it showed last. */
  private readonly watching = new Map<string, string>();
  /** What the last room each player placed went over. Kept in memory only, for a moment. */
  private readonly undo = new Map<string, { area: LandRect; before: RoomCopy; until: number }>();
  private nextVisitorsAt = 0;
  private nextPaymentCheckAt = 0;
  /** This room's own price, or null while it follows the default. */
  private ownPricing: LandPricing | null;
  /** When land was last sold here, which starts the wait for a discount over. */
  private lastSaleAt: number;
  /** The price players were last told. */
  private toldLuna: number;

  constructor(
    private readonly host: LandHost,
    private readonly store: LandStore,
    private readonly payments: LandPayments,
    private selling = true
  ) {
    this.grid = new LandGrid(host.plaza);
    const saved = store.pricing();
    this.ownPricing = saved.own;
    this.lastSaleAt = saved.since;
    this.toldLuna = this.priceWire().luna;
    for (const zone of store.zones()) {
      this.zones.set(zone.id, zone);
      this.grid.own(partsTiles(zone.parts), zone.id);
    }
    for (const r of store.restricted()) this.restrictedBy(r.owner).set(r.address, r.state);
    for (const order of store.openOrders()) {
      // Never got as far as a payment request, so it cannot be paid either.
      if (!order.intentId) this.finish(order, "ended");
      else {
        this.orders.set(order.id, order);
        if (order.holdUntil) this.grid.hold(partsTiles(order.parts));
      }
    }
    this.layFloor([...this.zones.values()], true);
    payments.onSeen(async (intentId) => {
      const order = [...this.orders.values()].find((o) => o.intentId === intentId);
      if (order) await this.checkPayment(order);
    });
  }

  // ------------------------------------------------------------------ queries

  zoneAt(x: number, z: number): LandZone | null {
    return this.zones.get(this.grid.zoneAt(x, z)) ?? null;
  }

  /** Null when `address` may build on this tile. Paths, plaza and void are off limits to all. */
  editProblem(address: string, x: number, z: number): LandEditProblem | null {
    if (this.host.frozen?.(x, z)) return "goldRoom";
    const zone = this.zoneAt(x, z);
    if (!zone) return rectHas(this.host.plaza, x, z) && this.host.mayBuildOnPlaza(address) ? null : "path";
    return zone.owner !== compact(address) && !this.host.isAdmin(address) ? "notYours" : null;
  }

  /** Whether every tile of `area` belongs to this player (for copying a design). */
  ownsAll(address: string, area: LandRect): boolean {
    const w = rectWidth(area);
    const d = rectDepth(area);
    if (!(w > 0 && d > 0 && w * d <= 10_000)) return false;
    return rectTiles(area).every((t) => this.zoneAt(t.x, t.z)?.owner === compact(address));
  }

  private zoneIdsOf(owner: string): number[] {
    return [...this.zones.values()].filter((z) => z.owner === owner).map((z) => z.id);
  }

  private wire(zone: LandZone): LandZoneWire {
    return {
      id: zone.id,
      owner: zone.owner,
      ownerName: this.host.displayName(zone.owner),
      ...(zone.name ? { name: zone.name } : {}),
      parts: zone.parts,
    };
  }

  // ------------------------------------------------------------------ player actions

  onEnter(address: string): void {
    const order = this.heldFor(address);
    this.listeners.delete(address);
    if (this.zoneIdsOf(compact(address)).length > 0) this.host.progress?.(compact(address), { type: "owner" });
    this.host.send(address, {
      type: "landState",
      plaza: this.host.plaza,
      buildPlaza: this.host.mayBuildOnPlaza(address),
      selling: this.selling,
      zones: [...this.zones.values()].map((z) => this.wire(z)),
      held: this.heldParts(),
      rooms: this.host.roomsOwnedBy(compact(address)),
      price: this.priceWire(Date.now(), address),
      order: order?.intentId ? this.orderWire(order) : null,
    });
  }

  handleMessage(address: string, msg: Record<string, unknown>): void {
    const num = (k: string): number => Number(msg[k]);
    switch (msg.type) {
      case "landBuy": {
        const area = rectFrom(num("minX"), num("minZ"), num("w"), num("h"));
        const seen = { tiles: num("tiles"), priceLuna: num("priceLuna"), joins: Number(msg.joins ?? 0) };
        this.buy(address, area, seen, msg.zoneId === undefined ? null : num("zoneId"));
        return;
      }
      case "landCancelOrder":
        return this.cancelOrder(address);
      case "landPayTest": {
        const order = this.heldFor(address);
        if (order?.intentId) this.payments.payTest?.(order.intentId);
        return;
      }
      case "landPreviewRoom":
        return this.previewRoom(address, String(msg.roomId ?? ""));
      case "landPlaceRoom":
        return this.placeRoom(address, String(msg.roomId ?? ""), num("x"), num("z"), Number(msg.yaw ?? 0));
      case "landUndoRoom":
        return this.undoRoom(address);
      case "landRename":
        return this.rename(address, num("zoneId"), String(msg.name ?? ""));
      case "landVisitors":
        // `open` false: the owner closed the list.
        if (msg.open === false) this.watching.delete(address);
        else this.sendVisitors(address, true);
        return;
      case "landRestrict": {
        const state = msg.state === "muted" || msg.state === "blocked" ? msg.state : null;
        return this.restrict(address, compact(String(msg.address ?? "")), state);
      }
      case "landListRooms":
        return this.host.send(address, { type: "landRooms", rooms: this.host.roomsOwnedBy(compact(address)) });
      case "landGoTo":
        return this.goTo(address, num("zoneId"));
      case "landToPath":
        return this.toPath(address);
    }
  }

  private warn(address: string, notice: string): void {
    this.host.send(address, { type: "landNotice", key: notice, tone: "warn" });
  }

  private info(address: string, notice: string): void {
    this.host.send(address, { type: "landNotice", key: notice, tone: "info" });
  }

  private ownZone(address: string, id: number): LandZone | null {
    const zone = this.zones.get(id);
    if (zone?.owner === compact(address)) return zone;
    this.warn(address, "notYours");
    return null;
  }

  // ------------------------------------------------------------------ price

  private get pricing(): LandPricing {
    if (this.ownPricing) return this.ownPricing;
    const p = this.host.defaultPricing();
    return { ...p, since: Math.max(p.since, this.lastSaleAt) };
  }

  /** The price everyone pays, or what `viewer` pays. */
  private priceWire(now = Date.now(), viewer?: string): LandPriceWire {
    const memberPercent = (viewer && this.host.memberPercent?.(viewer)) || 0;
    return { luna: currentPriceLuna(this.pricing, now, memberPercent), fullLuna: this.pricing.priceLuna };
  }

  pricingView(now = Date.now()): LandPricingView {
    const { since, ...rest } = this.pricing;
    return {
      ...rest,
      nowLuna: currentPriceLuna(this.pricing, now),
      nowPercentOff: discountPercent(this.pricing, now),
      waitedDays: this.pricing.discountOn ? Math.max(0, Math.floor((now - since) / 86_400_000)) : 0,
      usesDefault: this.ownPricing === null,
    };
  }

  checkPricing(raw: unknown): string | null {
    if (wantsDefault(raw)) return null;
    const next = changePricing(this.pricing, raw, Date.now());
    return "error" in next ? next.error : null;
  }

  /**
   * A price of its own, or `{ useDefault: true }` to follow the default. Admin only; the caller
   * checks that. Returns what is wrong, or null once saved.
   */
  setPricing(raw: unknown, by: string, now = Date.now()): string | null {
    const next = wantsDefault(raw) ? null : changePricing(this.pricing, raw, now);
    if (next && "error" in next) return next.error;
    this.ownPricing = next;
    this.store.setPricing(next ?? { since: this.lastSaleAt }, by, now);
    this.announcePrice(now, true);
    return null;
  }

  /** Call after the default price changed. */
  defaultPricingChanged(): void {
    if (!this.ownPricing) this.announcePrice(Date.now(), true);
  }

  /** Tell everyone on the map when the price moved: an admin, a discount step or a sale. */
  private announcePrice(now: number, always = false): void {
    const price = this.priceWire(now);
    if (price.luna === this.toldLuna && !always) return;
    this.toldLuna = price.luna;
    for (const v of this.host.viewers()) this.tellPrice(v, now);
  }

  /** Also when only this player's price changed (membership). */
  tellPrice(viewer: string, now = Date.now()): void {
    this.host.send(viewer, { type: "landPrice", price: this.priceWire(now, viewer) });
  }

  // ------------------------------------------------------------------ opening and closing sales

  adminView(): LandAdminView {
    const dates = this.store.zoneDates();
    const { count, luna, latest } = this.store.sales(20);
    return {
      plaza: this.host.plaza,
      selling: this.selling,
      pricing: this.pricingView(),
      zones: [...this.zones.values()].map((z) => ({
        id: z.id,
        owner: z.owner,
        ownerName: this.host.displayName(z.owner),
        name: z.name,
        tiles: partsTiles(z.parts).length,
        parts: z.parts,
        hue: landOwnerHue(z.owner),
        since: dates.get(z.id) ?? null,
      })),
      sales: {
        count,
        luna,
        latest: latest.map((o) => ({
          owner: o.owner,
          ownerName: this.host.displayName(o.owner),
          tiles: o.tiles,
          amountLuna: o.amountLuna,
          at: o.createdAt,
        })),
      },
    };
  }

  /** Stopped sales leave everything sold as it is, and orders already open can still be paid. */
  setSelling(selling: boolean): void {
    this.selling = selling;
    for (const v of this.host.viewers()) this.host.send(v, { type: "landSelling", selling });
  }

  /** Nobody owns anything here, is paying for it, or is owed a refund. */
  isEmpty(): boolean {
    return this.zones.size === 0 && this.orders.size === 0 && this.store.lateOrders().every((o) => o.refundedAt !== null);
  }

  /** Take the paths up again, so the room is what it was before. Only for a map nobody owns part of. */
  dismantle(): void {
    const e = noEdits();
    const outside = (k: string): boolean => {
      const [x, z] = k.split(",").map(Number) as [number, number];
      return !rectHas(this.host.plaza, x, z);
    };
    e.removeFloor = [...this.host.floor().keys()].filter(outside);
    e.removeNoWalk = [...this.host.noWalk()].filter(outside);
    if (!isEmpty(e)) this.host.apply(e);
    this.close();
  }

  // ------------------------------------------------------------------ buying

  /**
   * Set aside the free tiles in `area` and ask for payment. `seen` is what the buyer was shown,
   * so nobody pays for something else, at another price, or joins zones without being told.
   */
  private buy(
    address: string,
    area: LandRect,
    seen: { tiles: number; priceLuna: number; joins: number },
    zoneId: number | null
  ): void {
    const owner = compact(address);
    if (!this.selling) return this.warn(address, "notSelling");
    if (address.startsWith("guest:")) return this.warn(address, "guest");
    if (zoneId !== null && !this.ownZone(address, zoneId)) return;
    const mine = [...this.orders.values()].filter((o) => o.owner === owner);
    // Still waiting for the payment service to answer the last one.
    if (mine.some((o) => !o.intentId)) return;
    if (mine.length >= MAX_OPEN_ORDERS) return this.warn(address, "tooManyOrders");
    // Asking again replaces the last request, which may be for this very spot.
    if (this.heldFor(owner)) this.cancelOrder(address);
    const { tiles, problem, joins } = this.grid.quote(area, zoneId ?? 0, this.zoneIdsOf(owner));
    if (problem) return this.warn(address, problem);
    const now = Date.now();
    const { luna } = this.priceWire(now, address);
    if (tiles.length !== seen.tiles || luna !== seen.priceLuna || joins.length !== seen.joins) {
      // The price can also change for one player alone (membership), so say what it is now.
      this.tellPrice(address, now);
      return this.warn(address, "changed");
    }
    const { maxTiles } = this.pricing;
    if (maxTiles > 0) {
      const owned = this.zoneIdsOf(owner).reduce((n, id) => n + partsTiles(this.zones.get(id)!.parts).length, 0);
      if (owned + tiles.length > maxTiles) {
        return this.host.send(address, { type: "landNotice", key: "tooMuchLand", tone: "warn", params: { max: maxTiles, owned } });
      }
    }
    const parts = tilesToParts(tiles);

    const order: LandOrder = {
      id: randomUUID(),
      owner,
      parts,
      tiles: tiles.length,
      amountLuna: (BigInt(luna) * BigInt(tiles.length)).toString(),
      zoneId,
      intentId: null,
      recipient: "",
      memo: "",
      holdUntil: now + LAND_HOLD_MS,
      expiresAt: now + LAND_HOLD_MS,
      state: "open",
      createdAt: now,
    };
    this.store.saveOrder(order);
    this.orders.set(order.id, order);
    this.grid.hold(tiles);
    this.announceHeld();
    void this.requestPayment(address, order);
  }

  private async requestPayment(address: string, order: LandOrder): Promise<void> {
    const r = await this.payments.open(order).catch((e: unknown) => ({ error: String(e) }));
    if ("error" in r) {
      console.error("[land] payment request", r.error);
      this.finish(order, "ended");
      this.announceHeld();
      this.warn(address, r.error === "payment_intent_not_configured" ? "noPayments" : "payFailed");
      return;
    }
    Object.assign(order, r);
    this.store.saveOrder(order);
    if (order.holdUntil) this.host.send(address, { type: "landOrder", order: this.orderWire(order) });
  }

  private heldFor(address: string): LandOrder | null {
    const owner = compact(address);
    return [...this.orders.values()].find((o) => o.owner === owner && o.holdUntil > 0) ?? null;
  }

  private heldParts(): LandRect[] {
    return [...this.orders.values()].filter((o) => o.holdUntil > 0).flatMap((o) => o.parts);
  }

  private orderWire(o: LandOrder): LandOrderWire {
    return {
      id: o.id,
      parts: o.parts,
      tiles: o.tiles,
      amountLuna: o.amountLuna,
      recipient: o.recipient,
      memo: o.memo,
      holdMsLeft: Math.max(0, o.holdUntil - Date.now()),
      test: this.payments.test,
    };
  }

  private announceHeld(): void {
    const held = this.heldParts();
    for (const v of this.host.viewers()) this.host.send(v, { type: "landHeld", held });
  }

  /** Stop setting land aside. The order stays open in case a payment is already on its way. */
  private letGo(owner: string): boolean {
    const order = this.heldFor(owner);
    if (!order) return false;
    this.grid.release(partsTiles(order.parts));
    order.holdUntil = 0;
    this.store.saveOrder(order);
    return true;
  }

  private cancelOrder(address: string): void {
    if (this.letGo(compact(address))) this.announceHeld();
    this.host.send(address, { type: "landOrder", order: null });
  }

  /** The order is over, one way or the other. */
  private finish(order: LandOrder, state: "ended" | "owed"): void {
    if (order.holdUntil) this.grid.release(partsTiles(order.parts));
    order.holdUntil = 0;
    order.state = state;
    this.orders.delete(order.id);
    this.store.saveOrder(order);
  }

  private async checkPayment(order: LandOrder): Promise<void> {
    if (!order.intentId || this.checking.has(order.id)) return;
    this.checking.add(order.id);
    try {
      const status = await this.payments.status(order);
      if (!this.orders.has(order.id)) return;
      if (status === "paid") return this.handOver(order);
      if (status === "failed" || Date.now() > order.expiresAt + PAYMENT_GRACE_MS) {
        const held = order.holdUntil > 0;
        this.finish(order, "ended");
        if (!held) return;
        this.announceHeld();
        this.host.send(order.owner, { type: "landOrder", order: null });
        this.warn(order.owner, "orderEnded");
      }
    } catch (e) {
      console.error("[land] payment check", e);
    } finally {
      this.checking.delete(order.id);
    }
  }

  /** Paid on chain: the land changes hands for good. */
  private handOver(order: LandOrder): void {
    const tiles = partsTiles(order.parts);
    const held = order.holdUntil > 0;
    const mine = this.zoneIdsOf(order.owner);
    if (!held && !this.grid.accepts(tiles, order.zoneId ?? 0, mine)) {
      this.finish(order, "owed");
      this.payments.report(order, false, "land_gone");
      this.warn(order.owner, "paidTooLate");
      return;
    }
    if (held) this.grid.release(tiles);
    const old = order.zoneId === null ? undefined : this.zones.get(order.zoneId);
    order.holdUntil = 0;
    order.state = "granted";
    const joined = old ? this.grid.joins(tiles, old.id, mine).map((id) => this.zones.get(id)!) : [];
    const parts = old ? tilesToParts([old, ...joined].flatMap((z) => partsTiles(z.parts)).concat(tiles)) : order.parts;
    const now = Date.now();
    const id = this.store.grant(order, parts, joined.map((z) => z.id), now);
    // A sale starts the wait for the next discount over. `grant` has stored that too.
    this.lastSaleAt = now;
    if (this.ownPricing) this.ownPricing = { ...this.ownPricing, since: now };
    this.announcePrice(now);
    this.orders.delete(order.id);
    const name = [old, ...joined].find((z) => z?.name)?.name ?? "";
    const zone: LandZone = { id, owner: order.owner, name, parts };
    if (old && old.name !== name) this.store.setName(id, name);
    for (const z of joined) {
      this.zones.delete(z.id);
      // A late payment for more land beside the old zone still finds its way.
      for (const o of this.orders.values()) if (o.zoneId === z.id) o.zoneId = id;
    }
    this.zones.set(id, zone);
    this.grid.own(partsTiles(parts), id);
    this.layFloor([zone]);
    this.announce(zone, joined.map((z) => z.id));
    // Whoever had one of the old chats open now has the joined one.
    const merged = joined.length > 0 ? [id, ...joined.map((z) => z.id)] : [];
    for (const [who, l] of this.listeners) if (merged.includes(l.zoneId)) this.openChat(who, id, now);
    if (held) {
      this.announceHeld();
      this.host.send(zone.owner, { type: "landOrder", order: null });
    }
    this.info(zone.owner, joined.length > 0 ? "joined" : old ? "grown" : "claimed");
    this.payments.report(order, true);
    this.host.progress?.(compact(order.owner), { type: "owner" });
  }

  private tickOrders(now: number): void {
    let changed = false;
    for (const order of this.orders.values()) {
      if (!order.holdUntil || now < order.holdUntil) continue;
      changed = this.letGo(order.owner) || changed;
      this.host.send(order.owner, { type: "landOrder", order: null });
      this.warn(order.owner, "orderEnded");
    }
    if (changed) this.announceHeld();
    if (now < this.nextPaymentCheckAt) return;
    this.nextPaymentCheckAt = now + (this.payments.test ? 500 : PAYMENT_CHECK_MS);
    for (const order of this.orders.values()) void this.checkPayment(order);
  }

  // ------------------------------------------------------------------ names and chat

  private rename(address: string, id: number, raw: string): void {
    const zone = this.ownZone(address, id);
    if (!zone) return;
    if (!this.setName(zone, raw)) return this.warn(address, "badName");
    if (zone.name) this.host.progress?.(zone.owner, { type: "named" });
  }

  /** An admin renames someone's space; empty goes back to the owner's name. Returns what is wrong, or null. */
  adminRename(id: number, raw: string): string | null {
    const zone = this.zones.get(id);
    if (!zone) return "That space is no longer there. Reload the page.";
    return this.setName(zone, raw) ? null : "Pick another name: that one is filtered out completely.";
  }

  private setName(zone: LandZone, raw: string): boolean {
    const clean = raw.replace(/[\u0000-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim().slice(0, LAND_NAME_MAX).trim();
    const name = clean && censorChat(clean).censored;
    if (name && isEmptyAfterCensor(name)) return false;
    zone.name = name;
    this.store.setName(zone.id, name);
    this.announce(zone);
    return true;
  }

  /** Follow who stands where. Each zone's chat opens a moment after walking in. */
  private tickChat(now: number): void {
    const here = new Set(this.host.viewers());
    for (const seen of [this.listeners, this.lastOnPath, this.blockedToldAt, this.watching]) {
      for (const who of seen.keys()) if (!here.has(who)) seen.delete(who);
    }
    for (const who of here) {
      const at = this.host.position(who);
      if (!at) continue;
      const zoneId = this.grid.zoneAt(at.x, at.z);
      if (!zoneId) this.lastOnPath.set(who, at);
      else if (this.restriction(this.zones.get(zoneId)!, who) === "blocked") {
        this.turnAway(who, at, now);
        continue;
      }
      let l = this.listeners.get(who);
      if (!l) this.listeners.set(who, (l = { zoneId: -1, next: -1, since: now, seen: new Map() }));
      if (zoneId !== l.next) [l.next, l.since] = [zoneId, now];
      if (zoneId !== l.zoneId && now - l.since >= (zoneId ? CHAT_SETTLE_MS : CHAT_LEAVE_MS)) this.openChat(who, zoneId, now);
    }
  }

  private openChat(address: string, zoneId: number, now: number): void {
    const l = this.listeners.get(address)!;
    l.zoneId = l.next = zoneId;
    const lines = zoneId ? this.store.chat(zoneId, now - LAND_CHAT_WINDOW_MS, LAND_CHAT_MAX_LINES) : [];
    this.host.send(address, { type: "landChat", zoneId, lines });
    const owner = this.zones.get(zoneId)?.owner;
    if (owner && owner !== compact(address)) {
      this.host.progress?.(owner, { type: "visitor", visitor: compact(address) });
    }
    const seen = l.seen.get(zoneId) ?? 0;
    const fresh = lines.filter((line) => line.at > seen);
    if (fresh.length === 0) return;
    l.seen.set(zoneId, fresh.at(-1)!.at);
    this.host.chatShown(address, fresh);
  }

  /** Keep a line said in a zone and return who hears it, or the notice for a speaker who may not. */
  say(address: string, zoneId: number, line: LandChatLine): string[] | "leftSpace" | "muted" {
    const zone = this.zones.get(zoneId);
    if (!zone || this.listeners.get(address)?.zoneId !== zoneId) return "leftSpace";
    if (this.restriction(zone, address)) return "muted";
    this.store.addChat(zoneId, { ...line, fromAddress: compact(line.fromAddress) });
    const out: string[] = [];
    for (const [who, l] of this.listeners) {
      if (l.zoneId !== zoneId) continue;
      l.seen.set(zoneId, line.at);
      out.push(who);
    }
    return out;
  }

  /** What one wallet said in any zone since `since`, for reports. */
  chatFrom(address: string, since: number): LandChatLine[] {
    return this.store.chatFrom(compact(address), since, LAND_CHAT_MAX_LINES);
  }

  // ------------------------------------------------------------------ muted and blocked

  private restrictedBy(owner: string): Map<string, LandRestriction> {
    let m = this.restricted.get(owner);
    if (!m) this.restricted.set(owner, (m = new Map()));
    return m;
  }

  /** Admins are never kept out: they look after the place. */
  private restriction(zone: LandZone, address: string): LandRestriction | null {
    const state = this.restricted.get(zone.owner)?.get(compact(address));
    return state && !this.host.isAdmin(address) ? state : null;
  }

  /** An owner mutes, blocks or forgives (null) a player, in all of their zones. */
  private restrict(address: string, who: string, state: LandRestriction | null): void {
    const owner = compact(address);
    if (this.zoneIdsOf(owner).length === 0 || !/^NQ[0-9A-Z]{34}$/.test(who) || who === owner) return;
    if (state && this.host.isAdmin(who)) return this.warn(address, "notAdmins");
    // The gold is for everybody: nobody is shut out while it lasts.
    if (state === "blocked" && this.zoneIdsOf(owner).some((id) => this.isFrozen(this.zones.get(id)!.parts))) {
      return this.warn(address, "goldRoom");
    }
    const list = this.restrictedBy(owner);
    if (state && !list.has(who) && list.size >= LAND_MAX_RESTRICTED) return this.warn(address, "tooManyBlocked");
    if (state) list.set(who, state);
    else list.delete(who);
    this.store.setRestricted(owner, who, state, Date.now());
    this.sendVisitors(address, true);
  }

  /** Back to the path they came from. */
  private turnAway(address: string, at: LandTile, now: number): void {
    const back = this.lastOnPath.get(address);
    const to = back && !this.zoneAt(back.x, back.z) ? back : this.grid.nearestPublic(at);
    this.host.moveTo(address, to.x, to.z);
    if (now - (this.blockedToldAt.get(address) ?? 0) < BLOCKED_NOTICE_MS) return;
    this.blockedToldAt.set(address, now);
    this.warn(address, "blocked");
  }

  /** Whoever is in the owner's zones now, then the muted and blocked, then who spoke there lately. */
  private sendVisitors(address: string, always = false): void {
    const owner = compact(address);
    const mine = this.zoneIdsOf(owner);
    const here = this.host.viewers().filter((v) => {
      const at = this.host.position(v);
      return at !== null && mine.includes(this.grid.zoneAt(at.x, at.z));
    });
    const list = this.restrictedBy(owner);
    const present = new Set(here.map(compact));
    const lately = this.store.speakers(mine, Date.now() - LAND_CHAT_WINDOW_MS, 50);
    const people = [...new Set([...present, ...[...list.keys()].reverse(), ...lately])]
      .filter((a) => a !== owner)
      .map((a) => ({ address: a, name: this.host.displayName(a), here: present.has(a), state: list.get(a) ?? null }));
    const look = JSON.stringify(people);
    if (!always && this.watching.get(address) === look) return;
    this.watching.set(address, look);
    this.host.send(address, { type: "landVisitors", people });
  }

  // ------------------------------------------------------------------ late payments

  lateOrders(): LandLateOrder[] {
    return this.store.lateOrders().map(({ id, owner, tiles, amountLuna, intentId, createdAt, refundedAt }) => ({
      id,
      owner,
      ownerName: this.host.displayName(owner),
      tiles,
      amountLuna,
      intentId,
      createdAt,
      refundedAt,
    }));
  }

  /** False when there is no such order, or it was marked already. */
  markRefunded(orderId: string, by: string): boolean {
    return this.store.setRefunded(orderId, by, Date.now());
  }

  // ------------------------------------------------------------------ rooms on land

  /** The room this player may copy, read fresh each time. */
  private roomToCopy(address: string, roomId: string, x: number, z: number, yaw = 0): { area: LandRect; copy: RoomCopy } | null {
    const room = roomId ? this.host.room(roomId) : null;
    if (!room || room.owner !== compact(address)) {
      this.warn(address, "roomNotYours");
      return null;
    }
    const contents = room.contents();
    const { w, d } = rotatedFootprint(rectWidth(contents.bounds), rectDepth(contents.bounds), yaw);
    return {
      area: rectFrom(x, z, w, d),
      copy: copyRoom(contents, {
        sourceRoomId: roomId,
        landRoomId: this.host.roomId,
        x,
        z,
        yaw,
        mayExposeRoom: (id) => this.host.mayExposeRoom(id),
      }),
    };
  }

  private previewRoom(address: string, roomId: string): void {
    const found = this.roomToCopy(address, roomId, 0, 0);
    if (!found) return;
    const { blocks, floor, signs } = found.copy;
    const signAt = new Map(signs.map((s) => [key(s), s.id]));
    this.host.send(address, {
      type: "landRoomPreview",
      roomId,
      blocks: [...blocks].map(([k, props]) => {
        const [x, z, y = 0] = k.split(",").map(Number) as [number, number, number?];
        const signboardId = signAt.get(key({ x, z }));
        return [x, z, y, signboardId ? { ...props, signboardId } : props];
      }),
      floor: [...floor].map(([k, rgb]) => {
        const [x, z] = k.split(",").map(Number) as [number, number];
        return [x, z, rgb];
      }),
    });
  }

  /** Copy a room onto the owner's land, over whatever is there. From then on it is theirs to edit like anything they built. */
  private placeRoom(address: string, roomId: string, x: number, z: number, yaw: number): void {
    if (![x, z, yaw].every(Number.isInteger)) return;
    const found = this.roomToCopy(address, roomId, x, z, yaw);
    if (!found) return;
    if (!this.isOneSpaceOf(address, found.area)) return this.warn(address, "roomOutside");
    if (this.isFrozen([found.area])) return this.warn(address, "goldRoom");
    const before = this.contentsOf(found.area);
    this.write(found.area, found.copy, zoneFloorRgb(compact(address)));
    this.undo.set(address, { area: found.area, before, until: Date.now() + UNDO_MS + UNDO_GRACE_MS });
    this.host.send(address, { type: "landRoomPlaced", undoMs: UNDO_MS });
    this.host.progress?.(compact(address), { type: "roomPlaced" });
  }

  /** Put back what was there before the room, also over anything changed there since. */
  private undoRoom(address: string): void {
    const last = this.undo.get(address);
    if (last && this.isFrozen([last.area])) return this.warn(address, "goldRoom");
    this.undo.delete(address);
    this.host.send(address, { type: "landUndoGone" });
    if (!last || last.until < Date.now() || !this.isOneSpaceOf(address, last.area)) return this.warn(address, "undoTooLate");
    this.write(last.area, last.before, zoneFloorRgb(compact(address)));
    this.info(address, "roomUndone");
  }

  /** All of it inside one space of this player: a path may never be built on. */
  private isOneSpaceOf(address: string, area: LandRect): boolean {
    const zone = this.zoneAt(area.minX, area.minZ);
    return zone?.owner === compact(address) && rectTiles(area).every((t) => this.grid.zoneAt(t.x, t.z) === zone.id);
  }

  /** What is on the map there now, in the form `write` takes. */
  private contentsOf(area: LandRect): RoomCopy {
    const blocks = this.host.blocks();
    const floor = this.host.floor();
    const noWalk = this.host.noWalk();
    const tiles = rectTiles(area);
    const keys = tiles.map(key);
    return {
      blocks: new Map(this.blockKeysOn(tiles).map((k) => [k, structuredClone(blocks.get(k)!)])),
      floor: new Map(keys.flatMap((k) => (floor.has(k) ? [[k, floor.get(k)!]] : []))),
      noWalk: new Set(keys.filter((k) => noWalk.has(k))),
      signs: this.host.signs(area),
    };
  }

  private isFrozen(parts: readonly LandRect[]): boolean {
    return this.host.frozen !== undefined && partsTiles(parts).some((t) => this.host.frozen!(t.x, t.z));
  }

  /** Every Space on this map. */
  allZones(): LandZone[] {
    return [...this.zones.values()];
  }

  private goTo(address: string, id: number): void {
    if (this.ownZone(address, id)) this.bring(address, id);
  }

  /** To the path in front of a Space, whoever owns it. */
  bring(address: string, id: number): void {
    const to = this.doorOf(id);
    if (to) this.host.moveTo(address, to.x, to.z);
  }

  /** The path in front of a Space. */
  doorOf(id: number): LandTile | null {
    const zone = this.zones.get(id);
    if (!zone) return null;
    const main = zone.parts.reduce((a, b) => (rectWidth(b) * rectDepth(b) > rectWidth(a) * rectDepth(a) ? b : a));
    return this.grid.nearestPublic({ x: Math.floor((main.minX + main.maxX) / 2), z: main.maxZ + 1 });
  }

  /** Way out for a visitor whom the owner has walled in. */
  private toPath(address: string): void {
    const at = this.host.position(address);
    if (!at || !this.zoneAt(at.x, at.z)) return;
    const exit = this.grid.nearestPublic(at);
    this.host.moveTo(address, exit.x, exit.z);
  }

  private announce(zone: LandZone, replaces: number[] = []): void {
    const msg: LandOutMsg = { type: "landZone", zone: this.wire(zone), ...(replaces.length > 0 ? { replaces } : {}) };
    this.host.record?.(msg);
    for (const v of this.host.viewers()) this.host.send(v, msg);
  }

  /** For a Room Recording: every zone as it is now. */
  recording(): LandZoneWire[] {
    return [...this.zones.values()].map((z) => this.wire(z));
  }

  // ------------------------------------------------------------------ changing the map

  tick(now: number): void {
    this.tickOrders(now);
    this.announcePrice(now);
    this.tickChat(now);
    if (now < this.nextVisitorsAt) return;
    this.nextVisitorsAt = now + 1000;
    for (const [who, u] of this.undo) if (u.until < now) this.undo.delete(who);
    for (const who of this.watching.keys()) this.sendVisitors(who);
  }

  /** Make `area` hold exactly `next`, sending only what differs. Holes get `fill`: land always has floor. */
  private write(area: LandRect, next: RoomCopy, fill: number): void {
    const tiles = rectTiles(area);
    const e = noEdits();
    const blocks = this.host.blocks();
    const floor = this.host.floor();
    const noWalk = this.host.noWalk();
    for (const k of this.blockKeysOn(tiles)) if (!next.blocks.has(k)) e.removeBlocks.push(k);
    // Players learn a sign's new id along with its post.
    const signs = new Set(next.signs.map(key));
    for (const [k, props] of next.blocks) {
      if (signs.has(k.split(",", 2).join()) || !isDeepStrictEqual(blocks.get(k), props)) e.setBlocks.push([k, props]);
    }
    for (const k of tiles.map(key)) {
      const rgb = next.floor.get(k) ?? fill;
      if (floor.get(k) !== rgb) e.setFloor.push([k, rgb]);
      if (next.noWalk.has(k) !== noWalk.has(k)) (noWalk.has(k) ? e.removeNoWalk : e.addNoWalk).push(k);
    }
    this.host.replaceSigns(area, next.signs);
    if (!isEmpty(e)) this.host.apply(e);
    if (e.setBlocks.length || e.addNoWalk.length) {
      const mid = { x: Math.floor((area.minX + area.maxX) / 2), z: area.maxZ };
      this.host.rescueStuck(area, () => this.grid.nearestPublic(mid));
    }
  }

  private blockKeysOn(tiles: LandTile[]): string[] {
    const blocks = this.host.blocks();
    const out: string[] = [];
    for (const t of tiles) {
      // Signposts are stored under the older two-part key.
      for (const k of [key(t), `${key(t)},0`, `${key(t)},1`, `${key(t)},2`]) {
        if (blocks.has(k)) out.push(k);
      }
    }
    return out;
  }

  // ------------------------------------------------------------------ floor

  /**
   * Floor follows from the zones: their tiles plus the paths around them. Adds what is missing
   * and repaints paths, leaving colours owners chose alone. With `clean`, `zones` must be all of
   * them and any other floor goes: that repairs a save cut short.
   */
  private layFloor(zones: LandZone[], clean = false): void {
    const e = noEdits();
    const floor = this.host.floor();
    const noWalk = this.host.noWalk();
    const done = new Set<string>();
    const plaza: LandZone = { id: 0, owner: "", name: "", parts: [this.host.plaza] };
    for (const zone of clean ? [plaza, ...zones] : zones) {
      for (const p of zone.parts) {
        const around = rectFrom(p.minX - LAND_GAP, p.minZ - LAND_GAP, rectWidth(p) + 2 * LAND_GAP, rectDepth(p) + 2 * LAND_GAP);
        for (const t of rectTiles(around)) {
          const k = key(t);
          if (done.has(k)) continue;
          const now = floor.get(k);
          if (this.grid.isPath(t.x, t.z)) {
            if (now !== LAND_PATH_COLOR_RGB) e.setFloor.push([k, LAND_PATH_COLOR_RGB]);
            if (noWalk.has(k)) e.removeNoWalk.push(k);
          } else if (zone !== plaza && this.grid.zoneAt(t.x, t.z) === zone.id) {
            if (now === undefined || now === LAND_PATH_COLOR_RGB) e.setFloor.push([k, zoneFloorRgb(zone.owner)]);
          } else continue;
          done.add(k);
        }
      }
    }
    if (clean) {
      for (const k of floor.keys()) {
        const [x, z] = k.split(",").map(Number) as [number, number];
        if (!done.has(k) && !rectHas(this.host.plaza, x, z)) e.removeFloor.push(k);
      }
    }
    if (!isEmpty(e)) this.host.apply(e);
  }

  close(): void {
    this.store.close();
  }
}

/** Tint of the public plaza (base floor). */
export function plazaFloor(): Array<{ x: number; z: number; colorRgb: number }> {
  return rectTiles(LAND_PLAZA).map((t) => ({ ...t, colorRgb: LAND_PLAZA_COLOR_RGB }));
}
