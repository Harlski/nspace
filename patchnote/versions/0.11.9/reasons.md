# Reasons — 0.11.9 (patch-notes version)

**Patch-notes version:** `0.11.9` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Server tick stalls fixed (walk-bounds cache, lazy blocking sets); admin chat indexed; build-on-top hover; Bag for usable items; deploy rebuilds payment-intent.

---

## By area

### Repo / docs

- _(none yet)_

### Client

- **Build on top of blocks** ([client/src/game/Game.ts](../../../client/src/game/Game.ts), [client/src/main.ts](../../../client/src/main.ts)): in Build mode, hovering a block's top face shows the placement ghost on it and a click places there (replaces Ctrl+click); side faces or Shift+click still select.
- **Bag for usable items** ([client/src/ui/usableBag.ts](../../../client/src/ui/usableBag.ts), [client/src/ui/hud.ts](../../../client/src/ui/hud.ts), [client/src/style.css](../../../client/src/style.css)): `I` or Player Menu → Bag opens a docked panel of owned deployables; click to use; clock-style cooldown sweep; right-edge rail on desktop, icon column on phones. The Wardrobe drops its Deployable slot and renames its owned list to **Owned** ([client/src/cosmetics/wardrobePanel.ts](../../../client/src/cosmetics/wardrobePanel.ts)).

### Server

- **Admin chat log speed** ([server/src/adminChatLog.ts](../../../server/src/adminChatLog.ts)): `/admin/chat` used to read and `JSON.parse` every line of 7 days of event files on each search, each "Load more" and (three times) on each line detail, and its first paint also waited on `/api/admin/users`, which parses 30 days of event files. On a heavy production-sized week that was ~1.8 s per search and ~4.5 s per detail, all blocking the event loop. Now each day file is scanned once (async, string pre-filter before `JSON.parse`) into an in-memory index of chat, whisper and backlog records; later queries read only bytes appended since the last scan (half-written tail lines wait), and past days are never re-read. The default 7 days are warmed 5 s after listen. Warm queries and details take ~2 ms; first page output is identical to the old scan. Cursor paging now uses the window from the first page, so "Load more" can no longer skip or repeat lines as time moves.
- **One-call admin chat API** ([server/src/index.ts](../../../server/src/index.ts)): `GET /api/admin/chat` adds `kind` (`chat` / `whisper` / `all`), `q`, `filtered`, `user` (username or wallet; legacy `wallet` still works) and returns `total`, room + sender facets, `people` (name, profile path, mute state) and `roomNames`, so the page no longer loads `/api/admin/rooms`, `/api/admin/users` or `/api/admin/bans`. `GET /api/admin/chat/message` adds `context` (surrounding room lines or the whisper pair) and `people`.
- **Whispers in admin chat**: whisper events were already logged for moderation but had no viewer; they now appear under the Whispers tab with sender → recipient.

- **Event loop stalls under load** ([server/src/rooms.ts](../../../server/src/rooms.ts), [server/src/chunkIndexedMap.ts](../../../server/src/chunkIndexedMap.ts)): CPU profile of a 40-bot hub load test on a prod data snapshot showed `walkBounds` at 71% of server CPU. It ran from `playerPoseNow` / `worldcupMoveClampBounds` for every player on every 50 ms tick and rescanned all ~44k hub extra-floor keys (`split(",").map(Number)` per key). It now reads a per-map extent cached in a `WeakMap` and keyed by `ChunkIndexedMap.keyVersion`, which bumps on key add / remove / clear (not value-only updates); plain `Map`s fall back to the old scan. `blockingKeys` (21% after that) was rebuilt from all ~9.3k hub blocks every tick for NPC bots and worldcup balls; it is now built lazily only when a bot picks a new path or a ball checks a solid tile. Result: median stall 1814 ms → 67 ms, CPU idle 11% → 76%. Test: `server/test/chunkIndexedMap.test.ts` (keyVersion).

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- **payment-intent rebuilt on deploy** ([.github/workflows/deploy-docker.yml](../../../.github/workflows/deploy-docker.yml)): the sidecar sits behind the `payment` Compose profile, so `build`/`up` skipped it and production kept an old image. The workflow now adds `payment` to `COMPOSE_PROFILES` when `PAYMENT_INTENT_API_SECRET` is set or a `payment-intent` container already exists.
