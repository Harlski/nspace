/** The world map as the room server fills it: what is listed, and what must never be. */
import "./openConnected.js";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import test from "node:test";
import type { WebSocket } from "ws";
import type { AtlasMessage } from "../src/connected/atlas.js";
import { CHAMBER_DEFAULT_SPAWN, CHAMBER_ROOM_ID, HUB_ROOM_ID, listRoomDefinitions } from "../src/roomLayouts.js";
import { addClient } from "../src/rooms.js";

const WALLET = "NQ07 TESTATLAS00000000000000000000001";

class FakeSocket extends EventEmitter {
  readyState = 1;
  sent: Array<{ type: string }> = [];
  send(data: string): void {
    this.sent.push(JSON.parse(data) as { type: string });
  }
  close(): void {
    this.emit("close");
  }
}

test("the map lists what is public and never names a private or special room", async (t) => {
  const sock = new FakeSocket();
  t.after(() => sock.close());
  addClient(CHAMBER_ROOM_ID, sock as unknown as WebSocket, WALLET, CHAMBER_DEFAULT_SPAWN);
  assert.ok(!sock.sent.some((m) => m.type.startsWith("atlas")), "nothing is sent until the map is opened");
  sock.emit("message", JSON.stringify({ type: "atlasOpen" }));
  await new Promise((r) => setImmediate(r));
  const map = sock.sent.find((m) => m.type === "atlas") as Extract<AtlasMessage, { type: "atlas" }> | undefined;
  assert.ok(map);
  assert.equal(map.here, CHAMBER_ROOM_ID);
  assert.ok(map.visited.includes(CHAMBER_ROOM_ID));
  assert.equal(map.live.find((r) => r.id === CHAMBER_ROOM_ID)?.players, 1);
  const named = new Set(map.rooms.flatMap((r) => [r.id, ...r.links]));
  for (const def of listRoomDefinitions()) {
    if (def.isPublic || def.id === CHAMBER_ROOM_ID || def.id === HUB_ROOM_ID) continue;
    assert.ok(!named.has(def.id), "a room that is not public is on the map");
  }
  for (const id of ["tutorial", "wilds", "overspace", "cosmetic-gallery"]) {
    assert.ok(![...named].some((n) => n.startsWith(id)), id);
  }
  for (const r of map.rooms) for (const to of r.links) assert.ok(map.rooms.some((o) => o.id === to));
});
