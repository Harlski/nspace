import assert from "node:assert/strict";
import test from "node:test";

import { createHeaderAnnouncementStore } from "../src/headerAnnouncements.js";
import {
  BANNER_SECONDS_MAX,
  BANNER_TEXT_MAX,
  createIntegrationEventHandler,
  parseIntegrationEvent,
  scopeForEventType,
  sanitizeBannerText,
} from "../src/integrations/events.js";
import {
  INTEGRATION_SIGNATURE_WINDOW_MS,
  canonicalIntegrationRequest,
  parseIntegrationKeys,
  signIntegrationRequest,
  verifyIntegrationRequest,
} from "../src/integrations/signature.js";

const SECRET = "s".repeat(40);
const PATH = "/api/integrations/v1/events";

function signed(body: string, nowMs: number, secret = SECRET) {
  const timestamp = String(nowMs);
  const signature = signIntegrationRequest(
    secret,
    canonicalIntegrationRequest({ timestamp, method: "POST", path: PATH, body })
  );
  return { timestamp, signature };
}

test("parseIntegrationKeys keeps valid entries and rejects short secrets", () => {
  const { keys, rejected } = parseIntegrationKeys(
    `nimiqlive:${SECRET}:events.banner, resident:short:events.banner, Bad Id:${SECRET}:x`
  );
  assert.deepEqual([...keys.keys()], ["nimiqlive"]);
  assert.ok(keys.get("nimiqlive")!.scopes.has("events.banner"));
  assert.deepEqual(rejected, ["resident", "Bad Id"]);
});

test("verifyIntegrationRequest accepts a correctly signed request", () => {
  const { keys } = parseIntegrationKeys(`nimiqlive:${SECRET}:events.banner`);
  const body = '{"type":"banner"}';
  const now = 1_800_000_000_000;
  const { timestamp, signature } = signed(body, now);
  const r = verifyIntegrationRequest({
    keys,
    keyId: "nimiqlive",
    timestamp,
    signature,
    method: "POST",
    path: PATH,
    body: Buffer.from(body),
    nowMs: now + 1000,
    requiredScope: "events.banner",
  });
  assert.equal(r.ok, true);
});

test("verifyIntegrationRequest refuses tampering, staleness, wrong key and missing scope", () => {
  const { keys } = parseIntegrationKeys(`nimiqlive:${SECRET}:events.other`);
  const body = '{"type":"banner"}';
  const now = 1_800_000_000_000;
  const { timestamp, signature } = signed(body, now);
  const base = {
    keys,
    keyId: "nimiqlive",
    timestamp,
    signature,
    method: "POST",
    path: PATH,
    body: Buffer.from(body),
    nowMs: now,
    requiredScope: "events.other",
  };
  assert.equal(verifyIntegrationRequest(base).ok, true);
  const tampered = verifyIntegrationRequest({ ...base, body: Buffer.from('{"type":"x"}') });
  assert.deepEqual(tampered, { ok: false, status: 401, error: "bad_signature" });
  const stale = verifyIntegrationRequest({
    ...base,
    nowMs: now + INTEGRATION_SIGNATURE_WINDOW_MS + 1,
  });
  assert.deepEqual(stale, { ok: false, status: 401, error: "stale_timestamp" });
  const otherSecret = signed(body, now, "t".repeat(40));
  assert.equal(
    verifyIntegrationRequest({ ...base, signature: otherSecret.signature }).ok,
    false
  );
  assert.deepEqual(verifyIntegrationRequest({ ...base, keyId: "resident" }), {
    ok: false,
    status: 401,
    error: "unknown_key",
  });
  assert.deepEqual(verifyIntegrationRequest({ ...base, requiredScope: "events.banner" }), {
    ok: false,
    status: 403,
    error: "missing_scope",
  });
  assert.deepEqual(verifyIntegrationRequest({ ...base, signature: undefined }), {
    ok: false,
    status: 401,
    error: "missing_signature",
  });
});

test("parseIntegrationEvent validates a banner and clamps seconds", () => {
  const ok = parseIntegrationEvent({
    type: "banner",
    idempotencyKey: "nimiqlive.draw.winner:42",
    text: "  alice   has earned 4.5 NIM\nfrom NimiqLIVE ",
    seconds: 999,
  });
  assert.deepEqual(ok, {
    ok: true,
    event: {
      type: "banner",
      idempotencyKey: "nimiqlive.draw.winner:42",
      text: "alice has earned 4.5 NIM from NimiqLIVE",
      seconds: BANNER_SECONDS_MAX,
    },
  });
  assert.deepEqual(parseIntegrationEvent({ type: "confetti", idempotencyKey: "a" }), {
    ok: false,
    error: "unknown_event_type",
  });
  assert.deepEqual(parseIntegrationEvent({ type: "banner", idempotencyKey: "has space", text: "x" }), {
    ok: false,
    error: "bad_idempotency_key",
  });
  assert.deepEqual(
    parseIntegrationEvent({ type: "banner", idempotencyKey: "a", text: "x".repeat(BANNER_TEXT_MAX + 1) }),
    { ok: false, error: "text_too_long" }
  );
  assert.equal(sanitizeBannerText("a\u202eb\u0007c"), "a b c");
});

test("integration event handler shows once per idempotency key and rate limits per key", () => {
  let now = 1_000_000;
  const shown: Array<{ id: string; text: string; durationMs: number }> = [];
  const handle = createIntegrationEventHandler({
    nowMs: () => now,
    showBanner: (a) => shown.push(a),
    bannerMinGapMs: 2000,
  });
  const ev = { type: "banner" as const, idempotencyKey: "k1", text: "hello", seconds: 10 };
  const first = handle("nimiqlive", ev);
  assert.equal(first.status, 200);
  assert.equal(shown.length, 1);
  assert.equal(shown[0]!.durationMs, 10_000);

  const repeat = handle("nimiqlive", ev);
  assert.equal(repeat.status, 200);
  assert.equal(repeat.body.duplicate, true);
  assert.equal(repeat.body.id, first.body.id);
  assert.equal(shown.length, 1, "duplicate must not show again");

  const tooSoon = handle("nimiqlive", { ...ev, idempotencyKey: "k2" });
  assert.equal(tooSoon.status, 429);
  assert.equal(shown.length, 1);

  // Another Integration has its own limit.
  assert.equal(handle("resident", { ...ev, idempotencyKey: "k2" }).status, 200);

  now += 2000;
  assert.equal(handle("nimiqlive", { ...ev, idempotencyKey: "k2" }).status, 200);
  assert.equal(shown.length, 3);
});

test("header announcement store reports remaining time and drops expired lines", () => {
  let now = 0;
  const store = createHeaderAnnouncementStore(() => now);
  store.add({ id: "a", text: "first", durationMs: 10_000 });
  now = 4_000;
  store.add({ id: "b", text: "second", durationMs: 2_000 });
  assert.deepEqual(store.active(), [
    { id: "a", text: "first", remainingMs: 6_000 },
    { id: "b", text: "second", remainingMs: 2_000 },
  ]);
  now = 6_500;
  assert.deepEqual(store.active(), [{ id: "a", text: "first", remainingMs: 3_500 }]);
  now = 20_000;
  assert.deepEqual(store.active(), []);
});

test("a Twitch sub is passed on with a key of its own, and refusals are told apart", () => {
  const parsed = parseIntegrationEvent({ type: "gold-sub", idempotencyKey: "sub-1", name: "  Viewer\n" });
  assert.ok(parsed.ok);
  assert.deepEqual(parsed.event, { type: "gold-sub", idempotencyKey: "sub-1", name: "Viewer" });
  assert.equal(scopeForEventType("gold-sub"), "events.gold-sub");
  assert.deepEqual(parseIntegrationEvent({ type: "gold-sub", idempotencyKey: "x", name: " " }), { ok: false, error: "missing_name" });
  const asked: string[][] = [];
  let answer: ReturnType<NonNullable<Parameters<typeof createIntegrationEventHandler>[0]["goldForSub"]>> = { ok: true, id: "g", startsInMs: 60_000 };
  const handle = createIntegrationEventHandler({
    nowMs: () => 0,
    showBanner: () => {},
    goldForSub: (key, name) => (asked.push([key, name]), answer),
  });
  assert.deepEqual(handle("nimiqlive", parsed.event), { status: 200, body: { type: "gold-sub", ok: true, id: "g", startsInMs: 60_000 } });
  assert.deepEqual(asked, [["nimiqlive:sub-1", "Viewer"]]);
  answer = { ok: false, error: "daily_limit" };
  assert.deepEqual(handle("nimiqlive", parsed.event), { status: 409, body: { error: "daily_limit" } });
  answer = { ok: false, error: "no_price" };
  assert.equal(handle("nimiqlive", parsed.event).status, 503);
});
