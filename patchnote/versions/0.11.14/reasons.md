# Reasons — 0.11.14 (patch-notes version)

**Patch-notes version:** `0.11.14` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Improve mobile shopping in The Shaper and keep new payment messages within the Nimiq Pay limit.

## Client

- The Shaper vendor panel preserves the requested preset while loading. Mobile styles separate showcase details from browsing, keep actions visible, wrap the try-on panel and shrink the exit pill.

## Payment service and server

- Encode 16 random bytes as a base64url intent ID so the complete memo fits 64 hex characters. Verification and backup monitoring recognize both decoded and literal hex messages.
- Regression tests cover item selection, encoded length, memo matching and monitoring.
