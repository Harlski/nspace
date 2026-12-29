import assert from "node:assert/strict";
import fs from "node:fs";
import type { Server } from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createAnalyticsApp } from "../src/app.js";
import type { EventRecord } from "../src/eventLogAnalytics.js";
import {
  clearReplayIndex,
  getRoomHeat,
  getSessionReplay,
  listReplayRooms,
  listReplaySessions,
  type SessionQuery,
} from "../src/replay/replayIndex.js";
import { stretchesOf } from "../src/replay/stretches.js";

const ANN = `NQ11${"A".repeat(32)}`;
const BOB = `NQ22${"B".repeat(32)}`;
const CAT = `NQ33${"C".repeat(32)}`;
const DAY = 86_400_000;
const D1 = "2026-03-01";
const D1_MS = Date.parse(`${D1}T00:00:00Z`);
const HOUR = 3_600_000;

type Line = Partial<EventRecord> & { ts: number; kind: string };

function day(t: number): string {
  return new Date(t).toISOString().slice(0, 10);
}

/** Lines of one visit, written to the day-files their time says. */
function visit(sessionId: string, address: string, roomId: string, lines: Line[]): EventRecord[] {
  return lines.map((l) => ({ sessionId, address, roomId, ...l }) as EventRecord);
}

function useLog(t: test.TestContext, records: EventRecord[]): (more: EventRecord[]) => void {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "replay-"));
  const before = process.env.EVENT_LOG_DIR;
  process.env.EVENT_LOG_DIR = dir;
  clearReplayIndex();
  t.after(() => {
    if (before === undefined) delete process.env.EVENT_LOG_DIR;
    else process.env.EVENT_LOG_DIR = before;
    clearReplayIndex();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const append = (more: EventRecord[]): void => {
    for (const r of [...more].sort((a, b) => a.ts - b.ts)) {
      fs.appendFileSync(path.join(dir, `events-${day(r.ts)}.jsonl`), `${JSON.stringify(r)}\n`);
    }
  };
  append(records);
  return append;
}

const move = (ts: number, from: [number, number], to: [number, number], extra: object = {}): Line => ({
  ts,
  kind: "move_to",
  payload: { fromX: from[0], fromZ: from[1], toX: to[0], toZ: to[1], goalLayer: 0, ...extra },
});

const all = (q: Partial<SessionQuery> = {}): ReturnType<typeof listReplaySessions> =>
  listReplaySessions({ from: D1, to: D1, includeIdle: true, ...q });

test("a logged route is walked at walking speed, and cut where the next click came", async (t) => {
  useLog(t, visit("s", ANN, "hub", [
    { ts: D1_MS, kind: "session_start", payload: { x: 0, z: 0, device: "phone" } },
    // 3 east then 5 south: 1.6 s at 5 tiles a second.
    move(D1_MS + 1000, [0, 0], [3, 5], { route: [0, 0, 0, 3, 0, 0, 3, 5, 0] }),
    // One second in: 5 tiles, so 2 south of the corner.
    move(D1_MS + 2000, [3, 2], [3, 0], { route: [3, 2, 0, 3, 0, 0] }),
    { ts: D1_MS + 10_000, kind: "session_end" },
  ]));
  const r = await getSessionReplay("s", D1);
  assert.ok(r);
  assert.equal(r.session.device, "phone");
  assert.deepEqual(r.walks, [
    { t0: D1_MS + 1000, t1: D1_MS + 2000, roomId: "hub", source: "route", pts: [0, 0, 0, 3, 0, 0, 3, 2, 0], cut: true },
    { t0: D1_MS + 2000, t1: D1_MS + 2400, roomId: "hub", source: "route", pts: [3, 2, 0, 3, 0, 0] },
  ]);
  assert.deepEqual(r.rooms, [{ roomId: "hub", t0: D1_MS, t1: D1_MS + 10_000 }]);
  // Every tile entered counts once per walk: (3,0) on the way out and back.
  const walk = r.heat.hub!.cells.walk!;
  const at = (x: number, z: number): number | undefined => {
    for (let i = 0; i < walk.length; i += 4) if (walk[i] === x && walk[i + 1] === z) return walk[i + 2];
    return undefined;
  };
  assert.deepEqual([at(0, 0), at(3, 0), at(3, 1), at(3, 2), at(3, 3)], [undefined, 2, 2, 1, undefined]);
});

test("a stop ends the walk there; a click with no way to it does not, unless the server stopped", async (t) => {
  const start: Line = move(D1_MS, [0, 0], [10, 0], { route: [0, 0, 0, 10, 0, 0] });
  const blocked = (stopped: boolean): Line => ({
    ts: D1_MS + 1000,
    kind: "walk_blocked",
    payload: { x: 9, z: 9, layer: 0, fromX: 5, fromZ: 0, skipped: 2, ...(stopped ? { stopped } : {}) },
  });
  const end: Line = { ts: D1_MS + 60_000, kind: "session_end" };
  useLog(t, [
    ...visit("stop", ANN, "hub", [start, { ts: D1_MS + 1000, kind: "walk_stop", payload: { x: 5, z: 0 } }, end]),
    ...visit("client", BOB, "hub", [start, blocked(false), end]),
    ...visit("server", CAT, "hub", [start, blocked(true), end]),
  ]);
  const endsAt = async (id: string) => (await getSessionReplay(id, D1))!.walks.map((w) => w.pts.slice(-3, -1));
  assert.deepEqual(await endsAt("stop"), [[5, 0]]);
  assert.deepEqual(await endsAt("client"), [[10, 0]]);
  assert.deepEqual(await endsAt("server"), [[5, 0]]);
  const { sessions } = await all({ snag: "blocked" });
  assert.deepEqual(sessions.map((s) => [s.sessionId, s.blocked, s.repeats]).sort(), [["client", 3, 0], ["server", 3, 0]]);
});

test("older logs: walks are guesses, except straight ones on a pitch", async (t) => {
  useLog(t, [
    ...visit("grid", ANN, "hub", [move(D1_MS, [0, 0], [3, 4]), { ts: D1_MS + 9000, kind: "session_end" }]),
    ...visit("pitch", BOB, "wc-match-abc", [move(D1_MS, [0, 0], [3, 4]), { ts: D1_MS + 9000, kind: "session_end" }]),
  ]);
  const only = async (id: string) => (await getSessionReplay(id, D1))!.walks[0]!;
  const grid = await only("grid");
  assert.equal(grid.source, "guess");
  assert.equal(grid.t1 - grid.t0, 1400, "seven tiles along the grid");
  const pitch = await only("pitch");
  assert.equal(pitch.source, "free");
  assert.equal(pitch.t1 - pitch.t0, 1000, "five tiles straight");
});

test("snags: repeated clicks, unfinished mining, empty blocks, and leaving right after", async (t) => {
  const click = (at: number): Line => move(D1_MS + at, [0, 0], [4, 0]);
  useLog(t, [
    ...visit("s", ANN, "hub", [
      { ts: D1_MS, kind: "session_start" },
      click(1000), click(1500), click(2000), click(2500),
      // Too slow to be the same burst.
      click(9000), click(12_000), click(15_000),
      { ts: D1_MS + 20_000, kind: "begin_block_claim", payload: { claimId: "a", x: 1, z: 1 } },
      { ts: D1_MS + 23_000, kind: "claim_block", payload: { claimId: "a", x: 1, z: 1, amountLuna: "5" } },
      { ts: D1_MS + 24_000, kind: "mine_empty", payload: { x: 1, z: 1, layer: 0, fromX: 0, fromZ: 1 } },
      { ts: D1_MS + 30_000, kind: "begin_block_claim", payload: { claimId: "b", x: 2, z: 2 } },
      { ts: D1_MS + 40_000, kind: "session_end" },
    ]),
    ...visit("fine", BOB, "hub", [{ ts: D1_MS, kind: "session_start" }, click(1000), { ts: D1_MS + 90_000, kind: "session_end" }]),
    // Joystick on the pitch: the same target many times is not insisting.
    ...visit("ball", CAT, "field", [click(100_000), click(100_100), click(100_200), click(100_300)]),
  ]);
  const { sessions, summary } = await all();
  const s = sessions.find((r) => r.sessionId === "s")!;
  assert.deepEqual(
    { repeats: s.repeats, mined: s.mined, mineLeft: s.mineLeft, mineEmpty: s.mineEmpty, snags: s.snags, left: s.leftAfterSnag },
    { repeats: 1, mined: 1, mineLeft: 1, mineEmpty: 1, snags: 3, left: true }
  );
  assert.deepEqual({ withSnags: summary.withSnags, left: summary.leftAfterSnag, players: summary.players }, { withSnags: 1, left: 1, players: 3 });
  const { marks } = (await getSessionReplay("s", D1))!;
  assert.deepEqual(marks.filter((m) => m.k === "repeat").map((m) => m.n), [4]);
  assert.deepEqual(marks.filter((m) => m.k === "mine_left").map((m) => [m.t - D1_MS, m.x, m.z]), [[30_000, 2, 2]]);
  assert.ok(marks.every((m, i) => i === 0 || m.t >= marks[i - 1]!.t), "marks are in order");
});

test("a door, a reload and a short drop stay one visit; coming back later is another", async (t) => {
  const s = (id: string, room: string, from: number, to: number, lines: Line[] = []): EventRecord[] =>
    visit(id, ANN, room, [
      { ts: D1_MS + from, kind: "session_start", payload: { x: 5, z: 6 } },
      ...lines,
      { ts: D1_MS + to, kind: "session_end" },
    ]);
  useLog(t, [
    ...s("door1", "chamber", 0, 10_000, [
      move(D1_MS + 1000, [5, 6], [7, 6]),
      { ts: D1_MS + 9000, kind: "walk_blocked", payload: { x: 9, z: 9, layer: 0 } },
    ]),
    // Through a door seven milliseconds later, then a reload in the same room.
    ...s("door2", "hub", 10_007, 60_000, [move(D1_MS + 20_000, [5, 6], [8, 6])]),
    ...s("reload", "hub", 65_000, 100_000, [move(D1_MS + 70_000, [5, 6], [9, 6])]),
    ...s("later", "hub", 131_000, 140_000, [move(D1_MS + 132_000, [5, 6], [6, 6])]),
    ...visit("bob", BOB, "hub", [move(D1_MS + 10_500, [0, 0], [1, 0])]),
  ]);
  const { sessions, summary } = await all({ address: ANN });
  assert.deepEqual(
    sessions.map((v) => [v.sessionId, v.lastSessionId, v.rooms, v.clicks, v.endedAt! - D1_MS]),
    [
      ["later", "later", ["hub"], 1, 140_000],
      ["door1", "reload", ["chamber", "hub"], 3, 100_000],
    ]
  );
  assert.equal(summary.leftAfterSnag, 0, "taking a door is not leaving");
  assert.equal((await listReplayRooms(D1, D1)).find((r) => r.roomId === "hub")!.sessions, 3);

  // Any of its sessions opens the whole visit.
  for (const id of ["door1", "door2", "reload"]) {
    const r = (await getSessionReplay(id, D1))!;
    assert.equal(r.session.sessionId, "door1");
    assert.deepEqual(r.rooms.map((p) => [p.roomId, p.t0 - D1_MS, p.t1 - D1_MS]), [["chamber", 0, 10_007], ["hub", 10_007, 100_000]]);
    assert.equal(r.walks.length, 3);
    assert.deepEqual(
      r.marks.filter((m) => m.k === "arrive").map(({ t: at, k: _k, ...m }) => [at - D1_MS, m]),
      [
        [0, { roomId: "chamber", x: 5, z: 6 }],
        [10_007, { roomId: "hub", x: 5, z: 6, fromRoomId: "chamber" }],
        [65_000, { roomId: "hub", x: 5, z: 6, again: true }],
      ]
    );
  }
});

test("a game in a world of its own is one run, from the way in to its end", async (t) => {
  const a = D1_MS + 10 * HOUR;
  const world = "game-world-o1";
  useLog(t, [
    ...visit("s1", ANN, "hub", [
      { ts: a, kind: "session_start", payload: { entryX: 0, entryZ: 0, entryLayer: 0 } },
      { ts: a + 5000, kind: "community_game_start", payload: { addonId: "hush", gameId: "o1-h1" } },
    ]),
    ...visit("s1", ANN, world, [
      { ts: a + 6000, kind: "player_arrive", payload: { x: 0, z: 0, fromRoomId: "hub" } },
      { ts: a + 126_000, kind: "community_game_end", payload: { addonId: "hush", gameId: "o1-h1", why: "over", points: 31, seconds: 121 } },
    ]),
    ...visit("s1", ANN, "hub", [{ ts: a + 130_000, kind: "player_arrive", payload: { x: 0, z: 0, fromRoomId: world } }, { ts: a + 131_000, kind: "session_end", payload: {} }]),
  ]);
  const { rooms, walks, marks } = (await getSessionReplay("s1", D1))!;
  const runs = stretchesOf(rooms, walks, marks).filter((s) => s.roomId === world);
  assert.deepEqual(runs.map((s) => [s.k, s.t0 - a, s.t1 - a]), [["play", 6000, 126_000]]);
  assert.match(marks.find((m) => m.kind === "community_game_end")!.text!, /31 points/);
});

test("a door taken at midnight UTC does not split the visit", async (t) => {
  const M = D1_MS + DAY;
  useLog(t, [
    ...visit("a", ANN, "chamber", [{ ts: M - 60_000, kind: "session_start" }, move(M - 50_000, [0, 0], [2, 0]), { ts: M - 5, kind: "session_end" }]),
    ...visit("b", ANN, "hub", [{ ts: M + 5, kind: "session_start" }, move(M + 1000, [0, 0], [2, 0]), { ts: M + 9000, kind: "session_end" }]),
  ]);
  const { sessions } = await listReplaySessions({ from: D1, to: day(M) });
  assert.deepEqual(sessions.map((v) => [v.sessionId, v.day, v.clicks]), [["a", D1, 2]]);
  for (const [id, hint] of [["a", D1], ["b", day(M)], ["b", undefined]] as const) {
    const r = (await getSessionReplay(id, hint))!;
    assert.deepEqual([r.session.sessionId, r.session.day, r.walks.length], ["a", D1, 2], `${id} ${hint}`);
  }
});

test("a private message is never sent, not even its text", async (t) => {
  useLog(t, visit("s", ANN, "hub", [
    { ts: D1_MS, kind: "chat", payload: { text: "hello room" } },
    { ts: D1_MS + 1, kind: "whisper", payload: { text: "secret words", to: BOB } },
  ]));
  const r = await getSessionReplay("s", D1);
  const json = JSON.stringify(r);
  assert.match(json, /hello room/);
  assert.doesNotMatch(json, /secret words/);
  assert.doesNotMatch(json, new RegExp(BOB));
  assert.deepEqual(r!.marks.map((m) => m.k), ["chat", "whisper"]);
});

test("a visit past midnight, and one left open for days, is one visit", async (t) => {
  useLog(t, [
    ...visit("night", ANN, "hub", [
      { ts: D1_MS + 23.9 * HOUR, kind: "session_start" },
      move(D1_MS + 23.95 * HOUR, [0, 0], [2, 0]),
      move(D1_MS + DAY + HOUR, [2, 0], [4, 0]),
      { ts: D1_MS + DAY + 2 * HOUR, kind: "session_end" },
    ]),
    ...visit("open", BOB, "hub", [
      { ts: D1_MS, kind: "session_start" },
      move(D1_MS + HOUR, [0, 0], [2, 0]),
      move(D1_MS + 4 * DAY, [2, 0], [4, 0]),
      { ts: D1_MS + 4 * DAY + HOUR, kind: "session_end" },
    ]),
    // Day-files in between that know nothing of it.
    ...visit("other", ANN, "hub", [{ ts: D1_MS + 2 * DAY, kind: "session_start" }, { ts: D1_MS + 3 * DAY, kind: "session_end" }]),
  ]);
  const { sessions } = await listReplaySessions({ from: D1, to: day(D1_MS + 4 * DAY) });
  assert.deepEqual(sessions.map((s) => [s.sessionId, s.clicks, s.day]).sort(), [["night", 2, D1], ["open", 2, D1]]);
  for (const id of ["night", "open"]) {
    for (const hint of [D1, undefined]) {
      const r = await getSessionReplay(id, hint);
      assert.equal(r?.walks.length, 2, `${id} from ${hint ?? "no hint"}`);
      assert.equal(r?.session.day, D1);
    }
  }
});

test("today's file is read on from where the last request stopped", async (t) => {
  const now = Date.now();
  const today = day(now);
  const append = useLog(t, visit("s", ANN, "hub", [{ ts: now, kind: "session_start" }, move(now + 1, [0, 0], [2, 0])]));
  const q = { from: today, to: today };
  assert.equal((await listReplaySessions(q)).sessions[0]!.clicks, 1);
  append(visit("s", ANN, "hub", [move(now + 2, [0, 0], [2, 0]), { ts: now + 3, kind: "session_end" }]));
  append(visit("s2", BOB, "hub", [move(now + 4, [0, 0], [2, 0])]));
  const { sessions } = await listReplaySessions(q);
  assert.deepEqual(sessions.map((s) => [s.sessionId, s.clicks, s.endedAt]).sort(), [["s", 2, now + 3], ["s2", 1, null]]);
  assert.equal((await getSessionReplay("s2", today))?.marks.length, 1);
});

test("filters, and who is left out of the list", async (t) => {
  useLog(t, [
    ...visit("ann", ANN, "hub", [{ ts: D1_MS, kind: "session_start", payload: { device: "phone" } }, move(D1_MS + 1000, [0, 0], [2, 0]), { ts: D1_MS + 60_000, kind: "session_end" }]),
    ...visit("bob", BOB, "wc-match-1", [{ ts: D1_MS + 5, kind: "session_start" }, move(D1_MS + 1000, [0, 0], [2, 0])]),
    ...visit("idle", CAT, "hub", [{ ts: D1_MS, kind: "session_start" }, { ts: D1_MS + 9, kind: "session_end" }]),
    ...visit("viewer", BOB, "hub", [{ ts: D1_MS, kind: "session_start", payload: { streamObserver: true } }]),
    ...visit("ann", ANN, "unknown", [{ ts: D1_MS + 61_000, kind: "nim_payout_sent", payload: { txHash: "x" } }]),
    ...visit("gameplay-earn", ANN, "field", [{ ts: D1_MS + 7, kind: "gameplay_nim_earned" }]),
  ]);
  const ids = async (q: Partial<SessionQuery>) => (await listReplaySessions({ from: D1, to: D1, ...q })).sessions.map((s) => s.sessionId).sort();
  assert.deepEqual(await ids({}), ["ann", "bob"]);
  assert.deepEqual(await ids({ includeIdle: true }), ["ann", "bob", "idle"]);
  const spaced = ANN.replace(/(.{4})/g, "$1 ").trim().toLowerCase();
  assert.deepEqual(await ids({ address: spaced }), ["ann"]);
  assert.deepEqual(await ids({ device: "phone" }), ["ann"]);
  assert.deepEqual(await ids({ roomId: "wc-match-*" }), ["bob"]);
  assert.deepEqual(await ids({ minMs: 30_000 }), ["ann"]);
  const { sessions } = await listReplaySessions({ from: D1, to: D1, address: ANN });
  assert.deepEqual(sessions[0]!.rooms, ["hub"], "a payout is not a visit to a room");
});

test("room heat adds up over days, and matches are counted together", async (t) => {
  const walk = (ts: number): Line[] => [move(ts, [0, 0], [2, 0], { route: [0, 0, 0, 2, 0, 0] }), { ts: ts + 5000, kind: "session_end" }];
  useLog(t, [
    ...visit("a", ANN, "hub", walk(D1_MS)),
    ...visit("b", BOB, "hub", walk(D1_MS + DAY)),
    ...visit("c", CAT, "wc-match-1", walk(D1_MS)),
    ...visit("d", BOB, "wc-match-2", walk(D1_MS)),
    ...visit("e", CAT, "xp-0a1b", walk(D1_MS + DAY / 2)),
    ...visit("f", CAT, "xp-2c3d", walk(D1_MS + DAY)),
  ]);
  const to = day(D1_MS + DAY);
  assert.deepEqual((await getRoomHeat("hub", D1, to)).cells.walk, [1, 0, 2, 2, 2, 0, 2, 2]);
  assert.deepEqual((await getRoomHeat("hub", D1, D1)).cells.walk, [1, 0, 1, 1, 2, 0, 1, 1]);
  assert.equal((await getRoomHeat("wc-match-*", D1, to)).walks, 2);
  assert.deepEqual(
    (await listReplayRooms(D1, to)).map((r) => [r.roomId, r.players, r.sessions, r.walks]).sort(),
    [["hub", 2, 2, 2], ["wc-match-*", 2, 2, 2], ["xp-*", 1, 2, 2]]
  );
});

test("the HTTP routes need the shared secret and check what they are asked", async (t) => {
  useLog(t, visit("s", ANN, "hub", [move(D1_MS, [0, 0], [2, 0]), { ts: D1_MS + 9000, kind: "session_end" }]));
  const { app } = createAnalyticsApp({
    cfg: { host: "127.0.0.1", port: 0, apiSecret: "shh", eventLogDir: process.env.EVENT_LOG_DIR! },
  });
  const server: Server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  t.after(() => server.close());
  const { port } = server.address() as { port: number };
  const get = (p: string, secret = "shh") =>
    fetch(`http://127.0.0.1:${port}/v1/replay/${p}`, { headers: { authorization: `Bearer ${secret}` } });

  const range = `from=${D1}&to=${D1}`;
  for (const p of [`sessions?${range}`, `rooms?${range}`, `heat?${range}&room=hub`, `session/s?day=${D1}`]) {
    assert.equal((await get(p, "wrong")).status, 401, p);
    assert.equal((await get(p)).status, 200, p);
  }
  for (const p of ["sessions", "sessions?from=2026-01-01&to=2026-12-31", `sessions?from=${D1}&to=2026-02-01`, `heat?${range}`, "session/s?day=nope", "session/..%2Fx"]) {
    assert.equal((await get(p)).status, 400, p);
  }
  assert.equal((await get("session/nobody")).status, 404);
  const lines = (await (await get(`session/s?day=${D1}`)).text()).split("\n");
  assert.equal(lines.length, 2);
  assert.equal(JSON.parse(lines[0]!).session.address, ANN);
  assert.equal(JSON.parse(lines[1]!).walks.length, 1);
});
