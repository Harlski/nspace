import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";

import {
  clearAnalyticsOverviewCache,
  getEventLogAnalyticsSnapshot,
} from "../src/eventLogAnalytics.js";

const DAY = 86_400_000;

function dayFile(dir: string, ts: number): string {
  return path.join(dir, `events-${new Date(ts).toISOString().slice(0, 10)}.jsonl`);
}

function start(dir: string, fileTs: number, ts: number, address: string): void {
  fs.appendFileSync(
    dayFile(dir, fileTs),
    `${JSON.stringify({ ts, kind: "session_start", sessionId: `${address}-${ts}`, address, roomId: "hub" })}\n`
  );
}

describe("overview lookback index", () => {
  let dir = "";
  const saved: Record<string, string | undefined> = {};
  const now = Date.now();
  const todayStart = now - (now % DAY);
  const window = { fromTs: todayStart, toTs: todayStart + DAY - 1 };

  before(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "nspace-lookback-"));
    for (const k of ["EVENT_LOG_DIR", "ANALYTICS_OVERVIEW_CACHE_TTL_MS", "ANALYTICS_IDENTICON_STUB"]) {
      saved[k] = process.env[k];
    }
    process.env.EVENT_LOG_DIR = dir;
    process.env.ANALYTICS_OVERVIEW_CACHE_TTL_MS = "0";
    process.env.ANALYTICS_IDENTICON_STUB = "1";
    clearAnalyticsOverviewCache();
  });

  after(() => {
    clearAnalyticsOverviewCache();
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("an older day's sign-in keeps a wallet from counting as first-time", async () => {
    start(dir, todayStart - 3 * DAY, todayStart - 3 * DAY + 1000, "NQ-A");
    start(dir, now, todayStart + 1000, "NQ-A");
    start(dir, now, todayStart + 2000, "NQ-B");
    const snap = await getEventLogAnalyticsSnapshot(1, 300, 300, window);
    assert.equal(snap.uniqueVisitors, 2);
    assert.equal(snap.firstTimeLogins, 1);
  });

  it("re-reads an older file after it changes", async () => {
    start(dir, todayStart - 3 * DAY, todayStart - 3 * DAY + 5000, "NQ-B");
    const snap = await getEventLogAnalyticsSnapshot(1, 300, 300, window);
    assert.equal(snap.firstTimeLogins, 0);
  });

  it("reads an older file in full when it holds an event inside the window", async () => {
    // Written to yesterday's file but stamped inside today's window.
    start(dir, todayStart - DAY, todayStart + 3000, "NQ-C");
    const snap = await getEventLogAnalyticsSnapshot(1, 300, 300, window);
    assert.equal(snap.uniqueVisitors, 3);
    assert.equal(snap.firstTimeLogins, 1);
  });
});
