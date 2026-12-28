/** One line of chat or whisper per player and 800 ms, whatever connection it comes in on. */
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import test, { beforeEach, mock } from "node:test";
import type { WebSocket } from "ws";

import { CHAMBER_ROOM_ID, HUB_ROOM_ID } from "../src/roomLayouts.js";
import { addClient } from "../src/rooms.js";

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
  say(text: string): void {
    this.emit("message", JSON.stringify({ type: "chat", text }));
  }
  whisper(toAddress: string, text: string): void {
    this.emit("message", JSON.stringify({ type: "whisper", toAddress, text }));
  }
}

mock.timers.enable({ apis: ["Date", "setTimeout"], now: Date.now() });

const ME = "NQ070000000000000000000000000000000ME";
const FRIEND = "NQ070000000000000000000000000000000FR";
const join = (address: string, room = HUB_ROOM_ID): FakeSocket => {
  const s = new FakeSocket();
  addClient(room, s as unknown as WebSocket, address, { x: 0, z: 5 });
  return s;
};

let me: FakeSocket;
let friend: FakeSocket;
/** What the friend has heard from me so far. */
const heard = (): string[] =>
  friend.sent.filter((m) => ["chat", "whisper"].includes(m.type) && m.fromAddress !== "").map((m) => m.text);
const reconnect = (room = HUB_ROOM_ID): void => {
  me.close();
  me = join(ME, room);
};

beforeEach(() => {
  me?.close();
  friend?.close();
  mock.timers.tick(60_000);
  me = join(ME);
  friend = join(FRIEND);
  friend.sent = [];
});

test("the pace is the same with and without a new connection", () => {
  me.say("one");
  me.say("too soon");
  assert.deepEqual(heard(), ["one"]);
  for (let i = 0; i < 100; i++) {
    mock.timers.tick(100);
    reconnect();
    me.say(`line ${i}`);
    me.say(`line ${i} again`);
  }
  assert.ok(heard().length <= 1 + 10_000 / 800, `${heard().length} lines in 10 s`);
  mock.timers.tick(1000); // the last one may still have waited
  mock.timers.tick(1000);
  me.say("later");
  assert.equal(heard().at(-1), "later");
});

test("whispers count too", () => {
  me.say("one");
  reconnect();
  me.whisper(FRIEND, "two");
  assert.deepEqual(heard(), ["one"]);
  mock.timers.tick(810);
  assert.deepEqual(heard(), ["one", "two"]);
});

test("a line right after a lost connection comes when it is its turn, once", () => {
  me.say("one");
  mock.timers.tick(300);
  reconnect();
  me.say("two");
  assert.deepEqual(heard(), ["one"]);
  mock.timers.tick(510);
  assert.deepEqual(heard(), ["one", "two"]);
  mock.timers.tick(5000);
  assert.deepEqual(heard(), ["one", "two"]);
});

test("after a longer time without a connection nothing has to wait", () => {
  me.say("one");
  mock.timers.tick(800);
  reconnect();
  me.say("two");
  assert.deepEqual(heard(), ["one", "two"]);
});

test("a line that waits is said in the room it was meant for, or not at all", () => {
  me.say("one");
  reconnect();
  me.say("two");
  me.emit("message", JSON.stringify({ type: "joinRoom", roomId: CHAMBER_ROOM_ID }));
  const there = join("NQ0700000000000000000000000000000THERE", CHAMBER_ROOM_ID);
  there.sent = [];
  mock.timers.tick(5000);
  assert.deepEqual(heard(), ["one"]);
  assert.equal(there.sent.filter((m) => m.type === "chat").length, 0);
  there.close();
});

test("everybody has their own turn", () => {
  me.say("mine");
  friend.say("theirs");
  assert.deepEqual(heard(), ["mine", "theirs"]);
});
