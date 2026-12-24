# Public patch notes — developers (`0.13.0`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- [CHANGE] New `RoomWarp` client module keeps the old room on screen through every room change; `Game.applyRoomFromWelcome` takes `warp`, `BlockPhaseIn.step` takes optional shared ring timing, and `hud.setLoadingProgress` is gone.
- [CHANGE] Built-in door `spawnX`/`spawnZ` are now the return door's own tile. `pickReturnTile` does the same for placed teleporters.
- [CHANGE] `?wildsEntry=` and its cover styles are gone; the Wilds use the Room Warp.
- [NEW] WebSocket: `listOnlinePlayers` is answered with `onlinePlayers`, and `joinPlayer` (`address`) goes to that player's room. The server decides who can be followed. Room ids are never sent, because a private room's id is its join code.
- [CHANGE] Soccer Challenges and Tag Calls are drawn by one HUD card (`client/src/ui/gameCallCards.ts`) instead of canvas sprites with their own hit tests.
- [CHANGE] Admin pages share `server/src/adminUi.ts`. `GET /api/admin/rooms` also returns `ownerName`, moderation rows return `byName`, and the `wallet` filter on `GET /api/admin/feedback` also takes a username.
- [PERF] `server/src/jsonFileCache.ts` keeps a parsed JSON store until its file changes. The result is shared: code that edits a store must parse its own copy.
