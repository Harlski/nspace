/** Nothing is built on, or taken away from, the tile a player is walking to. */
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import test, { beforeEach, mock } from "node:test";
import type { WebSocket } from "ws";

import { ADMIN_ADDRESSES } from "../src/config.js";
import { HUB_ROOM_ID } from "../src/roomLayouts.js";
import { addClient } from "../src/rooms.js";

type WireMsg = { type: string; [k: string]: unknown };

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

const [builderAddress] = [...ADMIN_ADDRESSES];
let builder: FakeSocket;
let walker: FakeSocket;
function join(address: string, x: number, z: number): FakeSocket {
  const sock = new FakeSocket();
  addClient(HUB_ROOM_ID, sock as unknown as WebSocket, address, { x, z });
  return sock;
}
beforeEach(() => {
  builder?.close();
  walker?.close();
  mock.timers.tick(60_000);
  builder = join(builderAddress!, 0, 5);
  walker = join("NQ07 0000 0000 0000 0000 0000 0000 0000 0001", 0, 8);
});

/** Does the room change when the builder asks for this? */
function changes(msg: WireMsg): boolean {
  mock.timers.tick(250);
  builder.sent = [];
  builder.emit("message", JSON.stringify(msg));
  return builder.sent.some((m) => /^(obstacles|extraFloor|roomFloor)/.test(m.type));
}
const walk = (who: FakeSocket, x: number, z: number): void => {
  who.emit("message", JSON.stringify({ type: "moveTo", x, z, layer: 0 }));
};

test("a block goes beside where a walk ends, not onto it", () => {
  walk(walker, 3, 8);
  assert.equal(changes({ type: "placeBlock", x: 3, z: 8 }), false);
  assert.equal(changes({ type: "placeBlock", x: 3, z: 9 }), true);
  walk(builder, -3, 5);
  assert.equal(changes({ type: "placeBlock", x: -3, z: 5 }), false);
});

test("a block is not moved there either", () => {
  assert.equal(changes({ type: "placeBlock", x: 2, z: 6 }), true);
  walk(walker, 4, 8);
  const move = { type: "moveObstacle", fromX: 2, fromZ: 6, fromY: 0, toY: 0 };
  assert.equal(changes({ ...move, toX: 4, toZ: 8 }), false);
  assert.equal(changes({ ...move, toX: 4, toZ: 7 }), true);
});

test("the tile is free again when the walk goes somewhere else", () => {
  walk(walker, 3, 10);
  assert.equal(changes({ type: "placeBlock", x: 3, z: 10 }), false);
  walk(walker, -3, 10);
  assert.equal(changes({ type: "placeBlock", x: 3, z: 10 }), true);
});

test("the builder hears why", () => {
  const why = (x: number, z: number): unknown => {
    changes({ type: "placeBlock", x, z });
    return builder.sent.find((m) => m.type === "error")?.code;
  };
  assert.equal(why(0, 8), "place_player");
  walk(walker, 3, 8);
  assert.equal(why(3, 8), "place_player_walks");
  walk(builder, -3, 5);
  assert.equal(why(-3, 5), "place_own_walk");
});
