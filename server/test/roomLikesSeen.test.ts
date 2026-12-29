import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import path from "node:path";
import test, { after, beforeEach, mock } from "node:test";
import type { WebSocket } from "ws";

import { DATA_FOLDER } from "../src/dataFolder.js";
import { CHAMBER_ROOM_ID } from "../src/roomLayouts.js";
import { createDynamicRoom, restoreDynamicRoom, updateDynamicRoomMetadata } from "../src/roomRegistry.js";
import { flushRoomThumbsUpSync, loadRoomThumbsUp } from "../src/roomThumbsUp.js";
import { addClient } from "../src/rooms.js";

mock.timers.enable({ apis: ["setTimeout"] });

const FILE = path.join(DATA_FOLDER, "room-thumbs-up.json");
const kept = fs.existsSync(FILE) ? fs.readFileSync(FILE) : null;
after(() => (kept ? fs.writeFileSync(FILE, kept) : fs.rmSync(FILE, { force: true })));

type Row = { id: string; thumbsUpCount: number; likesSeen?: { count: number; agoMs?: number } };
class Player extends EventEmitter {
  readyState = 1;
  sent: { type: string; rooms?: Row[] }[] = [];
  send(data: string): void {
    this.sent.push(JSON.parse(data));
  }
  close(): void {
    this.readyState = 3;
    this.emit("close");
  }
  say(msg: object): void {
    this.emit("message", JSON.stringify(msg));
  }
  lists(): number {
    return this.sent.filter((m) => m.type === "roomCatalog").length;
  }
  row(id: string): Row | undefined {
    return this.sent.filter((m) => m.type === "roomCatalog").at(-1)?.rooms?.find((r) => r.id === id);
  }
  /** Likes the player is told are new. */
  news(id: string): number {
    const r = this.row(id);
    return r?.likesSeen ? Math.max(0, r.thumbsUpCount - r.likesSeen.count) : 0;
  }
  look(id: string, count: unknown): void {
    this.say({ type: "roomLikesSeen", rooms: [{ roomId: id, count }] });
  }
}

const wallet = (n: number): string => `NQ07 LIKESSEEN${String(n).padStart(23, "0")}`;
let nextOwner = 1000;
let owner = "";
let room = "";

function join(who: string): Player {
  const p = new Player();
  addClient(CHAMBER_ROOM_ID, p as unknown as WebSocket, who);
  return p;
}
/** Likes or takes back, as one more player. */
function thumb(n: number, times = 1, id = room): void {
  const p = join(wallet(n));
  for (let i = 0; i < times; i++) p.say({ type: "thumbRoom", roomId: id });
  p.close();
  // The others get the likes of one second in one list.
  mock.timers.tick(1000);
}
function onDisk(): { rooms: Record<string, string[]>; seen?: Record<string, { count: number; at?: number }> } {
  return JSON.parse(fs.readFileSync(FILE, "utf8"));
}
function restart(on = true): void {
  flushRoomThumbsUpSync();
  process.env.ROOM_LIKE_NEWS_ENABLED = on ? "" : "0";
  loadRoomThumbsUp();
}
function makeRoom(who: string): string {
  const made = createDynamicRoom({ minX: 0, maxX: 9, minZ: 0, maxZ: 9 }, new Set(), who, 10, "Test room", true);
  assert.ok(made.ok);
  return made.id;
}

beforeEach(() => {
  delete process.env.ROOM_LIKE_NEWS_ENABLED;
  owner = wallet(nextOwner++);
  room = makeRoom(owner);
});

test("off: the room list, the answers and the file are as before", () => {
  process.env.ROOM_LIKE_NEWS_ENABLED = "0";
  const me = join(owner);
  thumb(1);
  assert.equal(me.row(room)!.thumbsUpCount, 1);
  assert.equal("likesSeen" in me.row(room)!, false);
  const before = me.sent.length;
  me.look(room, 1);
  assert.equal(me.sent.length, before);
  flushRoomThumbsUpSync();
  assert.equal("seen" in onDisk(), false);
  me.close();
});

test("likes from before the switch came on are not new, also when one is taken back and given again", () => {
  process.env.ROOM_LIKE_NEWS_ENABLED = "0";
  thumb(1);
  thumb(2);
  restart();
  const me = join(owner);
  assert.equal(me.news(room), 0);
  thumb(1, 2);
  assert.equal(me.row(room)!.thumbsUpCount, 2);
  assert.equal(me.news(room), 0);
  thumb(3);
  assert.equal(me.news(room), 1);
  assert.equal(me.row(room)!.likesSeen!.agoMs, undefined, "no look yet, so no since");
  me.close();
});

test("a like arrives live, and also when the owner was away and the server restarted", () => {
  const me = join(owner);
  thumb(1);
  assert.equal(me.news(room), 1);
  me.close();
  thumb(2);
  restart();
  const back = join(owner);
  assert.equal(back.news(room), 2);
  back.close();
});

test("only the owner is told", () => {
  const visitor = join(wallet(50));
  thumb(1);
  assert.equal(visitor.row(room)!.thumbsUpCount, 1);
  assert.equal("likesSeen" in visitor.row(room)!, false);
  visitor.look(room, 1);
  visitor.close();
  const me = join(owner);
  assert.equal(me.news(room), 1, "somebody else cannot look for the owner");
  me.close();
});

test("a look ends the news for good, and the next one counts from there", () => {
  thumb(1);
  thumb(2);
  const me = join(owner);
  me.look(room, 2);
  assert.equal(me.news(room), 0);
  me.close();
  restart();
  const back = join(owner);
  assert.equal(back.news(room), 0);
  thumb(3);
  assert.equal(back.news(room), 1);
  const ago = back.row(room)!.likesSeen!.agoMs!;
  assert.ok(ago >= 0 && ago < 60_000);
  back.close();
});

test("a like taken back before the look never counts, however often it changes", () => {
  const me = join(owner);
  thumb(1, 2);
  assert.equal(me.news(room), 0);
  thumb(1, 100);
  assert.equal(me.news(room), 0);
  thumb(1, 101);
  assert.equal(me.news(room), 1);
  me.look(room, 1);
  // The same person on and off after the look is no news either.
  thumb(1, 100);
  assert.equal(me.news(room), 0);
  me.close();
});

test("two devices: an old count takes nothing back, and a like in between stays new", () => {
  thumb(1);
  const phone = join(owner);
  thumb(2);
  const desktop = join(owner);
  desktop.look(room, 2);
  phone.look(room, 1);
  assert.equal(desktop.news(room), 0);
  thumb(3);
  thumb(4);
  desktop.look(room, 3);
  assert.equal(desktop.news(room), 1);
  desktop.close();
  phone.close();
});

test("odd messages change nothing for anybody else and never more than there is", () => {
  thumb(1);
  const me = join(owner);
  for (const rooms of [undefined, null, "x", {}, [null], [1], [{}], [{ roomId: 5, count: 1 }]]) {
    me.say({ type: "roomLikesSeen", rooms });
  }
  for (const count of [-1, 0.5, "x", null, undefined, Infinity]) me.look(room, count);
  assert.equal(me.news(room), 1);
  me.look(room, 1e9);
  assert.equal(me.news(room), 0);
  thumb(2);
  assert.equal(me.news(room), 1, "nobody can look ahead");
  me.close();
});

test("looking at nothing new asks for no answer and stores nothing for a room without likes", () => {
  const me = join(owner);
  const lists = me.lists();
  me.look(room, 0);
  flushRoomThumbsUpSync();
  assert.equal(onDisk().seen?.[room], undefined);
  assert.equal(me.lists(), lists);
  me.close();
});

test("what is stored: a number and a time for the room, nobody's name", () => {
  thumb(1);
  thumb(2);
  assert.deepEqual(onDisk().seen![room], { count: 0 });
  const me = join(owner);
  me.look(room, 2);
  const seen = onDisk().seen![room]!;
  assert.deepEqual(Object.keys(seen).sort(), ["at", "count"]);
  assert.equal(seen.count, 2);
  // Every like taken back: nothing left to know.
  thumb(1);
  thumb(2);
  me.look(room, 0);
  assert.equal(onDisk().seen?.[room], undefined);
  me.close();
});

test("a private room says nothing until it is public again", () => {
  thumb(1);
  const set = (isPublic: boolean): void => {
    assert.ok(updateDynamicRoomMetadata(room, { isPublic }, owner.replace(/ /g, ""), false).ok);
  };
  set(false);
  let me = join(owner);
  assert.equal("likesSeen" in me.row(room)!, false);
  me.close();
  set(true);
  me = join(owner);
  assert.equal(me.news(room), 1);
  me.close();
});

test("a deleted room is forgotten; restored, it starts without news", () => {
  thumb(1);
  const me = join(owner);
  me.say({ type: "deleteRoom", roomId: room });
  assert.equal(me.row(room), undefined);
  assert.equal(onDisk().seen?.[room], undefined);
  assert.ok(restoreDynamicRoom(room, true).ok);
  me.say({ type: "listRooms" });
  assert.equal(me.row(room)!.thumbsUpCount, 1);
  assert.equal(me.news(room), 0);
  me.close();
});

test("a new owner hears nothing about likes from before, the old one nothing at all", () => {
  thumb(1);
  const next = wallet(nextOwner++);
  assert.ok(updateDynamicRoomMetadata(room, { ownerAddress: next }, "ADMIN", true).ok);
  assert.equal(onDisk().seen?.[room], undefined);
  const before = join(owner);
  const now = join(next);
  assert.equal("likesSeen" in before.row(room)!, false);
  assert.equal(now.news(room), 0);
  thumb(2);
  assert.equal(now.news(room), 1);
  // Naming the same owner again changes nothing.
  assert.ok(updateDynamicRoomMetadata(room, { ownerAddress: next }, "ADMIN", true).ok);
  assert.equal(onDisk().seen![room]!.count, 1);
  before.close();
  now.close();
});

test("switched off again, the stored numbers go and the likes stay", () => {
  thumb(1);
  assert.ok(onDisk().seen![room]);
  restart(false);
  assert.equal("seen" in onDisk(), false);
  assert.equal(onDisk().rooms[room]!.length, 1);
});

test("a hundred likes at once are one number", () => {
  const me = join(owner);
  for (let i = 100; i < 200; i++) thumb(i);
  assert.equal(me.news(room), 100);
  me.look(room, 100);
  assert.equal(me.news(room), 0);
  me.close();
});
