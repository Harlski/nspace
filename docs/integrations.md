# Integrations (Nimiq Live, Resident)

Nimiq Space accepts **Integration Events** from trusted outside services on `/api/integrations/v1/*`. An Integration asks for a catalogued effect. The server decides whether and how it shows. Decision record: [adr/0029-integration-events.md](adr/0029-integration-events.md). Terms: [CONTEXT.md](../CONTEXT.md) → *Integrations*.

## Flow today

```
Nimiq Live draw winner
  -> Stream Event "nimiqlive.draw.winner" (Nimiq Live event bus)
  -> Cue "winner-banner" -> Action nspace.banner
  -> POST /api/integrations/v1/events  { type: "banner", ... }      (signed)
  -> Header Announcement: WebSocket "headerAnnouncement" to every client,
     plus GET /api/header-marquee "announcements" for late joiners
```

Resident hears the same Stream Event from Nimiq Live's feed and speaks in room chat as a normal player. That path does not touch this API.

## Configure

Server env:

| Variable | Meaning |
|----------|---------|
| `NSPACE_INTEGRATION_KEYS` | Comma-separated `keyId:secret:scope\|scope`. Key id: lowercase letters, digits, `_` or `-` (max 32). Secret: at least 32 characters. Empty: every integration route returns **404** `not_configured`. Entries with a bad id or short secret are ignored and logged at startup. |

Example: `NSPACE_INTEGRATION_KEYS=nimiqlive:<openssl rand -hex 32>:events.banner`

Give each Integration its own key, with only the scopes it needs. Rotate by adding a second key id, switching the Integration over, then removing the old entry.

## Signing

Every request carries:

| Header | Value |
|--------|-------|
| `X-Integration-Key` | key id |
| `X-Integration-Timestamp` | Unix milliseconds when signed; must be within 5 minutes of server time |
| `X-Integration-Signature` | hex `HMAC-SHA256(secret, canonical)` |

`canonical` = `timestamp + "\n" + METHOD + "\n" + path + "\n" + sha256hex(rawBody)`, where `path` is the route path (for example `/api/integrations/v1/events`) without host or query.

Reference implementations: [server/src/integrations/signature.ts](../server/src/integrations/signature.ts) (verify) and Nimiq Live `src/integrations/nspaceClient.js` (sign).

Failures: `401` `missing_signature` / `unknown_key` / `bad_timestamp` / `stale_timestamp` / `bad_signature`; `403` `missing_scope`.

## `POST /api/integrations/v1/events`

Body (JSON, max 16 KB):

| Field | Required | Meaning |
|-------|----------|---------|
| `type` | yes | Event type from the catalogue below |
| `idempotencyKey` | yes | 1-128 chars `[A-Za-z0-9._:-]`. A repeat from the same key id within 24 hours returns the first result with `duplicate: true` and shows nothing new. Use the source event id. |

### Catalogue

| `type` | Scope | Fields | Effect |
|--------|-------|--------|--------|
| `banner` | `events.banner` | `text` (1-160 chars after control characters are removed and whitespace collapsed), `seconds` (5-60, default 20) | Header Announcement. At most one per key id every 2 seconds (`429` `rate_limited` with `retryAfterMs`). |

Response `200`: `{ ok: true, type, id, seconds }` (plus `duplicate: true` on a repeat). `400` for a bad body (`bad_json`, `unknown_event_type`, `missing_text`, `text_too_long`, `bad_idempotency_key`, `bad_seconds`).

Banner text is Integration-authored copy, like admin news lines, so it is exempt from Message Catalog keys.

### Header Announcement on the client

- Live: WebSocket `{ type: "headerAnnouncement", id, text, durationMs }` to every connected client in every room.
- Late joiners: `GET /api/header-marquee` includes `announcements: [{ id, text, remainingMs }]` (at most 5, still running).
- [client/src/ui/headerMarquee.ts](../client/src/ui/headerMarquee.ts) shows one at a time in the marquee slot, in gold, then resumes the streak / news rotation. The mobile play host has no header marquee, so it shows nothing there.

## Adding an event type

1. Add the type, its parser and its scope in [server/src/integrations/events.ts](../server/src/integrations/events.ts), with tests in `server/test/integrationEvents.test.ts`.
2. Effects that pay NIM must reserve from a funded budget and go through the Pay-Intent Outbox. Never send from this route.
3. Add the term to CONTEXT.md and a row to the catalogue above. A new kind of effect gets an ADR.
4. Register an Action for it in the Integration (Nimiq Live: `src/integrations/actions.js`).
