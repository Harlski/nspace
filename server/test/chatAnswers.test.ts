/** What the writer hears about each numbered line of chat, and that the limit stays as it was. */
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import test, { beforeEach, mock } from "node:test";
import type { WebSocket } from "ws";

import { setChannelMuted } from "../src/moderationStore.js";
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
  /** What comes back for one message, as far as it concerns chat. */
  say(msg: WireMsg): WireMsg[] {
    this.sent = [];
    this.emit("message", JSON.stringify(msg));
    return this.sent.filter((m) => ["chat", "whisper", "chatDone", "error"].includes(m.type));
  }
}

mock.timers.enable({ apis: ["Date"], now: Date.now() });

const ME = "NQ070000000000000000000000000000000ME";
const FRIEND = "NQ070000000000000000000000000000000FR";
const join = (address: string, room = HUB_ROOM_ID): FakeSocket => {
  const s = new FakeSocket();
  addClient(room, s as unknown as WebSocket, address, { x: 0, z: 5 });
  return s;
};
const lastChatSeq = (s: FakeSocket): number =>
  s.sent.find((m) => m.type === "welcome")!.lastChatSeq;

let me: FakeSocket;
let friend: FakeSocket;
beforeEach(() => {
  me?.close();
  friend?.close();
  mock.timers.tick(60_000);
  me = join(ME);
  friend = join(FRIEND);
});

/** A numbered line, said in the room the writer sees. */
const line = (text: string, chatSeq: number, chatRoom = HUB_ROOM_ID): WireMsg => ({
  type: "chat",
  text,
  chatSeq,
  chatRoom,
});

test("the answer comes after the line, and only the writer gets it", () => {
  friend.sent = [];
  const got = me.say(line("hello", 7));
  assert.deepEqual(got.map((m) => m.type), ["chat", "chatDone"]);
  assert.deepEqual(got[1], { type: "chatDone", chatSeq: 7, said: true });
  assert.deepEqual(friend.sent.filter((m) => m.type.startsWith("chat")).map((m) => m.type), ["chat"]);
});

test("one line or whisper per 800 ms, as before; the answer says how long to wait", () => {
  const again = (): WireMsg => me.say(line("hi", 1)).at(-1)!;
  assert.equal(again().said, true);
  mock.timers.tick(500);
  assert.deepEqual(again(), { type: "chatDone", chatSeq: 1, said: false, waitMs: 300 });
  const whisper = me.say({ type: "whisper", toAddress: FRIEND, text: "hi", chatSeq: 2 });
  assert.deepEqual(whisper, [{ type: "chatDone", chatSeq: 2, said: false, waitMs: 300 }]);
  mock.timers.tick(300);
  assert.equal(again().said, true);
});

test("a refused line or whisper says so after the reason", (t) => {
  t.after(() => setChannelMuted(ME, false));
  const whisper = me.say({ type: "whisper", toName: "nobody here", text: "hi", chatSeq: 21 });
  assert.deepEqual(whisper, [
    { type: "error", code: "whisper_no_target" },
    { type: "chatDone", chatSeq: 21, said: false },
  ]);
  mock.timers.tick(800);
  setChannelMuted(ME, true);
  assert.deepEqual(me.say(line("hi", 22)), [
    { type: "error", code: "channel_muted" },
    { type: "chatDone", chatSeq: 22, said: false },
  ]);
  me.close();
  me = join(ME);
  assert.ok(![21, 22].includes(lastChatSeq(me)));
});

test("a line meant for the room the player just left is not said here", () => {
  const got = me.say(line("only for the others there", 31, CHAMBER_ROOM_ID));
  assert.deepEqual(got, [{ type: "chatDone", chatSeq: 31, said: false }]);
  assert.equal(me.say(line("hi", 32)).length, 2);
});

test("after a lost connection the welcome names the last line that was taken", () => {
  me.say(line("one", 41));
  mock.timers.tick(800);
  me.say({ type: "whisper", toAddress: FRIEND, text: "two", chatSeq: 42 });
  me.say(line("too soon", 43));
  me.close();
  me = join(ME, CHAMBER_ROOM_ID);
  assert.equal(lastChatSeq(me), 42);
  assert.notEqual(lastChatSeq(friend), 42);
});

test("a client that does not number its lines gets no answers", () => {
  assert.deepEqual(me.say({ type: "chat", text: "hi" }).map((m) => m.type), ["chat"]);
  assert.deepEqual(me.say({ type: "chat", text: "hi" }), []);
});
