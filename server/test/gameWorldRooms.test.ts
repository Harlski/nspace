/** Into the world of a game and back, in the real room server. The rules of the games: openPlaces.test.ts, hush.test.ts. */
import "./openConnected.js";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import path from "node:path";
import test, { mock } from "node:test";
import type { WebSocket } from "ws";

// Before the server is loaded: the games keep the clock they find then.
mock.timers.enable({ apis: ["Date", "setInterval"], now: Date.now() });

const { DATA_FOLDER } = await import("../src/dataFolder.js");
const { isGameWorldRoomId } = await import("../src/gameWorlds.js");
const { CHAMBER_ROOM_ID } = await import("../src/roomLayouts.js");
const { ADMIN_ADDRESSES } = await import("../src/config.js");
const { getBillboardsForRoom } = await import("../src/billboards.js");
const { addClient, getWalletCurrentRoomId, resolveResumeLogin, startRoomTick } = await import("../src/rooms.js");

const ADA = "NQ07 TEST GAME 0000 0000 0000 0000 0000 0001";
const BOB = "NQ07 TEST GAME 0000 0000 0000 0000 0000 0002";
const ROOMS_JSON = path.join(DATA_FOLDER, "rooms.json");

type Wire = { type: string; [k: string]: any };

class FakeSocket extends EventEmitter {
  readyState = 1;
  sent: Wire[] = [];
  private seq = 0;
  private gameId: string | undefined;
  constructor(readonly address: string) {
    super();
  }
  send(data: string): void {
    const m = JSON.parse(data) as Wire;
    this.sent.push(m);
    if (m.type === "addonPlace") this.gameId = m.gameId;
  }
  close(): void {
    this.readyState = 3;
    this.emit("close");
  }
  last(type: string): Wire | undefined {
    return this.sent.filter((m) => m.type === type).at(-1);
  }
  async say(msg: Wire): Promise<void> {
    this.emit("message", JSON.stringify(msg));
    for (let i = 0; i < 3; i++) await new Promise((r) => setImmediate(r));
  }
  /** A call to the games; null when it was taken. */
  async call(fn: string, args: Record<string, unknown> = {}): Promise<string | null> {
    later(600);
    await this.say({ type: "addonCall", gameId: this.gameId, seq: ++this.seq, fn, args });
    const r = this.last("addonResult");
    return r?.ok ? null : (r?.reason ?? "no answer");
  }
  get room(): string {
    return getWalletCurrentRoomId(this.address)!;
  }
}

function connect(address: string, roomId: string = CHAMBER_ROOM_ID, at?: { x: number; z: number }): FakeSocket {
  const sock = new FakeSocket(address);
  addClient(roomId, sock as unknown as WebSocket, address, at);
  return sock;
}

const later = (ms: number): void => {
  mock.timers.tick(ms / 2);
  mock.timers.tick(ms / 2);
};

startRoomTick();
const before = fs.existsSync(ROOMS_JSON) ? fs.readFileSync(ROOMS_JSON) : null;
test.after(() => {
  if (before) fs.writeFileSync(ROOMS_JSON, before);
  setTimeout(() => process.exit(), 100);
});

test("out of the room and back to the same tile, without a visit", async () => {
  const bob = connect(BOB, CHAMBER_ROOM_ID, { x: 2, z: 3 });
  later(1000);
  const from = bob.last("welcome")!.self;
  assert.equal(await bob.call("place.enter", { addonId: "hush" }), null);
  later(1500);
  assert.ok(isGameWorldRoomId(bob.room), bob.room);

  // Nobody else gets in there, whatever they know.
  const ada = connect(ADA, bob.room);
  assert.ok(!isGameWorldRoomId(ada.room), ada.room);
  await ada.say({ type: "joinRoom", roomId: bob.room });
  assert.ok(!isGameWorldRoomId(ada.room), ada.room);
  assert.ok(!JSON.stringify(ada.sent.filter((m) => m.type !== "joinRoomFailed")).includes("game-world-"), "nor hears of it");
  ada.close();

  bob.sent = [];
  await bob.call("game.leave");
  assert.equal(bob.room, CHAMBER_ROOM_ID);
  const self = bob.last("welcome")!.self;
  assert.deepEqual([self.x, self.y, self.z], [from.x, from.y, from.z]);
  assert.ok(!bob.sent.some((m) => m.type.startsWith("achievement")));
  bob.close();
});

test("into another room out of a game: they are in that one, and in no other", async () => {
  const { HUB_ROOM_ID } = await import("../src/roomLayouts.js");
  for (const addonId of ["hush", "big-bounce"]) {
    const [ada, bob] = [connect(ADA), connect(BOB)];
    later(1000);
    assert.equal(await bob.call("place.enter", { addonId }), null);
    later(1500);
    assert.ok(isGameWorldRoomId(bob.room), bob.room);
    ada.sent = [];
    await bob.say({ type: "joinRoom", roomId: HUB_ROOM_ID });
    assert.equal(bob.room, HUB_ROOM_ID);
    assert.equal(bob.last("welcome")!.roomId, HUB_ROOM_ID);
    assert.ok(bob.last("addonGone"), "the game is over for them");
    assert.ok(!ada.sent.some((m) => m.type === "playerJoined"), "nobody sees them come back");
    later(1000);
    await bob.say({ type: "joinRoom", roomId: CHAMBER_ROOM_ID });
    assert.equal(bob.room, CHAMBER_ROOM_ID);
    for (const p of [ada, bob]) p.close();
  }
});

test("a banner in the room: an admin puts it there, and players jump in and out", async () => {
  const admin = connect([...ADMIN_ADDRESSES][0]!, CHAMBER_ROOM_ID, { x: 0, z: 3 });
  const [ada, bob] = [connect(ADA, CHAMBER_ROOM_ID, { x: 1, z: 1 }), connect(BOB, CHAMBER_ROOM_ID, { x: 2, z: 1 })];
  later(1000);
  const banners = () => getBillboardsForRoom(CHAMBER_ROOM_ID).filter((b) => b.billboardKind === "game");
  const place = { type: "placeBillboard", kind: "game", x: 0, z: -2, orientation: "horizontal" };
  await ada.say({ ...place, gameId: "big-bounce" });
  later(1000);
  for (const gameId of ["tic-tac-toe", "nothing", "", null]) await admin.say({ ...place, gameId });
  assert.deepEqual(banners(), [], "not by everybody, and only games with a world");
  later(1000);
  await admin.say({ ...place, gameId: "big-bounce" });
  const [banner] = banners();
  assert.equal(banner!.gameId, "big-bounce");
  const wire = () => bob.last("billboards")!.billboards.find((b: Wire) => b.id === banner!.id);
  assert.deepEqual([wire().billboardKind, wire().gameId, wire().visitUrl], ["game", "big-bounce", ""]);
  assert.deepEqual(bob.last("addonAway")!.boards, [{ addonId: "big-bounce", people: [], best: [] }]);
  await ada.say({ type: "updateBillboard", billboardId: banner!.id, gameId: "hush" });
  assert.equal(banners()[0]!.gameId, "big-bounce");

  const from = bob.last("welcome")!.self;
  await bob.call("banner.enter", { banner: banner!.id });
  assert.deepEqual(ada.last("addonLeap"), { type: "addonLeap", roomId: CHAMBER_ROOM_ID, address: bob.last("welcome")!.self.address, banner: banner!.id, out: false });
  later(1500);
  assert.ok(isGameWorldRoomId(bob.room), bob.room);
  assert.equal(ada.last("addonAway")!.boards[0].people.length, 1);
  // Into the other way to play it: still in the banner, and out of it in the end.
  const world = bob.room;
  assert.deepEqual([bob.last("addonPlace")!.choose, bob.last("addonPlace")!.game.mode], [true, "standard"]);
  assert.equal(await bob.call("place.mode", { mode: "infinite" }), null);
  assert.deepEqual([bob.room, bob.last("addonPlace")!.choose, bob.last("addonPlace")!.game.mode], [world, undefined, "infinite"]);
  ada.sent = [];
  await bob.call("game.leave");
  assert.equal(bob.room, CHAMBER_ROOM_ID);
  const self = bob.last("welcome")!.self;
  assert.deepEqual([self.x, self.z], [from.x, from.z]);
  const heard = ada.sent.map((m) => m.type).filter((x) => x === "addonLeap" || x === "playerJoined");
  assert.deepEqual(heard, ["addonLeap", "playerJoined"], "the leap first: nobody sees them stand there before it");

  // Another game behind it, and then no banner at all.
  later(1000);
  await admin.say({ type: "updateBillboard", billboardId: banner!.id, gameId: "hush" });
  assert.equal(wire().gameId, "hush");
  assert.equal(bob.last("addonAway")!.boards[0].addonId, "hush");
  later(1000);
  await admin.say({ type: "removeObstacle", x: 0, z: -2, y: 0 });
  assert.deepEqual(banners(), []);
  assert.equal(bob.last("addonAway")!.boards, undefined);
  // Somebody far away, or without a banner, goes nowhere.
  await bob.call("banner.enter", { banner: banner!.id });
  assert.deepEqual([bob.last("addonResult")!.ok, bob.last("addonResult")!.reason], [false, "not-here"]);
  for (const p of [admin, ada, bob]) p.close();
});

test("a game of the Experience Hall behind a banner: in, a choice, out again, and gone when it is closed", async () => {
  const { patchAdminRuntimeSettings } = await import("../src/adminRuntimeSettingsStore.js");
  const { connectedFeaturesChanged } = await import("../src/rooms.js");
  const admin = connect([...ADMIN_ADDRESSES][0]!, CHAMBER_ROOM_ID, { x: 0, z: 3 });
  const [ada, bob] = [connect(ADA, CHAMBER_ROOM_ID, { x: 1, z: 1 }), connect(BOB, CHAMBER_ROOM_ID, { x: 2, z: 1 })];
  const guest = connect("guest:banner", CHAMBER_ROOM_ID, { x: 3, z: 1 });
  later(1000);
  await admin.say({ type: "placeBillboard", kind: "game", x: 0, z: -2, orientation: "horizontal", gameId: "hall:nothing" });
  later(1000);
  await admin.say({ type: "placeBillboard", kind: "game", x: 0, z: -2, orientation: "horizontal", gameId: "hall:color-call" });
  const banner = getBillboardsForRoom(CHAMBER_ROOM_ID).find((b) => b.billboardKind === "game")!;
  assert.equal(banner.gameId, "hall:color-call");
  for (const p of [ada, guest]) assert.deepEqual(p.last("addonAway")!.boards, [{ addonId: "hall:color-call", people: [], best: [] }]);
  await guest.call("banner.enter", { banner: banner.id });
  assert.ok(!ada.last("addonLeap") && guest.room === CHAMBER_ROOM_ID);

  const from = bob.last("welcome")!.self;
  const run = () => bob.sent.filter((m) => m.type === "hall" && m.kind === "run").at(-1)!.run;
  assert.equal(await bob.call("banner.enter", { banner: banner.id }), null);
  assert.deepEqual([ada.last("addonLeap")!.banner, ada.last("addonLeap")!.out], [banner.id, false]);
  later(1500);
  assert.match(bob.room, /^xp-/);
  assert.deepEqual([run().phase, run().door], ["choose", banner.id]);
  later(1500);
  assert.equal(ada.last("addonAway")!.boards[0].people.length, 1);
  assert.ok(!JSON.stringify(ada.sent).includes(bob.room), "nobody hears which room it is");
  ada.sent = [];
  await bob.say({ type: "hall", op: "leave" });
  assert.equal(bob.room, CHAMBER_ROOM_ID);
  const self = bob.last("welcome")!.self;
  assert.deepEqual([self.x, self.z], [from.x, from.z]);
  assert.deepEqual(ada.sent.map((m) => m.type).filter((x) => x === "addonLeap" || x === "playerJoined"), ["addonLeap", "playerJoined"]);
  assert.deepEqual([bob.last("addonLeap")!.out, bob.last("addonLeap")!.banner], [true, banner.id]);

  // For admins only: for everybody else there is nothing behind it.
  patchAdminRuntimeSettings({ "hall:color-call": "admin" });
  connectedFeaturesChanged();
  assert.deepEqual([ada, guest, admin].map((p) => p.last("addonAway")!.boards?.length ?? 0), [0, 0, 1]);
  later(1000);
  await bob.call("banner.enter", { banner: banner.id });
  later(1500);
  assert.equal(bob.room, CHAMBER_ROOM_ID);
  patchAdminRuntimeSettings({ "hall:color-call": "on" });
  connectedFeaturesChanged();
  assert.equal(ada.last("addonAway")!.boards.length, 1);
  later(1000);
  await admin.say({ type: "removeObstacle", x: 0, z: -2, y: 0 });
  for (const p of [admin, ada, bob, guest]) p.close();
});

test("a guest in a private home is still a guest after the game", async () => {
  const ada = connect(ADA);
  await ada.say({ type: "homes", a: "create", layout: "garden", palette: "sea", name: "Test nest" });
  const home = ada.room;
  assert.notEqual(home, CHAMBER_ROOM_ID);
  await ada.say({ type: "homes", a: "door", door: "everyone" });
  await ada.say({ type: "friendsSettings", availability: "open" });
  let bob = connect(BOB);
  await bob.say({ type: "homes", a: "knock", address: ADA });
  await ada.say({ type: "homes", a: "answer", address: BOB, open: true });
  await bob.say({ type: "homes", a: "enter", address: ADA });
  assert.equal(bob.room, home);

  const play = async (): Promise<void> => {
    assert.equal(await bob.call("place.enter", { addonId: "hush" }), null);
    later(1500);
    assert.ok(isGameWorldRoomId(bob.room), bob.room);
  };
  await play();
  await bob.call("game.leave");
  assert.equal(bob.room, home);

  // The connection is lost in the middle, and they stay in the game for longer than a lost connection keeps a door open.
  await play();
  bob.close();
  const back = resolveResumeLogin(BOB);
  bob = connect(BOB, back.roomId, back.spawn);
  assert.ok(isGameWorldRoomId(bob.room), "back into the game");
  // In steps: all ticks within one see its end.
  for (let i = 0; i < 24; i++) later(30_000);
  assert.ok(isGameWorldRoomId(bob.room), "it is over, and they look at how far they got");
  assert.ok(bob.last("addonNews")!.rooms.length === 3);
  await bob.call("game.leave");
  assert.equal(bob.room, home);

  // Shown out while they play: then they do not come back in.
  await play();
  await ada.say({ type: "homes", a: "showOut", address: BOB });
  await bob.call("game.leave");
  assert.equal(bob.room, CHAMBER_ROOM_ID);
  await ada.say({ type: "deleteRoom", roomId: home });
  ada.close();
  bob.close();
});
