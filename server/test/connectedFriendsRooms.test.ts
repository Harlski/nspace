/** Friends and parties through the real room code: coming along, availability and the usual refusals. */
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { after, before } from "node:test";
import type { WebSocket } from "ws";
import { ADMIN_ADDRESSES } from "../src/config.js";
import { CHAMBER_ROOM_ID, HUB_ROOM_ID, PIXEL_ROOM_ID } from "../src/roomLayouts.js";
import { DATA_FOLDER } from "../src/dataFolder.js";

// With membership on, visits from the Online menu are counted. Set before the stores load.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nspace-friends-"));
process.env.CAMPAIGN_STORE_SQLITE_PATH = path.join(dir, "campaigns.sqlite");
process.env.ADMIN_RUNTIME_SETTINGS_FILE = path.join(dir, "settings.json");
fs.writeFileSync(process.env.ADMIN_RUNTIME_SETTINGS_FILE, JSON.stringify({ settings: { membershipMode: "on", friendsMode: "on" } }));
const { addClient, getWalletCurrentRoomId } = await import("../src/rooms.js");

// One test makes a room, and rooms have no path of their own.
const roomsFile = path.join(DATA_FOLDER, "rooms.json");
const roomsBefore = fs.existsSync(roomsFile) ? fs.readFileSync(roomsFile) : null;

type WireMsg = { type: string; [k: string]: any };
class FakeSocket extends EventEmitter {
  readyState = 1;
  sent: WireMsg[] = [];
  send(data: string): void {
    this.sent.push(JSON.parse(data) as WireMsg);
  }
  close(): void {
    this.readyState = 3;
    this.emit("close");
  }
  last(type: string): WireMsg | undefined {
    return this.sent.findLast((m) => m.type === type);
  }
}

const ANNA = "NQ07 0000 0000 0000 0000 0000 0000 0000 0001";
const BEN = "NQ07 0000 0000 0000 0000 0000 0000 0000 0002";
let anna: FakeSocket;
let ben: FakeSocket;

function join(address: string, roomId: string, flags = {}): FakeSocket {
  const sock = new FakeSocket();
  addClient(roomId, sock as unknown as WebSocket, address, undefined, flags);
  return sock;
}
async function say(who: FakeSocket, type: string, more: object = {}): Promise<void> {
  who.sent = [];
  who.emit("message", JSON.stringify({ type, ...more }));
  await new Promise((r) => setImmediate(r));
}

before(async () => {
  anna = join(ANNA, HUB_ROOM_ID);
  ben = join(BEN, CHAMBER_ROOM_ID);
  await say(anna, "friendsAdd", { address: BEN });
  await say(ben, "friendsAccept", { address: ANNA });
  await say(anna, "friendsInvite", { address: BEN });
  const { id } = ben.last("friendsState")!.invites[0];
  await say(ben, "friendsInviteAccept", { id });
});
after(() => {
  anna.close();
  ben.close();
  if (roomsBefore) fs.writeFileSync(roomsFile, roomsBefore);
  else fs.rmSync(roomsFile, { force: true });
  fs.rmSync(dir, { recursive: true, force: true });
  // The rooms module keeps timers running.
  setTimeout(() => process.exit(), 100);
});

test("joining a party moves nobody; saying yes to the trip does", async () => {
  assert.equal(getWalletCurrentRoomId(BEN), CHAMBER_ROOM_ID);
  const { party } = ben.last("friendsState")!;
  assert.equal(party.canTravel, true);
  await say(anna, "friendsMeet");
  assert.equal(ben.last("friendsMeet")!.place, party.place);
  assert.equal(getWalletCurrentRoomId(BEN), CHAMBER_ROOM_ID);
  await say(ben, "friendsTravel", { place: "Somewhere else" });
  assert.equal(ben.last("friendsNotice")!.key, "friends.notice.leaderMoved");
  assert.equal(getWalletCurrentRoomId(BEN), CHAMBER_ROOM_ID);
  await say(ben, "friendsTravel", { place: party.place, destination: party.destination });
  assert.equal(getWalletCurrentRoomId(BEN), HUB_ROOM_ID);
  assert.equal(ben.last("friendsState")!.party.canTravel, false, "already together");
  await say(ben, "listOnlinePlayers");
  assert.equal(ben.last("onlinePlayers")!.visitsLeft, 3, "coming along is free");
});

test("the party hears when the leader goes on", async () => {
  ben.sent = [];
  await say(anna, "joinRoom", { roomId: CHAMBER_ROOM_ID });
  assert.equal(ben.last("friendsState")!.party.canTravel, true);
});

test("the Online menu and Go follow availability", async () => {
  const row = async (): Promise<WireMsg | undefined> => {
    await say(ben, "listOnlinePlayers");
    return ben.last("onlinePlayers")!.players.find((p: WireMsg) => p.address === ANNA);
  };
  assert.equal((await row())!.canJoin, true);
  await say(anna, "friendsSettings", { availability: "busy" });
  assert.deepEqual([(await row())!.canJoin, (await row())!.roomName], [false, null]);
  await say(ben, "joinPlayer", { address: ANNA });
  assert.equal(ben.last("joinRoomFailed")!.reason, "forbidden");
  await say(anna, "friendsSettings", { availability: "hidden" });
  assert.equal(await row(), undefined);
  await say(ben, "joinPlayer", { address: ANNA });
  assert.equal(ben.last("joinRoomFailed")!.reason, "not_found");
  assert.equal(getWalletCurrentRoomId(BEN), HUB_ROOM_ID);
  await say(anna, "friendsSettings", { availability: "friends" });
  await say(ben, "joinPlayer", { address: ANNA });
  assert.equal(getWalletCurrentRoomId(BEN), CHAMBER_ROOM_ID);
  await say(ben, "listOnlinePlayers");
  assert.equal(ben.last("onlinePlayers")!.visitsLeft, 2, "Go still counts");
});

test("a private room stays private, also for an admin in the party", async () => {
  const [ADMIN] = [...ADMIN_ADDRESSES];
  const admin = join(ADMIN!, HUB_ROOM_ID);
  await say(anna, "createRoom", { displayName: "Hideout", widthTiles: 10, heightTiles: 10, isPublic: false });
  const made = getWalletCurrentRoomId(ANNA)!;
  assert.notEqual(made, CHAMBER_ROOM_ID);
  await new Promise((r) => setTimeout(r, 3000)); // the rate limit
  await say(anna, "friendsAdd", { address: ADMIN });
  await say(admin, "friendsAccept", { address: ANNA });
  await say(anna, "friendsInvite", { address: ADMIN });
  await say(admin, "friendsInviteAccept", { id: admin.last("friendsState")!.invites[0].id });
  const s = admin.last("friendsState")!;
  assert.deepEqual([s.party.place, s.party.canTravel, s.friends[0].place], [null, false, null]);
  assert.ok(!JSON.stringify(s).includes(made) && !JSON.stringify(s).includes("Hideout"));
  await say(admin, "friendsTravel", { place: "Hideout" });
  assert.equal(getWalletCurrentRoomId(ADMIN!), HUB_ROOM_ID);
  admin.close();
});

test("watching a stream is not being there", async () => {
  await say(anna, "joinRoom", { roomId: PIXEL_ROOM_ID });
  const stream = join(BEN, PIXEL_ROOM_ID, { streamObserver: true });
  await say(stream, "friendsList");
  assert.equal(stream.last("friendsState"), undefined);
  stream.close();
  await say(ben, "friendsList");
  assert.equal(ben.last("friendsState")!.party.members.length, 3, "Ben is still in the party");
});
