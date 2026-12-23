import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

test("admins can rename, hide and recolour the Land map", async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "nspace-land-admin-"));
  process.env.BUILTIN_ROOM_NAMES_FILE = path.join(tmp, "builtin-room-names.json");
  const names = await import("../src/builtinRoomNames.js");
  const { LAND_ROOM_ID } = await import("../src/land/config.js");
  names.resetBuiltinRoomNamesCacheForTests();
  assert.deepEqual(
    names.patchBuiltinRoomSettings(LAND_ROOM_ID, { displayName: "New land", isPublic: false, backgroundHueDeg: 210 }),
    { ok: true }
  );
  assert.equal(names.getBuiltinRoomDisplayName(LAND_ROOM_ID, "Land"), "New land");
  assert.equal(names.getBuiltinRoomIsPublic(LAND_ROOM_ID), false);
  assert.equal(names.getBuiltinRoomBackgroundState(LAND_ROOM_ID).hueDeg, 210);
  fs.rmSync(tmp, { recursive: true, force: true });
});
