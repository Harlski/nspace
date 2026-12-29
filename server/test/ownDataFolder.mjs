// Loaded before every test file (see "test" in package.json): gives the file a data folder of its own.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

if (!process.env.SERVER_DATA_DIR) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "nspace-test-data-"));
  process.env.SERVER_DATA_DIR = folder;
  // The campaign store is named relative to the working folder instead.
  process.env.CAMPAIGN_STORE_SQLITE_PATH ??= path.join(folder, "campaigns.sqlite");
  process.on("exit", () => fs.rmSync(folder, { recursive: true, force: true }));
}
