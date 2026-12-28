/**
 * A teleporter to a private room works for everybody. Which room it leads to is told to those who
 * run that room: its owner, its builders and admins.
 */
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import test, { mock } from "node:test";
import type { WebSocket } from "ws";

import { ADMIN_ADDRESSES } from "../src/config.js";
import { HUB_ROOM_ID } from "../src/roomLayouts.js";
import { softDeleteDynamicRoom, updateDynamicRoomMetadata } from "../src/roomRegistry.js";
import { addClient, extractBuildShellForTutorialTemplate, getRoomLayoutSnapshot } from "../src/rooms.js";
import { TUTORIAL_STAGING_ROOM_ID } from "../src/tutorial/roomIds.js";

const ADMIN = [...ADMIN_ADDRESSES][0]!;
const OWNER = "NQ07 TESTTELEPORTERTARGET000000000001";
const BUILDER = "NQ07 TESTTELEPORTERTARGET000000000002";
const VISITOR = "NQ07 TESTTELEPORTERTARGET000000000003";
const LATER = "NQ07 TESTTELEPORTERTARGET000000000004";
const NAME = "Quiet greenhouse";
const NOT_TOLD = { targetRoomId: "", targetX: 0, targetZ: 0 };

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

function connect(address: string, x = 8, z = 8, roomId = HUB_ROOM_ID): FakeSocket {
  const sock = new FakeSocket();
  addClient(roomId, sock as unknown as WebSocket, address, { x, z });
  return sock;
}

const X = 6;
const Z = 6;
const targetIn = (tiles: Msg[], x = X, z = Z): unknown => tiles.find((t) => t.x === x && t.z === z)?.teleporter;
const inDelta = (sock: FakeSocket): unknown => targetIn(sock.last("obstaclesDelta")!.add);
/** What somebody who comes in now is told. */
function onArrival(address: string): unknown {
  const sock = connect(address);
  const at = targetIn(sock.last("welcome")!.obstacles);
  sock.close();
  return at;
}

test("a teleporter to a private room", async (t) => {
  const owner = connect(OWNER);
  await send(owner, { type: "createRoom", widthTiles: 11, heightTiles: 11, displayName: NAME, isPublic: false });
  const roomId = owner.last("welcome")!.roomId as string;
  const told = { targetRoomId: roomId, targetX: 1, targetZ: 1, targetRoomDisplayName: NAME };
  const patch = (p: Parameters<typeof updateDynamicRoomMetadata>[1]): void =>
    assert.deepEqual(updateDynamicRoomMetadata(roomId, p, ADMIN.replace(/\s+/g, ""), true), { ok: true });
  patch({ builderAddresses: [BUILDER.replace(/\s+/g, "")] });
  await send(owner, { type: "joinRoom", roomId: HUB_ROOM_ID });
  owner.close();

  const placer = connect(OWNER);
  const visitor = connect(VISITOR, 9, 8);
  const builder = connect(BUILDER, 8, 9);
  const admin = connect(ADMIN, 9, 9);
  await send(placer, { type: "placePendingTeleporter", x: X, z: Z, colorRgb: 0x3366ff });
  await send(placer, { type: "configureTeleporter", x: X, z: Z, y: 0, destRoomId: roomId, destX: 1, destZ: 1 });

  await t.test("those who run the room see where it leads, right away and on arrival", () => {
    for (const sock of [placer, builder, admin]) assert.deepEqual(inDelta(sock), told);
    placer.close();
    builder.close();
    admin.close();
    for (const who of [OWNER, BUILDER, ADMIN]) assert.deepEqual(onArrival(who), told);
  });

  await t.test("everybody else sees that it is there", () => {
    assert.deepEqual(inDelta(visitor), NOT_TOLD);
    assert.deepEqual(onArrival(LATER), NOT_TOLD);
    assert.deepEqual(targetIn(getRoomLayoutSnapshot(HUB_ROOM_ID)!.obstacles as unknown as Msg[]), NOT_TOLD);
  });

  await t.test("a new colour changes nothing about that", async () => {
    const again = connect(OWNER);
    await send(visitor, { type: "setObstacleProps", x: X, z: Z, y: 0, passable: true, colorRgb: 0xff8800 });
    assert.equal(visitor.last("obstaclesDelta")!.add[0].colorRgb, 0xff8800);
    assert.deepEqual(inDelta(visitor), NOT_TOLD);
    assert.deepEqual(inDelta(again), told);
    again.close();
  });

  await t.test("nothing said so far names the room", () => {
    const all = JSON.stringify(visitor.sent);
    assert.ok(!all.includes(roomId) && !all.includes(NAME));
  });

  await t.test("whoever stands on it can use it", async () => {
    const user = connect(LATER, X, Z);
    await send(user, { type: "enterPortal" });
    const welcome = user.last("welcome")!;
    assert.equal(welcome.roomId, roomId);
    assert.deepEqual([welcome.self.x, welcome.self.z], [1, 1]);
    assert.equal(welcome.canReturnToLastRoom, true);
    user.close();
  });

  await t.test("a linked pair inside the room is told to everybody in it", async () => {
    const inside = connect(OWNER, 0, 0, roomId);
    await send(inside, { type: "placePendingTeleporter", x: 2, z: 0, colorRgb: 0x3366ff });
    await send(inside, { type: "placeTeleporterBidirectionalPair", x: 2, z: 0, y: 0, destX: 0, destZ: 2 });
    const guest = connect(LATER, 0, 0, roomId);
    const at = targetIn(guest.last("welcome")!.obstacles, 2, 0) as Msg;
    assert.deepEqual([at.targetRoomId, at.targetX, at.targetZ], [roomId, 0, 2]);
    inside.close();
    guest.close();
  });

  await t.test("follows the room when it becomes public and private again", () => {
    patch({ isPublic: true });
    assert.deepEqual(onArrival(LATER), told);
    patch({ isPublic: false });
    assert.deepEqual(onArrival(LATER), NOT_TOLD);
    patch({ builderAddresses: [] });
    assert.deepEqual(onArrival(BUILDER), NOT_TOLD);
  });

  await t.test("the tutorial template keeps the target", async () => {
    const author = connect(ADMIN, 0, 0, TUTORIAL_STAGING_ROOM_ID);
    const { x, z } = author.last("welcome")!.self as { x: number; z: number };
    await send(author, { type: "placePendingTeleporter", x: x + 2, z, colorRgb: 0x3366ff });
    await send(author, { type: "configureTeleporter", x: x + 2, z, y: 0, destRoomId: roomId, destX: 1, destZ: 1 });
    const shell = extractBuildShellForTutorialTemplate(TUTORIAL_STAGING_ROOM_ID)!;
    const saved = shell.obstacles.map((o) => o.props.teleporter).find((tp) => tp && "targetRoomId" in tp && tp.targetX === 1);
    assert.deepEqual(saved, told);
    author.close();
  });

  await t.test("a deleted room stays private", () => {
    assert.equal(softDeleteDynamicRoom(roomId, ADMIN.replace(/\s+/g, ""), true).ok, true);
    assert.deepEqual(onArrival(LATER), NOT_TOLD);
    assert.deepEqual(onArrival(OWNER), told);
  });
});
