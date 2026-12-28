/** The layout of a room is for whoever may build there. Of a deleted room: for the admins, who can bring it back. */
import assert from "node:assert/strict";
import test from "node:test";

import { ADMIN_ADDRESSES } from "../src/config.js";
import { HUB_ROOM_ID } from "../src/roomLayouts.js";
import { createDynamicRoom, restoreDynamicRoom, softDeleteDynamicRoom } from "../src/roomRegistry.js";
import { canTeleporterDestinationRoom } from "../src/rooms.js";

const ADMIN = [...ADMIN_ADDRESSES][0]!;
const OWNER = "NQ07TESTDELETEDROOMLAYOUT0000000001";
const VISITOR = "NQ07TESTDELETEDROOMLAYOUT0000000002";

test("who may read the layout of a room", () => {
  for (const isPublic of [false, true]) {
    const made = createDynamicRoom({ minX: 0, maxX: 9, minZ: 0, maxZ: 9 }, new Set(), OWNER, 5, "Quiet greenhouse", isPublic);
    assert.ok(made.ok);
    const mayRead = (): boolean[] => [ADMIN, OWNER, VISITOR].map((who) => canTeleporterDestinationRoom(made.id, who));
    assert.deepEqual(mayRead(), [true, true, false]);
    assert.ok(softDeleteDynamicRoom(made.id, OWNER, false).ok);
    assert.deepEqual(mayRead(), [true, false, false]);
    assert.ok(restoreDynamicRoom(made.id, true).ok);
    assert.deepEqual(mayRead(), [true, true, false]);
  }
  assert.equal(canTeleporterDestinationRoom(HUB_ROOM_ID, VISITOR), true);
});
