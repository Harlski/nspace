# Reasons — 0.17.1 (patch-notes version)

**Patch-notes version:** `0.17.1` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Two community games with a world of their own. They fill the window, people from all rooms go in one by one, without an invitation, and come back to the tile they stood on.

- Big Bounce is always open, for up to 24 in a hall, with two ways to play: `standard`, and `infinite` without an upper limit.
- Hush is for up to four in dark caves. A room begins every minute, and three wait.

A banner for each of them and for Color Call: walk up, press Play, jump into the picture, and jump out of it afterwards.

Session Replay shows what a player had on the screen in these games.

**Experience Hall:** games of the server itself, each run in a room of its own, with three leaderboards per game and a moving picture that explains it. First game: Color Call. Players get two new parts for their own experiences, Falling tile and Random. The hall and each game have a switch that is off.

Unused code is out: about 4,700 lines that nothing called, drew or read any more. That part changes nothing for a player.

---

## By area

### Games with a world of their own

- **Why:** Nimiq Space has few people at once, spread over many rooms. A game that has to gather people in one room first is mostly waiting: calling, reading, counting in, a clock. So everybody goes in alone and finds whoever is there. What came out of the research and the prototypes: a first success within three seconds, the answer to the finger at once, a fall that costs nothing but the run, one number, and others in view who cannot be in the way.
- **Kinds** (`server/src/communityGames/kinds/types.ts`): `RoundKind` for two, in a panel, and `PlaceKind` for a world. A `PlaceKind` says how many fit (`most`), whether it begins on the clock (`rooms`) and which ways to play it has (`modes`).
- **Halls** (`places.ts`, `OpenPlaces`): one world for each game, for the people of all rooms. Newcomers go into the fullest hall with room. With `rooms` three start times are offered, one a minute: `place.room` goes into another one until it begins and once it is over. People who blocked each other get different halls of the same time. With `modes` each has halls and marks of its own, and `place.mode` changes between them.
- **What is kept:** `placeBook.ts` (best of today and ever, runs of 30 days, 3,000 players and 40 runs at most for each way to play), `placeStore.ts` (`place-records.json`, written with a delay and at shutdown). Nothing of guests.
- **Messages:** `addonPlace` with everything, `addonNews` only when something happened. 12 calls per second, bursts of 24. `most` in `addonList`.
- **The room** `game-world-<id>` (`server/src/gameWorlds.ts`, `rooms.ts`) is left out of saving, the World map, visits, achievements, Mosquito Tag and the Ambient Cast.
- **SDK** (`addons/sdk/1`, additions only): `news`, `view` and `resize` in `space.start`, `stage`, `tones`, `calm`, `touch`, `space.inset`, `space.volume`, `space.inView`, `space.faces`, `space.time`, `space.replay`.
- **Client** (`client/src/communityGames/gameWorld.ts`, `roomTiles.ts`): the way in and out, the people at the top, the rooms that wait, the result with the next rooms. The world is not drawn while a game covers it.
- **In the room** (`away.ts`): who went in from the games menu is drawn small, jumping, on the tile where they stood, with **Join** beside them.
- **Lab** (`client/src/dev/gamesLab.ts`, `labBots.ts`): one to four views, made-up people (`bots`), a room that begins soon (`wait`), a way to play (`mode`).
- A guest who was let into a private home keeps their pass while they play (`homes.playing`), also after a lost connection.
- **Play** in the menu of another player has two columns when the window is low and there are more than five games.
- `gameCall.join` is translated.
- **Docs:** `docs/addons/worlds.md` and `open-places.md` (public at `/docs`), four proposals, two principles.

### Big Bounce (kind `bounce`)

- The page works out the jump of its own player and sends when they held and let go; the server works it out again and gives the points. What cannot be true is refused.
- **`standard`** (`bounceRules.ts`, `rules.js`): more turns and cleaner landings throw higher, and each meter takes more than the one before.
- **`infinite`** (`bounceEndless.ts`, `endless.js`): people turn faster than can be seen. For the last part of the fall time nearly stands still, so they can see how they lie and turn on until they are upright. Each clean landing multiplies the height. Above 40 meters each doubling is the same step in the world as it is drawn, so there is always something ahead: sky, planets, stars and beyond, and another kind of light with each doubling (`cosmos.js`). A jump never takes long.
- Falling over ends the run in both. Runs are kept only of `standard`.
- The page asks how to play (`choose.js`), with who is in there and the mark to beat.
- `openPlaces.test.ts` and `bounceEndless.test.ts` hold the formulas of the page against those of the server.

### Hush (kind `dark`)

- Caves are dug by the server, each larger than the one before and with one more hunter. The fire burns faster in each. Enough crystals in the fire, and the floor gives way into the next one.
- **Only what somebody has seen or heard is sent.** Every screen shows the same circle of the cave, whatever its size.
- **Light works both ways:** hunters glow and are seen early. One that was seen and is in the dark again plans another way, not the one it was on and not through the light.
- How many crystals the fire needs goes with the cave and the number of people. More at once count for more, and make people slower and louder.
- **Walking:** the page moves its own player at once and sends when they turned. The server goes back to that moment, 600 ms at most.
- Before a room begins people warm up in a small cave. `hush.test.ts`.

### Session Replay in these games

- **Why:** a world was an empty room in the replay, so nobody could see what a player had seen when something went wrong.
- **Server** (`places.ts`): `addonHall` with all of a hall every 10 s and when somebody comes in, `addonHallNews` in between. Written only while Room Recording is on, sent to nobody. `scrub.ts` takes the names out as everywhere, and nothing of it goes to `history/`.
- **Analytics Service** (`recording.ts`, `stretches.ts`): keeps these lines for a replay. The time of a game counts as play, so skipping idle time leaves it in.
- **Client** (`client/src/replay/gameReplay.ts`): opens the page of the game over the picture of the room and feeds it with these lines, on the clock of the viewer.

### Banners

- **Server:** a billboard of kind `game` with a `gameId` (`billboards.ts`), placed and changed by admins. `banner.enter` in the engine; `addonLeap` for everybody in the room, before the move on the way in and before the return on the way out (`comeHome`). Nothing for hidden players.
- **Client:** `banner.ts` paints the picture, who plays and the best mark of each way to play, and makes the rings; `leap.ts` jumps; `hexWindow.ts` draws the growing and closing hexagon over the running room; `closeUp.ts` leads the camera. The room is drawn until the hexagon covers it. With less motion the picture stands still and the change is a fade.
- **Color Call has a banner, too** (`gameId: "hall:color-call"`). The engine passes such a banner on to the hall (`behindHallBanner`, `ExperienceHall.enter`, `landIn`), and the player goes into an ordinary room of a run, one second after the jump. There they choose (`phase: "choose"`, `hallChoose.ts`): whoever walks up to a picture and jumps in wants to be in the game, not in a window with tabs. It is the same three ways and boards as in the window, and somebody who waits there sees others who wait anywhere. `door` in the run says which banner they came by, so that every way out, also when the game is switched off, leads through it.
- `hallDoor.ts` covers the window only while the rooms change: on the way in with the name of the game, on the way out with a still of what was there. When no room comes it gives up after 12 seconds and goes back to the banner.
- `leap.ts`: a new leap of somebody who is still in one shows their name again first. Without that the name stayed away for good when somebody was refused after the hexagon had opened.
- **Two banners close together** (`banner.ts`, `at`): Play leads into the one in front of the player, and only that one shines. Pressing on another one in reach goes into that one.
- `banner.ts`: a banner without a game leaves out its layer of text, because Chromium now and then keeps the old text when a canvas is only cleared.
- Session Replay draws the banners in a room (`replay/banners.ts`). They were black before.
- `banner.webp` and `banner` are required for games with a world and refused for others (`manifest.ts`, `scripts/addon-check.mjs`).
- **Build bar:** tool **Game banner** in Display. `bhb--small`: slots of 44px when the tools are wider than their row.

### The way into a game and back, without a stop

- **Why:** a hexagon that is painted again in every frame, and a room that is taken down and built again, stop the picture for a moment on both ways. Measured from traces of the browser, the time a picture comes late, for the way in and back together: 5 ms in a 4K window (144 ms without the parts below), and 119 ms on a phone screen with the processor slowed down four times (427 ms without).
- **The hexagon** (`hexWindow.ts`, `gameWorld.css`) is drawn once, and only moved, scaled and faded.
- **The room stays** (`Game.leaveAside`, `comeBackTo`, `main.ts`): it waits as it is, and only what changed meanwhile is put right.
- **The welcome** of such a room is worked through in slices of about 4 ms; what arrives meanwhile waits.
- **Shaders** are kept from room to room (`Game.keepShaders`), so no room compiles them again.
- Whoever goes into another room out of a game is in that one only (`rooms.ts`, test in `gameWorldRooms.test.ts`).

### Repo / docs

- New [docs/experience-hall.md](../../../docs/experience-hall.md): how the hall fits together and how to add a game. `experiences.md`, `process.md`, `live-service-implementation.md`, `features-checklist.md` and `AGENTS.md` follow. New principle in `THE-LARGER-SYSTEM.md` with `docs/reasons/reason_462917.md`.
- `docs/build_menu.md` describes the hotbar only; the old tab rows and their ids are out. `docker-deployment.md` and `features-checklist.md` no longer name the two payment features that were never written.
- `scripts/check-deploy.sh`: two counters that nothing printed are out.

### Client

- **Experience Hall** (`client/src/connected/hall*.ts`, `hall.css`): window with a card per game, page of a game with boards, line, bar of a run, results. `hallDemo.ts` draws the moving pictures; each game only gives its scenes. They stand still for people who ask for less motion.
- **The hall looks inviting:** a violet sky of its own (`look` in `DayNightState`), lamps, arrows and sparks at the doorways, and a floor that glows around the player (`hallDoorways.ts`). Going from one sky to another blends the colors (`mixLooks`), and a session replay shows the right one.
- **Experiences** in the Player Menu opens the hall when it is open, with the player-made ones below, and the list of player-made ones as before when it is not.
- `game/stageView.ts` and `Game.setStageView`: a camera that keeps a whole floor in view beside a bar, on every screen. `Game.setWalkHeld` stops walking on this screen as long as the server does not allow it.
- **Color Call, a round to remember:** the floor shows its colors, hides them, and only then asks for one with a large card (`HallGameUi.ask`). The bar keeps saying it. Tile lines stay on the hidden floor.
- **The end of a run is a picture** (`hallOver.ts`, `hallOverDraw.ts`): alone, players fall on through the sky onto a cloud; with others, a tower of tiles grows out of the clouds under everybody, as high as they got. It replaces the list of results and works for every game: the server sends `trail`, and `steps` and `tile` for each player. Screen readers get it in words, and people who ask for less motion a still picture.
- **Runs in session replay** (`client/src/replay/rooms/hall.ts`): the floor, the marks, who falls and the picture at the end, drawn by the game's own code on the clock of the recording and through the eyes of whoever is watched. `HallOver` takes a clock for it, `RoomPart.drawOver` puts the picture into a Clip, and `GAMES` moved to `hallGames.ts`. Names come from the recording, never from the run.
- **A calm sky behind Color Call** (`look: "dusk"`): a few dark clouds and stars, far darker than the colors of the floor.
- **Falling tile** and **Random** in the editor, the room and the tips (`coursesEditor.ts`, `coursesScene.ts`, `coursesPlan.ts`). Texts of these two exist in English so far, like all of `courses.*`; `hall.*` exists in all six languages.
- **Old build tabs** (`client/src/ui/hud.ts`): the hidden Objects/Room picker and tab rows were still built, measured and kept in step behind the hotbar. What they held is now plain state (`buildEditKind`, `applyBuildDockRoomCategory`). The layout variables that only they read are out as well.
- **Styles** (`client/src/style.css`, `mainSiteClient.css`): about 70 rules, unused variables and leftover comments, some 650 lines.
- Files nothing imported: `cosmetics/trailPresets.ts`, `game/billboardImagePresets.ts`, `adminCosmeticPreview.html`. Functions, parameters and exports without a caller, in about 60 files.
- **Fix:** `disposeInspectorPreviewSubtree` (`Game.ts`) called `dispose` on the list of materials instead of on each one, which would have thrown for a preview with more than one material.
- Checked by comparing every element, its place and its computed style between 0.17.0 and this version, on a phone (upright and sideways) and a computer.

### Server

- **Experience Hall** (`server/src/hall/`): `hall.ts` has lines, runs, the way back and the boards, `colorCall.ts` the rules of the first game, `game.ts` what a game has to be able to do. Layouts come from seeded random numbers, so a run can be repeated exactly; the seed of a day is drawn when it is first needed.
- `rooms.ts`: rooms of runs (`xp-…`) are laid for a run, never saved, in no list, and cleared afterwards. They do not count as discovered rooms. `putInRoom` is what experiences used before to put a player on a tile.
- New tables `hall_best`, `hall_daily`, `hall_days` and `hall_wins` in `connected.sqlite`, created by themselves. Event Log: `hall_banner`, `hall_line`, `hall_start`, `hall_end`.
- **Runs are recorded** (`hallRun`, `HallHost.record`, `ExperienceHall.recording`) where Room Recording is on: the state of the run whenever something happens in it, without names. `Unnamed` keeps it in a Moment, with everybody who did not agree as somebody else. `points` and `gained` moved from the view of Color Call to the players of a run, so a replay can show anybody's.
- New settings `hallMode` and `hall:color-call` (Off, Admins, Everyone), and `hall` and `hallGames` in `connectedFeatures`. Settings and switches of games come from `HALL_GAMES`. The doorway of a closed game is wall (`hallWith`, `layHall`).
- An error in a game ends the run it happened in (`safely`, `fail` in `hall.ts`): it is logged, its players go back, nothing counts. Without that, an exception in the shared loop would end the process.
- `colorCall.ts`: colors lie in patches (`patches`), the called one is picked after the floor is laid, and with others there is time to change one's mind (`timeAt`).
- **Experiences:** part kinds `drop` and `random`. A run rolls its own layout from what was published (`rollCourse`); the check before publishing counts the points that are there in every run (`surePoints`). `drops` in the run state, note `fell`.
- `competitionCarousel.ts` and the server's own copy of `analyticsNimiqPay.ts` are out; analytics-service has the one in use, and the test moved there.
- Functions, parameters, re-exports and page scripts without a caller. The analytics and advertise pages each make one request less, whose answer was not used.
- **Fix:** `flushWildsPersistNow` was written for the shutdown but never called, so up to a second of Wilds progress was lost at a restart. `shutdown()` calls it now.
- **Fix:** Sign in at the top of `/analytics` did nothing. The function it called was inside `load()` and could not be reached from the button.

### Tests

- `client/vitest.setup.ts`: a strong `WeakRef` for the tests. happy-dom keeps the callbacks of a `MutationObserver` only weakly, so a test failed whenever memory was cleaned up in the middle of it.

### payment-intent-service

- Two feature stubs that only answered "not implemented" are out. The one feature in use is unchanged.

### Deploy / ops

- _(none in this change set)_
