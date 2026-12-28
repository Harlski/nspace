/**
 * Placing a prefab replaces everything in its area. What a player may take out that way, and what
 * goes with it, is the same as for deleting the blocks one by one.
 */
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import test, { mock } from "node:test";
import type { WebSocket } from "ws";

import { ADMIN_ADDRESSES } from "../src/config.js";
import { HUB_ROOM_ID } from "../src/roomLayouts.js";
import { addClient, getRoomLayoutSnapshot } from "../src/rooms.js";
import { getBillboardsForRoom } from "../src/billboards.js";
import { getSaleDisplaysForRoom } from "../src/saleDisplays.js";
import { getSignboardsForRoom } from "../src/signboards.js";
import { hasUnlockPadGrant, recordUnlockPadGrant } from "../src/unlockPad/grantStore.js";

const ADMIN = [...ADMIN_ADDRESSES][0]!;
const PLAYER = "NQ07 TESTPREFABPLACEMENTRULES000000001";

type Msg = { type: string; [k: string]: any };

class FakeSocket extends EventEmitter {
  readyState = 1;
  sent: Msg[] = [];
  send(data: string): void {
    this.sent.push(JSON.parse(data) as Msg);
  }
  close(): void {
    this.readyState = 3;
    this.emit("close");
  }
  last(type: string): Msg | undefined {
    return this.sent.findLast((m) => m.type === type);
  }
}

mock.timers.enable({ apis: ["Date"], now: Date.now() });

async function send(sock: FakeSocket, msg: Msg): Promise<void> {
  mock.timers.tick(1500); // past every rate limit
  sock.emit("message", JSON.stringify(msg));
  for (let i = 0; i < 4; i++) await new Promise((r) => setImmediate(r));
}

function connect(address: string, x: number, z: number): FakeSocket {
  const sock = new FakeSocket();
  addClient(HUB_ROOM_ID, sock as unknown as WebSocket, address, { x, z });
  return sock;
}

/** The two stand apart from every area used below, and reach all of them. */
const admin = connect(ADMIN, 8, 8);
const player = connect(PLAYER, 9, 8);

const room = (): Msg => JSON.parse(JSON.stringify(getRoomLayoutSnapshot(HUB_ROOM_ID)));
const blocks = (): Msg[] => room().obstacles as Msg[];
const blockAt = (x: number, z: number, y = 0): Msg | undefined =>
  blocks().find((o) => o.x === x && o.z === z && (o.y ?? 0) === y);

/** One white cube in the middle of 3x3 tiles, saved by `sock`. */
async function savePrefab(sock: FakeSocket, visibility = "private"): Promise<string> {
  await send(sock, { type: "placeBlock", x: 11, z: 11, colorRgb: 0xffffff });
  await send(sock, { type: "publishDesign", kind: "object", minX: 10, maxX: 12, minZ: 10, maxZ: 12, name: "Cube", visibility });
  const id = sock.last("designPublished")!.design.id as string;
  await send(sock, { type: "removeObstacle", x: 11, z: 11, y: 0 });
  assert.equal(blockAt(11, 11), undefined);
  return id;
}

async function place(sock: FakeSocket, designId: string, anchorX: number, anchorZ: number): Promise<Msg> {
  await send(sock, { type: "placeDesignInRoom", designId, anchorX, anchorZ, yawSteps: 0 });
  return sock.last("designStampResult")!;
}

test("prefabs follow the rules for single blocks", async (t) => {
  const mine = await savePrefab(player);
  const admins = await savePrefab(admin);
  /** Every area is 3x3 tiles from (4, 3). */
  const X = 4;
  const Z = 3;
  const clear = async (): Promise<void> => {
    for (const y of [2, 1, 0]) {
      for (const b of blocks().filter((o) => o.x >= X && o.x <= X + 2 && o.z >= Z && o.z <= Z + 2 && (o.y ?? 0) === y)) {
        await send(admin, { type: "removeObstacle", x: b.x, z: b.z, y });
      }
    }
  };

  /** The player's prefab is refused and the room stays as it was. The admin's goes through. */
  const onlyAdminMay = async (): Promise<void> => {
    const before = room();
    assert.deepEqual(await place(player, mine, X, Z), { type: "designStampResult", ok: false, code: "protected_block" });
    assert.deepEqual(room(), before);
    assert.equal((await place(admin, admins, X, Z)).ok, true);
    assert.equal(blockAt(X + 1, Z + 1)?.colorRgb, 0xffffff);
  };

  await t.test("plain blocks are replaced, at every height", async () => {
    await send(admin, { type: "placeBlock", x: X, z: Z, colorRgb: 0x112233 });
    await send(admin, { type: "placeBlock", x: X, z: Z, colorRgb: 0x112233 });
    assert.equal((await place(player, mine, X, Z)).ok, true);
    assert.equal(blockAt(X, Z), undefined);
    assert.equal(blockAt(X, Z, 1), undefined);
    assert.equal(blockAt(X + 1, Z + 1)?.colorRgb, 0xffffff);
    await clear();
  });

  await t.test("a locked block, also on top of others", async () => {
    await send(admin, { type: "placeBlock", x: X + 2, z: Z });
    await send(admin, { type: "placeBlock", x: X + 2, z: Z });
    await send(admin, { type: "setObstacleProps", x: X + 2, z: Z, y: 1, locked: true, passable: false, colorRgb: 1 });
    await onlyAdminMay();
    assert.equal(blockAt(X + 2, Z), undefined);
    await clear();
  });

  await t.test("a locked block next to the area does not matter", async () => {
    await send(admin, { type: "placeBlock", x: X + 3, z: Z });
    await send(admin, { type: "setObstacleProps", x: X + 3, z: Z, y: 0, locked: true, passable: false, colorRgb: 1 });
    assert.equal((await place(player, mine, X, Z)).ok, true);
    assert.equal(blockAt(X + 3, Z)?.locked, true);
    await send(admin, { type: "removeObstacle", x: X + 3, z: Z, y: 0 });
    await clear();
  });

  await t.test("a mining block: locked stays, unlocked is replaced", async () => {
    await send(admin, { type: "placeBlock", x: X, z: Z, claimable: true });
    assert.equal(blockAt(X, Z)?.claimable, true);
    assert.equal((await place(player, mine, X, Z)).ok, true);
    assert.equal(blockAt(X, Z), undefined);
    await clear();
    await send(admin, { type: "placeBlock", x: X, z: Z, claimable: true });
    await send(admin, { type: "setObstacleProps", x: X, z: Z, y: 0, claimable: true, locked: true, passable: false, colorRgb: 1 });
    await onlyAdminMay();
    await clear();
  });

  await t.test("a billboard, also when only a part of it is in the area", async () => {
    await send(admin, { type: "placeBillboard", x: X + 2, z: Z, orientation: "horizontal", advertId: "nimiq_bb", advertIds: ["nimiq_bb"], intervalMs: 8000 });
    assert.equal(getBillboardsForRoom(HUB_ROOM_ID).length, 1, JSON.stringify(admin.sent.at(-1)));
    const slabs = blocks().length;
    assert.ok(blockAt(X + 2, Z) && blockAt(X + 3, Z), "it reaches past the area");
    await onlyAdminMay();
    assert.equal(getBillboardsForRoom(HUB_ROOM_ID).length, 0);
    assert.deepEqual(player.last("billboards")!.billboards, []);
    assert.equal(blocks().length, slabs - 4 + 1, "the whole billboard is gone, the cube is there");
    await clear();
  });

  await t.test("a sale display", async () => {
    await send(admin, { type: "placeSaleDisplay", x: X, z: Z });
    assert.equal(getSaleDisplaysForRoom(HUB_ROOM_ID).length, 1);
    await onlyAdminMay();
    assert.equal(getSaleDisplaysForRoom(HUB_ROOM_ID).length, 0);
    assert.deepEqual(player.last("saleDisplays")!.saleDisplays, []);
    await clear();
  });

  await t.test("a sign goes with its post", async () => {
    await send(admin, { type: "placeSignboard", x: X, z: Z, message: "hello" });
    assert.equal(getSignboardsForRoom(HUB_ROOM_ID).length, 1);
    assert.equal((await place(player, mine, X, Z)).ok, true);
    assert.equal(blockAt(X, Z), undefined);
    assert.equal(getSignboardsForRoom(HUB_ROOM_ID).length, 0);
    assert.deepEqual(player.last("signboards")!.signboards, []);
    assert.ok(player.last("obstaclesDelta")!.remove.includes(`${X},${Z},0`));
    await clear();
  });

  await t.test("a teleporter goes with its other end", async () => {
    await send(admin, { type: "placePendingTeleporter", x: X, z: Z });
    await send(admin, { type: "placeTeleporterBidirectionalPair", x: X, z: Z, y: 0, destX: 12, destZ: 3 });
    assert.ok(blockAt(12, 3)?.teleporter, JSON.stringify(admin.sent.at(-1)));
    assert.equal((await place(player, mine, X, Z)).ok, true);
    assert.equal(blockAt(X, Z), undefined);
    assert.equal(blockAt(12, 3), undefined);
    assert.ok(player.last("obstaclesDelta")!.remove.includes("12,3,0"));
    await clear();
  });

  await t.test("a gate: locked stays, unlocked is replaced", async () => {
    const gate = { type: "placePendingGate", x: X + 1, z: Z + 1, exitDir: 0, faceDir: 0, colorRgb: 0x445566 };
    await send(admin, gate);
    assert.ok(blockAt(X + 1, Z + 1)?.gate);
    assert.equal((await place(player, mine, X, Z)).ok, true);
    assert.equal(blockAt(X + 1, Z + 1)?.gate, undefined);
    await clear();
    await send(admin, gate);
    await send(admin, { type: "setObstacleProps", x: X + 1, z: Z + 1, y: 0, locked: true, passable: false, colorRgb: 1, rampDir: 0, gateExitDir: 0 });
    assert.equal(blockAt(X + 1, Z + 1)?.locked, true);
    await onlyAdminMay();
    await clear();
  });

  await t.test("an unlock pad takes its grants with it", async () => {
    await send(admin, { type: "placeUnlockPad", x: X, z: Z, amountLuna: "100000" });
    const { instanceId } = blockAt(X, Z)!.unlockPad;
    recordUnlockPadGrant({ wallet: PLAYER, roomId: HUB_ROOM_ID, instanceId } as Parameters<typeof recordUnlockPadGrant>[0]);
    assert.equal(hasUnlockPadGrant(PLAYER, HUB_ROOM_ID, instanceId), true);
    assert.equal((await place(admin, admins, X, Z)).ok, true);
    assert.equal(blockAt(X, Z), undefined);
    assert.equal(hasUnlockPadGrant(PLAYER, HUB_ROOM_ID, instanceId), false);
    await clear();
  });

  await t.test("copies of locked blocks are locked for admins only", async () => {
    await send(admin, { type: "placeBlock", x: 11, z: 11 });
    await send(admin, { type: "setObstacleProps", x: 11, z: 11, y: 0, locked: true, passable: false, colorRgb: 7 });
    await send(admin, { type: "publishDesign", kind: "object", minX: 10, maxX: 12, minZ: 10, maxZ: 12, name: "Locked", visibility: "public" });
    const id = admin.last("designPublished")!.design.id as string;
    assert.equal((await place(player, id, X, Z)).ok, true);
    assert.equal(blockAt(X + 1, Z + 1)?.colorRgb, 7);
    assert.ok(!blockAt(X + 1, Z + 1)?.locked);
    assert.equal((await place(admin, id, X, Z)).ok, true);
    assert.equal(blockAt(X + 1, Z + 1)?.locked, true);
    await clear();
  });
});

// The world's own timers would keep this file running. The result is already out by then.
test.after(() => setTimeout(() => process.exit(), 100));
