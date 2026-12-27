# Reasons — 0.15.2 (patch-notes version)

**Patch-notes version:** `0.15.2` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Session replay shows the room as it was, with everyone in it; admins get Moments, Clips, Automation Review and an AI service to ask; players choose what of theirs may be used, and the Privacy Policy says all of it. Two new games, a new card for games, and who won over the heads of the players.

---

## By area

### Repo / docs

- ADR 0032 (Room Recording) accepted, ADR 0033 (AI hand-off) new. `docs/THE-LARGER-SYSTEM.md` has a section on what a player keeps back ([reason_728415](../../../docs/reasons/reason_728415.md)). Glossary: Subject, Co-presence, Room Recording, Keyframe, Spent, Pointer Trail, Player View, Stretch, Automation Signal, Automation Review, Moment, Clip, Hand-off.
- Tic-tac-toe (`addons/tic-tac-toe`, 1.1.0) sets `board.keep` to 3 and fades the piece that goes next. Before, two players who know the game always drew.
- Two new games, Duel (`addons/duel`) and Falling floor (`addons/falling-floor`), with their proposals in `docs/addons/proposals/`. Like all games they are off in production until switched on in `/admin/games`.
- `addons/sdk/1/space.js`: `grid()` also draws the kind `move` (classes `gone`, `from`, `can`).
- The games lab (`npm run addon:dev`) shows the panel in the chosen language again.
- `addons/sdk/1/space.js`: `grid()` gives the square in `game.leaving` the class `leaving`.
- The setting is written up in `docs/addons/proposals/keep-newest-pieces.md`, and described in the guides in `docs/addons/`.

### Client

- **Viewer** (`client/src/replay/`): a block somebody mined was drawn as spent, or stayed gold when they finished, because the room was drawn as it is now. Blocks, players and chat now follow the recording, or are worked out from everybody's log lines when there is none; the viewer says which. Turning and tilting by hand, following anybody by clicking them, the mouse and view of the player, and stretches of the same play as one line (`Walked around for 14 s`).
- **Every kind of room** (`client/src/replay/rooms/`): Free Play had no ball in a replay and the Wilds were an empty map. One part per kind now draws the ball, keepers, score and clock, the Wilds and the Overspace, the maze countdown, land zones, The Shaper's mannequins, gold rooms, rock paper scissors and Mosquito Tag, with the game's own code (`wilds/swing.ts` and `rps/mount.ts` were split off for it).
- **From one player to the next** (`visit.ts`, `sessionView.ts`): going on with somebody else's visit meant going back to the list and finding the moment again. **Watch** or `W` swaps the visit on the same page, once it can be drawn; Back and Forward work; **Visits** lists the player's other visits.
- **Clips** (`client/src/replay/clip/`): the Moment is drawn picture by picture on a clock of its own, so a slow computer does not drop pictures. H.264 with WebCodecs, MP4 written by hand, no new dependency. `disguise.ts` replaces everybody who did not agree.
- **Play trace** (`client/src/playTrace.ts`): only when `welcome` has `playTrace`. Mouse, view, tab, windows and frame rate every 5 s.
- **Privacy window** (`client/src/ui/privacyModal.ts`) in the Player Menu, in all six languages. The switches show nothing until the server answered, and go back when saving fails.
- **Privacy Policy** and `TERMS_PRIVACY_DOCS_VERSION` (client and server): how the page is used, room recordings and how long they are kept, the AI service and how to opt out, videos.
- **Endings in a replay** (`client/src/replay/rooms/showdowns.ts`): drawn as in the game. What the live game and the replay share is in `communityGames/mountFinish.ts` and `rps/overHeads.ts`.
- Panel of community games (`client/src/communityGames/panel.ts`): the players face each other with the clock or score between them (`middleText`), the round above the score in games of rounds, and the games won above the clock in a rematch. Rounds without points show the round above the clock. The colored lines around the names and the clock bar are gone; the name has the color of the player's pieces.
- Endings over the players' heads (`client/src/communityGames/finish.ts`, models in `finishModels.ts`): crown, trophy, flags, rockets, balloons. Loaded with the first one. Players on one square get their halves moved apart. What they share with the rock paper scissors show moved to `client/src/rps/voxelActor.ts`. `/rpsLab.html?finish=crown` shows them in development.

### Server

- **Room Recording** (`server/src/replay/roomRecorder.ts`): what a room is told, once per room, zipped and written off the tick. Falls behind: a marked gap, never a slower game.
- **What a room has of its own** is in the Keyframe (`recordingAlso` in `rooms.ts`), or a recording that starts in the middle of a match has no score. The Wilds send each player their own view; `replay/wildsTold.ts` makes one for the room.
- **Deeds** (`server/src/replay/deeds.ts`): goals, matches, fights, things gathered, achievements and purchases were not in the Event Log, so such a visit looked like somebody standing around. They are read from the messages players get, and `analytics-service/src/replay/deedWords.ts` puts them into words for the viewer and the AI service.
- **Retention** (`server/src/replay/retention.ts`): 30 days for traces, 90 for recordings, names out of Moments after 90.
- **Refusals** are logged where answers are sent (`server/src/replay/refusals.ts`), so every "no" from the server is a Snag without its own code.
- **AI hand-off** (`server/src/ai/`): the only way out. Names and messages of players who opted out are removed before sending; unchecked text throws.
- **Player choices** (`server/src/playerChoices.ts`, `/api/player/choices`).
- **Analytics Service** (`analytics-service/src/replay/`): who was around, spent blocks, stretches, Automation Review, first ten minutes, digests for the AI service, ideas for Moments.
- `/admin/replay` has tabs for new players, automation and Moments, saved filters and a question box. Feedback tickets link to the visit they came from.
- New dependency `@anthropic-ai/sdk` (server).
- Community games of the kind `board` have an optional setting `keep` (`server/src/communityGames/kinds/board.ts`): placing one more piece takes the player's oldest off the board, before the line is looked for. The state has `leaving`. A draw is now a board without a free square, not a number of turns; for games without `keep` that is the same.
- When a community game has a winner, the engine picks an ending at random (not the one before it) and sends it in `addonShow` as `stage: "finish"` for 5 seconds. Rock paper scissors has its own (`Round.ownFinish`), except when somebody leaves or nobody chooses. A draw has none.
- Kind `sealed`: optional `hearts` and `energy`. Energy is paid at the reveal, because a change before it would give the choice away. With hearts there are no points (`scores` is null).
- New kind `move` (`server/src/communityGames/kinds/move.ts`), call `move.to`, result `stuck`. The server sends the squares a player can go to.
- `fieldProblems` takes optional fields, for settings that `addon.json` may leave out.

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- Three switches under **Replay** on `/admin/settings`, all off. `ANTHROPIC_API_KEY`, `AI_REVIEW_MODEL`, `AI_REVIEW_MAX_PER_DAY` are optional. No new volume, port or service.
