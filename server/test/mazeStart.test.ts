/** Everyone starts the maze at its start. */
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import test, { mock } from "node:test";
import type { WebSocket } from "ws";

process.env.SHAPER_ENABLED = "admin";

const { ADMIN_ADDRESSES } = await import("../src/config.js");
const { COSMETIC_GALLERY_ROOM_ID } = await import("../src/cosmeticGallery.js");
const { createInvite } = await import("../src/directInvite/store.js");
const { setPlayerLastSession } = await import("../src/playerLastSessionStore.js");
const { CANVAS_ROOM_ID, HUB_MAZE_EXIT_SPAWN, HUB_ROOM_ID, MAZE_START, getDoorsForRoom, getRoomBaseBounds } =
  await import("../src/roomLayouts.js");
const { addClient, directInviteOnCreated, resolveResumeLogin, startRoomTick } = await import("../src/rooms.js");

type WireMsg = { type: string; [k: string]: any };

class FakeSocket extends EventEmitter {
  readyState = 1;
  sent: WireMsg[] = [];
  /** Where the server last said this player is: room, x, z. */
  place: [string, number, number] = ["", 0, 0];
  private address = "";
  send(data: string): void {
    const m = JSON.parse(data) as WireMsg;
    this.sent.push(m);
    if (m.type === "welcome") {
      this.address = m.self.address;
      this.place = [m.roomId, m.self.x, m.self.z];
    } else if (m.type === "state") {
      const self = m.players.find((p: { address: string }) => p.address === this.address);
      if (self) this.place = [this.place[0], self.x, self.z];
    }
  }
  close(): void {
    this.readyState = 3;
    this.emit("close");
  }
  say(msg: WireMsg): void {
    this.emit("message", JSON.stringify(msg));
  }
}

const ADMIN = [...ADMIN_ADDRESSES][0]!;
const START = [CANVAS_ROOM_ID, MAZE_START.x, MAZE_START.z];
const OUTSIDE = [HUB_ROOM_ID, HUB_MAZE_EXIT_SPAWN.x, HUB_MAZE_EXIT_SPAWN.z];
const bounds = getRoomBaseBounds(CANVAS_ROOM_ID);
const TILES = [
  { x: 0, z: 0 },
  { x: bounds.minX + 1, z: bounds.minZ + 1 },
  { x: bounds.maxX - 1, z: bounds.minZ + 1 },
];

let players = 0;
const newWallet = (): string => `NQ07 MAZESTART00000000000000000000${String(++players).padStart(2, "0")}`;
const open: FakeSocket[] = [];
function enter(roomId: string, at?: { x: number; z: number }, address = newWallet()): FakeSocket {
  const sock = new FakeSocket();
  addClient(roomId, sock as unknown as WebSocket, address, at);
  open.push(sock);
  return sock;
}
const settle = (ms = 150): Promise<void> => new Promise((r) => setTimeout(r, ms));

mock.timers.enable({ apis: ["Date"], now: Date.now() });
startRoomTick();

test.afterEach(() => open.splice(0).forEach((s) => s.close()));
// The world's own timers would keep this file running. The result is already out by then.
test.after(() => setTimeout(() => process.exit(), 100));

test("through the door in the Commons", () => {
  const door = getDoorsForRoom(HUB_ROOM_ID).find((d) => d.targetRoomId === CANVAS_ROOM_ID)!;
  assert.deepEqual(enter(CANVAS_ROOM_ID, { x: door.spawnX, z: door.spawnZ }).place, START);
});

test("by link", () => {
  assert.deepEqual(enter(CANVAS_ROOM_ID).place, START);
  for (const at of TILES) assert.deepEqual(enter(CANVAS_ROOM_ID, at).place, START);
  assert.deepEqual(enter(CANVAS_ROOM_ID, TILES[1], ADMIN).place, START, "an admin too");
});

test("from the Rooms menu", async () => {
  for (const address of [newWallet(), ADMIN]) {
    const sock = enter(HUB_ROOM_ID, undefined, address);
    for (let i = 0; i < 2; i++) {
      sock.say({ type: "joinRoom", roomId: CANVAS_ROOM_ID, x: 0, z: 0 });
      await settle();
      assert.deepEqual(sock.place, START);
    }
  }
});

test("after a lost connection", () => {
  for (const at of TILES) {
    const address = newWallet();
    setPlayerLastSession(address.replace(/\s/g, ""), { roomId: CANVAS_ROOM_ID, ...at });
    const { roomId, spawn } = resolveResumeLogin(address);
    const { place } = enter(roomId, spawn, address);
    assert.deepEqual(place, place[0] === CANVAS_ROOM_ID ? START : OUTSIDE);
  }
});

test("nobody can go to a player in the maze", async () => {
  const runner = newWallet();
  enter(CANVAS_ROOM_ID, undefined, runner);
  for (const address of [newWallet(), ADMIN]) {
    const sock = enter(HUB_ROOM_ID, { x: 3, z: 3 }, address);
    sock.say({ type: "joinPlayer", address: runner });
    await settle();
    assert.equal(sock.sent.findLast((m) => m.type === "joinRoomFailed")?.reason, "forbidden");
    assert.deepEqual(sock.place, [HUB_ROOM_ID, 3, 3]);
  }
});

test("back from The Shaper and from a Play Space", async () => {
  const shopper = enter(CANVAS_ROOM_ID, undefined, ADMIN);
  shopper.say({ type: "joinRoom", roomId: COSMETIC_GALLERY_ROOM_ID });
  await settle();
  assert.equal(shopper.place[0], COSMETIC_GALLERY_ROOM_ID);
  shopper.say({ type: "returnFromShaper" });
  await settle();
  assert.deepEqual(shopper.place, START);

  const address = newWallet();
  const host = enter(CANVAS_ROOM_ID, undefined, address);
  const invite = createInvite({ hostWallet: address, hostOriginRoomId: CANVAS_ROOM_ID, activity: "worldcup-match", templateId: "" });
  directInviteOnCreated(invite);
  host.say({ type: "joinRoom", roomId: invite.lobbyRoomId });
  await settle();
  assert.equal(host.place[0], invite.lobbyRoomId);
  host.say({ type: "cancelDirectInvite" });
  await settle();
  assert.deepEqual(host.place, START);
});

test("closed during a round and the break after it, then open again", async () => {
  const comesIn = async (): Promise<unknown[]> => {
    const byLink = enter(CANVAS_ROOM_ID, TILES[0]);
    const byMenu = enter(HUB_ROOM_ID, { x: 3, z: 3 });
    byMenu.say({ type: "joinRoom", roomId: CANVAS_ROOM_ID });
    await settle();
    return [byLink.place, byMenu.place];
  };
  const closed = [OUTSIDE, [HUB_ROOM_ID, 3, 3]];
  const runner = enter(CANVAS_ROOM_ID);
  await settle();
  mock.timers.tick(20_000); // the countdown is over
  await settle();
  assert.ok(runner.sent.some((m) => m.type === "canvasCountdown" && m.text === "GO!"));
  assert.deepEqual(await comesIn(), closed);
  mock.timers.tick(61_000); // the round too
  await settle();
  assert.deepEqual(await comesIn(), closed);
  mock.timers.tick(11_000); // and the break
  await settle(2200); // everyone has been brought outside by then
  assert.deepEqual(await comesIn(), [START, START]);
});
