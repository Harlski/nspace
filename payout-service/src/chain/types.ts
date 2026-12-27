/** Lifecycle state of a transaction as reported by the Nimiq client.
 *  Mirrors `@nimiq/core` `TransactionState`, plus `"unknown"` for the case where
 *  the node cannot (yet) find a transaction we know we broadcast. */
export type TxLifecycleState =
  | "new"
  | "pending"
  | "included"
  | "confirmed"
  | "invalidated"
  | "expired"
  | "unknown";

/** States in which the transaction has provably moved funds (or will, once mined
 *  from the mempool). Once a payout reaches one of these, its jobs must never be
 *  re-sent. */
export function isValueMovingState(state: TxLifecycleState): boolean {
  return state === "confirmed" || state === "included" || state === "pending";
}

/** States in which the transaction is provably dead and moved no funds, so the
 *  underlying jobs are safe to re-send. A client may only report these when it can
 *  prove the transaction was not and can no longer be included; "not found" is
 *  `"unknown"`. */
export function isDeadState(state: TxLifecycleState): boolean {
  return state === "expired" || state === "invalidated";
}

export type PayoutSendResult = {
  txHash: string;
  /** Confirmation state at the moment {@link ChainClient.sendPayout} returned.
   *  A returned result ALWAYS means the transaction was broadcast to the network. */
  state: TxLifecycleState;
};

/** A signed transaction, handed to the caller before it is broadcast. */
export type SignedPayoutTx = {
  txHash: string;
  /** Serialized transaction, only ever used to broadcast this same transaction again. */
  signedTx: string;
};

/** A single outgoing transaction observed on-chain, used by the offline
 *  reconciliation tool to detect payouts that were broadcast but never recorded. */
export type OnChainOutgoingTx = {
  txHash: string;
  recipient: string;
  valueLuna: bigint;
  blockHeight: number | null;
  timestamp: number | null;
  state: TxLifecycleState;
};

/** Single chokepoint for all on-chain payout work inside the Payout Service. */
export type ChainClient = {
  isSignerConfigured(): boolean;
  getWalletBalanceLuna(): Promise<bigint>;
  /**
   * Broadcasts a payout and waits (up to `NIM_TX_CONFIRM_TIMEOUT_MS`) for confirmation.
   *
   * `onSigned` is called exactly once, after signing and before the broadcast. If it
   * throws, the transaction must not be broadcast.
   *
   * INVARIANT: a rejection before `onSigned` returned means nothing was broadcast and a
   * retry is safe. A rejection after it is ambiguous: a network error does not say
   * whether the transaction was sent, so its jobs must not be re-sent.
   *
   * If it resolves, the transaction WAS broadcast and its jobs must never be re-sent.
   * `state` reflects confirmation progress: `"confirmed"`/`"included"` = settled,
   * `"pending"` = broadcast but not yet confirmed within the timeout, and
   * `"expired"`/`"invalidated"` = the broadcast transaction is dead (no funds moved),
   * so callers may safely re-enqueue.
   */
  sendPayout(opts: {
    recipientAddress: string;
    amountLuna: bigint;
    txMessage?: string;
    claimId: string;
    jobId: string;
    onSigned: (signed: SignedPayoutTx) => void;
  }): Promise<PayoutSendResult>;
  /** Broadcasts an already signed transaction again. It can be included only once, so
   *  this never pays twice. Rejects if the broadcast failed or is no longer useful. */
  rebroadcast(signedTx: string): Promise<void>;
  /** Current lifecycle state of a previously broadcast transaction. Returns
   *  `"unknown"` (never throws) if the node cannot find it. */
  getTransactionState(txHash: string): Promise<TxLifecycleState>;
};
