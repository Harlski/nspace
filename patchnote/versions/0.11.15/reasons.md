# Reasons — 0.11.15 (patch-notes version)

**Patch-notes version:** `0.11.15` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Admins can share any player's stats card from the admin player page.

---

## By area

### Repo / docs

- _(none yet)_

### Client

- _(none in this change set)_

### Server

- Admin player page (`server/src/adminUserPage.ts`) shows the player's share card with the same actions as `/stats`. The card code moved to `playerShareCardScript()` in `server/src/playerStatsPage.ts`, used by both pages; on the admin page the invite text is written about the player by name.

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
