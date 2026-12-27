# Public patch notes — developers (`0.15.0`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- **System overview:** `server/src/serviceHealth.ts` checks the services and keeps their history, `server/src/featureSetup.ts` says what a feature still needs. `/api/admin/system/snapshot` has `services` and `setup`. The `/health` of each service has `version` and `uptimeSec`; `GET /v1/meta/features` of payment-intent-service also has `recipients`; payout-service has `GET /v1/wallet` (bearer secret).
- **Gold rooms:** `server/src/goldRoom` (engine behind a `GoldHost`, like land) and `client/src/goldRoom`. WebSocket: `goldRoom` (with `thanks`, the card over the Resident), `goldPlaces`, `goldGift`, `goldNotice` from the server; `goldPlaces`, `goldGift`, `goldCancel`, `goldGo`, `goldAllow` from the client. New Payment Intent feature `nspace.gold_room.gift`. `GET /api/integrations/v1/gold-room` says where it is.
- Session replay is new: `analytics-service/src/replay/` (`/v1/replay/*`), `server/src/adminReplayRoutes.ts` (`/api/admin/replay/*`, `/admin/replay`) and `client/src/replay/` (`replay.html`, drawn with the `Game` class). Removed: `/api/replay/*` and the localhost panel in the main menu. See `docs/adr/0031-session-replay.md`.
- Event Log: `move_to` has `route`, `speed` and `free`; `session_start` has `x`, `z` and `device`; new kinds `player_arrive`, `walk_stop`, `walk_blocked`, `mine_empty`, `walk_auto` (`server/src/replayCapture.ts`).
- `movementWatchClickIntent` with `no_path` or `mine_empty` is now always sent, not only while Movement Watch is on.
- [CHANGE] Cross-room teleporters skip `PORTAL_MIN_MS`. Other room changes keep it. No WebSocket message changes.
- [CHANGED] The client starts in `boot.ts` with the login screen, and loads `main.ts` (the game) after it. Do not import the game from there; see "Loading" in `docs/build.md`.
- [CHANGED] A new `nimiq-icons` icon has to be listed in `client/src/ui/nimiqIconIds.ts`.
- `remotePoseFromMoveOrder` continues from the last simulated step. The result must stay identical to a full replay (`moveOrderPlayback.parity.test.ts`). Change stored block data through `PlacedObjectMap.set`, because its `revision` tells playback to start over.
- The minimap repaints edited tiles only. Code that replaces a large part of a room on the client must call `markMinimapRoomChanged`.
- `moveAbort` and `poseHeartbeat` positions now update the client's last-known player snapshot. Messages are unchanged.
- `Game` sizes only the drawing buffer of a preview (`setSize(..., false)`), so every host must size its canvas in CSS.
- [NEW] `client/src/clientRefresh/`: wrap a flow that a reload would spoil in `holdReloadWhile()`; `reportMissingChunk()` tells whether a failed `import()` is due to a new release. See `docs/live-service-implementation.md`.
- `GET /pixels.png` is now a palette or RGB PNG instead of RGBA, and much smaller. The size (1000×1000) and the colors are the same.
- [CHANGE] The Shop tab shelf uses helpers in `client/src/cosmetics/shopShelf.ts`. `mountWardrobePanel` accepts `onOpenAchievements`, and the Shaper link follows `isShaperReachable()`.
- Membership lives in `server/src/membership/` and `client/src/membership/`. Routes: `GET /api/membership/me`, `GET /api/membership/intent/:intentId/pay` (public, for the page `/pay/membership/:intentId`), `POST /api/membership/intent`, `/sync`, `/claim-item` and, without a payment service outside production, `/pay-test`.
- Player snapshots can carry `membership`. `onlinePlayers` can carry `visitsLeft`, `joinRoomFailed` has the new reason `visit_limit`, and `membershipChanged` is new.
- Patrons board: a billboard with `billboardKind: "patrons"`, placed with `placeBillboard` and `kind: "patrons"`. `GET /api/membership/patrons` is public and has the name and wallet of every Patron (the wallet is for the identicon).
- Shop entries for a signed-in member can carry `memberPct` with `listPriceLuna`. `dealPct` still means the Daily Deal only.
- Testing membership: in-game Admin button, **Membership** tab. Sets your own membership and rehearses payments; `/api/membership/debug` does not exist in production. `membershipChanged` carries `paid`; a rehearsed payment that goes through sends it like a real one.
- `usernameAssignmentError(name, wallet)`: "The Creator" is reserved for one wallet, in any spelling.

- **[NEW]** Make a game for Nimiq Space: `npm run addon:new`, `addon:dev`, `addon:check`. Guide in `docs/addons/making-a-game.md`.
- **[NEW]** Rules or settings too narrow? `docs/addons/proposing-a-change.md`.
- Socket messages `addonCall`, `addonState`, `addonGone`, `addonResult`, `addonRoom`, `addonShow`, `addonList`, and `welcome.addons`.
- **[NEW]** The guides are public at `/docs`, with a page for AI agents and plain Markdown at `/docs/<page>.md`.
- New room `dev-wilds-overspace`: knocked-out players go there instead of the Hub. `enterPortal` on the portal's tile starts a 7 s launch, announced to the room with the new `wildsAscend` (`address`, `ms`); then the server moves the player to the start of zone 1 (`dev-wilds`). `joinRoom` into it is refused.
- `wildsDeath` has a new field `blow`: the enemy, where it stood, and the tiles and wind-up of each stage of its last attack, or `null`.
- `client/src/wilds/overspace/layout.ts` mirrors `server/src/wilds/overspace.ts`; a test compares them.
- The Overspace takes the look of the zone the player fell in: one `World` per zone in `client/src/wilds/overspace/looks/worlds/`, on top of `base.ts`. `zones.ts` mirrors the floor colours of `server/src/wilds/layout.ts`; a test compares them. A new zone needs an entry in both. Try them with `?wildsOverspace=11..16` (zone 1 to 6), or in the FX lab, which has five other looks (`1..5`) and a **Get knocked out** button on development servers.
- New sound effect `wilds-portal`. See `docs/sound.md`.
