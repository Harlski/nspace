import assert from "node:assert/strict";
import test from "node:test";
import { WAVE_BACK_MS, Waves } from "../src/waves.js";

const T = 1_000_000;

test("a wave can be answered once, in time", () => {
  const w = new Waves();
  assert.equal(w.wave("a", "b", T), "wave");
  assert.equal(w.wave("b", "a", T + 2000), "back");
  assert.equal(w.wave("b", "a", T + 3000), "soon");
  assert.equal(w.wave("a", "b", T + 29_000), "soon");
  assert.equal(w.wave("a", "b", T + 31_000), "wave");
});

test("an answer that comes too late is a new wave", () => {
  const w = new Waves();
  w.wave("a", "b", T);
  assert.equal(w.wave("b", "a", T + WAVE_BACK_MS + 1), "wave");
});

test("somebody who does not wave back is left alone for ten minutes", () => {
  const w = new Waves();
  w.wave("a", "b", T);
  assert.equal(w.wave("a", "b", T + 9 * 60_000), "soon");
  assert.equal(w.wave("a", "c", T + 1000), "wave");
  assert.equal(w.wave("a", "b", T + 11 * 60_000), "wave");
});

test("no more waves from one player: the room sees them, you are not asked, the sender is not told", () => {
  const w = new Waves();
  w.noMore("b", "a", T);
  assert.equal(w.wave("a", "b", T), "wave", "needs a real wave first");
  w.noMore("b", "a", T + 1000);
  assert.equal(w.wave("a", "b", T + 11 * 60_000), "aside");
  assert.equal(w.wave("c", "b", T + 11 * 60_000), "wave");
  assert.equal(w.wave("a", "b", T + 25 * 3_600_000), "wave");
});

test("six in a minute are enough", () => {
  const w = new Waves();
  const got = Array.from({ length: 8 }, (_, i) => w.wave("a", `p${i}`, T + i * 100));
  assert.deepEqual(got.slice(5), ["wave", "soon", "soon"]);
  assert.equal(w.wave("p0", "a", T + 2000), "back");
});
