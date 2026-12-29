/** How fast a player may build and place prefabs does not depend on the connection it comes in on. */
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import test, { beforeEach, mock } from "node:test";
import type { WebSocket } from "ws";

import { HUB_ROOM_ID } from "../src/roomLayouts.js";
import { addClient, getRoomLayoutSnapshot } from "../src/rooms.js";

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

const ME = "NQ070000000000000000000000000000000ME";
const OTHER = "NQ070000000000000000000000000000000TH";
const join = (address: string): FakeSocket => {
  const s = new FakeSocket();
  addClient(HUB_ROOM_ID, s as unknown as WebSocket, address, { x: 9, z: 8 });
  return s;
};
const send = async (s: FakeSocket, msg: WireMsg): Promise<void> => {
  s.emit("message", JSON.stringify(msg));
  for (let i = 0; i < 4; i++) await new Promise((r) => setImmediate(r));
};

let me: FakeSocket;
const reconnect = (): void => {
  me.close();
  me = join(ME);
};
const blocks = (): number => (getRoomLayoutSnapshot(HUB_ROOM_ID)!.obstacles as unknown[]).length;
/** Free tiles in reach of the player. */
const FREE = [10, 11, 12].flatMap((x) => [9, 10, 11, 12].map((z) => ({ x, z })));

beforeEach(() => {
  me?.close();
  mock.timers.tick(60_000);
  me = join(ME);
});

test("building: five blocks at once, then one per 200 ms, also with a new connection for each", async () => {
  const before = blocks();
  for (const tile of FREE) {
    await send(me, { type: "placeBlock", ...tile, colorRgb: 0xffffff });
    mock.timers.tick(50);
    reconnect();
  }
  // 550 ms from the first try to the last: 5 at once and 2 more.
  assert.equal(blocks() - before, 7);
});

test("prefabs: one per 800 ms, also with a new connection for each", async () => {
  await send(me, { type: "publishDesign", kind: "object", minX: 11, maxX: 11, minZ: 9, maxZ: 9, name: "One", visibility: "private" });
  const designId = me.sent.findLast((m) => m.type === "designPublished")!.design.id as string;
  let placed = 0;
  for (let i = 0; i < 16; i++) {
    await send(me, { type: "placeDesignInRoom", designId, anchorX: 6, anchorZ: 9, yawSteps: 0 });
    placed += me.sent.filter((m) => m.type === "designStampResult" && m.ok).length;
    mock.timers.tick(100);
    reconnect();
  }
  assert.equal(placed, 2);
});

test("somebody else's pace is their own", async () => {
  const before = blocks();
  const other = join(OTHER);
  await send(me, { type: "placeBlock", x: 5, z: 9, colorRgb: 0xffffff });
  me.close();
  await send(other, { type: "placeBlock", x: 5, z: 11, colorRgb: 0xffffff });
  assert.equal(blocks() - before, 2);
  other.close();
});

test("whoever comes back later builds at once", async () => {
  const before = blocks();
  await send(me, { type: "placeBlock", x: 6, z: 12, colorRgb: 0xffffff });
  mock.timers.tick(200);
  reconnect();
  await send(me, { type: "placeBlock", x: 7, z: 12, colorRgb: 0xffffff });
  assert.equal(blocks() - before, 2);
});
