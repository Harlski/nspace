import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { bufferedRows, cachedFileRead } from "../src/jsonFileCache.js";

test("cachedFileRead parses again only when the file changes", () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "nspace-cache-")), "store.json");
  let parses = 0;
  const read = cachedFileRead(file, () => {
    parses++;
    return fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "none";
  });
  assert.equal(read(), "none");
  assert.equal(read(), "none");
  assert.equal(parses, 1);

  // Same length and possibly the same millisecond: the rename still gives a new file.
  for (const text of ["aaa", "bbb", "ccc"]) {
    fs.writeFileSync(`${file}.tmp`, text);
    fs.renameSync(`${file}.tmp`, file);
    assert.equal(read(), text);
    assert.equal(read(), text);
  }
  assert.equal(parses, 4);

  fs.rmSync(file);
  assert.equal(read(), "none");
});

function rowStore() {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "nspace-rows-")), "store.json");
  const disk = {
    file,
    broken: false,
    writes: 0,
    read: (): Record<string, number> =>
      fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {},
    write: (rows: Record<string, number>) => {
      if (disk.broken) throw new Error("ENOSPC");
      disk.writes++;
      fs.writeFileSync(`${file}.tmp`, JSON.stringify(rows));
      fs.renameSync(`${file}.tmp`, file);
    },
  };
  return { disk, open: () => bufferedRows(() => file, disk.read, disk.write) };
}

test("bufferedRows serves changes at once and saves them together", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { disk, open } = rowStore();
  const store = open();
  for (let i = 0; i < 100; i++) store.set(`p${i}`, i);
  assert.equal(store.all().p99, 99);
  assert.equal(disk.writes, 0);
  t.mock.timers.tick(4_000);
  assert.equal(disk.writes, 1);
  t.mock.timers.tick(60_000);
  store.flush();
  assert.equal(disk.writes, 1, "nothing new, nothing written");
  assert.deepEqual(open().all(), store.all());
});

test("bufferedRows keeps an edit made to the file from outside", () => {
  const { disk, open } = rowStore();
  const store = open();
  store.set("a", 1);
  store.set("b", 1);
  store.flush();
  store.set("a", 2);
  disk.write({ a: 50, b: 50, c: 50 });
  assert.deepEqual(store.all(), { a: 2, b: 50, c: 50 });
  store.flush();
  assert.deepEqual(disk.read(), { a: 2, b: 50, c: 50 });

  // Also when nobody read the store between the edit and the save.
  store.set("a", 3);
  disk.write({ a: 60, d: 60 });
  store.flush();
  assert.deepEqual(disk.read(), { a: 3, d: 60 });
});

test("bufferedRows keeps rows it could not save and tries again", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  t.mock.method(console, "error", () => {});
  const { disk, open } = rowStore();
  const store = open();
  store.set("a", 1);
  store.flush();
  disk.broken = true;
  store.set("a", 2);
  t.mock.timers.tick(4_000);
  assert.deepEqual(disk.read(), { a: 1 }, "the old file stays whole");
  assert.equal(store.all().a, 2);
  disk.broken = false;
  t.mock.timers.tick(4_000);
  assert.deepEqual(disk.read(), { a: 2 });
});
