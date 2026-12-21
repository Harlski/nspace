import { randomBytes } from "node:crypto";
import { recipientForFeature, type AppConfig } from "./config.js";
import { getFeatureHandler } from "./features/registry.js";
import type { IntentStore, PaymentIntentRow } from "./store.js";
import { fetchTransactionDetails } from "./nim/client.js";
import { fetchTransactionDetailsViaRpc } from "./nim/rpcTx.js";
import { memoFromTransactionDetails } from "./nim/memo.js";
import { fetchRecentTransactionsForAddress } from "./nim/rpc.js";
import { normalizeWalletId } from "./wallet.js";

const MEMO_PREFIX = "NSPACE:pi:";

export type CreateIntentBody = {
  featureKind: string;
  featurePayload?: unknown;
  payerWallet: string;
  idempotencyKey?: string;
};

export type PublicIntent = {
  intentId: string;
  featureKind: string;
  payerWallet: string;
  amountLuna: string;
  recipient: string;
  memo: string;
  expiresAt: string;
  status: PaymentIntentRow["status"];
  createdAt: string;
  verifiedTxHash: string | null;
  failureReason: string | null;
};

function rowToPublic(row: PaymentIntentRow): PublicIntent {
  return {
    intentId: row.id,
    featureKind: row.feature_kind,
    payerWallet: row.payer_wallet,
    amountLuna: row.amount_luna,
    recipient: row.recipient_address,
    memo: row.memo,
    expiresAt: new Date(row.expires_at_ms).toISOString(),
    status: row.status,
    createdAt: new Date(row.created_at_ms).toISOString(),
    verifiedTxHash: row.verified_tx_hash,
    failureReason: row.failure_reason,
  };
}

function assertFresh(row: PaymentIntentRow, store: IntentStore): PaymentIntentRow {
  const now = Date.now();
  if (row.expires_at_ms <= now && row.status === "pending") {
    store.updateStatus(row.id, "expired", { failure_reason: "Intent TTL elapsed" });
    const next = store.findById(row.id);
    return next ?? row;
  }
  return row;
}

/** Sender rule for one intent: its feature may accept any wallet (see `anySender`). */
export function isSenderAllowed(
  row: Pick<PaymentIntentRow, "feature_kind" | "payer_wallet">,
  sender: string
): boolean {
  if (getFeatureHandler(row.feature_kind)?.anySender) return true;
  return normalizeWalletId(sender) === row.payer_wallet;
}

export async function validateRecipientAddress(address: string): Promise<void> {
  const Nimiq = await import("@nimiq/core");
  Nimiq.Address.fromUserFriendlyAddress(address.trim());
}

export async function createIntent(
  store: IntentStore,
  cfg: AppConfig,
  body: CreateIntentBody
): Promise<PublicIntent> {
  const featureKind = String(body.featureKind || "").trim();
  if (!featureKind) throw new Error("featureKind is required");

  const payerWallet = normalizeWalletId(String(body.payerWallet || ""));
  if (!payerWallet) throw new Error("payerWallet is required");

  const idem = body.idempotencyKey?.trim();
  if (idem) {
    const existing = store.findIdempotent(payerWallet, featureKind, idem);
    if (existing) {
      const row = assertFresh(existing, store);
      if (row.status === "expired" || row.status === "failed") {
        store.deleteIntent(row.id);
      } else {
        return rowToPublic(row);
      }
    }
  }

  const handler = getFeatureHandler(featureKind);
  if (!handler) {
    throw new Error(`Unknown featureKind: ${featureKind}`);
  }
  if (handler.validatePayload) handler.validatePayload(body.featurePayload);

  const quote = await handler.quote({
    featureKind,
    featurePayload: body.featurePayload,
    payerWallet,
  });

  const rawRecipient = recipientForFeature(cfg, featureKind);
  await validateRecipientAddress(rawRecipient);

  // 128 random bits in 22 URL-safe characters. Pay may count the hex string
  // itself against the 64-byte limit, including the encoded memo prefix.
  const intentId = randomBytes(16).toString("base64url");
  const memo = `${MEMO_PREFIX}${intentId}`;
  const memoBytes = Buffer.from(memo, "utf8");
  if (memoBytes.length * 2 > 64) {
    throw new Error("Encoded memo exceeds 64-byte Nimiq Pay limit");
  }

  const now = Date.now();
  const row: Omit<PaymentIntentRow, "verified_tx_hash" | "failure_reason"> = {
    id: intentId,
    feature_kind: featureKind,
    feature_payload: JSON.stringify(body.featurePayload ?? null),
    payer_wallet: payerWallet,
    amount_luna: quote.amountLuna.toString(),
    recipient_address: normalizeWalletId(rawRecipient),
    memo,
    status: "pending",
    idempotency_key: idem || null,
    created_at_ms: now,
    expires_at_ms: now + cfg.intentTtlMs,
    updated_at_ms: now,
    quote_metadata: quote.quoteMetadata
      ? JSON.stringify(quote.quoteMetadata)
      : null,
  };

  store.insertIntent(row);
  const inserted = store.findById(intentId);
  if (!inserted) throw new Error("Failed to read intent after insert");
  return rowToPublic(inserted);
}

export type VerifyResult =
  | { ok: true; intent: PublicIntent }
  | { ok: false; intent: PublicIntent; chainMessage: string };

export async function verifyIntentTx(
  store: IntentStore,
  cfg: AppConfig,
  intentId: string,
  txHash: string,
  opts?: { softMismatch?: boolean }
): Promise<VerifyResult> {
  const hash = String(txHash || "").trim();
  if (!hash) throw new Error("txHash is required");

  const row = store.findById(intentId.trim());
  if (!row) throw new Error("Intent not found");

  const live = assertFresh(row, store);
  if (live.status === "expired" || live.status === "failed") {
    return {
      ok: false,
      intent: rowToPublic(live),
      chainMessage: live.failure_reason || "Intent not payable",
    };
  }
  if (live.status === "confirmed") {
    return { ok: true, intent: rowToPublic(live) };
  }

  const other = store.findByVerifiedTx(hash);
  if (other && other.id !== live.id) {
    const msg = "This transaction hash is already bound to another intent";
    // Auto-scan: another intent's payment to the same recipient is just not ours; keep waiting.
    if (opts?.softMismatch) {
      return { ok: false, intent: rowToPublic(live), chainMessage: msg };
    }
    store.updateStatus(live.id, "failed", { failure_reason: msg });
    const failed = store.findById(live.id)!;
    return { ok: false, intent: rowToPublic(failed), chainMessage: msg };
  }

  const details = cfg.nimRpcUrl?.trim()
    ? await fetchTransactionDetailsViaRpc(cfg.nimRpcUrl, hash)
    : await fetchTransactionDetails(hash, {
        network: cfg.nimNetwork,
        logLevel: cfg.nimClientLogLevel,
      });

  const fail = (reason: string) => {
    if (opts?.softMismatch) {
      return {
        ok: false,
        intent: rowToPublic(live),
        chainMessage: reason,
      } as const;
    }
    store.updateStatus(live.id, "failed", { failure_reason: reason });
    const failed = store.findById(live.id)!;
    return { ok: false, intent: rowToPublic(failed), chainMessage: reason } as const;
  };

  if (details.state === "invalidated" || details.state === "expired") {
    return fail(`Transaction state: ${details.state}`);
  }

  if (details.state === "new" || details.state === "pending") {
    store.updateStatus(live.id, "confirming", {});
    const next = store.findById(live.id)!;
    return {
      ok: false,
      intent: rowToPublic(next),
      chainMessage: "Transaction not included yet; retry verify after propagation",
    };
  }

  const recipient = normalizeWalletId(details.recipient);
  const expectedRecipient = normalizeWalletId(live.recipient_address);
  if (recipient !== expectedRecipient) {
    return fail("Recipient address does not match payment intent");
  }

  if (!isSenderAllowed(live, details.sender)) {
    return fail("Sender does not match intent payerWallet");
  }

  const valueLuna = BigInt(String(details.value ?? 0));
  const required = BigInt(live.amount_luna);
  if (valueLuna < required) {
    return fail(`Insufficient value: got ${valueLuna} luna, need >= ${required}`);
  }

  const memo = memoFromTransactionDetails(details);
  if (memo !== live.memo) {
    return fail("Transaction memo/data does not match intent memo");
  }

  const conf = Number(details.confirmations ?? 0);
  if (conf < cfg.minConfirmations) {
    store.updateStatus(live.id, "confirming", {});
    const next = store.findById(live.id)!;
    return {
      ok: false,
      intent: rowToPublic(next),
      chainMessage: `Need >= ${cfg.minConfirmations} confirmations (have ${conf})`,
    };
  }

  store.updateStatus(live.id, "confirmed", { verified_tx_hash: hash });
  const done = store.findById(live.id)!;
  return { ok: true, intent: rowToPublic(done) };
}

export function getIntent(store: IntentStore, intentId: string): PublicIntent | null {
  const row = store.findById(intentId.trim());
  if (!row) return null;
  return rowToPublic(assertFresh(row, store));
}

const SCAN_TX_LIMIT = 400;

/** Scan recipient history and verify the first matching on-chain payment (no user tx hash). */
export async function checkIntentPayment(
  store: IntentStore,
  cfg: AppConfig,
  intentId: string
): Promise<VerifyResult> {
  const row = store.findById(intentId.trim());
  if (!row) throw new Error("Intent not found");
  const live = assertFresh(row, store);
  if (live.status === "confirmed") {
    return { ok: true, intent: rowToPublic(live) };
  }
  if (live.status === "expired" || live.status === "failed") {
    return {
      ok: false,
      intent: rowToPublic(live),
      chainMessage: live.failure_reason || "Intent not payable",
    };
  }
  const rpcUrl = cfg.nimRpcUrl?.trim();
  if (!rpcUrl) {
    return {
      ok: false,
      intent: rowToPublic(live),
      chainMessage: "Payment auto-check unavailable (RPC not configured)",
    };
  }
  // The default recipient is also the payout hot wallet (a send every ~10 s), so the window
  // must cover a whole intent TTL of mostly outgoing transactions.
  const txs = await fetchRecentTransactionsForAddress(
    rpcUrl,
    live.recipient_address,
    SCAN_TX_LIMIT
  );
  const createdSec = Math.floor(live.created_at_ms / 1000);
  const expectedRecipient = normalizeWalletId(live.recipient_address);
  const requiredLuna = BigInt(live.amount_luna);
  const candidates = txs
    .filter((tx) => {
      const hash = String(tx.hash ?? "").trim();
      if (!hash) return false;
      const ts = Number(tx.timestamp ?? 0);
      if (ts > 0 && ts + 120 < createdSec) return false;
      const to = normalizeWalletId(
        String(tx.toAddress ?? tx.to ?? "").trim()
      );
      if (!to || to !== expectedRecipient) return false;
      const value = BigInt(String(tx.value ?? 0));
      if (value < requiredLuna) return false;
      // Already confirmed a different intent (same price, same recipient): not ours.
      const bound = store.findByVerifiedTx(hash);
      if (bound && bound.id !== live.id) return false;
      return true;
    })
    .sort((a, b) => Number(b.timestamp ?? 0) - Number(a.timestamp ?? 0));
  for (const tx of candidates) {
    const hash = String(tx.hash ?? "").trim();
    if (!hash) continue;
    try {
      const verified = await verifyIntentTx(store, cfg, intentId, hash, {
        softMismatch: true,
      });
      if (verified.ok) return verified;
      if (verified.intent.status === "confirmed") return verified;
    } catch {
      continue;
    }
  }
  return {
    ok: false,
    intent: rowToPublic(assertFresh(store.findById(intentId.trim())!, store)),
    chainMessage: "No matching payment found yet",
  };
}
