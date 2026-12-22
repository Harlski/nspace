import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nspace-holiday-"));
process.env.ADMIN_RUNTIME_SETTINGS_FILE = path.join(dir, "settings.json");

const { currentHolidayState, holidayStateFor } = await import("../src/holidayCalendar.js");
const { getAdminRuntimeSettings, parseHolidayModeSetting, patchAdminRuntimeSettings } =
  await import("../src/adminRuntimeSettingsStore.js");

const on = (iso: string) => holidayStateFor("auto", Date.parse(iso));

test("the calendar repeats every year and ends by itself", () => {
  assert.equal(on("2026-11-30T23:59:59Z"), null);
  assert.deepEqual(on("2026-12-01T00:00:00Z"), { theme: "christmas", fireworks: false });
  assert.deepEqual(on("2026-12-27T23:59:59Z"), { theme: "christmas", fireworks: false });
  assert.deepEqual(on("2026-12-28T00:00:00Z"), { theme: "new-year", fireworks: false });
  assert.deepEqual(on("2026-12-31T00:00:00Z"), { theme: "new-year", fireworks: true });
  assert.deepEqual(on("2027-01-01T23:59:59Z"), { theme: "new-year", fireworks: true });
  assert.deepEqual(on("2027-01-03T23:59:59Z"), { theme: "new-year", fireworks: false });
  assert.equal(on("2027-01-04T00:00:00Z"), null);
  assert.equal(on("2027-07-01T00:00:00Z"), null);
  assert.equal(on("2031-12-24T12:00:00Z")?.theme, "christmas");
});

test("an admin can switch it off, force a theme, and go back to automatic", () => {
  const xmas = Date.parse("2026-12-24T12:00:00Z");
  const july = Date.parse("2027-07-01T12:00:00Z");
  assert.equal(getAdminRuntimeSettings().holidayMode, "auto");
  patchAdminRuntimeSettings({ holidayMode: "off" });
  assert.equal(currentHolidayState(xmas), null);
  patchAdminRuntimeSettings({ holidayMode: "new-year" });
  assert.deepEqual(currentHolidayState(july), { theme: "new-year", fireworks: true });
  // Other settings don't touch it.
  patchAdminRuntimeSettings({ shopEnabled: false });
  assert.equal(getAdminRuntimeSettings().holidayMode, "new-year");
  patchAdminRuntimeSettings({ holidayMode: "auto" });
  assert.equal(currentHolidayState(july), null);
});

test("unknown modes are refused, and an old or broken settings file means automatic", () => {
  assert.equal(parseHolidayModeSetting("easter"), null);
  fs.writeFileSync(
    process.env.ADMIN_RUNTIME_SETTINGS_FILE!,
    JSON.stringify({ settings: { shopEnabled: true, holidayMode: "easter" } })
  );
  assert.equal(getAdminRuntimeSettings().holidayMode, "auto");
});
