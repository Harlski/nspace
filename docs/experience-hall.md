# Experience Hall

Small games that belong to the server. They are different every time, have leaderboards, and are played alone or with others. Players choose one from **Experiences** in the Player Menu, at its doorway in the hall, or jump into its banner in any room. What players build themselves is in [experiences.md](experiences.md).

| Part | Where |
|------|-------|
| Lines, runs, results, who gets told what | [`server/src/hall/hall.ts`](../server/src/hall/hall.ts) |
| The games there are, with color and number of players | [`server/src/hall/catalog.ts`](../server/src/hall/catalog.ts) |
| What a game has to be able to do | [`server/src/hall/game.ts`](../server/src/hall/game.ts) |
| The hall, its doorways, the rooms of runs | [`server/src/hall/rooms.ts`](../server/src/hall/rooms.ts) |
| Random numbers that can be repeated | [`server/src/hall/random.ts`](../server/src/hall/random.ts) |
| Tables (`hall_*`) | [`server/src/hall/store.ts`](../server/src/hall/store.ts), in the shared `connected` database (`CONNECTED_SQLITE_PATH`) |
| Messages | [`server/src/hall/wire.ts`](../server/src/hall/wire.ts) (the client copy is `hallTypes.ts`; a test compares them) |
| Color Call | [`server/src/hall/colorCall.ts`](../server/src/hall/colorCall.ts) |
| Room code: laying rooms, moving players, walking | [`server/src/rooms.ts`](../server/src/rooms.ts) (search for `hall:`) |
| Window, line, bar | [`client/src/connected/hall.ts`](../client/src/connected/hall.ts) |
| The ways to play, over the floor, for whoever comes through a banner | [`client/src/connected/hallChoose.ts`](../client/src/connected/hallChoose.ts) |
| Banners of these games: icon and picture | [`client/src/communityGames/hallBanners.ts`](../client/src/communityGames/hallBanners.ts), `colorCallBanner.webp` in `client/src/connected/` |
| Through a banner and back | [`client/src/communityGames/hallDoor.ts`](../client/src/communityGames/hallDoor.ts) |
| The picture at the end of a run | [`client/src/connected/hallOver.ts`](../client/src/connected/hallOver.ts), drawn with `hallOverDraw.ts` |
| Pictures that explain a game | [`client/src/connected/hallDemo.ts`](../client/src/connected/hallDemo.ts) |
| Every game the client can draw | [`client/src/connected/hallGames.ts`](../client/src/connected/hallGames.ts), used by the game and by session replay |
| Runs in session replay | [`client/src/replay/rooms/hall.ts`](../client/src/replay/rooms/hall.ts) |
| Doorways and light in the hall | [`client/src/connected/hallDoorways.ts`](../client/src/connected/hallDoorways.ts) |
| What Color Call shows | `hallColorCall.ts`, `hallColorCallDraw.ts`, `hallColorCallDemo.ts` next to it |
| Camera that keeps a whole floor in view | [`client/src/game/stageView.ts`](../client/src/game/stageView.ts) |
| Tests | `server/test/hall.test.ts`, `hallColorCall.test.ts`, `hallRooms.test.ts`; `client/src/connected/hall.test.ts`, `hallDemo.test.ts`, `client/src/replay/rooms/hall.test.ts`, `client/src/game/stageView.test.ts` |

## Switches

Under **Admin → Settings → Together** there is one switch for the **Experience Hall** (`hallMode`) and one for each game (`hall:<id>`, for example `hall:color-call`). Each has three positions: Off (default), Admins, Everyone. A player can play a game when both are open to them, and the hall is open when at least one game is. So a new game can be tried by admins while everybody plays the others.

- A switch takes effect at once. Whoever is in a line, in a run or in the hall and loses it goes back to where they came from, with a message that says why. Results are kept.
- A game has a doorway while everybody who comes into the hall can play it. A game for admins only is in the window under **Experiences**, but has no doorway while the hall is open to everyone.

The hall is the room `experiences`. While it is open it is in the list of rooms, and an admin can place a teleporter to it.

### How the hall looks

- **Sky.** Violet clouds and stars that slowly turn pink and back, whatever the time of day is elsewhere (`hallSky` in `rooms.ts`, colors in [`client/src/dayNight/sky.ts`](../client/src/dayNight/sky.ts); see [day-night.md](day-night.md)).
- **Blocks** (`hallWith`): the wall, two lamps for each doorway that is open, trees and crystals at the sides. They are ordinary blocks, so an older client shows them too.
- **Light** ([`hallDoorways.ts`](../client/src/connected/hallDoorways.ts)): arrows that run to a doorway, sparks, the glow of the lamps, and floor tiles that glow, most of all around the player. It is only drawn, and stands still for people who ask for less motion. A new doorway gets all of it by itself.

## When something goes wrong

The hall runs in the same loop as all rooms. An error in a game would stop the whole server, so `hall.ts` catches errors around everything it asks of a game (`safely`). The error is written to the server log with `[hall]` and the id of the game. The run it happened in ends, its players go back with a message, nothing of it counts, and their run of the day is not used up. Other runs go on. If it keeps happening, switch that game off.

## Principles

- **The server decides.** Players move with the ordinary movement messages. The game looks at the tiles they arrive on and decides who falls, who is out and how many points there are. The client draws and explains.
- **A run has a room of its own** (`xp-…`). It is laid when the run starts, never saved, in no list, and gone afterwards. Nobody can walk in from outside.
- **Everybody gets back.** At the end, with **Back**, and after a lost connection, players return to the tile they came from, or to the Hub if they cannot go there any more. A guest in a private home is still a guest there after a run. From one run into the next, they still return to the first place.
- **Pictures before words.** A game is explained by a small moving picture. The bar shows a mark and one word. There is no text to read before playing.
- **No NIM and no achievements.** Results are names and points. Names are shown, never wallet addresses.

## Playing

| Way | What it is | Board |
|-----|-----------|-------|
| **Alone** | another layout every time | the best run of each player |
| **Today** | one layout for everybody, once per day (UTC) | the runs of today, and who won yesterday |
| **With others** | a line, then everybody in one room | wins |

- **The line.** Everybody can keep walking, chatting and changing rooms while they wait. With enough people a 20-second countdown starts. When all places are taken it starts at once. Everybody in a room with somebody who waits sees a card with **Join in**, and can put it away.
- **Start.** The run waits until all screens show the room, 8 seconds at most, then counts down.
- **Lost connection.** The place is kept for 10 seconds. After that the player is out and the others play on. If too few are left, the game ends without a result, and nobody gets a win because others lost their connection.
- **Leaving** alone keeps what was reached. The run of the day is used up once it began.
- **Results** ([The end of a run](#the-end-of-a-run)) stay for 60 seconds, with **Again** and **Back**. Alone, **Again** starts over in the same room. With others, it joins the line.
- **Another way:** who came in through a banner also has **Choose** there, which leads back to the ways to play.
- Whoever is in a match, a community game, an experience, Mosquito Tag, the Wilds or the tutorial cannot start a run, and cannot start those from inside a run.

### Through a banner

Admins put up the banner of a game in any room: Build → Display → **Game banner** ([build_menu.md](build_menu.md)). It is the same kind of billboard as for [games with a world of their own](addons/worlds.md#the-banner), with `hall:<id>` as its `gameId`. It shows a moving picture of the game, who is in it, and the best run alone.

1. **In.** The player presses **Play** and jumps into the picture. Everybody in the room sees it. A golden hexagon opens with the name of the game, the room changes under it, and they drop onto the floor of the game.
2. **Choose.** Over that floor are the three ways to play, each with a moving picture, their own best and who waits. The run is in the phase `choose`: a whole floor, on which nobody walks yet. **With others** joins the line, and they wait there. After 3 minutes without a choice they go home; waiting in a line does not count.
3. **Out.** With **Back**, Escape, the back button, at the end of the time, or when the game is closed: the picture of the game shrinks into the banner, and they jump out of it onto the tile where they stood.

- A run with others brings together people from the banner, the window and the doorway. Everybody goes back the way they came.
- The banner is dark for people who cannot play the game: it is off, or for admins only. Guests see the banner but no **Play**, because the hall is not open to them.
- When the game is closed while somebody is in the air, they come out of the banner again.

The layout of a day comes from a random seed (`hall_days`) that the server draws when somebody first needs it. Nobody can work it out before.

## The end of a run

The results are one picture that fills the screen, the same for every game (`HallOver`). There is no list next to it: the picture is the list.

- **Alone** the fall goes on. The player drops out of the room, through the sky and onto a cloud. The points count up. A new best run brings a crown and confetti. Otherwise the tile they fell with lands on their head. After **Again** the cloud throws them back up into the next run.
- **With others** a tower grows out of the clouds under everybody, one tile for each step they got past. The best one is in the middle and gets the crown. Names and points are on the clouds in front.
- **Too few left:** the player comes down on a tile, and the text says that the game does not count.

A game gives three things for it: `trail`, a color for every step that somebody got past (in Color Call the rounds), and for each player `steps`, how many of them they got past, and `tile`, the color they went down with. The picture can start before the server has sent the result, so that a fall does not stop halfway (`goneAt` in `HallGameUi`). All of it is also there in words for screen readers, and people who ask for less motion see only the last moment, as a still picture.

Behind a run the sky is dark and calm (`dusk`), so that nothing takes the eye off the floor. No color in it is like one of the floor.

## In session replay

System admins can watch runs again in [session replay](adr/0032-room-recording.md), like everything else in a room that was recorded. The floor, the marks, who falls, the points and the picture at the end are drawn by the game's own code on the clock of the recording, so pausing, jumping and other speeds work. It is seen through the eyes of the player who is watched; click another one to see it through theirs.

- **Only what was recorded.** Room Recording (`roomRecordingEnabled`, **Admin → Settings → Replay**) is off by default. Without it a replay only shows where the players walked, on a bare floor, and says so. A run that was not recorded cannot be made up for later.
- **What is kept** is one message, `hallRun`, with the state of the run whenever something happens in it, about 10 KB for a minute with five players. It has no names: the viewer takes them from the recording, and a Clip or an old Moment leaves out those who did not agree.
- **Clips** have the picture at the end too, without the words, because the Clip has a title of its own.
- The Event Log says what a player did even without a recording: "Won a game of color call with 386 points".

## Color Call

A floor of 9 × 9 tiles. When the time is up nobody can move any more, and the tiles that do not hold fall, with whoever stands on them. Each round says in its own way what holds:

| Round | What holds | From |
|-------|------------|------|
| Color | the tiles in the color that is called | round 1 |
| Remember | the tiles that light up green for a moment | round 3 |
| Cracks | the tiles that do not crack | round 3 |
| Luck | nobody knows; only with others | round 3 |

A color round goes in steps (`step` of the view):

1. `look`: the floor shows its colors, 2 seconds in round 1. Each color lies in two patches, so there is a picture to remember and not 81 single tiles.
2. `move`: the colors are gone, only the lines between the tiles stay. A large card asks for one, "Find: Green", and the bar at the top keeps saying it. With others there is time to choose, to see where they go and to change your mind: about 6.7 seconds in round 1 and 4.3 in round 10. Alone there is nobody to watch, so it is up to a second less.
3. `show`: nobody can move, and the colors come back for 0.7 seconds, so everybody sees what they stand on.
4. `drop` and `back`: what does not hold falls, then there is a whole floor again.

The color is chosen after the floor is laid, so nothing on the floor gives it away, and it is not in any message before `move`. Names of players are hidden until the floor falls, because they would cover tiles.

- Rounds get shorter, fewer tiles hold, and the edge breaks off after rounds 6 and 12.
- Tiles that hold are spread so that everybody can reach one in time from anywhere on the floor, at least in the first 20 rounds. After that it gets impossible little by little, so every run ends.
- Alone: 100 points per round and up to 50 for being there early. One fall ends it.
- With others: the last one standing wins. When everybody falls in the same round, everybody goes on, twice in a row at most. After that they share the win.
- Every color also has a mark on the tile, for people who cannot tell the colors apart.

## Adding a game

1. **Catalog.** Add its id, name, color and number of players to `HALL_GAMES`. Its doorway and its switch, which starts off, come by themselves.
2. **Rules.** Write a `GameMaker` like `colorCall.ts` and add it to `MAKERS` in `hall.ts`. `layout()` is the room. `create()` gets a seed, the players and what it may do to the room (`GameHost`). Draw everything random from `seeded(seed)`, never from `Math.random`, so the layout of the day is the same for everybody. Raise `version` whenever there is something new to tell. Set `over` when it is decided, with `dropped: true` when too few are left, and with `trail`, `steps` and `tile` for the picture at the end.
3. **View.** What the client needs to know goes in the game's own view type, and into `HallView`. Send only what a player can see. What holds or what is hidden must not be in a message before it is shown on screen. `address` is null for the recording of a room: then give what everybody sees.
4. **Banner.** Add its icon and picture to `hallBanners.ts`: 16 pictures in one file, as [described for community games](addons/worlds.md#the-banner). The id behind the banner comes from the catalog by itself.
5. **Client.** Add the id and color to `hallTypes.ts`. Write a `HallGameUi` for the room and the bar, with `ask` for what is to be read in one glance in the middle of a round, `goneAt` if a player can be out of the picture before the result is there, and the scenes that explain it. Add both to `GAMES` in `hallGames.ts`. Session replay draws runs with the same class: take the time from `update` and `frame`, never from a clock of its own, and draw anything from the last eight states alone.
6. **Scenes.** One scene per thing to understand, 3 to 5 seconds each: what is asked, a tap, the walk, what happens to whoever is wrong. The player's own identicon is the one that does it right. `still` is the moment that says most: it is the picture on the card, and all that people see who asked for less motion. Give each mark of the bar the same look in the scenes.
7. **Texts.** `hall.game.<id>` and `hall.about.<id>` in all languages. `about` is what a screen reader says for the picture: one sentence.
8. **Tests.** Test the rules without a server, as `hallColorCall.test.ts` does: the same seed gives the same run, a run can be won, every layout is fair, and what happens when people leave.

Look at it on a phone, upright and sideways, before it is done. The camera keeps the whole floor in view next to the bar (`setStageView`).

## Taking a game out

Switch it off first; that alone hides it everywhere. To delete it, go through the same places as for adding one: its files, its entries in `HALL_GAMES` and `MAKERS`, `hallTypes.ts` and `GAMES` on the client, and its texts. Rows with its id stay in the `hall_*` tables and do no harm. A replay of its runs then only shows where the players walked.

## Limits

| What | Limit |
|------|-------|
| Runs at the same time | 60 on the server |
| Messages per player | 10 at once, then 3 per second; 1 KiB each |
| Run state | to the players of the run only, when something changed, and every 3 s |
| Who waits and who plays | at most once per second, to people in the hall, with the window open, or choosing behind a banner |
| Who is in a game and the best run, for its banner | at most once per second, to rooms with that banner, when it changed |

## Messages

`{ type: "hall", op }` from the client: `look` and `away` (the window is open or closed), `boards` `{ game }`, `play` `{ game, mode }` with `alone`, `daily` or `together`, `leaveLine`, `ready` (this screen shows the room of the run), `choose` (from the results back to the ways to play, for whoever came through a banner), `leave`. Into a banner one goes with `banner.enter` of the community games ([process.md](process.md)).

`{ type: "hall", kind }` from the server:

| `kind` | When |
|--------|------|
| `games` | on arrival in the hall and for `look`: every game with own places on the boards, and where the doorways are |
| `live` | when the number of people who wait or play changes |
| `boards` | for `boards`: ten best each, and who won yesterday |
| `line` | when a line changes, to everybody in it and in the same room; `line: null` when it is gone |
| `run` | the state of the player's own run; `run: null` when they are out. `phase` is `choose`, `gather`, `ready`, `go` or `over`. `door` is the banner this player came in by |
| `note` | a short message such as "you already had your run today" |

A Room Recording gets `{ type: "hallRun", run }`, which is never sent to a player: `run` without names, and `me` is nobody.

`connectedFeatures` says with `hall` whether the hall is open to this player, and in `hallGames` which games are.

The Event Log gets `hall_banner` when somebody comes in through a banner, and `hall_line`, `hall_start` and `hall_end` with game, way of playing, place and points.
