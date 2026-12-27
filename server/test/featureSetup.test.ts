import assert from "node:assert/strict";
import test from "node:test";
import { featureSetup, type SetupFacts } from "../src/featureSetup.js";

const HOT = "NQ07 0000 0000 0000 0000 0000 0000 0000 0000";
const SHOP = "NQ72 1111 1111 1111 1111 1111 1111 1111 1111";
const ready: SetupFacts = {
  services: [
    { id: "payments", state: "up", otherVersion: false },
    { id: "analytics", state: "up", otherVersion: false },
  ],
  recipients: { "nspace.membership": SHOP, "nspace.gold_room.gift": HOT.replace(/ /g, "") },
  payoutWallet: HOT,
  usdRateKnown: true,
  membership: "admin",
  patronsBoard: true,
  goldRooms: "public",
  goldSubs: true,
  residentSet: true,
  landOpen: true,
  integrationScopes: new Set(["events.gold-sub", "gold-room.read"]),
  games: [{ state: "all" }, { state: "room" }, { state: "off" }],
  telegram: true,
  restartHook: true,
};
const row = (id: string, change: Partial<SetupFacts> = {}) => featureSetup({ ...ready, ...change }).find((r) => r.id === id)!;

test("a server with everything set has nothing left to do", () => {
  for (const r of featureSetup(ready)) assert.deepEqual(r.todo, [], r.id);
  assert.deepEqual([row("membership").state, row("membership").label], ["test", "Admins only"]);
  assert.deepEqual([row("goldRooms").state, row("games").label], ["on", "1 of 3 on"]);
});

test("gifts that would not reach the payout wallet are named", () => {
  assert.match(row("goldRooms", { recipients: { ...ready.recipients, "nspace.gold_room.gift": SHOP } }).todo[0]!, /PAYMENT_INTENT_GOLD_ROOM_RECIPIENT_ADDRESS/);
  assert.match(row("goldRooms", { payoutWallet: null }).todo[0]!, /not certain/);
  // Membership goes to the shop wallet on purpose.
  assert.deepEqual(row("membership").todo, []);
});

test("an old or missing payment service is told apart", () => {
  assert.match(row("membership", { recipients: {} }).todo[0]!, /does not know/);
  assert.match(row("membership", { recipients: null }).todo[0]!, /rebuild/);
  assert.match(row("membership", { services: [{ id: "payments", state: "down", otherVersion: false }] }).todo[0]!, /does not answer/);
  assert.match(row("membership", { services: [] }).todo[0]!, /PAYMENT_INTENT_API_SECRET/);
});

test("the rest names its variable", () => {
  assert.deepEqual(row("goldSubs", { integrationScopes: new Set(["gold-room.read"]) }).todo, ["Add events.gold-sub to a key in NSPACE_INTEGRATION_KEYS"]);
  assert.match(row("replay", { services: [{ id: "analytics", state: "up", otherVersion: true }] }).todo[0]!, /another release/);
  assert.match(row("restart", { restartHook: false }).todo[0]!, /DEPLOY_RESTART_HOOK_SECRET/);
  assert.equal(row("games", { games: [] }).todo.length, 1);
});
