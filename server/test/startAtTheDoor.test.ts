/** The server says where a player appears: behind the door they took, where they just were, or at the room's start. */
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { mock } from "node:test";
import { WebSocket } from "ws";
import { startRealServer, type RealServer } from "./realServer.js";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "start-at-the-door-"));
process.env.ADMIN_RUNTIME_SETTINGS_FILE = path.join(dir, "settings.json");
process.env.PLAYER_LAST_SESSION_STORE_FILE = path.join(dir, "sessions.json");
process.env.LAND_SQLITE_PATH = path.join(dir, "land.sqlite");
process.env.SHAPER_ENABLED = "admin";
process.env.WILDS_ENABLED = "1";

const { patchAdminRuntimeSettings } = await import("../src/adminRuntimeSettingsStore.js");
const { signSession } = await import("../src/auth.js");
const { ADMIN_ADDRESSES } = await import("../src/config.js");
const { COSMETIC_GALLERY_DEFAULT_SPAWN, COSMETIC_GALLERY_ROOM_ID } = await import("../src/cosmeticGallery.js");
const { createInvite } = await import("../src/directInvite/store.js");
const { PLAYER_RECONNECT_GRACE_MS, setPlayerLastSession } = await import("../src/playerLastSessionStore.js");
const {
  CANVAS_ROOM_ID,
  CHAMBER_DEFAULT_SPAWN,
  CHAMBER_ROOM_ID,
  HUB_ROOM_ID,
  PIXEL_DEFAULT_SPAWN,
  PIXEL_ROOM_ID,
  getDoorsForRoom,
  hasRoom,
  listRoomDefinitions,
} = await import("../src/roomLayouts.js");
const { createDynamicRoom, softDeleteDynamicRoom } = await import("../src/roomRegistry.js");
const { addClient, arrivesThroughDoor, directInviteOnCreated, resolveResumeLogin, startRoomTick } = await import(
  "../src/rooms.js"
);
const { WILDS_HUB_DOOR, WILDS_ROOM_ID, WILDS_SPAWN, WILDS_ZONES } = await import("../src/wilds/index.js");

type Tile = { x: number; z: number };
type Door = Tile & { targetRoomId: string; spawnX: number; spawnZ: number };
type WireMsg = { type: string; [k: string]: any };

class FakeSocket extends EventEmitter {
  readyState = 1;
  sent: WireMsg[] = [];
  /** Where the server last said this player is: room, x, z. */
  place: [string, number, number] = ["", 0, 0];
  doors: Door[] = [];
  constructor(readonly address: string) {
    super();
  }
  send(data: string): void {
    const m = JSON.parse(data) as WireMsg;
    this.sent.push(m);
    if (m.type === "welcome") {
      this.place = [m.roomId, m.self.x, m.self.z];
      this.doors = m.doors;
    } else if (["state", "stateDelta", "poseHeartbeat"].includes(m.type)) {
      const self = m.players.find((p: { address: string }) => p.address === this.address);
      if (self) this.place = [this.place[0], self.x, self.z];
    }
  }
  close(): void {
    this.readyState = 3;
    this.emit("close");
  }
  async say(msg: WireMsg): Promise<void> {
    this.emit("message", JSON.stringify(msg));
    await settle();
  }
  last(type: string): WireMsg | undefined {
    return this.sent.findLast((m) => m.type === type);
  }
}

const ADMIN = [...ADMIN_ADDRESSES][0]!.replace(/\s/g, "");
const HUB_START = [CHAMBER_ROOM_ID, CHAMBER_DEFAULT_SPAWN.x, CHAMBER_DEFAULT_SPAWN.z];
const FIELD_ROOM_ID = getDoorsForRoom(HUB_ROOM_ID)[3]!.targetRoomId;
/** The start of a room without a start of its own: its middle. */
const middle = (roomId: string): unknown[] => [roomId, 0, 0];

let players = 0;
const newWallet = (): string => `NQ07STARTATTHEDOOR0000000000000${String(++players).padStart(5, "0")}`;
const open: FakeSocket[] = [];
function enter(roomId: string, at?: Tile, address = newWallet()): FakeSocket {
  const sock = new FakeSocket(address);
  addClient(roomId, sock as unknown as WebSocket, address, at);
  open.push(sock);
  return sock;
}
const settle = (ms = 120): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** What a connection asks for, and where it ends up. */
async function connect(address: string, query: Record<string, string | number>): Promise<[WebSocket, FakeSocket]> {
  const token = signSession(address, server.secret);
  const search = new URLSearchParams({ token, ...query } as Record<string, string>);
  const ws = new WebSocket(`ws://${server.host}/ws?${search}`);
  const seen = new FakeSocket(address);
  await new Promise<void>((resolve, reject) => {
    ws.on("message", (raw) => {
      seen.send(String(raw));
      if (seen.last("welcome")) resolve();
    });
    ws.on("close", (code, why) => reject(new Error(`closed ${code} ${why}`)));
    ws.on("error", reject);
  });
  return [ws, seen];
}
async function newPlayer(): Promise<string> {
  const address = newWallet();
  const saved = await fetch(`http://${server.host}/api/player-profile/username`, {
    method: "PUT",
    headers: { "content-type": "application/json", authorization: `Bearer ${signSession(address, server.secret)}` },
    body: JSON.stringify({ username: `door${players}` }),
  });
  assert.equal(saved.status, 200);
  return address;
}

let server: RealServer;
test.before(async () => {
  server = await startRealServer("start-at-the-door");
  patchAdminRuntimeSettings({ landMode: "on" });
  mock.timers.enable({ apis: ["Date"], now: Date.now() });
  startRoomTick();
});
test.afterEach(() => open.splice(0).forEach((s) => s.close()));
// The world's own timers would keep this file running. The result is already out by then.
test.after(() => {
  server.stop();
  fs.rmSync(dir, { recursive: true, force: true });
  setTimeout(() => process.exit(), 100);
});

test("every door leads to its other side, for whoever is at it", () => {
  let seen = 0;
  for (const { id } of listRoomDefinitions()) {
    const address = newWallet();
    const inside = enter(id, undefined, address);
    if (inside.place[0] !== id) continue;
    for (const door of inside.doors) {
      const other = { x: door.spawnX, z: door.spawnZ };
      const from = (x: number, z: number, roomId = id, disconnectedAt = Date.now()): boolean => {
        setPlayerLastSession(address, { roomId, x, z, disconnectedAt });
        return arrivesThroughDoor(address, door.targetRoomId, other);
      };
      const label = `${id} to ${door.targetRoomId}`;
      assert.equal(from(door.x, door.z), true, label);
      assert.equal(from(door.x + 5, door.z - 5), true, `${label}, a second away`);
      assert.equal(from(door.x + 6, door.z), false, `${label}, further away`);
      assert.equal(from(door.x, door.z, "another-room"), false, `${label}, from another room`);
      assert.equal(from(door.x, door.z, id, Date.now() - PLAYER_RECONNECT_GRACE_MS - 1), false, `${label}, long ago`);
      from(door.x, door.z);
      assert.equal(arrivesThroughDoor(address, door.targetRoomId, { x: other.x + 1, z: other.z }), false, label);
      assert.equal(arrivesThroughDoor(address, id, other), false, label);
      assert.deepEqual(enter(door.targetRoomId, other, address).place, [door.targetRoomId, other.x, other.z], label);
      seen++;
    }
  }
  assert.ok(seen >= 9, `${seen} doors`);
  assert.equal(arrivesThroughDoor(newWallet(), HUB_ROOM_ID, { x: 12, z: 0 }), false, "somebody new");
});

test("a connection through a door, and back", async () => {
  const address = await newPlayer();
  const [there] = getDoorsForRoom(CHAMBER_ROOM_ID) as [Door];
  const [first, hub] = await connect(address, { room: CHAMBER_ROOM_ID });
  assert.deepEqual(hub.place, HUB_START);
  const [second, commons] = await connect(address, { room: HUB_ROOM_ID, sx: there.spawnX, sz: there.spawnZ });
  assert.deepEqual(commons.place, [HUB_ROOM_ID, there.spawnX, there.spawnZ]);
  second.send(JSON.stringify({ type: "moveTo", x: 9, z: 0, layer: 0 }));
  await settle(1200);
  const back = getDoorsForRoom(HUB_ROOM_ID)[0]!;
  const [third, again] = await connect(address, { room: CHAMBER_ROOM_ID, sx: back.spawnX, sz: back.spawnZ });
  assert.deepEqual(again.place, [CHAMBER_ROOM_ID, back.spawnX, back.spawnZ]);
  for (const ws of [first, second, third]) ws.terminate();
});

test("a connection with any other tile starts where the room starts", async () => {
  const door = getDoorsForRoom(HUB_ROOM_ID)[2]!;
  const pixelStart = [PIXEL_ROOM_ID, PIXEL_DEFAULT_SPAWN.x, PIXEL_DEFAULT_SPAWN.z];
  for (const [query, start] of [
    [{ room: CHAMBER_ROOM_ID, sx: 3, sz: 3 }, HUB_START],
    [{ room: CHAMBER_ROOM_ID, sx: CHAMBER_DEFAULT_SPAWN.x, sz: CHAMBER_DEFAULT_SPAWN.z }, HUB_START],
    [{ room: CHAMBER_ROOM_ID, sx: "here", sz: "" }, HUB_START],
    [{ room: HUB_ROOM_ID, sx: 5, sz: 5 }, middle(HUB_ROOM_ID)],
    [{ room: PIXEL_ROOM_ID, sx: door.spawnX, sz: door.spawnZ }, pixelStart],
    [{ room: "no-such-room", sx: 5, sz: 5 }, middle(HUB_ROOM_ID)],
  ] as const) {
    const [ws, seen] = await connect(await newPlayer(), query);
    assert.deepEqual(seen.place, start, JSON.stringify(query));
    ws.terminate();
  }
});

test("a lost connection brings a player back to where they were, whatever tile comes with it", async () => {
  const address = await newPlayer();
  const [first] = await connect(address, { room: CHAMBER_ROOM_ID });
  first.send(JSON.stringify({ type: "moveTo", x: -5, z: 3, layer: 0 }));
  await settle(1200);
  first.terminate();
  await settle();
  for (const query of [{ resume: 1 }, { resume: 1, sx: 3, sz: 3 }]) {
    const [ws, seen] = await connect(address, { room: HUB_ROOM_ID, ...query });
    assert.deepEqual(seen.place, [CHAMBER_ROOM_ID, -5, 3]);
    ws.terminate();
    await settle();
  }
});

test("back in the room they just left, a player is where they were, and later at its start", () => {
  const address = newWallet();
  enter(HUB_ROOM_ID, { x: 4, z: 7 }, address).close();
  assert.deepEqual(resolveResumeLogin(address), { roomId: HUB_ROOM_ID, spawn: { x: 4, y: 0, z: 7 } });
  const again = enter(HUB_ROOM_ID, undefined, address);
  assert.deepEqual(again.place, [HUB_ROOM_ID, 4, 7]);
  again.close();
  mock.timers.tick(PLAYER_RECONNECT_GRACE_MS + 1);
  assert.deepEqual(enter(HUB_ROOM_ID, undefined, address).place, middle(HUB_ROOM_ID));
});

test("a room that does not exist brings a player to the Commons", async () => {
  for (const roomId of ["no-such-room", "wc-match-none", "invite-lobby-none"]) {
    const sock = enter(roomId, { x: 5, z: 5 });
    assert.deepEqual(sock.place, middle(HUB_ROOM_ID), roomId);
    await sock.say({ type: "joinRoom", roomId });
    assert.deepEqual(sock.place, middle(HUB_ROOM_ID), roomId);
    sock.close();
  }
  assert.equal(enter("invite-lobby-none").last("directInviteError")?.code, "expired");
});

test("the Rooms menu leads to the start of a room, and nowhere from the room itself", async () => {
  const sock = enter(CHAMBER_ROOM_ID, { x: 3, z: 3 });
  await sock.say({ type: "joinRoom", roomId: CHAMBER_ROOM_ID, x: 1, z: 1 });
  assert.deepEqual(sock.place, [CHAMBER_ROOM_ID, 3, 3]);
  assert.equal(sock.last("joinRoomFailed")?.reason, "same_room");
  await sock.say({ type: "joinRoom", roomId: PIXEL_ROOM_ID, x: 5, z: 5 });
  assert.deepEqual(sock.place, [PIXEL_ROOM_ID, PIXEL_DEFAULT_SPAWN.x, PIXEL_DEFAULT_SPAWN.z]);
});

test("Go to a player leads to them, unless they are here already", async () => {
  const friend = enter(HUB_ROOM_ID, { x: 6, z: 6 });
  const sock = enter(CHAMBER_ROOM_ID);
  await sock.say({ type: "joinPlayer", address: friend.address });
  assert.equal(sock.place[0], HUB_ROOM_ID);
  assert.ok(Math.max(Math.abs(sock.place[1] - 6), Math.abs(sock.place[2] - 6)) <= 2, String(sock.place));
  const here = enter(HUB_ROOM_ID, { x: -6, z: -6 });
  await here.say({ type: "joinPlayer", address: friend.address });
  assert.deepEqual(here.place, [HUB_ROOM_ID, -6, -6]);
  assert.deepEqual(here.last("joinRoomFailed"), { type: "joinRoomFailed", roomId: "", reason: "same_room" });
});

test("a teleporter leads to its destination while there is one", async () => {
  const size = { minX: -4, maxX: 4, minZ: -4, maxZ: 4 };
  const made = createDynamicRoom(size, new Set(), ADMIN, 9, "Doors", true);
  assert.ok(made.ok);
  const builder = enter(HUB_ROOM_ID, { x: 4, z: 4 }, ADMIN);
  await builder.say({ type: "placePendingTeleporter", x: 5, z: 4 });
  mock.timers.tick(1000);
  await builder.say({ type: "configureTeleporter", x: 5, z: 4, destRoomId: made.id, destX: 1, destZ: 1 });
  const goes = enter(HUB_ROOM_ID, { x: 5, z: 4 });
  await goes.say({ type: "enterPortal" });
  assert.deepEqual(goes.place, [made.id, 1, 1]);
  goes.close();
  assert.ok(softDeleteDynamicRoom(made.id, ADMIN, true));
  assert.equal(hasRoom(made.id), false);
  const stays = enter(HUB_ROOM_ID, { x: 5, z: 4 });
  await stays.say({ type: "enterPortal" });
  assert.deepEqual(stays.place, [HUB_ROOM_ID, 5, 4]);
  assert.equal(stays.last("joinRoomFailed")?.reason, "not_found");
  assert.match(stays.last("chat")?.text, /is gone/);
});

test("the Wilds: in by teleporter, back through the west door", async () => {
  const sock = enter(CHAMBER_ROOM_ID, { x: -3, z: -2 });
  await sock.say({ type: "enterPortal" });
  assert.deepEqual(sock.place, [WILDS_ROOM_ID, WILDS_HUB_DOOR.x, WILDS_HUB_DOOR.z]);
  const west = sock.doors[0]!;
  assert.deepEqual([west.targetRoomId, west.spawnX, west.spawnZ], [CHAMBER_ROOM_ID, -3, -2]);
  sock.close();
  assert.equal(arrivesThroughDoor(sock.address, CHAMBER_ROOM_ID, { x: -3, z: -2 }), true);
  const second = WILDS_ZONES.find((z) => z.index === 2)!.roomId;
  setPlayerLastSession(sock.address, { roomId: second, x: WILDS_HUB_DOOR.x, z: WILDS_HUB_DOOR.z });
  assert.equal(arrivesThroughDoor(sock.address, WILDS_ROOM_ID, WILDS_SPAWN), true, "from zone 2 to zone 1");
  assert.equal(arrivesThroughDoor(sock.address, CHAMBER_ROOM_ID, { x: -3, z: -2 }), false);
});

test("back from The Shaper", async () => {
  const sock = enter(HUB_ROOM_ID, { x: 4, z: 4 }, ADMIN);
  await sock.say({ type: "joinRoom", roomId: COSMETIC_GALLERY_ROOM_ID });
  assert.deepEqual(sock.place, [
    COSMETIC_GALLERY_ROOM_ID,
    COSMETIC_GALLERY_DEFAULT_SPAWN.x,
    COSMETIC_GALLERY_DEFAULT_SPAWN.z,
  ]);
  await sock.say({ type: "returnFromShaper" });
  assert.deepEqual(sock.place, [HUB_ROOM_ID, 4, 4]);
});

test("a Play Space takes in its host while it is open", async () => {
  const address = newWallet();
  const host = enter(HUB_ROOM_ID, { x: 4, z: 4 }, address);
  const invite = createInvite({ hostWallet: address, hostOriginRoomId: HUB_ROOM_ID, activity: "worldcup-match", templateId: "" });
  directInviteOnCreated(invite);
  await host.say({ type: "joinRoom", roomId: invite.lobbyRoomId });
  assert.equal(host.place[0], invite.lobbyRoomId);
  const states = (): number => host.sent.filter((m) => m.type === "directInviteState").length;
  const before = states();
  const here = [...host.place];
  await host.say({ type: "joinRoom", roomId: invite.lobbyRoomId });
  assert.deepEqual(host.place, here);
  assert.ok(states() > before, "asking again brings the state again");
  await host.say({ type: "cancelDirectInvite" });
  assert.deepEqual(host.place, [HUB_ROOM_ID, 4, 4]);
  const closed = enter(invite.lobbyRoomId, undefined, address);
  assert.equal(closed.place[0], HUB_ROOM_ID);
  assert.equal(closed.last("directInviteError")?.code, "expired");
});

test("a match takes in its two players, and spectators through the portal", async () => {
  const [a, b, watcher, late] = [1, 2, 3, 4].map((x) => enter(FIELD_ROOM_ID, { x, z: 6 })) as [
    FakeSocket,
    FakeSocket,
    FakeSocket,
    FakeSocket,
  ];
  await a.say({ type: "setChallenge", active: true });
  await b.say({ type: "acceptChallenge", targetAddress: a.address });
  mock.timers.tick(b.last("matchCountdown")!.durationMs + 1);
  await settle();
  const pitch = a.place[0];
  assert.notEqual(pitch, FIELD_ROOM_ID);
  assert.equal(b.place[0], pitch);

  assert.deepEqual(enter(pitch, { x: 0, z: 0 }).place, middle(HUB_ROOM_ID));
  await late.say({ type: "joinRoom", roomId: pitch });
  assert.deepEqual(late.place, [FIELD_ROOM_ID, 4, 6]);

  await watcher.say({ type: "requestSpectate", matchId: pitch });
  const seat = [...watcher.place];
  assert.equal(seat[0], pitch);
  await watcher.say({ type: "joinRoom", roomId: "no-such-room" });
  await watcher.say({ type: "moveTo", x: 0, z: 0, layer: 0 });
  await settle(500);
  assert.deepEqual(watcher.place, seat, "still watching");
  await watcher.say({ type: "leaveMatch" });
  assert.deepEqual(watcher.place, [FIELD_ROOM_ID, 3, 6]);

  await a.say({ type: "joinRoom", roomId: "no-such-room" });
  assert.equal(a.place[0], pitch, "a room that does not exist does not end the match");
  await a.say({ type: "leaveMatch" });
  assert.deepEqual(a.place, [FIELD_ROOM_ID, 1, 6]);
});
