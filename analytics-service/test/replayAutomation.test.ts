import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { clearLookbackFileSummaryCache, type EventRecord } from "../src/eventLogAnalytics.js";
import { clearAutomationCache, getAutomationReview } from "../src/replay/automation.js";
import { getFirstSteps } from "../src/replay/firstSteps.js";
import { clearReplayIndex } from "../src/replay/replayIndex.js";

const wallet = (c: string): string => `NQ11${c.repeat(32)}`;
const D1 = "2026-03-01";
const D2 = "2026-03-02";
const T = Date.parse(`${D1}T12:00:00Z`);
const MIN = 60_000;

type Line = Partial<EventRecord> & { ts: number; kind: string };

function useLog(t: test.TestContext, records: EventRecord[], trace: object[] = []): void {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "automation-"));
  const before = process.env.EVENT_LOG_DIR;
  process.env.EVENT_LOG_DIR = dir;
  const clear = (): void => {
    clearReplayIndex();
    clearAutomationCache();
    clearLookbackFileSummaryCache();
  };
  clear();
  t.after(() => {
    if (before === undefined) delete process.env.EVENT_LOG_DIR;
    else process.env.EVENT_LOG_DIR = before;
    clear();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  for (const r of [...records].sort((a, b) => a.ts - b.ts)) {
    fs.appendFileSync(path.join(dir, `events-${new Date(r.ts).toISOString().slice(0, 10)}.jsonl`), `${JSON.stringify(r)}\n`);
  }
  fs.mkdirSync(path.join(dir, "trace"));
  for (const b of trace) fs.appendFileSync(path.join(dir, "trace", `trace-${D1}.jsonl`), `${JSON.stringify(b)}\n`);
}

function session(sessionId: string, address: string, lines: Line[]): EventRecord[] {
  return lines.map((l) => ({ sessionId, address, roomId: "hub", payload: {}, ...l }) as EventRecord);
}

/** Mines `n` blocks, one every 10 s: `pause` ms after each one the player walks on. */
function miner(id: string, address: string, n: number, pause: (i: number) => number, block: (i: number) => number, from = T): EventRecord[] {
  const lines: Line[] = [{ ts: from, kind: "session_start", payload: { x: 0, z: 0, device: "desktop" } }];
  for (let i = 0; i < n; i++) {
    const at = from + 5000 + i * 10_000;
    lines.push({ ts: at, kind: "claim_block", payload: { x: block(i), z: 0, claimId: `${id}${i}`, amountLuna: "1" } });
    lines.push({ ts: at + pause(i), kind: "move_to", payload: { toX: 1, toZ: 1 } });
  }
  lines.push({ ts: from + 6000 + n * 10_000, kind: "session_end" });
  return session(id, address, lines);
}

const clock = (): number => 1000;
const person = (i: number): number => 500 + ((i * 7919) % 4000);
const loop = (i: number): number => i % 5;
const wander = (i: number): number => (i * i * 31 + (i >> 2)) % 23;

test("a steady rhythm and the same route stand out next to a person", async (t) => {
  useLog(t, [
    ...miner("a", wallet("A"), 120, clock, loop),
    ...miner("b", wallet("B"), 120, person, wander),
    ...miner("c", wallet("C"), 119, person, wander),
    ...miner("d", wallet("D"), 10, clock, loop),
    ...session("b2", wallet("B"), [{ ts: T + 40 * MIN, kind: "session_start" }, { ts: T + 41 * MIN, kind: "chat", payload: { text: "hi" } }]),
  ]);
  const got = await getAutomationReview(D1, D1, 100);
  assert.equal(got.miners, 4);
  assert.equal(got.compared, 3, "ten blocks are too few to compare");
  const [a, ...others] = got.players;
  assert.equal(a!.address, wallet("A"));
  assert.equal(a!.steady, 0);
  assert.equal(a!.pauseMs, 1000);
  assert.equal(a!.route, 1);
  assert.equal(a!.ahead.steady, 1);
  assert.equal(a!.ahead.route, 1);
  assert.equal(a!.still, null, "nothing is known about the mouse without traces");
  assert.equal(a!.ahead.still, undefined);
  const b = others.find((r) => r.address === wallet("B"))!;
  assert.ok(b.steady! > 0.5, `${b.steady}`);
  assert.equal(b.chats, 1);
});

test("the longest play runs on over midnight and a new session, and ends with a five-minute break", async (t) => {
  const night = Date.parse(`${D2}T00:00:00Z`) - 10 * MIN;
  useLog(t, [
    ...miner("a", wallet("A"), 90, clock, loop, night),
    ...miner("b", wallet("A"), 30, clock, loop, night + 18 * MIN),
    ...miner("c", wallet("A"), 60, clock, loop, night + 40 * MIN),
  ]);
  const [a] = (await getAutomationReview(D1, D2, 100)).players;
  assert.equal(a!.mined, 180);
  assert.equal(a!.days, 2);
  assert.equal(a!.longestFrom, night + 5000);
  assert.equal(a!.longest, 18 * MIN + 29 * 10_000 + 1000);
});

test("traces tell a mouse that travels from one that jumps, and a game page that says nothing", async (t) => {
  const n = 60;
  const trace: { t: number; s: string; r: string; p?: number[]; q?: number[] }[] = [];
  for (let i = 0; i <= n; i++) {
    const at = T + 9000 + i * 10_000;
    trace.push({ t: at, s: "a", r: "hub", p: [100, 1, 1] });
    trace.push({ t: at, s: "b", r: "hub", p: [900, 1, 1, 700, 5, 9, 300, 8, 20, 100, 9, 30] });
  }
  trace.unshift({ t: T, s: "z", r: "hub", q: [60, 20, 30] });
  useLog(
    t,
    [
      ...miner("a", wallet("A"), n, person, wander),
      ...miner("b", wallet("B"), n, person, wander),
      ...miner("c", wallet("C"), n, person, wander),
    ],
    trace
  );
  const got = await getAutomationReview(D1, D1, 50);
  assert.equal(got.traceDays, 1);
  const by = Object.fromEntries(got.players.map((p) => [p.address[4], p]));
  assert.equal(by.A!.still, 1);
  assert.equal(by.B!.still, 0);
  assert.equal(by.C!.still, null);
  assert.deepEqual([by.A!.silent, by.B!.silent, by.C!.silent], [0, 0, n]);
});

test("first steps: only wallets that were never here before, and where they stopped", async (t) => {
  const start = (ts: number, device = "phone"): Line => ({ ts, kind: "session_start", payload: { device } });
  const walk = (ts: number): Line => ({ ts, kind: "move_to", payload: { toX: 1, toZ: 1 } });
  const day2 = T + 24 * 60 * MIN;
  useLog(t, [
    ...session("old", wallet("A"), [start(T), walk(T + 1000)]),
    ...session("old2", wallet("A"), [start(day2), walk(day2 + 1000)]),
    ...session("b", wallet("B"), [start(day2)]),
    ...session("c", wallet("C"), [start(day2), walk(day2 + 4000), { ts: day2 + 9000, kind: "chat", payload: { text: "how?" } }, { ts: day2 + 10_000, kind: "session_end" }]),
    // Through a door: the same visit.
    ...session("d1", wallet("D"), [start(day2), walk(day2 + 6000), { ts: day2 + 10_000, kind: "session_end" }]),
    ...session("d2", wallet("D"), [
      start(day2 + 12_000),
      { ts: day2 + 20_000, kind: "begin_block_claim", payload: { x: 1, z: 1, claimId: "q" } },
      { ts: day2 + 25_000, kind: "claim_block", payload: { x: 1, z: 1, claimId: "q" } },
    ]),
    // Got NIM, but only after the first ten minutes.
    ...session("e", wallet("E"), [start(day2, "desktop"), walk(day2 + 2000), { ts: day2 + 11 * MIN, kind: "claim_block", payload: { x: 1, z: 1 } }]),
    ...session("e2", wallet("E"), [start(day2 + 60 * MIN, "desktop")]),
    ...session("g", "guest:1", [start(day2), walk(day2 + 1)]),
  ]);
  const got = await getFirstSteps(D2, D2);
  assert.equal(got.players, 4);
  assert.deepEqual(got.stops, { arrive: 1, walk: 2, mine: 0, nim: 1 });
  assert.deepEqual(got.steps, {
    walk: { players: 3, typicalMs: 4000 },
    mine: { players: 1, typicalMs: 20_000 },
    nim: { players: 1, typicalMs: 25_000 },
    talk: { players: 1, typicalMs: 9000 },
  });
  assert.equal(got.cameBack, 1);
  const stopped = await getFirstSteps(D2, D2, { stop: "walk", device: "phone" });
  assert.equal(stopped.players, 3);
  assert.deepEqual(stopped.visits.map((v) => v.address), [wallet("C")]);
});
