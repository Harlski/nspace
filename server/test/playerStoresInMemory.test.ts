import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nspace-player-stores-"));
const file = (name: string): string => path.join(dir, name);
process.env.PLAYER_LAST_SESSION_STORE_FILE = file("sessions.json");
process.env.UNLOCK_PAD_GRANT_STORE_FILE = file("grants.json");
process.env.TERMS_PRIVACY_ACCEPTANCE_STORE_FILE = file("terms.json");
process.env.LOGIN_STREAK_STORE_FILE = file("streaks.json");

const sessions = await import("../src/playerLastSessionStore.js");
const grants = await import("../src/unlockPad/grantStore.js");
const terms = await import("../src/termsPrivacyAcceptanceStore.js");
const streaks = await import("../src/loginStreakStore.js");
const { TERMS_PRIVACY_DOCS_VERSION } = await import("../src/termsPrivacyVersion.js");

const readJson = (name: string): unknown => JSON.parse(fs.readFileSync(file(name), "utf8"));

test("the spot someone left is there for the next login, and in the file after a flush", () => {
  const spot = { roomId: "hub", x: 1.5, z: -2, y: 1, disconnectedAt: 1_000 };
  sessions.setPlayerLastSession("nqleaver", spot);
  assert.deepEqual(sessions.getPlayerLastSession("NQLEAVER"), spot);
  assert.deepEqual(sessions.listRecentSessionAddresses(10, 1_005), ["NQLEAVER"]);
  sessions.flushPlayerLastSessionSync();
  // The format every earlier release reads.
  assert.deepEqual(readJson("sessions.json"), { sessions: { NQLEAVER: spot } });
});

test("an unlocked pad is in the file at once, and clearing it is seen at once", () => {
  assert.equal(grants.hasUnlockPadGrant("NQA", "room", "pad"), false);
  grants.recordUnlockPadGrant({ wallet: "NQA", roomId: "room", instanceId: "pad", nowMs: 5 });
  assert.deepEqual(readJson("grants.json"), { grants: { "NQA|room|pad": { at: 5 } } });
  assert.equal(grants.hasUnlockPadGrant("NQA", "room", "pad"), true);
  assert.deepEqual(grants.listUnlockPadInstanceIdsForWallet("NQA", "room"), ["pad"]);
  grants.clearUnlockPadGrantsForInstance("room", "pad");
  assert.equal(grants.hasUnlockPadGrant("NQA", "room", "pad"), false);
  assert.deepEqual(grants.listUnlockPadInstanceIdsForWallet("NQA", "room"), []);
});

test("accepted terms are in the file at once and count for the next login", () => {
  assert.equal(terms.hasAcceptedCurrentTermsPrivacyDocs("NQA"), false);
  terms.recordTermsPrivacyAcceptance("NQA", "older");
  assert.equal(terms.hasAcceptedCurrentTermsPrivacyDocs("NQA"), false);
  terms.recordTermsPrivacyAcceptance("NQA", TERMS_PRIVACY_DOCS_VERSION);
  assert.equal(terms.hasAcceptedCurrentTermsPrivacyDocs("NQA"), true);
  assert.equal(terms.hasAcceptedCurrentTermsPrivacyDocs("NQB"), false);
  const { consents } = readJson("terms.json") as {
    consents: Record<string, { acceptedVersion: string }>;
  };
  assert.equal(consents.NQA?.acceptedVersion, TERMS_PRIVACY_DOCS_VERSION);
});

test("unlocks are seen in a file that was moved after the import, as .env does", () => {
  const before = process.env.UNLOCK_PAD_GRANT_STORE_FILE;
  process.env.UNLOCK_PAD_GRANT_STORE_FILE = file("moved-grants.json");
  try {
    assert.equal(grants.hasUnlockPadGrant("NQM", "room", "pad"), false);
    grants.recordUnlockPadGrant({ wallet: "NQM", roomId: "room", instanceId: "pad", nowMs: 5 });
    assert.equal(grants.hasUnlockPadGrant("NQM", "room", "pad"), true);
  } finally {
    process.env.UNLOCK_PAD_GRANT_STORE_FILE = before;
  }
});

test("a file damaged while the server runs is copied before the next save replaces it", () => {
  const saves: Record<string, () => void> = {
    "sessions.json": () => {
      sessions.setPlayerLastSession("NQD", { roomId: "hub", x: 0, z: 0 });
      sessions.flushPlayerLastSessionSync();
    },
    "streaks.json": () => {
      streaks.recordLoginStreakForWallet("NQDAMAGED");
      streaks.flushLoginStreaksSync();
    },
    "terms.json": () => terms.recordTermsPrivacyAcceptance("NQD", TERMS_PRIVACY_DOCS_VERSION),
    "grants.json": () =>
      grants.recordUnlockPadGrant({ wallet: "NQD", roomId: "room", instanceId: "pad" }),
  };
  for (const [name, save] of Object.entries(saves)) {
    const damaged = `{"cut off in ${name}`;
    fs.writeFileSync(file(name), damaged);
    save();
    assert.notEqual(fs.readFileSync(file(name), "utf8"), damaged, name);
    const copies = fs.readdirSync(dir).filter((f) => f.startsWith(`${name}.unreadable-`));
    assert.deepEqual(copies.map((f) => fs.readFileSync(file(f), "utf8")), [damaged], name);
  }
});
