import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import type { ChainClient, TxLifecycleState } from "../src/chain/types.js";
import type { AppConfig } from "../src/config.js";
import {
  setMiningBannedWalletsForTests,
  stopMiningBanGateForTests,
} from "../src/miningBanGate.js";
import {
  drainQueueForTests,
  enqueuePayIntent,
  initPayoutQueue,
  manualBulkPayoutPendingForRecipient,
  resetQueueForTests,
  runProcessorTickForTests,
  runReconcileForTests,
} from "../src/queue.js";

const recipient = "NQ97 4M1T 4TGD VC7F LHLQ Y2DY 425N 5CVH M02Y";
type Row = Record<string, unknown>;

type Hooks = {
  /** Runs once the transaction is recorded; throwing is an ambiguous failure. */
  beforeBroadcast?: () => void;
  whileConfirming?: () => Promise<void>;
  hash?: () => string;
  sendState?: TxLifecycleState;
  lookup?: () => TxLifecycleState;
};

/** Fake chain that records every transaction that reached the network. */
function fakeChain(hooks: Hooks) {
  const broadcasts: string[] = [];
  let seq = 0;
  const client: ChainClient = {
    isSignerConfigured: () => true,
    getWalletBalanceLuna: async () => 1_000_000n,
    async sendPayout(opts) {
      seq += 1;
      const hash = hooks.hash?.() ?? `tx-${seq}`;
      opts.onSigned({ txHash: hash, signedTx: hash });
      hooks.beforeBroadcast?.();
      broadcasts.push(hash);
      await hooks.whileConfirming?.();
      return { txHash: hash, state: hooks.sendState ?? "included" };
    },
    async rebroadcast(signedTx) {
      broadcasts.push(signedTx);
    },
    getTransactionState: async (hash) =>
      hooks.lookup?.() ?? (broadcasts.includes(hash) ? "included" : "unknown"),
  };
  return { client, broadcasts };
}

function start(t: test.TestContext, client: ChainClient, queue?: Row[]) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "payout-guard-"));
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
  const queueFile = path.join(dataDir, "nim-payout-pending.json");
  if (queue) fs.writeFileSync(queueFile, JSON.stringify(queue));
  const restart = (): void => {
    resetQueueForTests();
    initPayoutQueue(
      {
        dataDir,
        maxBackoffMs: 1000,
        deadLetterAfterAttempts: 50,
        autoBulkAfterMs: 0,
        unconfirmedReviewMs: 10_800_000,
      } as AppConfig,
      client
    );
  };
  restart();
  return {
    restart,
    disk: () => JSON.parse(fs.readFileSync(queueFile, "utf8")) as Row[],
    log: (name: string): Row[] => {
      const file = path.join(dataDir, name);
      if (!fs.existsSync(file)) return [];
      const lines = fs.readFileSync(file, "utf8").split("\n").filter(Boolean);
      return lines.map((l) => JSON.parse(l) as Row);
    },
  };
}

function enqueue(claimId: string, tileKey = "1,1,0"): boolean {
  return enqueuePayIntent({
    claimId,
    recipientAddress: recipient,
    amountLuna: "100",
    roomId: "canvas",
    tileKey,
  }).duplicate;
}

function storedRow(id: string, extra: Row): Row {
  return {
    id,
    claimId: `claim-${id}`,
    recipientAddress: recipient,
    amountLuna: "100",
    createdAt: 1,
    attempts: 0,
    nextRetryAt: 1,
    roomId: "canvas",
    tileKey: "1,1,0",
    ...extra,
  };
}

for (const failing of ["writeFileSync", "fsyncSync", "renameSync"] as const) {
  test(`a transaction that cannot be stored (${failing}) is not broadcast`, async (t) => {
    const chain = fakeChain({});
    const svc = start(t, chain.client);
    enqueue("c1");
    enqueue("c2");
    const broken = t.mock.method(fs, failing, () => {
      throw new Error("disk full");
    });
    await runProcessorTickForTests();
    await assert.rejects(manualBulkPayoutPendingForRecipient(recipient), /disk full/);
    assert.deepEqual(chain.broadcasts, []);

    broken.mock.restore();
    await drainQueueForTests();
    assert.equal(chain.broadcasts.length, 2, "both paid once the disk works again");
    assert.equal(svc.log("nim-payout-sent.jsonl").length, 2);
    assert.deepEqual(svc.disk(), []);
  });
}

test("the stored transaction is synced to disk before the broadcast", async (t) => {
  let syncs = 0;
  let syncsAtBroadcast = 0;
  const fsync = fs.fsyncSync;
  t.mock.method(fs, "fsyncSync", (fd: number) => {
    syncs += 1;
    fsync(fd);
  });
  const chain = fakeChain({
    beforeBroadcast: () => {
      syncsAtBroadcast = syncs;
    },
  });
  start(t, chain.client);
  enqueue("c1");
  syncs = 0;
  await drainQueueForTests();
  // Queue file, its directory, accepted claim ids.
  assert.equal(syncsAtBroadcast, 3);
});

test("other writes and a reconcile pass during the wait keep the stored transaction", async (t) => {
  let onDisk: Row[] = [];
  const chain = fakeChain({
    whileConfirming: async () => {
      enqueue("c2");
      onDisk = svc.disk();
      await runReconcileForTests();
    },
  });
  const svc = start(t, chain.client);
  enqueue("c1");
  await runProcessorTickForTests();
  assert.deepEqual(
    onDisk.map((r) => [r.claimId, r.status, r.txHash]),
    [
      ["c1", "awaiting_confirmation", "tx-1"],
      ["c2", "pending", undefined],
    ]
  );
  assert.equal(svc.log("nim-payout-sent.jsonl").length, 1, "settled once");
});

test("bulk: every paid job is stored with the one transaction, a held job is not", async (t) => {
  t.after(stopMiningBanGateForTests);
  setMiningBannedWalletsForTests([recipient]);
  let onDisk: Row[] = [];
  const chain = fakeChain({
    beforeBroadcast: () => {
      onDisk = svc.disk();
      throw new Error("network error");
    },
  });
  const svc = start(t, chain.client);
  enqueue("held", "1,1,0");
  enqueue("a", "reward-a");
  enqueue("b", "reward-b");
  await manualBulkPayoutPendingForRecipient(recipient);
  assert.deepEqual(
    onDisk.map((r) => [r.claimId, r.status, r.txHash, r.bulkTotalLuna]),
    [
      ["held", "pending", undefined, undefined],
      ["a", "awaiting_confirmation", "tx-1", "200"],
      ["b", "awaiting_confirmation", "tx-1", "200"],
    ]
  );
  svc.restart();
  await drainQueueForTests();
  await runReconcileForTests();
  await runReconcileForTests();
  assert.deepEqual(chain.broadcasts, ["tx-1"]);
  assert.deepEqual(svc.disk().map((r) => r.claimId), ["held"]);
  assert.equal(svc.log("nim-payout-manual-bulk.jsonl").length, 1);
});

test("a send error after signing repeats the same transaction, never a new one", async (t) => {
  let visible = false;
  const chain = fakeChain({
    beforeBroadcast: () => {
      throw new Error("network error");
    },
    lookup: () => (visible ? "included" : "unknown"),
  });
  const svc = start(t, chain.client);
  enqueue("c1");
  await drainQueueForTests();
  await runReconcileForTests();
  svc.restart();
  await drainQueueForTests();
  await runReconcileForTests();
  assert.deepEqual(chain.broadcasts, ["tx-1", "tx-1"]);

  visible = true;
  assert.equal((await runReconcileForTests()).finalized, 1);
  assert.equal(svc.log("nim-payout-sent.jsonl").length, 1);
  assert.equal(enqueue("c1"), true);
});

test("a transaction that stays unknown goes to review, an expired one is paid again", async (t) => {
  let state: TxLifecycleState = "unknown";
  const chain = fakeChain({ sendState: "pending", lookup: () => state });
  const svc = start(t, chain.client);
  enqueue("lost");
  await drainQueueForTests();
  const later = Date.now() + 10_800_001;

  // Without a review record the job must not disappear from the queue.
  const append = t.mock.method(fs, "appendFileSync", () => {
    throw new Error("disk full");
  });
  assert.equal((await runReconcileForTests(later)).escalated, 0);
  append.mock.restore();
  assert.equal((await runReconcileForTests(later)).escalated, 1);
  assert.equal(svc.log("nim-payout-needs-review.jsonl")[0]?.txHash, "tx-1");
  assert.deepEqual(chain.broadcasts, ["tx-1"]);

  state = "expired";
  enqueue("expired");
  await drainQueueForTests();
  assert.equal((await runReconcileForTests()).reQueued, 1);
  assert.equal(svc.disk()[0]?.txHash, undefined);
  await drainQueueForTests();
  assert.deepEqual(chain.broadcasts, ["tx-1", "tx-2", "tx-3"]);
});

test("queue file of an earlier version", async (t) => {
  const chain = fakeChain({});
  const svc = start(t, chain.client, [
    storedRow("unsure", { status: "processing" }),
    storedRow("unsent", { status: "pending" }),
    storedRow("parked", {
      status: "awaiting_confirmation",
      txHash: "old",
      sentAt: Date.now(),
    }),
  ]);
  assert.deepEqual(
    svc.log("nim-payout-needs-review.jsonl").map((r) => r.claimId),
    ["claim-unsure"]
  );
  await drainQueueForTests();
  await runReconcileForTests();
  assert.deepEqual(chain.broadcasts, ["tx-1"], "only the unsent job is paid");
  assert.deepEqual(svc.disk().map((r) => r.id), ["parked"]);
  svc.restart();
  assert.equal(enqueue("claim-unsure"), true);
  assert.equal(svc.log("nim-payout-needs-review.jsonl").length, 1);
});

test("two jobs never settle on one identical transaction", async (t) => {
  let hash = "same";
  const chain = fakeChain({ sendState: "pending", hash: () => hash });
  const svc = start(t, chain.client);
  enqueue("c1");
  enqueue("c2", "2,2,0");
  await runProcessorTickForTests();
  await runProcessorTickForTests();
  assert.deepEqual(chain.broadcasts, ["same"]);
  // Jobs created in the same millisecond are picked by random id, so either can be first.
  assert.deepEqual(
    svc.disk().map((r) => r.status).sort(),
    ["awaiting_confirmation", "pending"]
  );
  hash = "other";
  await drainQueueForTests();
  assert.deepEqual(chain.broadcasts, ["same", "other"]);
});
