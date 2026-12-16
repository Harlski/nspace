# Reasons — 0.10.9 (patch-notes version)

**Patch-notes version:** `0.10.9` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Thank players at the Wilds summit and ask for their ideas on Telegram.

---

## By area

### Repo / docs

- _(none yet)_

### Client

- `client/src/wilds/hud.ts`: summit card (first clear / ranked finish) gets a "Thank you for playing!" block with a "Share your ideas on Telegram" link to `TELEGRAM_URL`. Why: players who reach the end are the best source of feedback on the Wilds and the game, and there was no prompt pointing them to the community.
- `packages/i18n/src/locales/*.json`: `wilds.summit.thanksTitle`, `thanksBody`, `telegram` (non-English strings are drafts pending native review).

### Server

- _(none in this change set)_

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
