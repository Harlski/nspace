/** The front door of a home in the real room server: codes, reconnects and going back. */
import "./openConnected.js";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import type { WebSocket } from "ws";

import { CHAMBER_ROOM_ID } from "../src/roomLayouts.js";
import { addClient, getRoomLayoutSnapshot, getWalletCurrentRoomId } from "../src/rooms.js";

const ADA = "NQ07 TEST HOME 0000 0000 0000 0000 0000 0001";
const BOB = "NQ07 TEST HOME 0000 0000 0000 0000 0000 0002";
const compact = (a: string) => a.replace(/\s+/g, "");
const ROOMS_JSON = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data", "rooms.json");

type Wire = { type: string; op?: string; [k: string]: unknown };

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
  last(type: string, op?: string): Wire | undefined {
    return this.sent.filter((m) => m.type === type && (op === undefined || m.op === op)).at(-1);
  }
  async say(msg: Record<string, unknown>): Promise<void> {
    this.emit("message", JSON.stringify(msg));
    for (let i = 0; i < 3; i++) await new Promise((r) => setImmediate(r));
  }
}

function connect(address: string, roomId: string = CHAMBER_ROOM_ID): FakeSocket {
  const sock = new FakeSocket();
  addClient(roomId, sock as unknown as WebSocket, address);
  return sock;
}

const before = fs.existsSync(ROOMS_JSON) ? fs.readFileSync(ROOMS_JSON) : null;
test.after(() => {
  if (before) fs.writeFileSync(ROOMS_JSON, before);
  // The rooms module keeps timers running.
  setTimeout(() => process.exit(), 100);
});

test("a new home is furnished, private, and opens only by its door", async () => {
  const ada = connect(ADA);
  await ada.say({ type: "homes", a: "create", layout: "garden", palette: "sea", name: "Test nest" });
  const roomId = getWalletCurrentRoomId(ADA)!;
  assert.notEqual(roomId, CHAMBER_ROOM_ID);
  const look = getRoomLayoutSnapshot(roomId)!;
  assert.ok(look.obstacles.length > 80);
  assert.equal(look.baseFloorColorTiles.length, 14 * 13);
  assert.equal(look.joinSpawn.customized, true);
  assert.equal(ada.last("welcome")!.allowPlaceBlocks, true);
  assert.ok(ada.last("homes", "here")!.home);

  let bob = connect(BOB);
  await bob.say({ type: "joinRoom", roomId: roomId.toUpperCase() });
  assert.equal(bob.last("joinRoomFailed")!.reason, "forbidden");
  assert.equal(getWalletCurrentRoomId(BOB), CHAMBER_ROOM_ID);
  assert.equal(bob.last("homes", "card")!.show, true);

  bob.close();
  bob = connect(BOB, roomId);
  assert.equal(getWalletCurrentRoomId(BOB), CHAMBER_ROOM_ID, "a link does not get past the door");

  await ada.say({ type: "homes", a: "door", door: "everyone" });
  await ada.say({ type: "friendsSettings", availability: "friends" });
  await bob.say({ type: "homes", a: "knock", address: ADA });
  assert.equal(bob.last("homes", "card")!.state, "away", "a knock cannot expose friends-only presence");
  assert.equal(ada.last("homes", "knock"), undefined);
  await ada.say({ type: "friendsSettings", availability: "open" });
  await bob.say({ type: "homes", a: "knock", address: ADA });
  assert.equal(ada.last("homes", "knock")!.address, compact(BOB));
  assert.ok(!JSON.stringify(bob.sent.filter((m) => m.type !== "joinRoomFailed")).includes(roomId), "no code before the answer");
  await ada.say({ type: "homes", a: "answer", address: BOB, open: true });
  await bob.say({ type: "homes", a: "enter", address: ADA });
  assert.equal(getWalletCurrentRoomId(BOB), roomId);
  assert.equal(bob.last("welcome")!.allowPlaceBlocks, false);

  bob.close();
  bob = connect(BOB, roomId);
  assert.equal(getWalletCurrentRoomId(BOB), roomId, "back after a lost connection");

  await ada.say({ type: "homes", a: "showOut", address: BOB });
  assert.equal(getWalletCurrentRoomId(BOB), CHAMBER_ROOM_ID);
  await bob.say({ type: "joinRoom", roomId });
  assert.equal(getWalletCurrentRoomId(BOB), CHAMBER_ROOM_ID);

  const blocks = getRoomLayoutSnapshot(roomId)!.obstacles.length;
  await ada.say({ type: "homes", a: "furnish", piece: "lamp", palette: "sea", turn: 0 });
  assert.equal(getRoomLayoutSnapshot(roomId)!.obstacles.length, blocks + 2);
  assert.equal(ada.last("obstaclesDelta")!.roomId, roomId);
  await ada.say({ type: "homes", a: "undo" });
  assert.equal(getRoomLayoutSnapshot(roomId)!.obstacles.length, blocks);
  await ada.say({ type: "homes", a: "photo" });
  const me = ada.last("homes", "state")!.me as { photos: { place: string }[] };
  assert.equal(me.photos.length, 2);
  assert.equal(me.photos[0]!.place, "Test nest");

  await ada.say({ type: "deleteRoom", roomId });
  await ada.say({ type: "homes", a: "state" });
  assert.equal((ada.last("homes", "state")!.me as { home: unknown }).home, null);
  ada.close();
  bob.close();
});

test("a teleporter or a link into a private home leads to its front door, without its code", async () => {
  const ada = connect(ADA);
  await ada.say({ type: "homes", a: "create", layout: "cabin", palette: "sea", name: "Hidden nest" });
  const home = getWalletCurrentRoomId(ADA)!;
  await ada.say({ type: "createRoom", widthTiles: 9, heightTiles: 9, displayName: "Porch", isPublic: false });
  const porch = getWalletCurrentRoomId(ADA)!;
  assert.notEqual(porch, home);
  await ada.say({ type: "placePendingTeleporter", x: 2, z: 2, colorRgb: 0x3366ff });
  await new Promise((r) => setTimeout(r, 220)); // one block at a time
  await ada.say({ type: "configureTeleporter", x: 2, z: 2, y: 0, destRoomId: home, destX: 1, destZ: 1 });

  const bob = new FakeSocket();
  addClient(porch, bob as unknown as WebSocket, BOB, { x: 2, z: 2 });
  await bob.say({ type: "enterPortal" });
  assert.equal(getWalletCurrentRoomId(BOB), porch);
  assert.equal(bob.last("joinRoomFailed")!.reason, "forbidden");
  assert.equal(bob.last("homes", "card")!.address, compact(ADA));
  assert.ok(!JSON.stringify(bob.sent).includes(home), "the room's code is not told");
  bob.close();

  const later = connect(BOB, home);
  assert.equal(getWalletCurrentRoomId(BOB), CHAMBER_ROOM_ID);
  assert.equal(later.last("homes", "card")!.address, compact(ADA), "they see whose door it is");
  assert.ok(!JSON.stringify(later.sent).includes(home));
  later.close();
  ada.close();
});
