import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { pickReturnTile, type ReturnTeleporter } from "../src/teleporterReturn.js";
import { getDoorsForRoom } from "../src/roomLayouts.js";

const tp = (x: number, z: number, targetX = 0, targetZ = 0, targetRoomId = "a"): ReturnTeleporter => ({
  x,
  z,
  targetRoomId,
  targetX,
  targetZ,
});
const pick = (o: Partial<Parameters<typeof pickReturnTile>[0]>) =>
  pickReturnTile({
    fromRoomId: "a",
    from: { x: 5, z: 5 },
    landing: { x: 0, z: 0 },
    authoredLanding: false,
    doors: [],
    teleporters: [],
    canStandOn: () => true,
    ...o,
  });

describe("pickReturnTile", () => {
  it("keeps the landing when nothing leads back", () => {
    assert.equal(pick({}), null);
    assert.equal(pick({ teleporters: [tp(1, 1, 5, 5, "b")] }), null);
  });

  it("prefers a door, then the teleporter aimed at the tile you left, then the nearest", () => {
    const teleporters = [tp(9, 9), tp(2, 0), tp(12, 0, 5, 5)];
    assert.deepEqual(pick({ teleporters, doors: [{ x: -6, z: 0, targetRoomId: "a" }] }), { x: -6, z: 0 });
    assert.deepEqual(pick({ teleporters }), { x: 12, z: 0 });
    assert.deepEqual(pick({ teleporters: teleporters.slice(0, 2) }), { x: 2, z: 0 });
  });

  it("does not skip a course: an authored landing wins over a far way back", () => {
    assert.equal(pick({ authoredLanding: true, teleporters: [tp(20, 0)] }), null);
    assert.deepEqual(pick({ authoredLanding: true, teleporters: [tp(3, 0)] }), { x: 3, z: 0 });
    assert.deepEqual(pick({ authoredLanding: true, teleporters: [tp(20, 0, 5, 5)] }), { x: 20, z: 0 });
  });

  it("ignores a way back that is blocked", () => {
    assert.equal(pick({ teleporters: [tp(1, 1)], canStandOn: () => false }), null);
  });
});

describe("built-in doors", () => {
  it("lead onto the door back wherever there is one", () => {
    for (const from of ["hub", "chamber", "canvas", "pixel", "directory"]) {
      for (const d of getDoorsForRoom(from)) {
        const back = getDoorsForRoom(d.targetRoomId).find((b) => b.targetRoomId === from);
        if (!back) continue;
        assert.deepEqual({ x: d.spawnX, z: d.spawnZ }, { x: back.x, z: back.z }, `${from} -> ${d.targetRoomId}`);
      }
    }
  });
});
