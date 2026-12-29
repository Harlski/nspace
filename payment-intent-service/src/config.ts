import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __configDir = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__configDir, "../../.env") });
dotenv.config({ path: path.join(__configDir, "../.env") });

export type AppConfig = {
  port: number;
  apiSecret: string;
  sqlitePath: string;
  recipientAddress: string;
  /** Per feature kind recipient overrides (else `recipientAddress`). */
  recipientByFeature: Record<string, string>;
  nimNetwork: string;
  nimRpcUrl: string | null;
  nimClientLogLevel: string;
  intentTtlMs: number;
  minConfirmations: number;
};

function defaultNimRpcUrl(network: string): string | null {
  const n = network.toLowerCase();
  if (n === "mainalbatross" || n === "main") {
    return "https://rpc.nimiqwatch.com";
  }
  if (n === "testalbatross" || n === "test") {
    return "https://test.nimiqwatch.com";
  }
  return null;
}

function req(name: string, v: string | undefined): string {
  const t = String(v ?? "").trim();
  if (!t) throw new Error(`Missing required environment variable: ${name}`);
  return t;
}

/**
 * Optional per-feature wallets. The Shaper's own wallet takes cosmetic unlocks and land. Gold room
 * gifts are for the players, so they belong in the wallet that pays miners.
 */
export function featureRecipients(): Record<string, string> {
  const out: Record<string, string> = {};
  const cosmetic = process.env.PAYMENT_INTENT_COSMETIC_RECIPIENT_ADDRESS?.trim();
  if (cosmetic) {
    out["nspace.cosmetic.unlock"] = out["nspace.land.grant"] = out["nspace.membership"] = cosmetic;
  }
  const gold = process.env.PAYMENT_INTENT_GOLD_ROOM_RECIPIENT_ADDRESS?.trim();
  if (gold) out["nspace.gold_room.gift"] = gold;
  return out;
}

/** Wallet a new intent of this feature kind is paid to. */
export function recipientForFeature(
  cfg: Pick<AppConfig, "recipientAddress" | "recipientByFeature">,
  featureKind: string
): string {
  return (cfg.recipientByFeature?.[featureKind] || cfg.recipientAddress).trim();
}

/** A number from the environment, never below `min`. An empty line or a typo counts as not set. */
function numberSetting(name: string, fallback: number, min: number): number {
  const raw = String(process.env[name] ?? "").trim();
  const value = raw === "" ? fallback : Number(raw);
  if (Number.isFinite(value)) return Math.max(min, value);
  console.warn(`[payment-intent-service] ${name} is not a number, using ${fallback}`);
  return fallback;
}

export function loadConfig(): AppConfig {
  const port = Number(process.env.PORT ?? "3090");
  if (!Number.isFinite(port) || port < 1) throw new Error("Invalid PORT");

  return {
    port,
    apiSecret: req("PAYMENT_INTENT_API_SECRET", process.env.PAYMENT_INTENT_API_SECRET),
    sqlitePath: String(
      process.env.PAYMENT_INTENT_SQLITE_PATH ?? "./data/payment-intents.sqlite"
    ),
    recipientAddress: req(
      "PAYMENT_INTENT_RECIPIENT_ADDRESS",
      process.env.PAYMENT_INTENT_RECIPIENT_ADDRESS
    ),
    recipientByFeature: featureRecipients(),
    nimNetwork: String(process.env.NIM_NETWORK ?? "testalbatross").toLowerCase(),
    nimRpcUrl:
      process.env.PAYMENT_INTENT_NIM_RPC_URL?.trim() ||
      defaultNimRpcUrl(String(process.env.NIM_NETWORK ?? "testalbatross")),
    nimClientLogLevel: String(process.env.NIM_CLIENT_LOG_LEVEL ?? "warn"),
    intentTtlMs: numberSetting("PAYMENT_INTENT_TTL_MS", 1_800_000, 60_000),
    minConfirmations: Math.floor(numberSetting("PAYMENT_INTENT_MIN_CONFIRMATIONS", 1, 1)),
  };
}
