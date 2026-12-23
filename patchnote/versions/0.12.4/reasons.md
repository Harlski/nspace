# Reasons — 0.12.4 (patch-notes version)

**Patch-notes version:** `0.12.4` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Clouds and stars turn with the world, and the ground gets sides at its edges. Also removes the likely main cause of the 20-40 ms game-thread stalls left in the production event loop report of 2026-12-23, and makes the rest identifiable. To be confirmed with a new production report.

---

## By area

### Repo / docs

- _(none yet)_

### Client

- **Day and night:** cloud places were wrapped in a field that grows with zoom, and drift was measured along the camera's right, so zooming (Telescope hold, 225 ms) or turning moved clouds by all the drift added up so far. `dayNight/layer.ts` now has a fixed wind direction and world-space clouds and stars that turn with the ground, keeps each cloud's place as a fraction of the field, with the same size on screen at any zoom, and adds up walking step by step (`uScroll`). Clouds are rounder, so they look right from every side.
- **Ground:** floor tiles are flat top quads, so the map looked like paper at its rim. `game/groundEdges.ts` hangs one side quad (0.5 tiles, tile colour, darker towards the bottom) under each tile side that has no floor next to it. Full boxes per tile would show their side faces at tile seams. All sides share one InstancedMesh for the whole room, so it is one more draw call whatever the floor batching or zoom, and a floor change only looks at the tiles around it. The sides grow in with the floor on room entry; floor changes during that animation are drawn when it ends.

### Server

- The report showed 35 of 120 five-second samples above 38.5 ms, most often 20 s apart. Nearly all were blocks of 19-39 ms, under the 50 ms logging threshold, so nothing named them.
- `achievementStore.ts`: time near a campaign billboard was written to SQLite on every 50 ms tick for every player in range. Each write adds one page to the write-ahead log, and every 1000 pages SQLite syncs the log and copies it into the database on the game thread. Three simulated players triggered that every 16.7 s. Billboard time now joins walked tiles in one queue that is saved in a single transaction every 4 s and on shutdown.
- `achievementStore.ts`: counting progress by key prefix used `LIKE`, which cannot use the index and read every key a wallet has, up to 17 times per request. It now reads an index range. `GET /api/achievements/me` for a wallet with 60,000 tile keys went from about 110 ms to about 3 ms in the store. Joining a room uses the same counts.
- `achievementStore.ts`, `cosmeticStore.ts`: counters, points and reward entries are read once per list, and the one-time cosmetics reset is checked once per process instead of before every query (194 queries down to 60).
- `adminSystemMonitor.ts`: stalls and slow work from 20 ms go to the admin report and to CPU recordings. The console threshold is unchanged. The probe runs every 10 ms, because it only sees the part of a stall after its timer was due. The log ring holds 500 lines so a report still covers ten minutes.
- `index.ts`, `rooms.ts`: `client join` now covers the whole connection handler, including the session and profile checks before the room join. Closing a connection is logged as `client leave`.

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
