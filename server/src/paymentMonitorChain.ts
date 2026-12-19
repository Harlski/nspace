/**
 * Backup view of the chain for the payment monitor: a Nimiq light client in this process that
 * talks to the peer-to-peer network directly, so it shares nothing with the main confirmation
 * path (Payment Intent service + its JSON-RPC node).
 *
 * It pushes every transaction that touches a watched wallet as it is included
 * ({@link ChainBackup.onTransaction}) and can list a wallet's recent history for catch-up.
 *
 * Env: `PAYMENT_MONITOR_BACKUP=off` disables it; network from `PAYMENT_MONITOR_NIM_NETWORK`,
 * else `NIM_NETWORK`, else testnet (same default as payment-intent-service).
 */
import type { Client, PlainTransactionDetails } from "@nimiq/core";

export type ChainTx = {
  hash: string;
  sender: string;
  recipient: string;
  valueLuna: bigint;
  memo: string | null;
  blockHeight: number | null;
  timestampMs: number | null;
  /** Included in a block (not just seen in the mempool) and not invalidated. */
  included: boolean;
};

export type ChainBackupStatus = {
  enabled: boolean;
  consensus: boolean;
  headHeight: number | null;
  startedAtMs: number | null;
  lastConsensusAtMs: number | null;
  watching: number;
  error: string | null;
};

export interface ChainBackup {
  start(): void;
  /** Add wallets to watch (idempotent). */
  watch(addresses: readonly string[]): void;
  watched(): string[];
  status(): ChainBackupStatus;
  /** Recent transactions for a wallet (newest first). Throws when the backup is unavailable. */
  history(address: string, limit: number): Promise<ChainTx[]>;
  getTransaction(hash: string): Promise<ChainTx | null>;
  onTransaction(fn: (tx: ChainTx) => void): void;
}

export function compactAddress(a: string): string {
  return String(a ?? "").replace(/\s+/g, "").toUpperCase();
}

export function memoFromHexData(data: unknown): string | null {
  if (!data || typeof data !== "object") return null;
  const raw = (data as { raw?: unknown }).raw;
  const hex = String(raw ?? "").trim();
  if (!hex || !/^[0-9a-fA-F]*$/.test(hex)) return null;
  try {
    const s = Buffer.from(hex, "hex").toString("utf8");
    return s || null;
  } catch {
    return null;
  }
}

export function chainTxFromDetails(d: PlainTransactionDetails): ChainTx {
  const state = String(d.state ?? "");
  return {
    hash: String(d.transactionHash ?? ""),
    sender: compactAddress(d.sender),
    recipient: compactAddress(d.recipient),
    valueLuna: BigInt(Math.round(Number(d.value ?? 0))),
    memo: memoFromHexData(d.data),
    blockHeight: typeof d.blockHeight === "number" ? d.blockHeight : null,
    timestampMs: typeof d.timestamp === "number" ? d.timestamp : null,
    included: (state === "included" || state === "confirmed") && d.executionResult !== false,
  };
}

function backupNetwork(): string {
  return (
    String(process.env.PAYMENT_MONITOR_NIM_NETWORK ?? "").trim() ||
    String(process.env.NIM_NETWORK ?? "").trim() ||
    "testalbatross" // same default as payment-intent-service
  ).toLowerCase();
}

export function chainBackupEnabledFromEnv(): boolean {
  return String(process.env.PAYMENT_MONITOR_BACKUP ?? "").trim().toLowerCase() !== "off";
}

/** Light-client backup (one per process). */
export class LightClientBackup implements ChainBackup {
  private client: Client | null = null;
  private starting: Promise<void> | null = null;
  private addresses = new Set<string>();
  private listenerHandle: number | null = null;
  private listeners: Array<(tx: ChainTx) => void> = [];
  private st: ChainBackupStatus = {
    enabled: true,
    consensus: false,
    headHeight: null,
    startedAtMs: null,
    lastConsensusAtMs: null,
    watching: 0,
    error: null,
  };

  start(): void {
    if (this.starting) return;
    this.st.startedAtMs = Date.now();
    this.starting = this.boot().catch((e) => {
      this.st.error = e instanceof Error ? e.message : String(e);
      console.error("[payment-monitor] backup light client failed to start", e);
      this.starting = null; // allow a later retry
    });
  }

  private async boot(): Promise<void> {
    const Nimiq = await import("@nimiq/core");
    const cfg = new Nimiq.ClientConfiguration();
    cfg.network(backupNetwork());
    cfg.logLevel(String(process.env.PAYMENT_MONITOR_NIM_LOG_LEVEL ?? "warn"));
    const client = await Nimiq.Client.create(cfg.build());
    this.client = client;
    await client.addConsensusChangedListener((state) => {
      const ok = state === "established";
      const regained = ok && !this.st.consensus;
      this.st.consensus = ok;
      if (ok) this.st.lastConsensusAtMs = Date.now();
      // Subscribe again with live peers (a subscription made while offline reaches nobody).
      if (regained) void this.rebindListener().catch((e) => console.error("[payment-monitor] rebind", e));
    });
    await client.addHeadChangedListener(() => {
      void client
        .getHeadHeight()
        .then((h) => {
          this.st.headHeight = h;
          if (this.st.consensus) this.st.lastConsensusAtMs = Date.now();
        })
        .catch(() => undefined);
    });
    this.st.consensus = await client.isConsensusEstablished();
    this.st.error = null;
    await this.rebindListener();
    console.log(`[payment-monitor] backup light client started (${backupNetwork()})`);
  }

  private async rebindListener(): Promise<void> {
    const client = this.client;
    if (!client || this.addresses.size === 0) return;
    if (this.listenerHandle != null) {
      await client.removeListener(this.listenerHandle).catch(() => undefined);
      this.listenerHandle = null;
    }
    this.listenerHandle = await client.addTransactionListener((d) => {
      let tx: ChainTx;
      try {
        tx = chainTxFromDetails(d);
      } catch {
        return;
      }
      for (const fn of this.listeners) {
        try {
          fn(tx);
        } catch (e) {
          console.error("[payment-monitor] backup listener", e);
        }
      }
    }, [...this.addresses]);
  }

  watch(addresses: readonly string[]): void {
    let added = false;
    for (const a of addresses) {
      const c = compactAddress(a);
      if (!/^NQ[0-9A-Z]{34}$/.test(c) || this.addresses.has(c)) continue;
      this.addresses.add(c);
      added = true;
    }
    this.st.watching = this.addresses.size;
    if (added) void this.rebindListener().catch((e) => console.error("[payment-monitor] watch", e));
  }

  watched(): string[] {
    return [...this.addresses];
  }

  status(): ChainBackupStatus {
    return { ...this.st };
  }

  private async ready(): Promise<Client> {
    if (!this.client) throw new Error("backup_not_started");
    if (!this.st.consensus) throw new Error("backup_no_consensus");
    return this.client;
  }

  async history(address: string, limit: number): Promise<ChainTx[]> {
    const client = await this.ready();
    const list = await client.getTransactionsByAddress(compactAddress(address), null, null, null, limit);
    return list.map(chainTxFromDetails);
  }

  async getTransaction(hash: string): Promise<ChainTx | null> {
    const client = await this.ready();
    try {
      return chainTxFromDetails(await client.getTransaction(hash));
    } catch {
      return null;
    }
  }

  onTransaction(fn: (tx: ChainTx) => void): void {
    this.listeners.push(fn);
  }
}

/** Stand-in when the backup is turned off. */
export class DisabledChainBackup implements ChainBackup {
  start(): void {}
  watch(): void {}
  watched(): string[] {
    return [];
  }
  status(): ChainBackupStatus {
    return {
      enabled: false,
      consensus: false,
      headHeight: null,
      startedAtMs: null,
      lastConsensusAtMs: null,
      watching: 0,
      error: null,
    };
  }
  async history(): Promise<ChainTx[]> {
    throw new Error("backup_disabled");
  }
  async getTransaction(): Promise<ChainTx | null> {
    throw new Error("backup_disabled");
  }
  onTransaction(): void {}
}
