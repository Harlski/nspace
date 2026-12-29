import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { AppConfig } from "./config.js";
import { LUNA_PER_NIM } from "./config.js";
import { appendLine, fsyncPath, syncAppendedLines } from "./appendLine.js";
import type {
  ChainClient,
  PayoutSendResult,
  SignedPayoutTx,
  TxLifecycleState,
} from "./chain/types.js";
import { isDeadState, isValueMovingState } from "./chain/types.js";
import { adjustBalanceCacheAfterPayout } from "./balance.js";
import {
  appendManualBulkPayoutLogEntry,
  appendSentHistoryLine,
  canonicalizeNimAddress,
  filterPayablePendingJobs,
  getPendingPayoutQueueTotals as computePendingQueueTotals,
  getPendingPayoutSnapshotForWallet,
  getPublicPendingPayoutAdminPanelSnapshot,
  getPublicPendingPayoutSnapshot,
  getPublicPendingPayoutSummary,
  initHistoryPaths,
  MANUAL_BULK_PAYOUT_TX_MESSAGE,
  normalizeNimWalletId,
  readSentJobIds,
  type PublicPendingPayoutSnapshot,
  type PublicPendingPayoutSummary,
  type WalletPendingPayoutDetail,
} from "./history.js";
import {
  getWalletEarningsSummary,
  isEarningsIndexReady,
  type WalletEarningsSummary,
} from "./earningsIndex.js";
import {
  notifyPayoutDeadLetterAnalytics,
  notifyPayoutSentAnalytics,
} from "./analyticsCallback.js";
import {
  isMiningPayoutHeldForBannedWallet,
  refreshMiningBannedWallets,
} from "./miningBanGate.js";

export type PayIntentBody = {
  claimId: string;
  recipientAddress: string;
  amountLuna?: string;
  roomId: string;
  tileKey: string;
  txMessage?: string;
  /** When true, this job is selected before any normal pending job. */
  priority?: boolean;
};

export type PayoutJobStatus =
  | "pending"
  | "processing"
  /** Broadcast on-chain (or possibly so) but not yet confirmed. Never paid with a new
   *  transaction; the reconciliation pass finalizes it once the transaction settles
   *  (or re-queues it only if the transaction provably died). */
  | "awaiting_confirmation"
  | "completed"
  | "dead_letter";

export type PayoutJob = {
  id: string;
  claimId: string;
  recipientAddress: string;
  amountLuna: bigint;
  createdAt: number;
  sentAt?: number;
  attempts: number;
  nextRetryAt: number;
  status: PayoutJobStatus;
  lastError?: string;
  /** Stored on disk before the transaction is broadcast. */
  txHash?: string;
  /** Kept only while it is uncertain whether `txHash` reached the network, so that the
   *  same transaction can be broadcast again. */
  signedTx?: string;
  roomId: string;
  tileKey: string;
  txMessage?: string;
  /** Strict high lane: oldest ready priority job beats every normal job. */
  priority?: boolean;
  /** Set when the job is broadcast as part of a combined bulk transaction, so the
   *  reconciliation pass can record it with bulk metadata on confirmation. */
  manualBulk?: boolean;
  bulkTotalLuna?: string;
};

type SerializedJob = Omit<PayoutJob, "amountLuna"> & { amountLuna: string };

const jobs: PayoutJob[] = [];
let processorTimer: ReturnType<typeof setTimeout> | null = null;
let autoBulkTimer: ReturnType<typeof setInterval> | null = null;
let reconcileTimer: ReturnType<typeof setInterval> | null = null;
let processing = false;
let autoBulkRunning = false;
let reconcileRunning = false;
let processorEnabled = false;
let chainClient: ChainClient | null = null;
let queueFile = "";
let acceptedClaimIdsFile = "";
/** Append-only companion; legacy full-array JSON is migrated once at load. */
let acceptedClaimIdsJsonlFile = "";
let deadLetterFile = "";
let needsReviewFile = "";
const acceptedClaimIds = new Set<string>();
let maxBackoffMs = 3_600_000;
let deadLetterAfterAttempts = 80;
let autoBulkAfterMs = 0;
let autoBulkCheckIntervalMs = 300_000;
let reconcileIntervalMs = 60_000;
let unconfirmedReviewMs = 10_800_000;

function ensureDataDir(): void {
  fs.mkdirSync(path.dirname(queueFile), { recursive: true });
}

function rewriteAcceptedClaimIdsJsonlFromSet(): void {
  const dest = acceptedClaimIdsJsonlFile;
  const tmp = `${dest}.${process.pid}.tmp`;
  const body =
    acceptedClaimIds.size === 0
      ? ""
      : `${[...acceptedClaimIds].join("\n")}\n`;
  writeFileDurable(dest, tmp, body);
}

/**
 * Read a file the service must not run without. Returns undefined only if it does not
 * exist. Anything else that keeps it from being read completely stops the start: with
 * part of the data missing, payouts would be lost or paid twice.
 */
function readRequired<T>(file: string, parse: (raw: string) => T): T | undefined {
  try {
    return parse(fs.readFileSync(file, "utf8"));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    const reason = e instanceof Error ? e.message : String(e);
    throw new Error(
      `[payout-service] Refusing to start: ${file} exists but cannot be read completely (${reason}). ` +
        "The file was not changed. No payout is accepted or sent until it is repaired. " +
        'See "Unreadable data files" in docs/nim-payout-tracing.md.'
    );
  }
}

function parseLegacyClaimIds(raw: string): string[] {
  const parsed = JSON.parse(raw) as unknown;
  if (!Array.isArray(parsed)) throw new Error("not an array");
  return parsed.map((id, i) => {
    if (typeof id !== "string") throw new Error(`entry ${i} is not a string`);
    return id.trim();
  });
}

function loadAcceptedClaimIds(): void {
  acceptedClaimIds.clear();
  const raw = readRequired(acceptedClaimIdsJsonlFile, (text) => text);
  for (const line of raw?.split("\n") ?? []) {
    const id = line.trim();
    if (id) acceptedClaimIds.add(id);
  }
  // A last line that was cut off by a crash is expected: its job was stored in the queue
  // before. The next append ends it.
  const legacy = readRequired(acceptedClaimIdsFile, parseLegacyClaimIds);
  if (legacy) {
    for (const id of legacy) if (id) acceptedClaimIds.add(id);
    rewriteAcceptedClaimIdsJsonlFromSet();
    const bak = `${acceptedClaimIdsFile}.pre-jsonl.bak`;
    fs.renameSync(acceptedClaimIdsFile, bak);
    console.log(
      `[payout-service] Migrated accepted-claim-ids.json → .jsonl (${acceptedClaimIds.size} ids); legacy at ${path.basename(bak)}`
    );
  }
}

/** Append a single id — never rewrite the full set (was multi-MB sync I/O per claim). */
function appendAcceptedClaimId(claimId: string): void {
  try {
    ensureDataDir();
    appendLine(acceptedClaimIdsJsonlFile, claimId);
  } catch (e) {
    console.error("[payout-service] Failed to append accepted claim id:", e);
  }
}

function rememberAcceptedClaimId(claimId: string): void {
  if (acceptedClaimIds.has(claimId)) return;
  acceptedClaimIds.add(claimId);
  appendAcceptedClaimId(claimId);
}

function backoffMs(attempts: number): number {
  const base = 4000 * Math.pow(2, Math.min(attempts, 12));
  return Math.min(base, maxBackoffMs);
}

function appendDeadLetterAudit(job: PayoutJob, error: string): void {
  try {
    ensureDataDir();
    appendLine(
      deadLetterFile,
      JSON.stringify({
        ts: Date.now(),
        enqueuedAt: job.createdAt,
        claimId: job.claimId,
        recipient: job.recipientAddress,
        error,
        attempts: job.attempts,
        jobId: job.id,
        roomId: job.roomId,
        tileKey: job.tileKey,
      }),
      true
    );
  } catch (e) {
    console.error("[payout-service] Failed to append dead-letter file:", e);
  }
}

/** Returns false if the record could not be written; the job must then be kept. */
function appendNeedsReviewAudit(job: PayoutJob, reason: string): boolean {
  try {
    ensureDataDir();
    appendLine(
      needsReviewFile,
      JSON.stringify({
        ts: Date.now(),
        reason,
        claimId: job.claimId,
        recipient: job.recipientAddress,
        amountLuna: job.amountLuna.toString(),
        txHash: job.txHash,
        sentAt: job.sentAt,
        jobId: job.id,
        roomId: job.roomId,
        tileKey: job.tileKey,
      }),
      true
    );
    return true;
  } catch (e) {
    console.error("[payout-service] Failed to append needs-review file:", e);
    return false;
  }
}

/**
 * `processing` is never written to disk, because an earlier version sends such a job
 * again after a restart. Without a transaction the job is still unsent; with one it
 * may have been broadcast at any moment after this write.
 */
function serializeJob(j: PayoutJob): SerializedJob {
  let status = j.status;
  if (status === "processing") {
    status = j.txHash ? "awaiting_confirmation" : "pending";
  }
  return { ...j, status, amountLuna: j.amountLuna.toString() };
}

function deserializeJob(s: SerializedJob): PayoutJob {
  const now = Date.now();
  return {
    ...s,
    amountLuna: BigInt(s.amountLuna),
    attempts: typeof s.attempts === "number" ? s.attempts : 0,
    nextRetryAt: typeof s.nextRetryAt === "number" ? s.nextRetryAt : now,
  };
}

/** All rows or an error: one bad row must not drop a payout. */
function parseQueueFile(raw: string): PayoutJob[] {
  const parsed = JSON.parse(raw) as unknown;
  if (!Array.isArray(parsed)) throw new Error("not an array");
  return parsed.map((value: unknown, i) => {
    const row = (value ?? {}) as Partial<SerializedJob>;
    const isText = (v: unknown) => typeof v === "string" && v.trim() !== "";
    const bad = !isText(row.id)
      ? "id"
      : !isText(row.claimId)
        ? "claimId"
        : !isText(row.recipientAddress)
          ? "recipientAddress"
          : typeof row.amountLuna !== "string" || !/^\d+$/.test(row.amountLuna)
            ? "amountLuna"
            : typeof row.createdAt !== "number"
              ? "createdAt"
              : !["pending", "processing", "awaiting_confirmation"].includes(
                    String(row.status)
                  )
                ? "status"
                : null;
    if (bad) throw new Error(`entry ${i} has no valid ${bad}`);
    return deserializeJob(row as SerializedJob);
  });
}

export function loadQueueFromDisk(): void {
  jobs.length = 0;
  const stored = readRequired(queueFile, parseQueueFile);
  if (!stored?.length) return;
  // A job with a history line was settled: the queue write after it is missing, or an
  // older queue file was put back.
  const settled = readSentJobIds();
  for (const job of stored) {
    rememberAcceptedClaimId(job.claimId);
    if (settled.has(job.id)) continue;
    if (job.status !== "pending") {
      job.status = "awaiting_confirmation";
      // `processing` without a transaction comes from an earlier version, which
      // stored the hash only after confirmation. It may or may not have been paid.
      if (
        !job.txHash &&
        appendNeedsReviewAudit(job, "interrupted send, transaction unknown")
      ) {
        console.error(
          `[payout-service] Interrupted send without a stored transaction moved to manual review claim=${job.claimId}`
        );
        continue;
      }
    }
    jobs.push(job);
  }
  if (jobs.length !== stored.length) saveQueue();
}

/** A first start has none of these files. One missing next to the others was lost. */
function warnAboutMissingFiles(dataDir: string): void {
  const names = [queueFile, acceptedClaimIdsJsonlFile].map((f) => path.basename(f));
  const present = [...names, "nim-payout-sent.jsonl"].filter((name) =>
    fs.existsSync(path.join(dataDir, name))
  );
  if (present.length === 0) return;
  for (const name of names) {
    if (present.includes(name)) continue;
    console.error(
      `[payout-service] ${name} is MISSING although this service has run here before (found ${present.join(", ")}). ` +
        'Starting without it. See "Unreadable data files" in docs/nim-payout-tracing.md.'
    );
  }
}

/** Replace `dest`. Without the syncs a power loss can leave an empty or cut-off file
 *  on some file systems. */
function writeFileDurable(dest: string, tmp: string, body: string): void {
  fs.writeFileSync(tmp, body, "utf8");
  fsyncPath(tmp);
  fs.renameSync(tmp, dest);
  fsyncPath(path.dirname(dest));
}

/** Throws if the queue could not be written. */
function writeQueueFile(): void {
  ensureDataDir();
  // A job may only leave the queue once its history or review line is on disk.
  syncAppendedLines();
  const pending = jobs.filter(
    (j) =>
      j.status === "pending" ||
      j.status === "processing" ||
      j.status === "awaiting_confirmation"
  );
  const payload = JSON.stringify(pending.map(serializeJob));
  writeFileDurable(queueFile, `${queueFile}.${process.pid}.tmp`, payload);
}

export function saveQueue(): void {
  try {
    writeQueueFile();
  } catch (e) {
    console.error("[payout-service] Failed to save queue:", e);
  }
}

export function initPayoutQueue(cfg: AppConfig, client: ChainClient): void {
  queueFile = path.join(cfg.dataDir, "nim-payout-pending.json");
  acceptedClaimIdsFile = path.join(cfg.dataDir, "accepted-claim-ids.json");
  acceptedClaimIdsJsonlFile = path.join(cfg.dataDir, "accepted-claim-ids.jsonl");
  deadLetterFile = path.join(cfg.dataDir, "nim-payout-dead-letter.jsonl");
  needsReviewFile = path.join(cfg.dataDir, "nim-payout-needs-review.jsonl");
  maxBackoffMs = cfg.maxBackoffMs;
  deadLetterAfterAttempts = cfg.deadLetterAfterAttempts;
  autoBulkAfterMs = cfg.autoBulkAfterMs;
  autoBulkCheckIntervalMs = cfg.autoBulkCheckIntervalMs;
  reconcileIntervalMs = cfg.reconcileIntervalMs;
  unconfirmedReviewMs = cfg.unconfirmedReviewMs;
  chainClient = client;
  initHistoryPaths(cfg);
  loadAcceptedClaimIds();
  warnAboutMissingFiles(cfg.dataDir);
  loadQueueFromDisk();
}

export function startPayoutProcessor(intervalMs: number): void {
  if (processorTimer) return;
  processorEnabled = true;
  const run = async (): Promise<void> => {
    try {
      await tick();
    } catch (e) {
      console.error("[payout-service] Processor tick error:", e);
    }
    processorTimer = setTimeout(run, intervalMs);
  };
  processorTimer = setTimeout(run, intervalMs);

  if (autoBulkAfterMs > 0 && !autoBulkTimer) {
    autoBulkTimer = setInterval(() => {
      void maybeAutoBulkStalePending(Date.now()).catch((e) => {
        console.error("[payout-service] Auto bulk scan error:", e);
      });
    }, autoBulkCheckIntervalMs);
    console.log(
      `[payout-service] Auto bulk payout enabled after ${autoBulkAfterMs}ms (check every ${autoBulkCheckIntervalMs}ms)`
    );
  }

  if (reconcileIntervalMs > 0 && !reconcileTimer) {
    reconcileTimer = setInterval(() => {
      void reconcileUnconfirmedSends(Date.now()).catch((e) => {
        console.error("[payout-service] Reconcile scan error:", e);
      });
    }, reconcileIntervalMs);
  }
}

export function stopPayoutProcessorForTests(): void {
  if (processorTimer) {
    clearTimeout(processorTimer);
    processorTimer = null;
  }
  if (autoBulkTimer) {
    clearInterval(autoBulkTimer);
    autoBulkTimer = null;
  }
  if (reconcileTimer) {
    clearInterval(reconcileTimer);
    reconcileTimer = null;
  }
  processorEnabled = false;
}

function isPriorityJob(j: PayoutJob): boolean {
  return j.priority === true;
}

function pickOldestReadyJob(candidates: PayoutJob[]): PayoutJob | undefined {
  if (candidates.length === 0) return undefined;
  let best = candidates[0]!;
  for (let i = 1; i < candidates.length; i++) {
    const j = candidates[i]!;
    if (j.createdAt < best.createdAt) best = j;
    else if (j.createdAt === best.createdAt && j.id < best.id) best = j;
  }
  return best;
}

function findNextReadyJob(now: number = Date.now()): PayoutJob | undefined {
  const ready = jobs.filter(
    (j) =>
      j.status === "pending" &&
      j.nextRetryAt <= now &&
      !isMiningPayoutHeldForBannedWallet(j.recipientAddress, j.tileKey, j.priority)
  );
  const priorityReady = ready.filter(isPriorityJob);
  if (priorityReady.length > 0) return pickOldestReadyJob(priorityReady);
  return pickOldestReadyJob(ready);
}

/** Forget a transaction that was never broadcast or is provably dead. */
function clearTx(job: PayoutJob): void {
  job.txHash = undefined;
  job.signedTx = undefined;
  job.sentAt = undefined;
  job.manualBulk = undefined;
  job.bulkTotalLuna = undefined;
}

/** Store the transaction for its jobs on disk. Throws if that fails; the transaction
 *  must then not be broadcast. */
function recordSignedTx(
  batch: PayoutJob[],
  signed: SignedPayoutTx,
  bulkTotalLuna?: string
): void {
  // Same recipient, amount, message and start height give the same transaction, which
  // the network includes once. A later retry builds a different one.
  if (jobs.some((j) => j.txHash === signed.txHash && !batch.includes(j))) {
    throw new Error("identical transaction already in flight");
  }
  const sentAt = Date.now();
  for (const job of batch) {
    job.txHash = signed.txHash;
    job.signedTx = signed.signedTx;
    job.sentAt = sentAt;
    job.manualBulk = bulkTotalLuna ? true : undefined;
    job.bulkTotalLuna = bulkTotalLuna;
  }
  try {
    writeQueueFile();
    if (fs.existsSync(acceptedClaimIdsJsonlFile)) fsyncPath(acceptedClaimIdsJsonlFile);
  } catch (e) {
    batch.forEach(clearTx);
    throw e;
  }
}

/**
 * Send one transaction for `batch`. Rejects only if nothing was broadcast. If the send
 * fails after the transaction was recorded it may be on the network, so this resolves
 * as `"pending"` and the jobs are parked for the reconciliation pass.
 */
async function sendRecorded(
  client: ChainClient,
  batch: PayoutJob[],
  opts: Omit<Parameters<ChainClient["sendPayout"]>[0], "onSigned">,
  bulkTotalLuna?: string
): Promise<PayoutSendResult> {
  let txHash: string | undefined;
  try {
    const res = await client.sendPayout({
      ...opts,
      onSigned: (signed) => {
        recordSignedTx(batch, signed, bulkTotalLuna);
        txHash = signed.txHash;
      },
    });
    for (const job of batch) job.signedTx = undefined;
    return res;
  } catch (err) {
    if (!txHash) throw err;
    console.error(
      `[payout-service] Broadcast result unknown ${txHash.slice(0, 16)}… (${batch.length} job(s)):`,
      err
    );
    return { txHash, state: "pending" };
  }
}

async function processOne(job: PayoutJob, now: number = Date.now()): Promise<void> {
  const client = chainClient;
  if (!client) return;

  if (job.nextRetryAt > now) return;

  if (
    isMiningPayoutHeldForBannedWallet(job.recipientAddress, job.tileKey, job.priority)
  ) {
    return;
  }

  if (!client.isSignerConfigured()) {
    job.lastError = "signer not configured";
    job.nextRetryAt = now + backoffMs(job.attempts);
    job.attempts += 1;
    saveQueue();
    console.warn("[payout-service] Signer not configured - will retry later");
    maybeDeadLetter(job, job.lastError);
    return;
  }

  job.status = "processing";

  try {
    const res = await sendRecorded(client, [job], {
      recipientAddress: job.recipientAddress,
      amountLuna: job.amountLuna,
      txMessage: job.txMessage,
      claimId: job.claimId,
      jobId: job.id,
    });

    // The transaction is dead and moved no funds - safe to retry.
    if (isDeadState(res.state)) {
      revertJobForRetry(job, `tx ${res.state}`, now);
      saveQueue();
      return;
    }

    // The transaction was broadcast. Its funds are out (or in-flight) and it must
    // never be re-sent. Settle now if confirmed, otherwise park it for the
    // reconciliation pass.
    const sentAt = Date.now();
    if (res.state === "confirmed" || res.state === "included") {
      finalizeSentJob(job, res.txHash, sentAt, { state: res.state });
      console.log(
        `[payout-service] Sent ${res.txHash} state=${res.state} claim=${job.claimId.slice(0, 10)}…`
      );
    } else {
      job.status = "awaiting_confirmation";
      job.txHash = res.txHash;
      job.sentAt = sentAt;
      job.lastError = undefined;
      console.log(
        `[payout-service] Broadcast (unconfirmed) ${res.txHash} claim=${job.claimId.slice(0, 10)}… - awaiting confirmation`
      );
    }
    saveQueue();
  } catch (err) {
    // sendRecorded only rejects when nothing was broadcast, so retrying is safe.
    const msg = err instanceof Error ? err.message : String(err);
    revertJobForRetry(job, msg, now);
    console.warn(
      `[payout-service] Send failed (attempt ${job.attempts}) claim=${job.claimId}: ${msg}`
    );
    saveQueue();
  }
}

/** Record a broadcast-and-settled job to history/analytics and remove it from the queue. */
function finalizeSentJob(
  job: PayoutJob,
  txHash: string,
  sentAt: number,
  extras: { state: TxLifecycleState; manualBulk?: boolean; bulkTotalLuna?: string }
): void {
  job.sentAt = sentAt;
  job.txHash = txHash;
  job.status = "completed";
  appendSentHistoryLine(job, txHash, sentAt, {
    state: String(extras.state),
    manualBulk: extras.manualBulk,
    bulkTotalLuna: extras.bulkTotalLuna,
  });
  notifyPayoutSentAnalytics({
    job,
    txHash,
    sentAt,
    state: String(extras.state),
    manualBulk: extras.manualBulk,
    bulkTotalLuna: extras.bulkTotalLuna,
  });
  adjustBalanceCacheAfterPayout(job.amountLuna);
  const idx = jobs.indexOf(job);
  if (idx >= 0) jobs.splice(idx, 1);
}

/** Move a not-yet-broadcast job back to pending with backoff, dead-lettering if exhausted. */
function revertJobForRetry(job: PayoutJob, error: string, now: number): void {
  job.status = "pending";
  job.attempts += 1;
  job.lastError = error;
  job.nextRetryAt = now + backoffMs(job.attempts);
  clearTx(job);
  maybeDeadLetter(job, error);
}

function maybeDeadLetter(job: PayoutJob, error: string): void {
  if (job.attempts < deadLetterAfterAttempts) return;
  job.status = "dead_letter";
  console.error(
    `[payout-service] Dead letter after ${job.attempts} attempts claim=${job.claimId}:`,
    error
  );
  appendDeadLetterAudit(job, error);
  notifyPayoutDeadLetterAnalytics({ job, error });
  jobs.splice(jobs.indexOf(job), 1);
}

async function tick(now: number = Date.now()): Promise<void> {
  if (processing) return;
  processing = true;
  try {
    await refreshMiningBannedWallets(true);
    const next = findNextReadyJob(now);
    if (next) await processOne(next, now);
  } finally {
    processing = false;
  }
}

/**
 * Settle transactions that were broadcast but not confirmed within the send
 * timeout. For each distinct in-flight txHash we ask the chain once:
 *  - confirmed / included -> finalize every job on that tx (records history).
 *  - expired / invalidated -> the tx is provably dead, so re-queue its jobs.
 *  - unknown, and the broadcast itself was uncertain -> broadcast the same
 *    transaction again.
 *  - still pending / unknown past the review window -> escalate to manual review
 *    (never auto re-queued, to guarantee we cannot double-pay a tx the node has
 *    merely pruned from its lookup index).
 */
export async function reconcileUnconfirmedSends(
  now: number = Date.now()
): Promise<{ finalized: number; reQueued: number; escalated: number }> {
  const result = { finalized: 0, reQueued: 0, escalated: 0 };
  const client = chainClient;
  if (!client || reconcileRunning) return result;

  const byTx = new Map<string, PayoutJob[]>();
  for (const j of jobs) {
    if (j.status !== "awaiting_confirmation" || !j.txHash) continue;
    const group = byTx.get(j.txHash);
    if (group) group.push(j);
    else byTx.set(j.txHash, [j]);
  }
  if (byTx.size === 0) return result;

  reconcileRunning = true;
  try {
    for (const [txHash, group] of byTx) {
      let state: TxLifecycleState;
      try {
        state = await client.getTransactionState(txHash);
      } catch {
        state = "unknown";
      }

      if (state === "confirmed" || state === "included") {
        const bulkJob = group.find((j) => j.manualBulk);
        const bulkRecipient = bulkJob?.recipientAddress.trim();
        const bulkSentAt = bulkJob?.sentAt ?? now;
        const bulkTotalLuna = bulkJob?.bulkTotalLuna;
        for (const job of group) {
          finalizeSentJob(job, txHash, job.sentAt ?? now, {
            state,
            manualBulk: job.manualBulk,
            bulkTotalLuna: job.bulkTotalLuna,
          });
          result.finalized += 1;
        }
        if (bulkJob && bulkRecipient && bulkTotalLuna) {
          appendManualBulkPayoutLogEntry({
            sentAt: bulkSentAt,
            recipient: bulkRecipient,
            txHash,
            totalLuna: bulkTotalLuna,
            jobsCleared: group.length,
            state: String(state),
            txMessage: MANUAL_BULK_PAYOUT_TX_MESSAGE,
          });
        }
        console.log(
          `[payout-service] Confirmed unconfirmed payout ${txHash.slice(0, 16)}… (${group.length} job(s))`
        );
        continue;
      }

      if (isDeadState(state)) {
        for (const job of group) {
          job.status = "pending";
          job.attempts += 1;
          job.lastError = `tx ${state} - re-queued`;
          job.nextRetryAt = now;
          clearTx(job);
          result.reQueued += 1;
        }
        console.warn(
          `[payout-service] Re-queued ${group.length} job(s) after tx ${state} ${txHash.slice(0, 16)}…`
        );
        continue;
      }

      // Still "new"/"pending"/"unknown": leave it for a future pass unless it has
      // been in-flight far longer than the on-chain validity window (~2h), which
      // means the node cannot resolve it either way and a human must decide.
      const broadcastAt = Math.min(...group.map((j) => j.sentAt ?? now));
      if (now - broadcastAt >= unconfirmedReviewMs) {
        for (const job of group) {
          if (!appendNeedsReviewAudit(job, `unconfirmed tx state=${state}`)) continue;
          const idx = jobs.indexOf(job);
          if (idx >= 0) jobs.splice(idx, 1);
          result.escalated += 1;
        }
        console.error(
          `[payout-service] Escalated ${group.length} job(s) to manual review - tx ${txHash.slice(0, 16)}… still ${state} after ${Math.round((now - broadcastAt) / 60000)}m`
        );
        continue;
      }

      // Repeated on every pass until the chain knows the transaction: a completed
      // broadcast does not tell whether any peer received it.
      const signedTx = group[0]!.signedTx;
      if (state === "unknown" && signedTx) {
        try {
          await client.rebroadcast(signedTx);
          console.log(
            `[payout-service] Broadcast again ${txHash.slice(0, 16)}… (${group.length} job(s)) - awaiting confirmation`
          );
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          console.warn(
            `[payout-service] Broadcast again failed ${txHash.slice(0, 16)}…: ${msg}`
          );
        }
      }
    }
    if (result.finalized || result.reQueued || result.escalated) saveQueue();
  } finally {
    reconcileRunning = false;
  }
  return result;
}

export function enqueuePayIntent(body: PayIntentBody): {
  accepted: true;
  claimId: string;
  duplicate: boolean;
} {
  const claimId = String(body.claimId ?? "").trim();
  const recipientAddress = canonicalizeNimAddress(
    String(body.recipientAddress ?? "")
  );
  const roomId = String(body.roomId ?? "").trim();
  const tileKey = String(body.tileKey ?? "").trim();
  if (!claimId || !recipientAddress || !roomId || !tileKey) {
    throw new Error("claimId, recipientAddress, roomId, and tileKey are required");
  }

  const existing = jobs.find(
    (j) => j.claimId === claimId && j.status !== "completed" && j.status !== "dead_letter"
  );
  if (existing || acceptedClaimIds.has(claimId)) {
    return { accepted: true, claimId, duplicate: true };
  }

  let amountLuna = LUNA_PER_NIM;
  if (body.amountLuna !== undefined && body.amountLuna !== "") {
    if (!/^\d+$/.test(String(body.amountLuna))) {
      throw new Error("amountLuna must be a decimal luna string");
    }
    amountLuna = BigInt(body.amountLuna);
  }

  const now = Date.now();
  const priority = body.priority === true;
  const job: PayoutJob = {
    id: randomUUID(),
    claimId,
    recipientAddress,
    amountLuna,
    createdAt: now,
    attempts: 0,
    nextRetryAt: now,
    status: "pending",
    roomId,
    tileKey,
    txMessage: body.txMessage?.trim() || undefined,
    ...(priority ? { priority: true } : {}),
  };
  // Store the job before the claim id: the other way round, a crash in between leaves a
  // claim that counts as accepted without a payout. If the job cannot be stored the
  // claim is refused, and the game server delivers it again.
  jobs.push(job);
  try {
    writeQueueFile();
  } catch (e) {
    jobs.splice(jobs.indexOf(job), 1);
    throw e;
  }
  rememberAcceptedClaimId(claimId);
  console.log(
    `[payout-service] Enqueued claim=${claimId.slice(0, 10)}… → ${recipientAddress.slice(0, 12)}…${priority ? " priority" : ""}`
  );
  if (processorEnabled) void tick();
  return { accepted: true, claimId, duplicate: false };
}

export function listPendingJobsForTests(): readonly PayoutJob[] {
  return jobs.filter((j) => j.status === "pending" || j.status === "processing");
}

export function getSendCountForTests(): number {
  return jobs.filter((j) => j.status === "completed").length;
}

export async function runProcessorTickForTests(now?: number): Promise<void> {
  await tick(now);
}

export async function drainQueueForTests(opts?: {
  now?: number;
  maxTicks?: number;
}): Promise<void> {
  let now = opts?.now ?? Date.now();
  const maxTicks = opts?.maxTicks ?? 40;
  for (let i = 0; i < maxTicks; i++) {
    await tick(now);
    const pending = listPendingJobsForTests();
    if (pending.length === 0) break;
    const ready = pending.some((j) => j.nextRetryAt <= now);
    if (ready) continue;
    const earliestRetryAt = pending.reduce(
      (min, j) => (j.nextRetryAt < min ? j.nextRetryAt : min),
      pending[0]!.nextRetryAt
    );
    now = earliestRetryAt;
  }
}

export function resetQueueForTests(): void {
  jobs.length = 0;
  acceptedClaimIds.clear();
  processing = false;
  autoBulkRunning = false;
  reconcileRunning = false;
  processorEnabled = false;
  stopPayoutProcessorForTests();
}

export async function runReconcileForTests(now?: number): Promise<{
  finalized: number;
  reQueued: number;
  escalated: number;
}> {
  return reconcileUnconfirmedSends(now);
}

export type FlushAllPendingPayoutsResult = {
  recipientsAttempted: number;
  recipientsPaid: number;
  jobsCleared: number;
  totalLuna: string;
  totalNim: string;
  failures: { walletId: string; error: string }[];
  skippedNotConfigured: boolean;
};

function formatLunaAsNim4(luna: bigint): string {
  return (Number(luna) / 100_000).toFixed(4);
}

export function getPendingQueueTotals() {
  return computePendingQueueTotals(jobs);
}

export function getPublicSummary(): PublicPendingPayoutSummary {
  return getPublicPendingPayoutSummary(jobs);
}

export function getAdminPanelSnapshot(): PublicPendingPayoutSnapshot {
  return getPublicPendingPayoutAdminPanelSnapshot(jobs);
}

export function getGlobalSnapshot(): PublicPendingPayoutSnapshot {
  return getPublicPendingPayoutSnapshot(jobs);
}

export function getWalletSnapshot(walletRaw: string): WalletPendingPayoutDetail {
  return getPendingPayoutSnapshotForWallet(jobs, walletRaw);
}

/**
 * Player stats page: lifetime/30-day earnings from the in-memory index plus this
 * wallet's queued rewards. No disk reads.
 */
export function getWalletEarnings(walletRaw: string): WalletEarningsApi {
  const target = normalizeNimWalletId(walletRaw);
  const mine = jobs.filter(
    (j) =>
      (j.status === "pending" || j.status === "processing") &&
      normalizeNimWalletId(j.recipientAddress) === target
  );
  const payable = filterPayablePendingJobs(mine);
  let pendingLuna = 0n;
  let oldestPendingAt: number | null = null;
  for (const j of payable) {
    pendingLuna += j.amountLuna;
    if (oldestPendingAt == null || j.createdAt < oldestPendingAt) oldestPendingAt = j.createdAt;
  }
  return {
    ready: isEarningsIndexReady(),
    ...getWalletEarningsSummary(target),
    pending: {
      count: payable.length,
      luna: pendingLuna.toString(),
      oldestAt: oldestPendingAt,
      heldCount: mine.length - payable.length,
    },
  };
}

export type WalletEarningsApi = WalletEarningsSummary & {
  ready: boolean;
  pending: { count: number; luna: string; oldestAt: number | null; heldCount: number };
};

export async function manualBulkPayoutPendingForRecipient(
  walletRaw: string,
  opts?: { excludePriority?: boolean }
): Promise<{ txHash: string; jobsCleared: number; totalLuna: string }> {
  const client = chainClient;
  if (!client?.isSignerConfigured()) {
    throw new Error("nim_payout_not_configured");
  }
  await refreshMiningBannedWallets(true);
  const target = normalizeNimWalletId(walletRaw);
  if (!target) throw new Error("invalid_recipient");

  const pendingFor = jobs.filter(
    (j) =>
      j.status === "pending" &&
      normalizeNimWalletId(j.recipientAddress) === target &&
      !isMiningPayoutHeldForBannedWallet(j.recipientAddress, j.tileKey, j.priority) &&
      !(opts?.excludePriority && isPriorityJob(j))
  );
  if (pendingFor.length === 0) {
    throw new Error("no_pending_jobs");
  }

  for (const j of pendingFor) {
    const live = jobs.find((x) => x.id === j.id);
    if (!live || live.status !== "pending") {
      throw new Error("wallet_payout_race_retry");
    }
  }

  let totalLuna = 0n;
  for (const j of pendingFor) totalLuna += j.amountLuna;

  const idSet = new Set(pendingFor.map((j) => j.id));
  for (const j of pendingFor) {
    const live = jobs.find((x) => x.id === j.id);
    if (live) live.status = "processing";
  }

  const recipientAddr = pendingFor[0]!.recipientAddress.trim();
  const bulkTotalLuna = totalLuna.toString();

  const revertAll = (): void => {
    for (const job of pendingFor) {
      const live = jobs.find((x) => x.id === job.id);
      if (live && live.status === "processing") {
        live.status = "pending";
        live.nextRetryAt = Date.now();
        clearTx(live);
      }
    }
    saveQueue();
  };

  let res;
  try {
    res = await sendRecorded(
      client,
      pendingFor,
      {
        recipientAddress: recipientAddr,
        amountLuna: totalLuna,
        txMessage: MANUAL_BULK_PAYOUT_TX_MESSAGE,
        claimId: pendingFor[0]!.claimId.slice(0, 12),
        jobId: "manual-bulk",
      },
      bulkTotalLuna
    );
  } catch (err) {
    // Nothing was broadcast - safe to retry.
    revertAll();
    throw err;
  }

  // The combined transaction is dead and moved no funds - safe to retry.
  if (isDeadState(res.state)) {
    revertAll();
    throw new Error(`tx_${res.state}`);
  }

  const txHash = res.txHash;
  const sentAt = Date.now();
  const targets = jobs.filter((j) => idSet.has(j.id));

  if (res.state === "confirmed" || res.state === "included") {
    for (const job of targets) {
      finalizeSentJob(job, txHash, sentAt, {
        state: res.state,
        manualBulk: true,
        bulkTotalLuna,
      });
    }
    saveQueue();
    appendManualBulkPayoutLogEntry({
      sentAt,
      recipient: recipientAddr,
      txHash,
      totalLuna: bulkTotalLuna,
      jobsCleared: pendingFor.length,
      state: String(res.state),
      txMessage: MANUAL_BULK_PAYOUT_TX_MESSAGE,
    });
  } else {
    // Broadcast but unconfirmed: park each job for the reconciliation pass. Never
    // re-sent; the manual-bulk log and balance adjust happen once it confirms.
    for (const job of targets) {
      job.status = "awaiting_confirmation";
      job.txHash = txHash;
      job.sentAt = sentAt;
      job.manualBulk = true;
      job.bulkTotalLuna = bulkTotalLuna;
      job.lastError = undefined;
    }
    saveQueue();
    console.log(
      `[payout-service] Bulk broadcast (unconfirmed) ${txHash.slice(0, 16)}… ${recipientAddr.slice(0, 12)}… - awaiting confirmation`
    );
  }

  return {
    txHash,
    jobsCleared: pendingFor.length,
    totalLuna: bulkTotalLuna,
  };
}

export async function flushAllPendingPayoutsNow(): Promise<FlushAllPendingPayoutsResult> {
  const result: FlushAllPendingPayoutsResult = {
    recipientsAttempted: 0,
    recipientsPaid: 0,
    jobsCleared: 0,
    totalLuna: "0",
    totalNim: formatLunaAsNim4(0n),
    failures: [],
    skippedNotConfigured: false,
  };
  if (!chainClient?.isSignerConfigured()) {
    result.skippedNotConfigured = true;
    console.warn(
      "[payout-service] Daily flush skipped - payout signer not configured"
    );
    return result;
  }

  await refreshMiningBannedWallets(true);

  const recipients: string[] = [];
  const seen = new Set<string>();
  for (const j of jobs) {
    if (j.status !== "pending") continue;
    const k = normalizeNimWalletId(j.recipientAddress);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    recipients.push(j.recipientAddress.trim());
  }

  let totalLuna = 0n;
  for (const recipient of recipients) {
    result.recipientsAttempted += 1;
    try {
      const r = await manualBulkPayoutPendingForRecipient(recipient);
      result.recipientsPaid += 1;
      result.jobsCleared += r.jobsCleared;
      totalLuna += BigInt(r.totalLuna);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg === "no_pending_jobs" || msg === "wallet_payout_race_retry") continue;
      result.failures.push({ walletId: recipient, error: msg });
      console.error(
        `[payout-service] Daily flush failed for ${recipient.slice(0, 12)}…: ${msg}`
      );
    }
  }
  result.totalLuna = totalLuna.toString();
  result.totalNim = formatLunaAsNim4(totalLuna);
  console.log(
    "[payout-service] Daily flush complete",
    JSON.stringify({
      recipientsAttempted: result.recipientsAttempted,
      recipientsPaid: result.recipientsPaid,
      jobsCleared: result.jobsCleared,
      totalNim: result.totalNim,
      failures: result.failures.length,
    })
  );
  return result;
}

function recipientsWithStalePending(now: number): string[] {
  if (autoBulkAfterMs <= 0) return [];
  const cutoff = now - autoBulkAfterMs;
  const byRecipient = new Map<string, { oldest: number; address: string }>();
  for (const j of jobs) {
    if (j.status !== "pending") continue;
    // Priority jobs stay on the individual fast path; never trigger auto-bulk.
    if (isPriorityJob(j)) continue;
    if (isMiningPayoutHeldForBannedWallet(j.recipientAddress, j.tileKey, j.priority)) {
      continue;
    }
    const k = normalizeNimWalletId(j.recipientAddress);
    if (!k) continue;
    const prev = byRecipient.get(k);
    const oldest = prev ? Math.min(prev.oldest, j.createdAt) : j.createdAt;
    byRecipient.set(k, {
      oldest,
      address: j.recipientAddress.trim(),
    });
  }
  const out: string[] = [];
  for (const row of byRecipient.values()) {
    if (row.oldest <= cutoff) out.push(row.address);
  }
  return out;
}

/** Bulk-settle recipients whose oldest pending job has waited at least `autoBulkAfterMs`. */
export async function maybeAutoBulkStalePending(
  now: number = Date.now()
): Promise<{ recipientsPaid: number; jobsCleared: number }> {
  const result = { recipientsPaid: 0, jobsCleared: 0 };
  if (autoBulkAfterMs <= 0 || autoBulkRunning || processing) return result;
  if (!chainClient?.isSignerConfigured()) return result;

  await refreshMiningBannedWallets(true);
  const recipients = recipientsWithStalePending(now);
  if (recipients.length === 0) return result;

  autoBulkRunning = true;
  try {
    for (const recipient of recipients) {
      try {
        const r = await manualBulkPayoutPendingForRecipient(recipient, {
          excludePriority: true,
        });
        result.recipientsPaid += 1;
        result.jobsCleared += r.jobsCleared;
        console.log(
          `[payout-service] Auto bulk payout (${autoBulkAfterMs}ms age) ${recipient.slice(0, 12)}…`,
          JSON.stringify({
            jobsCleared: r.jobsCleared,
            totalLuna: r.totalLuna,
            txHash: r.txHash.slice(0, 16) + "…",
          })
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg === "no_pending_jobs" || msg === "wallet_payout_race_retry") continue;
        console.warn(
          `[payout-service] Auto bulk payout failed for ${recipient.slice(0, 12)}…: ${msg}`
        );
      }
    }
  } finally {
    autoBulkRunning = false;
  }
  return result;
}
