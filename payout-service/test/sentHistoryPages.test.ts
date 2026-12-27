import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import type { AppConfig } from "../src/config.js";
import { initHistoryPaths, listSentHistorySince } from "../src/history.js";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "sent-history-pages-"));
const file = path.join(dataDir, "nim-payout-sent.jsonl");
initHistoryPaths({ dataDir } as AppConfig);
test.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

let seed = 7;
function rnd(n: number): number {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return Math.floor((seed / 0x80000000) * n);
}

let id = 0;
function line(sentAt: number, extra: Record<string, unknown> = {}): string {
  id += 1;
  return JSON.stringify({
    sentAt,
    enqueuedAt: sentAt - 5,
    recipient: `synthetic-${id % 7}`,
    amountLuna: String(id),
    txHash: `tx-${id}`,
    claimId: `claim-${id}`,
    roomId: id % 5 ? "hub" : undefined,
    tileKey: id % 6 ? "1,2" : "",
    ...extra,
  });
}

/** Late, equal and repeated times, repeated claims, unfinished and invalid lines. */
function randomLines(n: number): string[] {
  return Array.from({ length: n }, () => {
    const kind = rnd(20);
    if (kind === 0) return '{"sentAt":12,"recip';
    if (kind === 1) return "";
    if (kind === 2) return line(rnd(500), { amountLuna: "x" });
    if (kind === 3) return line(rnd(500), { claimId: `claim-${rnd(id + 1)}` });
    if (kind === 4) return line(rnd(500), { claimId: undefined });
    return line(rnd(500), { manualBulk: rnd(3) === 0 });
  });
}

/** Reads the whole file for every page. */
function expectedPage(sinceMs: number, limit: number): unknown[] {
  if (!fs.existsSync(file)) return [];
  const rows = [];
  for (const raw of fs.readFileSync(file, "utf8").split("\n")) {
    try {
      const o = JSON.parse(raw);
      if (o.txHash && /^\d+$/.test(o.amountLuna)) rows.push(o);
    } catch {
      /* skip */
    }
  }
  return rows
    .filter((o) => o.sentAt >= sinceMs)
    .sort((a, b) => a.sentAt - b.sentAt)
    .slice(0, limit)
    .map((o) => ({ ...o, roomId: o.roomId || "unknown", tileKey: o.tileKey || "unknown" }));
}

function page(sinceMs: number, limit: number): unknown[] {
  return JSON.parse(JSON.stringify(listSentHistorySince(sinceMs, limit)));
}

test("pages match a full read while the file is appended to, replaced, truncated or removed", () => {
  for (let round = 0; round < 60; round++) {
    fs.writeFileSync(file, randomLines(rnd(300)).join("\n") + "\n");
    let since = 0;
    for (let step = 0; step < 25; step++) {
      const limit = 1 + rnd(40);
      const got = page(since, limit);
      assert.deepEqual(got, expectedPage(since, limit), `round ${round} step ${step}`);
      since =
        rnd(4) === 0 || got.length < limit
          ? rnd(500)
          : (got.at(-1) as { sentAt: number }).sentAt + 1;
      const change = rnd(12);
      if (change === 0) fs.appendFileSync(file, line(rnd(500)) + "\n");
      if (change === 1) fs.appendFileSync(file, line(rnd(500)).slice(0, 30));
      if (change === 2 && fs.existsSync(file)) {
        fs.truncateSync(file, rnd(fs.statSync(file).size + 1));
      }
      if (change === 3) {
        fs.writeFileSync(`${file}.new`, randomLines(rnd(300)).join("\n") + "\n");
        fs.renameSync(`${file}.new`, file);
      }
      if (change === 4) fs.rmSync(file, { force: true });
    }
  }
});

test("a replaced file with the same size and time is read again", () => {
  const time = new Date(1_000_000);
  fs.writeFileSync(file, `${line(1, { txHash: "tx-a" })}\n${line(2)}\n`);
  fs.utimesSync(file, time, time);
  assert.equal(listSentHistorySince(0, 1)[0]!.txHash, "tx-a");
  fs.writeFileSync(`${file}.new`, fs.readFileSync(file, "utf8").replace("tx-a", "tx-b"));
  fs.utimesSync(`${file}.new`, time, time);
  fs.renameSync(`${file}.new`, file);
  assert.equal(listSentHistorySince(0, 1)[0]!.txHash, "tx-b");
});

test("one pass reads the file once and keeps nothing after the last page", (t) => {
  fs.writeFileSync(file, Array.from({ length: 95 }, (_, i) => line(i)).join("\n") + "\n");
  const read = t.mock.method(fs, "readFileSync");
  const pass = (): number => {
    let since = 0;
    let rows = 0;
    for (;;) {
      const got = listSentHistorySince(since, 10);
      rows += got.length;
      if (got.length < 10) return rows;
      since = got.at(-1)!.sentAt + 1;
    }
  };
  assert.equal(pass(), 95);
  assert.equal(read.mock.callCount(), 1);
  assert.equal(pass(), 95);
  assert.equal(read.mock.callCount(), 2);
});

test("a failed read is not kept", (t) => {
  fs.writeFileSync(file, `${line(1)}\n${line(2)}\n`);
  const read = t.mock.method(fs, "readFileSync", () => {
    throw new Error("EIO");
  });
  assert.deepEqual(listSentHistorySince(0, 1), []);
  read.mock.restore();
  assert.equal(listSentHistorySince(0, 1).length, 1);
});

test("rows are released when a caller stops halfway", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  fs.writeFileSync(file, `${line(1)}\n${line(2)}\n`);
  const read = t.mock.method(fs, "readFileSync");
  listSentHistorySince(0, 1);
  listSentHistorySince(0, 1);
  assert.equal(read.mock.callCount(), 1);
  t.mock.timers.tick(60_000);
  listSentHistorySince(0, 1);
  assert.equal(read.mock.callCount(), 2);
});
