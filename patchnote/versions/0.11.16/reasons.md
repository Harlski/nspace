# Reasons — 0.11.16 (patch-notes version)

**Patch-notes version:** `0.11.16` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Player forum: in-game panel, `/forum` page, updates, spam filter and moderation.

---

## By area

### Repo / docs

- Forum documented in `docs/features-checklist.md`, `docs/process.md`, `server/.env.example`; `/forum` rewrites in both `vercel.json` files.
- `packages/i18n`: `forum.*` strings in all six languages, with a completeness test. Removed unused `playerMenu.feedback*`.

### Client

- `client/src/forum/`: shared API client and views, the in-game panel (`panel.ts`) and the full page (`page.ts`, `client/forum.html`).
- Player Menu row **Feedback** is now **Forum**; private tickets open from the panel. `hud.ts`, `main.ts`, `playerMenu.ts`.
- `vitest.config.ts` uses this checkout's i18n build, as `vite.config.ts` already does.

### Server

- `server/src/forum/`: SQLite store, spam filter and `/api/forum/*` routes; tests in `server/test/forum.test.ts`.
- `rooms.ts`: `forumActivity` WebSocket message and `broadcastForumActivity`.

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- New data file `server/data/forum.sqlite` on the existing data volume; optional `FORUM_SQLITE_PATH`.
