/** Likes are answered at once; everybody else gets the room list once a second at most. */
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import test, { mock } from "node:test";
import type { WebSocket } from "ws";

import { CHAMBER_ROOM_ID } from "../src/roomLayouts.js";
import { createDynamicRoom } from "../src/roomRegistry.js";
import { addClient } from "../src/rooms.js";

type Msg = { type: string; thumbsUpCount?: number; rooms?: { id: string; thumbsUpCount: number }[] };
class Player extends EventEmitter {
  readyState = 1;
  sent: Msg[] = [];
  send(data: string): void {
    this.sent.push(JSON.parse(data) as Msg);
  }
  close(): void {
    this.readyState = 3;
    this.emit("close");
  }
  of(type: string): Msg[] {
    return this.sent.filter((m) => m.type === type);
  }
}
const wallet = (n: number): string => `NQ07 ONEGO${String(n).padStart(27, "0")}`;
function join(n: number, roomId: string = CHAMBER_ROOM_ID): Player {
  const p = new Player();
  addClient(roomId, p as unknown as WebSocket, wallet(n));
  p.sent = [];
  return p;
}

test("many likes make one room list, with the last count", () => {
  const made = createDynamicRoom({ minX: 0, maxX: 9, minZ: 0, maxZ: 9 }, new Set(), wallet(1), 10, "Test room", true);
  assert.ok(made.ok);
  const [looker, fan] = [join(2), join(3)];
  mock.timers.enable({ apis: ["setTimeout"] });
  const like = (): void => {
    fan.emit("message", JSON.stringify({ type: "thumbRoom", roomId: made.id }));
  };

  for (let i = 0; i < 101; i++) like();
  assert.equal(fan.of("roomThumbsUpResult").length, 101);
  assert.equal(looker.of("roomCatalog").length, 0);
  mock.timers.tick(1000);
  assert.equal(looker.of("roomCatalog").length, 1);
  assert.equal(looker.of("roomCatalog")[0]!.rooms!.find((r) => r.id === made.id)!.thumbsUpCount, 1);

  like();
  mock.timers.tick(1000);
  assert.equal(looker.of("roomCatalog").length, 2);
  assert.equal(looker.of("roomCatalog")[1]!.rooms!.find((r) => r.id === made.id)!.thumbsUpCount, 0);

  mock.timers.tick(5000);
  assert.equal(looker.of("roomCatalog").length, 2);
  mock.timers.reset();
  assert.equal(looker.of("roomLiked").length, 0); // they are in another room
  looker.close();
  fan.close();
});

test("whoever is in the room sees the first like of each player arrive, without a name", () => {
  const made = createDynamicRoom({ minX: 0, maxX: 9, minZ: 0, maxZ: 9 }, new Set(), wallet(1), 10, "Seen room", true);
  assert.ok(made.ok);
  const [inside, fan] = [join(4, made.id), join(5)];
  const like = (): void => {
    fan.emit("message", JSON.stringify({ type: "thumbRoom", roomId: made.id }));
  };
  like();
  assert.equal(inside.of("roomLiked").length, 1);
  assert.deepEqual(Object.keys(inside.of("roomLiked")[0]!).sort(), ["type", "x", "z"]);
  like(); // taken back
  like(); // and given again
  assert.equal(inside.of("roomLiked").length, 1);
  assert.equal(fan.of("roomLiked").length, 0);
  inside.close();
  fan.close();
});
