/**
 * The welcome reuses the JSON of a room's tile lists between joiners. Change a room in every
 * way a player or the server can, and after each change compare what the next joiner gets with
 * a list built from scratch.
 */
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import path from "node:path";
import test, { mock } from "node:test";
import type { WebSocket } from "ws";

import { ChunkIndexedMap } from "../src/chunkIndexedMap.js";
import { ADMIN_ADDRESSES } from "../src/config.js";
import { CANVAS_ROOM_ID, CHAMBER_ROOM_ID } from "../src/roomLayouts.js";
import {
  addClient,
  getRoomLayoutSnapshot,
  refreshTutorialRuntimeLayoutFromTemplate,
  startRoomTick,
} from "../src/rooms.js";
import { DATA_FOLDER } from "../src/dataFolder.js";

const ADMIN = [...ADMIN_ADDRESSES][0]!;
const VISITOR = "NQ07 TESTWELCOMETILESCACHE0000000001";
const LISTS = [
  "obstacles",
  "extraFloorTiles",
  "baseFloorColorTiles",
  "removedBaseFloorTiles",
  "noWalkFloorTiles",
] as const;

type WireMsg = { type: string; [k: string]: any };

class FakeSocket extends EventEmitter {
  readyState = 1;
  sent: WireMsg[] = [];
  private announced: number | null = null;
  send(data: string): void {
    const msg = JSON.parse(data) as WireMsg;
    // A browser shows no progress of a message, so the client is told what is coming.
    if (msg.type === "welcome") assert.equal(this.announced, data.length, "announced with its length");
    this.announced = msg.type === "bigMessageNext" ? msg.chars : null;
    this.sent.push(msg);
  }
  close(): void {
    this.readyState = 3;
    this.emit("close");
  }
  last(type: string): WireMsg | undefined {
    return this.sent.findLast((m) => m.type === type);
  }
}

// Blocks that sit in a room's map must never be edited in place: the cache would not notice.
const frozen = (v: unknown): void => {
  if (!v || typeof v !== "object" || Object.isFrozen(v)) return;
  Object.freeze(v);
  Object.values(v).forEach(frozen);
};
const originalSet = ChunkIndexedMap.prototype.set;
ChunkIndexedMap.prototype.set = function (k, v) {
  frozen(v);
  return originalSet.call(this, k, v);
};

const DATA_DIR = DATA_FOLDER;
const touched = ["rooms.json", "rooms/tutorial.json"]
  .map((f) => path.join(DATA_DIR, f))
  .map((f) => ({ f, was: fs.existsSync(f) ? fs.readFileSync(f) : null }));
test.after(() => {
  for (const { f, was } of touched) if (was) fs.writeFileSync(f, was);
});

mock.timers.enable({ apis: ["Date"], now: Date.now() });
const settle = async (): Promise<void> => {
  for (let i = 0; i < 4; i++) await new Promise((r) => setImmediate(r));
};
const ticks = (): Promise<void> => new Promise((r) => setTimeout(r, 130));

async function send(sock: FakeSocket, msg: WireMsg): Promise<void> {
  mock.timers.tick(1500); // past every rate limit
  sock.emit("message", JSON.stringify(msg));
  await settle();
}

function connect(roomId: string, address: string, spawn = { x: 0, z: 0 }): FakeSocket {
  const sock = new FakeSocket();
  addClient(roomId, sock as unknown as WebSocket, address, spawn);
  return sock;
}

/** The lists of a room as a new joiner gets them; checked against freshly built ones. */
function joinAndCompare(roomId: string, step: string): string {
  const fresh = getRoomLayoutSnapshot(roomId) as unknown as Record<string, unknown>;
  assert.ok(fresh, `${step}: no snapshot`);
  const sock = connect(roomId, VISITOR);
  const welcome = sock.last("welcome")!;
  sock.close();
  assert.equal(welcome.roomId, roomId, step);
  for (const list of LISTS) {
    assert.deepEqual(welcome[list], JSON.parse(JSON.stringify(fresh[list])), `${step}: ${list}`);
  }
  return JSON.stringify(LISTS.map((l) => fresh[l]));
}

function checker(roomId: string): (step: string) => void {
  let before = joinAndCompare(roomId, "start");
  return (step) => {
    const now = joinAndCompare(roomId, step);
    assert.ok(now !== before, `${step}: did not change the room, so nothing was tested`);
    before = now;
  };
}

async function createRoom(sock: FakeSocket): Promise<string> {
  await send(sock, {
    type: "createRoom",
    widthTiles: 15,
    heightTiles: 15,
    displayName: "Welcome cache",
    isPublic: false,
  });
  return sock.last("welcome")!.roomId as string;
}

startRoomTick();

test("a joiner gets the current blocks and floor after every kind of edit", async () => {
  const admin = connect(CHAMBER_ROOM_ID, ADMIN);
  const roomId = await createRoom(admin);
  const check = checker(roomId);
  const step = async (msg: WireMsg, name = msg.type): Promise<void> => {
    await send(admin, msg);
    check(name);
  };

  await step({ type: "placeBlock", x: 3, z: 3, colorRgb: 0x112233 });
  await step({ type: "placeBlock", x: 3, z: 3, hex: true }, "stacked block");
  await step({ type: "setObstacleProps", x: 3, z: 3, y: 0, half: true, colorRgb: 0xff, passable: false });
  await step({ type: "setObstacleProps", x: 3, z: 3, y: 1, hex: true, locked: true, colorRgb: 0xff, passable: true }, "lock");
  await step({ type: "moveObstacle", fromX: 3, fromZ: 3, fromY: 0, toX: 4, toZ: 4, toY: 0 });
  await step({ type: "removeObstacle", x: 4, z: 4, y: 0 });

  await step({ type: "placeSignboard", x: -3, z: 3, message: "hello" });
  await step({ type: "moveObstacle", fromX: -3, fromZ: 3, fromY: 0, toX: -4, toZ: 3, toY: 0 }, "move signpost");
  const sign = getRoomLayoutSnapshot(roomId)!.signboards[0]!;
  assert.equal(getRoomLayoutSnapshot(roomId)!.obstacles.find((o) => o.x === -4)?.signboardId, sign.id);
  await step({ type: "removeSignboard", signboardId: sign.id });

  await step({ type: "placePendingTeleporter", x: 5, z: -3 });
  await step({ type: "configureTeleporter", x: 5, z: -3, y: 0, destRoomId: CHAMBER_ROOM_ID, destX: 0, destZ: 3 });
  await step({ type: "placePendingTeleporter", x: 7, z: -3 }, "second teleporter");
  await step({ type: "placeTeleporterBidirectionalPair", x: 7, z: -3, y: 0, destX: 7, destZ: -1 });
  await step({ type: "moveObstacle", fromX: 7, fromZ: -1, fromY: 0, toX: 7, toZ: 1, toY: 0 }, "move paired teleporter");
  await step({ type: "removeObstacle", x: 7, z: -3, y: 0 }, "remove both of a pair");

  await step({ type: "placePendingGate", x: 1, z: 0, exitDir: 0, faceDir: 0, colorRgb: 0x445566 });
  await step({
    type: "setGateAuthorizedAddresses",
    x: 1,
    z: 0,
    y: 0,
    addresses: [ADMIN, "NQ07 TESTWELCOMETILESCACHE0000000002"],
  });
  await step({ type: "openGate", x: 1, z: 0, y: 0 });
  mock.timers.tick(5000);
  await ticks();
  check("gate closes by itself");

  await step({ type: "placeUnlockPad", x: -5, z: -5, amountLuna: "100000" });
  await step({ type: "setUnlockPadConfig", x: -5, z: -5, y: 0, buttonLabel: "Open up" });

  await step({ type: "placeSaleDisplay", x: -6, z: -2 });
  const displayId = admin.last("saleDisplays")!.saleDisplays[0].id as string;
  await step({ type: "moveSaleDisplay", id: displayId, x: -6, z: -1 });
  await step({ type: "deleteSaleDisplay", id: displayId });

  await step({ type: "placeBlock", x: 5, z: 5, claimable: true }, "mineable block");

  await step({ type: "placeExtraFloor", x: 6, z: 6, colorRgb: 0x778899 }, "recolour base floor");
  await step({ type: "placeExtraFloor", x: 8, z: 0, colorRgb: 0x778899 }, "extra floor");
  await step({ type: "placeExtraFloor", x: 8, z: 0, colorRgb: 0x778800 }, "recolour extra floor");
  await step({ type: "paintNoWalkFloor", x: 6, z: 6 });
  await step({ type: "clearNoWalkFloor", x: 6, z: 6 });
  await step({ type: "removeExtraFloor", x: 8, z: 0 });
  await step({ type: "removeExtraFloor", x: 6, z: 6 }, "remove base floor");
  await step({ type: "placeExtraFloor", x: 6, z: 6, colorRgb: 1 }, "restore base floor");

  await send(admin, { type: "placeBlock", x: 0, z: -6 });
  await send(admin, { type: "publishDesign", kind: "object", minX: 0, maxX: 0, minZ: -6, maxZ: -6, name: "Cube" });
  const designId = admin.last("designPublished")!.design.id as string;
  check("block for a design");
  await step({ type: "placeDesignInRoom", designId, anchorX: 3, anchorZ: -6, yawSteps: 0 });
  await send(admin, { type: "deleteDesign", designId });

  // Someone who walks in through a teleporter takes the other path into the room.
  const visitor = connect(CHAMBER_ROOM_ID, VISITOR);
  await send(visitor, { type: "joinRoom", roomId });
  const welcome = visitor.last("welcome")!;
  assert.equal(welcome.roomId, roomId);
  const fresh = getRoomLayoutSnapshot(roomId) as unknown as Record<string, unknown>;
  for (const l of LISTS) assert.deepEqual(welcome[l], JSON.parse(JSON.stringify(fresh[l])), l);
  visitor.close();

  // Emptied and entered again: the lists were dropped and are built anew.
  await send(admin, { type: "joinRoom", roomId: CHAMBER_ROOM_ID });
  await ticks();
  joinAndCompare(roomId, "after the room was empty");
  await send(admin, { type: "deleteRoom", roomId });
  admin.close();
});

test("mining, reactivation and a template reload in the tutorial room", async () => {
  refreshTutorialRuntimeLayoutFromTemplate();
  const mine = getRoomLayoutSnapshot("tutorial")!.obstacles.find((o) => o.claimable)!;
  const { x, z } = mine;
  // Each wallet can mine here once, and that is saved: use a new one every run.
  const miner = connect("tutorial", `NQ07 TESTWELCOMEMINER${Date.now()}`, { x, z: z + 1 });
  const check = checker("tutorial");
  await send(miner, { type: "beginBlockClaim", x, z });
  const claimId = miner.last("blockClaimOffered")?.claimId;
  assert.ok(claimId, JSON.stringify(miner.sent.at(-1)));
  for (let i = 0; i < 12; i++) {
    mock.timers.tick(400);
    miner.emit("message", JSON.stringify({ type: "blockClaimTick", claimId }));
  }
  await send(miner, { type: "completeBlockClaim", claimId });
  assert.equal(miner.last("blockClaimResult")?.ok, true, JSON.stringify(miner.last("blockClaimResult")));
  check("mined");
  mock.timers.tick(61_000);
  await ticks();
  check("mineable again");
  refreshTutorialRuntimeLayoutFromTemplate();
  check("template reload");
  miner.close();
});

test("a second joiner reuses the lists, and the maze room matches too", () => {
  const stay = connect(CANVAS_ROOM_ID, ADMIN);
  joinAndCompare(CANVAS_ROOM_ID, "maze");
  let built = 0;
  const stringify = JSON.stringify;
  JSON.stringify = ((v: any, ...rest: any[]) => {
    if (Array.isArray(v) && v[0] && typeof v[0] === "object" && "passable" in v[0]) built++;
    return (stringify as any)(v, ...rest);
  }) as typeof JSON.stringify;
  try {
    connect(CANVAS_ROOM_ID, VISITOR).close();
  } finally {
    JSON.stringify = stringify;
  }
  assert.equal(built, 0);
  stay.close();
});

// The world's own timers would keep this file running. The result is already out by then.
test.after(() => setTimeout(() => process.exit(), 100));
