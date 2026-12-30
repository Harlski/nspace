/** Import first: opens the Arcade and the Experience Hall to everybody for the tests of a file. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "guests-"));
const file = path.join(dir, "admin-runtime-settings.json");
fs.writeFileSync(file, JSON.stringify({ settings: { guestMode: "on", hallMode: "on", "hall:color-call": "on", "hall:crossfire": "on" } }));
process.env.ADMIN_RUNTIME_SETTINGS_FILE = file;
process.env.GUESTS_MAX = "3";
process.once("exit", () => fs.rmSync(dir, { recursive: true, force: true }));
