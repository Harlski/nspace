/** Dice: where one may roll to, and a real room in which a player walks into one. */
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import path from "node:path";
import test, { mock } from "node:test";
import { fileURLToPath } from "node:url";
import type { WebSocket } from "ws";

import { ADMIN_ADDRESSES } from "../src/config.js";
import {
  DIE_REST_MS,
  DIE_ROAM_TILES,
  dieWire,
  isWalkingTo,
  MAX_DICE,
  rollFace,
  rollMs,
  rollTo,
  rollWire,
  tileAhead,
} from "../src/dice/index.js";
import { sanitizeObstaclePropsForExport } from "../src/designSnapshot.js";
import type { TerrainProps } from "../src/grid.js";
import { copyRoom } from "../src/land/roomCopy.js";
import { CHAMBER_ROOM_ID } from "../src/roomLayouts.js";
import { addClient, getRoomLayoutSnapshot, startRoomTick } from "../src/rooms.js";

const EAST = { vx: 5, vz: 0 };
const ORIGIN = { x: 0, z: 0 };
const anywhere = (): boolean => true;
const dist = (a: { x: number; z: number }, b: { x: number; z: number }): number =>
  Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));

test("every face comes up, and nothing else", () => {
  const seen = new Set(Array.from({ length: 600 }, rollFace));
  assert.deepEqual([...seen].sort(), [1, 2, 3, 4, 5, 6]);
  assert.equal(dieWire({ face: 9, homeX: 0, homeZ: 0 }).face, 1);
  assert.deepEqual(dieWire({ face: 4, homeX: 7, homeZ: 7 }), { face: 4 });
});

test("a roll is told until it is over", () => {
  const roll = { address: "NQ00", displayName: "Somebody", until: 9000 };
  assert.deepEqual(rollWire(roll, 5000), { address: "NQ00", displayName: "Somebody", leftMs: 4000 });
  assert.equal(rollWire(roll, 9000), undefined);
  assert.equal(rollWire(undefined, 0), undefined);
});

test("a walker reaches a die between the tiles, not from the middle of the tile before it", () => {
  assert.equal(tileAhead({ x: 0, z: 0, vx: 0, vz: 0 }), null);
  assert.deepEqual(tileAhead({ x: 0, z: 0, ...EAST }), { x: 0, z: 0 });
  assert.deepEqual(tileAhead({ x: 0.1, z: 0, ...EAST }), { x: 1, z: 0 });
  assert.equal(isWalkingTo({ x: 0.1, z: 0, ...EAST }, { x: 1, z: 0 }), true);
  assert.equal(isWalkingTo({ x: 1.1, z: 0, ...EAST }, { x: 1, z: 0 }), false);
});

test("on open floor a die rolls 2 to 4 tiles, away from the player", () => {
  const ends = Array.from({ length: 300 }, () => rollTo({ from: ORIGIN, push: EAST, home: ORIGIN, mayEnter: anywhere }));
  for (const to of ends) {
    assert.ok(to.x >= 2 && to.x <= 4, JSON.stringify(to));
    assert.ok(to.z === 0 || Math.abs(to.z) === to.x, JSON.stringify(to));
  }
  assert.ok(new Set(ends.map((t) => `${t.x},${t.z}`)).size > 4);
});

test("a die stays near the tile it was put on, however often it is pushed the same way", () => {
  let at = { x: 0, z: 0 };
  for (let i = 0; i < 300; i++) {
    const to = rollTo({ from: at, push: EAST, home: ORIGIN, mayEnter: anywhere });
    assert.ok(dist(to, ORIGIN) <= DIE_ROAM_TILES, JSON.stringify(to));
    assert.notDeepEqual(to, at);
    at = to;
  }
});

test("a die stops at a block, never slips between two corners, and rolls on the spot when closed in", () => {
  const wall = new Set(["2,0", "2,1", "2,-1", "1,1", "1,-1", "0,1", "0,-1"]);
  const mayEnter = (x: number, z: number): boolean => !wall.has(`${x},${z}`);
  for (let i = 0; i < 100; i++) {
    assert.deepEqual(rollTo({ from: ORIGIN, push: EAST, home: ORIGIN, mayEnter }), { x: 1, z: 0 });
  }
  // Only the tiles that touch at a corner are open.
  const corners = (x: number, z: number): boolean => Math.abs(x) === 1 && Math.abs(z) === 1;
  assert.deepEqual(rollTo({ from: ORIGIN, push: EAST, home: ORIGIN, mayEnter: corners }), ORIGIN);
  assert.deepEqual(rollTo({ from: ORIGIN, push: EAST, home: ORIGIN, mayEnter: () => false }), ORIGIN);
  // In a dead end it comes back past the player.
  const back = rollTo({ from: ORIGIN, push: EAST, home: ORIGIN, mayEnter: (x, z) => z === 0 && x < 0 });
  assert.ok(back.x <= -2 && back.z === 0);
});

test("a die ends on a tile with a player only when there is no other", () => {
  const lane = (x: number, z: number): boolean => z === 0 && x > 0 && x <= 4;
  for (let i = 0; i < 50; i++) {
    const to = rollTo({ from: ORIGIN, push: EAST, home: ORIGIN, mayEnter: lane, taken: (x) => x > 1 });
    assert.deepEqual(to, { x: 1, z: 0 });
  }
  assert.deepEqual(rollTo({ from: ORIGIN, push: EAST, home: ORIGIN, mayEnter: lane, taken: anywhere }), { x: 1, z: 0 });
});

test("a die goes along with a room copied to land, and is left out of prefabs", () => {
  const die: TerrainProps = {
    passable: true, half: false, quarter: false, hex: false, pyramid: false, sphere: false,
    ramp: false, rampDir: 0, colorRgb: 0xffffff, die: { face: 3, homeX: 1, homeZ: 0 },
  };
  assert.equal(sanitizeObstaclePropsForExport(die), null);
  const none = new Set<string>();
  const { blocks } = copyRoom(
    {
      bounds: { minX: -1, minZ: -1, maxX: 1, maxZ: 1 },
      placed: new Map([["0,0,0", die]]),
      floorColors: new Map(), removedFloor: none, noWalk: none, signs: [], billboardTiles: none,
    },
    { sourceRoomId: "a", landRoomId: "land", x: 100, z: 50, yaw: 0, mayExposeRoom: () => true }
  );
  assert.deepEqual([...blocks].map(([k, p]) => [k, p.die]), [["101,51,0", { face: 3, homeX: 102, homeZ: 51 }]]);
});

// ------------------------------------------------------------------ in a room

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
  last(type: string): WireMsg | undefined {
    return this.sent.findLast((m) => m.type === type);
  }
}

mock.timers.enable({ apis: ["Date"], now: Date.now() });
startRoomTick();

const ADMIN = [...ADMIN_ADDRESSES][0]!;
const VISITOR = "NQ07 TESTDICE00000000000000000000001";

async function send(sock: FakeSocket, msg: WireMsg): Promise<void> {
  mock.timers.tick(1500); // past every rate limit
  sock.emit("message", JSON.stringify(msg));
  for (let i = 0; i < 4; i++) await new Promise((r) => setImmediate(r));
}

/** Lets the room's clock run, in steps as short as its real ticks. */
async function play(ms: number): Promise<void> {
  for (let t = 0; t < ms; t += 50) {
    mock.timers.tick(50);
    await new Promise((r) => setTimeout(r, 55));
  }
}

function connect(roomId: string, address: string, spawn: { x: number; z: number }): FakeSocket {
  const sock = new FakeSocket();
  addClient(roomId, sock as unknown as WebSocket, address, spawn);
  return sock;
}

test("in a room: build, walk into it, move, delete", async () => {
  const owner = connect(CHAMBER_ROOM_ID, ADMIN, { x: 0, z: 0 });
  await send(owner, { type: "createRoom", widthTiles: 15, heightTiles: 15, displayName: "Dice", isPublic: false });
  const roomId = owner.last("welcome")!.roomId as string;
  assert.notEqual(roomId, CHAMBER_ROOM_ID, `no room of its own: ${JSON.stringify(owner.last("error"))}`);
  const dice = () => getRoomLayoutSnapshot(roomId)!.obstacles.filter((o) => o.die);
  const { x: ox, z: oz } = owner.last("welcome")!.self as { x: number; z: number };

  // Two tiles from the owner, on whichever side has room.
  const dir = ox > 0 ? -1 : 1;
  const at = { x: ox + 2 * dir, z: oz };
  await send(owner, { type: "placeDie", ...at });
  assert.equal(dice().length, 1, JSON.stringify(owner.sent.at(-1)));
  assert.deepEqual([dice()[0]!.x, dice()[0]!.z, dice()[0]!.passable], [at.x, at.z, true]);
  assert.equal("homeX" in dice()[0]!.die!, false);

  await send(owner, { type: "placeDie", ...at });
  await send(owner, { type: "placeBlock", ...at });
  await send(owner, { type: "placeSignboard", ...at, message: "hi" });
  await send(owner, { type: "setObstacleProps", ...at, y: 0, passable: false, hex: true });
  await send(owner, { type: "placeBlock", x: ox, z: oz + 2 });
  await send(owner, { type: "moveObstacle", fromX: ox, fromZ: oz + 2, fromY: 0, toX: at.x, toZ: at.z, toY: 1 });
  const onTile = getRoomLayoutSnapshot(roomId)!.obstacles.filter((o) => o.x === at.x && o.z === at.z);
  assert.equal(onTile.length, 1, "nothing goes on top of a die or into it");
  assert.ok(onTile[0]!.die && onTile[0]!.passable && !onTile[0]!.hex);

  // Standing next to it does nothing.
  await send(owner, { type: "moveTo", x: ox + dir, z: oz });
  await play(500);
  assert.deepEqual([dice()[0]!.x, dice()[0]!.z], [at.x, at.z]);

  const before = owner.sent.length;
  await send(owner, { type: "moveTo", ...at });
  await play(500);
  const rolls = owner.sent.slice(before).filter((m) => m.type === "obstaclesDelta");
  assert.equal(rolls.length, 1, JSON.stringify(rolls));
  const [tile] = rolls[0]!.add;
  assert.deepEqual(rolls[0]!.remove, [`${at.x},${at.z},0`]);
  assert.ok(tile.die.face >= 1 && tile.die.face <= 6);
  const { address, displayName, leftMs, from } = tile.die.roll;
  assert.deepEqual(from, { ...at, ms: rollMs(at, tile) });
  assert.equal(leftMs, from.ms + DIE_REST_MS);
  assert.deepEqual([address, displayName], [owner.last("welcome")!.self.address, owner.last("welcome")!.self.displayName]);
  assert.equal(dice().length, 1);
  assert.deepEqual([dice()[0]!.x, dice()[0]!.z, dice()[0]!.die], [tile.x, tile.z, { face: tile.die.face }]);

  // While the result stands, walking into it does nothing.
  const walkTo = async (to: { x: number; z: number }): Promise<WireMsg[]> => {
    const n = owner.sent.length;
    await send(owner, { type: "moveTo", x: to.x, z: to.z });
    await play(1500); // four tiles, also diagonally
    return owner.sent.slice(n).filter((m) => m.type === "obstaclesDelta");
  };
  assert.deepEqual(await walkTo(tile), []);
  assert.deepEqual([dice()[0]!.x, dice()[0]!.z], [tile.x, tile.z]);

  // Someone who joins now sees it lie there, who rolled it and how long that still stands; the roll itself is over.
  const visitor = connect(CHAMBER_ROOM_ID, VISITOR, { x: 0, z: 0 });
  await send(visitor, { type: "joinRoom", roomId });
  const seen = visitor.last("welcome")!.obstacles.filter((o: WireMsg) => o.die);
  assert.deepEqual(seen.map((o: WireMsg) => [o.x, o.z, o.die.face]), [[tile.x, tile.z, tile.die.face]]);
  const told = visitor.last("obstaclesDelta")!.add[0].die.roll;
  assert.deepEqual([told.address, told.displayName, "from" in told], [address, displayName, false]);
  assert.ok(told.leftMs > 0 && told.leftMs < leftMs, String(told.leftMs));
  // Someone who may not build here cannot put one down.
  await send(visitor, { type: "placeDie", x: ox, z: oz + 4 });
  assert.equal(dice().length, 1);
  visitor.close();

  // After that it rolls again. Moved right away, it keeps its result for the rest of the time.
  mock.timers.tick(leftMs);
  assert.deepEqual(await walkTo(at), []);
  assert.equal((await walkTo(tile)).length, 1);
  const second = dice()[0]!;
  assert.deepEqual(second.die, { face: second.die!.face }, "room previews do not say who rolled");
  const from2 = { fromX: second.x, fromZ: second.z, fromY: 0 };
  await send(owner, { type: "moveObstacle", ...from2, toX: ox, toZ: oz + 4 * dir, toY: 1 });
  assert.deepEqual([dice()[0]!.x, dice()[0]!.z], [second.x, second.z], "never up on another level");
  // Beside the owner, and so always within reach.
  const back = { x: tile.x - dir, z: tile.z };
  const dest = second.x === back.x && second.z === back.z ? { x: back.x, z: back.z - Math.sign(back.z || 1) } : back;
  await send(owner, { type: "moveObstacle", ...from2, toX: dest.x, toZ: dest.z, toY: 0 });
  assert.deepEqual([dice()[0]!.x, dice()[0]!.z, dice()[0]!.die], [dest.x, dest.z, second.die]);
  const movedRoll = owner.last("obstaclesDelta")!.add[0].die.roll;
  assert.ok(movedRoll.address === address && movedRoll.leftMs > 0 && !movedRoll.from, JSON.stringify(movedRoll));

  await send(owner, { type: "removeObstacle", ...dest, y: 0 });
  assert.equal(dice().length, 0);

  const { minX, maxX, minZ, maxZ } = getRoomLayoutSnapshot(roomId)!.roomBounds;
  for (let x = minX; x <= maxX && !owner.last("error"); x++) {
    for (let z = minZ; z <= maxZ; z++) await send(owner, { type: "placeDie", x, z });
  }
  assert.equal(dice().length, MAX_DICE);
  assert.equal(owner.last("error")?.code, "dice_limit");

  await send(owner, { type: "deleteRoom", roomId });
  owner.close();
});

// A run that fails halfway leaves its room behind, until the owner may not make another one.
const roomsFile = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data", "rooms.json");
const roomsBefore = fs.existsSync(roomsFile) ? fs.readFileSync(roomsFile) : null;

// The world's own timers would keep this file running. The result is already out by then.
test.after(() => {
  setTimeout(() => {
    if (roomsBefore) fs.writeFileSync(roomsFile, roomsBefore);
    process.exit();
  }, 100);
});
