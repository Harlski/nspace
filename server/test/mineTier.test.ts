import assert from "node:assert/strict";
import { test } from "node:test";
import { mineTierForLuna, mineTierIsShared, type MineTier } from "../src/mineTier.js";

const tier = (nim: number): MineTier => mineTierForLuna(BigInt(Math.round(nim * 100_000)), 1.9);

test("tiers start exactly at their floors", () => {
  assert.equal(tier(0), "small");
  assert.equal(tier(0.02), "small");
  assert.equal(tier(0.7499), "small");
  assert.equal(tier(0.75), "good");
  assert.equal(tier(1.4999), "good");
  assert.equal(tier(1.5), "great");
  assert.equal(tier(1.8999), "great");
  assert.equal(tier(1.9), "jackpot");
  assert.equal(tier(2), "jackpot");
});

test("about 1 in 20 rolls is a jackpot", () => {
  const counts: Record<MineTier, number> = { small: 0, good: 0, great: 0, jackpot: 0 };
  let n = 0;
  for (let luna = 2_000; luna <= 200_000; luna += 10, n++) counts[mineTierForLuna(BigInt(luna), 1.9)]++;
  assert.ok(Math.abs(counts.jackpot / n - 0.05) < 0.002);
  assert.ok(Math.abs(counts.great / n - 0.2) < 0.005);
});

test("a lower jackpot floor wins over the tiers below it", () => {
  assert.equal(mineTierForLuna(120_000n, 1), "jackpot");
});

test("only big wins are shown to the room", () => {
  assert.deepEqual((["small", "good", "great", "jackpot"] as const).filter(mineTierIsShared), ["great", "jackpot"]);
});
