import assert from "node:assert/strict";
import test from "node:test";
import { allowedBots, limitBots, reportBotScript, runningBotScript } from "../src/roomBots.js";

test("a limit holds for its own room and never adds bots", () => {
  assert.equal(allowedBots("hub", 2), 2);
  limitBots("hub", 1, 2);
  assert.equal(allowedBots("hub", 2), 1);
  assert.equal(allowedBots("lobby", 2), 1, "an old name for the same room");
  assert.equal(allowedBots("chamber", 2), 2);
  assert.equal(allowedBots("hub", 0), 0);
  limitBots("hub", 0, 2);
  assert.equal(allowedBots("hub", 2), 0);
});

test("asking for all of them lifts the limit, also for a bigger number later", () => {
  limitBots("hub", 1, 2);
  limitBots("hub", 2, 2);
  assert.equal(allowedBots("hub", 8), 8);
});

test("a bot script is told how many may stay, and is forgotten once it stops reporting", () => {
  assert.equal(runningBotScript("land", 0), null);
  assert.equal(reportBotScript("land", 100, 90, 1000), 100);
  limitBots("land", 20, 100);
  assert.equal(reportBotScript("land", 100, 90, 2000), 20);
  assert.equal(runningBotScript("land", 3000)?.here, 90);
  assert.equal(runningBotScript("land", 9000), null);
  assert.equal(reportBotScript("land", 100, 0, 10_000), 20, "the limit is still there when it starts again");
});
