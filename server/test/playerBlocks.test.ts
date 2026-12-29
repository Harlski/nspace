/** Block a person: what each of the two still gets, and that the blocked one can't tell. */
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { mock } from "node:test";
import type { WebSocket } from "ws";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nspace-blocks-"));
const FILE = path.join(dir, "blocks.sqlite");
process.env.ADMIN_RUNTIME_SETTINGS_FILE = path.join(dir, "settings.json");
process.env.PLAYER_BLOCKS_SQLITE_PATH = FILE;
process.env.LAND_SQLITE_PATH = path.join(dir, "land.sqlite");
process.env.LAND_ENABLED = "1";
process.env.MOSQUITO_TAG_ENABLED = "1";

const wallet = (n: string): string => `NQ07${n.padStart(32, "0")}`.replace(/(.{4})(?=.)/g, "$1 ");
const compact = (a: string): string => a.replace(/ /g, "").toUpperCase();
const ME = wallet("ME");
const PEST = wallet("PEST");
const THIRD = wallet("THIRD");

// Before the server is loaded: the games keep the clock they find then.
mock.timers.enable({ apis: ["Date", "setInterval"], now: Date.now() });

// Land with one zone, over most of one side.
const { LandStore } = await import("../src/land/store.js");
{
  const store = new LandStore(process.env.LAND_SQLITE_PATH);
  const parts = [{ minX: 14, maxX: 27, minZ: 4, maxZ: 17 }];
  store.grant(
    {
      id: "o1", owner: compact(THIRD), parts, tiles: 196, amountLuna: "1", zoneId: null, intentId: null,
      recipient: "", memo: "", holdUntil: 0, expiresAt: 0, state: "open", createdAt: 1,
    },
    parts, [], 1
  );
  store.close();
}

const { patchAdminRuntimeSettings } = await import("../src/adminRuntimeSettingsStore.js");
const { ADMIN_ADDRESSES } = await import("../src/config.js");
const { claimInvite, createInvite } = await import("../src/directInvite/store.js");
const { MAX_BLOCKED, PlayerBlocks } = await import("../src/playerBlocks.js");
const { CHAMBER_ROOM_ID, HUB_ROOM_ID } = await import("../src/roomLayouts.js");
const {
  addClient, applyPlayerBlocksSetting, claimAccountForWindow, directInviteOnCreated, snapshotChatHistoryForWallet, startRoomTick,
} = await import("../src/rooms.js");
const ADMIN = [...ADMIN_ADDRESSES][0]!;

type WireMsg = { type: string; [k: string]: any };

/** What the world sends by itself. */
const WORLD = ["roomRealPlayerCounts", "obstaclesDelta", "stateDelta", "state", "achievementUnlocked", "achievementCelebration"];

class FakeSocket extends EventEmitter {
  readyState = 1;
  sent: WireMsg[] = [];
  room = "";
  send(data: string): void {
    const m = JSON.parse(data) as WireMsg;
    this.sent.push(m);
    if (m.type === "welcome") this.room = m.roomId;
  }
  close(): void {
    if (this.readyState === 3) return;
    this.readyState = 3;
    this.emit("close");
  }
  /** Send one message; what comes back, without the world's own traffic. */
  say(msg: WireMsg): WireMsg[] {
    this.sent = [];
    this.emit("message", JSON.stringify(msg));
    return this.sent.filter((m) => WORLD.every((t) => t !== m.type));
  }
  got(type: string): WireMsg[] {
    return this.sent.filter((m) => m.type === type);
  }
}

startRoomTick();
/** Two steps, because the ticks within one all see its end. */
const later = (ms = 1000): void => {
  mock.timers.tick(ms / 2);
  mock.timers.tick(ms / 2);
};

const open: FakeSocket[] = [];
let windows = 0;
/** Each one is a new window; an account's older window closes, as in the game. */
function join(address: string, room = HUB_ROOM_ID, at = { x: 0, z: 5 }): FakeSocket {
  const s = new FakeSocket();
  const windowId = `w${++windows}`;
  assert.ok(claimAccountForWindow(address, { windowId, autoReconnect: false, streamObserver: false, roomId: room }));
  addClient(room, s as unknown as WebSocket, address, at, { windowId });
  open.push(s);
  return s;
}
const block = (s: FakeSocket, address: string, on = true): WireMsg[] => {
  later();
  return s.say({ type: "blockPlayer", address, on });
};
const setting = (on: boolean): void => {
  patchAdminRuntimeSettings({ playerBlocksEnabled: on });
  applyPlayerBlocksSetting();
};
const chat = (s: FakeSocket, text: string): WireMsg[] => {
  later();
  return s.say({ type: "chat", text, chatSeq: 1, chatRoom: s.room });
};
const whisper = (s: FakeSocket, toAddress: string, text: string): WireMsg[] => {
  later();
  return s.say({ type: "whisper", toAddress, text, chatSeq: 1 });
};
const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 150));
const lines = (s: FakeSocket): string[] => s.got("chat").map((m) => m.text);
/** The same thing at another moment. */
const timeless = (msgs: WireMsg[]): string =>
  JSON.stringify(msgs, (k, v) => (["at", "gameId", "msLeft"].includes(k) ? 0 : v));

test.beforeEach(() => {
  setting(true);
  later(60_000);
});
test.afterEach(() => {
  for (const by of [ME, PEST, THIRD]) {
    const store = new PlayerBlocks(FILE);
    store.enter(by);
    for (const who of store.people(by)) store.set(by, who, false);
  }
  for (const s of open.splice(0)) s.close();
  later(11 * 60_000);
});
test.after(() => {
  fs.rmSync(dir, { recursive: true, force: true });
  setTimeout(() => process.exit(), 100);
});

test("switched off: no message, no file, and nothing changes", () => {
  setting(false);
  for (const f of fs.readdirSync(dir)) if (f.startsWith("blocks.sqlite")) fs.rmSync(path.join(dir, f));
  const [me, pest] = [join(ME), join(PEST)];
  assert.deepEqual(me.got("blockedPeople"), []);
  assert.deepEqual(block(me, PEST), []);
  chat(pest, "hi");
  assert.deepEqual(lines(me), ["hi"]);
  me.sent = [];
  whisper(pest, ME, "psst");
  assert.equal(me.got("whisper").length, 1);
  assert.deepEqual(fs.readdirSync(dir).filter((f) => f.startsWith("blocks")), []);
});

test("chat: they are not heard, they hear you, and the others hear both", () => {
  const [me, pest, third] = [join(ME), join(PEST), join(THIRD)];
  assert.deepEqual(me.got("blockedPeople"), [{ type: "blockedPeople", people: [] }]);
  const before = chat(pest, "one");
  assert.deepEqual(lines(me), ["one"]);

  pest.sent = [];
  third.sent = [];
  const answer = block(me, PEST);
  assert.deepEqual(answer.map((m) => m.type), ["blockedPeople"]);
  assert.deepEqual(answer[0]!.people.map((p: WireMsg) => p.address), [compact(PEST)]);
  assert.deepEqual([pest.sent, third.sent], [[], []], "nobody else hears of it");

  me.sent = [];
  third.sent = [];
  assert.equal(timeless(chat(pest, "one")), timeless(before), "for them it is as always");
  assert.deepEqual([lines(me), lines(third)], [[], ["one"]]);
  pest.sent = [];
  chat(me, "two");
  assert.deepEqual([lines(pest), lines(me)], [["two"], ["two"]]);

  block(me, PEST, false);
  me.sent = [];
  chat(pest, "three");
  assert.deepEqual(lines(me), ["three"]);
});

test("typing dots of somebody you blocked are not shown; they still see yours", () => {
  const [me, pest] = [join(ME), join(PEST)];
  const dots = (s: FakeSocket, who: string): boolean =>
    s.sent.flatMap((m) => m.players ?? []).some((p: WireMsg) => p.address === who && p.chatTyping);
  block(me, PEST);
  me.sent = [];
  pest.say({ type: "chatTyping", active: true });
  assert.equal(dots(me, PEST), false);
  pest.sent = [];
  me.say({ type: "chatTyping", active: true });
  assert.equal(dots(pest, ME), true);
});

test("the lines that come with a room leave them out, on every device and after a lost connection", async () => {
  let me = join(ME);
  const [pest, third] = [join(PEST), join(THIRD)];
  block(me, PEST);
  chat(pest, "from them");
  chat(third, "from another");
  const backlog = (s: FakeSocket): string[] => s.got("welcome").at(-1)!.chatBacklog.map((l: WireMsg) => l.text);

  me.close();
  me = join(ME);
  assert.deepEqual(backlog(me), ["from another"]);
  assert.equal(me.got("blockedPeople")[0]!.people.length, 1);
  // A second device takes over the account's window, and the list is the same.
  const phone = join(ME);
  assert.deepEqual(backlog(phone), ["from another"]);
  assert.equal(me.readyState, 3);
  phone.sent = [];
  chat(pest, "again");
  assert.deepEqual(lines(phone), []);
  // In and out of another room.
  phone.say({ type: "joinRoom", roomId: CHAMBER_ROOM_ID });
  await settle();
  assert.equal(phone.room, CHAMBER_ROOM_ID);
  later();
  phone.sent = [];
  phone.say({ type: "joinRoom", roomId: HUB_ROOM_ID });
  await settle();
  assert.deepEqual(backlog(phone), ["from another"]);
  // Others get everything, and a report still has the lines.
  assert.deepEqual(backlog(join(wallet("NEW"))), ["from them", "from another", "again"]);
  assert.deepEqual(snapshotChatHistoryForWallet(PEST).map((l) => l.text), ["from them", "again"]);
});

test("a line said in a zone on Land, live and when you come in", () => {
  const at = { x: 18, z: 8 };
  const [me, pest, third] = [join(ME, "land", at), join(PEST, "land", at), join(THIRD, "land", at)];
  later(2000);
  const zoneId = me.got("landChat").at(-1)?.zoneId;
  assert.ok(zoneId > 0, "they are in the zone");
  const say = (s: FakeSocket, text: string): WireMsg[] => {
    later();
    return s.say({ type: "chat", text, landZoneId: zoneId });
  };
  say(pest, "one");
  assert.deepEqual(lines(me), ["one"]);
  block(me, PEST);
  me.sent = [];
  third.sent = [];
  assert.equal(say(pest, "two").filter((m) => m.type === "chat").length, 1);
  assert.deepEqual([lines(me), lines(third)], [[], ["two"]]);
  me.close();
  const again = join(ME, "land", at);
  later(2000);
  assert.deepEqual(again.got("landChat").at(-1)!.lines, []);
});

test("whispers: theirs never arrive and look sent; yours are refused with the reason", () => {
  const [me, pest, third] = [join(ME), join(PEST), join(THIRD)];
  whisper(third, ME, "hello");
  const before = whisper(pest, ME, "psst");
  whisper(third, ME, "hello");
  block(me, PEST);
  me.sent = [];
  assert.equal(timeless(whisper(pest, ME, "psst")), timeless(before));
  assert.deepEqual(before.map((m) => m.type), ["whisper", "chatDone"]);
  assert.deepEqual(me.got("whisper"), []);
  // `/r` still goes to the last person who got through.
  later();
  assert.equal(me.say({ type: "whisper", reply: true, text: "yes" })[0]!.partnerAddress, compact(THIRD));

  pest.sent = [];
  assert.deepEqual(whisper(me, PEST, "you there?"), [
    { type: "error", code: "whisper_blocked" },
    { type: "chatDone", chatSeq: 1, said: false },
  ]);
  assert.deepEqual(pest.got("whisper"), []);
  block(me, PEST, false);
  pest.sent = [];
  whisper(me, PEST, "you there?");
  assert.equal(pest.got("whisper").length, 1);
});

test("waves: theirs do not arrive and look unanswered; you do not wave at them", () => {
  const [me, pest, third] = [join(ME), join(PEST), join(THIRD)];
  block(me, PEST);
  me.sent = [];
  third.sent = [];
  const [shown] = pest.say({ type: "wave", toAddress: ME });
  assert.deepEqual([shown?.type, compact(shown!.toAddress), shown!.back], ["wave", compact(ME), false]);
  assert.equal(third.got("wave").length, 1);
  assert.equal(me.got("wave").length, 0);
  assert.deepEqual(me.say({ type: "wave", toAddress: PEST }), []);
  pest.sent = [];
  assert.deepEqual(me.say({ type: "wave", toAddress: THIRD }).map((m) => m.type), ["wave"]);
  assert.equal(pest.got("wave").length, 1, "the room sees that one");
  block(me, PEST, false);
  assert.deepEqual(me.say({ type: "wave", toAddress: PEST }).map((m) => m.back), [true]);
});

test("an open 1v1 is not offered between you, and accepting it does nothing", () => {
  const [me, pest, third] = [join(ME), join(PEST), join(THIRD)];
  const sees = (s: FakeSocket, who: string): boolean | undefined =>
    s.sent.flatMap((m) => m.players ?? []).findLast((p: WireMsg) => p.address === who)?.challengeOpen;
  pest.say({ type: "setChallenge", active: true });
  assert.equal(sees(me, PEST), true);
  block(me, PEST);
  assert.equal(sees(me, PEST), undefined, "taken away at once");
  assert.equal(sees(third, PEST), true);
  assert.deepEqual(me.say({ type: "acceptChallenge", targetAddress: PEST }), []);
  pest.say({ type: "setChallenge", active: false });

  pest.sent = [];
  me.say({ type: "setChallenge", active: true });
  assert.equal(sees(pest, ME), undefined);
  assert.equal(sees(third, ME), true);
  assert.deepEqual(pest.say({ type: "acceptChallenge", targetAddress: ME }), []);
  // Who comes in later gets the same.
  pest.close();
  const back = join(PEST);
  const self = back.got("welcome")[0]!.others.find((p: WireMsg) => p.address === ME);
  assert.ok(self, "they still see you");
  assert.equal(self.challengeOpen, undefined);
  block(me, PEST, false);
  assert.equal(sees(back, ME), true);
});

test("a call for Mosquito Tag by them is not there for you, until the round starts", () => {
  const [me, pest, third] = [join(ME), join(PEST), join(THIRD)];
  const phase = (s: FakeSocket): string => s.got("mosquitoTag").at(-1)?.phase;
  block(me, PEST);
  me.sent = [];
  pest.say({ type: "mosquitoTag", action: "raise" });
  assert.equal(phase(third), "calling");
  assert.notEqual(phase(me), "calling");
  assert.deepEqual(me.say({ type: "mosquitoTag", action: "raise" }), [{ type: "error", code: "tag_call_taken" }]);
  third.say({ type: "mosquitoTag", action: "join" });
  pest.say({ type: "mosquitoTag", action: "start" });
  assert.equal(phase(me), phase(third), "a round concerns the whole room");

  // Yours is open to everybody: it is a game for the room.
  const [mine, theirs] = [join(ME, CHAMBER_ROOM_ID), join(PEST, CHAMBER_ROOM_ID)];
  mine.say({ type: "mosquitoTag", action: "raise" });
  assert.equal(phase(theirs), "calling");
});

// The other ways it can end are in communityGames.test.ts.
test("a community game: they ask, you never hear of it, and it runs out as always", () => {
  const ask = { type: "addonCall", seq: 1, fn: "invite.ask", args: { addonId: "tic-tac-toe", player: ME } };
  const run = (blocked: boolean): [string, WireMsg[]] => {
    const [me, pest] = [join(ME), join(PEST)];
    if (blocked) block(me, PEST);
    later(60_000);
    me.sent = [];
    const out = pest.say(ask);
    later(61_000);
    const theirs = pest.sent.filter((m) => m.type.startsWith("addon"));
    assert.equal(theirs.find((m) => m.type === "addonGone")?.why, "expired");
    const mine = me.sent.filter((m) => m.type.startsWith("addon") && m.type !== "addonRoom");
    assert.ok(out.some((m) => m.type === "addonResult" && m.ok), JSON.stringify(out));
    me.close();
    pest.close();
    return [timeless(theirs), mine];
  };
  const [ignored, seen] = run(false);
  const [blocked, nothing] = run(true);
  assert.ok(seen.length > 0);
  assert.deepEqual(nothing, []);
  assert.equal(blocked, ignored);
});

test("Go and the online list: like a player in a private room, both ways; in one room nobody jumps", async () => {
  const [me, pest] = [join(ME), join(PEST, CHAMBER_ROOM_ID)];
  const row = (s: FakeSocket, name: string): WireMsg => {
    later();
    const list = s.say({ type: "listOnlinePlayers" }).find((m) => m.type === "onlinePlayers")!.players;
    return list.find((p: WireMsg) => compact(p.address) === compact(name));
  };
  assert.equal(row(pest, ME).canJoin, true);
  block(me, PEST);
  const mine = row(pest, ME);
  assert.deepEqual([mine.roomName, mine.canJoin, mine.here], [null, false, false]);
  assert.deepEqual(row(me, PEST).canJoin, false);

  for (const [from, to] of [[pest, ME], [me, PEST]] as const) {
    later(5000);
    const was = from.room;
    from.say({ type: "joinPlayer", address: to });
    await settle();
    assert.deepEqual(from.got("joinRoomFailed").map((m) => m.reason), ["forbidden"]);
    assert.equal(from.room, was);
  }
  // A changed client sends Go in the same room: nobody is moved, with a block or without.
  pest.say({ type: "joinRoom", roomId: HUB_ROOM_ID });
  await settle();
  assert.equal(row(pest, ME).here, true);
  const answerHere = async (): Promise<WireMsg[]> => {
    later(5000);
    pest.sent = [];
    pest.say({ type: "joinPlayer", address: ME });
    await settle();
    return pest.sent.filter((m) => m.type !== "state" && m.type !== "stateDelta");
  };
  const blocked = await answerHere();
  assert.deepEqual(blocked, [{ type: "joinRoomFailed", roomId: "", reason: "same_room" }]);
  block(me, PEST, false);
  assert.deepEqual(await answerHere(), blocked);
});

test("guests: for their visit, in both directions, and never on disk", () => {
  const invite = createInvite({ hostWallet: ME, hostOriginRoomId: HUB_ROOM_ID, activity: "worldcup-match", templateId: "" });
  directInviteOnCreated(invite);
  const me = join(ME, invite.lobbyRoomId);
  assert.ok(claimInvite(invite.slug, "ab12").ok);
  const guest = join("guest:ab12", invite.lobbyRoomId);
  const [answer] = block(me, "guest:ab12");
  assert.equal(answer!.people[0].address, "GUEST:AB12");
  me.sent = [];
  chat(guest, "hi");
  assert.deepEqual(lines(me), []);
  // Another window, same visit.
  const again = join("guest:ab12", invite.lobbyRoomId);
  me.sent = [];
  chat(again, "hi");
  assert.deepEqual(lines(me), []);
  // A guest can block, too.
  assert.equal(block(again, ME)[0]!.people.length, 1);
  again.sent = [];
  chat(me, "hello");
  assert.deepEqual(lines(again), []);

  me.sent = [];
  again.close();
  assert.deepEqual(me.got("blockedPeople").at(-1)?.people, [], "gone with them");
  assert.deepEqual(block(me, "guest:ab12"), [{ type: "error", code: "block_failed" }]);
  const store = new PlayerBlocks(FILE);
  store.enter(ME);
  assert.deepEqual(store.people(ME), []);
});

test("admins can't be blocked, see everything, and have no list", () => {
  const [me, pest, admin] = [join(ME), join(PEST), join(ADMIN)];
  assert.deepEqual(admin.got("blockedPeople"), []);
  assert.deepEqual(block(me, ADMIN), [{ type: "error", code: "block_admin" }]);
  assert.deepEqual(block(admin, PEST), []);
  block(me, PEST);
  me.sent = [];
  admin.sent = [];
  chat(pest, "to all");
  assert.deepEqual(lines(admin), ["to all"]);
  chat(admin, "from an admin");
  assert.deepEqual(lines(me), ["from an admin"]);
  assert.equal(whisper(admin, ME, "hello")[0]!.type, "whisper");
  assert.equal(me.got("whisper").length, 1);
});

test("a list made before somebody became an admin does not shut them out", () => {
  const store = new PlayerBlocks(FILE);
  store.enter(ME);
  store.set(ME, ADMIN, true);
  const [me, admin] = [join(ME), join(ADMIN)];
  chat(admin, "hi");
  whisper(admin, ME, "hi");
  assert.deepEqual([lines(me), me.got("whisper").length], [["hi"], 1]);
  block(me, ADMIN, false);
});

test("200 people, and not one more", () => {
  const store = new PlayerBlocks(FILE);
  store.enter(ME);
  for (let i = 0; i < MAX_BLOCKED; i++) assert.equal(store.set(ME, wallet(`N${i}`), true, i), "ok");
  const me = join(ME);
  const pest = join(PEST);
  const people = me.got("blockedPeople")[0]!.people;
  assert.equal(people.length, 200);
  assert.equal(people[0].address, compact(wallet("N199")), "newest first");
  assert.deepEqual(block(me, PEST), [{ type: "error", code: "block_full" }]);
  chat(pest, "hi");
  assert.deepEqual(lines(me), ["hi"]);
  assert.equal(block(me, wallet("N5"), false)[0]!.people.length, 199);
  assert.equal(block(me, PEST)[0]!.people.length, 200);
});

test("odd messages from a changed client", () => {
  const me = join(ME);
  const failed = [{ type: "error", code: "block_failed" }];
  for (const address of [undefined, null, 5, {}, "", "NQ", ME, "guest:nobody", "System", "x".repeat(5000), "NQ07' OR 1=1 --"]) {
    assert.deepEqual(block(me, address as string), failed, String(address).slice(0, 20));
  }
  // Not here, or never seen: allowed, a wallet is a wallet. It says nothing about them.
  assert.deepEqual(block(me, wallet("NOBODY"))[0]!.people.length, 1);
  // Only a real yes blocks.
  later();
  assert.equal(me.say({ type: "blockPlayer", address: PEST, on: "yes" })[0]!.people.length, 1);
  // Twice is once.
  assert.equal(block(me, PEST)[0]!.people.length, 2);
  assert.equal(block(me, compact(PEST).toLowerCase())[0]!.people.length, 2);
  // Too fast.
  assert.deepEqual(me.say({ type: "blockPlayer", address: PEST, on: false }), failed);
});

test("switched off and on again while people are in: at once, and what was saved counts again", () => {
  const [me, pest] = [join(ME), join(PEST)];
  block(me, PEST);
  me.sent = [];
  setting(false);
  assert.deepEqual(me.got("blockedPeople"), [{ type: "blockedPeople", people: null }]);
  chat(pest, "one");
  assert.deepEqual(lines(me), ["one"]);
  setting(true);
  assert.equal(me.got("blockedPeople").at(-1)!.people.length, 1);
  me.sent = [];
  chat(pest, "two");
  assert.deepEqual(lines(me), []);
});

test("when it can't be saved, nothing changed and you are told; when it can't be read you still come in", () => {
  const me = join(ME);
  const pest = join(PEST);
  const set = mock.method(PlayerBlocks.prototype, "set", () => {
    throw new Error("disk full");
  });
  const quiet = mock.method(console, "error", () => {});
  assert.deepEqual(block(me, PEST), [{ type: "error", code: "block_failed" }]);
  set.mock.restore();
  chat(pest, "hi");
  assert.deepEqual(lines(me), ["hi"]);
  me.close();
  const enter = mock.method(PlayerBlocks.prototype, "enter", () => {
    throw new Error("broken");
  });
  const back = join(ME);
  enter.mock.restore();
  quiet.mock.restore();
  assert.equal(back.got("welcome").length, 1);
  assert.deepEqual(back.got("blockedPeople"), []);
});
