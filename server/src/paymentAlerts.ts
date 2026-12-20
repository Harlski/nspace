/**
 * Telegram alerts for payments (hypercare).
 *
 * Two kinds of message:
 * - `event`: the normal lifecycle of every Payment Intent (started, completed, expired unpaid).
 *   Sent only while `PAYMENT_ALERTS_LEVEL=all` (the default during hypercare).
 * - `issue` / `recovery`: anything failed or looks wrong, and when it clears. Always sent.
 *
 * Env:
 * - `PAYMENT_ALERTS_ENABLED`: `0` turns every payment message off (default: on when Telegram is set).
 * - `PAYMENT_ALERTS_LEVEL`: `all` (default) or `issues` (only failures and suspected problems).
 * - `PAYMENT_ALERTS_TELEGRAM_CHAT_ID`: send to a different chat than `TELEGRAM_CHAT_ID`.
 *
 * Messages are queued and sent one at a time (Telegram allows ~1 msg/s per chat), retried on
 * failure, and every message is also written to the server log.
 */
import { isTelegramConfigured, sendTelegramPlainText } from "./telegramNotify.js";

export type PaymentAlertKind = "event" | "issue" | "recovery";

function envTrim(key: string): string {
  return String(process.env[key] ?? "").trim();
}

function parseBool(v: string): boolean | null {
  const s = v.toLowerCase();
  if (["0", "false", "off", "no"].includes(s)) return false;
  if (["1", "true", "on", "yes"].includes(s)) return true;
  return null;
}

function chatOverride(): string {
  return envTrim("PAYMENT_ALERTS_TELEGRAM_CHAT_ID");
}

export function paymentAlertsEnabled(): boolean {
  if (parseBool(envTrim("PAYMENT_ALERTS_ENABLED")) === false) return false;
  return isTelegramConfigured() || Boolean(chatOverride() && envTrim("TELEGRAM_BOT_TOKEN"));
}

export function paymentAlertLevel(): "all" | "issues" {
  return envTrim("PAYMENT_ALERTS_LEVEL").toLowerCase() === "issues" ? "issues" : "all";
}

type Sink = (text: string) => Promise<boolean>;

const defaultSink: Sink = (text) =>
  sendTelegramPlainText(text, "payment-alerts", chatOverride() || undefined);

let sink: Sink = defaultSink;
let sinkForcedOn = false;

/** Test-only: capture messages instead of sending them (`null` restores Telegram). */
export function _setPaymentAlertSinkForTests(next: Sink | null): void {
  sink = next ?? defaultSink;
  sinkForcedOn = next != null;
}

const queue: string[] = [];
let draining = false;
const SEND_GAP_MS = 1_100;
const MAX_ATTEMPTS = 3;
const MAX_QUEUE = 200;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function drain(): Promise<void> {
  if (draining) return;
  draining = true;
  try {
    while (queue.length) {
      const text = queue.shift()!;
      let sent = false;
      for (let attempt = 1; attempt <= MAX_ATTEMPTS && !sent; attempt++) {
        try {
          sent = await sink(text);
        } catch (e) {
          console.error("[payment-alerts] send", e);
        }
        if (!sent && attempt < MAX_ATTEMPTS) await sleep(attempt * 2_000);
      }
      if (!sent) console.error("[payment-alerts] gave up sending:", text.split("\n")[0]);
      if (queue.length && !sinkForcedOn) await sleep(SEND_GAP_MS);
    }
  } finally {
    draining = false;
  }
}

/** Queue one payment message. Returns whether it will be sent (enabled and level allows it). */
export function paymentAlert(kind: PaymentAlertKind, text: string): boolean {
  console.log(`[payment-alerts] ${kind}: ${text.replace(/\n/g, " | ")}`);
  if (!sinkForcedOn && !paymentAlertsEnabled()) return false;
  if (kind === "event" && paymentAlertLevel() !== "all") return false;
  if (queue.length >= MAX_QUEUE) {
    console.error("[payment-alerts] queue full; dropping message");
    return false;
  }
  queue.push(text);
  void drain();
  return true;
}

/** Test-only: wait until the queue has been sent. */
export async function _flushPaymentAlertsForTests(): Promise<void> {
  for (let i = 0; i < 200 && (queue.length || draining); i++) await sleep(5);
}
