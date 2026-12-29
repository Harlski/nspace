/** The switches in `/admin/settings` for friends, homes, experiences, the World map and the Experience Hall, through the real room code. */
import "./openConnected.js";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import path from "node:path";
import test, { after } from "node:test";
import type { WebSocket } from "ws";
import { patchAdminRuntimeSettings, type ShaperModeSetting } from "../src/adminRuntimeSettingsStore.js";
import { ADMIN_ADDRESSES } from "../src/config.js";
import { CHAMBER_ROOM_ID } from "../src/roomLayouts.js";
import { addClient, connectedFeaturesChanged, getWalletCurrentRoomId } from "../src/rooms.js";
import { DATA_FOLDER } from "../src/dataFolder.js";

const roomsFile = path.join(DATA_FOLDER, "rooms.json");
const roomsBefore = fs.existsSync(roomsFile) ? fs.readFileSync(roomsFile) : null;
after(() => {
  if (roomsBefore) fs.writeFileSync(roomsFile, roomsBefore);
  // The rooms module keeps timers running.
  setTimeout(() => process.exit(), 100);
});

type Wire = { type: string; [k: string]: any };
class FakeSocket extends EventEmitter {
  readyState = 1;
  sent: Wire[] = [];
  send(data: string): void {
    this.sent.push(JSON.parse(data) as Wire);
  }
  close(): void {
    this.readyState = 3;
    this.emit("close");
  }
  last(type: string, kind?: string): Wire | undefined {
    return this.sent.findLast((m) => m.type === type && (!kind || (m.op ?? m.kind) === kind));
  }
  about = (): Wire[] => this.sent.filter((m) => m.type.startsWith("friends") || m.type === "homes" || m.type === "courses" || m.type === "hall" || m.type.startsWith("atlas"));
  async say(type: string, more: object = {}): Promise<void> {
    this.sent = [];
    this.emit("message", JSON.stringify({ type, ...more }));
    for (let i = 0; i < 3; i++) await new Promise((r) => setImmediate(r));
  }
}
function join(address: string, roomId: string = CHAMBER_ROOM_ID): FakeSocket {
  const sock = new FakeSocket();
  addClient(roomId, sock as unknown as WebSocket, address);
  return sock;
}
function set(mode: ShaperModeSetting): void {
  patchAdminRuntimeSettings({ friendsMode: mode, homesMode: mode, coursesMode: mode, atlasMode: mode, hallMode: mode, "hall:color-call": mode });
  connectedFeaturesChanged();
}

const ANNA = "NQ07 0000 0000 0000 0000 0000 0000 0000 0001";
const BEN = "NQ07 0000 0000 0000 0000 0000 0000 0000 0002";
const ADMIN = [...ADMIN_ADDRESSES][0]!;

test("off, for admins, for everyone", async () => {
  const anna = join(ANNA);
  assert.deepEqual(anna.last("connectedFeatures"), { type: "connectedFeatures", friends: true, homes: true, courses: true, atlas: true, hall: true, hallGames: ["color-call"] });
  await anna.say("homes", { a: "create", layout: "cabin", palette: "sea", name: "Test nest" });
  const home = getWalletCurrentRoomId(ANNA)!;
  await anna.say("courses", { op: "edit" });
  const course = {
    name: "Run", minPlayers: 1, maxPlayers: 1,
    parts: [{ id: "a", kind: "spawn", x: 1, z: 1, team: 0 }],
  };
  await anna.say("courses", { op: "save", rev: 0, course });
  assert.equal(anna.last("courses", "draft")!.course.name, "Run");

  // Off: they hear that it is gone, nothing answers, and the private home stays shut.
  anna.sent = [];
  set("off");
  assert.deepEqual(anna.last("connectedFeatures"), { type: "connectedFeatures", friends: false, homes: false, courses: false, atlas: false, hall: false, hallGames: [] });
  assert.deepEqual(anna.about(), []);
  for (const [type, more] of [["friendsList", {}], ["friendsAdd", { address: BEN }], ["homes", { a: "state" }], ["courses", { op: "edit" }], ["atlasOpen", {}], ["hall", { op: "look" }], ["hall", { op: "play", game: "color-call", mode: "alone" }]] as const) {
    await anna.say(type, more);
    assert.deepEqual(anna.about(), [], type);
  }
  const ben = join(BEN, home);
  assert.equal(getWalletCurrentRoomId(BEN), CHAMBER_ROOM_ID);
  assert.deepEqual(ben.about().map((m) => m.op), ["notice"]);
  await ben.say("joinRoom", { roomId: home });
  assert.equal(ben.last("joinRoomFailed")!.reason, "forbidden");

  // Admins only.
  const admin = join(ADMIN);
  admin.sent = [];
  set("admin");
  assert.equal(admin.last("connectedFeatures")!.homes, true);
  assert.ok(admin.last("friendsState"));
  assert.equal(ben.last("connectedFeatures")!.homes, false);
  await admin.say("friendsPeople");
  assert.deepEqual(admin.last("friendsPeople")!.people, []);
  await admin.say("atlasOpen");
  assert.deepEqual(admin.last("atlas")!.visited, [CHAMBER_ROOM_ID]);
  await ben.say("atlasOpen");
  assert.equal(ben.last("atlas"), undefined);
  await admin.say("hall", { op: "look" });
  assert.ok(admin.last("hall", "games"));
  await ben.say("hall", { op: "look" });
  assert.equal(ben.last("hall"), undefined);

  // Everyone: what was there before is back, without loading the page again.
  anna.sent = [];
  set("on");
  assert.equal(anna.last("homes", "here")!.home.mine, true);
  assert.equal(anna.last("courses", "room")!.canEdit, true);
  await anna.say("courses", { op: "edit" });
  assert.equal(anna.last("courses", "draft")!.course.name, "Run");
  for (const s of [anna, ben, admin]) s.close();
});
