import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createFakeChainClient } from "../src/chain/fakeClient.js";
import type { AppConfig } from "../src/config.js";
import {
  drainQueueForTests,
  enqueuePayIntent,
  initPayoutQueue,
  manualBulkPayoutPendingForRecipient,
  resetQueueForTests,
} from "../src/queue.js";

const recipient = "NQ97 4M1T 4TGD VC7F LHLQ Y2DY 425N 5CVH M02Y";
const QUEUE = "nim-payout-pending.json";
const SENT = "nim-payout-sent.jsonl";
const RECIPIENT = `nim-payout-recipient-sent/${recipient.replace(/ /g, "")}.jsonl`;
const BULK = "nim-payout-manual-bulk.jsonl";
const DEAD = "nim-payout-dead-letter.jsonl";
const REVIEW = "nim-payout-needs-review.jsonl";

/** One complete line and one that was cut off by a crash. */
const CUT_OFF = '{"old":1}\n{"cut":"of';

function setup(t: test.TestContext, files: Record<string, string>, failSends = false) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "payout-tail-"));
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dataDir, "nim-payout-recipient-sent"));
  const file = (name: string) => path.join(dataDir, name);
  for (const [name, body] of Object.entries(files)) fs.writeFileSync(file(name), body);
  const chain = createFakeChainClient(
    failSends
      ? {
          onSend: () => {
            throw new Error("simulated failure");
          },
        }
      : undefined
  );
  return {
    chain,
    file,
    start: () => {
      resetQueueForTests();
      initPayoutQueue(
        {
          dataDir,
          maxBackoffMs: 1000,
          deadLetterAfterAttempts: 1,
          autoBulkAfterMs: 0,
        } as AppConfig,
        chain
      );
    },
    /** Claim ids of all readable lines. */
    claims: (name: string): unknown[] =>
      fs
        .readFileSync(file(name), "utf8")
        .split("\n")
        .flatMap((l) => {
          try {
            return [(JSON.parse(l) as { claimId?: string }).claimId];
          } catch {
            return [];
          }
        }),
  };
}

function enqueue(claimId: string): void {
  enqueuePayIntent({
    claimId,
    recipientAddress: recipient,
    amountLuna: "100",
    roomId: "canvas",
    tileKey: "1,1,0",
  });
}

test("a cut-off last line does not swallow the next one: sent history, recipient, bulk", async (t) => {
  const svc = setup(t, { [SENT]: CUT_OFF, [RECIPIENT]: CUT_OFF, [BULK]: CUT_OFF });
  svc.start();
  enqueue("c1");
  await manualBulkPayoutPendingForRecipient(recipient);
  assert.deepEqual(svc.claims(SENT), [undefined, "c1"]);
  assert.deepEqual(svc.claims(RECIPIENT), [undefined, "c1"]);
  // The old line and the new bulk entry.
  assert.equal(svc.claims(BULK).length, 2);
});

test("a cut-off last line does not swallow the next one: dead letter", async (t) => {
  const svc = setup(t, { [DEAD]: CUT_OFF }, true);
  svc.start();
  enqueue("c1");
  await drainQueueForTests();
  assert.deepEqual(svc.claims(DEAD), [undefined, "c1"]);
});

test("a cut-off last line does not swallow the next one: needs review", (t) => {
  const unsure = {
    id: "a",
    claimId: "c1",
    recipientAddress: recipient,
    amountLuna: "100",
    createdAt: 1,
    status: "processing",
    roomId: "canvas",
    tileKey: "1,1,0",
  };
  const svc = setup(t, { [REVIEW]: CUT_OFF, [QUEUE]: JSON.stringify([unsure]) });
  svc.start();
  assert.deepEqual(svc.claims(REVIEW), [undefined, "c1"]);
});

test("a complete last line without its line end stays readable", async (t) => {
  const svc = setup(t, { [SENT]: '{"claimId":"old"}' });
  svc.start();
  enqueue("c1");
  await drainQueueForTests();
  assert.deepEqual(svc.claims(SENT), ["old", "c1"]);
});

test("a send after a cut-off line is still known as settled at the start", async (t) => {
  const svc = setup(t, { [SENT]: CUT_OFF });
  svc.start();
  enqueue("c1");
  const older = fs.readFileSync(svc.file(QUEUE), "utf8");
  await drainQueueForTests();
  fs.writeFileSync(svc.file(QUEUE), older);
  svc.start();
  await drainQueueForTests();
  assert.equal(svc.chain.sends.length, 1);
});

test("a failed append does not swallow the next line", async (t) => {
  const svc = setup(t, {});
  svc.start();
  enqueue("c1");
  await drainQueueForTests();
  const append = fs.appendFileSync;
  const broken = t.mock.method(fs, "appendFileSync", ((f: string, line: string) => {
    if (f !== svc.file(SENT)) return append(f, line);
    append(f, line.slice(0, 20));
    throw new Error("disk full");
  }) as typeof fs.appendFileSync);
  enqueue("c2");
  await drainQueueForTests();
  broken.mock.restore();
  enqueue("c3");
  await drainQueueForTests();
  assert.deepEqual(svc.claims(SENT), ["c1", "c3"]);
});

test("the history is on disk before the queue file drops the jobs, once per bulk", async (t) => {
  const svc = setup(t, {});
  svc.start();
  enqueue("c1");
  enqueue("c2");
  const paths = new Map<number, string>();
  const steps: string[] = [];
  const { openSync, fsyncSync, renameSync } = fs;
  t.mock.method(fs, "openSync", ((f: string, ...rest: []) => {
    const fd = openSync(f, ...rest);
    paths.set(fd, f);
    return fd;
  }) as typeof fs.openSync);
  t.mock.method(fs, "fsyncSync", (fd: number) => {
    fsyncSync(fd);
    if (paths.get(fd) === svc.file(SENT)) steps.push("history synced");
  });
  t.mock.method(fs, "renameSync", (from: string, to: string) => {
    renameSync(from, to);
    if (to === svc.file(QUEUE)) {
      const left = (JSON.parse(fs.readFileSync(to, "utf8")) as unknown[]).length;
      steps.push(`queue with ${left}`);
    }
  });
  await manualBulkPayoutPendingForRecipient(recipient);
  assert.deepEqual(steps, ["queue with 2", "history synced", "queue with 0"]);
});

test("a history file that was moved away does not block the queue", async (t) => {
  const svc = setup(t, {});
  svc.start();
  const rename = fs.renameSync;
  enqueue("c1");
  const append = fs.appendFileSync;
  const moved = t.mock.method(fs, "appendFileSync", ((f: string, line: string) => {
    append(f, line);
    if (f === svc.file(SENT)) rename(f, `${f}.moved`);
  }) as typeof fs.appendFileSync);
  await drainQueueForTests();
  moved.mock.restore();
  enqueue("c2");
  await drainQueueForTests();
  assert.deepEqual(svc.claims(SENT), ["c2"]);
  assert.equal(fs.readFileSync(svc.file(QUEUE), "utf8"), "[]");
});
