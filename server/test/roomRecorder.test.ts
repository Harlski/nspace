import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { after, before } from "node:test";
import type { WebSocket } from "ws";
import { getRecordedSegment, listCoverage } from "../../analytics-service/src/replay/recording.js";
import { getTrace } from "../../analytics-service/src/replay/trace.js";
import { patchAdminRuntimeSettings } from "../src/adminRuntimeSettingsStore.js";
import { readTraceBatch, TraceWriter } from "../src/replay/playTrace.js";
import { noteRefusal, refusalOf } from "../src/replay/refusals.js";
import { RoomRecorder } from "../src/replay/roomRecorder.js";
import { CHAMBER_ROOM_ID } from "../src/roomLayouts.js";
import { addClient, roomRecorder, traceWriter } from "../src/rooms.js";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "room-recorder-"));
const T0 = Date.parse("2026-03-01T10:00:00Z");
const A = "NQ11 AAAA";
const B = "NQ22 BBBB";

before(() => {
  process.env.EVENT_LOG_DIR = dir;
  process.env.ADMIN_RUNTIME_SETTINGS_FILE = path.join(dir, "settings.json");
});
// The rooms module keeps timers running.
after(() => {
  fs.rmSync(dir, { recursive: true, force: true });
  setTimeout(() => process.exit(), 100);
});

function fake(roomId: string, more: { maxWaitingBytes?: number } = {}) {
  const state = { now: T0, on: true, obstacles: [] as unknown[] };
  const recorder = new RoomRecorder({
    enabled: () => state.on,
    occupied: () => [roomId],
    keyframe: () => ({
      layout: { roomId, obstacles: state.obstacles },
      players: [{ address: A, displayName: "A", recentAliases: ["old name"], x: 0, y: 0, z: 0 }],
      moveOrders: [],
    }),
    now: () => state.now,
    ...more,
  });
  return { recorder, state };
}

const walk = (address: string, x: number, startAtMs: number) => ({
  type: "moveOrder", address, startX: 0, startZ: 0, startAtMs, speed: 5, path: [{ x, z: 0, layer: 0 }],
});

test("a recorded room can be looked back on", async () => {
  const { recorder, state } = fake("quiet room/1");
  recorder.occupancyChanged("quiet room/1", true);
  state.now = T0 + 1000;
  recorder.message("quiet room/1", { type: "playerJoined", player: { address: B, displayName: "B", x: 3, y: 0, z: 3 } } as never);
  recorder.message("quiet room/1", walk(A, 10, state.now));
  recorder.message("quiet room/1", walk(A, 10, state.now)); // told twice
  state.now = T0 + 2000;
  recorder.message("quiet room/1", { type: "moveAbort", address: A, x: 5, y: 0, z: 0 } as never);
  recorder.message("quiet room/1", { type: "chat", from: "B", fromAddress: B, text: "hi" } as never);
  recorder.message("quiet room/1", { type: "obstaclesDelta", add: [{ x: 6, z: 0, y: 0, claimable: true, active: false, claimedBy: A }], remove: [] } as never);
  recorder.message("quiet room/1", { type: "onlineCount", count: 5 } as never);
  recorder.message("another room", { type: "chat", text: "not recorded" } as never);
  state.now = T0 + 3000;
  recorder.message("quiet room/1", { type: "playerLeft", address: B } as never);
  state.now = T0 + 9000;
  recorder.occupancyChanged("quiet room/1", false);
  await recorder.closeAll();
  assert.equal(recorder.getStats().waitingBytes, 0);
  assert.equal(recorder.getStats().lastError, null);

  assert.deepEqual(await listCoverage(T0, T0 + 9000), [{ roomId: "quiet room/1", t0: T0, t1: T0 + 9000 }]);
  const seg = (await getRecordedSegment("quiet room/1", T0 + 4000))!;
  assert.deepEqual([seg.t0, seg.t1], [T0, T0 + 9000]);
  assert.doesNotMatch(JSON.stringify(seg), /old name|not recorded|onlineCount/);
  const [a, b] = [A, B].map((x) => seg.tracks.find((p) => p.address === x)!);
  // The walk was cut short after a second, at five tiles.
  assert.deepEqual(a!.walks.map((w) => [w.t0 - T0, w.t1 - T0, w.pts.slice(-3), w.cut]), [[1000, 2000, [5, 0, 0], true]]);
  assert.deepEqual(a!.marks.map((m) => [m.k, m.x, m.z]), [["mine", 6, 0]]);
  assert.deepEqual(b!.parts.map((p) => [p.t0 - T0, p.t1 - T0, p.x, p.z]), [[1000, 3000, 3, 3]]);
  assert.deepEqual(b!.marks.map((m) => m.text), ["hi"]);
  assert.equal(seg.world.length, 1);
  assert.equal(await getRecordedSegment("quiet room/1", T0 + 60_000), null);
});

test("when the disk cannot keep up, lines are dropped, the gap is kept and the room is said again", async () => {
  const { recorder, state } = fake("busy", { maxWaitingBytes: 2000 });
  recorder.occupancyChanged("busy", true);
  for (let i = 0; i < 100; i++) {
    state.now += 100;
    recorder.message("busy", { type: "chat", from: "A", fromAddress: A, text: `line ${i} ${"x".repeat(40)}` } as never);
  }
  const { dropped } = recorder.getStats();
  assert.ok(dropped > 50, `${dropped} dropped`);
  assert.ok(recorder.getStats().waitingBytes < 2500);
  // The disk catches up.
  (recorder as unknown as { tick(): void }).tick();
  await new Promise((r) => setTimeout(r, 200));
  state.now += 100;
  state.obstacles = [{ x: 1, z: 1 }];
  recorder.message("busy", { type: "chat", from: "A", fromAddress: A, text: "back" } as never);
  await recorder.closeAll();
  const seg = (await getRecordedSegment("busy", T0))!;
  assert.equal(seg.gaps.length, 1);
  assert.equal(seg.gaps[0]![1], state.now);
  assert.deepEqual(seg.world.map(([, m]) => m.type), ["keyframe"]);
  assert.equal(seg.tracks[0]!.marks.at(-1)!.text, "back");
});

test("a recording that was cut off still plays up to there", async () => {
  const { recorder, state } = fake("cut");
  recorder.occupancyChanged("cut", true);
  state.now += 1000;
  recorder.message("cut", { type: "chat", from: "A", fromAddress: A, text: "last words" } as never);
  (recorder as unknown as { tick(): void }).tick();
  await new Promise((r) => setTimeout(r, 100));
  const day = path.join(dir, "recordings", "2026-03-01");
  const file = path.join(day, fs.readdirSync(day).find((f) => f.startsWith("cut~"))!);
  // The machine stopped halfway through writing the next piece.
  fs.appendFileSync(file, fs.readFileSync(file).subarray(0, 30));
  fs.utimesSync(file, new Date(), new Date(T0 + 5000));
  const seg = (await getRecordedSegment("cut", T0 + 500))!;
  assert.equal(seg.tracks[0]!.marks[0]!.text, "last words");
});

test("some rooms are kept whatever the switch says", async () => {
  let all = true;
  const recorder = new RoomRecorder({
    enabled: (roomId) => all || roomId === "xp-1",
    occupied: () => ["street", "xp-1"],
    keyframe: (roomId) => ({ layout: { roomId }, players: [], moveOrders: [] }),
    now: () => T0,
  });
  const tick = (): void => (recorder as unknown as { tick(): void }).tick();
  const which = (): boolean[] => ["street", "xp-1"].map((r) => recorder.isRecording(r));
  for (const r of ["street", "xp-1"]) recorder.occupancyChanged(r, true);
  assert.deepEqual(which(), [true, true]);
  all = false;
  tick();
  assert.deepEqual(which(), [false, true], "the others stop when it is switched off");
  recorder.occupancyChanged("street", true);
  assert.deepEqual(which(), [false, true]);
  all = true;
  tick();
  assert.deepEqual(which(), [true, true]);
  await recorder.closeAll();
});

test("switched off, nothing is written", async () => {
  const { recorder, state } = fake("off");
  state.on = false;
  recorder.occupancyChanged("off", true);
  recorder.message("off", { type: "chat", text: "x" } as never);
  assert.equal(recorder.isRecording("off"), false);
  assert.equal(recorder.getStats().segments, 0);
});

test("a client's trace is checked, thinned out and read back", async () => {
  assert.equal(readTraceBatch({ p: [0, 1.5, 2] }), null);
  assert.equal(readTraceBatch({ p: [0, 1] }), null);
  assert.equal(readTraceBatch({ p: [0, 1, 99_999] }), null);
  assert.equal(readTraceBatch({ w: [0, "<script>"] }), null);
  assert.equal(readTraceBatch({ p: Array.from({ length: 3 * 500 }, () => 1) }), null);
  assert.deepEqual(readTraceBatch({ p: [0, 1, 2], w: [5, "wardrobe"], a: [3, 7] }), { p: [0, 1, 2], w: [5, "wardrobe"] });

  const log = (after: number, kind: string) =>
    JSON.stringify({ ts: T0 + after, kind, sessionId: "tracer", address: A, roomId: "hub", payload: { x: 0, z: 0 } });
  fs.writeFileSync(path.join(dir, "events-2026-03-01.jsonl"), `${log(0, "session_start")}\n${log(60_000, "session_end")}\n`);
  let now = T0 + 5000;
  const writer = new TraceWriter(() => now);
  const throttle = { at: 0 };
  assert.equal(writer.add(throttle, "tracer", "hub", { p: [200, 15, 25, 100, 16, 26], a: [1000, 1] }), true);
  assert.equal(writer.add(throttle, "tracer", "hub", { p: [0, 0, 0] }), false);
  now += 5000;
  writer.add(throttle, "tracer", "hub", { a: [500, 0], w: [400, "wardrobe"], v: [10, 0, 0, 120, 200, 45], q: [60, 33, 80] });
  await writer.flush();
  assert.doesNotMatch(fs.readFileSync(path.join(dir, "trace/trace-2026-03-01.jsonl"), "utf8"), /AAAA/);
  assert.deepEqual(await getTrace("tracer", "2026-03-01"), {
    start: T0,
    pointer: [4800, 1.5, 2.5, 4900, 1.6, 2.6],
    view: [9990, 0, 0, 12, 20, 45],
    away: [4000, 9500],
    windows: [9600, "wardrobe"],
    quality: [10_000, 60, 33, 80],
  });
});

test("a no from the server is read from its answer", () => {
  assert.deepEqual(refusalOf({ type: "blockClaimResult", ok: false, reason: "Too far", x: 1, z: 2 } as never), {
    what: "mine", why: "Too far", x: 1, z: 2,
  });
  assert.equal(refusalOf({ type: "blockClaimResult", ok: true } as never), null);
  assert.equal(refusalOf({ type: "blockClaimResult", ok: false, reason: "Wait a moment before completing the claim." } as never), null);
  assert.equal(refusalOf({ type: "error", code: "no_space" } as never)!.why, "no_space");
  assert.equal(refusalOf({ type: "chat" }), null);
  const state = { key: "", at: 0, skipped: 0 };
  const no = { what: "mine", why: "Too far" };
  assert.deepEqual([0, 1000, 2000, 9000].map((t) => noteRefusal(state, no, T0 + t)), [
    { log: true, skipped: 0 }, { log: false, skipped: 0 }, { log: false, skipped: 0 }, { log: true, skipped: 2 },
  ]);
});

class FakeSocket extends EventEmitter {
  readyState = 1;
  sent: ({ type: string } & Record<string, unknown>)[] = [];
  send(data: string): void {
    this.sent.push(JSON.parse(data));
  }
  close(): void {
    this.emit("close");
  }
}
const pause = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

test("the recording says the same as what a player in the room was told", async () => {
  patchAdminRuntimeSettings({ roomRecordingEnabled: true, playTraceEnabled: true });
  const watcher = new FakeSocket();
  const walker = new FakeSocket();
  const [W, M] = ["NQ07 WATCHER00000000000000000000000001", "NQ07 WALKER000000000000000000000000001"];
  const began = Date.now();
  addClient(CHAMBER_ROOM_ID, watcher as unknown as WebSocket, W);
  assert.ok(roomRecorder.isRecording(CHAMBER_ROOM_ID));
  assert.equal(watcher.sent.find((m) => m.type === "welcome")!.playTrace, true);
  await pause(50);
  addClient(CHAMBER_ROOM_ID, walker as unknown as WebSocket, M);
  const during = Date.now();
  const self = walker.sent.find((m) => m.type === "welcome")!.self as { x: number; z: number };
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    walker.emit("message", JSON.stringify({ type: "moveTo", x: self.x + dx!, z: self.z + dz! }));
    await pause(160);
  }
  walker.emit("message", JSON.stringify({ type: "chat", text: "hello there" }));
  walker.emit("message", JSON.stringify({ type: "playTrace", p: [0, 10, 10] }));
  await pause(100);
  walker.close();
  await pause(50);
  watcher.close();
  assert.equal(roomRecorder.isRecording(CHAMBER_ROOM_ID), false);
  await roomRecorder.closeAll();
  await traceWriter.flush();
  assert.equal(roomRecorder.getStats().lastError, null);

  const seg = (await getRecordedSegment(CHAMBER_ROOM_ID, during))!;
  const track = seg.tracks.find((p) => p.address === M)!;
  assert.ok(seg.tracks.some((p) => p.address === W));
  const told = watcher.sent.filter((m) => m.type === "moveOrder" && m.address === M);
  assert.ok(told.length > 0);
  const starts = new Set(told.map((m) => m.startAtMs));
  assert.deepEqual(new Set(track.walks.map((w) => w.t0)), starts);
  for (const w of track.walks) {
    const m = told.find((o) => o.startAtMs === w.t0)!;
    assert.deepEqual(w.pts.slice(0, 2), [m.startX, m.startZ]);
  }
  assert.deepEqual(track.marks.filter((m) => m.k === "chat").map((m) => m.text), ["hello there"]);
  assert.equal(track.parts.length, 1);
  const welcome = watcher.sent.find((m) => m.type === "welcome")!;
  assert.deepEqual(
    (seg.layout.obstacles as unknown[]).length,
    ((watcher.sent.find((m) => m.type === "obstacles") ?? welcome).obstacles as unknown[]).length
  );
  assert.match(fs.readFileSync(path.join(dir, `trace/trace-${new Date(began).toISOString().slice(0, 10)}.jsonl`), "utf8"), /"p":\[0,10,10\]/);
});
