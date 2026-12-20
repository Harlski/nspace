import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";

import { clearStatsV2Cache, getPlayerLifespan, getStatsV2, isBuildKind } from "../src/statsV2.js";

const DAY = 86_400_000;
const D0 = Date.parse("2026-03-02T00:00:00Z"); // a Monday

function day(i: number): string {
  return new Date(D0 + i * DAY).toISOString().slice(0, 10);
}

describe("stats 2.0", () => {
  let dir = "";
  let prev: string | undefined;

  function write(i: number, recs: Record<string, unknown>[]): void {
    fs.appendFileSync(
      path.join(dir, `events-${day(i)}.jsonl`),
      recs.map((r) => JSON.stringify(r)).join("\n") + "\n"
    );
  }
  function session(i: number, address: string, sid: string, minute: number, extra: Record<string, unknown>[] = []) {
    const t = D0 + i * DAY + minute * 60_000;
    write(i, [
      { ts: t, kind: "session_start", sessionId: sid, address, roomId: "hub", payload: address === "NQ11 AAAA" ? { nimiqPay: true } : undefined },
      { ts: t + 60_000, kind: "move_to", sessionId: sid, address, roomId: "hub" },
      { ts: t + 120_000, kind: "claim_block", sessionId: sid, address, roomId: "hub", payload: { amountLuna: "100000" } },
      ...extra.map((e, k) => ({ ts: t + 150_000 + k, sessionId: sid, address, roomId: "hub", ...e })),
      // 20 idle minutes before leaving: only 5 count as active.
      { ts: t + 22 * 60_000, kind: "session_end", sessionId: sid, address, roomId: "hub", durationMs: 22 * 60_000 },
    ]);
  }

  before(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "nspace-statsv2-"));
    prev = process.env.EVENT_LOG_DIR;
    process.env.EVENT_LOG_DIR = dir;
    clearStatsV2Cache();
    // Day 0: A (Pay) and B. Day 1: A again, C new. Day 2: B.
    session(0, "NQ11 AAAA", "s1", 60, [{ kind: "chat", payload: { text: "hi" } }, { kind: "place_block" }]);
    session(0, "NQ22 BBBB", "s2", 61, [{ kind: "recolor_base_floor" }]);
    write(0, [{ ts: D0 + 3 * 3_600_000, kind: "nim_payout_sent", sessionId: "w", address: "NQ11 AAAA", roomId: "", payload: { txHash: "t1", amountLuna: "250000" } }]);
    session(1, "NQ11AAAA", "s3", 600);
    session(1, "NQ33 CCCC", "s4", 600);
    session(1, "guest:x", "s5", 600);
    session(2, "NQ22 BBBB", "s6", 30);
  });

  after(() => {
    clearStatsV2Cache();
    if (prev === undefined) delete process.env.EVENT_LOG_DIR;
    else process.env.EVENT_LOG_DIR = prev;
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("classifies build actions, not walking", () => {
    assert.equal(isBuildKind("place_block"), true);
    assert.equal(isBuildKind("recolor_base_floor"), true);
    assert.equal(isBuildKind("design_stamped"), true);
    assert.equal(isBuildKind("move_to"), false);
    assert.equal(isBuildKind("claim_block"), false);
  });

  it("totals one day", async () => {
    const s = await getStatsV2(day(0), day(0));
    assert.equal(s.totals.players, 2);
    assert.equal(s.totals.newPlayers, 2);
    assert.equal(s.totals.blocksMined, 2);
    assert.equal(s.totals.buildActions, 2);
    assert.equal(s.totals.chats, 1);
    assert.equal(s.totals.payouts, 1);
    assert.equal(s.totals.payoutNim, "2.50000");
    assert.equal(s.totals.payPlayers, 1);
    assert.equal(s.totals.peakActive, 2);
    // Each session: 1 + 1 + (0.5 min to extras) + capped 5 min idle gap.
    assert.ok(s.totals.activeMs > 0 && s.totals.activeMs < 2 * 22 * 60_000);
    assert.equal(s.totals.avgSessionMs, 22 * 60_000);
  });

  it("merges days: spaced and compact addresses are one player; guests apart", async () => {
    const s = await getStatsV2(day(0), day(2));
    assert.equal(s.totals.players, 3);
    assert.equal(s.totals.newPlayers, 3);
    assert.equal(s.totals.guests, 1);
    assert.equal(s.totals.multiDayPlayers, 2);
    assert.equal(s.daily.length, 3);
    assert.deepEqual(s.daily.map((d) => d.newPlayers), [2, 1, 0]);
    assert.equal(s.heatmap[1]![1], 2); // Monday 01:00 UTC
    const a = s.players.find((p) => p.walletId === "NQ11AAAA");
    assert.equal(a?.daysActive, 2);
    assert.equal(a?.firstSeen, day(0));
  });

  it("counts returning players and the previous period", async () => {
    const s = await getStatsV2(day(1), day(1));
    assert.equal(s.totals.players, 2);
    assert.equal(s.totals.newPlayers, 1);
    assert.equal(s.totals.returningPlayers, 1);
    assert.equal(s.previous.from, day(0));
    assert.equal(s.previous.totals.players, 2);
  });

  it("retention: A came back next day, B within 7 days", async () => {
    const s = await getStatsV2(day(0), day(0));
    assert.deepEqual(s.retention.nextDay, { cohort: 2, returned: 1 });
    assert.deepEqual(s.retention.within7Days, { cohort: 2, returned: 2 });
  });

  it("lifespan: C's single brief mining visit is a short stay, A and B are not", async () => {
    const s = await getStatsV2(day(0), day(2));
    assert.equal(s.lifespan.cohort, 3);
    assert.equal(s.lifespan.shortStays, 1);
    assert.equal(s.lifespan.upToWeek, 2);
    assert.equal(s.lifespan.shortStayBlocksMined, 1);
    const byId = new Map(s.players.map((p) => [p.walletId, p.shortStay]));
    assert.ok(byId.get("NQ33CCCC")! >= 80, `C scored ${byId.get("NQ33CCCC")}`);
    // A came back and chatted and built: clearly lower, though short sessions keep it mid-range.
    assert.ok(byId.get("NQ11AAAA")! <= byId.get("NQ33CCCC")! - 25, `A scored ${byId.get("NQ11AAAA")}`);

    const c = await getPlayerLifespan("NQ33 CCCC");
    assert.equal(c.isShortStay, true);
    assert.equal(c.daysActive, 1);
    assert.equal(c.firstSeen, day(1));
    const a = await getPlayerLifespan("nq11 aaaa");
    assert.equal(a.isShortStay, false);
    assert.equal(a.daysActive, 2);
    assert.equal(a.payoutNim, "2.50000");
    const none = await getPlayerLifespan("NQ99 ZZZZ");
    assert.equal(none.daysActive, 0);
    assert.equal(none.shortStay, 0);
  });

  it("starts an over-long range at the oldest log", async () => {
    const s = await getStatsV2("2025-01-01", day(2));
    assert.equal(s.from, day(0));
    assert.equal(s.dataStart, day(0));
  });
});
