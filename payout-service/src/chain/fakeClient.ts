import type {
  ChainClient,
  PayoutSendResult,
  TxLifecycleState,
} from "./types.js";

export type FakeChainSend = {
  recipientAddress: string;
  amountLuna: bigint;
  txMessage?: string;
  claimId: string;
  jobId: string;
};

export function createFakeChainClient(opts?: {
  signerConfigured?: boolean;
  initialBalanceLuna?: bigint;
  onSend?: (send: FakeChainSend) => PayoutSendResult | Promise<PayoutSendResult>;
  /** Controls what {@link ChainClient.getTransactionState} returns per txHash for
   *  confirmation-reconciliation tests. Defaults to `"confirmed"`. */
  onGetState?: (txHash: string) => TxLifecycleState | Promise<TxLifecycleState>;
}): ChainClient & { sends: FakeChainSend[]; balanceLuna: bigint } {
  const sends: FakeChainSend[] = [];
  let seq = 0;
  const balanceLuna = opts?.initialBalanceLuna ?? 10_000_000n;

  return {
    sends,
    balanceLuna,
    isSignerConfigured() {
      return opts?.signerConfigured ?? true;
    },
    async getWalletBalanceLuna() {
      return balanceLuna;
    },
    async sendPayout({ onSigned, ...send }) {
      sends.push(send);
      seq += 1;
      // `onSend` throwing stands for a failure before the transaction is signed.
      const res: PayoutSendResult = opts?.onSend
        ? await opts.onSend(send)
        : {
            txHash: `fake-tx-${seq.toString(16).padStart(8, "0")}`,
            state: "included",
          };
      onSigned({ txHash: res.txHash, signedTx: `signed-${res.txHash}` });
      return res;
    },
    async rebroadcast() {},
    async getTransactionState(txHash) {
      if (opts?.onGetState) {
        return opts.onGetState(txHash);
      }
      return "confirmed";
    },
  };
}
