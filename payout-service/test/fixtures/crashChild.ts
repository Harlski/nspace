/**
 * Child process for `crashResend.test.ts`: one life of the payout service against a
 * fake chain kept in a file, so broadcasts survive a kill. No network, no keys.
 *
 * argv: dataDir chainFile action(single|priority|bulk|autobulk|flush|resume) stopAt
 */
import fs from "node:fs";
import type { AppConfig } from "../../src/config.js";
import type { ChainClient } from "../../src/chain/types.js";
import {
  drainQueueForTests,
  enqueuePayIntent,
  flushAllPendingPayoutsNow,
  initPayoutQueue,
  manualBulkPayoutPendingForRecipient,
  maybeAutoBulkStalePending,
  runReconcileForTests,
} from "../../src/queue.js";

const [dataDir, chainFile, action, stopAt] = process.argv.slice(2) as [
  string,
  string,
  string,
  string,
];
const recipient = "NQ97 4M1T 4TGD VC7F LHLQ Y2DY 425N 5CVH M02Y";

function reach(step: string): void {
  if (step === stopAt) process.kill(process.pid, "SIGKILL");
}

const append = fs.appendFileSync;
fs.appendFileSync = ((file: string, data: string, enc: BufferEncoding) => {
  append(file, data, enc);
  if (String(file).endsWith("nim-payout-sent.jsonl")) reach("after-history");
}) as typeof fs.appendFileSync;

function broadcast(hash: string, amountLuna: string): void {
  append(chainFile, `${JSON.stringify({ hash, amountLuna })}\n`);
}
function isOnChain(hash: string): boolean {
  return fs.existsSync(chainFile) && fs.readFileSync(chainFile, "utf8").includes(hash);
}

const client: ChainClient = {
  isSignerConfigured: () => true,
  getWalletBalanceLuna: async () => 10_000_000n,
  async sendPayout(opts) {
    // Distinct per build, like a real transaction with a new start height.
    const hash = `tx-${process.pid}-${process.hrtime.bigint()}`;
    reach("before-persist");
    opts.onSigned({ txHash: hash, signedTx: `${hash}|${opts.amountLuna}` });
    reach("before-broadcast");
    if (stopAt === "throw-unsent") throw new Error("network error");
    broadcast(hash, opts.amountLuna.toString());
    if (stopAt === "throw-sent") throw new Error("network error");
    reach("after-broadcast");
    await new Promise((r) => setTimeout(r, 5));
    reach("after-confirmation");
    return { txHash: hash, state: "included" };
  },
  async rebroadcast(signedTx) {
    const [hash, amountLuna] = signedTx.split("|") as [string, string];
    broadcast(hash, amountLuna);
  },
  getTransactionState: async (hash) => (isOnChain(hash) ? "included" : "unknown"),
};

initPayoutQueue(
  {
    dataDir,
    maxBackoffMs: 1000,
    deadLetterAfterAttempts: 50,
    autoBulkAfterMs: 1,
    autoBulkCheckIntervalMs: 300_000,
    reconcileIntervalMs: 0,
    unconfirmedReviewMs: 10_800_000,
  } as AppConfig,
  client
);

function enqueue(i: number): void {
  enqueuePayIntent({
    claimId: `claim-${i}`,
    recipientAddress: recipient,
    amountLuna: "100",
    roomId: "canvas",
    tileKey: `${i},0,0`,
    priority: action === "priority",
  });
}

if (action === "resume") {
  await drainQueueForTests();
  // One pass settles or re-broadcasts, the next settles what was re-broadcast.
  await runReconcileForTests();
  await runReconcileForTests();
  await drainQueueForTests();
  // A claim delivered again must not create a new payout.
  enqueue(0);
  await drainQueueForTests();
} else {
  const claims = action === "single" || action === "priority" ? 1 : 3;
  for (let i = 0; i < claims; i++) enqueue(i);
  try {
    if (action === "bulk") await manualBulkPayoutPendingForRecipient(recipient);
    else if (action === "autobulk") await maybeAutoBulkStalePending(Date.now() + 1000);
    else if (action === "flush") await flushAllPendingPayoutsNow();
    else await drainQueueForTests();
  } catch {
    // A send that reports an error; the jobs stay in the queue.
  }
}
process.exit(0);
