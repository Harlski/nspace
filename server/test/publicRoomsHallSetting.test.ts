import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "nspace-public-hall-"));
process.env.ADMIN_RUNTIME_SETTINGS_FILE = path.join(tmp, "settings.json");

const { getAdminRuntimeSettings, patchAdminRuntimeSettings } = await import(
  "../src/adminRuntimeSettingsStore.js"
);
const { getDoorsForRoom, isClosedPublicRoomsHall } = await import("../src/roomLayouts.js");
const { allowsWanderers } = await import("../src/npcWandering.js");

after(() => fs.rmSync(tmp, { recursive: true, force: true }));

const commonsHasHallDoor = (): boolean =>
  getDoorsForRoom("hub").some((d) => d.targetRoomId === "directory");

test("the Public Rooms hall is open by default", () => {
  assert.equal(getAdminRuntimeSettings().publicRoomsHallEnabled, true);
  assert.equal(isClosedPublicRoomsHall("directory"), false);
  assert.equal(commonsHasHallDoor(), true);
});

test("switching the hall off closes it and removes its Commons door, and back on restores both", () => {
  const otherDoors = getDoorsForRoom("hub").length - 1;
  patchAdminRuntimeSettings({ publicRoomsHallEnabled: false });
  assert.equal(isClosedPublicRoomsHall("directory"), true);
  assert.equal(isClosedPublicRoomsHall("hub"), false);
  assert.equal(commonsHasHallDoor(), false);
  assert.equal(getDoorsForRoom("hub").length, otherDoors);
  assert.equal(allowsWanderers("directory"), false);

  patchAdminRuntimeSettings({ shopEnabled: true });
  assert.equal(isClosedPublicRoomsHall("directory"), true, "other saves keep it off");

  patchAdminRuntimeSettings({ publicRoomsHallEnabled: true });
  assert.equal(isClosedPublicRoomsHall("directory"), false);
  assert.equal(commonsHasHallDoor(), true);
});
