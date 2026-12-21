import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import { Worker } from "node:worker_threads";
import { getAdminSystemSnapshot } from "../src/adminSystemMonitor.js";

async function until(check: () => boolean, message: string) {
  for (let i = 0; i < 100; i++) {
    if (check()) return;
    await wait(40);
  }
  assert.fail(message);
}

async function fixture(t: TestContext) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "nspace-background-"));
  const previous = process.env.WORLD_STATE_DIR;
  process.env.WORLD_STATE_DIR = root;
  const url = new URL("../src/worldPersistence.ts", import.meta.url);
  url.searchParams.set("root", root);
  const w: typeof import("../src/worldPersistence.js") = await import(url.href);
  const tiles = new Map([["1,2", 45]]);
  const floor = new Map([["private-room", tiles]]);
  w.registerWorldStateRefs(new Map(), floor, new Map(), new Map(), new Map(), id => id);
  const file = path.join(root, "rooms/private-room.json");
  const edit = () => w.scheduleRoomSave("private-room", "floor");
  const color = () => JSON.parse(fs.readFileSync(file, "utf8")).extraFloor[0].colorRgb;
  const start = getAdminSystemSnapshot().worldSaves.length;
  const reports = () => getAdminSystemSnapshot().worldSaves.slice(start);
  t.after(() => {
    w.flushPersistWorldStateSync();
    if (previous === undefined) delete process.env.WORLD_STATE_DIR;
    else process.env.WORLD_STATE_DIR = previous;
    fs.rmSync(root, { recursive: true, force: true });
  });
  return { w, root, tiles, file, edit, color, reports };
}

test("continuous edits are batched without starving saves or exporting room IDs", async t => {
  const { edit, file, reports } = await fixture(t);
  const timer = setInterval(edit, 80);
  try {
    edit();
    await until(() => reports().length > 0, "continuous edits starved the save timer");
  } finally {
    clearInterval(timer);
  }
  assert.ok(fs.existsSync(file));
  const [sample] = reports();
  assert.ok((sample.reasons.floor ?? 0) > 1 && sample.mode === "worker" && sample.ok);
  assert.equal(sample.files, 1);
  assert.ok(sample.bytes! > 0 && sample.serializeMs! >= 0 && sample.diskMs! >= 0);
  assert.ok(!JSON.stringify(sample).includes("private-room"));
});

test("a failed write retries updated data and preserves newly queued rooms", async t => {
  const { w, file, root, tiles, color, reports, edit } = await fixture(t);
  fs.mkdirSync(root + "/rooms");
  fs.mkdirSync(file + ".tmp");
  edit();
  await until(() => reports().some(r => !r.ok), "missing failed save");
  fs.rmdirSync(file + ".tmp");
  tiles.set("1,2", 99);
  w.scheduleRoomSave("other", "marker");
  await until(() => reports().some(r => r.ok), "missing retry");
  assert.equal(color(), 99);
  assert.equal(reports().at(-1)?.rooms, 2);
  assert.deepEqual(reports().at(-1)?.reasons, { floor: 1, marker: 1 });
});

test("edits after dispatch are saved in a second batch", async t => {
  const { edit, tiles, color, reports } = await fixture(t);
  const sent = t.mock.method(Worker.prototype, "postMessage");
  edit();
  await until(() => sent.mock.callCount() === 1, "no first dispatch");
  tiles.set("1,2", 77);
  edit();
  await until(() => reports().length === 2, "lost follow-up batch");
  assert.equal(color(), 77);
});

test("shutdown fences a dispatched save before writing the final snapshot", async t => {
  const { w, edit, tiles, color } = await fixture(t);
  const sent = t.mock.method(Worker.prototype, "postMessage");
  edit();
  await until(() => sent.mock.callCount() === 1, "no worker dispatch");
  tiles.set("1,2", 101);
  edit();
  w.flushPersistWorldStateSync();
  await wait(550);
  assert.equal(color(), 101);
  assert.equal(sent.mock.callCount(), 1);
});

test("the first edit after legacy loading migrates untouched rooms and spawn data", async t => {
  const { w, root } = await fixture(t);
  const legacy = {
    version: 1,
    rooms: {
      hub: { extraFloor: ["0,0"], obstacles: [] },
      other: { extraFloor: ["1,3"], obstacles: [], spawns: { player: { x: 1, z: 3 } } },
    },
  };
  fs.writeFileSync(path.join(root, "world-state.json"), JSON.stringify(legacy));
  const args: Parameters<typeof w.loadWorldState> =
    [new Map(), new Map(), new Map(), new Map(), new Map(), id => id];
  w.loadWorldState(...args);
  w.registerWorldStateRefs(...args);
  w.scheduleRoomSave("hub", "floor");
  const other = path.join(root, "spawns/other.json");
  await until(() => fs.existsSync(other), "missing legacy spawn");
  assert.ok(fs.existsSync(path.join(root, "rooms/other.json")));
  assert.deepEqual(JSON.parse(fs.readFileSync(other, "utf8")).spawns, legacy.rooms.other.spawns);
});

test("removing the last tile only deletes that room's geometry", async t => {
  const { w, tiles, edit, file, root, reports } = await fixture(t);
  w.flushPersistWorldStateSync();
  assert.ok(fs.existsSync(file));
  const other = path.join(root, "rooms/untouched.json");
  fs.writeFileSync(other, "{}");
  tiles.clear();
  edit();
  await until(() => reports().some(r => r.mode === "worker"), "missing removal save");
  assert.equal(fs.existsSync(file), false);
  assert.equal(fs.readFileSync(other, "utf8"), "{}");
});
