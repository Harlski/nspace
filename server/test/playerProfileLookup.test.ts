import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nspace-profile-lookup-"));
const storeFile = path.join(dir, "player-profiles.json");
process.env.PLAYER_PROFILE_STORE_FILE = storeFile;
const {
  adminClearPlayerUsername,
  findWalletByCustomUsername,
  getEffectivePlayerDisplayName,
  getPlayerProfileMessage,
  setPlayerProfileMessage,
  trySetPlayerUsername,
} = await import("../src/playerProfileStore.js");

test.after(() => fs.rmSync(dir, { recursive: true, force: true }));

const A = "NQ07TEST0000000000000000000000000001";
const B = "NQ07TEST0000000000000000000000000002";

test("lookups follow every change made through the store", () => {
  const short = getEffectivePlayerDisplayName(A);
  assert.equal(trySetPlayerUsername(A, "Willow").ok, true);
  assert.equal(getEffectivePlayerDisplayName(A), "Willow");
  assert.equal(findWalletByCustomUsername("willow"), A);
  setPlayerProfileMessage(A, "hello");
  assert.equal(getPlayerProfileMessage(A), "hello");
  assert.equal(getEffectivePlayerDisplayName(A), "Willow");
  adminClearPlayerUsername(A);
  assert.equal(getEffectivePlayerDisplayName(A), short);
  assert.equal(findWalletByCustomUsername("willow"), null);
});

test("lookups follow a file changed from outside, or taken away", () => {
  assert.equal(trySetPlayerUsername(B, "Heron").ok, true);
  assert.equal(getEffectivePlayerDisplayName(B), "Heron");
  const store = JSON.parse(fs.readFileSync(storeFile, "utf8"));
  store.profiles[B].customUsername = "Egret";
  fs.writeFileSync(storeFile, JSON.stringify(store));
  // Same length as before, so only the time of the change gives it away.
  fs.utimesSync(storeFile, new Date(), new Date(Date.now() + 5));
  assert.equal(getEffectivePlayerDisplayName(B), "Egret");
  fs.rmSync(storeFile);
  assert.notEqual(getEffectivePlayerDisplayName(B), "Egret");
});

test("repeated lookups do not read the file again", (t) => {
  assert.equal(trySetPlayerUsername(A, "Sorrel").ok, true);
  getEffectivePlayerDisplayName(A);
  const read = t.mock.method(fs, "readFileSync");
  for (let i = 0; i < 50; i++) assert.equal(getEffectivePlayerDisplayName(A), "Sorrel");
  assert.equal(read.mock.callCount(), 0);
});
