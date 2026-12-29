/** Import first: opens friends, homes, experiences, the World map and the Experience Hall to everybody for the tests of a file. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "connected-"));
const file = path.join(dir, "admin-runtime-settings.json");
fs.writeFileSync(file, JSON.stringify({ settings: { friendsMode: "on", homesMode: "on", coursesMode: "on", atlasMode: "on", hallMode: "on", "hall:color-call": "on" } }));
process.env.ADMIN_RUNTIME_SETTINGS_FILE = file;
process.once("exit", () => fs.rmSync(dir, { recursive: true, force: true }));
