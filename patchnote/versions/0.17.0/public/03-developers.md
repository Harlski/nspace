# Public patch notes — developers (`0.17.0`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- **Walking ahead:** `moveTo` can carry `seq`; the server answers with `moveAck`. `Game.getSelfPosition` is the server's word on where you stand, the mesh may be ahead of it. Everything the server checks must use the first.
- **Edits, chat:** plain block edits carry `editSeq` and `editRoom` and are answered with `editDone`; chat lines carry `chatSeq` and `chatRoom` and are answered with `chatDone`. Edits: up to 5 at once, still one per 200 ms over time.
- **`/ws/enter`:** a socket that is opened on the login card. The server checks the session and waits up to 30 s for `enter`; before that nobody is in the world.
- **Login of the game connection:** offer the protocols `login.<JWT>` and `nspace` when you open `/ws` or `/ws/enter`; the server answers with `nspace`. `token` in the address still works for older pages and will go.
- **`bigMessageNext`** goes ahead of every `welcome` and of messages of 32 KB and up. A client that waits for `welcome` must not expect it to be the first message.
- **Connection watch:** `clientPing` after 3 s of silence. See `client/src/net/connectionWatch.ts` and `reconnectPolicy.ts`.
- **Panels** that open with their last content: `createAccountMemory`, `quietRefresh` and `createPanelIntent`. Rules in `docs/process.md`.
- **Drawing:** effects that never stop use `requestAmbientFrame()` (30 a second, one shared clock) instead of `requestRender()`.
- **Buttons:** act on `click`, not on `pointerdown`, so that keyboards work and a tap never falls through to what lies below.
- **Refusals:** `placeBlock` and moves answer with `{ type: "error", code }`, such as `place_too_far` or `object_locked`. The full list is in `docs/process.md`.
- **New likes** (`ROOM_LIKE_NEWS_ENABLED=0` turns it off): your own rooms in `roomCatalog` can carry `likesSeen`, and the client answers with `roomLikesSeen` when they are on the screen. See `client/src/ui/roomLikeNews.ts`.
- The build hotbar has a fixed number of rows (`--bhb-rows`), and `fitBuildBar` in `client/src/ui/hud.ts` leaves out labels and recent slots until everything fits. After adding a button to the bar, check it on a phone held sideways; see `docs/build_menu.md`.
- `#hud-mode-tab-build`, `.hud-build-mode-strip` and `.hud-pay-right-rail` are gone. Use `.build-quick-control`.
- All windows use one frame: `gameWindow` and `ask` in `client/src/ui/window.ts`, pages from `client/src/ui/pages.ts`, one at a time through `client/src/ui/oneWindow.ts`. Escape and the back button come with it; menus without a frame register with `layerOpened` or `watchLayer`. The rules and the screen sizes to check are in `docs/ui-styling.md`.
- Notices go into one column: `notes(parent).append(el)`, order in `client/src/ui/hud-notes.css`.
- `createColorField` (`client/src/ui/colorField.ts`) replaces `paletteHueRing`, `paletteHueHexPopover` and `paletteSvPicker`.
- `backgroundNeutral` of a room takes `#rrggbb` besides `black`, `white` and `gray`.
- [NEW] `client/src/feel/`: `mountFeel(game, sound, me)`. Wrap every change to the blocks of a room in `blocksChange(add, remove)` and call what it returns once they have changed. It only draws and plays sounds; an error switches it off and the game goes on.
- [CHANGE] `blockClaimResult` no longer has `mineTier` and `mineBurst` no longer has `tier`. `mineBurst` is sent for every mined block, except those of a hidden admin. A tab still open from before this version shows the amount without a burst until it is reloaded.
- [CHANGE] `server/src/mineTier.ts` is now `mineJackpot.ts` with `isJackpot(luna)`; `client/src/miningFx/tiers.ts` is now `look.ts` with one look.
- [CHANGE] `sound.blockAsked` and `sound.blocksAdded` are replaced by `blockPlaced`, `blockRemoved` and `goldKnock`. `sound.musicAt()` is the clock for everything that moves to the beat, also while the music rests.
- [NEW] `Game.poseBlock`, `copyOfBlock`, `ownBlockMesh` and `isBareFloor`, to move a placed block for a moment without changing the world.
- [NEW] `wave` in both directions (`toAddress`, `noMore` in; `fromAddress`, `toAddress?`, `back` out) and the error `wave_soon`. `roomLiked` (`x`, `z`) to whoever is in a room that gets a like.
- [CHANGE] `dailyEarnAllowanceExhausted` is now also set on the last paid `blockClaimResult` of the day.
- [NEW] Achievement criteria `days_here` with a `threshold`. `evaluateLoginStreakAchievements` is now `evaluateVisitDayAchievements` and looks at both, days in a row and days here.
- [CHANGE] New titles and descriptions for `mining-jackpot`, `mining-high-roller` and `mining-front-row-seat`. Ids, thresholds and points are the same.
- [NEW] `GET /api/me/stats` has `daysHere` and `bestStreakDays`; the own `GET /api/player-profile/:address` has `visits`.
- [NEW] `sound.roundEndsIn(ms)` and `sound.roundOver(breath)` for the end of any round; `sound.balls()` returns the kicks with `hard` from 0 to 1.
- [CHANGE] Addons: `wins` in the state of a game goes on from earlier games of the same two players. Space draws it; a front end has nothing to do.
- [NEW] World map (`atlasMode`, off by default): WebSocket messages `atlasOpen`, `atlasSave`, `atlasClose` and `atlas`, `atlasLive`, `atlasSaved`. See `docs/world-map.md`.
- [NEW] A new kind of game goes on the map through `atlasActivities` in `rooms.ts`, without a client change.
- [CHANGE] `GET /api/rooms/:id/preview` no longer contains teleporter destinations, doors to rooms that are not public, or the access lists of gates.
