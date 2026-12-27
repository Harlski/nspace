import test from "node:test";
import assert from "node:assert/strict";
import { ChunkIndexedMap, keysInChunks } from "../src/chunkIndexedMap.js";

test("ChunkIndexedMap indexes tile and block keys by 32×32 chunk", () => {
  const m = new ChunkIndexedMap<number>([
    ["0,0", 1],
    ["31,31,2", 2],
    ["32,0,0", 3],
    ["-1,-33", 4],
  ]);
  assert.deepEqual([...m.keysInChunk("0,0")].sort(), ["0,0", "31,31,2"]);
  assert.deepEqual([...m.keysInChunk("1,0")], ["32,0,0"]);
  assert.deepEqual([...m.keysInChunk("-1,-2")], ["-1,-33"]);
  assert.equal(m.keysInChunk("9,9").size, 0);
});

test("ChunkIndexedMap keeps the index in step with set, delete, and clear", () => {
  const m = new ChunkIndexedMap<number>();
  m.set("1,1,0", 1);
  m.set("1,1,0", 2); // overwrite keeps one entry
  m.set("2,2,0", 3);
  assert.deepEqual([...m.keysInChunk("0,0")].sort(), ["1,1,0", "2,2,0"]);
  assert.equal(m.get("1,1,0"), 2);
  assert.equal(m.delete("1,1,0"), true);
  assert.equal(m.delete("1,1,0"), false);
  assert.deepEqual([...m.keysInChunk("0,0")], ["2,2,0"]);
  m.clear();
  assert.equal(m.keysInChunk("0,0").size, 0);
  assert.equal(m.size, 0);
});

test("keysInChunks matches a plain-map key filter", () => {
  const entries: [string, number][] = [];
  for (let x = -70; x < 70; x += 3) {
    for (let z = -70; z < 70; z += 5) entries.push([`${x},${z},0`, x + z]);
  }
  const chunks = new Set(["0,0", "-1,-1", "1,-2", "5,5"]);
  const indexed = [...keysInChunks(new ChunkIndexedMap(entries), chunks)].sort();
  const plain = [...keysInChunks(new Map(entries), chunks)].sort();
  const set = [...keysInChunks(new Set(entries.map(([k]) => k)), chunks)].sort();
  assert.ok(indexed.length > 0);
  assert.deepEqual(indexed, plain);
  assert.deepEqual(set, plain);
});

test("keyVersion changes on key add/remove/clear, not on value-only updates", () => {
  const m = new ChunkIndexedMap<number>([["0,0", 1]]);
  const v0 = m.keyVersion;
  m.set("0,0", 9); // value-only update
  assert.equal(m.keyVersion, v0);
  m.set("5,5", 1);
  const v1 = m.keyVersion;
  assert.ok(v1 > v0);
  m.delete("nope");
  assert.equal(m.keyVersion, v1);
  m.delete("5,5");
  const v2 = m.keyVersion;
  assert.ok(v2 > v1);
  m.clear();
  assert.ok(m.keyVersion > v2);
  const v3 = m.keyVersion;
  m.clear(); // already empty
  assert.equal(m.keyVersion, v3);
});

test("version changes on every write and is never the same for two maps", () => {
  const seen = new Set<number>();
  const fresh = (m: ChunkIndexedMap<number>) => {
    assert.ok(!seen.has(m.version));
    seen.add(m.version);
  };
  const m = new ChunkIndexedMap<number>();
  fresh(m);
  m.set("0,0", 1);
  fresh(m);
  m.set("0,0", 2); // value-only update
  fresh(m);
  m.delete("0,0");
  fresh(m);
  m.clear();
  fresh(m);
  fresh(new ChunkIndexedMap<number>());
  fresh(new ChunkIndexedMap<number>([["0,0", 2]]));
  const before = m.version;
  m.delete("nope");
  assert.equal(m.version, before);
});
