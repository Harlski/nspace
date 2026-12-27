import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { after, before } from "node:test";
import { gunzipSync, gzipSync } from "node:zlib";
import { getMomentIdeas } from "../../analytics-service/src/replay/momentIdeas.js";
import { getRecordedSegment } from "../../analytics-service/src/replay/recording.js";
import { playerChoices, setPlayerChoices, walletsWithoutAi } from "../src/playerChoices.js";
import { changeMoment, dropMoment, getMoment, listMoments, saveMoment, unnameMoments } from "../src/replay/moments.js";
import { segmentFileName, utcDay } from "../src/replay/recordingFiles.js";
import { runRetention } from "../src/replay/retention.js";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "moments-"));
const DAY = 86_400_000;
const T0 = Date.parse("2026-03-01T10:00:00Z");
const MIRA = `NQ11${"A".repeat(32)}`;
const BOB = `NQ22${"B".repeat(32)}`;
const GUEST = "guest:abc";
const mayShow = (a: string): boolean => playerChoices(a).inVideos;

before(() => {
  process.env.EVENT_LOG_DIR = dir;
  process.env.PLAYER_CHOICES_STORE_FILE = path.join(dir, "choices.json");
  process.env.REPLAY_MOMENTS_STORE_FILE = path.join(dir, "moments.json");
});
after(() => fs.rmSync(dir, { recursive: true, force: true }));

const walk = (address: string, x: number, z: number, startAtMs: number) => ({
  type: "moveOrder", address, startX: 0, startZ: 0, startAtMs, speed: 5, path: [{ x, z, layer: 0 }],
});

function recording(t0: number): unknown[] {
  const player = (address: string, displayName: string) => ({ address, displayName, x: 0, y: 0, z: 0 });
  return [
    {
      v: 1, roomId: "hub", t: t0,
      layout: { roomId: "hub", obstacles: [{ x: 1, z: 1, y: 0, createdBy: MIRA, ownerName: "Mira2001", text: "Welcome" }] },
      players: [player(MIRA, "Mira2001"), player(BOB, "BobTheOak"), player(GUEST, "Guest 12")], moveOrders: [],
    },
    [t0 + 5_000, { type: "chat", from: "Mira2001", fromAddress: MIRA, text: "long before" }],
    [t0 + 60_000, walk(MIRA, 4, 0, t0 + 60_000)],
    [t0 + 60_100, walk(BOB, 4, 1, t0 + 60_100)],
    [t0 + 61_000, { type: "obstaclesDelta", add: [{ x: 4, z: 0, y: 0, claimable: true, active: false, claimedBy: MIRA }], remove: [] }],
    [t0 + 62_000, { type: "chat", from: "BobTheOak", fromAddress: BOB, text: "well done mira 2001, and Guest 12" }],
    [t0 + 63_000, { type: "chat", from: "Mira2001", fromAddress: MIRA, text: "my secret is safe" }],
    [t0 + 64_000, { type: "goalScored", roomId: "hub", goalId: "g", scorerAddress: MIRA, scorerName: "Mira2001", country: null, topCountries: [] }],
    [t0 + 64_500, { type: "addonShow", roomId: "hub", text: "Mira2001 wins" }],
    [t0 + 64_600, { type: "somethingNew", roomId: "hub", about: "Mira2001" }],
    [t0 + 600_000, { type: "chat", from: "BobTheOak", fromAddress: BOB, text: "long after" }],
    [t0 + 601_000, { type: "end" }],
  ];
}

function put(t0: number): string {
  const file = path.join(dir, "recordings", utcDay(t0), segmentFileName({ roomId: "hub", start: t0, end: t0 + 601_000 }));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, gzipSync(recording(t0).map((l) => `${JSON.stringify(l)}\n`).join("")));
  return file;
}
const text = (folder: string): string =>
  fs.readdirSync(folder).map((n) => gunzipSync(fs.readFileSync(path.join(folder, n))).toString("utf8")).join("\n");
const nobody = /NQ11|NQ22|guest:abc|mira|bobtheoak|Guest 12|secret/i;

test("players choose about their name, and guests are never handed on", () => {
  assert.deepEqual(playerChoices(BOB), { noAi: false, inVideos: false });
  assert.deepEqual(setPlayerChoices(BOB, { inVideos: true }), { noAi: false, inVideos: true });
  setPlayerChoices(`${MIRA.slice(0, 4)} ${MIRA.slice(4).toLowerCase()}`, { noAi: true });
  assert.deepEqual(playerChoices(MIRA), { noAi: true, inVideos: false });
  assert.deepEqual(walletsWithoutAi(), [MIRA]);
  assert.deepEqual(setPlayerChoices(GUEST, { noAi: false, inVideos: true }), { noAi: true, inVideos: false });
  setPlayerChoices(MIRA, { noAi: false });
  assert.deepEqual(walletsWithoutAi(), []);
});

test("a Moment keeps its part of the recording", async () => {
  put(T0);
  const [t0, t1] = [T0 + 59_000, T0 + 66_000];
  const save = (raw: object) => saveMoment("admin", { roomId: "hub", title: "A race", t0, t1, ...raw }, () => "Commons");
  for (const bad of [{ title: " " }, { t1: t0 }, { t1: t0 + 11 * 60_000 }, { roomId: "" }]) assert.equal(await save(bad), null);
  const m = (await save({ player: MIRA, view: { x: 1, z: 2, yaw: 0.5, tilt: 0.6, size: 12, more: 1 }, sessionId: "../x" }))!;
  assert.deepEqual([m.recorded, m.roomName, m.view, m.sessionId], [true, "Commons", { x: 1, z: 2, yaw: 0.5, tilt: 0.6, size: 12 }, undefined]);
  const kept = text(path.join(dir, "moments", m.id));
  assert.match(kept, /my secret is safe/);
  assert.doesNotMatch(kept, /long before|long after/);

  fs.rmSync(path.join(dir, "recordings"), { recursive: true });
  const seg = (await getRecordedSegment("hub", T0 + 62_000, m.id))!;
  assert.equal(seg.tracks.find((p) => p.address === MIRA)!.walks.length, 1);
  assert.equal(await getRecordedSegment("hub", T0 + 62_000), null);

  assert.equal(changeMoment(m.id, { title: "", note: "nice" })!.title, "A race");
  assert.equal(getMoment(m.id)!.note, "nice");
  assert.equal((await save({ roomId: "elsewhere" }))!.recorded, false);
});

test("old Moments lose everybody who did not agree", async () => {
  const m = listMoments()[0]!;
  assert.equal(await unnameMoments(m.t1, mayShow), 0);
  assert.equal(await unnameMoments(m.t1 + 1, mayShow), 2);
  const kept = text(path.join(dir, "moments", m.id));
  assert.doesNotMatch(kept, /NQ11|guest:abc|mira|Guest 12|secret|somethingNew/i);
  assert.match(kept, /BobTheOak/);
  assert.match(kept, /well done somebody, and somebody/);
  assert.equal(getMoment(m.id)!.player, undefined);
  const seg = (await getRecordedSegment("hub", T0 + 62_000, m.id))!;
  assert.deepEqual(seg.tracks.map((p) => p.look.displayName).sort(), ["BobTheOak", "Player 1", "Player 2"]);
  assert.equal(seg.tracks.find((p) => p.look.displayName === "Player 1")!.walks.length, 1);
  assert.equal(await unnameMoments(m.t1 + 1, mayShow), 0, "only once");

  await dropMoment(m.id);
  assert.equal(getMoment(m.id), null);
  assert.equal(fs.existsSync(path.join(dir, "moments", m.id)), false);
  await dropMoment("../recordings");
});

test("after 90 days only the world is left, after 30 days no traces", async () => {
  const now = T0 + 100 * DAY;
  const [old, young] = [put(T0), put(now - 89 * DAY)];
  const trace = (t: number): string => path.join(dir, "trace", `trace-${utcDay(t)}.jsonl`);
  fs.mkdirSync(path.join(dir, "trace"));
  for (const t of [now - 31 * DAY, now - 29 * DAY]) fs.writeFileSync(trace(t), "{}\n");
  assert.deepEqual(await runRetention(mayShow, now), { traces: 1, recordings: 1, moments: 0 });
  assert.deepEqual([old, young, trace(now - 31 * DAY), trace(now - 29 * DAY)].map((f) => fs.existsSync(f)), [false, true, false, true]);
  const history = text(path.join(dir, "history", utcDay(T0)));
  assert.doesNotMatch(history, nobody);
  assert.match(history, /Welcome/);
  assert.match(history, /"obstaclesDelta","add":\[\{"x":4/);
  assert.deepEqual(await runRetention(mayShow, now), { traces: 0, recordings: 0, moments: 0 });
});

test("a race for a block is worth a look", async () => {
  const day = utcDay(T0);
  put(T0);
  const { ideas, recordings } = await getMomentIdeas(day, day);
  assert.equal(recordings, 1);
  assert.deepEqual(ideas.map((i) => [i.kind, i.roomId, i.n, i.address]), [["race", "hub", 2, MIRA], ["goal", "hub", 1, undefined]]);
});
