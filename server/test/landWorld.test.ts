import assert from "node:assert/strict";
import test from "node:test";
import type { TerrainProps } from "../src/grid.js";
import { LAND_CHAT_WINDOW_MS, LAND_NAME_MAX, LAND_PATH_COLOR_RGB } from "../src/land/config.js";
import type { RoomContents, SignText } from "../src/land/roomCopy.js";
import { DEFAULT_LAND_PRICING, changePricing, currentPriceLuna } from "../src/land/pricing.js";
import type { LandPayments, LandPaymentStatus } from "../src/land/payments.js";
import { LAND_PLAZA, partsTiles, rectFrom, rectHas, type LandRect } from "../src/land/rules.js";
import { LandStore, type LandOrder } from "../src/land/store.js";
import { LandWorld, zoneFloorRgb, type LandHost, type LandOutMsg } from "../src/land/world.js";

const block = (extra: Partial<TerrainProps> = {}): TerrainProps =>
  ({ passable: false, half: false, quarter: false, hex: false, pyramid: false, sphere: false, ramp: false, rampDir: 0, colorRgb: 0xff0000, ...extra }) as TerrainProps;

type FakeRoom = { owner: string | null; public?: boolean; bounds: LandRect; placed: Map<string, TerrainProps>; signs: SignText[]; removed: Set<string> };

/** A payment service that says whatever the test wants. */
class FakePayments implements LandPayments {
  readonly test = false;
  down = false;
  readonly answers = new Map<string, LandPaymentStatus>();
  readonly opened: LandOrder[] = [];
  readonly reports: Array<{ ok: boolean; reason?: string }> = [];
  async open(o: LandOrder) {
    if (this.down) return { error: "unreachable" };
    this.opened.push(o);
    return { intentId: `i-${o.id}`, recipient: "NQSHOP", memo: `memo-${o.id}`, expiresAt: o.expiresAt };
  }
  async status(o: LandOrder) {
    return this.answers.get(o.intentId!) ?? "pending";
  }
  report(_: LandOrder, ok: boolean, reason?: string) {
    this.reports.push({ ok, ...(reason ? { reason } : {}) });
  }
  onSeen() {}
}

/** Let everything already promised happen. */
const settle = (): Promise<void> => new Promise((r) => setImmediate(r));

function setup(store = new LandStore(":memory:"), rooms = new Map<string, FakeRoom>(), plaza: LandRect = LAND_PLAZA, builders: string[] = []) {
  const blocks = new Map<string, TerrainProps>();
  const floor = new Map<string, number>();
  const noWalk = new Set<string>();
  const signs: SignText[] = [];
  const sent: Array<{ to: string; msg: LandOutMsg }> = [];
  const moves: Array<{ who: string; x: number; z: number }> = [];
  const at = new Map<string, { x: number; z: number }>();
  const shown: string[] = [];
  const defaults = { now: DEFAULT_LAND_PRICING };
  const progress: string[] = [];
  const members = new Map<string, number>();
  let applies = 0;
  const host: LandHost = {
    roomId: "land",
    plaza,
    mayBuildOnPlaza: (a) => builders.includes(a),
    defaultPricing: () => defaults.now,
    memberPercent: (a) => members.get(a) ?? 0,
    blocks: () => blocks,
    floor: () => floor,
    noWalk: () => noWalk,
    apply: (e) => {
      applies++;
      e.removeBlocks.forEach((k) => blocks.delete(k));
      e.setBlocks.forEach(([k, p]) => blocks.set(k, p));
      e.removeFloor.forEach((k) => floor.delete(k));
      e.setFloor.forEach(([k, c]) => floor.set(k, c));
      e.addNoWalk.forEach((k) => noWalk.add(k));
      e.removeNoWalk.forEach((k) => noWalk.delete(k));
    },
    signs: (area) => signs.filter((s) => rectHas(area, s.x, s.z)),
    replaceSigns: (area, next) => {
      const keep = signs.filter((s) => !rectHas(area, s.x, s.z));
      signs.splice(0, signs.length, ...keep, ...next);
    },
    room: (id) => {
      const r = rooms.get(id);
      if (!r) return null;
      const contents = (): RoomContents => ({
        bounds: r.bounds,
        placed: r.placed,
        floorColors: new Map(),
        removedFloor: r.removed,
        noWalk: new Set(),
        signs: r.signs,
        billboardTiles: new Set(),
      });
      return { owner: r.owner, contents };
    },
    roomsOwnedBy: () => [],
    mayExposeRoom: (id) => Boolean(rooms.get(id)?.public),
    displayName: (o) => `name-${o}`,
    viewers: () => ["ALICE", "BOB"],
    send: (to, msg) => sent.push({ to, msg }),
    isAdmin: (a) => a === "ADMIN",
    chatShown: (who, lines) => lines.forEach((l) => shown.push(`${who}: ${l.text}`)),
    position: (who) => at.get(who) ?? { x: 14, z: 4 },
    moveTo: (who, x, z) => {
      moves.push({ who, x, z });
      if (at.has(who)) at.set(who, { x, z });
    },
    rescueStuck: () => {},
    progress: (owner, what) => progress.push(`${owner} ${what.type}${what.type === "visitor" ? ` ${what.visitor}` : ""}`),
  };
  const addRoom = (id: string, owner: string, side = 10): FakeRoom => {
    const r: FakeRoom = { owner, bounds: rectFrom(0, 0, side, side), placed: new Map(), signs: [], removed: new Set() };
    rooms.set(id, r);
    return r;
  };
  const pay = new FakePayments();
  const world = new LandWorld(host, store, pay);
  const say = (who: string, msg: Record<string, unknown>): void => world.handleMessage(who, msg);
  const order = (who: string): { amountLuna: string; tiles: number } | null | undefined =>
    sent.filter((s) => s.to === who && s.msg.type === "landOrder").map((s) => (s.msg as { order: null }).order).at(-1);
  let clock = Date.now();
  const tick = async (ms = 5000): Promise<void> => {
    world.tick((clock += ms));
    await settle();
    await settle();
  };
  /** Buy and pay. */
  const own = async (who: string, area: Area, extra: Record<string, unknown> = {}): Promise<number> => {
    say(who, { type: "landBuy", priceLuna: PRICE, tiles: area.w * area.h, ...area, ...extra });
    await settle();
    const o = pay.opened.at(-1)!;
    pay.answers.set(o.intentId!, "paid");
    await tick();
    return world.zoneAt(o.parts[0]!.minX, o.parts[0]!.minZ)?.id ?? 0;
  };
  const notice = (): string | undefined =>
    sent.map((s) => (s.msg.type === "landNotice" ? s.msg.key : s.msg.type === "landRoomPlaced" ? "roomPlaced" : "")).filter(Boolean).at(-1);
  return { world, members, defaults, host, store, pay, say, order, tick, own, noWalk, blocks, floor, signs, rooms, sent, moves, addRoom, notice, at, shown, progress, applies: () => applies };
}

const PRICE = DEFAULT_LAND_PRICING.priceLuna;

type Area = { minX: number; minZ: number; w: number; h: number };

/** Straight east of the plaza, with the required gap. */
const PLOT = { minX: 10, minZ: 0, w: 14, h: 14 };


test("land is priced per tile, set aside while paying, and handed over once paid", async () => {
  const t = setup();
  t.say("ALICE", { type: "landBuy", priceLuna: PRICE, ...PLOT, tiles: 196 });
  await settle();
  assert.equal(t.order("ALICE")!.amountLuna, "392000000");
  assert.equal(t.world.zoneAt(12, 5), null);
  assert.ok(!t.floor.has("12,5"));
  t.say("BOB", { type: "landBuy", priceLuna: PRICE, ...PLOT, tiles: 196 });
  assert.equal(t.notice(), "no_land");
  assert.ok(!JSON.stringify(t.sent.filter((s) => s.to === "BOB")).includes("memo-"));

  await t.tick();
  assert.equal(t.world.zoneAt(12, 5), null);
  t.pay.answers.set(t.pay.opened[0]!.intentId!, "paid");
  await t.tick();
  assert.equal(t.notice(), "claimed");
  assert.equal(t.order("ALICE"), null);
  assert.deepEqual(t.pay.reports, [{ ok: true }]);
  assert.equal(t.world.editProblem("ALICE", 12, 5), null);
  assert.equal(t.world.editProblem("BOB", 12, 5), "notYours");
  assert.equal(t.world.editProblem("ADMIN", 12, 5), null);
  for (const who of ["ALICE", "BOB", "ADMIN"]) {
    for (const [x, z] of [[9, 5], [25, 15], [0, 0], [60, 60], [9999, 0]]) assert.equal(t.world.editProblem(who, x!, z!), "path");
  }
  assert.equal(t.floor.get("9,5"), LAND_PATH_COLOR_RGB);
  assert.equal(t.floor.get("12,5"), zoneFloorRgb("ALICE"));
  assert.ok(!t.floor.has("26,5"));
  // Paid once, handed over once.
  await t.tick();
  assert.equal(t.store.zones().length, 1);
});

test("a selection over a neighbour buys and charges for the free tiles only", async () => {
  const t = setup();
  await t.own("ALICE", PLOT);
  t.say("BOB", { type: "landBuy", priceLuna: PRICE, minX: 18, minZ: 10, w: 20, h: 20, tiles: 400 });
  assert.equal(t.notice(), "changed");
  t.say("BOB", { type: "landBuy", priceLuna: PRICE, minX: 18, minZ: 10, w: 20, h: 20, tiles: 400 - 8 * 6 });
  await settle();
  assert.equal(t.order("BOB")!.amountLuna, "704000000");
  t.pay.answers.set(t.pay.opened.at(-1)!.intentId!, "paid");
  await t.tick();
  assert.equal(partsTiles(t.store.zones()[1]!.parts).length, 352);
  assert.equal(t.world.zoneAt(18, 15), null);
  assert.equal(t.world.zoneAt(18, 16)?.owner, "BOB");
  assert.equal(t.world.zoneAt(26, 10)?.owner, "BOB");
  assert.equal(t.floor.get("18,15"), LAND_PATH_COLOR_RGB);
});

test("refused purchases change nothing and ask for no payment", () => {
  const t = setup();
  const before = t.applies();
  const buy = (who: string, extra: Record<string, unknown>): string | undefined => {
    t.say(who, { type: "landBuy", priceLuna: PRICE, ...PLOT, tiles: 196, ...extra });
    return t.notice();
  };
  assert.equal(buy("ALICE", { minX: "x" }), "bad_size");
  assert.equal(buy("ALICE", { w: 500 }), "bad_size");
  assert.equal(buy("ALICE", { zoneId: 7 }), "notYours");
  assert.equal(buy("ALICE", { tiles: 1 }), "changed");
  assert.equal(buy("ALICE", { tiles: undefined }), "changed");
  assert.equal(buy("ALICE", { priceLuna: 1 }), "changed");
  assert.equal(buy("ALICE", { priceLuna: undefined }), "changed");
  assert.equal(buy("guest:1", {}), "guest");
  assert.equal(t.applies(), before);
  assert.equal(t.pay.opened.length, 0);
  assert.equal(t.store.openOrders().length, 0);
});

test("a payment that comes late still counts while the land is free, and is owed when it is not", async () => {
  const t = setup();
  const buy = async (who: string, x: number): Promise<string> => {
    t.say(who, { type: "landBuy", priceLuna: PRICE, minX: x, minZ: 0, w: 10, h: 10, tiles: 100 });
    await settle();
    return t.pay.opened.at(-1)!.intentId!;
  };
  const first = await buy("ALICE", 10);
  t.say("ALICE", { type: "landCancelOrder" });
  assert.equal(t.order("ALICE"), null);
  t.pay.answers.set(first, "paid");
  await t.tick();
  assert.equal(t.world.zoneAt(12, 5)?.owner, "ALICE");

  const slow = await buy("ALICE", -19);
  // The hold runs out, someone else buys the spot, and then the money arrives.
  await t.tick(11 * 60_000);
  assert.equal(t.notice(), "orderEnded");
  await t.own("BOB", { minX: -19, minZ: 0, w: 10, h: 10 });
  t.pay.answers.set(slow, "paid");
  await t.tick();
  assert.equal(t.notice(), "paidTooLate");
  assert.equal(t.world.zoneAt(-15, 5)?.owner, "BOB");
  assert.deepEqual(t.pay.reports.at(-1), { ok: false, reason: "land_gone" });
  // It is listed for a refund until an admin has dealt with it, once.
  const [late] = t.world.lateOrders();
  assert.deepEqual([late!.owner, late!.amountLuna, late!.refundedAt], ["ALICE", "200000000", null]);
  assert.equal(t.world.markRefunded("nothing", "ADMIN"), false);
  assert.equal(t.world.markRefunded(late!.id, "ADMIN"), true);
  assert.equal(t.world.markRefunded(late!.id, "ADMIN"), false);
  assert.ok(t.world.lateOrders()[0]!.refundedAt);
  assert.equal(t.store.openOrders().length, 0);
});

test("asking again replaces the last order; a dead payment service holds nothing", async () => {
  const t = setup();
  t.say("ALICE", { type: "landBuy", priceLuna: PRICE, ...PLOT, tiles: 196 });
  await settle();
  t.say("ALICE", { type: "landBuy", priceLuna: PRICE, minX: -19, minZ: 0, w: 10, h: 10, tiles: 100 });
  await settle();
  t.say("BOB", { type: "landBuy", priceLuna: PRICE, ...PLOT, tiles: 196 });
  await settle();
  assert.equal(t.order("BOB")!.tiles, 196);

  const down = setup();
  down.pay.down = true;
  down.say("ALICE", { type: "landBuy", priceLuna: PRICE, ...PLOT, tiles: 196 });
  await settle();
  assert.equal(down.notice(), "payFailed");
  down.pay.down = false;
  await down.own("BOB", PLOT);
  assert.equal(down.world.zoneAt(12, 5)?.owner, "BOB");

  const busy = setup();
  for (let i = 0; i < 7; i++) {
    busy.say("ALICE", { type: "landBuy", priceLuna: PRICE, ...PLOT, tiles: 196 });
    await settle();
  }
  assert.equal(busy.pay.opened.length, 5);
  assert.equal(busy.notice(), "tooManyOrders");
});

test("an unpaid order survives a restart, land still set aside", async () => {
  const a = setup();
  a.say("ALICE", { type: "landBuy", priceLuna: PRICE, ...PLOT, tiles: 196 });
  await settle();
  const intent = a.pay.opened[0]!.intentId!;
  const b = setup(a.store);
  b.say("BOB", { type: "landBuy", priceLuna: PRICE, ...PLOT, tiles: 196 });
  assert.equal(b.notice(), "no_land");
  b.world.onEnter("ALICE");
  assert.ok(JSON.stringify(b.sent.filter((s) => s.to === "ALICE" && s.msg.type === "landState")).includes(`memo-`));
  b.pay.answers.set(intent, "paid");
  await b.tick();
  assert.equal(b.world.zoneAt(12, 5)?.owner, "ALICE");
});

test("a room is copied once, over whatever is there, and both sides go their own way after", async () => {
  const t = setup();
  const room = t.addRoom("SECRET", "ALICE");
  room.placed.set("0,0,0", block({ locked: true }));
  room.removed.add("9,9");
  room.signs.push({ id: "SECRET_1_1", x: 1, z: 1, message: "hi", createdBy: "ALICE", createdAt: 1, updatedAt: 1 });
  // Floor added outside the walls of the room, and a block on it.
  room.placed.set("12,0,0", block());
  await t.own("ALICE", PLOT);
  t.blocks.set("13,3,1", block());
  t.blocks.set("10,0,0", block());
  t.floor.set("13,3", 1);
  t.say("ALICE", { type: "landPlaceRoom", roomId: "SECRET", x: 12, z: 2 });
  assert.equal(t.notice(), "roomPlaced");
  // The old block under it is gone, the one beside it stays.
  assert.deepEqual([...t.blocks.keys()].sort(), ["10,0,0", "12,2,0"]);
  assert.notEqual(t.floor.get("13,3"), 1);
  // Land always has floor, so a hole in the room is filled.
  assert.equal(t.floor.get("21,11"), zoneFloorRgb("ALICE"));
  assert.deepEqual(t.signs.map((s) => [s.x, s.z, s.message]), [[13, 3, "hi"]]);
  assert.ok(!JSON.stringify([t.signs, [...t.blocks], t.sent.filter((s) => s.to === "BOB")]).includes("SECRET"));
  // Theirs to edit.
  assert.equal(t.world.editProblem("ALICE", 12, 2), null);
  assert.ok(!t.blocks.get("12,2,0")!.locked);

  // Later changes stay where they are made, also after a restart.
  room.placed.set("3,3,0", block());
  t.blocks.delete("12,2,0");
  await t.tick();
  assert.deepEqual([...t.blocks.keys()], ["10,0,0"]);
  assert.ok(room.placed.has("0,0,0"));

  // The same room can be put down again.
  t.say("ALICE", { type: "landPlaceRoom", roomId: "SECRET", x: 14, z: 4 });
  assert.ok(t.blocks.has("14,4,0") && t.blocks.has("17,7,0"));
  assert.equal(new Set(t.signs.map((s) => s.id)).size, t.signs.length);
});

test("a room only goes on the owner's land, all of it, and only their own room", async () => {
  const t = setup();
  t.addRoom("r", "ALICE").placed.set("0,0,0", block());
  await t.own("ALICE", PLOT);
  await t.own("BOB", { ...PLOT, minX: 26 });
  const place = (who: string, x: unknown, z: unknown, roomId = "r"): string | undefined => {
    t.say(who, { type: "landPlaceRoom", roomId, x, z });
    return t.notice();
  };
  const n = t.applies();
  assert.equal(place("ALICE", 15, 2), "roomOutside");
  assert.equal(place("ALICE", 9, 2), "roomOutside");
  assert.equal(place("ALICE", 27, 2), "roomOutside");
  assert.equal(place("ALICE", 0, 0), "roomOutside");
  assert.equal(place("BOB", 27, 2), "roomNotYours");
  assert.equal(place("ALICE", 12, 2, "gone"), "roomNotYours");
  const said = t.sent.length;
  place("ALICE", 12.5, 2);
  place("ALICE", "x", 2);
  assert.equal(t.sent.length, said);
  assert.equal(t.applies(), n);
  assert.equal(place("ALICE", 14, 4), "roomPlaced");
});

test("a room can be turned: tiles, ramps, gates, teleporters and signs all turn with it", async () => {
  const t = setup();
  const room = t.addRoom("r", "ALICE");
  room.bounds = rectFrom(-1, -1, 4, 6);
  const tp = { teleporter: { targetRoomId: "r", targetX: 2, targetZ: -1 } };
  // In the corner, sloping towards +x.
  room.placed.set("-1,-1,0", block({ ramp: true, rampDir: 0 }));
  room.placed.set("2,4,1", block({ gate: { adminAddress: "ALICE", authorizedAddresses: [], exitX: 2, exitZ: 3 } } as Partial<TerrainProps>));
  room.placed.set("0,0,0", block(tp as Partial<TerrainProps>));
  room.signs.push({ id: "r_1", x: 2, z: -1, message: "hi", createdBy: "ALICE", createdAt: 1, updatedAt: 1 });
  await t.own("ALICE", PLOT);
  t.say("ALICE", { type: "landPlaceRoom", roomId: "r", x: 12, z: 2, yaw: 1 });
  assert.equal(t.notice(), "roomPlaced");
  // 4 wide and 6 deep became 6 wide and 4 deep: the corner is now at the far left, and +x is -z.
  assert.equal(t.blocks.get("12,5,0")!.rampDir, 3);
  const gate = t.blocks.get("17,2,1")!.gate!;
  assert.deepEqual([gate.exitX, gate.exitZ], [16, 2]);
  assert.deepEqual(t.blocks.get("13,4,0")!.teleporter, { targetRoomId: "land", targetX: 12, targetZ: 2 });
  assert.deepEqual(t.signs.map((s) => [s.x, s.z]), [[12, 2]]);
  // The turned shape is what has to fit: PLOT ends at x 23.
  t.say("ALICE", { type: "landPlaceRoom", roomId: "r", x: 19, z: 2, yaw: 1 });
  assert.equal(t.notice(), "roomOutside");
  t.say("ALICE", { type: "landPlaceRoom", roomId: "r", x: 19, z: 2, yaw: 2 });
  assert.equal(t.notice(), "roomPlaced");
});

test("a placed room can be undone for a moment, once, by whoever placed it", async () => {
  const t = setup();
  const room = t.addRoom("r", "ALICE");
  room.placed.set("0,0,0", block());
  room.signs.push({ id: "r_1", x: 5, z: 5, message: "new", createdBy: "ALICE", createdAt: 1, updatedAt: 1 });
  await t.own("ALICE", PLOT);
  t.blocks.set("13,3,1", block({ ramp: true, rampDir: 2 }));
  t.blocks.set("10,0,0", block());
  t.floor.set("13,3", 1);
  t.noWalk.add("14,3");
  t.blocks.set("15,3", block());
  t.signs.push({ id: "old", x: 15, z: 3, message: "old", createdBy: "ALICE", createdAt: 1, updatedAt: 1 });
  const state = () => structuredClone([new Map([...t.blocks].sort()), new Map([...t.floor].sort()), t.noWalk, t.signs]);
  const before = state();
  const place = () => t.say("ALICE", { type: "landPlaceRoom", roomId: "r", x: 12, z: 2 });
  const undo = (who: string) => (t.say(who, { type: "landUndoRoom" }), t.notice());
  place();
  assert.notDeepEqual(state(), before);
  // Built since, inside and beside the room.
  t.blocks.set("16,6,0", block());
  t.blocks.set("11,1,0", block());
  assert.equal(undo("BOB"), "undoTooLate");
  assert.equal(undo("ALICE"), "roomUndone");
  assert.ok(t.blocks.delete("11,1,0"));
  assert.deepEqual(state(), before);
  assert.equal(undo("ALICE"), "undoTooLate");

  place();
  const placed = state();
  await t.tick(60_000);
  assert.equal(undo("ALICE"), "undoTooLate");
  assert.deepEqual(state(), placed);
});

test("the preview is what would be put down, and only the room's owner gets it", async () => {
  const t = setup();
  const room = t.addRoom("r", "ALICE");
  room.bounds = rectFrom(-5, -5, 10, 10);
  room.placed.set("-5,-4,1", block());
  room.placed.set("-4,-4", block());
  room.placed.set("0,0,0", block({ saleDisplayId: "s" } as Partial<TerrainProps>));
  room.signs.push({ id: "r_1", x: -4, z: -4, message: "hi", createdBy: "ALICE", createdAt: 1, updatedAt: 1 });
  t.say("BOB", { type: "landPreviewRoom", roomId: "r" });
  assert.equal(t.notice(), "roomNotYours");
  t.say("ALICE", { type: "landPreviewRoom", roomId: "r" });
  const m = t.sent.at(-1)!;
  assert.equal(m.to, "ALICE");
  assert.ok(m.msg.type === "landRoomPreview");
  assert.deepEqual(m.msg.blocks.map(([x, z, y, p]) => [x, z, y, Boolean(p.signboardId)]), [[0, 1, 1, false], [1, 1, 0, true]]);
  assert.equal(m.msg.floor.length, 100);
});

test("growing pays for the new tiles and leaves what is built alone", async () => {
  const t = setup();
  const zoneId = await t.own("ALICE", PLOT);
  t.blocks.set("12,2,0", block());
  const wider = { ...PLOT, w: 20 };
  t.say("BOB", { type: "landBuy", priceLuna: PRICE, zoneId, ...wider, tiles: 84 });
  assert.equal(t.notice(), "notYours");
  await t.own("ALICE", wider, { zoneId, tiles: 6 * 14 });
  assert.equal(t.pay.opened.at(-1)!.amountLuna, "168000000");
  assert.equal(t.notice(), "grown");
  assert.equal(t.store.zones().length, 1);
  assert.equal(partsTiles(t.store.zones()[0]!.parts).length, 20 * 14);
  assert.ok(t.blocks.has("12,2,0"));
  // Old path became land, and the path moved outwards.
  assert.equal(t.floor.get("24,5"), zoneFloorRgb("ALICE"));
  assert.equal(t.floor.get("31,5"), LAND_PATH_COLOR_RGB);
});

test("buying the path between two own zones joins them for good", async () => {
  const t = setup();
  const a = await t.own("ALICE", PLOT);
  // Bought beside it, this is a zone of its own.
  const b = await t.own("ALICE", { ...PLOT, minX: 26 });
  assert.notEqual(a, b);
  assert.equal(t.world.editProblem("ALICE", 24, 5), "path");

  // An unpaid order to grow zone b is still out there.
  t.say("ALICE", { type: "landBuy", priceLuna: PRICE, zoneId: b, minX: 40, minZ: 0, w: 5, h: 14, tiles: 70 });
  await settle();
  const late = t.pay.opened.at(-1)!;

  const strip = { minX: 23, minZ: 0, w: 5, h: 14, tiles: 28, zoneId: a };
  t.say("BOB", { type: "landBuy", priceLuna: PRICE, ...strip, joins: 1 });
  assert.equal(t.notice(), "notYours");
  // Joining cannot be undone, so the buyer has to have seen it.
  t.say("ALICE", { type: "landBuy", priceLuna: PRICE, ...strip });
  assert.equal(t.notice(), "changed");
  await t.own("ALICE", strip, { joins: 1 });
  assert.equal(t.notice(), "joined");
  assert.equal(t.pay.opened.at(-1)!.amountLuna, "56000000");
  assert.deepEqual([t.world.zoneAt(12, 5)?.id, t.world.zoneAt(24, 5)?.id, t.world.zoneAt(30, 5)?.id], [a, a, a]);
  assert.equal(t.floor.get("24,5"), zoneFloorRgb("ALICE"));
  assert.equal(t.world.editProblem("ALICE", 24, 5), null);
  const told = t.sent.filter((s) => s.to === "BOB" && s.msg.type === "landZone").at(-1)!.msg as { replaces?: number[] };
  assert.deepEqual(told.replaces, [b]);

  // The old order is paid after all: zone b is gone, its land is in zone a.
  t.pay.answers.set(late.intentId!, "paid");
  await t.tick();
  assert.equal(t.notice(), "grown");
  assert.equal(t.world.zoneAt(42, 5)?.id, a);

  // The same after a restart.
  const again = setup(t.store, t.rooms);
  assert.equal(t.store.zones().length, 1);
  assert.equal(again.world.zoneAt(42, 5)?.id, a);
});

test("copies carry no rewards, tolls or private room codes", async () => {
  const t = setup();
  const room = t.addRoom("r", "ALICE");
  t.addRoom("PRIV", "BOB");
  t.addRoom("open", "BOB").public = true;
  const tp = (targetRoomId: string) => ({ teleporter: { targetRoomId, targetX: 1, targetZ: 2 } });
  room.placed.set("0,0,0", block({ claimable: true, active: true }));
  room.placed.set("1,0,0", block(tp("PRIV") as Partial<TerrainProps>));
  room.placed.set("2,0,0", block(tp("open") as Partial<TerrainProps>));
  room.placed.set("3,0,0", block(tp("r") as Partial<TerrainProps>));
  room.placed.set("4,0,0", block({ saleDisplayId: "s" } as Partial<TerrainProps>));
  room.signs.push({ id: "r_1_1_99", x: 1, z: 1, message: "hi", createdBy: "ALICE", createdAt: 1, updatedAt: 1 });
  await t.own("ALICE", PLOT);
  t.say("ALICE", { type: "landPlaceRoom", roomId: "r", x: 12, z: 2 });
  assert.ok(!t.signs[0]!.id.includes("r_1"));
  assert.ok(!("claimable" in t.blocks.get("12,2,0")!));
  assert.ok(!t.blocks.has("13,2,0"));
  assert.ok(t.blocks.has("14,2,0"));
  assert.deepEqual(t.blocks.get("15,2,0")!.teleporter, { targetRoomId: "land", targetX: 13, targetZ: 4 });
  assert.ok(!t.blocks.has("16,2,0"));
  assert.ok(!JSON.stringify([...t.blocks]).includes("PRIV"));
});

test("a restart lays the floor again when the map's own save was lost", async () => {
  const first = setup();
  await first.own("ALICE", PLOT);
  const second = setup(first.store, first.rooms);
  assert.equal(second.floor.get("9,5"), LAND_PATH_COLOR_RGB);
  assert.equal(second.floor.get("10,0"), zoneFloorRgb("ALICE"));
});

test("copying a design needs every tile to be yours, and there is a way out for visitors", async () => {
  const t = setup();
  await t.own("ALICE", PLOT);
  assert.ok(t.world.ownsAll("ALICE", rectFrom(10, 0, 14, 14)));
  assert.ok(!t.world.ownsAll("ALICE", rectFrom(9, 0, 14, 14)));
  assert.ok(!t.world.ownsAll("BOB", rectFrom(10, 0, 5, 5)));
  assert.ok(!t.world.ownsAll("BOB", { minX: 5, maxX: 1, minZ: 5, maxZ: 1 }));
  t.say("BOB", { type: "landToPath" });
  assert.equal(t.world.zoneAt(t.moves[0]!.x, t.moves[0]!.z), null);
  assert.ok(t.floor.get(`${t.moves[0]!.x},${t.moves[0]!.z}`) === LAND_PATH_COLOR_RGB);
});

test("the price starts at 20 NIM, and an admin's change reaches everyone but not open orders", async () => {
  const t = setup();
  assert.equal(PRICE, 2_000_000);
  const set = (over: Record<string, unknown>) =>
    t.world.setPricing({ ...t.world.pricingView(), ...over }, "ADMIN");
  t.say("ALICE", { type: "landBuy", priceLuna: PRICE, ...PLOT, tiles: 196 });
  await settle();
  assert.equal(set({ priceLuna: 3_000_000 }), null);
  assert.deepEqual(t.sent.filter((s) => s.to === "BOB").at(-1)!.msg, { type: "landPrice", price: { luna: 3_000_000, fullLuna: 3_000_000 } });
  // Alice pays what she was quoted; the next buyer has to see the new price first.
  assert.equal(t.pay.opened[0]!.amountLuna, "392000000");
  const west = { minX: -19, minZ: 0, w: 10, h: 10, tiles: 100 };
  t.say("BOB", { type: "landBuy", priceLuna: PRICE, ...west });
  assert.equal(t.notice(), "changed");
  await t.own("BOB", west, { priceLuna: 3_000_000 });
  assert.equal(t.pay.opened.at(-1)!.amountLuna, "300000000");

  for (const bad of [{ priceLuna: 0 }, { priceLuna: 1.5 }, { priceLuna: "5" }, { priceLuna: 1e12 }, { discountOn: "yes" }, { everyDays: 0 }, { stepPercent: 95 }, { stepPercent: 60 }, { maxPercent: null }]) {
    assert.equal(typeof set(bad), "string", JSON.stringify(bad));
  }
  assert.equal(typeof t.world.setPricing(null, "ADMIN"), "string");
  assert.equal(t.world.pricingView().priceLuna, 3_000_000);
  assert.equal(setup(t.store).world.pricingView().priceLuna, 3_000_000);
});

test("the discount is off by default, grows only while nobody buys, and a sale resets it", async () => {
  const day = 86_400_000;
  const t0 = 1_800_000_000_000;
  assert.equal(currentPriceLuna(DEFAULT_LAND_PRICING, t0), PRICE);
  const on = changePricing(DEFAULT_LAND_PRICING, { ...DEFAULT_LAND_PRICING, discountOn: true, everyDays: 7, stepPercent: 10, maxPercent: 25 }, t0);
  assert.ok(!("error" in on));
  // Turning it on never cuts the price at once, however long the wait has been already.
  const after = [0, 6.9, 7, 13.9, 14, 21, 400].map((d) => currentPriceLuna(on, t0 + d * day));
  assert.deepEqual(after, [2_000_000, 2_000_000, 1_800_000, 1_800_000, 1_600_000, 1_500_000, 1_500_000]);
  // Editing it later keeps the wait.
  const edited = changePricing(on, { ...on, stepPercent: 20 }, t0 + 8 * day);
  assert.ok(!("error" in edited));
  assert.equal(currentPriceLuna(edited, t0 + 8 * day), 1_600_000);

  const t = setup();
  const now = Date.now();
  t.store.setPricing({ ...on, since: now - 15 * day }, "ADMIN", now);
  const later = setup(t.store);
  assert.equal(later.world.pricingView().nowLuna, 1_600_000);
  assert.equal(later.world.pricingView().waitedDays, 15);
  await later.own("ALICE", PLOT, { priceLuna: 1_600_000 });
  assert.equal(later.pay.opened[0]!.amountLuna, (1_600_000 * 196).toString());
  assert.equal(later.world.pricingView().nowLuna, PRICE);
  assert.deepEqual(later.sent.filter((s) => s.msg.type === "landPrice").at(-1)!.msg, { type: "landPrice", price: { luna: PRICE, fullLuna: PRICE } });
  assert.equal(setup(t.store).world.pricingView().nowLuna, PRICE);
});

test("a member pays less, sees it, and never gets both discounts", async () => {
  const t = setup();
  t.members.set("ALICE", 20);
  t.world.tellPrice("ALICE");
  t.world.tellPrice("BOB");
  const told = t.sent.slice(-2).map((s) => (s.msg as { price: unknown }).price);
  assert.deepEqual(told, [{ luna: 1_600_000, fullLuna: PRICE }, { luna: PRICE, fullLuna: PRICE }]);
  t.say("ALICE", { type: "landBuy", priceLuna: PRICE, ...PLOT, tiles: 196 });
  assert.equal(t.notice(), "changed");
  await t.own("ALICE", PLOT, { priceLuna: 1_600_000 });
  assert.equal(t.pay.opened[0]!.amountLuna, (1_600_000 * 196).toString());

  const waiting = { ...DEFAULT_LAND_PRICING, discountOn: true, everyDays: 1, stepPercent: 30, maxPercent: 30, since: 0 };
  assert.equal(currentPriceLuna(waiting, 86_400_000, 20), 1_400_000);
});

test("a room follows the default price until it gets its own, and can go back", async () => {
  const day = 86_400_000;
  const t = setup();
  t.defaults.now = { ...DEFAULT_LAND_PRICING, priceLuna: 500_000 };
  t.world.defaultPricingChanged();
  assert.deepEqual(t.sent.at(-1)!.msg, { type: "landPrice", price: { luna: 500_000, fullLuna: 500_000 } });
  await t.own("ALICE", PLOT, { priceLuna: 500_000 });
  assert.equal(setup(t.store).world.pricingView().usesDefault, true, "a sale does not pin the price");

  assert.equal(t.world.setPricing({ ...t.world.pricingView(), priceLuna: 9_000_000 }, "ADMIN"), null);
  t.defaults.now = { ...DEFAULT_LAND_PRICING, priceLuna: 700_000 };
  assert.equal(t.world.pricingView().nowLuna, 9_000_000);
  assert.deepEqual([setup(t.store).world.pricingView().usesDefault, setup(t.store).world.pricingView().priceLuna], [false, 9_000_000]);

  assert.equal(t.world.checkPricing({ useDefault: true }), null);
  assert.equal(t.world.setPricing({ useDefault: true }, "ADMIN"), null);
  assert.equal(t.world.pricingView().nowLuna, 700_000);
  // The wait for a discount counts from this room's own last sale.
  t.defaults.now = { ...t.defaults.now, discountOn: true, since: Date.now() - 100 * day };
  assert.equal(t.world.pricingView().nowLuna, 700_000);
  assert.equal(setup(t.store).world.pricingView().waitedDays, 0);
});

test("one player can own only so many tiles where an admin sets a limit", async () => {
  const t = setup();
  t.world.setPricing({ ...t.world.pricingView(), maxTiles: 250 }, "ADMIN");
  const id = await t.own("ALICE", PLOT);
  const west = { minX: -19, minZ: 0, w: 10, h: 10, tiles: 100 };
  t.say("ALICE", { type: "landBuy", priceLuna: PRICE, ...west });
  assert.equal(t.notice(), "tooMuchLand");
  assert.deepEqual((t.sent.at(-1)!.msg as { params?: unknown }).params, { max: 250, owned: 196 });
  assert.ok(await t.own("BOB", west), "the limit counts per player");
  assert.ok(id);
  assert.equal(typeof t.world.setPricing({ ...t.world.pricingView(), maxTiles: -1 }, "ADMIN"), "string");
});

test("admins see what is sold, and can rename any space", async () => {
  const t = setup();
  const id = await t.own("ALICE", PLOT);
  assert.equal(t.world.adminRename(id, "  Harbour   view "), null);
  assert.equal(typeof t.world.adminRename(999, "x"), "string");
  const v = t.world.adminView();
  assert.deepEqual(v.zones.map((z) => [z.id, z.owner, z.name, z.tiles]), [[id, "ALICE", "Harbour view", 196]]);
  assert.deepEqual([v.sales.count, v.sales.luna, v.sales.latest[0]!.tiles], [1, PRICE * 196, 196]);
  assert.ok(v.zones[0]!.since);
  assert.equal(setup(t.store).world.adminView().zones[0]!.name, "Harbour view");
  assert.equal(t.world.adminRename(id, ""), null);
  assert.equal(t.world.adminView().zones[0]!.name, "");
});

/** Two spaces with a path between, and helpers to walk about and talk. */
async function chatSetup() {
  const t = setup();
  const a = await t.own("ALICE", PLOT);
  const b = await t.own("ALICE", { ...PLOT, minX: 26 });
  const go = async (who: string, x: number): Promise<void> => {
    t.at.set(who, { x, z: 4 });
    await t.tick(100);
    await t.tick(1000);
  };
  const line = (who: string, zone: number, text: string, at: number): string[] | string =>
    t.world.say(who, zone, { from: who, fromAddress: who, text, at });
  const open = (who: string): { zoneId: number; lines: string[] } | undefined => {
    const m = t.sent.filter((s) => s.to === who && s.msg.type === "landChat").at(-1)?.msg as
      | { zoneId: number; lines: Array<{ text: string }> }
      | undefined;
    return m && { zoneId: m.zoneId, lines: m.lines.map((l) => l.text) };
  };
  return { ...t, a, b, go, line, open };
}

test("each space has its own chat, heard only by the players in it", async () => {
  const t = await chatSetup();
  await t.go("ALICE", 14);
  await t.go("BOB", 30);
  const now = Date.now();
  assert.deepEqual(t.line("ALICE", t.a, "hello a", now), ["ALICE"]);
  assert.deepEqual(t.line("BOB", t.b, "hello b", now), ["BOB"]);
  // Not from the path, and not into a space you are not in.
  assert.equal(t.line("BOB", t.a, "sneaky", now), "leftSpace");
  await t.go("BOB", 24);
  assert.deepEqual(t.open("BOB"), { zoneId: 0, lines: [] });
  assert.equal(t.line("BOB", t.b, "too late", now), "leftSpace");

  await t.go("BOB", 14);
  assert.deepEqual(t.open("BOB"), { zoneId: t.a, lines: ["hello a"] });
  assert.deepEqual(t.line("BOB", t.a, "hi", now + 1), ["ALICE", "BOB"]);
  assert.deepEqual(t.world.chatFrom("BOB", now).map((l) => l.text), ["hello b", "hi"]);

  // The moderation log gets every line once, however often the player comes back.
  await t.go("BOB", 24);
  await t.go("BOB", 14);
  assert.deepEqual(t.open("BOB")!.lines, ["hello a", "hi"]);
  assert.deepEqual(t.shown.filter((s) => s.startsWith("BOB")), ["BOB: hello a"]);
});

test("running through a space does not open its chat", async () => {
  const t = await chatSetup();
  await t.go("BOB", 24);
  const before = t.sent.length;
  for (const x of [26, 28, 25, 24]) {
    t.at.set("BOB", { x, z: 4 });
    await t.tick(100);
  }
  assert.ok(!t.sent.slice(before).some((s) => s.to === "BOB" && s.msg.type === "landChat"));
});

test("crossing the path between two spaces goes straight from chat to chat", async () => {
  const t = await chatSetup();
  await t.go("BOB", 14);
  const before = t.sent.length;
  for (const x of [24, 24, 24, 26, 27, 28, 28]) {
    t.at.set("BOB", { x, z: 4 });
    await t.tick(200);
  }
  const opened = t.sent.slice(before).filter((s) => s.to === "BOB" && s.msg.type === "landChat").map((s) => (s.msg as { zoneId: number }).zoneId);
  assert.deepEqual(opened, [t.b]);
});

test("chat stays for 48 hours, survives a restart, and older lines are kept but not shown", async () => {
  const t = await chatSetup();
  await t.go("ALICE", 14);
  const now = Date.now();
  t.line("ALICE", t.a, "old", now - LAND_CHAT_WINDOW_MS - 60_000);
  t.line("ALICE", t.a, "yesterday", now - 24 * 3_600_000);
  const again = setup(t.store, t.rooms);
  await again.tick(100);
  await again.tick(400);
  const chat = again.sent.filter((s) => s.msg.type === "landChat").at(-1)!.msg as { lines: Array<{ text: string }> };
  assert.deepEqual(chat.lines.map((l) => l.text), ["yesterday"]);
  assert.deepEqual(t.store.chat(t.a, 0, 10).map((l) => l.text), ["old", "yesterday"]);
});

test("owners name their spaces; joined spaces keep one name and all their chat", async () => {
  const t = await chatSetup();
  const nameOf = (id: number) => t.store.zones().find((z) => z.id === id)!.name;
  t.say("BOB", { type: "landRename", zoneId: t.b, name: "Mine now" });
  assert.equal(t.notice(), "notYours");
  t.say("ALICE", { type: "landRename", zoneId: t.b, name: "  Gaming \n  room " });
  assert.equal(nameOf(t.b), "Gaming room");
  assert.equal((t.sent.filter((s) => s.to === "BOB" && s.msg.type === "landZone").at(-1)!.msg as { zone: { name?: string } }).zone.name, "Gaming room");
  t.say("ALICE", { type: "landRename", zoneId: t.a, name: "x".repeat(80) });
  assert.equal(nameOf(t.a).length, LAND_NAME_MAX);
  t.say("ALICE", { type: "landRename", zoneId: t.a, name: "nimporn" });
  assert.equal(t.notice(), "badName");
  t.say("ALICE", { type: "landRename", zoneId: t.a, name: "" });
  assert.equal(nameOf(t.a), "");

  await t.go("ALICE", 14);
  await t.go("BOB", 30);
  const now = Date.now();
  t.line("ALICE", t.a, "from a", now);
  t.line("BOB", t.b, "from b", now + 1);
  await t.own("ALICE", { minX: 23, minZ: 0, w: 5, h: 14 }, { zoneId: t.a, joins: 1, tiles: 28 });
  assert.equal(nameOf(t.a), "Gaming room");
  for (const who of ["ALICE", "BOB"]) assert.deepEqual(t.open(who), { zoneId: t.a, lines: ["from a", "from b"] });
  assert.deepEqual(t.line("BOB", t.a, "one now", now + 2), ["ALICE", "BOB"]);
});

const CARL = `NQ${"7".repeat(34)}`;

test("an owner can mute and block players in all of their spaces, also after a restart", async () => {
  const t = await chatSetup();
  t.host.viewers = () => ["ALICE", "BOB", CARL];
  const people = (): Array<{ address: string; here: boolean; state: string | null }> =>
    (t.sent.filter((s) => s.to === "ALICE" && s.msg.type === "landVisitors").at(-1)!.msg as unknown as { people: [] }).people;
  await t.go("ALICE", 14);
  await t.go("BOB", 60);
  await t.go(CARL, 15);
  t.say("ALICE", { type: "landVisitors" });
  assert.deepEqual(people().map((p) => [p.address, p.here, p.state]), [[CARL, true, null]]);

  // Muted: may look around and listen, but not talk.
  t.say("ALICE", { type: "landRestrict", address: CARL, state: "muted" });
  assert.equal(t.line(CARL, t.a, "spam", Date.now()), "muted");
  assert.deepEqual(t.line("ALICE", t.a, "quiet please", Date.now()), ["ALICE", CARL]);

  // Blocked: out at once, back to the path they came from, and out of the chat.
  await t.go(CARL, 24);
  await t.go(CARL, 27);
  t.say("ALICE", { type: "landRestrict", address: CARL, state: "blocked" });
  await t.tick(100);
  assert.deepEqual(t.at.get(CARL), { x: 24, z: 4 });
  assert.equal(t.notice(), "blocked");
  await t.go(CARL, 14);
  assert.deepEqual(t.at.get(CARL), { x: 24, z: 4 });
  assert.equal(t.line(CARL, t.a, "let me in", Date.now()), "leftSpace");
  assert.deepEqual(t.line("ALICE", t.a, "peace", Date.now()), ["ALICE"]);
  // The open list follows by itself.
  await t.tick(1000);
  assert.deepEqual(people().map((p) => [p.address, p.here, p.state]), [[CARL, false, "blocked"]]);

  const again = setup(t.store, t.rooms);
  again.host.viewers = () => [CARL];
  again.at.set(CARL, { x: 14, z: 4 });
  await again.tick(100);
  assert.equal(again.world.zoneAt(again.at.get(CARL)!.x, again.at.get(CARL)!.z), null);
  again.say("ALICE", { type: "landRestrict", address: CARL, state: null });
  again.at.set(CARL, { x: 14, z: 4 });
  await again.tick(100);
  assert.deepEqual(again.at.get(CARL), { x: 14, z: 4 });
});

test("only owners can block, and never themselves or an admin", async () => {
  const t = await chatSetup();
  t.host.isAdmin = (a) => a === CARL;
  t.say("BOB", { type: "landRestrict", address: CARL, state: "blocked" });
  t.say("ALICE", { type: "landRestrict", address: "ALICE", state: "blocked" });
  t.say("ALICE", { type: "landRestrict", address: CARL, state: "blocked" });
  assert.equal(t.notice(), "notAdmins");
  assert.deepEqual(t.store.restricted(), []);
});

test("a bigger room keeps its own middle, which only its builders may change, and sells the land around it", async () => {
  const plaza = rectFrom(-20, -15, 40, 30);
  const w = setup(undefined, undefined, plaza, ["MAKER"]);
  assert.equal(w.world.editProblem("MAKER", 0, 0), null);
  assert.equal(w.world.editProblem("ALICE", 0, 0), "path");
  assert.equal(w.world.editProblem("MAKER", 20, 0), "path", "the path outside belongs to everyone");
  assert.equal(w.floor.size, 44 * 34 - 40 * 30, "a path two wide goes round the walls");
  assert.ok(await w.own("ALICE", { minX: 22, minZ: 0, w: 10, h: 10 }));
  assert.equal(w.world.editProblem("ALICE", 25, 5), null);
  assert.equal(w.world.isEmpty(), false);
});

test("stopped sales take no new orders and leave owners alone; an empty map can be taken up again", async () => {
  const w = setup();
  assert.equal(w.world.isEmpty(), true);
  await w.own("ALICE", { minX: 10, minZ: 0, w: 10, h: 10 });
  w.world.setSelling(false);
  const asked = w.pay.opened.length;
  w.say("BOB", { type: "landBuy", minX: -30, minZ: 0, w: 5, h: 5, tiles: 25, priceLuna: PRICE });
  await settle();
  assert.equal(w.notice(), "notSelling");
  assert.equal(w.pay.opened.length, asked);
  assert.equal(w.world.editProblem("ALICE", 12, 2), null);

  const empty = setup();
  empty.floor.set("0,0", 0x123456);
  assert.ok(empty.floor.size > 1);
  empty.world.dismantle();
  assert.deepEqual([...empty.floor.keys()], ["0,0"], "only the room's own floor is left");
});

test("owning, naming, placing a room and being visited are reported for the owner", async () => {
  const t = setup();
  const id = await t.own("ALICE", PLOT);
  assert.deepEqual(t.progress, ["ALICE owner"]);
  t.world.onEnter("BOB");
  assert.equal(t.progress.length, 1, "BOB owns nothing");
  t.world.onEnter("ALICE");
  assert.deepEqual(t.progress.splice(0), ["ALICE owner", "ALICE owner"]);

  t.say("BOB", { type: "landRename", zoneId: id, name: "Mine now" });
  t.say("ALICE", { type: "landRename", zoneId: id, name: "" });
  assert.deepEqual(t.progress, []);
  t.say("ALICE", { type: "landRename", zoneId: id, name: "The Den" });
  assert.deepEqual(t.progress.splice(0), ["ALICE named"]);

  t.addRoom("r", "ALICE");
  t.addRoom("theirs", "BOB");
  t.say("ALICE", { type: "landPlaceRoom", roomId: "theirs", x: 12, z: 2 });
  assert.deepEqual(t.progress, []);
  t.say("ALICE", { type: "landPlaceRoom", roomId: "r", x: 12, z: 2 });
  assert.deepEqual(t.progress.splice(0), ["ALICE roomPlaced"]);

  // Only the visitor counts, not the owner standing on their own land.
  t.at.set("ALICE", { x: 14, z: 4 });
  t.at.set("BOB", { x: 14, z: 4 });
  for (let i = 0; i < 4; i++) await t.tick();
  assert.deepEqual([...new Set(t.progress)], ["ALICE visitor BOB"]);
});
