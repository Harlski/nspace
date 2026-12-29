import assert from "node:assert/strict";
import { test } from "node:test";
import { isEarnedEntryRoom, listOnlinePlayersFor } from "../src/onlinePlayers.js";

const ME = "NQ07 0000 0000 0000 0000 0000 0000 0000 0001";
const OTHER = "NQ07 0000 0000 0000 0000 0000 0000 0000 0002";

test("the maze, the tutorial and later Wilds zones cannot be followed into; zone 1 can", () => {
  for (const id of ["dev-wilds-overspace", "canvas", "tutorial", "tutorial-staging", "dev-wilds-2", "dev-wilds-6"]) {
    assert.equal(isEarnedEntryRoom(id), true, id);
  }
  for (const id of ["hub", "chamber", "pixel", "dev-wilds", "abc123"]) {
    assert.equal(isEarnedEntryRoom(id), false, id);
  }
});

test("the list puts you first, then who you can visit, then your room, and never carries a room id or guest id", () => {
  const player = (address: string, displayName: string, roomId: string) => ({ address, displayName, roomId, nimiqPay: false });
  const list = listOnlinePlayersFor(
    ME.replace(/ /g, ""),
    "chamber",
    [
      player("guest:secret", "Guest", "invite-lobby-abc123"),
      player(OTHER, "Anna", "hub"),
      player("NQ03", "Zed", "chamber"),
      player(ME, "Me", "chamber"),
    ],
    (roomId) => (roomId.startsWith("invite") ? { roomName: null, canJoin: false } : { roomName: roomId, canJoin: true })
  );
  assert.deepEqual(
    list.map((p) => [p.displayName, p.self, p.here, p.canJoin]),
    [
      ["Me", true, true, false],
      ["Anna", false, false, true],
      ["Zed", false, true, false],
      ["Guest", false, false, false],
    ]
  );
  const wire = JSON.stringify(list);
  assert.ok(!wire.includes("abc123") && !wire.includes("guest:secret"));
});

test("one of the two blocked the other: in another room it looks like a private one, in the same room nothing changes", () => {
  const list = (apart: boolean) =>
    listOnlinePlayersFor(
      ME,
      "chamber",
      [
        { address: OTHER, displayName: "Anna", roomId: "hub", nimiqPay: false },
        { address: "NQ03", displayName: "Zed", roomId: "chamber", nimiqPay: false },
      ],
      (roomId) => ({ roomName: roomId, canJoin: true }),
      () => apart
    );
  const [here, anna] = list(true);
  assert.deepEqual([anna!.displayName, anna!.roomName, anna!.canJoin], ["Anna", null, false]);
  assert.deepEqual(here, list(false).find((p) => p.here));
});
