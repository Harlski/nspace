import assert from "node:assert/strict";
import { test } from "node:test";
import { roomUsesSpatialInterest } from "../src/interestChunks.js";
import {
  createOfficialRoomWithSize,
  createRoomWithSize,
  ROOM_SIDE_MAX_TILES,
} from "../src/roomLayouts.js";

const OWNER = "NQ07 0000 0000 0000 0000 0000 0000 0000 0000";

test("rooms over the side limit are refused", () => {
  assert.equal(ROOM_SIDE_MAX_TILES, 100);
  for (const [w, h] of [[101, 100], [100, 101], [4, 100], [100, 4], [NaN, 10]] as const) {
    assert.equal(createRoomWithSize(w, h, OWNER, 10, "Big", false).ok, false);
    assert.equal(createOfficialRoomWithSize(w, h, "Big", false).ok, false);
  }
});

test("only rooms larger than the biggest player room stream by chunk", () => {
  assert.equal(roomUsesSpatialInterest({ minX: -50, maxX: 49, minZ: -50, maxZ: 49 }), false);
  assert.equal(roomUsesSpatialInterest({ minX: -250, maxX: 249, minZ: -250, maxZ: 249 }), true);
});
