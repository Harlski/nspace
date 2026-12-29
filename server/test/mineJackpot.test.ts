import assert from "node:assert/strict";
import test from "node:test";
import { isJackpot } from "../src/mineJackpot.js";

test("a jackpot starts at its floor", () => {
  assert.equal(isJackpot(189_999n, 1.9), false);
  assert.equal(isJackpot(190_000n, 1.9), true);
  assert.equal(isJackpot(200_000n, 1.9), true);
  assert.equal(isJackpot(120_000n, 1), true);
});

test("about 1 in 20 rolls is a jackpot", () => {
  let n = 0;
  let hits = 0;
  for (let luna = 2_000; luna <= 200_000; luna += 10, n++) if (isJackpot(BigInt(luna), 1.9)) hits++;
  assert.ok(Math.abs(hits / n - 0.05) < 0.002);
});
