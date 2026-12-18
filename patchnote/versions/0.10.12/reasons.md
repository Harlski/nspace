# Reasons — 0.10.12 (patch-notes version)

**Patch-notes version:** `0.10.12` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Show a green/red server status dot under the login box.

---

## By area

### Repo / docs

- _(none yet)_

### Client

- `client/src/ui/serverStatusDot.ts` (new): pill with a dot and label under the login card; polls `apiUrl("/api/health")` with `cache: "no-store"` and a 6 s timeout, 30 s interval while online and 10 s while offline, paused while the tab is hidden and re-checked on return. The pill links to `TELEGRAM_URL` in a new tab, where updates and outages are announced. Why: players had no way to tell a restarting server from a broken client after an update.
- `client/src/ui/mainMenu.ts`: host element after the card; dispose wired into the menu's cleanup.
- `client/src/style.css`: `.main-menu__server-status*` (green pulse when online, static red when offline, no pulse with reduced motion).
- `packages/i18n/src/locales/*.json`: `serverStatus.checking`, `.online`, `.offline` (non-English strings are drafts pending native review).

### Server

- _(none in this change set)_

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
