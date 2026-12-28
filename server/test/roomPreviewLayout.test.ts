import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ROOM_PREVIEW_MAX_TILES,
  buildRoomPreviewLayout,
  roomPreviewWindow,
} from "../src/roomPreviewLayout.js";

const bounds = { minX: -8, maxX: 7, minZ: -8, maxZ: 7 };

test("a room that fits is framed whole, including floor built past its base", () => {
  const w = roomPreviewWindow({
    roomBounds: bounds,
    obstacles: [{ x: 3, z: 12 }],
    extraFloorTiles: [{ x: -20, z: 0 }],
  });
  assert.deepEqual(w, { minX: -20, maxX: 7, minZ: -8, maxZ: 12, capped: false });
});

test("an oversized room gets a max-size window centered on its base", () => {
  const w = roomPreviewWindow({
    roomBounds: { minX: -12, maxX: 12, minZ: -12, maxZ: 12 },
    obstacles: [],
    extraFloorTiles: [
      { x: -250, z: -198 },
      { x: 126, z: 186 },
    ],
  });
  assert.equal(w.capped, true);
  assert.equal(w.maxX - w.minX + 1, ROOM_PREVIEW_MAX_TILES);
  assert.equal(w.maxZ - w.minZ + 1, ROOM_PREVIEW_MAX_TILES);
  assert.ok(Math.abs((w.minX + w.maxX) / 2) <= 0.5);
  assert.ok(Math.abs((w.minZ + w.maxZ) / 2) <= 0.5);
});

test("a capped window does not spill past a room that only extends one way", () => {
  const w = roomPreviewWindow({
    roomBounds: { minX: -6, maxX: 6, minZ: -6, maxZ: 6 },
    obstacles: [],
    extraFloorTiles: [{ x: 60, z: 0 }],
  });
  assert.equal(w.minX, -6);
  assert.equal(w.maxX, -6 + ROOM_PREVIEW_MAX_TILES - 1);
  assert.equal(w.minZ, -6);
  assert.equal(w.maxZ, 6);
});

test("the payload drops far tiles of a capped room and default obstacle fields", () => {
  const out = buildRoomPreviewLayout({
    roomBounds: bounds,
    obstacles: [
      { x: 1, z: 1, y: 0, passable: false, half: false, hexRadiusScale: 1, colorRgb: 5 },
      { x: 400, z: 0, y: 0, passable: false, half: false, hexRadiusScale: 1, colorRgb: 5 },
      { x: 2, z: 1, y: 1, passable: true, half: true, hexRadiusScale: 0.5, colorRgb: 0 },
    ],
    extraFloorTiles: [
      { x: 9, z: 0 },
      { x: 400, z: 0 },
    ],
  });
  assert.deepEqual(out.obstacles, [
    { x: 1, z: 1, passable: false, colorRgb: 5 },
    { x: 2, z: 1, y: 1, passable: true, half: true, hexRadiusScale: 0.5, colorRgb: 0 },
  ]);
  assert.deepEqual(out.extraFloorTiles, [{ x: 9, z: 0 }]);
});

test("previews draw the portal and gate without their destination or access list", () => {
  const teleporter = { targetRoomId: "private", targetRoomDisplayName: "Cabin", targetX: 3, targetZ: 4 };
  const gate = { adminAddress: "owner", authorizedAddresses: ["friend"], exitX: 1, exitZ: 1 };
  const layout = buildRoomPreviewLayout({
    roomBounds: bounds,
    obstacles: [{ x: 0, z: 0, teleporter }, { x: 1, z: 0, gate }],
    extraFloorTiles: [],
  });
  assert.doesNotMatch(JSON.stringify(layout), /private|Cabin|owner|friend/);
  assert.deepEqual(layout.obstacles[0], { x: 0, z: 0, teleporter: { targetRoomId: "", targetX: 0, targetZ: 0 } });
  assert.equal(teleporter.targetRoomId, "private");
  assert.deepEqual(gate.authorizedAddresses, ["friend"]);
});
