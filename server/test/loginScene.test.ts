import assert from "node:assert/strict";
import test from "node:test";
import { publicRoomScene } from "../src/loginScene.js";
import type { RoomLayoutSnapshot } from "../src/rooms.js";

const block = { x: 1, z: 2, y: 0, passable: false, colorRgb: 0xff0000 };
const snapshot = {
  roomId: "chamber",
  displayName: "Hub",
  roomBounds: { minX: 0, maxX: 5, minZ: 0, maxZ: 5 },
  doors: [
    { x: 0, z: 0, targetRoomId: "hub", spawnX: 0, spawnZ: 0 },
    { x: 1, z: 0, targetRoomId: "SECRETCODE", spawnX: 0, spawnZ: 0 },
  ],
  placeRadiusBlocks: 5,
  obstacles: [
    { ...block, claimedBy: "WALLET", active: true, claimable: true, locked: true },
    { ...block, gate: { adminAddress: "WALLET", authorizedAddresses: ["WALLET"], exitX: 0, exitZ: 0 } },
    { ...block, unlockPad: { amountLuna: "5", recipient: "WALLET", buttonLabel: "Pay", proofMode: "optimistic", instanceId: "i" } },
    { ...block, teleporter: { targetRoomId: "SECRETCODE", targetX: 3, targetZ: 3, targetRoomDisplayName: "SECRETNAME", targetRoomOwnerAddress: "WALLET" } },
    { ...block, teleporter: { targetRoomId: "hub", targetX: 3, targetZ: 3, targetRoomDisplayName: "Commons" } },
  ],
  extraFloorTiles: [],
  baseFloorColorTiles: [],
  removedBaseFloorTiles: [],
  noWalkFloorTiles: [],
  signboards: [{ id: "s", x: 1, z: 2, message: "SECRETTEXT", createdBy: "WALLET", createdAt: 1 }],
  attentionMarkers: [],
  billboards: [{ id: "b", anchorX: 1, anchorZ: 1, slides: ["/a.png"], createdBy: "WALLET", visitUrl: "https://SECRETTEXT" }],
  voxelTexts: [{ id: "v", text: "SPACE", x: 0, y: 0, z: 0, ownerAddress: "WALLET", ownerName: "SECRETNAME" }],
  roomBackgroundHueDeg: null,
  roomBackgroundNeutral: null,
  joinSpawn: { x: 2, z: 3, customized: true },
} as unknown as RoomLayoutSnapshot;

test("the public Hub scene carries no wallets, writing or private room codes", () => {
  const scene = publicRoomScene(snapshot, (id) => id === "hub");
  assert.doesNotMatch(JSON.stringify(scene), /WALLET|SECRET/);
});

test("the public Hub scene keeps what the room looks like", () => {
  const scene = publicRoomScene(snapshot, (id) => id === "hub");
  assert.equal(scene.obstacles.length, 5);
  assert.deepEqual(scene.obstacles[0], {
    ...block, claimable: true, active: true,
  });
  assert.deepEqual(scene.doors.map((d) => d.targetRoomId), ["hub"]);
  assert.match(JSON.stringify(scene.obstacles[4]), /Commons/);
  assert.deepEqual(scene.spawn, { x: 2, z: 3 });
  assert.equal(scene.voxelTexts.length, 1);
});
