import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { closeConnectedDb } from "../src/connected/database.js";
import {
  areFriends,
  createFriendsService,
  INVITE_MS,
  MAX_PARTY,
  PARTY_GRACE_MS,
  type FriendsMessage,
  type FriendsPresence,
} from "../src/connected/friends.js";
import { DECLINE_REST_MS } from "../src/connected/friendsStore.js";

const wallet = (n: number): string => `NQ07 0000 0000 0000 0000 0000 0000 0000 ${String(n).padStart(4, "0")}`;
const [ANNA, BEN, CLEO] = [wallet(1), wallet(2), wallet(3)] as const;
const compact = (a: string): string => a.replace(/ /g, "");
const SECRET = "secret-join-code";

let clock = 0;
let online: Map<string, FriendsPresence>;
let sent: Array<{ to: string; msg: FriendsMessage }>;
let closed: Set<string>;
/** `by|who`, from Block a person. */
let blocks = new Set<string>();
let service: ReturnType<typeof createFriendsService>;

function enter(address: string, roomId = "hub"): void {
  online.set(address, { address, displayName: address.slice(-4), roomId });
  service.connected(address);
}
function leave(address: string): void {
  online.delete(address);
  service.disconnected(address);
}
function go(address: string, roomId: string): void {
  online.set(address, { ...online.get(address)!, roomId });
  service.moved(address);
}
function say(from: string, type: string, more: Record<string, unknown> = {}): void {
  clock += 2000; // stays clear of the rate limit
  service.handle(from, { type, ...more });
}
const to = <T extends FriendsMessage["type"]>(who: string, type: T): Array<Extract<FriendsMessage, { type: T }>> =>
  sent.filter((s) => s.to === compact(who) && s.msg.type === type).map((s) => s.msg as Extract<FriendsMessage, { type: T }>);
const state = (who: string) => {
  say(who, "friendsList");
  return to(who, "friendsState").at(-1)!;
};
const lastNotice = (who: string): string | undefined => to(who, "friendsNotice").at(-1)?.key;
function befriend(a: string, b: string): void {
  say(a, "friendsAdd", { address: b });
  say(b, "friendsAccept", { address: a });
  assert.ok(areFriends(a, b));
}
function party(leader: string, ...members: string[]): void {
  for (const m of members) {
    befriend(leader, m);
    say(leader, "friendsInvite", { address: m });
    say(m, "friendsInviteAccept", { id: state(m).invites[0]!.id });
  }
}

beforeEach(() => {
  closeConnectedDb(); // in memory during tests: this empties it
  clock = 1_800_000_000_000;
  online = new Map();
  sent = [];
  closed = new Set();
  blocks = new Set();
  service = createFriendsService({
    open: (w) => !closed.has(w),
    online: () => [...online.values()],
    nameOf: (w) => w.slice(-4),
    publicRoomName: (roomId) => (roomId === SECRET ? null : `The ${roomId}`),
    connected: (w) => [...online.keys()].some((a) => compact(a) === w),
    blocked: (by, who) => blocks.has(`${by}|${who}`),
    send: (w, msg) => void sent.push({ to: w, msg }),
    now: () => clock,
  });
  clock += 10 * 60_000;
  for (const a of [ANNA, BEN, CLEO]) enter(a);
});

test("friends only once both said yes, and for both until either ends it", () => {
  say(ANNA, "friendsAdd", { address: BEN });
  assert.equal(areFriends(ANNA, BEN), false);
  assert.equal(to(BEN, "friendsRequest").length, 1);
  assert.deepEqual(state(BEN).incoming.map((p) => p.address), [ANNA]);
  assert.deepEqual(state(ANNA).outgoing.map((p) => p.address), [BEN]);
  say(CLEO, "friendsAccept", { address: ANNA }); // nobody asked Cleo
  assert.equal(areFriends(ANNA, CLEO), false);
  say(BEN, "friendsAccept", { address: compact(ANNA) });
  assert.ok(areFriends(ANNA, compact(BEN)) && areFriends(BEN, ANNA));
  say(BEN, "friendsRemove", { address: ANNA });
  assert.equal(areFriends(ANNA, BEN), false);
  say(ANNA, "friendsAdd", { address: BEN });
  assert.equal(lastNotice(ANNA), "friends.notice.cannotAsk");
});

test("asking somebody who already asked is a yes, and a request can be taken back", () => {
  say(ANNA, "friendsAdd", { address: BEN });
  say(BEN, "friendsAdd", { address: ANNA });
  assert.ok(areFriends(ANNA, BEN));
  say(ANNA, "friendsAdd", { address: CLEO });
  say(ANNA, "friendsCancel", { address: CLEO });
  say(CLEO, "friendsAccept", { address: ANNA });
  assert.equal(areFriends(ANNA, CLEO), false);
  say(ANNA, "friendsAdd", { address: CLEO });
  assert.equal(to(CLEO, "friendsRequest").length, 1, "asking again does not ring again");
});

test("a no holds for a week, and looks the same as taking no requests", () => {
  say(ANNA, "friendsAdd", { address: BEN });
  say(BEN, "friendsDecline", { address: ANNA });
  say(ANNA, "friendsAdd", { address: BEN });
  assert.equal(lastNotice(ANNA), "friends.notice.cannotAsk");
  say(CLEO, "friendsSettings", { requests: false });
  say(ANNA, "friendsAdd", { address: CLEO });
  assert.equal(lastNotice(ANNA), "friends.notice.cannotAsk");
  clock += DECLINE_REST_MS;
  say(ANNA, "friendsAdd", { address: BEN });
  assert.equal(state(BEN).incoming.length, 1);
});

test("only real wallets: no guests, no made-up addresses, not yourself", () => {
  for (const address of ["guest:abc", "NQ00 junk", wallet(99), 7, null]) {
    say(ANNA, "friendsAdd", { address });
    assert.equal(lastNotice(ANNA), "friends.notice.badAddress", String(address));
  }
  say(ANNA, "friendsAdd", { address: ANNA });
  assert.equal(lastNotice(ANNA), "friends.notice.self");
  sent = [];
  assert.equal(service.handle("guest:abc", { type: "friendsList" }), true);
  assert.equal(service.travel("guest:abc", "The hub"), null);
  assert.equal(sent.length, 0);
  assert.equal(areFriends("guest:abc", "guest:abc"), false);
});

test("a flood is cut off, and requests are limited per hour", () => {
  sent = [];
  for (let i = 0; i < 100; i++) service.handle(ANNA, { type: "friendsList" });
  assert.ok(to(ANNA, "friendsState").length <= 12);
  for (let n = 100; n < 130; n++) {
    enter(wallet(n));
    say(ANNA, "friendsAdd", { address: wallet(n) });
    say(ANNA, "friendsCancel", { address: wallet(n) });
  }
  assert.equal(sent.filter((s) => s.msg.type === "friendsRequest").length, 20);
});

test("availability decides who sees and who may visit", () => {
  befriend(ANNA, BEN);
  go(ANNA, "park");
  const expected = {
    open: { ben: ["online", true], cleo: null },
    friends: { ben: ["online", true], cleo: "hidden" },
    busy: { ben: ["busy", false], cleo: "closed" },
    hidden: { ben: ["offline", false], cleo: "hidden" },
  } as const;
  for (const [availability, want] of Object.entries(expected)) {
    say(ANNA, "friendsSettings", { availability });
    const row = state(BEN).friends[0]!;
    assert.deepEqual([row.status, row.canGo], want.ben, availability);
    assert.equal(row.place, row.canGo ? "The park" : null, availability);
    assert.equal(service.visitProblem(ANNA, CLEO), want.cleo, availability);
  }
  const online = [
    { address: CLEO, displayName: "Cleo", roomName: "The hub", self: true, here: true, canJoin: false },
    { address: ANNA, displayName: "Anna", roomName: "The park", self: false, here: false, canJoin: true },
    { address: "", displayName: "Guest", roomName: null, self: false, here: false, canJoin: false },
  ];
  assert.deepEqual(service.screenOnline(CLEO, online).map((r) => r.displayName), ["Cleo", "Guest"]);
  say(ANNA, "friendsSettings", { availability: "busy" });
  const busy = service.screenOnline(CLEO, online).find((r) => r.displayName === "Anna")!;
  assert.deepEqual([busy.roomName, busy.canJoin], [null, false]);
  say(ANNA, "friendsSettings", { availability: "everything", requests: "no", arrivals: 3 });
  assert.equal(state(ANNA).settings.availability, "busy", "nonsense changes nothing");
});

test("a private room is never named, and no room id is ever sent", () => {
  party(ANNA, BEN);
  go(ANNA, SECRET);
  const s = state(BEN);
  assert.equal(s.friends[0]!.place, null);
  assert.equal(s.friends[0]!.canGo, false);
  assert.equal(s.party!.place, null);
  say(CLEO, "friendsPeople");
  say(ANNA, "friendsMeet");
  assert.equal(lastNotice(ANNA), "friends.notice.notPublic");
  assert.equal(service.travel(BEN, null), null);
  assert.ok(!JSON.stringify(sent).includes(SECRET));
  assert.ok(!JSON.stringify(sent).includes("roomId"));
});

test("arrivals: opt in for favourites or everybody, and not after a short break", () => {
  befriend(ANNA, BEN);
  const comeBack = (awayMs: number): number => {
    leave(BEN);
    clock += awayMs;
    service.sweep();
    sent = [];
    enter(BEN);
    return to(ANNA, "friendsArrival").length;
  };
  const HOUR = 60 * 60_000;
  assert.equal(comeBack(HOUR), 0, "not a favourite");
  say(ANNA, "friendsFavourite", { address: BEN, on: true });
  assert.equal(comeBack(HOUR), 0, "favouriting someone does not enable alerts");
  say(ANNA, "friendsSettings", { arrivals: "favourites" });
  assert.equal(comeBack(HOUR), 1);
  assert.equal(comeBack(30_000), 0, "a lost connection");
  say(ANNA, "friendsFavourite", { address: BEN, on: false });
  say(ANNA, "friendsSettings", { arrivals: "all" });
  assert.equal(comeBack(HOUR), 1);
  say(BEN, "friendsSettings", { availability: "hidden" });
  assert.equal(comeBack(HOUR), 0, "hidden");
  say(BEN, "friendsSettings", { availability: "open" });
  say(ANNA, "friendsSettings", { availability: "busy" });
  assert.equal(comeBack(HOUR), 0, "Anna is busy");
});

test("only friends can be invited, an invite runs out, and joining is a choice", () => {
  say(ANNA, "friendsInvite", { address: BEN });
  assert.equal(lastNotice(ANNA), "friends.notice.friendsOnly");
  befriend(ANNA, BEN);
  say(ANNA, "friendsInvite", { address: BEN });
  const { id } = state(BEN).invites[0]!;
  assert.equal(state(BEN).party, null);
  say(CLEO, "friendsInviteAccept", { id });
  assert.equal(state(CLEO).party, null, "somebody else's invite");
  clock += INVITE_MS;
  say(BEN, "friendsInviteAccept", { id });
  assert.equal(lastNotice(BEN), "friends.notice.inviteGone");
  service.sweep();
  assert.equal(state(ANNA).party, null, "a party of one is over");
  say(ANNA, "friendsInvite", { address: BEN });
  say(BEN, "friendsInviteDecline", { id: state(BEN).invites[0]!.id });
  assert.equal(state(ANNA).party, null);
  say(ANNA, "friendsInvite", { address: BEN });
  assert.equal(lastNotice(ANNA), "friends.notice.slow", "a no cannot be answered with another invite right away");
  for (const availability of ["busy", "hidden"]) {
    clock += INVITE_MS;
    say(BEN, "friendsSettings", { availability });
    say(ANNA, "friendsInvite", { address: BEN });
    assert.equal(lastNotice(ANNA), `friends.notice.${availability === "busy" ? "busy" : "offline"}`);
  }
});

test("ending the friendship ends an open invite", () => {
  befriend(ANNA, BEN);
  say(ANNA, "friendsInvite", { address: BEN });
  const { id } = state(BEN).invites[0]!;
  say(BEN, "friendsRemove", { address: ANNA });
  say(BEN, "friendsInviteAccept", { id });
  assert.equal(state(BEN).party, null);
});

test("the leader asks, each member decides, and only for the room they were shown", () => {
  party(ANNA, BEN, CLEO);
  go(ANNA, "park");
  say(BEN, "friendsMeet");
  assert.equal(lastNotice(BEN), "friends.notice.leaderOnly");
  say(ANNA, "friendsMeet");
  assert.equal(to(BEN, "friendsMeet").at(-1)!.place, "The park");
  assert.equal(online.get(BEN)!.roomId, "hub", "nobody is moved");
  say(ANNA, "friendsMeet");
  assert.equal(lastNotice(ANNA), "friends.notice.slow");
  const old = state(BEN).party!.destination;
  assert.equal(service.travel(BEN, "The park", old), ANNA);
  go(ANNA, "park");
  assert.equal(service.travel(BEN, "The park", old), null, "same name on a later visit");
  go(ANNA, "lake");
  assert.equal(service.travel(BEN, "The park"), null);
  assert.equal(lastNotice(BEN), "friends.notice.leaderMoved");
  assert.equal(service.travel(ANNA, "The lake"), null, "the leader is there already");
  say(ANNA, "friendsSettings", { availability: "busy" });
  assert.equal(service.travel(BEN, "The lake"), null);
  say(ANNA, "friendsSettings", { availability: "friends" });
  assert.equal(service.travel(BEN, "The lake", state(BEN).party!.destination), ANNA);
  say(ANNA, "friendsKick", { address: BEN });
  assert.equal(service.travel(BEN, "The lake"), null, "not a member any more");
  assert.equal(state(BEN).party, null);
  say(CLEO, "friendsKick", { address: ANNA });
  assert.equal(state(ANNA).party!.members.length, 2);
});

test("a short break keeps the place in the party; after that somebody else leads", () => {
  party(ANNA, BEN, CLEO);
  leave(ANNA);
  assert.equal(state(BEN).party!.members.find((m) => m.leader)!.online, false);
  clock += PARTY_GRACE_MS - 10_000;
  service.sweep();
  enter(ANNA);
  clock += PARTY_GRACE_MS;
  service.sweep();
  assert.equal(state(BEN).party!.leader, ANNA);
  leave(ANNA);
  clock += PARTY_GRACE_MS;
  service.sweep();
  assert.equal(state(CLEO).party!.leader, BEN);
  say(BEN, "friendsLeave");
  assert.equal(state(CLEO).party, null);
});

test("a party has room for eight, open invites included", () => {
  for (let n = 10; n < 10 + MAX_PARTY; n++) {
    enter(wallet(n));
    befriend(ANNA, wallet(n));
    say(ANNA, "friendsInvite", { address: wallet(n) });
  }
  assert.equal(lastNotice(ANNA), "friends.notice.partyFull");
  assert.equal(state(ANNA).party!.invited.length, MAX_PARTY - 1);
});

test("an admin who hides is gone for friends, but still gets their own list", () => {
  befriend(ANNA, BEN);
  leave(ANNA);
  service = createFriendsService({
    open: (w) => !closed.has(w),
    online: () => [...online.values()],
    nameOf: (w) => w.slice(-4),
    publicRoomName: () => null,
    connected: () => true,
    blocked: (by, who) => blocks.has(`${by}|${who}`),
    send: (w, msg) => void sent.push({ to: w, msg }),
    now: () => clock,
  });
  assert.equal(state(BEN).friends[0]!.status, "offline");
  assert.equal(state(ANNA).friends.length, 1);
  say(ANNA, "friendsInvite", { address: BEN });
  assert.equal(lastNotice(ANNA), "friends.notice.unavailable");
});

test("whoever loses friends leaves their party, and what they chose stays", () => {
  party(ANNA, BEN, CLEO);
  say(BEN, "friendsSettings", { availability: "hidden" });
  closed.add(compact(BEN));
  service.accessChanged();
  assert.deepEqual(state(ANNA).party!.members.map((m) => m.address), [ANNA, CLEO]);
  assert.ok(areFriends(ANNA, BEN), "the list is kept");
  assert.equal(service.visitProblem(BEN, wallet(9)), "hidden", "they still hide");

  sent = [];
  say(BEN, "friendsList");
  say(BEN, "friendsSettings", { availability: "open" });
  service.connected(BEN);
  assert.deepEqual(sent.filter((s) => s.to === compact(BEN)), []);
  assert.equal(service.visitProblem(BEN, wallet(9)), "hidden");
  assert.equal(service.travel(BEN, "The hub", ""), null);

  // To others they look like somebody who is not there, or who takes no requests.
  assert.equal(state(ANNA).friends.find((f) => f.address === BEN)!.status, "offline");
  say(CLEO, "friendsPeople");
  assert.ok(!to(CLEO, "friendsPeople").at(-1)!.people.some((p) => p.address === BEN));
  say(CLEO, "friendsAdd", { address: BEN });
  assert.equal(lastNotice(CLEO), "friends.notice.cannotAsk");

  closed.clear();
  service.accessChanged();
  service.refresh(BEN);
  assert.deepEqual(to(BEN, "friendsState").at(-1)!.friends.map((f) => f.address), [ANNA]);
});

test("somebody blocked gets no answer they could not get from others, and nothing of theirs arrives", () => {
  befriend(ANNA, BEN);
  blocks.add(`${compact(BEN)}|${compact(ANNA)}`);
  blocks.add(`${compact(CLEO)}|${compact(ANNA)}`);
  sent = [];
  say(ANNA, "friendsAdd", { address: CLEO });
  assert.equal(lastNotice(ANNA), "friends.notice.cannotAsk");
  say(ANNA, "friendsInvite", { address: BEN });
  assert.equal(lastNotice(ANNA), "friends.notice.busy");
  assert.deepEqual([...to(BEN, "friendsState"), ...to(CLEO, "friendsState"), ...to(CLEO, "friendsRequest")], []);
  go(BEN, "garden");
  const { status, place, canGo } = state(ANNA).friends[0]!;
  assert.deepEqual({ status, place, canGo }, { status: "online", place: null, canGo: false }, "like in a private room");
  say(CLEO, "friendsAdd", { address: ANNA });
  assert.equal(lastNotice(CLEO), "friends.notice.cannotAsk", "whoever blocks cannot ask them either");
  blocks.clear();
  assert.equal(state(ANNA).friends[0]!.canGo, true);
});

test("a request that was open before the block is gone for whoever blocked", () => {
  say(ANNA, "friendsAdd", { address: BEN });
  blocks.add(`${compact(BEN)}|${compact(ANNA)}`);
  assert.deepEqual(state(BEN).incoming, []);
  say(BEN, "friendsAccept", { address: ANNA });
  assert.equal(areFriends(ANNA, BEN), false);
  assert.equal(state(ANNA).outgoing.length, 1, "Anna sees it open, as with everybody who does not answer");
});
