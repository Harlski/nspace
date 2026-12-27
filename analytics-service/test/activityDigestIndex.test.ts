import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, beforeEach, describe, it } from "node:test";

import { getActivityDigest } from "../src/activityDigest.js";
import {
  clearLookbackFileSummaryCache,
  SESSION_CARRY_MAX_PER_FILE,
} from "../src/eventLogAnalytics.js";

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const DAYS = 9;
const FIRST_DAY = Date.UTC(2026, 9, 24);

function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("activity digest from the lookback index", () => {
  let dir = "";
  const prev = process.env.EVENT_LOG_DIR;

  const file = (ts: number): string =>
    path.join(dir, `events-${new Date(ts).toISOString().slice(0, 10)}.jsonl`);
  const add = (fileTs: number, rec: unknown): void =>
    fs.appendFileSync(file(fileTs), `${JSON.stringify(rec)}\n`);
  const ev = (ts: number, kind: string, sessionId: string, address: string, roomId = "hub") => ({
    ts,
    kind,
    sessionId,
    address,
    roomId,
  });

  /**
   * The same digest with every file read in full: a leading day-file whose record has no
   * timestamp keeps the index from skipping anything after it.
   */
  async function fullScan(start: number, end: number) {
    const lead = path.join(dir, "events-2000-01-01.jsonl");
    fs.writeFileSync(lead, `{"kind":"none"}\n`);
    try {
      return await getActivityDigest(start, end, 400);
    } finally {
      fs.rmSync(lead);
    }
  }
  async function assertSame(end: number, note = ""): Promise<void> {
    const indexed = await getActivityDigest(end - DAY, end, 400);
    assert.deepEqual(
      indexed,
      await fullScan(end - DAY, end),
      `${note} ${new Date(end).toISOString()}`
    );
  }

  before(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "digest-index-"));
    process.env.EVENT_LOG_DIR = dir;
  });
  beforeEach(() => {
    clearLookbackFileSummaryCache();
    for (const f of fs.readdirSync(dir)) fs.rmSync(path.join(dir, f));
  });
  after(() => {
    clearLookbackFileSummaryCache();
    if (prev === undefined) delete process.env.EVENT_LOG_DIR;
    else process.env.EVENT_LOG_DIR = prev;
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("equals a full scan on messy random logs", async () => {
    for (let seed = 1; seed <= 4; seed++) {
      const rnd = seeded(seed);
      const pick = (n: number): number => Math.floor(rnd() * n);
      const byDay: { ts: number; line: string }[][] = Array.from({ length: DAYS }, () => []);
      const put = (ts: number, line: string): void => {
        // Some lines land in a neighbouring file, some out of order.
        const d = Math.floor((ts - FIRST_DAY) / DAY) + (rnd() < 0.002 ? pick(3) - 1 : 0);
        byDay[d]?.push({ ts: rnd() < 0.05 ? ts - pick(HOUR) : ts, line });
      };
      for (let i = 0; i < 160; i++) {
        const sid = `s${i}`;
        const address = i % 9 === 0 ? `guest:${pick(20)}` : `nq${pick(30)} aa`;
        let ts = FIRST_DAY + Math.floor(rnd() * DAYS * DAY);
        const start = ev(ts, "session_start", sid, address, `r${pick(4)}`);
        put(ts, JSON.stringify({ ...start, payload: { nimiqPay: rnd() < 0.3 } }));
        for (let n = pick(40); n > 0; n--) {
          ts += Math.floor(rnd() ** 4 * 8 * HOUR);
          const kinds = ["move_to", "chat", "place_block", "claim_block", "gameplay_nim_earned"];
          const rec = ev(ts, kinds[pick(5)]!, sid, address, rnd() < 0.1 ? "" : `r${pick(4)}`);
          const claimId = rnd() < 0.2 ? "" : `c${pick(400)}`;
          const line = JSON.stringify({ ...rec, payload: { claimId, amountLuna: `${pick(9000)}` } });
          put(ts, rnd() < 0.03 ? line.slice(0, pick(line.length)) : line);
        }
        if (rnd() < 0.8) put(ts + MIN, JSON.stringify(ev(ts + MIN, "session_end", sid, address, "")));
      }
      for (const [d, rows] of byDay.entries()) {
        fs.rmSync(file(FIRST_DAY + d * DAY), { force: true });
        if (d === 3) continue; // a removed day
        rows.sort((a, b) => a.ts - b.ts);
        fs.writeFileSync(file(FIRST_DAY + d * DAY), rows.map((r) => r.line).join("\n"));
      }
      clearLookbackFileSummaryCache();
      for (let h = 24; h <= DAYS * 24; h += 3 + pick(12)) {
        await assertSame(FIRST_DAY + h * HOUR + (h % 5 === 0 ? pick(HOUR) : 0), `seed ${seed}`);
      }
    }
  });

  it("follows a session that crosses several midnights, with its latest room", async () => {
    const t = FIRST_DAY + 23 * HOUR;
    add(t, ev(t, "session_start", "s", "nqa", "first"));
    add(t + DAY, ev(t + DAY, "move_to", "s", "nqa", "second"));
    const back = FIRST_DAY + 4 * DAY + 5 * HOUR;
    add(back, ev(back, "move_to", "s", "nqa", ""));
    add(back, ev(back + 3 * MIN, "move_to", "s", "nqa", ""));
    const end = FIRST_DAY + 4 * DAY + 8 * HOUR;
    const digest = await getActivityDigest(end - DAY, end, 400);
    assert.equal(digest.activePlayMsTotal, 8 * MIN);
    assert.equal(digest.topRooms[0]?.roomId, "second");
    await assertSame(end);
  });

  it("credits a gap that starts within one idle cap before the window", async () => {
    const start = FIRST_DAY + 2 * DAY;
    for (const before of [5 * MIN + 1, 5 * MIN, 5 * MIN - 1, 1]) {
      clearLookbackFileSummaryCache();
      fs.rmSync(file(start - DAY), { force: true });
      add(start - DAY, ev(start - before, "session_start", "s", "nqa"));
      const digest = await getActivityDigest(start, start + DAY, 400);
      assert.equal(digest.activePlayMsTotal, Math.max(0, 5 * MIN - before));
      await assertSame(start + DAY);
    }
  });

  it("sees today's file grow, late lines in an older file, and a file that goes away", async () => {
    const day0 = FIRST_DAY + HOUR;
    const today = FIRST_DAY + 4 * DAY;
    const end = today + 6 * HOUR;
    const digest = () => getActivityDigest(end - DAY, end, 400);
    add(day0, ev(day0, "session_start", "old", "nqa"));
    add(today, ev(today + HOUR, "session_start", "s", "nqb"));
    assert.equal((await digest()).newPlayers, 1);

    const line = JSON.stringify(ev(today + 2 * HOUR, "session_start", "s2", "nqc"));
    fs.appendFileSync(file(today), line.slice(0, 40));
    assert.equal((await digest()).uniquePlayers, 1);
    fs.appendFileSync(file(today), `${line.slice(40)}\n`);
    assert.equal((await digest()).newPlayers, 2);

    add(day0, ev(day0 + 1, "session_start", "old2", "nqb"));
    assert.equal((await digest()).newPlayers, 1);
    await assertSame(end);

    fs.renameSync(file(day0), `${file(day0)}.gz`);
    assert.equal((await digest()).newPlayers, 2);
    await assertSame(end);
  });

  it("reads an unchanged older file once", async () => {
    const day0 = FIRST_DAY + HOUR;
    const end = FIRST_DAY + 4 * DAY;
    add(day0, ev(day0, "session_start", "old", "nqa"));
    add(end - DAY, ev(end - HOUR, "session_start", "s", "nqa"));
    const stamp = new Date(end);
    fs.utimesSync(file(day0), stamp, stamp);
    assert.equal((await getActivityDigest(end - DAY, end, 400)).newPlayers, 0);
    // Same size and time, other content: only a second read could notice.
    const text = fs.readFileSync(file(day0), "utf8").replace("nqa", "nqz");
    fs.writeFileSync(file(day0), text);
    fs.utimesSync(file(day0), stamp, stamp);
    assert.equal((await getActivityDigest(end - DAY, end, 400)).newPlayers, 0);
  });

  it("reads a file with too many open sessions in full", async () => {
    const day0 = FIRST_DAY + HOUR;
    const end = FIRST_DAY + 4 * DAY;
    for (let i = 0; i <= SESSION_CARRY_MAX_PER_FILE; i++) {
      add(day0, ev(day0 + i, "session_start", `s${i}`, `nq${i}`));
    }
    add(day0 + DAY, ev(day0 + DAY, "session_end", "s1", "nq1"));
    for (const i of [0, 1, SESSION_CARRY_MAX_PER_FILE]) {
      add(end - DAY, ev(end - HOUR, "move_to", `s${i}`, `nq${i}`));
      add(end - DAY, ev(end - HOUR + MIN, "move_to", `s${i}`, `nq${i}`));
    }
    const digest = await getActivityDigest(end - DAY, end, 400);
    assert.equal(digest.activePlayMsTotal, 2 * 6 * MIN);
    await assertSame(end);
  });
});
