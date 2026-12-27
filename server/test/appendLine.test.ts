import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "append-line-"));
const paintLog = path.join(dir, "paint.jsonl");
const viewsLog = path.join(dir, "views.jsonl");
Object.assign(process.env, {
  EVENT_LOG_DIR: path.join(dir, "events"),
  PAYOUT_OUTBOX_DIR: path.join(dir, "outbox"),
  PIXEL_PAINT_LOG_FILE: paintLog,
  ANALYTICS_PAGE_VIEWS_FILE: viewsLog,
});
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));

const CUT = '{"ts":1,"kind":"chat","payl';

function parsed(file: string): Record<string, unknown>[] {
  return fs
    .readFileSync(file, "utf8")
    .split("\n")
    .flatMap((line) => {
      try {
        return [JSON.parse(line) as Record<string, unknown>];
      } catch {
        return [];
      }
    });
}

test("events after a line that was cut off stay readable", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-07-01T12:00:00Z") });
  const { logGameplayEvent } = await import("../src/eventLog.js");
  const file = path.join(process.env.EVENT_LOG_DIR!, "events-2026-07-01.jsonl");
  fs.mkdirSync(path.dirname(file));
  const before = `${JSON.stringify({ ts: 0, kind: "first" })}\n${CUT}`;
  fs.writeFileSync(file, before);
  logGameplayEvent("s", "A", "hub", "second", {});
  logGameplayEvent("s", "A", "hub", "third", {});
  assert.deepEqual(parsed(file).map((r) => r.kind), ["first", "second", "third"]);
  assert.ok(fs.readFileSync(file, "utf8").startsWith(`${before}\n`));
  // A complete file gets no empty line, and every day has its own file.
  t.mock.timers.tick(86_400_000);
  const next = path.join(process.env.EVENT_LOG_DIR!, "events-2026-07-02.jsonl");
  fs.writeFileSync(next, "{}\n");
  logGameplayEvent("s", "A", "hub", "fourth", {});
  assert.equal(fs.readFileSync(next, "utf8").split("\n").length, 3);
});

test("an event after a write that failed halfway stays readable", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-07-03T12:00:00Z") });
  const { logGameplayEvent } = await import("../src/eventLog.js");
  const file = path.join(process.env.EVENT_LOG_DIR!, "events-2026-07-03.jsonl");
  logGameplayEvent("s", "A", "hub", "first", {});
  const append = fs.appendFileSync;
  const mock = t.mock.method(fs, "appendFileSync", (f: string, text: string) => {
    append(f, text.slice(0, 20));
    throw new Error("ENOSPC");
  });
  assert.throws(() => logGameplayEvent("s", "A", "hub", "lost", {}), /ENOSPC/);
  mock.mock.restore();
  logGameplayEvent("s", "A", "hub", "second", {});
  assert.deepEqual(parsed(file).map((r) => r.kind), ["first", "second"]);
});

test("a reward added after a cut off outbox line survives a restart", async () => {
  const outbox = await import("../src/payoutOutbox.js");
  const file = path.join(process.env.PAYOUT_OUTBOX_DIR!, "outbox.jsonl");
  fs.mkdirSync(path.dirname(file));
  fs.writeFileSync(file, '{"claimId":"cut","recipientAddr');
  outbox.reloadOutboxFromDiskForTests();
  outbox.appendPayIntentToOutbox({ claimId: "next", recipientAddress: "A", amountLuna: 5n, roomId: "hub", tileKey: "1,2" });
  outbox.reloadOutboxFromDiskForTests();
  assert.deepEqual(outbox.listUndeliveredOutboxForTests().map((r) => r.claimId), ["next"]);

  // The same for the list of delivered rewards: the next one must not be sent again.
  fs.writeFileSync(path.join(path.dirname(file), "delivered-claim-ids.jsonl"), "older\ncu");
  await outbox.drainOutboxOnce(async () => ({ ok: true }));
  outbox.reloadOutboxFromDiskForTests();
  assert.equal(outbox.isClaimDeliveredForTests("next"), true);
});

test("pixel paints and page views after a cut off line stay readable", async () => {
  fs.writeFileSync(paintLog, CUT);
  fs.writeFileSync(viewsLog, CUT);
  const { logPixelPaint } = await import("../src/pixelPaintLog.js");
  const { getRecentAnalyticsPageViews, recordAnalyticsPageViewEvent } = await import(
    "../src/analyticsPageViews.js"
  );
  logPixelPaint(1, 2, 3, "A");
  recordAnalyticsPageViewEvent("A", null);
  assert.equal(parsed(paintLog).length, 1);
  assert.equal(getRecentAnalyticsPageViews(5).length, 1);
});
