/** Recording what each kind of room has of its own: the Wilds, a match, the Shaper. */
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { after, before } from "node:test";
import type { WebSocket } from "ws";
import { deedWords } from "../../analytics-service/src/replay/deedWords.js";
import { getRecordedSegment } from "../../analytics-service/src/replay/recording.js";
import { patchAdminRuntimeSettings } from "../src/adminRuntimeSettingsStore.js";
import { COSMETIC_GALLERY_ROOM_ID } from "../src/cosmeticGallery.js";
import { deedOf, roomDeedsOf, wildsKill } from "../src/replay/deeds.js";
import { refusalOf } from "../src/replay/refusals.js";
import { RoomRecorder } from "../src/replay/roomRecorder.js";
import { nameRooms } from "../src/replay/routeTools.js";
import { Unnamed, worldOnly } from "../src/replay/scrub.js";
import { WildsTold } from "../src/replay/wildsTold.js";
import { addClient, roomRecorder } from "../src/rooms.js";
import { atelierFloorColors } from "../src/shaperAtelier.js";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "replay-rooms-"));
const T0 = Date.parse("2026-03-01T10:00:00Z");
const A = "NQ11 AAAA AAAA AAAA AAAA AAAA AAAA AAAA AAAA";
const B = "NQ22 BBBB BBBB BBBB BBBB BBBB BBBB BBBB BBBB";
const compact = (w: string): string => w.replace(/ /g, "");

before(() => {
  process.env.EVENT_LOG_DIR = dir;
  process.env.ADMIN_RUNTIME_SETTINGS_FILE = path.join(dir, "settings.json");
});
// The rooms module keeps timers running.
after(() => {
  fs.rmSync(dir, { recursive: true, force: true });
  setTimeout(() => process.exit(), 100);
});

test("a recording begins with what the room has of its own, and goes on from there", async () => {
  const matchState = { type: "matchState", aAddress: compact(A), bAddress: compact(B), scoreA: 0, scoreB: 0, phase: "regulation", remainingMs: 9000 };
  let now = T0;
  const recorder = new RoomRecorder({
    enabled: () => true,
    occupied: () => ["pitch"],
    keyframe: () => ({ layout: { roomId: "pitch" }, players: [], moveOrders: [], also: [matchState] }),
    now: () => now,
  });
  recorder.occupancyChanged("pitch", true);
  now += 1000;
  recorder.message("pitch", { type: "matchGoal", scoreA: 1, scoreB: 0 } as never);
  recorder.message("pitch", { type: "somethingNobodyPlaysBack", secret: 1 } as never);
  now += 1000;
  recorder.occupancyChanged("pitch", false);
  await recorder.closeAll();
  const seg = (await getRecordedSegment("pitch", T0 + 500))!;
  assert.deepEqual(seg.shown.map(([t, m]) => [t - T0, m.type]), [[0, "matchState"], [1000, "matchGoal"]]);
  assert.doesNotMatch(JSON.stringify(seg), /secret/);
});

test("the Shaper is recorded with its floor, its door and what is on show", async () => {
  process.env.SHAPER_ENABLED = "1";
  patchAdminRuntimeSettings({ roomRecordingEnabled: true, shaperMode: "on" });
  const socket = Object.assign(new EventEmitter(), { readyState: 1, send: () => {}, close: () => {} });
  addClient(COSMETIC_GALLERY_ROOM_ID, socket as unknown as WebSocket, A);
  // Building the room takes a while on a busy computer.
  const at = Date.now();
  assert.ok(roomRecorder.isRecording(COSMETIC_GALLERY_ROOM_ID));
  await new Promise((r) => setTimeout(r, 50));
  socket.emit("close");
  await roomRecorder.closeAll();
  const seg = (await getRecordedSegment(COSMETIC_GALLERY_ROOM_ID, at + 20))!;
  const { baseFloorColorTiles, doors } = seg.layout as unknown as { baseFloorColorTiles: unknown[]; doors: unknown[] };
  assert.equal(baseFloorColorTiles.length, atelierFloorColors().length);
  assert.ok(doors.length > 0);
  assert.ok(seg.shown.some(([, m]) => m.type === "cosmeticGallery"));
  assert.deepEqual(nameRooms({}, [COSMETIC_GALLERY_ROOM_ID]), { [COSMETIC_GALLERY_ROOM_ID]: "The Shaper" });
});

const self = (more: object = {}) => ({
  type: "wildsSelf",
  self: { hp: 80, maxHp: 100, inv: { wood: 7 }, engage: { kind: "node", id: "n1" }, action: { verb: "chop", durationMs: 1000, elapsedMs: 0 }, run: { level: 2, offer: null, xp: 5 }, travel: {}, ...more },
}) as never;

test("what the Wilds tell one player is kept without their bag, and only when something changed", () => {
  const told = new WildsTold();
  assert.deepEqual(told.take(A, self(), T0), {
    type: "wildsSelf",
    address: A,
    self: { hp: 80, maxHp: 100, engage: { kind: "node", id: "n1" }, action: { verb: "chop", durationMs: 1000, elapsedMs: 0 }, level: 2 },
  });
  // The same round of chopping, half a second later and with a little health back.
  assert.equal(told.take(A, self({ hp: 82, action: { verb: "chop", durationMs: 1000, elapsedMs: 500 } }), T0 + 500), null);
  assert.equal((told.take(A, self({ hp: 60 }), T0 + 600)!.self as { hp: number }).hp, 60);
  const waiting = told.take(A, self({ hp: 60, run: { level: 2, offer: ["frost"], xp: 5 } }), T0 + 700)!;
  assert.equal((waiting.self as { offer?: true }).offer, true);
  assert.doesNotMatch(JSON.stringify(waiting), /frost|wood/);
  assert.deepEqual(told.take(A, { type: "wildsGates", gates: [{ id: "g1", unlocked: true }, { id: "g2", unlocked: false }] } as never, T0), { type: "wildsGates", address: A, open: ["g1"] });
  assert.equal(told.take(A, { type: "wildsPing", t: 1, rttMs: 20 } as never, T0), null);
});

test("what players did is read from what they are told", () => {
  const say = (d: { kind: string; payload: Record<string, unknown> } | null | undefined): string | undefined => d ? deedWords(d.kind, d.payload)?.text : undefined;
  assert.equal(say(deedOf({ type: "wildsGain", items: { wood: 3, gel: 1, stone: 0 }, x: 1.2, z: 2 } as never, A)), "Got 3 wood, 1 slime gel");
  assert.equal(deedOf({ type: "wildsGain", items: {}, x: 1, z: 2 } as never, A), null);
  assert.equal(say(deedOf({ type: "wildsDeath", lost: {}, x: 1, z: 2, blow: { kind: "imp" } } as never, A)), "Was knocked out by an ember imp");
  assert.equal(say(deedOf({ type: "achievementUnlocked", achievementId: "x", title: "Let it snow" } as never, A)), "Got the achievement “Let it snow”");
  assert.equal(deedOf({ type: "chat", text: "hi" } as never, A), null);
  const over = roomDeedsOf({ type: "matchEnded", aAddress: compact(A), bAddress: compact(B), scoreA: 2, scoreB: 1, outcome: { result: "win", winner: "a", reason: "opponent_left" } } as never);
  assert.deepEqual(over.map((d) => [d.address, say(d)]), [
    [compact(A), "Won a soccer match 2 : 1, the other player left"],
    [compact(B), "Lost a soccer match 1 : 2, left early"],
  ]);
  assert.equal(say(roomDeedsOf({ type: "cosmeticDeployed", by: A, presetId: "usable-shaper-disco", x: 1, z: 1 } as never)[0]), "Used disco");
  assert.equal(say(wildsKill(A, { enemy: "slime", shared: true })), "Beat a green slime together with others");
  assert.equal(deedWords("constructor", {}), null);
  const hall = (kind: string, more: object): string | undefined => deedWords(kind, { game: "color-call", ...more })?.text;
  assert.equal(hall("hall_banner", {}), "Jumped into the banner of color call");
  assert.equal(hall("hall_line", {}), "Got in line for a game of color call");
  assert.equal(hall("hall_invite", {}), "Invited others to a game of color call");
  assert.equal(hall("hall_join", { waiting: 2 }), "Joined a game of color call");
  assert.equal(hall("hall_start", { mode: "alone", players: 1 }), "Began a game of color call alone");
  assert.equal(hall("hall_start", { mode: "together", players: 5 }), "Began a game of color call with 4 more");
  assert.equal(hall("hall_end", { mode: "alone", place: 1, points: 283 }), "Finished a game of color call with 283 points");
  assert.equal(hall("hall_end", { mode: "together", place: 1, points: 386 }), "Won a game of color call with 386 points");
  assert.equal(hall("hall_end", { mode: "together", place: 3, points: 145 }), "Came in place 3 in a game of color call with 145 points");
  assert.equal(hall("hall_end", { mode: "together", place: 5, points: 0, left: true }), "Left a game of color call with 0 points");
});

test("a warning on the screen is the game saying no, good news is not", () => {
  assert.deepEqual(refusalOf({ type: "wildsNotice", text: "Can't reach that", key: "cantReach", tone: "warn" } as never), { what: "Wilds", why: "Can't reach that" });
  assert.deepEqual(refusalOf({ type: "landNotice", key: "tooMuchLand", tone: "warn" } as never), { what: "land", why: "tooMuchLand" });
  assert.equal(refusalOf({ type: "wildsNotice", text: "Summit conquered", tone: "info" } as never), null);
});

test("nobody can be found in an old recording or in a Moment they did not agree to", () => {
  const hit = JSON.stringify([T0, { type: "wildsHit", target: "player", address: A, by: "slime", hp: 5 }]);
  assert.equal(worldOnly(hit, false), null);
  const first = JSON.stringify({ v: 1, roomId: "r", t: T0, layout: { roomId: "r" }, players: [{ address: A, displayName: "Mira" }], moveOrders: [], also: [{ type: "wildsSelf", address: A, self: {} }] });
  assert.doesNotMatch(worldOnly(first, true)!, /NQ11|Mira|also/);

  const mannequin = "NQ07ATELDISCOXXX40000000000000000000";
  const unnamed = new Unnamed((address) => address === B);
  const start = JSON.stringify({
    v: 1, roomId: "r", t: T0, layout: { roomId: "r" }, players: [{ address: A, displayName: "Mira" }, { address: B, displayName: "Bob" }], moveOrders: [],
    also: [{ type: "matchState", aAddress: compact(A), bAddress: B }, { type: "cosmeticGallery", cosmeticGallery: { showcases: [{ fakeAddress: mannequin, label: "Disco" }] } }],
  });
  const out = JSON.parse(unnamed.line(start)!) as { players: { address: string }[]; also: [{ aAddress: string; bAddress: string }, unknown] };
  assert.doesNotMatch(JSON.stringify(out), /NQ11|Mira/);
  // The same player, however the wallet is written.
  assert.equal(out.also[0].aAddress, out.players[0]!.address);
  assert.equal(out.also[0].bAddress, B);
  assert.match(JSON.stringify(out.also[1]), new RegExp(mannequin));
  assert.equal(unnamed.line(JSON.stringify([T0, { type: "somethingNew", address: A }])), null);
  // A game in the Experience Hall stays, with everybody in it as somebody else.
  const game = unnamed.line(JSON.stringify([T0, { type: "hallRun", run: { game: "color-call", players: [{ address: A, name: "", points: 140 }, { address: B, name: "", points: 0 }] } }]))!;
  assert.doesNotMatch(game, /NQ11/);
  assert.deepEqual((JSON.parse(game) as [number, { run: { players: object[] } }])[1].run.players, [{ address: out.players[0]!.address, name: "", points: 140 }, { address: B, name: "", points: 0 }]);

  // The news of it, too. Some of it is under the wallet of a player.
  const news = unnamed.line(JSON.stringify([T0, { type: "hallNews", n: 2, news: { run: { view: { lost: { [A]: [[3]], [B]: { "~": [1, 9] } }, back: [[A, B]] } }, own: [[{ a: A, view: { me: 1 } }]] } }]))!;
  const { address: other } = out.players[0]!;
  assert.deepEqual((JSON.parse(news) as [number, { news: unknown }])[1].news, { run: { view: { lost: { [other]: [[3]], [B]: { "~": [1, 9] } }, back: [[other, B]] } }, own: [[{ a: other, view: { me: 1 } }]] });
  assert.deepEqual(JSON.parse(unnamed.line(JSON.stringify([T0, { type: "hallCheer", cheer: 1, address: A }]))!), [T0, { type: "hallCheer", cheer: 1, address: other }]);
  assert.equal(worldOnly(JSON.stringify([T0, { type: "hallNews", n: 2, news: {} }]), false), null);

  // The rest of a block says nothing about anybody, but a die says who rolled it.
  const roll = { address: A, displayName: "Mira", leftMs: 6000, from: { x: 0, z: 0, ms: 1000 } };
  const rolled = JSON.stringify([T0, { type: "obstaclesDelta", roomId: "r", add: [{ x: 2, z: 0, die: { face: 5, roll } }], remove: ["0,0,0"] }]);
  for (const line of [worldOnly(rolled, false)!, unnamed.line(rolled)!]) {
    assert.doesNotMatch(line, /NQ11|Mira/);
    assert.match(line, /"face":5/);
  }

  // In the world of a game names are beside wallets, too.
  const guest = { ref: "p1", address: A, displayName: "Mira", here: true, points: 12 };
  const hall = JSON.stringify([T0, { type: "addonHall", hall: "h1", addonId: "hush", version: "1.0.0", people: [guest, { ...guest, ref: "p2", address: B, displayName: "Bob" }], marks: [{ address: A, displayName: "Mira", points: 40, ever: true }], game: { now: 5, depth: 2 } }]);
  assert.equal(worldOnly(hall, false), null, "only the world is kept that long");
  const kept = unnamed.line(hall)!;
  assert.doesNotMatch(kept, /NQ11|Mira/);
  assert.match(kept, /Bob/);
  assert.match(kept, /"depth":2/);
  assert.doesNotMatch(unnamed.line(JSON.stringify([T0, { type: "addonHallNews", hall: "h1", people: [guest] }]))!, /NQ11|Mira/);
});
