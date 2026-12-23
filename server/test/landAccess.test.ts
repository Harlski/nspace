import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

const PLAYER = `NQ${"2".repeat(34)}`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nspace-land-access-"));
process.env.ADMIN_RUNTIME_SETTINGS_FILE = path.join(dir, "settings.json");
process.env.LAND_SQLITE_PATH = path.join(dir, "land.sqlite");
process.env.NODE_ENV = "production";
delete process.env.LAND_ENABLED;

test("the map is off in production until an admin opens it, and stays once it has been used", async () => {
  const { canEnterLand, landExists, landMode } = await import("../src/land/access.js");
  const [ADMIN] = (await import("../src/config.js")).ADMIN_ADDRESSES;
  const { patchAdminRuntimeSettings } = await import("../src/adminRuntimeSettingsStore.js");
  const { hasRoom, isLandRoomId, listRoomDefinitions } = await import("../src/roomLayouts.js");
  const listed = (): boolean => listRoomDefinitions().some((d) => d.id === "land");

  assert.equal(landMode(), "off");
  assert.deepEqual([landExists(), hasRoom("land"), isLandRoomId("land"), listed()], [false, false, false, false]);
  assert.ok(!fs.existsSync(process.env.LAND_SQLITE_PATH!));

  process.env.LAND_ENABLED = "admin";
  assert.equal(landMode(), "admin");
  delete process.env.LAND_ENABLED;

  patchAdminRuntimeSettings({ landMode: "admin" });
  assert.deepEqual([canEnterLand(ADMIN!), canEnterLand(PLAYER), canEnterLand(null)], [true, false, false]);
  assert.deepEqual([landExists(), hasRoom("land"), listed()], [true, true, true]);

  patchAdminRuntimeSettings({ landMode: "on" });
  assert.equal(canEnterLand(PLAYER), true);

  // Switched off again: nobody gets in, but land already paid for is still there.
  patchAdminRuntimeSettings({ landMode: "off" });
  assert.deepEqual([canEnterLand(ADMIN!), canEnterLand(PLAYER), landExists()], [false, false, true]);
  // The setting wins over the deploy env.
  process.env.LAND_ENABLED = "1";
  assert.equal(landMode(), "off");
  fs.rmSync(dir, { recursive: true, force: true });
});
