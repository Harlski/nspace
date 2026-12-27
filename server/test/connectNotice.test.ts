import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { getConnectNoticeStatsForAddress } from "../src/eventLog.js";

test("getConnectNoticeStatsForAddress matches a spaced event-log address", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nspace-connect-spaced-"));
  const prev = process.env.EVENT_LOG_DIR;
  process.env.EVENT_LOG_DIR = dir;
  try {
    const compact = "NQ87NFXKJ255506AUST3ETXK4VUXFU2Q2HKY";
    const spaced = compact.replace(/(.{4})(?=.)/g, "$1 ");
    const dayStart = Date.UTC(2026, 10, 22, 0, 0, 0);
    const start = dayStart + 3_600_000;
    const end = start + 2 * 3_600_000;
    fs.writeFileSync(
      path.join(dir, "events-2026-11-22.jsonl"),
      [
        { ts: start, kind: "session_start", sessionId: "s1", address: spaced, roomId: "hub" },
        {
          ts: end - 30_000,
          kind: "nim_payout_sent",
          sessionId: "s1",
          address: spaced,
          roomId: "hub",
          payload: { amountLuna: "100000", sentAt: end - 30_000 },
        },
        { ts: end, kind: "session_end", sessionId: "s1", address: spaced, roomId: "hub" },
      ]
        .map((line) => JSON.stringify(line))
        .join("\n") + "\n"
    );
    const stats = await getConnectNoticeStatsForAddress(compact, dayStart + 6 * 3_600_000);
    assert.equal(stats.today.nimEarnedLabel, "1 NIM");
    assert.ok((stats.today.activeMs ?? 0) > 0);
    assert.equal(stats.lastVisit?.endedAt, end);
  } finally {
    if (prev === undefined) delete process.env.EVENT_LOG_DIR;
    else process.env.EVENT_LOG_DIR = prev;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("getConnectNoticeStatsForAddress aggregates last visit and today UTC", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nspace-connect-stats-"));
  const prev = process.env.EVENT_LOG_DIR;
  process.env.EVENT_LOG_DIR = dir;
  try {
    const wallet = "NQTESTAAAAAAAAAAAAAAAAAAAAAAAA03";
    const dayStart = Date.UTC(2026, 6, 1, 0, 0, 0);
    const prevSessionId = "prev-session";
    const todaySessionId = "today-session";
    const prevStart = dayStart - 2 * 3_600_000;
    const prevEnd = dayStart - 3_600_000;
    const todayStart = dayStart + 3_600_000;
    const todayEnd = dayStart + 5_400_000;
    const logFile = path.join(dir, "events-2026-07-01.jsonl");
    const lines = [
      {
        ts: prevStart,
        kind: "session_start",
        sessionId: prevSessionId,
        address: wallet,
        roomId: "hub",
      },
      {
        ts: prevStart + 60_000,
        kind: "move_to",
        sessionId: prevSessionId,
        address: wallet,
        roomId: "hub",
      },
      {
        ts: prevEnd - 30_000,
        kind: "nim_payout_sent",
        sessionId: prevSessionId,
        address: wallet,
        roomId: "hub",
        payload: { amountLuna: "150000", sentAt: prevEnd - 30_000 },
      },
      {
        ts: prevEnd,
        kind: "session_end",
        sessionId: prevSessionId,
        address: wallet,
        roomId: "hub",
        durationMs: prevEnd - prevStart,
      },
      {
        ts: todayStart,
        kind: "session_start",
        sessionId: todaySessionId,
        address: wallet,
        roomId: "chamber",
      },
      {
        ts: todayStart + 120_000,
        kind: "chat",
        sessionId: todaySessionId,
        address: wallet,
        roomId: "chamber",
      },
      {
        ts: todayEnd - 10_000,
        kind: "nim_payout_sent",
        sessionId: todaySessionId,
        address: wallet,
        roomId: "chamber",
        payload: { amountLuna: "200000", sentAt: todayEnd - 10_000 },
      },
      {
        ts: todayEnd,
        kind: "session_end",
        sessionId: todaySessionId,
        address: wallet,
        roomId: "chamber",
        durationMs: todayEnd - todayStart,
      },
    ];
    fs.writeFileSync(logFile, lines.map((l) => JSON.stringify(l)).join("\n") + "\n");

    const stats = await getConnectNoticeStatsForAddress(wallet, dayStart + 6 * 3_600_000);
    assert.equal(stats.lastVisit?.nimEarnedLabel, "2 NIM");
    assert.ok((stats.lastVisit?.activeMs ?? 0) >= 120_000);
    assert.equal(stats.today.nimEarnedLabel, "2 NIM");
    assert.ok(stats.today.activeMs >= 120_000);
  } finally {
    if (prev === undefined) delete process.env.EVENT_LOG_DIR;
    else process.env.EVENT_LOG_DIR = prev;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

const WALLET = "NQ87NFXKJ255506AUST3ETXK4VUXFU2Q2HKY";
const OTHER = "NQ07OTHER000000000000000000000000001";
const DAY = Date.UTC(2026, 10, 22);
const spacedForm = (w: string): string => w.replace(/(.{4})(?=.)/g, "$1 ");
const event = (
  ts: number,
  kind: string,
  sessionId: string,
  address: string,
  payload?: Record<string, unknown>
) => ({ ts, kind, sessionId, address, roomId: "hub", ...(payload ? { payload } : {}) });

async function statsFor(
  files: Record<string, string | Buffer>,
  wallet = WALLET
): Promise<Awaited<ReturnType<typeof getConnectNoticeStatsForAddress>>> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nspace-connect-forms-"));
  const prev = process.env.EVENT_LOG_DIR;
  process.env.EVENT_LOG_DIR = dir;
  try {
    for (const [day, body] of Object.entries(files)) {
      fs.writeFileSync(path.join(dir, `events-${day}.jsonl`), body);
    }
    return await getConnectNoticeStatsForAddress(wallet, DAY + 12 * 3_600_000);
  } finally {
    if (prev === undefined) delete process.env.EVENT_LOG_DIR;
    else process.env.EVENT_LOG_DIR = prev;
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/** One visit: 60 s of play and 1 NIM, every line using `address` as written. */
const visit = (address: string) => [
  event(DAY + 1_000, "session_start", "s1", address),
  event(DAY + 31_000, "move_to", "s1", address, { x: 1 }),
  event(DAY + 41_000, "nim_payout_sent", "nim-payout-worker", address, { amountLuna: "100000" }),
  event(DAY + 61_000, "session_end", "s1", address),
];
const visitStats = {
  lastVisit: {
    nimEarnedLabel: "0 NIM",
    activeMs: 60_000,
    startedAt: DAY + 1_000,
    endedAt: DAY + 61_000,
  },
  today: { nimEarnedLabel: "1 NIM", activeMs: 60_000 },
};
const jsonl = (records: unknown[]): string =>
  records.map((r) => JSON.stringify(r)).join("\n") + "\n";

test("connect notice stats find a wallet however its address is written", async () => {
  const lower = WALLET.toLowerCase();
  const forms = [WALLET, spacedForm(WALLET), lower, spacedForm(lower), ` ${WALLET}\t`];
  for (const form of forms) {
    assert.deepEqual(await statsFor({ "2026-11-22": jsonl(visit(form)) }), visitStats, form);
  }
  const plain = jsonl(visit(WALLET));
  const escaped = plain.replaceAll(WALLET, `\\u004e${WALLET.slice(1)}`);
  assert.notEqual(escaped, plain);
  const reordered = jsonl(visit(WALLET).map(({ address, ...r }) => ({ address, ...r })));
  const padded = plain.replaceAll('":', '" : ').replaceAll("\n", "\r\n");
  for (const body of [escaped, reordered, padded, `\uFEFF${plain}`, plain.trimEnd()]) {
    assert.deepEqual(await statsFor({ "2026-11-22": body }), visitStats, body.slice(0, 80));
  }
  assert.deepEqual(await statsFor({ "2026-11-22": plain }, spacedForm(lower)), visitStats);
});

test("connect notice stats ignore other wallets, mentions, prefixes and torn lines", async () => {
  const line = JSON.stringify(event(DAY + 50_000, "nim_payout_sent", "x", WALLET, { amountLuna: "900000" }));
  const noise = [
    event(DAY + 32_000, "nim_payout_sent", "o1", OTHER, { amountLuna: "500000", note: WALLET }),
    event(DAY + 33_000, "whisper", "o1", OTHER, { address: WALLET, toAddress: spacedForm(WALLET) }),
    event(DAY + 34_000, "session_start", "o2", WALLET.slice(0, -1)),
    event(DAY + 35_000, "nim_payout_sent", "o3", `${WALLET}X`, { amountLuna: "700000" }),
  ].map((r) => JSON.stringify(r));
  const mine = visit(WALLET).map((r) => JSON.stringify(r));
  const body = [...mine.slice(0, 2), ...noise, "", line.slice(0, -9), ...mine.slice(2), line.slice(0, 90)];
  assert.deepEqual(await statsFor({ "2026-11-22": body.join("\n") }), visitStats);
});

test("connect notice stats count every line of the player's session", async () => {
  // Activity follows the session id, also on a line that names another wallet.
  const records = visit(WALLET);
  records[1]!.address = OTHER;
  records[3]!.ts = DAY + 1_000 + 7 * 60_000;
  const stats = await statsFor({ "2026-11-22": jsonl(records) });
  // 30 s up to the foreign line, then the 5 minute idle cap. Without that line it is 5 minutes.
  assert.equal(stats.today.activeMs, 30_000 + 5 * 60_000);
});

test("connect notice stats survive text that crosses read boundaries", async () => {
  // Three-byte characters and U+2028 over several chunks: one line ends up split at every offset.
  const chat = (i: number) =>
    event(DAY + 2_000, "chat", "o1", OTHER, { text: `${"x".repeat(i % 7)}${"\u2028\u20ac".repeat(300)}` });
  const filler = Array.from({ length: 500 }, (_, i) => chat(i));
  const long = event(DAY + 2_000, "chat", "s1", WALLET, { text: "\u20ac".repeat(300_000) });
  const [start, ...rest] = visit(WALLET);
  const body = jsonl([...filler, start, long, ...filler, ...rest]);
  assert.ok(Buffer.byteLength(body) > 1_500_000);
  assert.deepEqual(await statsFor({ "2026-11-22": body }), visitStats);
});

test("connect notice stats follow a session over midnight and allow missing or empty logs", async () => {
  const none = { lastVisit: null, today: { nimEarnedLabel: "0 NIM", activeMs: 0 } };
  assert.deepEqual(await statsFor({}), none);
  assert.deepEqual(await statsFor({ "2026-11-21": "", "2026-11-22": "\n" }), none);
  const stats = await statsFor({
    "2026-11-21": jsonl([event(DAY - 60_000, "session_start", "s1", WALLET)]),
    "2026-11-22": jsonl([event(DAY + 60_000, "session_end", "s1", WALLET)]),
  });
  assert.deepEqual(stats, {
    lastVisit: {
      nimEarnedLabel: "0 NIM",
      activeMs: 120_000,
      startedAt: DAY - 60_000,
      endedAt: DAY + 60_000,
    },
    today: { nimEarnedLabel: "0 NIM", activeMs: 0 },
  });
});

test("connect notice stats leave the event loop free during a long scan", async () => {
  const records = Array.from({ length: 30_000 }, (_, i) =>
    event(DAY + i, "move_to", `o${i % 50}`, OTHER, { x: i })
  );
  let turns = 0;
  let scanning = true;
  const tick = (): void => {
    turns++;
    if (scanning) setImmediate(tick);
  };
  setImmediate(tick);
  await statsFor({ "2026-11-22": jsonl(records) });
  scanning = false;
  assert.ok(turns >= 10, `event loop turned ${turns} times`);
});
