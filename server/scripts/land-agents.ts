/**
 * Fills the Land map with automated players, to see it as a busy server.
 *
 *   npm run land:agents -w server -- --api http://127.0.0.1:4183 --count 12
 *
 * Every agent is an ordinary client with its own wallet: it logs in, makes a private room and
 * builds in it, buys land, places a copy of the room there, then wanders and visits, going home now and
 * then to change something (its copy on the land stays as it was). A few build straight on their land and buy up
 * the odd gaps between other zones, and one keeps trying what the rules forbid. Run again with the
 * same count to resume the same players. Admin > Bots in the game sends some of them away and back.
 * Dev servers only: it needs DEV_AUTH_BYPASS=1 and test payments. Ctrl+C stops it; the land stays.
 */
import { createHash } from "node:crypto";
import WebSocket from "ws";
import { aimLand, REACH_ANYWHERE, type LandSpot } from "../../client/src/land/placement.js";
import type { LandRoomChoice, LandServerMsg, LandZoneWire } from "../../client/src/land/types.js";
import { LandGrid, partsTiles, rectFrom, rectDepth, rectWidth, type LandRect, type LandTile } from "../../client/src/land/rules.js";
import { TERMS_PRIVACY_DOCS_VERSION } from "../src/termsPrivacyVersion.js";

const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? (process.argv[i + 1] ?? fallback) : fallback;
};
const API = arg("api", "http://127.0.0.1:3001").replace(/\/$/, "");
const COUNT = Math.max(1, Number(arg("count", "12")) || 12);

const { hostname } = new URL(API);
if (!["127.0.0.1", "localhost", "[::1]"].includes(hostname)) {
  console.error("land-agents only runs against a server on this machine.");
  process.exit(1);
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const int = (lo: number, hi: number): number => lo + Math.floor(Math.random() * (hi - lo + 1));
const pick = <T>(list: readonly T[]): T => list[int(0, list.length - 1)]!;

/** A well-formed wallet address that nobody holds the key to, the same on every run. */
function agentWallet(n: number): string {
  const alphabet = "0123456789ABCDEFGHJKLMNPQRSTUVXY";
  let bits = "";
  for (const b of createHash("sha256").update(`land-agent-${n}`).digest().subarray(0, 20)) bits += b.toString(2).padStart(8, "0");
  let body = "";
  for (let i = 0; i < 160; i += 5) body += alphabet[parseInt(bits.slice(i, i + 5), 2)];
  const digits = [...`${body}NQ00`].map((c) => (/\d/.test(c) ? c : String(c.charCodeAt(0) - 55))).join("");
  let rest = 0;
  for (const d of digits) rest = (rest * 10 + Number(d)) % 97;
  return `NQ${String(98 - rest).padStart(2, "0")}${body}`;
}

// ------------------------------------------------------------------ what they build

type Piece = { x: number; z: number; colorRgb: number; shape?: "half" | "quarter" | "hex" | "pyramid" | "sphere" };
type Paint = { x: number; z: number; colorRgb: number; brushSize?: 2 };
type Plan = { name: string; side: number; paint: Paint[]; blocks: Piece[] };

/** Room tiles run 0..side-1 here; the middle stays free for the builder to stand on. */
const PLANS: Array<() => Plan> = [
  () => {
    const p: Plan = { name: "Garden", side: 13, paint: [], blocks: [] };
    for (let x = 0; x < 12; x += 2) for (let z = 0; z < 12; z += 2) p.paint.push({ x, z, colorRgb: 0x4e8a3e, brushSize: 2 });
    for (const [x, z] of [[8, 8], [8, 10], [10, 8], [10, 10]] as const) p.paint.push({ x, z, colorRgb: 0x3aa0d8, brushSize: 2 });
    for (let i = 0; i < 13; i++) {
      if (i < 5 || i > 7) p.blocks.push({ x: i, z: 0, colorRgb: 0x2f6b2f, shape: "half" }, { x: 0, z: i, colorRgb: 0x2f6b2f, shape: "half" });
    }
    for (const [x, z] of [[2, 3], [4, 9], [9, 3], [2, 11], [11, 5]] as const) {
      p.blocks.push({ x, z, colorRgb: 0x7a5230 }, { x, z, colorRgb: 0x3f9b46, shape: "sphere" });
    }
    for (const [x, z] of [[5, 2], [7, 3], [3, 6], [6, 10]] as const) p.blocks.push({ x, z, colorRgb: pick([0xff6fae, 0xffd24a, 0xb48cff]), shape: "quarter" });
    return p;
  },
  () => {
    const p: Plan = { name: "Castle", side: 13, paint: [], blocks: [] };
    for (let x = 2; x < 11; x += 2) for (let z = 2; z < 11; z += 2) p.paint.push({ x, z, colorRgb: (x + z) % 4 ? 0x8a8f9c : 0x9aa0ad, brushSize: 2 });
    for (const [x, z] of [[1, 1], [11, 1], [1, 11], [11, 11]] as const) {
      p.blocks.push({ x, z, colorRgb: 0x7d8494 }, { x, z, colorRgb: 0x7d8494 }, { x, z, colorRgb: 0xb33a3a, shape: "pyramid" });
    }
    for (let i = 2; i < 11; i++) {
      const shape = i % 2 ? undefined : "half";
      p.blocks.push({ x: i, z: 1, colorRgb: 0x9299a8, shape }, { x: 1, z: i, colorRgb: 0x9299a8, shape });
      if (Math.abs(i - 6) > 1) p.blocks.push({ x: i, z: 11, colorRgb: 0x9299a8, shape }, { x: 11, z: i, colorRgb: 0x9299a8, shape });
    }
    p.blocks.push({ x: 6, z: 3, colorRgb: 0xe9b213, shape: "half" });
    return p;
  },
  () => {
    const p: Plan = { name: "Stage", side: 12, paint: [], blocks: [] };
    const neon = [0xff3d8b, 0x7a3dff, 0x21bca5, 0xffd24a];
    for (let x = 0; x < 12; x += 2) for (let z = 4; z < 12; z += 2) p.paint.push({ x, z, colorRgb: neon[(x / 2 + z / 2) % 4]!, brushSize: 2 });
    for (let x = 1; x < 11; x++) for (let z = 0; z < 3; z++) p.blocks.push({ x, z, colorRgb: 0x2b2f45, shape: "quarter" });
    for (const x of [0, 11]) p.blocks.push({ x, z: 0, colorRgb: 0x14172a }, { x, z: 0, colorRgb: 0x14172a }, { x, z: 0, colorRgb: 0xff3d8b, shape: "sphere" });
    return p;
  },
  () => {
    const p: Plan = { name: "Heart", side: 14, paint: [], blocks: [] };
    const art = ["..XX...XX..", ".XXXX.XXXX.", "XXXXXXXXXXX", "XXXXXXXXXXX", ".XXXXXXXXX.", "..XXXXXXX..", "...XXXXX...", "....XXX....", ".....X....."];
    art.forEach((line, z) => [...line].forEach((c, x) => c === "X" && p.paint.push({ x: x + 1, z: z + 2, colorRgb: 0xe0435c })));
    for (let i = 0; i < 14; i += 2) p.blocks.push({ x: i, z: 0, colorRgb: 0xffffff, shape: "hex" }, { x: 0, z: i, colorRgb: 0xffffff, shape: "hex" });
    return p;
  },
  () => {
    const p: Plan = { name: "Market", side: 13, paint: [], blocks: [] };
    for (let x = 0; x < 12; x += 2) for (let z = 0; z < 12; z += 2) p.paint.push({ x, z, colorRgb: 0xb08a5a, brushSize: 2 });
    const cloth = [0xd94432, 0x0582ca, 0xe9b213, 0x21bca5];
    [[2, 2], [9, 2], [2, 9], [9, 9]].forEach(([x, z], i) => {
      for (const dx of [0, 1]) {
        p.blocks.push({ x: x! + dx, z: z!, colorRgb: 0x6b4a2b, shape: "half" });
        p.blocks.push({ x: x! + dx, z: z! - 1, colorRgb: 0x6b4a2b }, { x: x! + dx, z: z! - 1, colorRgb: cloth[i]!, shape: "half" });
      }
    });
    return p;
  },
  () => {
    const p: Plan = { name: "Big plaza", side: 20, paint: [], blocks: [] };
    for (let i = 0; i < 20; i += 2) for (const e of [4, 14]) p.paint.push({ x: i, z: e, colorRgb: 0xd9c9a3, brushSize: 2 }, { x: e, z: i, colorRgb: 0xd9c9a3, brushSize: 2 });
    for (let i = 1; i < 20; i += 3) {
      for (const [x, z] of [[i, 1], [1, i], [i, 18], [18, i]] as const) p.blocks.push({ x, z, colorRgb: 0xe8e2d0 }, { x, z, colorRgb: 0x4e8a3e, shape: "sphere" });
    }
    for (let x = 8; x < 12; x++) for (let z = 8; z < 12; z++) if (x === 8 || x === 11 || z === 8 || z === 11) p.blocks.push({ x, z, colorRgb: 0x3aa0d8, shape: "half" });
    return p;
  },
];

const LINES = [
  "Nice space!", "Who built this?", "Mine is over there", "Come visit my land", "Love the colours",
  "How did you make that?", "Going home to build a bit", "This path goes all the way round", "gm",
];

// ------------------------------------------------------------------ an agent

type Bounds = { minX: number; minZ: number; maxX: number; maxZ: number };
type Welcome = { type: "welcome"; roomId: string; roomBounds: Bounds; self: { x: number; z: number } };
type AnyMsg = { type: string } & Record<string, unknown>;

const SPACE_NAMES = ["Gaming room", "Tea garden", "Sculpture park", "Night market", "Reading corner", "Skate spot"];
const totals = { rooms: 0, blocks: 0, zones: 0, gaps: 0, joined: 0, tiles: 0, placed: 0, homeEdits: 0, forbiddenTried: 0, refused: 0 };

/** The two tiles of public path around a zone, near enough for choosing where to stand. */
function outside(zone: LandZoneWire, grid: LandGrid): LandTile[] {
  const p = pick(zone.parts);
  return partsTiles([rectFrom(p.minX - 2, p.minZ - 2, rectWidth(p) + 4, rectDepth(p) + 4)]).filter((t) => grid.isPath(t.x, t.z));
}

class Agent {
  readonly wallet: string;
  private ws!: WebSocket;
  room = "";
  private bounds: Bounds = { minX: 0, minZ: 0, maxX: 0, maxZ: 0 };
  private at = { x: 0, z: 0 };
  readonly zones = new Map<number, LandZoneWire>();
  grid = new LandGrid();
  private held: LandRect[] = [];
  private priceLuna = 0;
  rooms: LandRoomChoice[] = [];
  /** Block keys on the Land map, as this client sees them. */
  readonly landBlocks = new Set<string>();
  lastNotice = "";
  /** The space whose chat is open to it, or 0. */
  private chatZone = 0;
  /** Asked to go while at home: goes once its work there is done. */
  private leaving = false;
  private waiters: Array<{ type: string; done: (m: AnyMsg) => void }> = [];

  constructor(
    readonly n: number,
    readonly name: string
  ) {
    this.wallet = agentWallet(n);
  }

  log(text: string): void {
    console.log(`[${this.name}] ${text}`);
  }

  async start(): Promise<void> {
    const post = async (path: string, body: unknown, method = "POST", token = ""): Promise<Record<string, unknown>> => {
      const res = await fetch(`${API}${path}`, {
        method,
        headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify(body),
      });
      const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok && method === "POST") throw new Error(`${path}: ${res.status} ${JSON.stringify(json)}`);
      return json;
    };
    const { nonce } = (await (await fetch(`${API}/api/auth/nonce`)).json()) as { nonce: string };
    const { token } = await post("/api/auth/verify", {
      nonce,
      message: `Login:v1:${nonce}`,
      signer: this.wallet,
      signerPublicKey: "dev",
      signature: "dev",
      acceptedTermsPrivacyVersion: TERMS_PRIVACY_DOCS_VERSION,
    });
    await post("/api/player-profile/username", { username: this.name }, "PUT", String(token));
    this.ws = new WebSocket(`${API.replace(/^http/, "ws")}/ws?room=land`, [
      `login.${token}`,
      "nspace",
    ]);
    this.ws.on("message", (raw) => this.onMessage(JSON.parse(String(raw)) as AnyMsg));
    const state = this.next("landState");
    await new Promise<void>((ok, fail) => {
      this.ws.once("open", () => ok());
      this.ws.once("error", fail);
    });
    await state;
  }

  get open(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  stop(): void {
    this.ws?.close();
  }

  /** Off the map at once, but not in the middle of a build at home, which would leave bits behind. */
  dismiss(leave: boolean): void {
    this.leaving = leave;
    if (leave && this.open && this.room === "land") this.stop();
  }

  private onMessage(m: AnyMsg): void {
    if (m.type === "welcome") {
      const w = m as unknown as Welcome;
      this.room = w.roomId;
      this.bounds = w.roomBounds;
      this.at = { x: Math.round(w.self.x), z: Math.round(w.self.z) };
      if (this.room === "land") {
        this.landBlocks.clear();
        this.addBlocks((m.obstacles ?? []) as Array<Record<string, number>>);
      }
    } else if (m.type === "obstaclesDelta" && m.roomId === "land") {
      for (const k of m.remove as string[]) this.landBlocks.delete(k.split(",").slice(0, 2).join());
      this.addBlocks(m.add as Array<Record<string, number>>);
    } else if (m.type.startsWith("land")) {
      const l = m as unknown as LandServerMsg;
      if (l.type === "landState") {
        this.zones.clear();
        this.grid = new LandGrid();
        this.held = [];
        this.priceLuna = l.price.luna;
        for (const z of l.zones) this.addZone(z);
        this.setHeld(l.held);
        this.rooms = l.rooms;
      } else if (l.type === "landPrice") this.priceLuna = l.price.luna;
      else if (l.type === "landZone") {
        for (const id of l.replaces ?? []) this.zones.delete(id);
        this.addZone(l.zone);
      }
      else if (l.type === "landHeld") this.setHeld(l.held);
      else if (l.type === "landRooms") this.rooms = l.rooms;
      else if (l.type === "landChat") this.chatZone = l.zoneId;
      else if (l.type === "landNotice") this.lastNotice = l.key;
    }
    const due = this.waiters.filter((w) => w.type === m.type);
    this.waiters = this.waiters.filter((w) => w.type !== m.type);
    for (const w of due) w.done(m);
  }

  private addZone(z: LandZoneWire): void {
    this.zones.set(z.id, z);
    this.grid.own(partsTiles(z.parts), z.id);
  }

  private setHeld(held: LandRect[]): void {
    this.grid.release(partsTiles(this.held));
    this.held = held;
    this.grid.hold(partsTiles(held));
  }

  private addBlocks(tiles: Array<Record<string, number>>): void {
    for (const t of tiles) this.landBlocks.add(`${t.x},${t.z}`);
  }

  private next(type: string, ms = 10_000): Promise<AnyMsg> {
    return new Promise((done, fail) => {
      const timer = setTimeout(() => fail(new Error(`no ${type} (last notice: ${this.lastNotice || "none"})`)), ms);
      this.waiters.push({ type, done: (m) => (clearTimeout(timer), done(m)) });
    });
  }

  send(msg: Record<string, unknown>): void {
    if (this.open) this.ws.send(JSON.stringify(msg));
  }

  mine(): LandZoneWire[] {
    return [...this.zones.values()].filter((z) => z.owner === this.wallet);
  }

  async goLand(): Promise<void> {
    if (this.room === "land") return;
    if (this.leaving) throw new Error("sent away by an admin");
    const s = this.next("landState");
    this.send({ type: "joinRoom", roomId: "land" });
    await s;
  }

  async goRoom(id: string): Promise<void> {
    if (this.room === id) return;
    const w = this.next("welcome");
    this.send({ type: "joinRoom", roomId: id });
    await w;
  }

  /** Walk there at the game's pace. Long walks go as far as the pathfinder allows. */
  async walk(x: number, z: number): Promise<void> {
    this.send({ type: "moveTo", x, z });
    const far = Math.abs(x - this.at.x) + Math.abs(z - this.at.z);
    this.at = { x, z };
    await sleep(Math.min(12_000, 300 + (far / 5) * 1000));
  }

  async makeRoom(): Promise<string> {
    const plan = PLANS[this.n % PLANS.length]!();
    const w = this.next("welcome");
    this.send({ type: "createRoom", widthTiles: plan.side, heightTiles: plan.side, displayName: `${this.name} ${plan.name}`.slice(0, 24), isPublic: false });
    await w;
    totals.rooms++;
    this.log(`made a private ${plan.side}x${plan.side} room and is building "${plan.name}"`);
    await this.build(plan, this.bounds.minX, this.bounds.minZ, plan.side);
    return this.room;
  }

  /** Build reach is 9 tiles, so big plans are done in four quarters. */
  async build(plan: Plan, ox: number, oz: number, side: number): Promise<void> {
    const big = side > 14;
    const mid = Math.floor(side / 2);
    const stands = big ? [[5, 5], [side - 6, 5], [side - 6, side - 6], [5, side - 6]] : [[mid, mid]];
    const quarter = (p: { x: number; z: number }): number =>
      big ? (p.z < mid ? (p.x < mid ? 0 : 1) : p.x < mid ? 3 : 2) : 0;
    for (let i = 0; i < stands.length; i++) {
      const [sx, sz] = stands[i]!;
      await this.walk(ox + sx!, oz + sz!);
      for (const p of plan.paint.filter((q) => quarter(q) === i)) {
        this.send({ type: "placeExtraFloor", ...p, x: ox + p.x, z: oz + p.z });
        await sleep(215);
      }
      for (const { shape, ...b } of plan.blocks.filter((q) => quarter(q) === i)) {
        if (b.x === sx && b.z === sz) continue;
        this.send({ type: "placeBlock", ...b, x: ox + b.x, z: oz + b.z, ...(shape ? { [shape]: true } : {}) });
        totals.blocks++;
        await sleep(215);
      }
    }
  }

  private nim(spot: LandSpot): number {
    return (spot.tiles.length * this.priceLuna) / 100_000;
  }

  /** Reserve what this selection gets and pay for it. */
  private async buy({ area, tiles, growId, joins }: LandSpot): Promise<boolean> {
    this.lastNotice = "";
    const order = this.next("landOrder", 4000).catch(() => null);
    this.send({ type: "landBuy", minX: area.minX, minZ: area.minZ, w: rectWidth(area), h: rectDepth(area), tiles: tiles.length, priceLuna: this.priceLuna, ...(growId ? { zoneId: growId, joins: joins.length } : {}) });
    const m = (await order) as { order: { test: boolean } | null } | null;
    if (!m?.order) return false;
    if (!m.order.test) throw new Error("this server takes real payments");
    // A moment to look at the price, so the reservation can be seen on the map.
    await sleep(int(500, 5000));
    this.send({ type: "landPayTest" });
    for (let i = 0; i < 40; i++) {
      await sleep(200);
      const { x, z } = tiles[0]!;
      if (this.zones.get(this.grid.zoneAt(x, z))?.owner !== this.wallet) continue;
      totals.tiles += tiles.length;
      return true;
    }
    return false;
  }

  /** Buy the free spot nearest the plaza. Others may beat us to it, so try again. */
  async claim(w: number, h: number): Promise<LandZoneWire> {
    for (let tries = 0; tries < 8; tries++) {
      const at = { x: int(-30, 30), z: int(-30, 30) };
      const spot = aimLand(this.grid, { at, w, h, extend: null, whole: true, reach: REACH_ANYWHERE });
      if (!spot.problem && (await this.buy(spot))) {
        totals.zones++;
        this.log(`bought ${w}x${h} for ${this.nim(spot)} NIM`);
        return this.mine().at(-1)!;
      }
      await sleep(500);
    }
    throw new Error(`could not buy land: ${this.lastNotice}`);
  }

  /** Point a big selection at a crowded spot and take whatever is left between the zones. */
  async buyGap(): Promise<void> {
    for (let tries = 0; tries < 60; tries++) {
      const near = pick(outside(pick([...this.zones.values()]), this.grid));
      if (!near) continue;
      const spot = aimLand(this.grid, { at: near, w: 25, h: 25, extend: null, whole: false, reach: 0 });
      if (spot.problem || spot.tiles.length > 220 || spot.tiles.length < 6) continue;
      if (!(await this.buy(spot))) return;
      totals.gaps++;
      this.log(`bought the ${spot.tiles.length} free tiles left in a 25x25 selection for ${this.nim(spot)} NIM`);
      const first = spot.tiles[Math.floor(spot.tiles.length / 2)]!;
      const door = this.grid.nearestPublic(first);
      await this.walk(door.x, door.z);
      const colorRgb = pick([0x4e8a3e, 0xe9b213, 0xb48cff, 0xff6fae]);
      const close = spot.tiles.filter((t) => Math.hypot(t.x - door.x, t.z - door.z) < 8 && (t.x + t.z) % 3 === 0);
      for (const t of close.slice(0, 24)) {
        this.send({ type: "placeBlock", ...t, colorRgb, sphere: true });
        totals.blocks++;
        await sleep(215);
      }
      return;
    }
  }

  /** Add a strip to one side of an own zone. */
  async extend(): Promise<void> {
    const zone = pick(this.mine());
    if (!zone) return;
    const p = pick(zone.parts);
    const at = pick([
      { x: p.maxX + 2, z: p.maxZ - 3 },
      { x: p.minX - 2, z: p.minZ + 3 },
      { x: p.minX + 3, z: p.maxZ + 2 },
      { x: p.maxX - 3, z: p.minZ - 2 },
    ]);
    const spot = aimLand(this.grid, { at, w: 9, h: 9, extend: this.mine(), whole: false, reach: 0 });
    if (!spot.problem && (await this.buy(spot))) {
      if (spot.joins.length > 0) totals.joined += spot.joins.length;
      this.log(`extended a zone by ${spot.tiles.length} tiles${spot.joins.length > 0 ? " and joined two of its zones" : ""}`);
    }
  }

  /** Get a second zone right beside the first. */
  async buyBeside(): Promise<void> {
    const p = pick(this.mine())?.parts[0];
    if (!p) return;
    const mid = { x: Math.floor((p.minX + p.maxX) / 2), z: Math.floor((p.minZ + p.maxZ) / 2) };
    const sides = [{ x: p.maxX + 7, z: mid.z }, { x: p.minX - 7, z: mid.z }, { x: mid.x, z: p.maxZ + 7 }, { x: mid.x, z: p.minZ - 7 }];
    for (const at of sides) {
      const spot = aimLand(this.grid, { at, w: 9, h: 9, extend: null, whole: false, reach: 0 });
      if (spot.problem || spot.tiles.length < 40 || !(await this.buy(spot))) continue;
      totals.zones++;
      this.log(`bought a second zone of ${spot.tiles.length} tiles beside the first`);
      return;
    }
  }

  nameZone(): void {
    const zone = this.mine().find((z) => !z.name);
    if (zone) this.send({ type: "landRename", zoneId: zone.id, name: pick(SPACE_NAMES) });
  }

  /** Buy the path between two own zones, which makes them one. */
  async join(): Promise<void> {
    const [a, b] = this.mine();
    if (!a || !b) return;
    for (const p of a.parts) {
      for (const q of b.parts) {
        const at = { x: Math.round((Math.max(p.minX, q.minX) + Math.min(p.maxX, q.maxX)) / 2), z: Math.round((Math.max(p.minZ, q.minZ) + Math.min(p.maxZ, q.maxZ)) / 2) };
        const spot = aimLand(this.grid, { at, w: 9, h: 9, extend: this.mine(), whole: false, reach: 0 });
        if (spot.problem || spot.joins.length === 0 || !(await this.buy(spot))) continue;
        totals.joined += spot.joins.length;
        this.log(`bought the ${spot.tiles.length} tiles between two of its zones: they are one now`);
        return;
      }
    }
  }

  async visitSomeone(): Promise<void> {
    const zone = pick([...this.zones.values()]);
    if (!zone) return sleep(1000);
    const tile = pick(Math.random() < 0.5 ? outside(zone, this.grid) : partsTiles(zone.parts));
    if (tile) await this.walk(tile.x, tile.z);
    await sleep(int(500, 3500));
    if (Math.random() < 0.18) this.send({ type: "chat", text: pick(LINES), landZoneId: this.chatZone });
  }

  /** Go home, add and remove a few things, come back. The copy on the land should not change. */
  async editHome(roomId: string): Promise<void> {
    await this.goRoom(roomId);
    const { minX, minZ, maxX, maxZ } = this.bounds;
    const mid = { x: Math.floor((minX + maxX) / 2), z: Math.floor((minZ + maxZ) / 2) };
    await this.walk(mid.x, mid.z);
    const colorRgb = pick([0xff6fae, 0xffd24a, 0x7a3dff, 0x21bca5, 0xff8a3d]);
    const spots = Array.from({ length: 6 }, (_, i) => ({ x: mid.x - 3 + i, z: mid.z + 2 }));
    for (const s of spots) {
      this.send({ type: "placeBlock", ...s, colorRgb, hex: true });
      totals.homeEdits++;
      await sleep(350);
    }
    await sleep(2500);
    for (const s of spots) {
      this.send({ type: "removeObstacle", ...s, y: 0 });
      totals.homeEdits++;
      await sleep(350);
    }
    await this.goLand();
  }

  async wander(roomId: string | null): Promise<void> {
    while (this.open) {
      if (Math.random() < 0.3) this.nameZone();
      for (let i = int(4, 8); i > 0 && this.open; i--) await this.visitSomeone();
      if (roomId && this.open) await this.editHome(roomId);
      if (!this.open) return;
      if (this.mine().length > 1) await this.join();
      else if (!roomId) await this.buyGap();
      else if (this.n % 4 === 1) await this.buyBeside();
      else if (Math.random() < 0.25) await this.extend();
    }
  }

  // ---------------------------------------------------------------- the three kinds

  /** Private room first, then land the size of the room. */
  async roomOwner(): Promise<void> {
    const roomId = this.rooms[0]?.id ?? (await this.makeRoom());
    if (this.mine().length === 0) {
      await this.goLand();
      const room = this.rooms.find((r) => r.id === roomId)!;
      const { x, z } = partsTiles((await this.claim(room.w, room.h)).parts)[0]!;
      await sleep(500);
      this.send({ type: "landPlaceRoom", roomId, x, z });
      totals.placed++;
      this.log("placed a copy of its room there");
    }
    await this.wander(roomId);
  }

  /** Land first, built on directly. */
  async settler(): Promise<void> {
    if (this.mine().length === 0) {
      const plan = PLANS[this.n % (PLANS.length - 1)]!();
      const zone = await this.claim(plan.side, plan.side);
      this.send({ type: "landGoTo", zoneId: zone.id });
      const [area] = zone.parts;
      this.at = { x: Math.floor((area!.minX + area!.maxX) / 2), z: area!.maxZ + 1 };
      await sleep(500);
      this.log(`is building "${plan.name}" straight on the land`);
      await this.build(plan, area!.minX, area!.minZ, plan.side);
    }
    await this.wander(null);
  }

  /** Tries to wall off paths and build on others' land, and reports if anything ever sticks. */
  async troublemaker(): Promise<void> {
    while (this.open) {
      const zone = pick([...this.zones.values()]);
      if (!zone) {
        await sleep(2000);
        continue;
      }
      if (zone.owner === this.wallet) continue;
      const target = pick(Math.random() < 0.6 ? outside(zone, this.grid) : partsTiles(zone.parts));
      if (!target) continue;
      await this.walk(target.x, target.z);
      for (const [dx, dz] of [[1, 0], [0, 1], [-1, 0], [0, -1]] as const) {
        const t = { x: target.x + dx, z: target.z + dz };
        const before = this.landBlocks.has(`${t.x},${t.z}`);
        this.lastNotice = "";
        this.send(pick([{ type: "placeBlock", ...t, colorRgb: 0 }, { type: "placeExtraFloor", ...t, colorRgb: 0 }, { type: "paintNoWalkFloor", ...t }, { type: "removeExtraFloor", ...t }]));
        totals.forbiddenTried++;
        // The answer can take a moment on a busy server.
        for (let i = 0; i < 20 && !this.lastNotice; i++) await sleep(150);
        if (!this.open) return;
        if (this.lastNotice) totals.refused++;
        else this.log(`!! no refusal at ${t.x},${t.z} within 3 s (block before: ${before}, now: ${this.landBlocks.has(`${t.x},${t.z}`)})`);
        await sleep(200);
      }
      await sleep(1500);
    }
  }
}

const NAMES = ["Marlow", "Pixie", "Oskar", "Juno", "Bramble", "Tavi", "Wren", "Koda", "Sable", "Fennel", "Quill", "Nova", "Rook", "Maple", "Ziggy", "Indigo", "Pepper", "Atlas", "Clover", "Dune", "Echo", "Fable", "Goose", "Hazel"];

/** The last seat goes to the troublemaker, whose wallet stays the same whatever the count. */
const TROUBLE = 999;
const agents = Array.from({ length: COUNT }, (_, i) =>
  i === COUNT - 1 && COUNT > 3 ? new Agent(TROUBLE, "Trouble") : new Agent(i, NAMES[i] ?? `Agent${i}`)
);

/** How many agents may play now: follows Admin > Bots down at once, and up one by one. */
let allowed = COUNT;
let playing = 0;

async function askAllowed(): Promise<void> {
  const here = agents.filter((a) => a.open && a.room === "land").length;
  try {
    const res = await fetch(`${API}/api/dev/bots`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ roomId: "land", total: COUNT, here }),
    });
    if (res.ok) allowed = ((await res.json()) as { count: number }).count;
  } catch {
    // The server is restarting: ask again in a second.
  }
  playing = Math.min(playing, allowed);
  agents.forEach((a, i) => a.dismiss(i >= allowed));
}

async function run(a: Agent, i: number): Promise<void> {
  for (;;) {
    while (i >= playing) await sleep(250);
    try {
      await a.start();
      if (a.n === TROUBLE) await a.troublemaker();
      else if (a.n % 4 === 3) await a.settler();
      else await a.roomOwner();
    } catch (e) {
      a.log(`starting over: ${e instanceof Error ? e.message : String(e)}`);
    }
    a.stop();
    await sleep(3000);
  }
}

process.on("SIGINT", () => {
  for (const a of agents) a.stop();
  console.log("Stopped. The land and rooms stay on the server.");
  process.exit(0);
});
setInterval(() => console.log(`totals ${JSON.stringify(totals)}`), 30_000);
await askAllowed();
setInterval(() => void askAllowed(), 1000);
setInterval(() => (playing = Math.min(playing + 1, allowed)), 500);
agents.forEach((a, i) => void run(a, i));
