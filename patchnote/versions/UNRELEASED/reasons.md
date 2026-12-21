# Reasons — UNRELEASED (patch-notes version)

**Patch-notes version:** `UNRELEASED` (working bucket). Before merging to `main`, run `npm run prepare-merge` so this folder is frozen under a semver that matches [package.json](../../../package.json) (see [patchnote/README.md](../../README.md)).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

_Add a one-line roll-up here when the buffer gets long._

---

## By area

### Repo / docs

- _(none yet)_

### Client

- _(none in this change set)_

### Server

- **Admin chat log speed** ([server/src/adminChatLog.ts](../../../server/src/adminChatLog.ts)): `/admin/chat` used to read and `JSON.parse` every line of 7 days of event files on each search, each "Load more" and (three times) on each line detail, and its first paint also waited on `/api/admin/users`, which parses 30 days of event files. On a heavy production-sized week that was ~1.8 s per search and ~4.5 s per detail, all blocking the event loop. Now each day file is scanned once (async, string pre-filter before `JSON.parse`) into an in-memory index of chat, whisper and backlog records; later queries read only bytes appended since the last scan (half-written tail lines wait), and past days are never re-read. The default 7 days are warmed 5 s after listen. Warm queries and details take ~2 ms; first page output is identical to the old scan. Cursor paging now uses the window from the first page, so "Load more" can no longer skip or repeat lines as time moves.
- **One-call admin chat API** ([server/src/index.ts](../../../server/src/index.ts)): `GET /api/admin/chat` adds `kind` (`chat` / `whisper` / `all`), `q`, `filtered`, `user` (username or wallet; legacy `wallet` still works) and returns `total`, room + sender facets, `people` (name, profile path, mute state) and `roomNames`, so the page no longer loads `/api/admin/rooms`, `/api/admin/users` or `/api/admin/bans`. `GET /api/admin/chat/message` adds `context` (surrounding room lines or the whisper pair) and `people`.
- **Whispers in admin chat**: whisper events were already logged for moderation but had no viewer; they now appear under the Whispers tab with sender → recipient.

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
