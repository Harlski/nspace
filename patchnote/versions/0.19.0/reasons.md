# Reasons — 0.19.0 (patch-notes version)

**Patch-notes version:** `0.19.0` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

The first minute of somebody without an account: Play is a game and no longer a room with games. It was made in 20 rounds with one change each. In every round somebody who knew nothing of it chose between before and after, from pictures of the same minute, and only what was chosen stayed.

The Experience Hall with others: people who want the same game are in one, anybody can be asked to it, going again happens on the results, Hidden Path is a race, and Color Call has three lives. Two new games in it: Skid and Overboard.

---

## By area

### Repo / docs

- `docs/guests.md` has the first games, the hats and Rusty. Short notes are in `experience-hall.md`, `games-in-posts.md` and the checklist.
- `docs/experience-hall.md` (Skid, Overboard, a hall with room for twelve doorways): the two new games.
- `docs/experience-hall.md` (the lobby, asking somebody, going again, Hidden Path, the clock of Color Call), `docs/friends.md`, `docs/process.md`, `docs/features-checklist.md`, a principle in `docs/THE-LARGER-SYSTEM.md` ([reason_727314](../../../docs/reasons/reason_727314.md)).

### Client

- **First games** (`guest/firstGame.ts`, `table.ts`, `hallTable.ts`, `bounceTable.ts`): the game goes on behind the card and is theirs with Play. It was 4.5 to 5.8 seconds from Play to the Arcade on a slow phone in the lab, and then they still had to find a game. Now it is 1.1 to 2.2 seconds until they play.
- **Pictures of the games** (`gameTiles.ts`, `posters.ts`): on the front page, beside a game and after a run. Small ones are drawn posters with the player in them, the large one is the moving picture of the game.
- **Skid and Overboard among the first games:** third and fifth in the row, each with a poster. The front page has eight pictures instead of six, in two rows of four on a phone, so they take no more room than before.
- **The end of a run** (`worlds/world.ts`, `worlds/shell.ts`: `foot`): the world is drawn in what the buttons and pictures leave free. Before, it took one row of buttons for granted, and with the next games below it the player was behind them.
- **Levels, places, presents** (`levels.ts`, `gifts.ts`, `found.ts`; `balloons.js`, `places.js`, `gifts.js` in Big Bounce): after a few jumps every jump looked the same. Now something is always about to happen.
- **Hats** (`hats.ts`): kept in the browser, worn in the first games and on the posters.
- **Rusty** (`robot.ts`, `slideRobot.ts`): alone there was nobody to laugh at or to beat. He plays by the rules of the game through `Solo` and `BounceSolo`. In 30 races each with scripted players, one who does nothing never won, a weak one won 12, and a beginner all of them.
- **Slide** (`connected/worlds/slide.ts`): six looks for the rooms, a village around them, confetti at the gate. New pictures of the game, also the one for posts.
- **Big Bounce 1.0.2:** arms and legs, and a landing on the head. `bundleKB` is 160.
- Tried and taken out again: Slide as the game behind Play, Paint Rush as the second game, lights placed where a beginner gets, and a rocket for whoever is stuck.
- `connected/hallLobby.ts` is a title and, while they wait, a bar at the bottom; what had covered the floor is gone. `hallPeople.ts` (with `hallRows.ts`): the count at the upper edge and the list behind it, with Invite, Join, the link, guests and taking somebody out. `hallAsk.ts`: being asked while a game fills the screen.
- In the seven games with a world of their own people wait on its floor (`worlds/shell.ts`, `world.ts`: `waits`), and can walk about there.
- `hallAgain.ts`, `hallOver.ts`, `worlds/shell.ts`: the round arrow over whoever wants to play again, the countdown, and whoever leaves fades out.
- `hallClock.ts`: the time of a run goes by the clock of the server and never jumps. Before, each message set it anew by the time it came in, and when all had chosen in Color Call the line lost up to 15 % in one picture.
- `worlds/hiddenPath.ts`: with others the same steering as alone. `hallColorCall.ts`: lives, a ring below the own figure while names are off, and people on one tile stand next to each other.
- `friends.ts`: Join beside a friend in a game, Play together for the others.
- `worlds/skid.ts`, `worlds/overboard.ts`: the two new games, each with its light, sounds and end. `worlds/shared/rink.ts` and `tide.ts` are the same files as on the server.
- `worlds/overboard.ts`: one swipe is one way (`goesOn`, `turnsLater`), because nobody can swipe once for each of seven tiles while a wave is coming. Shoves are worked out on the client at once (`foresees`): the server is only sure of them 420 ms later, and until then figures jumped a whole tile.
- `worlds/world.ts` has `turnsLater`, `worlds/steer.ts` a picture that is turned (`yaw`) and `pulled`, `worlds/things.ts` the star that Skid and the celebrations share.
- `hallInfo.ts`: a game can have a third line of its own for the Daily Challenge (`info.day`, Slide and Skid).
- `worlds/again.test.ts`: every game is played twice, and the world has to look the second time as it does the first time.
- `hall.css`: on a phone the name of a game no longer lies under the button with who is here while **How to play** is open.

### Server

- `GET /api/guest/status?new=1` says with `first` which games Play starts: Big Bounce when it is on, and the games of the hall that have a banner in the Arcade (`FIRST_GAMES` in `rooms.ts`).
- `hall/hall.ts`: `together` brings people into the invite that is open, `own` raises another one; `ask`, `decline`, `to`, `again`; `tickAgain` and `afterOf` for the results; whoever presses Join too late watches that game.
- `hall/asks.ts` (one person asks another), `hall/company.ts` (whom somebody could play with), `hall/waiting.ts` (the floor they wait on).
- `connected/friends.ts`: `between` (ask, see or neither) and `company`; `game` and `waits` for a friend in a game.
- `hall/hiddenPath.ts`: a race. `Seen` holds where each player sees each other one, and nobody is ever told that somebody is ahead of them. Points come when the crossing is over.
- `hall/colorCall.ts`: `lives` (three, a setting), `GRACE_MS` 300 instead of 150. `hall/shared/rules.ts` has the choice, `hall/achievements.ts` 1,500 and 3,000 points instead of 1,000 and 2,500.
- A game that nobody has a point in has no winner.
- `hall/skid.ts`, `hall/overboard.ts`, `hall/shared/rink.ts`, `hall/shared/tide.ts`: the rules. Crabs in Overboard fill the beach up to five, and alone they are who one plays against; they come from the seed, so the Daily Challenge is the same for everybody. `achievements.ts`: eight new ones. `shared/rules.ts`: time for Skid, speed and lives for Overboard.
- `hall/rooms.ts`: the hall is 21 × 21 tiles instead of 15 × 15, for up to twelve doorways.

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- Two new switches, `hall:skid` and `hall:overboard`, off by default. No new tables or variables.
