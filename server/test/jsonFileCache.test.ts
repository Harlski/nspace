import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { cachedFileRead } from "../src/jsonFileCache.js";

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
