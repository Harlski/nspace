import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nspace-daynight-"));
process.env.ADMIN_RUNTIME_SETTINGS_FILE = path.join(dir, "settings.json");

const { DAY_NIGHT_CYCLE_MS, currentDayNightState, dayNightStateFor } = await import("../src/dayNight.js");
const { defaultDayNightMode, getAdminRuntimeSettings, parseDayNightModeSetting, patchAdminRuntimeSettings } =
  await import("../src/adminRuntimeSettingsStore.js");

test("a day runs from 0 to 1 and starts again", () => {
  const at = (ms: number) => dayNightStateFor("auto", ms)!.phase;
  assert.equal(at(0), 0);
  assert.equal(at(DAY_NIGHT_CYCLE_MS / 2), 0.5);
  assert.equal(at(DAY_NIGHT_CYCLE_MS), 0);
  assert.equal(dayNightStateFor("auto", 0)!.cycleMs, DAY_NIGHT_CYCLE_MS);
});

test("a fixed time of day does not move, and off is off", () => {
  assert.deepEqual(dayNightStateFor("night", 1), dayNightStateFor("night", 999_999));
  assert.equal(dayNightStateFor("night", 1)!.cycleMs, null);
  assert.equal(dayNightStateFor("off", 1), null);
});

test("it stays off on the live server until an admin turns it on", () => {
  assert.equal(defaultDayNightMode("production"), "off");
  assert.equal(defaultDayNightMode("development"), "auto");
  assert.equal(defaultDayNightMode(undefined), "auto");
});

test("an admin can set it, and it survives other settings", () => {
  patchAdminRuntimeSettings({ dayNightMode: "sunset" });
  patchAdminRuntimeSettings({ holidayMode: "off" });
  assert.equal(getAdminRuntimeSettings().dayNightMode, "sunset");
  assert.equal(currentDayNightState()!.cycleMs, null);
  patchAdminRuntimeSettings({ dayNightMode: "off" });
  assert.equal(currentDayNightState(), null);
  assert.equal(parseDayNightModeSetting("noon"), null);
});
