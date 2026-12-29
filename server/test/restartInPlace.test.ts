import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import type { WebSocket } from "ws";

const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "nspace-restart-")), "sessions.json");
process.env.PLAYER_LAST_SESSION_STORE_FILE = file;

const { flushPlayerLastSessionSync, getPlayerLastSession, setPlayerLastSession } = await import(
  "../src/playerLastSessionStore.js"
);
const { CANVAS_ROOM_ID, CHAMBER_DEFAULT_SPAWN, CHAMBER_ROOM_ID, HUB_MAZE_EXIT_SPAWN, HUB_ROOM_ID } = await import(
  "../src/roomLayouts.js"
);
const { createDynamicRoom, softDeleteDynamicRoom } = await import("../src/roomRegistry.js");
const { addClient, getWalletCurrentRoomId, rememberEveryPlace, resolveResumeLogin } = await import("../src/rooms.js");
const { WILDS_ROOM_ID } = await import("../src/wilds/config.js");

class FakeSocket extends EventEmitter {
  readyState = 1;
  send(): void {}
  close(): void {}
}

const OWNER = "NQ07 RESTART00000000000000000000000";
const wallet = (n: number): string => `NQ07 RESTART0000000000000000000000${n}`;
const key = (address: string): string => address.replace(/\s/g, "");

function enter(address: string, roomId: string, at?: { x: number; z: number }, stream = false): FakeSocket {
  const sock = new FakeSocket();
  addClient(roomId, sock as unknown as WebSocket, address, at, { streamObserver: stream });
  return sock;
}

function makeRoom(): string {
  const made = createDynamicRoom(
    { minX: -5, maxX: 5, minZ: -5, maxZ: 5 }, new Set(), OWNER, 10, "Restart room", false
  );
  assert.ok(made.ok);
  return made.id;
}

function comesBackTo(address: string): [string, number, number] {
  const { roomId, spawn } = resolveResumeLogin(address);
  return [roomId, spawn.x, spawn.z];
}

test("everybody who is in the game at a restart comes back to their room and tile", () => {
  const home = makeRoom();
  const places: [string, number, number][] = [[HUB_ROOM_ID, 3, 2], [home, -4, 5], [CHAMBER_ROOM_ID, 2, 1]];
  places.forEach(([roomId, x, z], n) => enter(wallet(n), roomId, { x, z }));
  enter(wallet(8), HUB_ROOM_ID, undefined, true);
  assert.equal(getPlayerLastSession(key(wallet(0))), null);

  // What the server does last. Nobody's connection has closed at this point.
  rememberEveryPlace();
  flushPlayerLastSessionSync();

  const saved = (JSON.parse(fs.readFileSync(file, "utf8")) as { sessions: Record<string, { roomId: string }> }).sessions;
  places.forEach((place, n) => {
    assert.equal(saved[key(wallet(n))]?.roomId, place[0]);
    assert.deepEqual(comesBackTo(wallet(n)), place);
  });
  assert.equal(saved[key(wallet(8))], undefined, "somebody watching a stream has no place");
});

test("after more than 10 minutes, or without the room, it is the Hub", () => {
  const hub = [CHAMBER_ROOM_ID, CHAMBER_DEFAULT_SPAWN.x, CHAMBER_DEFAULT_SPAWN.z];
  setPlayerLastSession(key(wallet(3)), { roomId: HUB_ROOM_ID, x: 3, z: 2, disconnectedAt: Date.now() - 11 * 60_000 });
  assert.deepEqual(comesBackTo(wallet(3)), hub);

  const home = makeRoom();
  setPlayerLastSession(key(wallet(3)), { roomId: home, x: 1, z: 1 });
  assert.deepEqual(comesBackTo(wallet(3)), [home, 1, 1]);
  assert.ok(softDeleteDynamicRoom(home, key(OWNER), false).ok);
  assert.deepEqual(comesBackTo(wallet(3)), hub);

  // A match ends with the server, and its pitch is gone.
  setPlayerLastSession(key(wallet(3)), { roomId: "wc-match-1", x: 1, z: 1 });
  assert.deepEqual(comesBackTo(wallet(3)), hub);
});

test("a tile nobody can stand on any more leads to the room's usual arrival spot", () => {
  const home = makeRoom();
  setPlayerLastSession(key(wallet(4)), { roomId: home, x: 9, z: 9 });
  assert.deepEqual(comesBackTo(wallet(4)), [home, 0, 0]);
});

test("a maze round and a Wilds run do not go on after a restart", () => {
  setPlayerLastSession(key(wallet(5)), { roomId: CANVAS_ROOM_ID, x: 1, z: 1 });
  assert.deepEqual(comesBackTo(wallet(5)), [HUB_ROOM_ID, HUB_MAZE_EXIT_SPAWN.x, HUB_MAZE_EXIT_SPAWN.z]);

  setPlayerLastSession(key(wallet(6)), { roomId: WILDS_ROOM_ID, x: 1, z: 1 });
  const { roomId, spawn } = resolveResumeLogin(wallet(6));
  enter(wallet(6), roomId, spawn);
  assert.equal(getWalletCurrentRoomId(wallet(6)), HUB_ROOM_ID);
});

test("noting the places for a restart does not change where the game puts you before that", () => {
  const address = wallet(7);
  enter(address, HUB_ROOM_ID, { x: 3, z: 2 });
  rememberEveryPlace();
  // Coming in again without a place of their own: a 1v1 match looks up the way back in the same list.
  enter(address, HUB_ROOM_ID);
  rememberEveryPlace();
  const last = getPlayerLastSession(key(address));
  assert.notDeepEqual([last?.x, last?.z], [3, 2]);
});

// The world's own timers would keep this file running. The result is already out by then.
test.after(() => setTimeout(() => process.exit(), 100));
