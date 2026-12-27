/**
 * Integration Events: the catalogue of effects an Integration may request in Nimiq Space.
 *
 * An Integration names an effect and its words; the server decides whether and how it
 * shows. Unknown types are refused. Every request carries an idempotency key, and a
 * repeat of the same key from the same Integration returns the first result without
 * showing the effect again (Nimiq Live retries, Twitch redelivers).
 *
 * Catalogue today:
 * - `banner`: a Header Announcement in the in-game header marquee. Scope `events.banner`.
 * - `gold-sub`: somebody subscribed on Twitch, so the Resident's Space (or the public
 *   square) turns gold for a while.
 *   How much, how often and whether at all is set on `/admin/land`. Scope `events.gold-sub`.
 */

import type { GoldSubResult } from "../goldRoom/index.js";

export const INTEGRATION_EVENT_TYPES = ["banner", "gold-sub"] as const;
export type IntegrationEventType = (typeof INTEGRATION_EVENT_TYPES)[number];

export const BANNER_TEXT_MAX = 160;
export const BANNER_SECONDS_MIN = 5;
export const BANNER_SECONDS_MAX = 60;
export const BANNER_SECONDS_DEFAULT = 20;
/** Minimum gap between two banners from the same Integration. */
export const BANNER_MIN_GAP_MS = 2_000;

const IDEMPOTENCY_TTL_MS = 24 * 60 * 60_000;
const IDEMPOTENCY_MAX_ENTRIES = 5_000;

export type BannerEvent = {
  type: "banner";
  idempotencyKey: string;
  text: string;
  seconds: number;
};

export type GoldSubEvent = {
  type: "gold-sub";
  idempotencyKey: string;
  /** Twitch name of the subscriber. */
  name: string;
};

export type IntegrationEvent = BannerEvent | GoldSubEvent;

export type ParseResult =
  | { ok: true; event: IntegrationEvent }
  | { ok: false; error: string };

export function scopeForEventType(type: IntegrationEventType): string {
  return `events.${type}`;
}

/** Single line, no control characters, collapsed whitespace. */
export function sanitizeBannerText(raw: unknown): string {
  return String(raw ?? "")
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseIntegrationEvent(body: unknown): ParseResult {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "bad_body" };
  }
  const b = body as Record<string, unknown>;
  const idempotencyKey = String(b.idempotencyKey ?? "").trim();
  if (!/^[A-Za-z0-9._:-]{1,128}$/.test(idempotencyKey)) {
    return { ok: false, error: "bad_idempotency_key" };
  }
  if (b.type === "gold-sub") {
    const name = sanitizeBannerText(b.name);
    if (!name) return { ok: false, error: "missing_name" };
    return { ok: true, event: { type: "gold-sub", idempotencyKey, name: name.slice(0, 50) } };
  }
  if (b.type !== "banner") {
    return { ok: false, error: "unknown_event_type" };
  }
  const text = sanitizeBannerText(b.text);
  if (!text) return { ok: false, error: "missing_text" };
  if (text.length > BANNER_TEXT_MAX) return { ok: false, error: "text_too_long" };
  const rawSeconds = b.seconds == null ? BANNER_SECONDS_DEFAULT : Number(b.seconds);
  if (!Number.isFinite(rawSeconds)) return { ok: false, error: "bad_seconds" };
  const seconds = Math.min(
    BANNER_SECONDS_MAX,
    Math.max(BANNER_SECONDS_MIN, Math.round(rawSeconds))
  );
  return { ok: true, event: { type: "banner", idempotencyKey, text, seconds } };
}

export type EventOutcome = {
  status: number;
  body: Record<string, unknown>;
};

export type BannerSink = (a: { id: string; text: string; durationMs: number }) => void;

/**
 * Applies parsed events. `keyId` scopes idempotency and rate limits per Integration.
 */
export function createIntegrationEventHandler(deps: {
  nowMs: () => number;
  showBanner: BannerSink;
  /** Remembers the key itself, also across restarts. */
  goldForSub?: (key: string, name: string) => GoldSubResult;
  bannerMinGapMs?: number;
}) {
  const minGap = deps.bannerMinGapMs ?? BANNER_MIN_GAP_MS;
  const seen = new Map<string, { atMs: number; outcome: EventOutcome }>();
  const lastBannerAt = new Map<string, number>();
  let seq = 0;

  function prune(now: number): void {
    for (const [k, v] of seen) {
      if (now - v.atMs <= IDEMPOTENCY_TTL_MS && seen.size <= IDEMPOTENCY_MAX_ENTRIES) break;
      seen.delete(k);
    }
  }

  return function handle(keyId: string, event: IntegrationEvent): EventOutcome {
    if (event.type === "gold-sub") {
      const r = deps.goldForSub?.(`${keyId}:${event.idempotencyKey}`, event.name) ?? { ok: false, error: "off" };
      if (r.ok) return { status: 200, body: { type: event.type, ...r } };
      // Without a price it is worth another try; the other two are an answer.
      return { status: r.error === "no_price" ? 503 : 409, body: { error: r.error } };
    }
    const now = deps.nowMs();
    prune(now);
    const dedupeKey = `${keyId}\u0000${event.idempotencyKey}`;
    const prior = seen.get(dedupeKey);
    if (prior) {
      return { status: prior.outcome.status, body: { ...prior.outcome.body, duplicate: true } };
    }
    const last = lastBannerAt.get(keyId);
    if (last != null && now - last < minGap) {
      return {
        status: 429,
        body: { error: "rate_limited", retryAfterMs: minGap - (now - last) },
      };
    }
    seq += 1;
    const id = `ann-${now.toString(36)}-${seq}`;
    deps.showBanner({ id, text: event.text, durationMs: event.seconds * 1000 });
    lastBannerAt.set(keyId, now);
    const outcome: EventOutcome = {
      status: 200,
      body: { ok: true, type: event.type, id, seconds: event.seconds },
    };
    seen.set(dedupeKey, { atMs: now, outcome });
    return outcome;
  };
}
