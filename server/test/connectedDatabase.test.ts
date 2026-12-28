/** A file that cannot be used stops the start with words an operator can act on, and stays as it is. */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { closeConnectedDb, connectedDb } from "../src/connected/database.js";

// The rooms module keeps timers running.
test.after(() => setTimeout(() => process.exit(), 100));

test("a damaged file is named, left alone, and can be moved away", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "connected-db-"));
  const file = path.join(dir, "connected.sqlite");
  const junk = "not a database ".repeat(200);
  fs.writeFileSync(file, junk);
  closeConnectedDb();
  process.env.CONNECTED_SQLITE_PATH = file;
  t.after(() => {
    closeConnectedDb();
    delete process.env.CONNECTED_SQLITE_PATH;
    fs.rmSync(dir, { recursive: true, force: true });
  });
  assert.throws(connectedDb, (e: Error) => e.message.startsWith(`[data] Refusing to start: ${file} `) && /move the file away/.test(e.message));
  assert.equal(fs.readFileSync(file, "utf8"), junk);
  fs.renameSync(file, `${file}.old`);
  assert.equal(connectedDb().open, true);
});

test("loading the game leaves the file shut, because .env can still move it", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "connected-env-"));
  closeConnectedDb();
  process.env.CONNECTED_SQLITE_PATH = path.join(dir, "early.sqlite");
  t.after(() => {
    closeConnectedDb();
    delete process.env.CONNECTED_SQLITE_PATH;
    fs.rmSync(dir, { recursive: true, force: true });
  });
  await import("../src/rooms.js");
  assert.deepEqual(fs.readdirSync(dir), []);
});
