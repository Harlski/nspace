import type { Client, PlainTransactionDetails } from "@nimiq/core";
import type {
  ChainClient,
  OnChainOutgoingTx,
  PayoutSendResult,
  TxLifecycleState,
} from "./types.js";
import { isDeadState } from "./types.js";
import { numberSetting } from "../config.js";

/** A signed transaction is broadcast again only while at least this many blocks
 *  (~10 min) of its validity window are left. */
const REBROADCAST_MIN_BLOCKS_LEFT = 600;

let clientPromise: Promise<Client> | null = null;
let nimiqMutexChain: Promise<void> = Promise.resolve();

function withNimiqMutex<T>(fn: () => Promise<T>): Promise<T> {
  const next = nimiqMutexChain.then(fn);
  nimiqMutexChain = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

function confirmTimeoutMs(): number {
  return numberSetting("NIM_TX_CONFIRM_TIMEOUT_MS", 120_000, 1);
}

function isSignerConfigured(): boolean {
  const k = process.env.NIM_PAYOUT_PRIVATE_KEY?.trim();
  return !!k && k.length >= 64;
}

async function getClient(): Promise<Client> {
  if (!clientPromise) {
    const Nimiq = await import("@nimiq/core");
    const { Client, ClientConfiguration } = Nimiq;
    const cfg = new ClientConfiguration();
    const net = (process.env.NIM_NETWORK ?? "testalbatross").toLowerCase();
    cfg.network(net);
    cfg.logLevel(process.env.NIM_CLIENT_LOG_LEVEL ?? "warn");
    clientPromise = Client.create(cfg.build());
  }
  return clientPromise;
}

async function getKeyPair(): Promise<import("@nimiq/core").KeyPair> {
  const Nimiq = await import("@nimiq/core");
  const hex = process.env.NIM_PAYOUT_PRIVATE_KEY?.trim();
  if (!hex) {
    throw new Error("NIM_PAYOUT_PRIVATE_KEY is not set");
  }
  return Nimiq.KeyPair.derive(Nimiq.PrivateKey.fromHex(hex));
}

/** Where payouts are sent from. A public address; the key never leaves this process. */
export async function getPayoutWalletAddress(): Promise<string> {
  return (await getKeyPair()).toAddress().toUserFriendlyAddress();
}

/**
 * Waits for a broadcast transaction to confirm.
 *
 * Never throws: a transient `getTransaction` failure ("Transaction not found"
 * while the tx is still propagating) is swallowed and polling continues. This is
 * the fix for the double-payout incident - previously a transient lookup failure
 * aborted the send and the caller re-broadcast the same jobs.
 *
 * Returns the state if the transaction settles within the timeout, otherwise
 * `"pending"` (broadcast succeeded, confirmation still pending).
 */
async function awaitConfirmation(
  hash: string,
  initialDetails: PlainTransactionDetails
): Promise<PayoutSendResult> {
  const deadline = Date.now() + confirmTimeoutMs();
  let last = initialDetails;
  for (;;) {
    const state = last.state as TxLifecycleState;
    if (state === "confirmed" || state === "included") {
      return { txHash: hash, state };
    }
    if (Date.now() >= deadline) {
      return { txHash: hash, state: "pending" };
    }
    await new Promise((r) => setTimeout(r, 2000));
    try {
      last = await withNimiqMutex(async () => {
        const client = await getClient();
        return client.getTransaction(hash);
      });
    } catch {
      // Transient lookup failure (e.g. not yet indexed by our node). Keep the
      // previous state and keep polling until the deadline.
    }
  }
}

export function createNimiqChainClient(defaultTxMessage: string): ChainClient {
  return {
    isSignerConfigured,
    async getWalletBalanceLuna() {
      return withNimiqMutex(async () => {
        const client = await getClient();
        await client.waitForConsensusEstablished();
        const keyPair = await getKeyPair();
        const senderAddr = keyPair.toAddress();
        const account = await client.getAccount(senderAddr);
        return BigInt(account.balance);
      });
    },
    async sendPayout(opts) {
      const txMessage =
        opts.txMessage?.trim() || defaultTxMessage || "You mined NIM on Nimiq.Space!";

      // Phase 1 - build, sign, let the caller record the transaction, broadcast.
      // `sendTransaction` throws on network errors, which does not tell whether the
      // transaction was submitted.
      const { hash, initialDetails } = await withNimiqMutex(async () => {
        const Nimiq = await import("@nimiq/core");
        const { TransactionBuilder, Address } = Nimiq;

        const client = await getClient();
        await client.waitForConsensusEstablished();
        const keyPair = await getKeyPair();
        const senderAddr = keyPair.toAddress();
        const recipient = Address.fromUserFriendlyAddress(opts.recipientAddress);
        const head = await client.getHeadBlock();
        const height = head.height;
        const networkId = await client.getNetworkId();
        const txData = new TextEncoder().encode(txMessage);
        const tx = TransactionBuilder.newBasicWithData(
          senderAddr,
          recipient,
          txData,
          opts.amountLuna,
          null,
          height,
          networkId
        );
        tx.sign(keyPair, undefined);
        opts.onSigned({ txHash: tx.hash(), signedTx: tx.toHex() });
        const details = await client.sendTransaction(tx);
        return { hash: details.transactionHash, initialDetails: details };
      });

      // Phase 2 - the transaction is broadcast. From here we never throw; we only
      // report how far confirmation got.
      return awaitConfirmation(hash, initialDetails);
    },
    async rebroadcast(signedTx) {
      await withNimiqMutex(async () => {
        const { Transaction, Policy } = await import("@nimiq/core");
        const client = await getClient();
        await client.waitForConsensusEstablished();
        const tx = Transaction.fromAny(signedTx);
        const blocksLeft =
          tx.validityStartHeight +
          Policy.TRANSACTION_VALIDITY_WINDOW_BLOCKS -
          (await client.getHeadHeight());
        if (blocksLeft < REBROADCAST_MIN_BLOCKS_LEFT) {
          throw new Error("validity window is over or about to end");
        }
        await client.sendTransaction(tx);
      });
    },
    async getTransactionState(txHash) {
      try {
        const details = await withNimiqMutex(async () => {
          const client = await getClient();
          // Without consensus every lookup fails, which would look like "unknown".
          await client.waitForConsensusEstablished();
          return client.getTransaction(txHash);
        });
        const state = details.state as TxLifecycleState;
        // This client finds transactions that are on the chain but cannot prove that
        // one is not, so it never reports a transaction as dead.
        return isDeadState(state) ? "unknown" : state;
      } catch {
        return "unknown";
      }
    },
  };
}

/**
 * Offline reconciliation helper: fetch the payout treasury's outgoing transactions
 * on-chain since `sinceBlockHeight`. Used by `scripts/reconcile-onchain.ts` to find
 * broadcast payouts that were never recorded in `nim-payout-sent.jsonl`.
 */
export async function fetchOutgoingPayoutTransactions(
  sinceBlockHeight: number
): Promise<OnChainOutgoingTx[]> {
  const client = await getClient();
  await client.waitForConsensusEstablished();
  const keyPair = await getKeyPair();
  const senderAddr = keyPair.toAddress();
  const senderUf = senderAddr.toUserFriendlyAddress();
  const all = await client.getTransactionsByAddress(
    senderAddr,
    sinceBlockHeight,
    null,
    null,
    null
  );
  return all
    .filter((t) => t.sender === senderUf)
    .map((t) => ({
      txHash: t.transactionHash,
      recipient: t.recipient,
      valueLuna: BigInt(Math.round(t.value)),
      blockHeight: typeof t.blockHeight === "number" ? t.blockHeight : null,
      timestamp: typeof t.timestamp === "number" ? t.timestamp : null,
      state: t.state as TxLifecycleState,
    }));
}

/** Resolve the treasury (payout signer) address in user-friendly format. */
export async function getTreasuryAddress(): Promise<string> {
  const keyPair = await getKeyPair();
  return keyPair.toAddress().toUserFriendlyAddress();
}

/** Current head block height (waits for consensus first). */
export async function getHeadHeight(): Promise<number> {
  const client = await getClient();
  await client.waitForConsensusEstablished();
  const head = await client.getHeadBlock();
  return head.height;
}
