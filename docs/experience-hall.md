# Experience Hall

Ten small games that belong to the server. They are different every time, have leaderboards, and are played alone or with others. Each is a world of its own: nothing of Space is on screen until the player comes back. Players choose one from **Experiences** in the Player Menu, at its doorway in the hall, or jump into its banner in any room. What players build themselves is in [experiences.md](experiences.md).

| Part | Where |
|------|-------|
| Lobbies, runs, results, who gets told what | [`server/src/hall/hall.ts`](../server/src/hall/hall.ts) |
| Who is in which invite | [`server/src/hall/invites.ts`](../server/src/hall/invites.ts) |
| Asking one person | [`server/src/hall/asks.ts`](../server/src/hall/asks.ts) |
| Whom somebody could play with | [`server/src/hall/company.ts`](../server/src/hall/company.ts) |
| Waiting on the floor of a game | [`server/src/hall/waiting.ts`](../server/src/hall/waiting.ts) |
| The games there are, with color and number of players | [`server/src/hall/catalog.ts`](../server/src/hall/catalog.ts) |
| What a game has to be able to do | [`server/src/hall/game.ts`](../server/src/hall/game.ts) |
| The hall, its doorways, the rooms of runs | [`server/src/hall/rooms.ts`](../server/src/hall/rooms.ts) |
| Random numbers that can be repeated | [`server/src/hall/random.ts`](../server/src/hall/random.ts) |
| Tables (`hall_*`) | [`server/src/hall/store.ts`](../server/src/hall/store.ts), in the shared `connected` database (`CONNECTED_SQLITE_PATH`) |
| What whoever invites can change, and the seed | [`server/src/hall/shared/rules.ts`](../server/src/hall/shared/rules.ts) (the client copy is in `worlds/shared/`; a test compares them), [`client/src/connected/hallRules.ts`](../client/src/connected/hallRules.ts) |
| Achievements | [`server/src/hall/achievements.ts`](../server/src/hall/achievements.ts) |
| Replays | [`server/src/hall/tape.ts`](../server/src/hall/tape.ts) (what is kept), [`client/src/connected/hallReplay.ts`](../client/src/connected/hallReplay.ts) (what shows it), `hallReplayFloor.ts` (Color Call in it) |
| Links to a game and to a replay | [`client/src/invite/gameLink.ts`](../client/src/invite/gameLink.ts), [`client/src/invite/replayLink.ts`](../client/src/invite/replayLink.ts) |
| Boards with replays, days that are over | [`client/src/connected/hallBoard.ts`](../client/src/connected/hallBoard.ts) |
| Messages | [`server/src/hall/wire.ts`](../server/src/hall/wire.ts) (the client copy is `hallTypes.ts`; a test compares them) |
| Color Call | [`server/src/hall/colorCall.ts`](../server/src/hall/colorCall.ts) |
| What the nine other games share: hops, their clock, judging what arrives late | [`server/src/hall/world.ts`](../server/src/hall/world.ts) |
| Their rules | `crossfire.ts`, `longRun.ts`, `vault.ts`, `slide.ts`, `hiddenPath.ts`, `paintRush.ts`, `blendIn.ts` (with `crowdPlan.ts`, who goes where in its crowd), `skid.ts`, `overboard.ts` next to it |
| What server and client both work out | [`server/src/hall/shared/`](../server/src/hall/shared/), with the same files in `client/src/connected/worlds/shared/` (a test compares them) |
| Room code: laying rooms, moving players, walking | [`server/src/rooms.ts`](../server/src/rooms.ts) (search for `hall:`) |
| Window, lobby, what is on screen in Color Call | [`client/src/connected/hall.ts`](../client/src/connected/hall.ts) |
| The title, and the bar at the bottom while they wait | [`client/src/connected/hallLobby.ts`](../client/src/connected/hallLobby.ts) |
| "3 players in Crossfire", and the list behind it | [`client/src/connected/hallPeople.ts`](../client/src/connected/hallPeople.ts), with `hallRows.ts` |
| "Ben invites you to Crossfire", on a title or on results | [`client/src/connected/hallAsk.ts`](../client/src/connected/hallAsk.ts) |
| Who wants to play again and who has gone, on results | [`client/src/connected/hallAgain.ts`](../client/src/connected/hallAgain.ts) |
| The time that is left, without jumps | [`client/src/connected/hallClock.ts`](../client/src/connected/hallClock.ts) |
| The run that goes on behind a title | [`client/src/connected/worlds/show.ts`](../client/src/connected/worlds/show.ts), with the runs in `worlds/shows/`, made by [`server/scripts/hall-shows.ts`](../server/scripts/hall-shows.ts) |
| The way in through a banner | [`client/src/communityGames/hallDoor.ts`](../client/src/communityGames/hallDoor.ts) and [`passage.ts`](../client/src/communityGames/passage.ts) |
| Emojis for those who play | [`client/src/connected/hallCheers.ts`](../client/src/connected/hallCheers.ts) |
| The card over the head of whoever invites | [`client/src/ui/gameCallCards.ts`](../client/src/ui/gameCallCards.ts) (kind `hall`) |
| Banners of these games: icon and picture | [`client/src/communityGames/hallBanners.ts`](../client/src/communityGames/hallBanners.ts); `colorCallBanner.webp` in `client/src/connected/`, the others in `client/src/connected/worlds/pictures/` |
| Through a banner and back | [`client/src/communityGames/hallDoor.ts`](../client/src/communityGames/hallDoor.ts) |
| The picture at the end of a run | [`client/src/connected/hallOver.ts`](../client/src/connected/hallOver.ts), drawn with `hallOverDraw.ts` |
| Pictures that explain a game | [`client/src/connected/hallDemo.ts`](../client/src/connected/hallDemo.ts) |
| A new best and the first place: the way up on the board, and what each game throws into the air | [`client/src/connected/hallClimb.ts`](../client/src/connected/hallClimb.ts), [`client/src/connected/worlds/glory.ts`](../client/src/connected/worlds/glory.ts) |
| Results in words | [`client/src/connected/hallWorth.ts`](../client/src/connected/hallWorth.ts) |
| Buttons over a game that is played | [`client/src/connected/press.ts`](../client/src/connected/press.ts) |
| How a game goes: behind **How to play** and the "i" | [`client/src/connected/hallInfo.ts`](../client/src/connected/hallInfo.ts) |
| Points, lives, how far, who is ahead, and what to do now | [`client/src/connected/hallMeter.ts`](../client/src/connected/hallMeter.ts) |
| Every game the client can draw | [`client/src/connected/hallGames.ts`](../client/src/connected/hallGames.ts), used by the game and by session replay |
| Runs in a recording and in session replay | [`server/src/hall/kept.ts`](../server/src/hall/kept.ts), [`client/src/replay/rooms/hall.ts`](../client/src/replay/rooms/hall.ts), `hallStates.ts` |
| Doorways and light in the hall | [`client/src/connected/hallDoorways.ts`](../client/src/connected/hallDoorways.ts) |
| What Color Call shows | `hallColorCall.ts`, `hallColorCallDraw.ts`, `hallColorCallDemo.ts` next to it, and `hallWalk.ts` for the keys |
| What the nine other games show | [`client/src/connected/worlds/`](../client/src/connected/worlds/): `shell.ts` (window, way out, end), `stage.ts` (canvas, camera, sky), `world.ts` (clock, own and other figures), `steer.ts` (keys, finger, mouse), `ear.ts` (sounds), `things.ts` (figures and blocks), `floats.ts` (a few words over a place, such as "+15"), and one file for each game |
| Camera that keeps a whole floor in view | [`client/src/game/stageView.ts`](../client/src/game/stageView.ts) |
| Tests | `server/test/hall.test.ts`, `hallTogether.test.ts`, `hallRecords.test.ts`, `hallColorCall.test.ts`, `hallWorlds.test.ts`, `hallBlendIn.test.ts`, `hallRooms.test.ts`; `client/src/connected/hall.test.ts`, `hallClock.test.ts`, `hallDemo.test.ts`, `hallMeter.test.ts`, `hallWalk.test.ts`, `worlds/steer.test.ts`, `client/src/replay/rooms/hall.test.ts`, `client/src/game/stageView.test.ts` |

## Switches

Under **Admin → Settings → Together** there is one switch for the **Experience Hall** (`hallMode`) and one for each game (`hall:<id>`, for example `hall:color-call`). Each has three positions: Off (default), Admins, Everyone. A player can play a game when both are open to them, and the hall is open when at least one game is. So a new game can be tried by admins while everybody plays the others.

- A switch takes effect at once. Whoever is in a lobby, in a run or in the hall and loses it goes back to where they came from, with a message that says why. Results are kept.
- A game has a doorway while everybody who comes into the hall can play it. A game for admins only is in the window under **Experiences**, but has no doorway while the hall is open to everyone.

The hall is the room `experiences`. While it is open it is in the list of rooms, and an admin can place a teleporter to it.

### How the hall looks

- **Room for twelve.** 21 × 21 tiles, with the doorways along the two walls at the back, three tiles apart. Closed doorways are wall, and the others close up (`rooms.ts`). Each has a tile in `front` of it, which arrows lead to.
- **Sky.** Violet clouds and stars that slowly turn pink and back, whatever the time of day is elsewhere (`hallSky` in `rooms.ts`, colors in [`client/src/dayNight/sky.ts`](../client/src/dayNight/sky.ts); see [day-night.md](day-night.md)).
- **Blocks** (`hallWith`): the wall, two lamps for each doorway that is open, trees and crystals at the sides. They are ordinary blocks, so an older client shows them too.
- **Light** ([`hallDoorways.ts`](../client/src/connected/hallDoorways.ts)): arrows that run to a doorway, sparks, the glow of the lamps, and floor tiles that glow, most of all around the player. It is only drawn, and stands still for people who ask for less motion. A new doorway gets all of it by itself.
- **A click on a door means the door:** its light, lamps and sign lead onto its tile, not to the floor that is far behind it in the picture (`Game.setDoors`). A click on the door they stand in opens its window again.

## When something goes wrong

The hall runs in the same loop as all rooms. An error in a game would stop the whole server, so `hall.ts` catches errors around everything it asks of a game (`safely`). The error is written to the server log with `[hall]` and the id of the game. The run it happened in ends, its players go back with a message, nothing of it counts, and their run of the day is not used up. Other runs go on. If it keeps happening, switch that game off.

## Principles

- **The server decides.** Players move with the ordinary movement messages. The game looks at the tiles they arrive on and decides who falls, who is out and how many points there are. The client draws and explains.
- **Lobbies and runs have rooms of their own** (`xp-…`). They are laid when somebody needs them, never saved, in no list, and gone when nobody is in them. Nobody can walk in from outside. Color Call with others is played in its lobby, so everybody there sees it.
- **Everybody gets back.** At the end, with **Leave**, and after a lost connection, players return to the tile they came from, or to the Hub if they cannot go there any more. A guest in a private home is still a guest there after a run. From one run into the next, they still return to the first place.
- **Pictures before words, but never a riddle.** A game is explained by a small moving picture and three short lines ([How it goes](#how-it-goes)). In a run there is one line of text at most, at the moment it is needed. Whoever loses knows why.
- **What counts can be seen.** Points, lives and how far they are stand at the upper edge of every game, in the same place ([On screen](#on-screen-while-they-play)).
- **Everything answers.** Each press of a key, the mouse or a finger can be seen at once, however quickly somebody plays, also when it leads nowhere.
- **Somewhere else.** From the first moment nothing of Space is on screen or to be heard: no bar, money, messages or music, and chat only in the lobby. Only a lost connection may come in between. What came up meanwhile is shown when the player is back ([below](#nothing-of-space)).
- **No NIM.** Results are names and points, and [achievements](#achievements). Names are shown, never wallet addresses.
- **What counts is the same for everybody.** A game that somebody has [changed](#settings-and-seed) gives no win, no achievement and no replay.

## Playing

| Way | What it is | Board |
|-----|-----------|-------|
| **Alone** | another layout every time | the best run of each player |
| **Daily Challenge** | one layout for everybody, once per day (UTC) | the runs of today, and the best five of every [day before](#days-that-are-over) |
| **With others** | they come to whoever waits already, or are the first one ([lobby](#the-lobby)). Whoever was first starts | wins, and under **Best games** the ten best ones with their [replays](#replays) |

- **Start.** With others the run waits until all screens show the room, 8 seconds at most, then counts down. Alone it starts within a second, because there is nobody to wait for.
- **Lost connection.** The place is kept for 10 seconds. After that the player is out and the others play on. If too few are left, the game ends without a result, and nobody gets a win because others lost their connection.
- **The X** in a run leads to the title of the game, one step back, and from there **Leave** leads out. **Leaving** alone keeps what was reached. The run of the day is used up once it began.
- **Results** ([The end of a run](#the-end-of-a-run)) stay for 60 seconds, with **Again** and **Menu**. Alone, **Again** starts over in the same room. With others nobody has to leave the picture for it ([below](#again-with-the-same-people)). **Menu** leads to the title.
- Whoever is in a match, a community game, an experience, Mosquito Tag, the Wilds or the tutorial cannot start a run, and cannot start those from inside a run.

### The title of a game

Whoever comes in stands before the title of the game, as in a game of its own: its name in its own letters, its colors, and its world behind it, in which it is already being played. Nothing there looks like Space.

- **Three ways to play** (`hallLobby.ts`): **Alone**, **Daily Challenge** and **With others**. Each shows its best results, with the own one marked, and one large button. Left and right change between them, Enter plays.
- **How to play** takes the place of the results, and **High scores** brings them back. It never comes by itself: **Play** starts at once, also the first time.
- **The world behind it** is a recorded run of the game (`worlds/shows/<id>.json`), drawn by the same class as a real one, with the face of whoever looks. When it is over it begins again. **Play** goes on in the same picture, without another room or loading. In Color Call, which is played on the floor of a room, colors run over that floor. With reduced motion it stands still.
- **Back to it.** The X, or Escape, leads here from a run at any moment. The press counts when the finger is lifted, also while another finger steers, for which a browser sends no click, and a little beside the button (`press.ts`). It gets dark at once and the world stands still until the title is there; if no answer comes in 4 seconds the run goes on. What a run alone got to counts, for guests as well.
- **Colors** are in `hall.css` under `:is(.cwx-lobby, .cww)[data-game="<id>"]`: `--ink` (words), `--ground` (what they stand on), `--go` and `--go-ink` (the buttons). Invites and the people who are in use them, too.
- After a change to the rules or the view of a game its run has to be made again: `npx tsx server/scripts/hall-shows.ts <id>`. `show.test.ts` fails when the client cannot draw one any more.

### The lobby

Every game has one: the place where its people meet. First it is the [title](#the-title-of-a-game). Whoever presses **With others** then waits on the floor of the game together with those who are in the same one, and all of them can walk about there. At the upper edge a small count says how many are in this game, and at the bottom a bar says whose game it is and what it waits for. Nothing covers the floor. Whoever comes through a banner is in the lobby at once. From the window, **With others** leads there, while **Alone** and **Daily Challenge** start right away.

| Game | Its lobby |
|------|-----------|
| Color Call | the stand along the two sides of the floor at the back. Whoever falls goes there, too, and nobody gets from there onto the floor. It is two tiles away, so that names of people on it never cover a tile or a player |
| The nine others | a floor in the world of the game (`waits` in `world.ts`, `WaitingPlace`). Nothing of the game goes on there, nothing counts and nothing is kept. The room below it is a platform (`lobbyFloor` in `rooms.ts`) that is only seen when that world cannot be drawn. **Watch** shows games of others |

**Invites.** Nobody is ever pulled into a game by a clock.

1. **Nobody waits for somebody who waits for them.** Whoever wants to play with others comes into the invite that is open longest, also when both are on the same title. Only without one do they raise their own. The large button says which it is: **Join Ben**, or **Invite others**. **Start another game** is below it, for those who want one of their own.
2. **The bar says who it waits for.** "Your game: 2 of 8", their faces, and one line: when it begins, who has just come or gone, who still looks at the results, who has been asked, how many are missing, or who starts it. One is in one invite at a time.
3. Whoever was first presses **Start** as soon as there are enough. Without a game before it, nothing starts by itself, so nobody can hold up a game by joining and leaving.
4. **Nobody keeps the others waiting.** When the owner leaves, it belongs to the next one who came. When there are enough and the owner does nothing for 60 seconds (no step, no word, no press), it passes to somebody who does.

An invite also stands over the head of whoever raised it, with the faces of everybody who is in. People in the room they came from get a card with **Join**, and can put it away.

**Who is there** (`lobby.here`, `lobby.people`, `Company`). The count at the upper edge opens a list of everybody in this game, on its title, waiting or playing. Friends stand first. Below are friends who are somewhere else, and people in the hall and in the room this player came from. Beside each is **Join** when they wait for others, or **Invite**.

- **Invite asks one person** (`op: "ask"`). They see "Ben invites you to Crossfire" wherever they are: as a card in Space, on the title of a game or on their results. In the middle of a game they are told right after it. Whoever asks without a game of their own has one from then on.
- **Nobody is moved by somebody else.** The card has **Join** and an ×. After an × whoever asked reads "Not now", and can ask again after 2 minutes. Without an answer they can ask again after one minute.
- **Who can be asked** goes by the [availability](friends.md#availability) of each player. Blocked and hidden people are as if they were not there. A friend who wants to be left alone is in the list as "Busy", without a button.
- **From the friends window:** **Join** beside a friend who is in a game, and **Play together** for all others: choose a game, and they are asked.
- **Too late.** Whoever presses **Join** when the game has just begun sees that game and is told so, and is there for the next one.

**Back to the same spot.** Whoever comes into a game from a room, with an invite, a link or a banner, is on the same tile again after **Leave**, or on the nearest free one. When the room cannot be entered any more, it is the Hub.

**A link into it.** **Invite link** is in that list. It is there for everybody who is in an invite, and copies `/?join=<code>` (on a phone it opens the menu for sharing). Whoever opens it signs in, or plays as a guest while [guests](guests.md) can play, and is brought to the invite. Guests get in with it also while **Let guests in** is off: somebody has asked them. The code stays the same for the next games of the same group. While they play, whoever comes watches and is told to wait for the next one; when nobody is there any more they get the title of the game. The page keeps the code for 30 minutes, so it lasts through a sign-in.

**Taking somebody out.** Before a game begins, whoever invites has an **×** beside each of the others. The first press asks, the second one does it. The player stays in the lobby, is told, and cannot come back into the invites of this group, neither with the button nor with the link. During a game nobody can be taken out. A guest who starts over as a new guest is somebody new.

**A guest signs in.** In an invite guests have a button for it. Until the countdown begins they keep their place: the page opens a new connection as the account and shows the session of the guest once more (`was` and `wasToken`), and the account takes the place in the lobby, in the invite and in what the link allows (`handOver`).

### Settings and seed

Whoever invites can change the game under **Settings**, before it begins. Everybody in it sees what is different.

| Game | What can be changed |
|------|--------------------|
| Color Call | speed, lives (1, 2, 3 or 5) |
| Crossfire | speed, lives, waves |
| The Long Run, The Vault | speed, time |
| Slide, Paint Rush, Skid | time |
| Overboard | speed, lives (1, 2, 3 or 5) |
| Hidden Path | speed, crossings |
| Blend In | time, people in the crowd |

Speed goes from ×0.6 to ×1.5. It moves what the game does (beams, lamps, blocks that fall, how long a path is shown), never how fast a player hops. A **seed** is any word of up to 24 letters: the same word brings the same game again, whatever the case. `RULES` is the whole list: the server takes nothing that is not in it (`readRules`), and the client draws its buttons from it. The settings stay for the next game of the same group.

A game with settings or a seed is just for fun. It gives no win, achievement or replay, and says so in the lobby and at the end.

In Color Call, a second group that starts while the floor is taken gets a floor of its own.

**Watching.** Whoever is not in the game sees all of it: the floor and what it asks for, from the lobby in Color Call, and through the eyes of whoever is ahead in the others. What the players are not told, those who watch are not told either (`view(null)`). At the end they read who won, and after 6 seconds the floor is free again.

**Cheering.** Six emojis (`HALL_CHEERS`) for everybody who does not play, also for those who are out. They pop up over the head and rise at the edges of the screens of those who play, with the face of whoever sent them, and never over the middle. No more than a few are on screen at once.

**Alone** and **Daily Challenge** do not need the others, but whoever is there goes back into the lobby with **Menu**.

### How it goes

**Play** starts a game at once, also the first time: what goes on behind the title already shows what it is about. How it goes is one press away, on **How to play** on the title and in the window of the hall, and on the round **i** beside the X in a run and at its end, where the key **I** does the same. During a run it stands beside the game, which goes on. It has the moving picture, three lines (`hall.how.<id>.1` to `.3`: what to do, what to look out for, what ends it) and what to press. A game that goes differently with others (`together` in `hallGames.ts`, now Hidden Path) has three more lines for that (`hall.how.<id>.together.1` to `.3`).

### On screen while they play

| Where | What |
|-------|------|
| upper left | points (with "+15" when some came), lives as hearts, things that are left or in the bag, the stage ("Wave 2"), and what is done of it. With others everybody with their points, the best first. In Crossfire, Color Call and Overboard also with their hearts. On a phone with more than three players these are the first two and this player, and a number for the rest |
| upper middle | one line: at the beginning of the first runs what the game is about (`hall.about.<id>`), and later what to do now |
| upper right | **i** and **X** |
| upper edge | the time that is left, where time counts |

A game says what it counts with `meters()` (`Meters` in `hallMeter.ts`); points come from the state of the run. It is asked for every picture, for whoever plays, watches, or sees it in session replay, so it goes by the state alone.

### Nothing of Space

While the state of a run is there, `hall.ts` puts the class `hud--game` on the layer of the interface, which hides everything in it but the game. What stays is the same in all games: the **X** in the corner, and the **i** beside it. In a lobby `hud--lobby` brings back the chat and the cards over heads. Escape and the back button of a phone do the same. Nobody is asked whether they are sure.

- **Messages wait.** `HudHandle.setElsewhere` keeps back cards, and the last message and whisper, until the player is back. A star over their own head waits, too, and those of others are left out (`goneElsewhere` in `main.ts`).
- **No reload and no offers.** A new version loads itself when the run is over (`connected.playing()`).
- **Sound.** Music and sounds of the rooms are off (`sound.elsewhere`).
- **A lost connection** shows a small turning ring in the corner after about a second (`hud--lost`), while the page tries to get it back. After 10 seconds there is the usual window of Space for it.
- **The room is not seen being built.** A dark veil lies over the floor of Color Call until the room is complete, and the canvas of the others covers it from the start.

### Through a banner

Each game has a banner. Admins put it up in any room: Build → Display → **Game banner** ([build_menu.md](build_menu.md)). It is the same kind of billboard as for [games with a world of their own](addons/worlds.md#the-banner), with `hall:<id>` as its `gameId`. It shows a moving picture of the game, who is in it, and the best run alone.

1. **In.** The player presses **Play** and jumps into the picture. Everybody in the room sees it. A golden hexagon opens, and in it the picture they jumped into has come apart into the blocks of a floor, with their own face over the middle and rings that run through the blocks. The room changes under it. Then their face drops onto its place in the game, and the blocks give way to its world. The name of the game only comes up when that takes longer than a second.
2. **Choose.** They are in the [lobby](#the-lobby) of the game. Its [title](#the-title-of-a-game) has the ways to play, the best results, and the invites that are open.
3. **Out.** From a run with the X to the title. From there with **Leave**, Escape, the back button, or when the game is closed: the picture of the game shrinks into the banner, and they jump out of it onto the tile where they stood. Whoever leaves in the middle of a run alone keeps the points, and a short message says so (`hall.left`).

- A lobby brings together people from the banner, the window and the doorway. Everybody goes back the way they came.
- The world of the game and its run are fetched when the player jumps (`expects`), so the passage does not wait for them as a rule. It gives up after 2.5 seconds (`WORLD_MS`) and shows the room. Where the face lands comes from `landing()`: the place of the player in the picture that is behind the title.
- With reduced motion the floor of blocks fades in and out, and nothing flies or runs.
- The banner is dark for people who cannot play the game: it is off, or for admins only. Guests see the banner but no **Play**, because the hall is not open to them.
- When the game is closed while somebody is in the air, they come out of the banner again.

The layout of a day comes from a random seed (`hall_days`) that the server draws when somebody first needs it. Nobody can work it out before.

### With guests

People without an account play these games from the [Arcade](guests.md): alone, or with others when somebody lets them in. In a lobby, whoever invites has a switch **Let guests in** (`op: "guests"`), and `lobby.guests` tells the client that there is such a switch at all. An invite or a run that has them carries `guests: true`. Guests are only told about those, and everybody else sees them apart from the others. Until somebody lets them in, guests and others are in different lobbies. `invitesFor` is the one place that says who may see an invite. The number of people who wait (`live`) is another one for guests. Their results are in no table.

### In a post on X

Seven of the games can also be played inside a post on X, alone and without the server. The rules are the same files, so a change to a game is in both. See [games-in-posts.md](games-in-posts.md).

## Achievements

Four for each game, and two each for Big Bounce and Hush. They are under **Games** (category `games`, group `minigames`) and can be reached while the game is open to the player.

| Kind | What it takes |
|------|---------------|
| Good, great | so many points in one run alone, or of the day (not in Slide, which counts rooms there). `HALL_SCORES`. The first one takes an evening or two, the second one somebody who is really good at it. A best from before counts as soon as the player comes back |
| Full house | a game with every seat taken, played to its end |
| Close win | to win such a game, with the second one at 80 % of the points or more, and half of the others at 50 % or more |

**Nobody fills a lobby by themselves** (`partyFeats`). Every seat is somebody with an account who stays to the end. They come from at least half as many internet addresses as there are seats, so a family or a table at a meetup counts, and one person with eight windows does not. All but a quarter of them must have at least 25 % of the points of the winner, so accounts that only stand there do not help.

## Days that are over

**Past days** on the Daily Challenge has the five best of every day on which somebody played, the last day first, with how many played and the own place below when it is not one of them. Seven days come at once, and **Earlier days** brings the next ones. The results were always kept in `hall_daily`, so all days since the first are there.

## Replays

The best runs can be watched: a ▶ beside a row of a board leads to it. The server keeps what the players were told, as for [session replay](#in-session-replay), in one packed piece (`hall_replays` in `connected.sqlite`, a few kilobytes for a minute). The game draws it with the same code as a real run. There are pause, a bar to move in it, three speeds, and in a game with others whose eyes it is seen through. Space or **K** pauses, the arrows go 5 seconds back and forward.

| Way | Kept |
|-----|------|
| Alone | the 20 best players of each game, one run each |
| With others | the 10 best games, by the points of whoever won |
| Daily Challenge | the 5 best of each day, for 30 days |

**A run of the day can only be watched when the day is over:** 30 minutes after midnight UTC, when nobody can still be playing its layout. Until then the server says neither that there is one nor what is in it (`dayIsOver`).

A replay is kept only when its run counts, and from the day this was released: older bests have none.

**Sound.** A replay sounds as the run did for whoever is watched: the game makes its sounds from the recording, and with others there is the count-in. It uses the volume and the switch for effects of the game, which the button next to the way out (or **M**) turns on and off, and the music of the room is silent meanwhile. Nothing sounds while a replay stands still or is moved to another moment (`Ear.hears` and `Ear.cut` in `worlds/ear.ts`, `HallPart.skips`), and at 2× and 4× the sounds come as much sooner. What the recording does not have is not heard either, such as a push against a wall. A browser allows no sound before somebody has touched the page: when a shared link is opened, the button pulses until the first tap or key. A game that makes its sounds with `this.ear` needs nothing more for this.

**A link to it.** The button for sharing in a replay copies `/?replay=<code>`. Whoever opens it sees the replay at once, without signing in (`bootstrapReplay` in `boot.ts`, `GET /api/hall/replays/:code`). At its end there are **Watch again** and **Play**. Play leads to the front page: for somebody new the card for [guests](guests.md), with the Arcade behind it, and for whoever has played as a guest here straight into the Arcade. With an account, or while guests cannot play, it is the login. From the moment somebody shares a replay it is kept in `hall_shared`, also when a better run takes its place on the board; the last 500 are. The link works while the game is open to everybody (or to the admin who opens it), and for a run of the day only when the day is over. A replay shows the names and pictures of everybody in it.

## The end of a run

There is no list of results. The end is a picture that is made of what the player has just done, and each game has its own. It takes about 1.2 seconds, 3 for a new best run, and a tap finishes it. The third end of the same game in a row, and every one after it, is shorter. **Again** can be pressed from the beginning and starts the next run at once. Enter and Space do the same after 0.9 seconds, so that a last press in the game does not count.

| Game | Its end |
|------|---------|
| Color Call | the fall goes on through the sky onto a cloud. With others a tower grows out of the clouds under everybody, one tile for each round they got past |
| Crossfire | a photograph with the shutter left open: the way they went as a line of light, and the beams that came close |
| The Long Run | the whole road they ran winds up into a tower, with a lamp for each island. A longer road makes it wider and not only higher (`towerOf`), so it fits into every window |
| The Vault | morning in the museum: what they carried out lies around the statues, and one of them is the player |
| Slide | every room they solved is a floor of a palace of ice, in a globe of glass that can be shaken. During the run each room has ice, land and light of its own color, with six of them in turns, and a village in the snow beside it |
| Hidden Path | the mist lifts, and the way they knew stands in the sky as a constellation |
| Paint Rush | the floors they filled hang in a gallery, and the last one, finished or not, on the easel |
| Blend In | the square in the evening, empty. The ones who did not belong walk their ways once more, each in a color, and do again what gave them away. With others everybody walks theirs |
| Skid | the rink gets small, and a fir tree stands in the snow with all the stars they got in it, one after the other. Alone those by the shortest way are gold, and the others silver balls. With others everybody has a tree, and the more stars the taller |
| Overboard | the sun goes down over the sea, and they drift on a raft: a log for each wave they were dry in, a sail from four on, and around it the crabs or people they sent overboard. Whoever was never dry floats in a swim ring |

- Points stand over the picture. A place is only named when at least ten people are on the board, and nothing is shown for a run without points. Nobody is told how far away their best was.
- **A new best** (`honour` in `endingOf`). Alone, and in the run of the day, whoever is among the first ten now sees up to three rows of the board: their own goes up past those they have got ahead of. Then the number is stamped, and the game throws its own things into the air: lights in Crossfire, gems in The Vault, ice in Slide, paint in Paint Rush, stars in Skid, balls in Overboard. **First place** gets three times as many of them, a crown, a light behind the number and its own word. Below the tenth place it says "Your new best!", with a few of them.
- **Already during the run** the points turn gold when they are past the own best, and get a crown when they are past everybody on the board. `run.beat` says what there is to beat, as it was when the run began. The crown only comes for more points, and never for as many.
- **Left with the X** the same happens on the title: the own row goes up, and the world behind it celebrates.
- With reduced motion all of it is there at once, and nothing flies.
- **With others** everybody sees the same picture with everybody in it, and who won.
- **How far:** alone it also says the round, wave, room, crossing, floor or square they got to (`REACHED` in `hallOver.ts`, from `steps`, which each game works out in `farOf`). In The Long Run the points are the tiles, and it says how many islands are behind them.
- **Too few left:** the text says who left and that the game does not count, and offers to invite them again.
- **Nobody wins with nothing.** Without a point there is no win, no crown and no replay.
- **Quiet.** No music. In most of them something answers a tap.

### Again with the same people

`run.after` has it, and `Run.wants`, `tickAgain` and `afterOf` in `hall.ts` decide it.

- **Again** is a wish, and leaves everybody where they are. A round arrow stands over the head of whoever has pressed it, on every screen, and the button of the others says "Again (2 waiting)". A second press takes it back.
- **It begins by itself** 12 seconds after two of them want to, and all buttons count down. When everybody who is still there wants to, it begins at once. Whoever has not pressed stays on the results.
- **Whoever leaves** fades out of the picture, and a small door stands beside their name: they are seen to go, and are not simply missing. Their points stay. When only one is left, their button is **Invite Ada**.
- **Nobody waits there forever.** Whoever is the only one who wants to is taken to the floor of the game after 20 seconds, or 2.5 seconds after the last of the others has gone. There anybody can come to them. The others still see that they wait, and **Again** leads to them.
- Others can join in from the title meanwhile. Those on the results read "Cleo is here", and Cleo sees when it begins.
- Somebody who goes back to the title and makes the next game there has the others in it as soon as they press **Again**. Then it is that player who starts it.
- The group keeps its settings and its link.

Color Call draws its end with `HallOver`. The server gives three things for it: `trail`, a color for every round that somebody got past, and for each player `steps`, how many of them they got past, and `tile`, the color they went down with. The picture can start before the server has sent the result, so that a fall does not stop halfway (`goneAt` in `HallGameUi`). The other games draw theirs in their own world (`ending` in `worlds/`), from the last state of the run.

All of it is also there in words for screen readers, and people who ask for less motion see only the last moment, as a still picture.

Behind a run of Color Call the sky is dark and calm (`dusk`), so that nothing takes the eye off the floor. No color in it is like one of the floor.

## In session replay

System admins can watch every run again in [session replay](adr/0032-room-recording.md), as it was on the screen of the player who is watched: the same world, hops, points, lives, end and emojis. It is the game's own code that draws it, on the clock of the recording. Click another player in the room to see it through their eyes. If somebody only watched the run, or nobody is chosen, it is seen from where the best one stands, as those who watch see it.

- **Always kept.** The rooms of the hall (lobbies and runs) are recorded while the hall is open, also when Room Recording (`roomRecordingEnabled`) is off, with the same 90 days and the same files. Only a full disk stops it. A run from before that shows only where people walked, on a bare floor, and says so.
- **States, never a seed.** The recording has what the players were told: all of it once (`hallRun`), and then only what is new (`hallNews`, counted by `n`), what one player alone was told (`own`), emojis (`hallCheer`), and what a player did besides hops (`hallAct`). So an old run stays as it was when the rules or the chances of a game change. The picture is drawn with the game as it is now: whoever changes the shape of a view has to think of recordings that are up to 90 days old, and of Moments. When a run cannot be drawn any more, the replay says so and goes on with the room.
- **How much.** On disk 0.2 to 1.1 MB for an hour of play alone, and 0.3 to 1.9 MB with four. The Long Run and Paint Rush take the most.
- **Written by** [`server/src/hall/kept.ts`](../server/src/hall/kept.ts), **read by** [`hallStates.ts`](../client/src/replay/rooms/hallStates.ts). `shared/news.ts` says how a difference looks, and is the same file on both sides. If a line is missing, nothing is made up: the next whole state goes on.
- **Own hops at their time.** The server hears of a hop a moment later than the player made it. In a recording a game gets `recorded: true` and the hops of the next moment (`Told.who[].next`), and `relive()` in `worlds/world.ts` lets the player push off when they did.
- **Any moment.** For a jump the viewer goes through the run from its first state without showing it, so everything that builds up over time is there. In a long run that can take some pictures, and time waits for it.
- **Without sound.** Only a [replay](#replays) for players is heard.
- **A game that remembers something the state does not say** (such as whom a player pointed at) can be told by `did()`, which gets the player's own `hallAct`.
- **The floor and the end of a game.** What is recorded is the floor of the room. A few seconds after a game with others it is free again, and the next one can begin while somebody still looks at the end of theirs. The server writes down when each player went away (`hallAct` with `left` and the `run`), so through their eyes the end stays that long.
- **Clips** have the game, what stands over it and its end, laid out as on a phone held upright. The title of the Clip goes below the game, because the game counts at the top.
- **Not kept:** how somebody turned the picture at the end, bumps against a wall, where a finger was, and what was in a window over the game.
- The Event Log says what a player did as well: "Won a game of color call with 386 points".

## Color Call

A floor of 9 × 9 tiles. When the time is up nobody can move any more, and the tiles that do not hold fall, with whoever stands on them. Each round says in its own way what holds:

| Round | What holds | From |
|-------|------------|------|
| Color | the tiles in the color that is called | round 1 |
| Remember | the tiles that light up green for a moment | round 3 |
| Cracks | the tiles that do not crack | round 3 |

A color round goes in steps (`step` of the view):

1. `look`: the floor shows its colors, 2 seconds in round 1. Each color lies in two patches, so there is a picture to remember and not 81 single tiles.
2. `move`: the colors are gone, only the lines between the tiles stay. One line at the top asks for one, "Find: Green", with its color and mark, and each color has a note of its own. With others there is time to choose, to see where they go and to change your mind: about 6.7 seconds in round 1 and 4.3 in round 10. Names are off then, so everybody has a white ring below their own figure, and those who are on one tile stand next to each other. Alone there is nobody to watch, so it is up to a second less. When everybody has gone somewhere and stands still for 0.7 seconds, it takes one second more and not all of the time (alone 0.8 seconds), and the line at the upper edge runs down faster. A step calls that off. Whoever has not moved may still be thinking, so then all of the time is theirs.
3. `show`: nobody can move, and the colors come back for 0.7 seconds, so everybody sees what they stand on.
4. `drop` and `back`: what does not hold falls, then there is a whole floor again.

**Three lives,** alone and with others (`lives` of the view). Whoever falls loses one, sees which tiles would have held, and is back on the floor for the next round. Whoever has none left is out.

**The clock.** The line at the upper edge goes by the time of the server (`at` of `run`, `NewsClock`), so a message that took longer does not move it, and `TimeLine` never lets it jump: when less time is left than before, it runs there. The clock on screen is 300 ms ahead of the server (`GRACE_MS`), so a step in the last moment also counts for somebody with a slow connection.

The color is chosen after the floor is laid, so nothing on the floor gives it away, and it is not in any message before `move`. Names of players are hidden until the floor falls, because they would cover tiles.

- Rounds get shorter, fewer tiles hold, and the edge breaks off after rounds 6 and 12.
- Tiles that hold are spread so that everybody can reach one in time from anywhere on the floor, at least in the first 20 rounds. After that it gets impossible little by little, so every run ends.
- Alone: 100 points per round and up to 50 for being there early. It counts since when they stand on tiles that hold: a step from one of those to another costs nothing. The third fall ends it.
- When the floor cracks, the line at the top says whether the own tile stays ("You are safe here") or falls ("Get off!"): a crack below the own figure is hard to see.
- With others: the last one standing wins. When all who are left lose their last life in the same round, they go on, twice in a row at most. The third time it is over, and the points decide between those who fell together. While they fall, the line at the top says which of the two it is.
- Every color also has a mark on the tile, for people who cannot tell the colors apart.
- It is played on the floor of a room, with the walk of Space: a click or a tap on a tile, or the keys (`hallWalk.ts`): a press is one tile, a held key goes on, and up is the edge of the floor at the upper right. The same keys walk in the lobby and in the hall, as long as nothing is open. The tile somebody walks to has the same ring as in the other games (`worlds/goal.ts`).

## The nine others

They have a canvas of their own over everything, and their players hop from tile to tile there. The room of the run only keeps them meanwhile.

| Game | How it goes | Alone it ends | With others |
|------|-------------|---------------|-------------|
| **Crossfire** (2–8) | Lines show where beams will come. Leave late: that counts more. Waves with a rest in between, and at the end of each the lines close around one or two tiles | with the third hit. The very first lines come one at a time and slower | five waves, and three lives for everybody. Whoever has lost them watches. The last one standing wins, and after five waves the points decide between those who are left |
| **The Long Run** (2–8) | A road through the sky that falls behind and builds itself ahead. Islands to breathe on. The short way of a fork is the hard one, with lights that hold back the end of the road | with a fall | 90 seconds. After a fall they are back a moment later. Cracked tiles grow again after a second, so whoever comes later finds a road, too. The end of the road is never more than seven seconds away from the last one, and a light holds it only when it is close to whoever took it. Whoever ran the most tiles wins |
| **The Vault** (2–4) | A museum at night. Gems make the way slower. When a lamp stops at you, stand still and pass for a statue | when they are caught after the first room, or the morning finds them inside, or after eight rooms. What was carried out of a room is safe | 90 seconds, with as many rooms as they get through. Caught, one drops the bag, and others can take it. A room in which less than half of the gems are left is filled again when somebody comes in, so there is something to fetch for those behind, too |
| **Slide** (2–8) | Ice: there is no stopping. See the way out before the first push. No clock | when the crystals are used up: every push costs one, every room gives new ones | 90 seconds, who gets furthest (100 points for each room, and whoever was there first is ahead). Pushes cost nothing |
| **Hidden Path** (2–5) | Stones light up in a lake and go dark. Walk them from memory. It is the same way every time, with two more stones at its end. A wrong stone sinks, the right one shows itself, and they are back on the last stone with a lamp, every fourth one | with the third splash | a race: everybody goes as quickly as they can, as they do alone, in three crossings of 4, 8 and 12 stones. A wrong stone costs time and no life. Each stone is 10 points, and the first three across get 30, 20 and 10 more. When the first one is across, the others have at least 10 seconds. [Nobody sees anybody ahead of them](#nobody-can-copy) |
| **Paint Rush** (2–6) | Draw a line and bring it back to your own ground: what is inside is yours. Drops wash off open lines | after 75 seconds | 75 seconds. Whoever crosses a line wipes it away. A loop that somebody else is close to is only tinted until the server has said that it counts. Whoever loses tiles is told how many, and to whom |
| **Blend In** (3–8) | A square where all walk alike: straight on, on the same beat, without a stop. One does something else again and again, such as stopping, turning back or jumping too high. The first three squares say what it is, all the others whether it is the way or the hop. After each square the one stands in the light, and it is shown once more | with the third mistake: a wrong guess, or none in time (25 seconds in the first square, 14 from the twelfth on) | 90 seconds. Everybody is in the crowd: get to the yellow tile and stand there until the ring is full. Then one lifts the hat, which only players do. Whoever sees it can point at them; whoever is wrong is seen by everybody for a moment |

**Skid** (2–8) and **Overboard** (2–8) have more to them, and are [further below](#skid).

**The run of the day in Slide** has a clock: 90 seconds for as many rooms as they can, the same rooms for everybody, and pushes cost nothing. A result is the number of rooms. Of two with the same number the one with fewer moves is ahead, and then the earlier one. Only moves in rooms that they got out of count, so trying one more room is never a mistake. It once was five rooms without a clock, and with points: those results stay in the table under `slide`, and are on no board. The new ones are under `slide-90` (`DAILY_AS` in `store.ts`).

What all of them keep to:

- **What was seen counts.** A client says when a hop happened on its clock, and the server judges everything `LAG_MS` (280 ms) later, when it has heard of it from everybody. So nobody is hit by something they had left. A game can wait longer (`lag` in `world.ts`): Crossfire and Overboard wait 420 ms, because a hit costs a life there. A hop is checked for distance, speed and tile, and one that is too old is refused.
- **Own hops are there at once,** those of others a moment later. Three presses ahead are remembered, six in The Long Run (`steer.ts`). Alone, what is pressed or tapped while the world is already there and the run has not begun yet waits for the start.
- **A tap beside the floor, or on a wall,** leads to the nearest tile on the way there, and that tile gets the ring. A red ring says that there is no way at all. In The Vault a tap leads around the light if that is at most two steps longer (`avoids` in `world.ts`).
- **Around corners** (`drive` in `world.ts`) the newest key counts first. If it leads nowhere yet, whatever else is held goes on, and the turn comes on the next tile where it can. On a narrow way (`corners`) whoever lets go of the first key and turns a tile too early goes on to the corner and turns there.
- **A warning is always the same length** within a wave and never shorter than 850 ms. It gets harder in steps of about 20 %, because people do not notice smaller ones.
- **What somebody has to find out is not told:** who is who in the crowd, which stone comes after the last one that was shown, beams more than 1.5 s ahead. And what is to be seen soon is told in time, also to somebody who does nothing (`TOLD_MS` in `crossfire.ts`).
- **The first moments forgive:** the first lines of Crossfire, the first room of The Vault, two splashes of Hidden Path, and a step to the side before The Long Run.
- **Never only one sense.** Everything that can be heard can be seen as well. Vibration is an extra.
- **Sounds** are made on the spot, in the key of the rooms (D), and a loss is never louder than a success.
- **Steering:** arrow keys or WASD, a finger that pulls, or a tap on a tile. A pull is one step, and only a finger that stays down for 0.3 seconds goes on and on (`Steer.swipe`, not in The Long Run). In Hidden Path one press, pull or tap is one new stone, however long it is held, because one too many costs a life. There 16 quick presses are remembered, a whole crossing, and each stone lights up. After a wrong stone the rest of them are dropped. In Overboard a pull goes on until there is a raft ([why](#overboard)). The mouse counts when its button goes down, and while it is held the way follows it. Every press leaves a ring on the screen, and the tile it leads to has one until they are there (`mark`).
- **Again is like the first time.** What the end changes, such as the size of a figure or what can be seen, is put back in `begin` (figures by `Figure.reset`). `again.test.ts` plays every game twice and compares the second time with a first one.

## Skid

One rink of ice with a few rocks, and one star. A push goes on until something stops it: a rock, the edge, or somebody who stands there. Whoever slides over the star has it, and the next one is there 0.56 seconds later (`NEXT_MS`), for everybody at the same moment.

| | How long | What a star brings |
|---|----------|--------------------|
| Alone | the clock begins with 20 seconds, and a star winds it up, by less and less, never to more than 20. So every run ends | 100 points, and 150 by the shortest way |
| Daily Challenge | 90 seconds, whatever happens | the same. Everybody has the same rink and the same stars in the same order |
| With others | 90 seconds | a star. Whoever has the most wins, and of two with as many whoever had theirs first |

- **Every star can be reached from everywhere** (`makeRink`): the rink is only taken when that is so, and no way takes more than 6 pushes.
- **Nobody is left behind.** With others the next star is up to two pushes closer to whoever has the fewest. Of the day it never depends on what somebody does.
- **A star that nobody gets** goes somewhere else after 15 seconds, with others.
- **Who was there first** is what the server says, by the moment they slid over it. On their own screen a player has it at once. If somebody was faster, it goes to them.
- **The shortest way** counts the pushes from where they were when the star came. The line at the top says so when it was one (`hall.hint.skid.best`).
- **Rink:** 7 × 10 for up to three, 9 × 13 from four on.

## Overboard

A beach, a few rafts, and a wave. The sea shows how long it takes: a swell on the horizon comes closer. When it gets to the sand, it runs up row by row, and whoever is not on a raft loses one of three lives.

- **One fits on each raft, and a raft can be taken.** Whoever hops onto one where somebody stands shoves them off it, a tile further in the same way. For 0.43 seconds they can do nothing.
- **Points:** 50 for every wave somebody is dry in, and 25 for everybody they have shoved last and who goes overboard in it. So whoever stands safe can leave their raft for more.
- **Crabs** run for the rafts as well, by the same rules. They can be shoved, and from the third wave on (with others from the second) they shove, too. Each wave they are a little quicker.
- **From wave to wave** there is less time (from 5 seconds down to 2.2), and one raft more is missing now and then. In the first wave there is one for everybody, to find out what a raft is.

| | On the beach | It ends |
|---|--------------|---------|
| Alone | the player and crabs: one in the first wave, two in the next, six from the twelfth on | with the third life |
| Daily Challenge | the same, but everybody has the same rafts and the same crabs in the same places. Once a day, and the most points win | with the third life |
| With others | everybody, and crabs until there are five. So two people have somebody to shove as well | when one is left. When all who are left lose their last life in the same wave, they go on, twice at most |

**Crabs are seeded, and not bots.** What a crab does next comes from a seed of its own (`Crab.rng`) and from where everybody stands when it makes up its mind. So with the same seed they begin in the same places and run the same way, and what the player does changes what they do then.

**One swipe is one way.** Somebody who swipes does not count tiles. A pull goes on to the raft ahead, or until there is a raft beside them, or to the edge (`goesOn` in `overboard.ts`). A second pull on the way waits until it leads to a raft (`turnsLater`), so two quick pulls reach any raft. A finger that stays down stops where it is lifted. A tap on a tile and the keys do what they do in the other games.

**Shoves are seen at once.** The server is only sure of one 420 ms later. So the client works out each shove itself from the same file (`foresees`, `shared/tide.ts`), also those of others among themselves, and when the server has seen it otherwise, the figure slides over and does not jump.

## Adding a game

1. **Catalog.** Add its id, name, color and number of players to `HALL_GAMES`, and `world: true` when it is played in a world of its own. Its doorway, its banner and its switch, which starts off, come by themselves.
2. **Rules.** Write a `GameMaker` and add it to `MAKERS` in `hall.ts`: like `crossfire.ts` on top of `World`, or like `colorCall.ts` on the floor of a real room. Such a game is played in its lobby: `layout(true)` has tiles with `stand: true` for those who do not play, and `host.seat` gives whoever is out a place there. `create()` gets a seed and the players. Draw everything random from `seeded(seed)`, never from `Math.random`, so the layout of the day is the same for everybody. Raise `version` whenever there is something new to tell. Set `over` when it is decided, with `dropped: true` when too few are left. What the client has to work out as well goes into `shared/`, in both places.
3. **View.** What the client needs to know goes in the game's own view type, and into `HallView`. Send only what a player can see. What holds or what is hidden must not be in a message before it is shown on screen. `address` is null for the recording of a room and for people who watch: then give what everybody sees, and nothing that would help somebody in the game.
4. **World.** Write a file in `client/src/connected/worlds/` with what it draws, what a frame does, and its end. Take the time from the state and the frame, never from a clock of its own, because session replay draws runs with the same class. Whatever moves softly goes by `this.dt`, and nothing may depend on having seen the run from its start: whoever reconnects, and a replay after a jump, begin in the middle. A game in a real room is a `HallGameUi` like `hallColorCall.ts` instead. Add the id and color to `hallTypes.ts` and the game to `GAMES` in `hallGames.ts`.
5. **Title.** Its colors and letters in `hall.css` (`.cwx-lobby[data-game="<id>"]`), and a run for behind it: a player for it in `server/scripts/hall-shows.ts`, then `npx tsx server/scripts/hall-shows.ts <id>`.
6. **Pictures.** `<id>.webp` and `<id>-together.webp` in `worlds/pictures/`: 16 moments of a run, 384 × 288 each, four in a row, a fifth of a second to half a second apart, without text. They are on the banner, on the card and on the ways to play. Choose a stretch that shows what it is about, with the camera closer than in the game. From 16 screenshots: `magick montage 0*.png 1*.png -resize 384x288! -tile 4x4 -geometry +0+0 -quality 74 <id>.webp`. The icon goes into `hallBanners.ts`.
   So that somebody without an account sees it on the front page, it also goes into `FIRST_GAMES` ([guests.md](guests.md#the-first-games)).
7. **Texts.** `hall.game.<id>`, `hall.about.<id>` and `hall.how.<id>.1` to `.3` in all languages. `about` is one sentence: it stands there when a run begins, and a screen reader says it for the picture. What to press is in `info` in `hallGames.ts`. What the game counts goes into `meters()`.
8. **Settings and achievements.** What whoever invites can change is a line in `RULES` (`shared/rules.ts`, in both places); read it with `ruleOf` and `atPace`. Two scores and four titles go into `achievements.ts`, with their texts in all languages.
9. **Tests.** Test the rules without a server, as `hallWorlds.test.ts` does: the same seed gives the same run, a run can be won, every layout is fair, nothing hidden is told, and what happens when people leave.

Look at it on a phone, upright and sideways, before it is done. In Color Call the camera keeps the whole floor in view next to the text (`setStageView`); in the others `stage.ts` does.

## Taking a game out

Switch it off first; that alone hides it everywhere. To delete it, go through the same places as for adding one: its files, its entries in `HALL_GAMES` and `MAKERS`, `hallTypes.ts` and `GAMES` on the client, and its texts. Rows with its id stay in the `hall_*` tables and do no harm. A replay of its runs then only shows where the players walked.

### Nobody can copy

In Hidden Path others would only have to follow the first one. So each player is told of the others only what they have found out themselves (`Seen`, `trackFor` and `look` in `hiddenPath.ts`):

- Somebody who is ahead stands on the same stone as this player, and comes along to the next one the moment this player has found it. Somebody who is behind is seen where they are.
- A splash is seen only by those who know already which stone was right there.
- Points come when the crossing is over, because a number that goes up would say it too. That somebody is across is told (a check mark at their name), and nothing about the way.
- The client cannot give it away, because the server never sends it. Whoever watches sees everything, and so do replays.

## Limits

| What | Limit |
|------|-------|
| Runs and lobbies at the same time | 60 on the server |
| People in a lobby | 24 (`LOBBY_MAX`). Whoever comes then gets into another one; its invites and games are the same |
| Asking somebody to play | the same person once a minute, and 2 minutes after a no; 12 open questions per player. A question can be answered for 90 seconds, and is kept for 3 minutes while they are in a game |
| People in the list of a game | 30 |
| Emojis from one person | 6 at once, then 1.5 per second |
| Messages per player | 10 at once, then 3 per second; 1 KiB each. `act` has a budget of its own: 40 at once, then 18 per second |
| Replays | 4 at once, then one every 4 seconds |
| Run state | to the players of the run and those who watch it, when something changed, and every 3 s |
| Who waits and who plays | at most once per second, to people in the hall, with the window open, or in a lobby |
| Who is in a game and the best run, for its banner | at most once per second, to rooms with that banner, when it changed |

## Messages

`{ type: "hall", op }` from the client: `look` and `away` (the window is open or closed), `boards` `{ game }`, `play` `{ game, mode, own }` with `alone`, `daily` or `together` (`own`: not into the invite of somebody else), `join` `{ id }` (an invite), `ask` `{ address }` and `decline` `{ id }` (one person, to play), `to` `{ address, game }` (to a friend in a game; with `game`: make that one and ask them), `again` `{ on }` (on results, with others), `quit` (stop waiting), `start`, `remove` `{ address }` and `rules` `{ rules }` (the owner of the invite), `guests` `{ on }`, `link` `{ code }` (they came with a link), `history` `{ game, before }` (days that are over), `replay` `{ id }`, `share` `{ id }` (somebody has the link to that replay now), `watch` `{ id }` (a run) and `unwatch`, `cheer` `{ cheer }` (the number of an emoji), `ready` (this screen shows the room of the run), `choose` (from a run or its results back to the title), `leave` (home), and in the nine games with hops `act` `{ a, … }` with `hop` (a direction and when), `pick`, `point` or `want`. Into a banner one goes with `banner.enter` of the community games ([process.md](process.md)).

`{ type: "hall", kind }` from the server:

| `kind` | When |
|--------|------|
| `games` | on arrival in the hall and for `look`: every game with own places on the boards, and where the doorways are |
| `live` | when the number of people who wait or play changes |
| `boards` | for `boards`: ten best each, who won yesterday, and in `games` the best games with others. A row has `replay` when it can be watched. Sent again to those who are there when a replay has been kept |
| `history` | for `history`: seven days that are over (`HallDay`), and whether there are `more` |
| `replay` | for `replay`: `tape` has the lines, packed with gzip and in base64, `names` has the names of now, and `code` is what a link to it says. The same comes from `GET /api/hall/replays/:code` |
| `lobby` | to everybody in a lobby when something in it changes: the open invites and the runs that can be watched, of all lobbies of this game. `door` is the banner this player came in by. The own invite has the `code` for its link, and every invite its `rules` when something is not as usual. `looks` says who still looks at the results of the last game, and `startsInMs` when it goes on with the others. `here` is how many are in this game, and `people` who could be asked or joined. `lobby: null` when they are in none any more; before `run: null` it means that they are sent home |
| `invite` | to people in a room that somebody left to invite others, when it changes; `invite: null` when it is gone. With `by` it is for whoever was asked, wherever they are |
| `wait` | the floor somebody waits on, in the games with a world of their own: a run with `phase: "wait"`. `run: null` when they do not wait any more |
| `cheer` | an emoji from somebody who watches, to everybody who sees the game |
| `run` | the state of the run on the floor or on screen; `run: null` when there is none. `phase` is `choose` (nobody plays on this floor), `gather`, `ready`, `go` or `over`. `at` is the time of the server. `watching` is there for whoever does not play. After a game with others `after` says who wants to play `again`, who has `gone`, who has come (`more`) and when it begins (`startsInMs`). Alone, `beat` `{ own, top }` has the points to beat. `results.climb` `{ from, rows }` is there when this run moved the player on the board, to one of the first ten places: the place before, and up to three rows with their places |
| `note` | a short message such as "you already had your run today" |

A result has `points`. In the run of the day in Slide these are rooms, and `moves` is there as well: in `today`, `leader`, the rows of `boards` and `climb`, and in the results. The view has all moves so far, in `sliders[].moves`.

`act` with `skip` after the end says that this player did not wait for it to be complete. It is only for the recording.

A recording gets `hallRun`, `hallNews`, `hallCheer` and `hallAct` (`Kept` in `shared/news.ts`; `left` in a `hallAct` is from the server), which are never sent to a player: without names, and `me` is nobody. The rows of a `climb` have no names either: those people did not play here.

`connectedFeatures` says with `hall` whether the hall is open to this player, and in `hallGames` which games are.

The Event Log gets `hall_banner` when somebody comes in through a banner, `hall_invite`, `hall_ask` and `hall_join` for invites, and `hall_start` and `hall_end` with game, way of playing, place and points.
