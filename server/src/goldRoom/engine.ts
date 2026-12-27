/**
 * Gold room rules engine: gifts, their queue, and the one room that is gold right now. There is a
 * single one at a time because there is a single Resident to be there. Talks to the game through
 * `GoldHost`; `rooms.ts` is the adapter.
 *
 * Nothing a player built is ever changed: gold is only how the blocks are shown (`dress`). Where a
 * Space has too few blocks, temporary ones are put down and taken away again.
 */
import { randomUUID } from "node:crypto";
import type { TerrainProps } from "../grid.js";
import { rectHas, type LandRect } from "../land/rules.js";
import { censorChat, isEmptyAfterCensor } from "../profanityFilter.js";
import {
  GOLD_BLOCKS_PER_WAVE,
  GOLD_GOOD_SPOTS,
  GOLD_MAX_OPEN,
  GOLD_MINUTES,
  GOLD_SUB_DAILY_USD_MAX,
  GOLD_SUB_DEFAULTS,
  GOLD_SUB_FUNDS_CHECK_MS,
  GOLD_SUB_FUNDS_WAIT_MS,
  GOLD_SUB_MINUTES,
  GOLD_SUB_SOON_MS,
  GOLD_SUB_THANKS_MS,
  GOLD_SUB_USD_MAX,
  GOLD_SUB_WAVE_MS,
  GOLD_MIN_SPOTS,
  GOLD_NAME_MAX,
  GOLD_PAY_MS,
  GOLD_WAVE_MS,
  goldBlocks,
  goldRoomModeFromEnv,
  goldSoonMs,
  goldUsdPerMinute,
  isGoldExcluded,
  residentWallet,
  type GoldRoomMode,
} from "./config.js";
import type { GoldPayments } from "./payments.js";
import { findSpots, type SpotMap, type Spots } from "./spots.js";
import type { GoldGift, GoldGiftState, GoldRoomStore } from "./store.js";

/** A Space that could turn gold. `zoneId` 0 is the public middle of its room. */
export type GoldSpace = {
  roomId: string;
  zoneId: number;
  owner: string;
  ownerName: string;
  name: string;
  parts: LandRect[];
};

/** What everybody hears about the gold room. */
export type GoldNowWire = {
  phase: "soon" | "gold";
  roomId: string;
  roomName: string;
  zoneId: number;
  spaceName: string;
  ownerName: string;
  parts: LandRect[];
  by: string;
  /** Time left of this phase when this was sent, so clocks need not agree. */
  msLeft: number;
  /** How long this phase lasts in all. */
  totalMs: number;
  /** Until more blocks light up; 0 in the last wave. */
  nextWaveMs: number;
  /** Blocks lit right now. */
  lit: number;
  perBlockLuna: number;
  leftLuna: number;
  players: number;
  /** The reader already mined in this wave. */
  mined: boolean;
};

/** Thanks for a Twitch sub, over the Resident's head wherever it goes. */
export type GoldThanksWire = {
  /** The Resident. */
  wallet: string;
  by: string;
  /** The gold room right now is the one for this sub. */
  room: boolean;
};

export type GoldGiftWire = {
  id: string;
  state: Exclude<GoldGiftState, "ended">;
  roomId: string;
  zoneId: number;
  spaceName: string;
  minutes: number;
  by: string;
  amountLuna: string;
  recipient: string;
  memo: string;
  /** Stand-in payment: no wallet, no NIM. */
  test: boolean;
  payMsLeft: number;
  /** Until it turns gold, about. */
  waitMs: number;
  players: number;
  minedLuna: string;
  /** It went to the public middle because the Space could not be used any more. */
  onPlaza: boolean;
};

export type GoldPriceWire = { minutes: number; usd: number; luna: number };

export type GoldPlacesRoomWire = {
  id: string;
  name: string;
  plaza: LandRect;
  spaces: Array<{
    id: number;
    name: string;
    owner: string;
    ownerName: string;
    parts: LandRect[];
    players: number;
    /** Why it cannot be picked. */
    no?: "off" | "small";
  }>;
};

export type GoldOutMsg =
  | { type: "goldRoom"; enabled: boolean; now: GoldNowWire | null; thanks: GoldThanksWire | null }
  | {
      type: "goldPlaces";
      rooms: GoldPlacesRoomWire[];
      /** Empty while the NIM price is unknown. */
      prices: GoldPriceWire[];
      waitMs: number;
      /** Whether others may turn the reader's own Spaces gold; null when they own none. */
      allow: boolean | null;
    }
  | { type: "goldGift"; gift: GoldGiftWire | null }
  | { type: "goldNotice"; key: string; tone: "info" | "warn" };

export type GoldAdminGift = {
  id: string;
  state: GoldGiftState;
  donor: string;
  by: string;
  where: string;
  roomId: string;
  zoneId: number;
  minutes: number;
  amountLuna: string;
  minedLuna: string;
  players: number;
  msLeft: number;
  paidAt: number | null;
  test: boolean;
  /** Set for a Twitch sub: nobody paid. */
  subUsd?: number;
  /** Waits until the payout wallet can cover it. */
  waitsForFunds: boolean;
};

export type GoldSubSettings = { on: boolean; usd: number; dailyUsd: number };

export type GoldSubResult = { ok: true; id: string; startsInMs: number; duplicate?: boolean } | { ok: false; error: "off" | "daily_limit" | "no_price" };

export type GoldAdminView = {
  mode: GoldRoomMode;
  subs: GoldSubSettings & { todayUsd: number };
  testPayments: boolean;
  priceKnown: boolean;
  current: GoldAdminGift | null;
  queue: GoldAdminGift[];
  latest: GoldAdminGift[];
  leftoverLuna: number;
  blocked: Array<{ roomId: string; zoneId: number }>;
};

export type GoldRecorded = Pick<GoldNowWire, "phase" | "roomId" | "zoneId" | "parts" | "msLeft" | "totalMs">;

export type GoldHost = {
  /** False while land is closed: gold waits. */
  open(): boolean;
  rooms(): Array<{ id: string; name: string; plaza: LandRect }>;
  spaces(): GoldSpace[];
  /** Space on that tile, 0 for none. */
  zoneAt(roomId: string, x: number, z: number): number;
  map(roomId: string): SpotMap;
  playersIn(roomId: string, parts: readonly LandRect[]): Array<{ address: string; x: number; z: number }>;
  /** Put temporary blocks down, and take them away again. */
  putExtra(roomId: string, blocks: Array<[string, TerrainProps]>): void;
  removeExtra(roomId: string, keys: string[]): void;
  /** Send these blocks again, as they look now. */
  redraw(roomId: string, keys: string[]): void;
  /** Dollars for one NIM. */
  usdRate(): number | null;
  displayName(address: string): string;
  isAdmin(address: string): boolean;
  mayEnter(address: string): boolean;
  everyone(): string[];
  send(address: string, msg: GoldOutMsg): void;
  /** The gold room changed; for the Room Recording of where it is. */
  record?(now: GoldRecorded | null): void;
  /** To the path beside a Space, or the public middle for zone 0. */
  bring(address: string, roomId: string, zoneId: number): void;
  /** What the payout wallet holds beyond the payouts already waiting. Throws when nobody can say. */
  freeLuna(): Promise<bigint>;
  /** Something an admin should know about. */
  tellAdmins(text: string): void;
  /** One paid wallet for each connection. */
  limitConnections: boolean;
};

export type GoldClaim = { gold: false } | { gold: true; no: string } | { gold: true; payLuna: bigint; test: boolean };

/** Blocks that are part of the gold room but pay nothing right now. */
export const GOLD_DIM_RGB = 0xa8821f;

const PAYMENT_CHECK_MS = 4_000;
/** Keep asking a little past expiry: a payment sent just before it can confirm after. */
const PAYMENT_GRACE_MS = 3 * 60_000;
const STEP_MS = 250;
const SAVE_MS = 5_000;
/** A price a player was shown stays good this long, though the rate moves on. */
const QUOTE_MS = 10 * 60_000;
const SPOTS_CACHE_MS = 60_000;
const LUNA_PER_NIM = 100_000;

const compact = (a: string): string => a.replace(/\s+/g, "").toUpperCase();
const isSub = (g: GoldGift): boolean => g.subUsd !== undefined;
const waveMsOf = (g: GoldGift): number => (isSub(g) ? GOLD_SUB_WAVE_MS : GOLD_WAVE_MS);
const soonMsOf = (g: GoldGift): number => (isSub(g) ? GOLD_SUB_SOON_MS : goldSoonMs());
const blocksOf = (g: GoldGift): number => goldBlocks(g.minutes, waveMsOf(g));
const startOfDay = (now: number): number => new Date(now).setUTCHours(0, 0, 0, 0);
const spaceKey = (s: { roomId: string; zoneId: number }): string => `${s.roomId}|${s.zoneId}`;
const tileOf = (k: string): { x: number; z: number } => {
  const [x, z] = k.split(",").map(Number) as [number, number];
  return { x, z };
};
const cleanName = (raw: unknown): string =>
  String(raw ?? "").replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u2028-\u202E\u2066-\u2069]/g, "").replace(/\s+/g, " ").trim();
const looksLikeLink = (s: string): boolean => /:\/\/|www\.|[a-z0-9-]\.[a-z]{2,}(\W|$)/i.test(s);

function shuffled<T>(list: readonly T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

export class GoldRooms {
  /** Requests that may still be paid. */
  private readonly open = new Map<string, GoldGift>();
  private queue: GoldGift[] = [];
  private current: GoldGift | null = null;
  /** Where `current` is; its Space as it was when it began. */
  private place: GoldSpace | null = null;
  private pool: string[] = [];
  private readonly lit = new Set<string>();
  private wave = -1;
  private readonly minedInWave = new Set<string>();
  /** Which wallet each connection mines with. */
  private readonly walletOfIp = new Map<string, string>();
  private readonly ownersOff: Set<string>;
  private readonly blocked: Set<string>;
  private readonly checking = new Set<string>();
  private readonly quotes: Array<{ minutes: number; luna: number; until: number }> = [];
  /** Floor tiles of the owner that are part of the gold. */
  private raised = new Set<string>();
  private readonly spotsCache = new Map<string, { until: number; count: number }>();
  /** The last finished gift of each donor, to show what came of it. */
  private readonly results = new Map<string, GoldGift>();
  /** The latest Twitch sub, while it is new. */
  private newSub: { key: string; by: string; until: number } | null = null;
  private lastSpace = "";
  private lastTick = 0;
  private nextPaymentCheckAt = 0;
  private nextFundsCheckAt = 0;
  private checkingFunds = false;
  private nextSaveAt = 0;
  private dirty = false;

  constructor(
    private readonly host: GoldHost,
    private readonly store: GoldRoomStore,
    private readonly payments: GoldPayments
  ) {
    this.ownersOff = new Set(store.ownersOff());
    this.blocked = new Set(store.blocked().map(spaceKey));
    this.clearTemporary();
    for (const g of store.live()) {
      g.extra = [];
      if (g.state === "open") {
        // Never got as far as a payment request, so it cannot be paid either.
        if (g.intentId) this.open.set(g.id, g);
        else this.end(g);
      } else if (g.state === "queued") this.queue.push(g);
      else this.current = g;
    }
    payments.onSeen(async (intentId) => {
      const g = [...this.open.values()].find((o) => o.intentId === intentId) ?? store.byIntent(intentId);
      if (g?.state === "open" || g?.state === "ended") await this.checkPayment(g);
    });
  }

  /** Take away what the last run may have left in the room files. */
  private clearTemporary(): void {
    const left = new Map<string, string[]>();
    for (const { roomId, key } of this.store.temporary()) {
      const p = this.host.map(roomId).blocks.get(key);
      // Somebody may have built there since, so only what looks like ours.
      if (p?.half && p.colorRgb === GOLD_DIM_RGB) left.set(roomId, [...(left.get(roomId) ?? []), key]);
      else this.store.forgetTemporary(roomId, key);
    }
    for (const [roomId, keys] of left) this.host.removeExtra(roomId, keys);
  }

  // ------------------------------------------------------------------ who may do what

  mode(): GoldRoomMode {
    const saved = this.store.setting("mode");
    return saved === "public" || saved === "admin" || saved === "off" ? saved : goldRoomModeFromEnv();
  }

  private mayGift(address: string): boolean {
    const mode = this.mode();
    return this.host.mayEnter(address) && (mode === "public" || (mode === "admin" && this.host.isAdmin(address)));
  }

  /** A trial by admins stays among admins. Gold already paid for is shown, also once gifts are off. */
  private maySee(address: string): boolean {
    return this.host.mayEnter(address) && (this.mode() !== "admin" || this.host.isAdmin(address));
  }

  /** Building stops while a Space is gold, so nobody can wall the gold in. */
  frozen(roomId: string, x: number, z: number): boolean {
    return this.isGold() && this.place!.roomId === roomId && this.place!.parts.some((p) => rectHas(p, x, z));
  }

  private isGold(): boolean {
    return this.current?.state === "gold" && this.place !== null;
  }

  // ------------------------------------------------------------------ how blocks look

  /** The block as players see it. Returns `tile` itself when it has nothing to do with gold. */
  dress<T extends { colorRgb: number; passable?: boolean }>(roomId: string, key: string, tile: T): T {
    if (!this.isGold() || this.place!.roomId !== roomId) return tile;
    // Only solid blocks can be mined, so floor tiles are shown as solid while they are part of it.
    if (this.raised.has(key)) tile = { ...tile, passable: false };
    if (this.lit.has(key)) return { ...tile, claimable: true, active: true };
    const { x, z } = tileOf(key);
    return this.frozen(roomId, x, z) ? { ...tile, colorRgb: GOLD_DIM_RGB } : tile;
  }

  /**
   * Changes whenever `dress` would show a room's blocks differently, and is empty without gold.
   * For whoever keeps a dressed list: the saved blocks do not change with it.
   */
  look(roomId: string): string {
    if (!this.isGold() || this.place!.roomId !== roomId) return "";
    // Within a wave, blocks only ever go dark, so the number of lit ones is enough.
    return [this.current!.id, spaceKey(this.place!), this.wave, this.lit.size, this.raised.size].join("/");
  }

  private redrawAll(place: GoldSpace): void {
    const keys: string[] = [];
    for (const k of this.host.map(place.roomId).blocks.keys()) {
      const { x, z } = tileOf(k);
      if (place.parts.some((p) => rectHas(p, x, z))) keys.push(k);
    }
    if (keys.length > 0) this.host.redraw(place.roomId, keys);
  }

  // ------------------------------------------------------------------ mining

  /** What mining this block would mean for this player. Changes nothing. */
  claim(roomId: string, key: string, address: string, ip: string | null): GoldClaim {
    if (!this.isGold() || this.place!.roomId !== roomId || !this.lit.has(key)) return { gold: false };
    const g = this.current!;
    const who = compact(address);
    const payLuna = this.perBlock(g);
    // A pretend gift pays nothing, so whoever is trying it out alone may mine it.
    if (who === g.donor && !g.test) return { gold: true, no: "You gifted this gold. It's for everyone else." };
    if (isGoldExcluded(who)) return { gold: true, no: "This gold is for the other players." };
    if (this.minedInWave.has(who)) return { gold: true, no: "One block each per round. More gold is coming soon." };
    const other = this.host.limitConnections && ip ? this.walletOfIp.get(ip) : undefined;
    if (other && other !== who) return { gold: true, no: "Someone on your connection is already mining this gold room." };
    if (BigInt(g.minedLuna) + payLuna > BigInt(g.amountLuna)) return { gold: true, no: "All of the gold is gone." };
    return { gold: true, payLuna, test: g.test };
  }

  /** Mine it. Call right after `claim` said yes. */
  take(key: string, address: string, ip: string | null): void {
    const g = this.current!;
    const who = compact(address);
    this.minedInWave.add(who);
    // Also those who mine it from outside its wall came for it.
    if (!g.visitors.includes(who)) g.visitors.push(who);
    if (ip) this.walletOfIp.set(ip, who);
    this.lit.delete(key);
    g.minedLuna = (BigInt(g.minedLuna) + this.perBlock(g)).toString();
    g.minedBlocks += 1;
    this.store.save(g);
    this.host.redraw(this.place!.roomId, [key]);
    this.dirty = true;
    this.tellNow(address);
  }

  private perBlock(g: GoldGift): bigint {
    return BigInt(g.amountLuna) / BigInt(blocksOf(g));
  }

  // ------------------------------------------------------------------ messages

  onEnter(address: string): void {
    if (this.maySee(address)) this.tellNow(address);
    const gift = this.giftOf(compact(address));
    if (gift) this.host.send(address, { type: "goldGift", gift: this.giftWire(gift) });
  }

  handleMessage(address: string, msg: Record<string, unknown>): void {
    if (address.startsWith("guest:")) return this.warn(address, "guest");
    switch (msg.type) {
      case "goldPlaces":
        return this.sendPlaces(address);
      case "goldGift":
        return this.gift(address, msg);
      case "goldCancel": {
        const g = this.unpaidOf(compact(address));
        if (g) {
          // It can still be paid if the wallet was already sending.
          g.payUntil = 0;
          this.store.save(g);
        }
        this.results.delete(compact(address));
        return this.tellGift(compact(address));
      }
      case "goldPayTest": {
        const g = this.unpaidOf(compact(address));
        if (g?.intentId) this.payments.payTest?.(g.intentId);
        return;
      }
      case "goldGo":
        if (this.place && this.maySee(address)) this.host.bring(address, this.place.roomId, this.place.zoneId);
        return;
      case "goldAllow": {
        const owner = compact(address);
        if (!this.host.spaces().some((s) => s.owner === owner)) return;
        const off = msg.allow === false;
        if (off) this.ownersOff.add(owner);
        else this.ownersOff.delete(owner);
        this.store.setOwnerOff(owner, off);
        return this.sendPlaces(address);
      }
    }
  }

  private warn(address: string, key: string): void {
    this.host.send(address, { type: "goldNotice", key, tone: "warn" });
  }

  private nowWire(address: string): GoldNowWire | null {
    return this.maySee(address) ? this.nowFor(address) : null;
  }

  /** For a Room Recording: where gold is now or soon. Who gave it stays out. */
  recording(): GoldRecorded | null {
    const now = this.nowFor("");
    if (!now) return null;
    const { phase, roomId, zoneId, parts, msLeft, totalMs } = now;
    return { phase, roomId, zoneId, parts, msLeft, totalMs };
  }

  private nowFor(address: string): GoldNowWire | null {
    const g = this.current;
    const p = this.place;
    if (!g || !p) return null;
    const total = g.minutes * 60_000;
    const next = g.state === "gold" && g.msLeft > waveMsOf(g) ? g.msLeft - (total - (this.wave + 1) * waveMsOf(g)) : 0;
    return {
      phase: g.state === "gold" ? "gold" : "soon",
      roomId: p.roomId,
      roomName: this.host.rooms().find((r) => r.id === p.roomId)?.name ?? "",
      zoneId: p.zoneId,
      spaceName: p.name,
      ownerName: p.ownerName,
      parts: p.parts,
      by: g.by,
      msLeft: Math.max(0, Math.round(g.msLeft)),
      totalMs: g.state === "gold" ? total : soonMsOf(g),
      nextWaveMs: Math.max(0, Math.round(next)),
      lit: this.lit.size,
      perBlockLuna: Number(this.perBlock(g)),
      leftLuna: Number(BigInt(g.amountLuna) - BigInt(g.minedLuna)),
      players: this.host.playersIn(p.roomId, p.parts).length,
      mined: this.minedInWave.has(compact(address)),
    };
  }

  private tellNow(address: string): void {
    this.host.send(address, { type: "goldRoom", enabled: this.mayGift(address), now: this.nowWire(address), thanks: this.thanksWire(address) });
  }

  /** A new sub first, then the one whose room it is. */
  private thanksWire(address: string): GoldThanksWire | null {
    const wallet = residentWallet();
    const roomOf = this.current && isSub(this.current) ? this.current : null;
    const by = this.newSub?.by ?? roomOf?.by;
    if (!wallet || !by || !this.maySee(address)) return null;
    return { wallet, by, room: roomOf !== null && (!this.newSub || this.newSub.key === roomOf.intentId) };
  }

  private tellAll(): void {
    this.dirty = false;
    this.host.record?.(this.recording());
    for (const a of this.host.everyone()) this.tellNow(a);
  }

  private tellGift(donor: string): void {
    if (!donor) return;
    const g = this.giftOf(donor);
    for (const a of this.host.everyone()) {
      if (compact(a) === donor) this.host.send(a, { type: "goldGift", gift: g ? this.giftWire(g) : null });
    }
  }

  private unpaidOf(donor: string): GoldGift | null {
    const now = Date.now();
    return [...this.open.values()].find((g) => g.donor === donor && g.payUntil > now) ?? null;
  }

  /** The one gift worth showing to its donor. */
  private giftOf(donor: string): GoldGift | null {
    const waiting = this.unpaidOf(donor);
    if (waiting) return waiting.intentId ? waiting : null;
    const mine = [this.current, ...this.queue].filter((g): g is GoldGift => g?.donor === donor);
    return mine.sort((a, b) => b.createdAt - a.createdAt)[0] ?? this.results.get(donor) ?? null;
  }

  private giftWire(g: GoldGift): GoldGiftWire {
    const space = g === this.current && this.place ? this.place : this.find(g);
    return {
      id: g.id,
      state: g.state as GoldGiftWire["state"],
      roomId: g.roomId,
      zoneId: space?.zoneId ?? g.zoneId,
      spaceName: space ? space.name || space.ownerName : "",
      minutes: g.minutes,
      by: g.by,
      amountLuna: g.amountLuna,
      recipient: g.recipient,
      memo: g.memo,
      test: g.test,
      payMsLeft: Math.max(0, g.payUntil - Date.now()),
      waitMs: this.waitBefore(g),
      players: g.visitors.length,
      minedLuna: g.minedLuna,
      onPlaza: g.onPlaza,
    };
  }

  /** How long until this gift turns gold; without one, until a new gift would. */
  private waitBefore(gift?: GoldGift): number {
    const whole = (g: GoldGift): number => soonMsOf(g) + g.minutes * 60_000;
    const c = this.current;
    if (gift && gift === c) return c.state === "soon" ? c.msLeft : 0;
    let ms = c ? c.msLeft + (c.state === "soon" ? c.minutes * 60_000 : 0) : 0;
    // Paid rooms go first, so a sub never makes a donor wait.
    const sub = gift !== undefined && isSub(gift);
    const ahead = this.queue.filter((g) => !isSub(g));
    if (sub) ahead.push(...this.queue.filter(isSub));
    for (const g of ahead) {
      if (g === gift) break;
      ms += whole(g);
    }
    return ms + (gift ? soonMsOf(gift) : goldSoonMs());
  }

  // ------------------------------------------------------------------ picking a Space

  prices(now = Date.now()): GoldPriceWire[] {
    const rate = this.host.usdRate();
    if (!rate) return [];
    while (this.quotes[0] && this.quotes[0].until < now) this.quotes.shift();
    return GOLD_MINUTES.map((minutes) => {
      const usd = Math.round(minutes * goldUsdPerMinute() * 100) / 100;
      const luna = Math.ceil(usd / rate) * LUNA_PER_NIM;
      const known = this.quotes.find((q) => q.minutes === minutes && q.luna === luna);
      if (known) known.until = now + QUOTE_MS;
      else this.quotes.push({ minutes, luna, until: now + QUOTE_MS });
      return { minutes, usd, luna };
    });
  }

  private spotCount(s: GoldSpace, now = Date.now()): number {
    const k = spaceKey(s);
    const known = this.spotsCache.get(k);
    if (known && known.until > now) return known.count;
    const found = findSpots(s.parts, this.host.map(s.roomId));
    const count = found.blocks.length + found.free.length + found.paving.length;
    this.spotsCache.set(k, { until: now + SPOTS_CACHE_MS, count });
    return count;
  }

  private refusal(s: GoldSpace): "off" | "small" | null {
    if (this.blocked.has(spaceKey(s)) || this.ownersOff.has(s.owner)) return "off";
    return this.spotCount(s) < GOLD_MIN_SPOTS ? "small" : null;
  }

  private sendPlaces(address: string): void {
    if (!this.mayGift(address)) return this.warn(address, "closed");
    const spaces = this.host.spaces();
    const me = compact(address);
    this.host.send(address, {
      type: "goldPlaces",
      rooms: this.host.rooms().map((r) => ({
        ...r,
        spaces: spaces
          .filter((s) => s.roomId === r.id)
          .map((s) => {
            const no = this.refusal(s);
            return {
              id: s.zoneId,
              name: s.name,
              owner: s.owner,
              ownerName: s.ownerName,
              parts: s.parts,
              players: this.host.playersIn(s.roomId, s.parts).length,
              ...(no ? { no } : {}),
            };
          }),
      })),
      prices: this.prices(),
      waitMs: this.waitBefore(),
      allow: spaces.some((s) => s.owner === me) ? !this.ownersOff.has(me) : null,
    });
  }

  /** The Space of a gift, also after it became part of a larger one. Null when it is gone. */
  private find(g: GoldGift): GoldSpace | null {
    if (g.onPlaza) return this.plazaOf(g.roomId);
    const spaces = this.host.spaces().filter((s) => s.roomId === g.roomId);
    const now = this.host.zoneAt(g.roomId, g.anchor.x, g.anchor.z);
    return spaces.find((s) => s.zoneId === g.zoneId) ?? spaces.find((s) => s.zoneId === now) ?? null;
  }

  private plazaOf(roomId: string): GoldSpace | null {
    const rooms = this.host.rooms();
    const r = rooms.find((x) => x.id === roomId) ?? rooms[0];
    return r ? { roomId: r.id, zoneId: 0, owner: "", ownerName: r.name, name: "", parts: [r.plaza] } : null;
  }

  /** Name for the banner, or null when it will not do. */
  private bannerName(address: string, raw: unknown): string | null {
    const clean = cleanName(raw);
    if (!clean) return this.host.displayName(compact(address));
    if (clean.length > GOLD_NAME_MAX || looksLikeLink(clean)) return null;
    const name = censorChat(clean).censored;
    return isEmptyAfterCensor(name) ? null : name;
  }

  private gift(address: string, msg: Record<string, unknown>): void {
    const now = Date.now();
    const donor = compact(address);
    if (!this.mayGift(address)) return this.warn(address, "closed");
    const minutes = Number(msg.minutes);
    if (!GOLD_MINUTES.some((m) => m === minutes)) return;
    const space = this.host.spaces().find((s) => s.roomId === msg.roomId && s.zoneId === Number(msg.zoneId));
    if (!space) return this.warn(address, "gone");
    const no = this.refusal(space);
    if (no) return this.warn(address, no);
    const by = this.bannerName(address, msg.by);
    if (!by) return this.warn(address, "badName");
    this.prices(now);
    const luna = Number(msg.luna);
    if (!this.quotes.some((q) => q.minutes === minutes && q.luna === luna)) {
      this.warn(address, "priceChanged");
      return this.sendPlaces(address);
    }
    const mine = [...this.open.values()].filter((g) => g.donor === donor);
    // Still waiting for the payment service to answer the last one.
    if (mine.some((g) => !g.intentId)) return;
    if (mine.length >= GOLD_MAX_OPEN) return this.warn(address, "tooMany");
    for (const g of mine) {
      if (g.payUntil === 0) continue;
      g.payUntil = 0;
      this.store.save(g);
    }
    const first = space.parts[0]!;
    const g: GoldGift = {
      id: randomUUID(),
      donor,
      by,
      roomId: space.roomId,
      zoneId: space.zoneId,
      anchor: { x: first.minX, z: first.minZ },
      minutes,
      amountLuna: String(luna),
      test: this.payments.test,
      intentId: null,
      recipient: "",
      memo: "",
      payUntil: now + GOLD_PAY_MS,
      expiresAt: now + GOLD_PAY_MS,
      state: "open",
      createdAt: now,
      paidAt: null,
      startedAt: null,
      endedAt: null,
      msLeft: 0,
      onPlaza: false,
      minedLuna: "0",
      minedBlocks: 0,
      visitors: [],
      extra: [],
    };
    this.results.delete(donor);
    this.store.save(g);
    this.open.set(g.id, g);
    void this.requestPayment(address, g);
  }

  private async requestPayment(address: string, g: GoldGift): Promise<void> {
    const r = await this.payments.open(g).catch((e: unknown) => ({ error: String(e) }));
    if ("error" in r) {
      console.error("[gold-room] payment request", r.error);
      this.end(g);
      return this.warn(address, "payFailed");
    }
    Object.assign(g, r);
    this.store.save(g);
    this.tellGift(g.donor);
  }

  private end(g: GoldGift): void {
    g.state = "ended";
    this.open.delete(g.id);
    this.store.save(g);
  }

  private async checkPayment(g: GoldGift): Promise<void> {
    if (!g.intentId || this.checking.has(g.id)) return;
    this.checking.add(g.id);
    try {
      const status = await this.payments.status(g);
      if (g.state !== "open" && g.state !== "ended") return;
      if (status === "paid") return this.paid(g);
      if (g.state === "open" && (status === "failed" || Date.now() > g.expiresAt + PAYMENT_GRACE_MS)) {
        const shown = g.payUntil > 0;
        this.end(g);
        if (shown) this.tellGift(g.donor);
      }
    } catch (e) {
      console.error("[gold-room] payment check", e);
    } finally {
      this.checking.delete(g.id);
    }
  }

  /** Paid on chain. It always goes ahead: nothing was set aside that could have gone to someone else. */
  private paid(g: GoldGift): void {
    this.open.delete(g.id);
    g.state = "queued";
    g.paidAt = Date.now();
    this.queue.push(g);
    this.store.save(g);
    this.payments.delivered(g);
    if (!this.current) this.next();
    this.tellGift(g.donor);
  }

  // ------------------------------------------------------------------ the event itself

  /** Paid order, but not the same Space twice in a row while somebody else is waiting. Subs come after all of them. */
  private next(): void {
    if (this.current || this.queue.length === 0 || !this.host.open()) return;
    const paid = this.queue.filter((g) => !isSub(g));
    const pick = paid.find((g) => spaceKey(g) !== this.lastSpace) ?? paid[0];
    if (!pick) return void this.checkFunds(this.queue[0]!);
    this.start(pick);
  }

  /** A sub starts only when the payout wallet can cover it on top of what it owes already. */
  private async checkFunds(g: GoldGift): Promise<void> {
    if (g.test) return this.start(g);
    const now = Date.now();
    if (this.checkingFunds || now < this.nextFundsCheckAt) return;
    this.nextFundsCheckAt = now + GOLD_SUB_FUNDS_CHECK_MS;
    this.checkingFunds = true;
    let covered = false;
    try {
      covered = (await this.host.freeLuna()) >= BigInt(g.amountLuna);
    } catch (e) {
      console.error("[gold-room] payout wallet balance", e);
    } finally {
      this.checkingFunds = false;
    }
    // Things may have moved on while we asked. A paid room goes first.
    if (this.current || !this.host.open() || this.queue[0] !== g || this.queue.some((o) => !isSub(o))) return;
    if (covered) return this.start(g);
    if (!g.waitsForFundsSince) {
      g.waitsForFundsSince = now;
      this.store.save(g);
      this.host.tellAdmins(`Gold room for the sub of ${g.by}: the payout wallet is too low, or its balance cannot be read. It waits up to an hour for a top-up.`);
    } else if (now - g.waitsForFundsSince > GOLD_SUB_FUNDS_WAIT_MS) {
      this.queue.shift();
      this.end(g);
      this.host.tellAdmins(`Gold room for the sub of ${g.by} was skipped: the payout wallet was not topped up in time.`);
    }
  }

  private start(g: GoldGift): void {
    this.queue.splice(this.queue.indexOf(g), 1);
    g.state = "soon";
    g.msLeft = soonMsOf(g);
    this.current = g;
    this.settle(g);
    this.store.save(g);
    this.tellAll();
    this.tellGift(g.donor);
  }

  /** Decide where it will be: the Space, or the public middle if that is no longer possible. */
  private settle(g: GoldGift): void {
    this.spotsCache.delete(spaceKey(g));
    const space = this.find(g);
    if (!g.onPlaza && (!space || this.refusal(space))) {
      g.onPlaza = true;
      this.place = this.plazaOf(g.roomId);
    } else this.place = space;
    if (this.place) g.roomId = this.place.roomId;
  }

  private begin(g: GoldGift): void {
    this.settle(g);
    const p = this.place;
    if (!p) return;
    const map = this.host.map(p.roomId);
    const spots: Spots = findSpots(p.parts, map);
    const taken = new Set(this.host.playersIn(p.roomId, p.parts).map((o) => `${o.x},${o.z}`));
    // The owner's own blocks first, then their floor tiles, and temporary blocks only for the rest.
    const paving = shuffled(spots.paving.filter((k) => !taken.has(k.split(",", 2).join(",")))).slice(
      0,
      Math.max(0, GOLD_GOOD_SPOTS - spots.blocks.length)
    );
    this.raised = new Set(paving);
    const missing = Math.max(0, GOLD_GOOD_SPOTS - spots.blocks.length - paving.length);
    const extra = shuffled(spots.free.filter((t) => !taken.has(`${t.x},${t.z}`))).slice(0, missing).map((t) => `${t.x},${t.z},0`);
    if (g.state !== "gold") {
      g.state = "gold";
      g.startedAt = Date.now();
      g.msLeft = g.minutes * 60_000;
      this.walletOfIp.clear();
    }
    // Written down first, so that a crash can never leave them standing.
    this.store.addTemporary(p.roomId, extra);
    g.extra = extra;
    this.store.save(g);
    if (extra.length > 0) this.host.putExtra(p.roomId, extra.map((k) => [k, extraBlock()]));
    this.pool = [...spots.blocks, ...paving, ...extra];
    this.wave = -1;
    this.redrawAll(p);
    this.light();
    this.tellGift(g.donor);
  }

  /** The next wave. What the last one left over goes dark. */
  private light(): void {
    const g = this.current!;
    const total = g.minutes * 60_000;
    const wave = Math.floor((total - g.msLeft) / waveMsOf(g));
    if (wave === this.wave) return;
    this.wave = wave;
    this.minedInWave.clear();
    const before = [...this.lit];
    this.lit.clear();
    const blocks = this.host.map(this.place!.roomId).blocks;
    const pool = this.pool.filter((k) => blocks.has(k));
    // Prefer blocks that were not lit just now, so standing still does not pay.
    const fresh = pool.filter((k) => !before.includes(k));
    const order = [...shuffled(fresh), ...shuffled(pool.filter((k) => before.includes(k)))];
    const n = Math.min(GOLD_BLOCKS_PER_WAVE, blocksOf(g) - g.minedBlocks);
    for (const k of order.slice(0, n)) this.lit.add(k);
    this.host.redraw(this.place!.roomId, [...new Set([...before.filter((k) => blocks.has(k)), ...this.lit])]);
    this.tellAll();
  }

  /** Put the place back as it was. */
  private undress(): void {
    const g = this.current!;
    const p = this.place;
    this.lit.clear();
    this.pool = [];
    this.raised.clear();
    this.wave = -1;
    this.minedInWave.clear();
    this.place = null;
    if (!p) return;
    if (g.extra.length > 0) this.host.removeExtra(p.roomId, g.extra);
    g.extra = [];
    this.redrawAll(p);
  }

  private finish(): void {
    const g = this.current!;
    this.lastSpace = spaceKey(g);
    this.undress();
    g.state = "done";
    g.msLeft = 0;
    g.endedAt = Date.now();
    this.store.save(g);
    this.current = null;
    if (g.donor) this.results.set(g.donor, g);
    if (this.queue.length > 0) this.next();
    if (!this.current) this.tellAll();
    this.tellGift(g.donor);
  }

  tick(now: number): void {
    const dt = now - this.lastTick;
    if (dt < STEP_MS) return;
    this.lastTick = now;
    this.tickPayments(now);
    if (this.newSub && now > this.newSub.until) {
      this.newSub = null;
      this.tellAll();
    }
    if (!this.host.open()) return;
    const g = this.current;
    if (!g) return this.next();
    // After a restart: pick up where it stopped.
    if (!this.place) {
      if (g.state === "gold") this.begin(g);
      else this.settle(g);
      if (!this.place) return;
      this.tellAll();
    }
    g.msLeft -= Math.min(dt, 5_000);
    if (g.state === "soon") {
      if (g.msLeft <= 0) this.begin(g);
    } else if (g.msLeft <= 0) return this.finish();
    else {
      this.light();
      for (const p of this.host.playersIn(this.place.roomId, this.place.parts)) {
        const who = compact(p.address);
        if (who === g.donor || isGoldExcluded(who) || g.visitors.includes(who)) continue;
        g.visitors.push(who);
        this.dirty = true;
      }
    }
    if (now < this.nextSaveAt) return;
    this.nextSaveAt = now + SAVE_MS;
    this.store.save(g);
    if (this.dirty) {
      this.tellAll();
      this.tellGift(g.donor);
    }
  }

  private tickPayments(now: number): void {
    for (const g of this.open.values()) {
      if (!g.payUntil || now < g.payUntil) continue;
      g.payUntil = 0;
      this.store.save(g);
      this.tellGift(g.donor);
    }
    if (now < this.nextPaymentCheckAt) return;
    this.nextPaymentCheckAt = now + (this.payments.test ? 500 : PAYMENT_CHECK_MS);
    for (const g of this.open.values()) void this.checkPayment(g);
  }

  // ------------------------------------------------------------------ Twitch subs

  subSettings(): GoldSubSettings {
    const saved = this.store.setting("subs");
    return { ...GOLD_SUB_DEFAULTS, ...(saved ? (JSON.parse(saved) as Partial<GoldSubSettings>) : {}) };
  }

  /** Null when these cannot be. */
  setSubSettings(raw: { on?: unknown; usd?: unknown; dailyUsd?: unknown }): GoldSubSettings | null {
    const usd = Math.round(Number(raw.usd) * 100) / 100;
    const dailyUsd = Math.round(Number(raw.dailyUsd) * 100) / 100;
    if (!(usd >= 0.01 && usd <= GOLD_SUB_USD_MAX && dailyUsd >= usd && dailyUsd <= GOLD_SUB_DAILY_USD_MAX)) return null;
    const next = { on: raw.on === true, usd, dailyUsd };
    this.store.setSetting("subs", JSON.stringify(next));
    return next;
  }

  /** Where a sub turns gold: the Space the Resident owns (its Stream Room, or else its largest), if it can be used, or the public middle. */
  private subPlace(): GoldSpace | null {
    const wallet = residentWallet();
    const size = (s: GoldSpace): number => s.parts.reduce((n, p) => n + (p.maxX - p.minX + 1) * (p.maxZ - p.minZ + 1), 0);
    const own = this.host.spaces().filter((s) => compact(s.owner) === wallet && !this.refusal(s));
    const named = own.find((s) => /^stream room$/i.test(s.name));
    return named ?? own.sort((a, b) => size(b) - size(a))[0] ?? this.plazaOf("");
  }

  /** Somebody subscribed on Twitch: gold in the Resident's Space, from the house. `key` makes a repeat harmless. */
  sub(key: string, name: string): GoldSubResult {
    const now = Date.now();
    const known = this.store.byIntent(key);
    if (known) return { ok: true, id: known.id, startsInMs: this.waitBefore(known), duplicate: true };
    const { on, usd, dailyUsd } = this.subSettings();
    const place = this.subPlace();
    if (!on || this.mode() === "off" || !this.host.open() || !place) return { ok: false, error: "off" };
    const by = this.subName(name);
    if (this.newSub?.key !== key) {
      this.newSub = { key, by, until: now + GOLD_SUB_THANKS_MS };
      this.tellAll();
    }
    if (this.store.subUsdSince(startOfDay(now)) + usd > dailyUsd + 1e-9) return { ok: false, error: "daily_limit" };
    const rate = this.host.usdRate();
    if (!rate) return { ok: false, error: "no_price" };
    const g: GoldGift = {
      id: randomUUID(),
      donor: "",
      by,
      roomId: place.roomId,
      zoneId: place.zoneId,
      anchor: { x: place.parts[0]!.minX, z: place.parts[0]!.minZ },
      minutes: GOLD_SUB_MINUTES,
      amountLuna: String(Math.round((usd / rate) * LUNA_PER_NIM)),
      test: this.payments.test,
      intentId: key,
      recipient: "",
      memo: "",
      payUntil: 0,
      expiresAt: 0,
      state: "queued",
      createdAt: now,
      paidAt: now,
      startedAt: null,
      endedAt: null,
      msLeft: 0,
      subUsd: usd,
      onPlaza: place.zoneId === 0,
      minedLuna: "0",
      minedBlocks: 0,
      visitors: [],
      extra: [],
    };
    this.queue.push(g);
    this.store.save(g);
    if (!this.current) this.next();
    return { ok: true, id: g.id, startsInMs: this.waitBefore(g) };
  }

  /** Twitch names go up to 25 letters, and Twitch let them through, but the banner still shows no links. */
  private subName(raw: string): string {
    const clean = cleanName(raw).slice(0, 25);
    const name = looksLikeLink(clean) ? "" : censorChat(clean).censored;
    return !name || isEmptyAfterCensor(name) ? "a subscriber" : name;
  }

  // ------------------------------------------------------------------ admins and integrations

  setMode(mode: GoldRoomMode): void {
    this.store.setSetting("mode", mode);
    this.tellAll();
  }

  /** Out of this Space at once, with the gold that is left. False when there is nothing to move. */
  moveToPlaza(): boolean {
    const g = this.current;
    if (!g || g.onPlaza) return false;
    this.undress();
    g.onPlaza = true;
    if (g.state === "gold") this.begin(g);
    else this.settle(g);
    this.store.save(g);
    this.tellAll();
    this.tellGift(g.donor);
    return true;
  }

  setBlocked(roomId: string, zoneId: number, on: boolean): void {
    const k = spaceKey({ roomId, zoneId });
    if (on) this.blocked.add(k);
    else this.blocked.delete(k);
    this.store.setBlocked(roomId, zoneId, on);
    if (on && this.place && spaceKey(this.place) === k) this.moveToPlaza();
  }

  private adminGift(g: GoldGift): GoldAdminGift {
    const s = this.find(g);
    return {
      id: g.id,
      state: g.state,
      donor: g.donor,
      by: g.by,
      where: g.onPlaza ? "Public middle" : s ? s.name || s.ownerName : "(gone)",
      roomId: g.roomId,
      zoneId: s?.zoneId ?? g.zoneId,
      minutes: g.minutes,
      amountLuna: g.amountLuna,
      minedLuna: g.minedLuna,
      players: g.visitors.length,
      msLeft: Math.max(0, Math.round(g.msLeft)),
      paidAt: g.paidAt,
      test: g.test,
      subUsd: g.subUsd,
      waitsForFunds: g.state === "queued" && Boolean(g.waitsForFundsSince),
    };
  }

  adminView(): GoldAdminView {
    return {
      mode: this.mode(),
      subs: { ...this.subSettings(), todayUsd: this.store.subUsdSince(startOfDay(Date.now())) },
      testPayments: this.payments.test,
      priceKnown: this.host.usdRate() !== null,
      current: this.current && this.adminGift(this.current),
      queue: this.queue.map((g) => this.adminGift(g)),
      latest: this.store.finished(20).map((g) => this.adminGift(g)),
      leftoverLuna: this.store.leftoverLuna(),
      blocked: this.store.blocked(),
    };
  }

  /** For the Resident and the stream: where to be, and what is going on there. */
  publicView(): Omit<GoldNowWire, "mined"> | null {
    const now = this.mode() === "admin" ? null : this.nowWire("");
    if (!now) return null;
    const { mined: _mined, ...rest } = now;
    return rest;
  }

  close(): void {
    if (this.isGold()) {
      const g = this.current!;
      const p = this.place!;
      if (g.extra.length > 0) this.host.removeExtra(p.roomId, g.extra);
      g.extra = [];
      this.store.save(g);
    }
    this.store.close();
  }
}

function extraBlock(): TerrainProps {
  return {
    passable: false,
    half: true,
    quarter: false,
    hex: false,
    pyramid: false,
    sphere: false,
    ramp: false,
    rampDir: 0,
    colorRgb: GOLD_DIM_RGB,
  } as TerrainProps;
}
