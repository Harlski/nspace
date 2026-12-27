import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

// The real server in a copy of its folder, because many stores always use `../data`.
const serverDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const root = fs.mkdtempSync(path.join(os.tmpdir(), "store-guard-"));
const data = path.join(root, "server", "data");
const DAMAGED: Record<string, string> = {
  "moderation.json": "[]",
  "player-profiles.json": "",
  "wilds-state.json": '{"version":3,"profiles":{"A":{}}}',
  "play-space-templates.json": '{"version":2,"templates":[{"id":"t"}]}',
  "tutorial-templates.json": "null",
  "signboards.json": '{"signboards":"x"}',
  "canvas-claims.json": '{"1,2":"A"',
  "chat-substitutions.json": '{"substitutions":{}}',
  "login-streaks.json": '{"streaks":5}',
  "feedback/tickets.json": "{",
  "rooms/hub.json": '{"version":1,"roomId":"hub","obstacles":[',
  "spawns/hub.json": '{"version":2,"spawns":{}}',
  "a-new-store.json": "{oops",
};
const FINE: Record<string, string> = {
  "billboards.json": '{"billboards":[]}',
  "maze-records.json": '{"records":[{"address":"A","bestMs":5,"updatedAt":1}]}',
  "room-thumbs-up.json": '{"version":1,"rooms":{}}',
  "another-store.json": "[1]",
};

function write(files: Record<string, string>): void {
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(data, name)), { recursive: true });
    fs.writeFileSync(path.join(data, name), text);
  }
}

function copiesOf(name: string): string[] {
  const dir = path.dirname(path.join(data, name));
  return fs
    .readdirSync(dir)
    .filter((f) => f.startsWith(`${path.basename(name)}.unreadable-`))
    .map((f) => fs.readFileSync(path.join(dir, f), "utf8"));
}

/** Runs the server until it listens, then stops it, so that the stores save. */
async function runServer(env: Record<string, string> = {}, starts = true): Promise<string> {
  const child = spawn(process.execPath, ["--import", import.meta.resolve("tsx"), "src/index.ts"], {
    cwd: path.join(root, "server"),
    env: { PATH: process.env.PATH, HOME: root, HOST: "127.0.0.1", PORT: "0", JWT_SECRET: "store-guard-test-secret", ...env },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  const onData = (d: Buffer): void => {
    log += d;
    if (log.includes("listening on")) child.kill("SIGTERM");
  };
  child.stdout.on("data", onData);
  child.stderr.on("data", onData);
  const code = await new Promise((resolve) => child.on("exit", resolve));
  assert.equal(log.includes("listening on"), starts, log);
  if (!starts) assert.equal(code, 1);
  return log;
}

test.before(() => {
  fs.mkdirSync(path.join(root, "server"));
  for (const name of ["src", "package.json"]) {
    fs.cpSync(path.join(serverDir, name), path.join(root, "server", name), { recursive: true });
  }
  for (const name of ["packages", "patchnote", "addons", "package.json"]) {
    fs.cpSync(path.join(serverDir, "..", name), path.join(root, name), { recursive: true });
  }
  fs.symlinkSync(path.join(serverDir, "..", "node_modules"), path.join(root, "node_modules"));
});
test.after(() => fs.rmSync(root, { recursive: true, force: true }));

test("the server keeps one copy per content of files its stores cannot use, and says so", async () => {
  write({ ...DAMAGED, ...FINE });
  const log = await runServer();
  for (const [name, text] of Object.entries(DAMAGED)) {
    assert.deepEqual(copiesOf(name), [text], name);
    assert.ok(log.includes(`DAMAGED FILE ${path.join(data, name)} `), name);
  }
  for (const name of Object.keys(FINE)) assert.deepEqual(copiesOf(name), [], name);

  // The same damaged files again, as in a restart loop, and one with other content.
  write({ ...DAMAGED, "moderation.json": "[1]" });
  const again = await runServer();
  for (const [name, text] of Object.entries(DAMAGED)) {
    if (name !== "moderation.json") assert.deepEqual(copiesOf(name), [text], name);
  }
  assert.equal(copiesOf("moderation.json").length, 2);
  assert.match(again, /kept file\(s\) with damaged data need attention/);
});

test("the server does not start, or touch the file, without its rooms or paid unlocks", async () => {
  const room = '{"version":8,"rooms":[{"id":"abc","bou';
  const cases: [name: string, text: string][] = [
    ["rooms.json", room],
    ["rooms.json", ""],
    ["rooms.json", '{"version":9,"rooms":[]}'],
    ["unlock-pad-grants.json", '{"grants":[1]}'],
    ["unlock-pad-grants.json", '{"grants":{"A|hub|1":{"at":1'],
  ];
  for (const [name, text] of cases) {
    write({ [name]: text });
    const log = await runServer({}, false);
    const file = path.join(data, name);
    assert.ok(log.includes(`Refusing to start: ${file} `), log);
    assert.equal(fs.readFileSync(file, "utf8"), text);
    assert.ok(copiesOf(name).includes(text));
    fs.rmSync(file);
  }
  // A missing file is a new server; a damaged file that is not used does not matter.
  write({ "unlock-pad-grants.json": "{" });
  const moved = path.join(data, "moved.json");
  await runServer({ UNLOCK_PAD_GRANT_STORE_FILE: moved });
  fs.writeFileSync(moved, "{");
  const log = await runServer({ UNLOCK_PAD_GRANT_STORE_FILE: moved }, false);
  assert.ok(log.includes(`Refusing to start: ${moved} `), log);
});

test("a file damaged while the server runs is copied when its store reads it again", async () => {
  const dir = path.join(root, "running");
  fs.mkdirSync(dir);
  const file = path.join(dir, "moderation.json");
  process.env.MODERATION_STORE_FILE = file;
  process.env.WORLD_STATE_DIR = dir;
  const { isChannelMuted, setChannelMuted } = await import("../src/moderationStore.js");
  const { damagedStoreCopies } = await import("../src/storeGuard.js");
  const { getAdminSystemSnapshot } = await import("../src/adminSystemMonitor.js");
  setChannelMuted("NQ-A", true, "NQ-ADMIN");
  assert.equal(isChannelMuted("NQ-A"), true);
  assert.deepEqual(damagedStoreCopies(), []);

  const damaged = fs.readFileSync(file, "utf8").slice(0, -3);
  fs.writeFileSync(file, damaged);
  isChannelMuted("NQ-A");
  setChannelMuted("NQ-B", true, "NQ-ADMIN");
  const [copy, ...rest] = damagedStoreCopies();
  assert.deepEqual(rest, []);
  assert.equal(fs.readFileSync(copy!, "utf8"), damaged);
  assert.deepEqual(getAdminSystemSnapshot().damagedFiles, [copy]);
  // The notice ends when the operator removes the copy.
  fs.rmSync(copy!);
  assert.deepEqual(getAdminSystemSnapshot().damagedFiles, []);
});
