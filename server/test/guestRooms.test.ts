/** Guests in real rooms: kept in the Arcade, refused what takes an account, into a game and back, and let in by somebody. */
import "./openGuests.js";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import type { WebSocket } from "ws";
import { patchAdminRuntimeSettings } from "../src/adminRuntimeSettingsStore.js";
import { DATA_FOLDER } from "../src/dataFolder.js";
import { ARCADE_ROOM_ID, arcadePlan } from "../src/guests/arcadeRoom.js";
import type { HallMessage } from "../src/hall/wire.js";
import { CHAMBER_ROOM_ID } from "../src/roomLayouts.js";
import { addClient, connectedFeaturesChanged, countOnlineRealPlayers, guestCounts, listOnlineRealPlayers, placeOfGuest, startRoom, startRoomTick } from "../src/rooms.js";

test.after(() => void setTimeout(() => process.exit(), 100));

type Wire = { type: string; [k: string]: any };
type Kind = HallMessage["kind"];
const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

class Person extends EventEmitter {
  readyState = 1;
  sent: Wire[] = [];
  closed: [number, string] | null = null;
  constructor(readonly address: string, roomId: string, flags: object = {}) {
    super();
    addClient(roomId, this as unknown as WebSocket, address, undefined, flags);
  }
  send(data: string): void {
    this.sent.push(JSON.parse(data) as Wire);
  }
  close(code = 1000, why = ""): void {
    if (this.closed) return;
    this.closed = [code, why];
    this.readyState = 3;
    this.emit("close");
  }
  async say(msg: object, ms = 20): Promise<void> {
    this.emit("message", JSON.stringify(msg));
    await wait(ms);
  }
  last = (type: string): Wire | undefined => this.sent.findLast((m) => m.type === type);
  hall = <K extends Kind>(kind: K) => this.sent.findLast((m) => m.type === "hall" && m.kind === kind) as Extract<HallMessage, { kind: K }> | undefined;
  get room(): string {
    return String(this.last("welcome")!.roomId);
  }
  async until(what: () => unknown, ms = 12_000): Promise<void> {
    for (const end = Date.now() + ms; !what(); await wait(20)) assert.ok(Date.now() < end, "took too long");
  }
  /** What the server said to this message. */
  async answer(msg: object): Promise<string | undefined> {
    this.sent = this.sent.filter((m) => m.type !== "error");
    await this.say(msg);
    // They are told once a second at most.
    await wait(1000);
    return this.last("error")?.code;
  }
}
const guest = (n: number, room = ARCADE_ROOM_ID): Person =>
  new Person(`guest:arcade-${String(n).padStart(24, "0")}`, room, { guestId: `arcade-${String(n).padStart(24, "0")}`, guestDisplayName: `Swift Fox`, guestTerms: "test-terms", clientIp: `10.0.0.${n}` });
const member = (n: number, room = CHAMBER_ROOM_ID): Person => new Person(`NQ07 TESTGUESTS00000000000000000000${n}`, room);
const kept = (): string => fs.readdirSync(DATA_FOLDER, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".jsonl")).map((f) => fs.readFileSync(path.join(DATA_FOLDER, f), "utf8")).join("\n");

test("wherever a guest asks for, it is the Arcade", async () => {
  startRoomTick();
  const all = [ARCADE_ROOM_ID, CHAMBER_ROOM_ID, "hub", "commons", "abc123"].map((room, i) => guest(i + 1, room));
  assert.deepEqual(all.map((g) => g.room), all.map(() => ARCADE_ROOM_ID));
  const [g] = all as [Person];
  assert.equal(g.last("welcome")!.allowPlaceBlocks, false);
  assert.deepEqual(new Set(g.last("roomCatalog")?.rooms.map((r: Wire) => r.id) ?? []).size <= 1, true, "they are told about no other room");
  for (const roomId of [CHAMBER_ROOM_ID, "hub", "commons", "abc123", "arcade-9"]) await g.say({ type: "joinRoom", roomId });
  await g.say({ type: "returnToHub" });
  assert.equal(g.room, ARCADE_ROOM_ID);
  assert.equal(guestCounts().all, 5);
  assert.equal(guestCounts().fromIp("10.0.0.2"), 1);
  assert.deepEqual([countOnlineRealPlayers(), listOnlineRealPlayers().length], [0, 0], "guests are not players online");
  for (const p of all) p.close();
  assert.equal(guestCounts().all, 0);
});

test("an emoji and a wave, and for everything else an account", async () => {
  const [a, b] = [guest(1), guest(2)];
  assert.equal(await a.answer({ type: "chat", text: "🎉" }), undefined);
  assert.equal(b.last("chat")?.text, "🎉");
  b.sent = [];
  assert.equal(await a.answer({ type: "chat", text: "come to my website" }), "guest_sign_in");
  assert.equal(await a.answer({ type: "placeBlock", x: 1, z: 1 }), "guest_sign_in");
  assert.equal(await a.answer({ type: "createRoom", name: "Mine" }), "guest_sign_in");
  assert.equal(b.last("chat"), undefined);
  a.close();
  b.close();
});

test("the terms a guest agreed to are in the log of their visit", async () => {
  const g = guest(7);
  await wait(400);
  const line = kept().split("\n").find((l) => l.includes(g.address) && l.includes("session_start"));
  assert.equal(JSON.parse(line!).payload.terms, "test-terms");
  g.close();
});

test("into a banner alone and back; with others only when somebody with an account lets them", async () => {
  const [g, m] = [guest(3), member(1, ARCADE_ROOM_ID)];
  assert.equal(m.room, ARCADE_ROOM_ID, "everybody may visit");
  const enter = async (p: Person): Promise<void> => {
    const banner = p.last("welcome")!.billboards.find((b: Wire) => b.gameId === "hall:color-call");
    assert.ok(banner, "its banner is there");
    const front = banner.yawSteps === 0 ? { x: banner.anchorX + 1, z: banner.anchorZ + 1 } : { x: banner.anchorX + 1, z: banner.anchorZ - 1 };
    await p.say({ type: "moveTo", ...front, layer: 0 });
    // It is refused until they are there.
    for (let i = 0; i < 40 && !p.sent.some((m) => m.type === "addonLeap" && m.address === p.address); i++) await p.say({ type: "addonCall", seq: i + 1, fn: "banner.enter", args: { banner: banner.id } }, 250);
    await p.until(() => p.hall("lobby")?.lobby);
  };
  await enter(m);
  await m.say({ type: "hall", op: "play", game: "color-call", mode: "together" });
  await enter(g);
  assert.deepEqual([g.hall("lobby")!.lobby!.invites, g.hall("lobby")!.lobby!.guests], [[], undefined]);
  assert.equal(m.hall("lobby")!.lobby!.guests, true);
  await g.say({ type: "hall", op: "play", game: "color-call", mode: "together" });
  assert.equal(g.hall("note")!.note, "signIn");
  await m.say({ type: "hall", op: "guests", on: true });
  await g.until(() => g.hall("lobby")!.lobby!.invites.length);
  await g.say({ type: "hall", op: "join", id: g.hall("lobby")!.lobby!.invites[0]!.id });
  await m.until(() => m.hall("lobby")!.lobby!.invites[0]?.players.length === 2);
  await m.say({ type: "hall", op: "start" });
  await g.until(() => g.hall("run")?.run?.mode === "together");
  await g.say({ type: "hall", op: "leave" });
  await g.until(() => g.room === ARCADE_ROOM_ID);
  g.close();
  m.close();
});

test("with a hundred people in it the next Arcade opens", async () => {
  const all = Array.from({ length: 103 }, (_, i) => guest(100 + i, CHAMBER_ROOM_ID));
  assert.equal(all.filter((g) => g.room === ARCADE_ROOM_ID).length, 100);
  assert.equal(all.filter((g) => g.room === "arcade-2").length, 3);
  const spots = new Set(all.map((g) => `${g.last("welcome")!.self.x},${g.last("welcome")!.self.z}`));
  assert.ok(spots.size > 5, "not all on one tile");
  for (const g of all) g.close();
});

test("a game that closes takes its banner away, and closing the Arcade ends the visit", async () => {
  const [g, m] = [guest(4), member(2, ARCADE_ROOM_ID)];
  assert.deepEqual(arcadePlan().banners.map((b) => b.gameId).sort(), ["big-bounce", "hall:color-call", "hall:crossfire", "hush"]);
  patchAdminRuntimeSettings({ "hall:crossfire": "off" });
  connectedFeaturesChanged();
  assert.equal(arcadePlan().banners.length, 3);
  patchAdminRuntimeSettings({ guestMode: "off" });
  connectedFeaturesChanged();
  await wait(50);
  assert.deepEqual(g.closed, [4012, "guests_closed"]);
  assert.deepEqual([m.closed, m.room === ARCADE_ROOM_ID], [null, false]);
  m.close();
});

test("whoever signs in goes on where they stood as a guest, and only in the Arcade", async () => {
  startRoomTick();
  const g = guest(71);
  const from = placeOfGuest(g.address).spawn!;
  await g.say({ type: "moveTo", x: from.x, z: from.z + 2, layer: 0 });
  await g.until(() => placeOfGuest(g.address).spawn!.z >= from.z + 1.9);
  const there = placeOfGuest(g.address);
  assert.equal(there.roomId, ARCADE_ROOM_ID);
  g.close();
  assert.deepEqual(placeOfGuest(g.address), there, "also when the guest is gone first");
  const m = member(72);
  await m.say({ type: "moveTo", x: 2, z: 2, layer: 0 });
  assert.deepEqual(placeOfGuest(m.address), { roomId: ARCADE_ROOM_ID }, "it does not tell where members are");
  m.close();
  assert.deepEqual(placeOfGuest(`guest:arcade-${"f".repeat(24)}`), { roomId: ARCADE_ROOM_ID }, "nobody known: a place like anybody's");
});

test("an account begins where it chose to on the login card, but not out of a game that goes on", () => {
  const who = "NQ07 TESTGUESTS0000000000000000000081";
  patchAdminRuntimeSettings({ guestMode: "on" });
  assert.equal(startRoom("arcade", CHAMBER_ROOM_ID, who), ARCADE_ROOM_ID);
  assert.equal(startRoom("arcade", ARCADE_ROOM_ID, who), null, "they are there already, on the tile where they were");
  assert.notEqual(startRoom("hub", ARCADE_ROOM_ID, who), null);
  assert.deepEqual([startRoom("hub", "abc123", who), startRoom(null, ARCADE_ROOM_ID, who), startRoom("moon", CHAMBER_ROOM_ID, who)], [null, null, null]);
  assert.equal(startRoom("arcade", "xp-1", who), null);
  patchAdminRuntimeSettings({ guestMode: "off" });
  assert.equal(startRoom("arcade", CHAMBER_ROOM_ID, who), null, "it is closed");
  patchAdminRuntimeSettings({ guestMode: "on" });
});
