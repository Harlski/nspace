import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import type { EventRecord } from "../src/eventLogAnalytics.js";
import { getSurroundings } from "../src/replay/around.js";
import { getVisitDigest } from "../src/replay/digest.js";
import { offsetBefore } from "../src/replay/logFile.js";
import { clearReplayIndex, getSessionReplay, listReplaySessions } from "../src/replay/replayIndex.js";
import { stretchesOf } from "../src/replay/stretches.js";

const ANN = `NQ11${"A".repeat(32)}`;
const BOB = `NQ22${"B".repeat(32)}`;
const CAT = `NQ33${"C".repeat(32)}`;
const D1 = "2026-03-01";
const T = Date.parse(`${D1}T12:00:00Z`);

type Line = { ts: number; kind: string; payload?: Record<string, unknown>; roomId?: string };

function visit(sessionId: string, address: string, roomId: string, lines: Line[]): EventRecord[] {
  return lines.map((l) => ({ ts: l.ts, kind: l.kind, sessionId, address, roomId: l.roomId ?? roomId, payload: l.payload }) as EventRecord);
}

function useLog(t: test.TestContext, records: EventRecord[]): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "around-"));
  const before = process.env.EVENT_LOG_DIR;
  process.env.EVENT_LOG_DIR = dir;
  clearReplayIndex();
  t.after(() => {
    if (before === undefined) delete process.env.EVENT_LOG_DIR;
    else process.env.EVENT_LOG_DIR = before;
    clearReplayIndex();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  for (const r of [...records].sort((a, b) => a.ts - b.ts)) {
    fs.appendFileSync(path.join(dir, `events-${new Date(r.ts).toISOString().slice(0, 10)}.jsonl`), `${JSON.stringify(r)}\n`);
  }
  return dir;
}

const start = (ts: number, x = 0, z = 0): Line => ({ ts, kind: "session_start", payload: { x, z } });
const end = (ts: number): Line => ({ ts, kind: "session_end" });
const begin = (ts: number, x: number, z: number): Line => ({ ts, kind: "begin_block_claim", payload: { x, z, y: 0, claimId: `c${ts}` } });
const mined = (ts: number, x: number, z: number, extra = {}): Line => ({ ts, kind: "claim_block", payload: { x, z, y: 0, claimId: `c${ts}`, ...extra } });
const walk = (ts: number, from: number[], to: number[]): Line => ({
  ts,
  kind: "move_to",
  payload: { fromX: from[0], fromZ: from[1], toX: to[0], toZ: to[1], route: [from[0], from[1], 0, to[0], to[1], 0] },
});

test("a block is spent from when anybody mined it until it is back", async (t) => {
  useLog(t, [
    ...visit("ann", ANN, "hub", [start(T), begin(T + 5000, 3, 3), end(T + 100_000)]),
    // Bob had left before Ann came, but his block was still spent.
    ...visit("bob", BOB, "hub", [start(T - 90_000), mined(T - 50_000, 1, 1), end(T - 40_000)]),
    ...visit("cat", CAT, "hub", [start(T - 90_000), mined(T + 2000, 2, 2, { cooldownMs: 5000 }), mined(T + 30_000, 2, 2), end(T + 99_000)]),
  ]);
  const around = (await getSurroundings("ann", D1))!;
  const spent = Object.fromEntries(around.blocks.hub!.map((b) => [`${b.x},${b.z}`, b.spent.map((n) => n - T)]));
  assert.deepEqual(spent, { "1,1": [-50_000, 10_000], "2,2": [2000, 7000, 30_000, 90_000], "3,3": [] });
});

test("a new claim on a block shows it was back early", async (t) => {
  useLog(t, visit("ann", ANN, "hub", [start(T), mined(T + 1000, 1, 1), begin(T + 21_000, 1, 1), end(T + 90_000)]));
  const [block] = (await getSurroundings("ann", D1))!.blocks.hub!;
  assert.deepEqual(block!.spent.map((n) => n - T), [1000, 21_000]);
});

test("others are there only while they share the room, starting where they stood", async (t) => {
  useLog(t, [
    ...visit("ann", ANN, "hub", [start(T), { ts: T + 60_000, kind: "player_arrive", roomId: "shop", payload: { x: 1, z: 1 } }, { ...end(T + 90_000), roomId: "shop" }]),
    ...visit("bob", BOB, "hub", [start(T - 60_000, 5, 5), walk(T - 50_000, [5, 5], [9, 5]), walk(T + 20_000, [9, 5], [9, 9]), end(T + 200_000)]),
    ...visit("cat", CAT, "elsewhere", [start(T), end(T + 90_000)]),
    ...visit("cat2", CAT, "shop", [start(T + 95_000), end(T + 99_000)]),
  ]);
  const { players } = (await getSurroundings("ann", D1))!;
  assert.deepEqual(players.map((p) => p.address), [BOB]);
  const [bob] = players;
  assert.deepEqual(bob!.parts, [{ roomId: "hub", t0: T, t1: T + 60_000, x: 9, z: 5, layer: 0 }]);
  assert.equal(bob!.walks.length, 1);
  assert.equal(bob!.walks[0]!.t0, T + 20_000);
});

test("a player who came the day before is found in yesterday's file", async (t) => {
  const midnight = Date.parse("2026-03-02T00:00:00Z");
  useLog(t, [
    ...visit("ann", ANN, "hub", [start(midnight + 60_000), end(midnight + 120_000)]),
    ...visit("bob", BOB, "hub", [start(midnight - 60_000, 2, 2), walk(midnight - 30_000, [2, 2], [2, 6]), walk(midnight + 90_000, [2, 6], [2, 2]), end(midnight + 180_000)]),
  ]);
  const { players } = (await getSurroundings("ann", "2026-03-02"))!;
  assert.deepEqual(players[0]!.parts.map(({ x, z }) => [x, z]), [[2, 6]]);
});

test("reading can start close to a moment without missing any line after it", async (t) => {
  const lines = Array.from({ length: 4000 }, (_, i) => walk(T + i * 1000, [i, 0], [i + 1, 0]));
  const dir = useLog(t, visit("ann", ANN, "hub", lines));
  const file = path.join(dir, `events-${D1}.jsonl`);
  const text = fs.readFileSync(file);
  for (const at of [T - 1, T, T + 1_500_500, T + 3_999_000, T + 9_999_000]) {
    const offset = await offsetBefore(file, text.length, at);
    const skipped = text.subarray(0, offset).toString("utf8").split("\n").slice(0, -1).filter(Boolean);
    assert.ok(skipped.every((l) => JSON.parse(l).ts < at), `skipped a line from after ${at}`);
    if (at > T + 1_000_000) assert.ok(offset > 0);
  }
});

test("the server's refusals are snags, with the reason", async (t) => {
  useLog(t, visit("ann", ANN, "hub", [
    start(T),
    { ts: T + 1000, kind: "refused", payload: { what: "mine", why: "Another player is already claiming this block.", x: 1, z: 1, skipped: 2 } },
    end(T + 9000),
  ]));
  const replay = (await getSessionReplay("ann", D1))!;
  assert.deepEqual(replay.marks.filter((m) => m.k === "refused"), [
    { t: T + 1000, k: "refused", roomId: "hub", x: 1, z: 1, text: "Another player is already claiming this block.", kind: "mine", n: 3 },
  ]);
  const list = await listReplaySessions({ from: D1, to: D1, snag: "refused", includeIdle: true });
  assert.equal(list.total, 1);
  assert.equal(list.sessions[0]!.snags, 3);
});

test("a visit is told in a few stretches", () => {
  const mark = (t: number, k: string) => ({ t: T + t * 1000, k, roomId: "hub" }) as never;
  const walkAt = (a: number, b: number) => ({ t0: T + a * 1000, t1: T + b * 1000, roomId: "hub", source: "route", pts: [] }) as never;
  const s = stretchesOf(
    [{ roomId: "hub", t0: T, t1: T + 1000_000 }],
    [walkAt(1, 4), walkAt(8, 12)],
    [
      mark(1, "click"), mark(8, "click"),
      mark(20, "mine_start"), mark(30, "mine"), mark(50, "chat"), mark(80, "mine"), mark(100, "mine_left"),
      mark(300, "build"), mark(310, "build"),
      mark(320, "chat"),
    ]
  );
  assert.deepEqual(
    s.map((x) => [x.k, (x.t0 - T) / 1000, (x.t1 - T) / 1000, x.n, x.snags ?? 0]),
    [
      ["walk", 0, 20, 2, 0],
      ["mine", 20, 100, 2, 1],
      ["idle", 100, 300, 0, 0],
      ["build", 300, 310, 2, 0],
      ["talk", 320, 320, 1, 0],
      ["idle", 320, 1000, 0, 0],
    ]
  );
});

test("running after the ball and the goal at the end of it are one stretch of playing", () => {
  const mark = (t: number, k: string) => ({ t: T + t * 1000, k, roomId: "wc-match-1" }) as never;
  const s = stretchesOf([{ roomId: "wc-match-1", t0: T, t1: T + 60_000 }], [], [mark(2, "click"), mark(20, "click"), mark(30, "play"), mark(31, "refused"), mark(50, "click")]);
  assert.deepEqual(s.map((x) => [x.k, (x.t0 - T) / 1000, (x.t1 - T) / 1000, x.snags ?? 0]), [["play", 0, 60, 1]]);
});

test("what was done in games and in the Wilds is told in words, in the list and to the AI", async (t) => {
  const line = (s: number, kind: string, payload: object) => ({ ts: T + s * 1000, kind, sessionId: "w", address: ANN, roomId: "dev-wilds", payload }) as never;
  useLog(t, [
    line(0, "session_start", {}),
    line(5, "wilds_gain", { items: { Wood: 1 }, x: 2, z: 3 }),
    line(6, "wilds_gain", { items: { Wood: 1 }, x: 2, z: 3 }),
    line(9, "achievement", { id: "into-the-wilds", title: "Into the Wilds" }),
    line(12, "something_new", { x: 1, z: 1 }),
  ]);
  const { marks } = (await getSessionReplay("w", D1))!;
  assert.deepEqual(marks.map((m) => [m.k, m.kind, m.text, m.x]), [
    ["play", "wilds_gain", "Got 1 wood", 2],
    ["play", "wilds_gain", "Got 1 wood", 2],
    ["other", "achievement", "Got the achievement “Into the Wilds”", undefined],
    ["other", "something_new", undefined, 1],
  ]);
  const digest = (await getVisitDigest("w", D1))!;
  assert.ok(digest.lines.some((l) => l.what === "play" && l.text === "Got 1 wood" && l.n === 2));
});
