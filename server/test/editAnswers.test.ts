/** Fast building: how many edits the server takes, and what the builder hears about each. */
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import test, { beforeEach, mock } from "node:test";
import type { WebSocket } from "ws";

import { ADMIN_ADDRESSES } from "../src/config.js";
import { HUB_ROOM_ID } from "../src/roomLayouts.js";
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
}

mock.timers.enable({ apis: ["Date"], now: Date.now() });

let sock: FakeSocket;
let nextX = 0;
function connect(): void {
  sock?.close();
  sock = new FakeSocket();
  addClient(HUB_ROOM_ID, sock as unknown as WebSocket, [...ADMIN_ADDRESSES][0]!, { x: 0, z: 5 });
}
beforeEach(() => {
  mock.timers.tick(60_000);
  connect();
});

/** Everything the builder gets back for one edit. */
function send(msg: WireMsg): WireMsg[] {
  sock.sent = [];
  sock.emit("message", JSON.stringify(msg));
  return sock.sent.filter((m) => m.type === "editDone" || m.type === "obstaclesDelta");
}
/** A block on a tile nobody used yet, near the player. */
const place = (extra: object = {}): WireMsg => {
  const n = nextX++;
  return { type: "placeBlock", x: (n % 9) - 4, z: 6 + Math.floor(n / 9), ...extra };
};
const kinds = (msgs: WireMsg[]): string[] =>
  msgs.map((m) => (m.tooSoon ? "too soon" : m.type));

test("the answer to an edit comes after what it changed", () => {
  const got = send(place({ editSeq: 7, editRoom: HUB_ROOM_ID }));
  assert.deepEqual(kinds(got), ["obstaclesDelta", "editDone"]);
  assert.equal(got[1]!.editSeq, 7);
});

test("a refused edit is answered and changes nothing", () => {
  const got = send({ ...place({ editSeq: 1, editRoom: HUB_ROOM_ID }), x: 40, z: 40 });
  assert.deepEqual(got, [{ type: "editDone", editSeq: 1 }]);
});

test("five edits at once, then one per 200 ms", () => {
  const next = (): string => kinds(send(place({ editSeq: 1, editRoom: HUB_ROOM_ID })))[0]!;
  const many = (n: number): string[] => Array.from({ length: n }, next);
  assert.deepEqual(many(7), [...Array(5).fill("obstaclesDelta"), "too soon", "too soon"]);
  mock.timers.tick(199);
  assert.deepEqual(many(1), ["too soon"]);
  mock.timers.tick(1);
  assert.deepEqual(many(2), ["obstaclesDelta", "too soon"]);
  mock.timers.tick(60_000);
  assert.deepEqual(many(6), [...Array(5).fill("obstaclesDelta"), "too soon"]);
});

test("the pace goes on after a change of room", () => {
  for (let i = 0; i < 5; i++) assert.equal(kinds(send(place({ editSeq: 1, editRoom: HUB_ROOM_ID })))[0], "obstaclesDelta");
  connect();
  assert.deepEqual(kinds(send(place({ editSeq: 1, editRoom: HUB_ROOM_ID }))), ["too soon"]);
  mock.timers.tick(200);
  assert.equal(kinds(send(place({ editSeq: 2, editRoom: HUB_ROOM_ID })))[0], "obstaclesDelta");
});

test("an edit meant for the room the player just left is not done here", () => {
  assert.deepEqual(kinds(send(place({ editSeq: 1, editRoom: "chamber" }))), ["editDone"]);
  assert.equal(send(place({ editSeq: 2, editRoom: HUB_ROOM_ID })).length, 2);
});

test("a client that does not number its edits gets no answers", () => {
  assert.deepEqual(kinds(send(place())), ["obstaclesDelta"]);
});
