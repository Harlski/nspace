import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import type { WebSocket } from "ws";

process.env.PLAYER_LAST_SESSION_STORE_FILE = path.join(
  fs.mkdtempSync(path.join(os.tmpdir(), "nspace-arrival-")),
  "sessions.json"
);

const { ARRIVAL_MAX_STEPS, pickArrivalTile } = await import("../src/arrivalSpot.js");
const { CANVAS_ROOM_ID, CHAMBER_DEFAULT_SPAWN, CHAMBER_ROOM_ID, HUB_ROOM_ID, getDoorsForRoom } = await import(
  "../src/roomLayouts.js"
);
const { createDynamicRoom } = await import("../src/roomRegistry.js");
const { addClient, resolveResumeLogin } = await import("../src/rooms.js");

/** `#` wall or something built, `.` free floor, `U` the usual tile (somebody stands there), `p` a player. */
function arrive(rows: string[]): [number, number] {
  const at = (x: number, z: number): string => rows[z]?.[x] ?? "#";
  const z = rows.findIndex((r) => r.includes("U"));
  const t = pickArrivalTile(
    { x: rows[z]!.indexOf("U"), z },
    (x, y) => at(x, y) !== "#",
    (x, y) => "Up".includes(at(x, y))
  );
  return [t.x, t.z];
}

test("a free usual tile is used, a taken one gives the tile beside it", () => {
  assert.deepEqual(pickArrivalTile({ x: 4, z: 4 }, () => true, () => false), { x: 4, z: 4 });
  assert.deepEqual(arrive(["...", ".U.", "..."]), [2, 1]);
  assert.deepEqual(arrive(["...", "#U#", "..."]), [1, 2]);
});

test("nobody arrives behind a wall, however near the free tile is", () => {
  assert.deepEqual(arrive(["#####", "#Up#.", "#pp#.", "#####"]), [1, 1]);
  assert.deepEqual(arrive(["U#...", "p#...", "p#...", "p...."]), [1, 3]);
});

test("a crowd stands together, and the search ends", () => {
  const taken = new Set<string>();
  let looked = 0;
  for (let i = 0; i < 200; i++) {
    const t = pickArrivalTile({ x: 0, z: 0 }, () => (looked++, true), (x, z) => taken.has(`${x},${z}`));
    assert.ok(Math.abs(t.x) + Math.abs(t.z) <= ARRIVAL_MAX_STEPS);
    taken.add(`${t.x},${t.z}`);
  }
  assert.equal(taken.size, 145);
  assert.ok(looked <= 200 * 144, String(looked));
});

class FakeSocket extends EventEmitter {
  readyState = 1;
  sent: { type: string; roomId?: string; self?: { x: number; z: number } }[] = [];
  send(data: string): void {
    this.sent.push(JSON.parse(data) as FakeSocket["sent"][number]);
  }
  close(): void {
    this.emit("close");
  }
  /** Room and tile of the last welcome. */
  place(): [string, number, number] {
    const w = this.sent.filter((m) => m.type === "welcome").at(-1);
    assert.ok(w?.self);
    return [w.roomId!, w.self.x, w.self.z];
  }
}

const OWNER = "NQ07 ARRIVAL0000000000000000000000";
const wallet = (n: number): string => `NQ07 ARRIVAL${String(n).padStart(20, "0")}`;

function enter(n: number, roomId: string, at?: { x: number; z: number }, flags = {}): FakeSocket {
  const sock = new FakeSocket();
  addClient(roomId, sock as unknown as WebSocket, wallet(n), at, flags);
  return sock;
}

test("50 players who arrive in the Hub stand on 50 tiles, none of them a door", () => {
  const crowd = Array.from({ length: 50 }, (_, i) => enter(i, CHAMBER_ROOM_ID));
  const tiles = crowd.map((s) => s.place().slice(1).join());
  assert.equal(tiles[0], `${CHAMBER_DEFAULT_SPAWN.x},${CHAMBER_DEFAULT_SPAWN.z}`);
  assert.equal(new Set(tiles).size, 50);
  for (const d of getDoorsForRoom(CHAMBER_ROOM_ID)) assert.ok(!tiles.includes(`${d.x},${d.z}`));
  for (const s of crowd) s.close();
  assert.deepEqual(enter(60, CHAMBER_ROOM_ID).place(), [CHAMBER_ROOM_ID, -5, 0]);
});

test("the room list leads beside the others too", async () => {
  const made = createDynamicRoom({ minX: -5, maxX: 5, minZ: -5, maxZ: 5 }, new Set(), OWNER, 10, "Arrival room", false);
  assert.ok(made.ok);
  const here = enter(100, made.id).place();
  const visitor = enter(101, HUB_ROOM_ID, { x: 3, z: 3 });
  visitor.emit("message", JSON.stringify({ type: "joinRoom", roomId: made.id }));
  await new Promise((r) => setImmediate(r));
  const [roomId, x, z] = visitor.place();
  assert.equal(roomId, made.id);
  assert.equal(Math.abs(x - here[1]) + Math.abs(z - here[2]), 1);
});

test("doors, last places and the maze keep their exact tile", () => {
  assert.deepEqual(enter(110, HUB_ROOM_ID, { x: 12, z: 0 }).place(), [HUB_ROOM_ID, 12, 0]);
  assert.deepEqual(enter(111, HUB_ROOM_ID, { x: 12, z: 0 }).place(), [HUB_ROOM_ID, 12, 0]);

  const first = enter(112, HUB_ROOM_ID, { x: 4, z: 4 });
  first.close();
  enter(113, HUB_ROOM_ID, { x: 4, z: 4 });
  assert.deepEqual(resolveResumeLogin(wallet(112)), { roomId: HUB_ROOM_ID, spawn: { x: 4, z: 4, y: 0 } });
  assert.deepEqual(enter(112, HUB_ROOM_ID).place(), [HUB_ROOM_ID, 4, 4]);

  assert.deepEqual(enter(114, CANVAS_ROOM_ID).place(), enter(115, CANVAS_ROOM_ID).place());
});

test("nobody can tell from their tile that an invisible admin or a stream is there", () => {
  enter(120, HUB_ROOM_ID, { x: 0, z: 0 }, { streamObserver: true });
  assert.deepEqual(enter(121, HUB_ROOM_ID).place(), [HUB_ROOM_ID, 0, 0]);
});

// The world's own timers would keep this file running. The result is already out by then.
test.after(() => setTimeout(() => process.exit(), 100));
