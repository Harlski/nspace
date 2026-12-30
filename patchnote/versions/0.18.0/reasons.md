# Reasons — 0.18.0 (patch-notes version)

**Patch-notes version:** `0.18.0` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

**Experience Hall:** seven more games, each in a world of its own: Crossfire, The Long Run, The Vault, Slide, Hidden Path, Paint Rush and Blend In. Each has a switch that is off. Every game of the hall has a lobby now, with invites, people who watch, and emojis for those who play.

**Playing without an account:** the front page leads into the Arcade, a room with a banner for every open game and a gateway to the Hub that takes an account. Behind a switch that is off.

**Signing in:** one look for the front page and the login, and whoever signs in over the game stays in the room.

---

## By area

### Seven more games in the Experience Hall

- **Why worlds of their own.** Color Call is played on the floor of a real room. Beams, a road that falls, ice or a crowd need another light, camera and speed than a room has, and players should forget where they came from. So these seven draw on a canvas of their own (`client/src/connected/worlds/`) and players hop there, while the room of the run (one tile) only keeps them.
- **Judging late instead of guessing** (`server/src/hall/world.ts`). A hop comes with the time at which the player made it. The server waits `LAG_MS` (280 ms) before it decides anything about a moment, and then knows what everybody did in it. Nobody is hit by something they had left on their own screen. A hop cannot be claimed for a moment that has been decided.
- **Shared rules.** Which tiles a beam crosses, how far one slides, how long a lamp looks: the same files on both sides (`shared/`), compared by a test, so the picture never says something else than the judgment.
- **Simulated players** with slow, middling and quick reactions played hundreds of runs of each game. They found that Crossfire told the first lines of a wave late to somebody who had moved in the calm and then stood still; that the first room of The Vault ended after two seconds for whoever does not know yet that one has to stand still; that a single step to the side started The Long Run; and that a perfect player of Slide never came to an end. All four are fixed, with tests.
- **Seen from the middle.** A replay that jumps, and a player who reconnects, get the last few states and not the whole run. The Long Run took its sky from the part of the road that was still there, so it had another one then; the server now says it (`sky`, `isles`). Worlds that are watched come to rest at once after a jump (`jumped` in `worlds/world.ts`); before, the camera and the light stopped halfway in a paused replay.
- **The first moments forgive:** the first wave of Crossfire, the first room of The Vault, two splashes of Hidden Path.
- **Warnings** have the same length within a wave, never under 900 ms (850 from the sixth wave of Crossfire on). It gets harder in steps of about 20 %.
- **Left out on purpose:** things to collect beside the way, points that run while one plays, shaking of the picture, red flashes, "almost", places on a board with fewer than ten people, music in a run.

### After playing all of them

The games were played through by the owner, and then by testers who were told nothing about them and had only the screen. What came out of it:

- **Presses were lost in every game.** `WorldShell.update` switched the steering off with every message of the server, until the next picture. The more messages, the more was lost. It is only switched in `WorldGame.frame` now, with a test. Presses before the start of a run alone are kept, and three ahead are remembered.
- **Nobody could tell how they were doing.** Each game had a sign of its own or none. `HallMeter` is one place for all: points, lives as hearts, what is left, how far, and with others everybody. The end says how far they got. Its buttons are **Leave**, **Menu** and **Again**, because nobody knew where **Back** went. Leaving in the middle of a run alone says that the points count.
- **Nobody could tell what to do.** A card with the moving picture and three lines comes before the first run, and the **i** brings it back. Whoever joined others never saw it: the lobby says again and again that there is no run yet, and each time that closed the card. Hidden Path is explained once more with others, because it goes differently there. In a run there is one line at most, when something is new or has gone wrong.
- **Crossfire** has three lives everywhere, alone and with others, and a hit is shown at once instead of when the server says so.
- **Slide:** the floor was missing in the run after **Again**. What the end of a run changes in a world is put back in `begin` now, and the test players go through several runs. Pushes are crystals that one sees, and at each gate it says whether it was the shortest way.
- **Hidden Path** kept only one answer for each player, so a quick second step overwrote the first one, and a stone stayed dark. Each stone has its own now. A key that was only held, or a slow pull on a phone, went on to a stone nobody had chosen and cost a life, and so did a click far ahead. One press is one new stone now, and a whole crossing can be pressed as fast as somebody likes: all presses count and all stones light up. With others, a choice that comes too early waits for its moment. The picture stays with the player until the last light of a crossing, and the new stones are gold.
- **The Long Run:** a turn that is pressed early waits for its corner, up to two tiles ahead. Tiles turn red before they fall. With others, the first one broke the cracked tiles for good, and whoever came later stood in front of a gap for up to 20 seconds; the tiles grow again after a second now. Six quick presses are remembered instead of three, and the seconds left are on the screen. The lights of the first ones held the road for everybody, so there was no danger for whoever was last; the end of the road follows the last one now.
- **The end of a very long run was an empty sky.** The tower of The Long Run grew as high as the road was long. After more than 2,500 tiles the camera had to go further away than it can see, and there was room for 1,400 tiles only. The tower gets wider now, and `Many` grows when more things are put into it than anybody planned. The ends of all seven games were looked at after runs without a mistake: the lake of Hidden Path had an edge, the beams of Crossfire became one white area, and on an upright phone the finished floors of Paint Rush hung outside the picture.
- **Blend In** did not say what gives somebody away, and some differences could not be seen. The first squares say it, and all later ones say where to look. All others walk on the same beat, and it is shown once more after each square. The difference shows within two seconds and comes back every two or three.
- **Paint Rush:** the figure stands on its tile. A line says why it was lost, who took tiles and how many, and how many are missing until a floor is full. The seconds stand beside the floor, where no drop falls behind them.
- **The Vault:** a statue stands on the tile where the light saw it, not one step further. Clicks lead around the light. Whoever is behind the others finds gems in a room that was as good as empty.
- **Swipes on a phone:** a slow one was two steps, two quick ones were three. A swipe is one step now, and only a finger that stays goes on.
- **Color Call** is played with the keys as well (`hallWalk.ts`), and whoever has not moved keeps all of the time to think.
- **Color Call, how it ends:** when everybody falls it says at once whether they go on. If not, the points decide, where before all of them had "won". A step from one tile that holds to another costs no points any more. When the floor cracks, the line says whether the own tile stays.
- **The hall and its lobbies:** the keys walk there, too. A click on the sky leads to the closest tile, and never into a door (`isDoor` of `ScreenDoors`). The try of the day asks first. Whoever invited reads that the start is theirs. On an upright phone the card behind the "i" lies below the game and not on what it says.

### Runs in session replay

- **States and not a seed,** so that an old run stays what it was when rules or chances change. Only what is new is written (`shared/news.ts`).
- **Recorded whenever the hall is open.** With Room Recording off there was nothing to show but people who walk on a bare floor.
- **Through the eyes of the player:** the server hears of a hop later than the player made it. The recording gives a game the hops of the next moment, so that everything happens when it did on their screen.

### Lobbies instead of lines

- **Why.** A line started by a clock that stopped when too few were left, so one player who joined and left again could hold up a game for ever. Nobody saw who else was in it, and there was no place to meet.
- **Invites** (`server/src/hall/invites.ts`): whoever raised one starts the game, and no clock does. It passes on when the owner leaves, or does nothing for 60 seconds while there are enough. Everybody in it is in the same lobby, so nobody has to be fetched.
- **The lobby of Color Call is beside its floor.** The stand goes along the two sides at the back, where it covers nothing. The run is painted on the floor of the lobby instead of in a room of its own, so whoever falls just goes to the others there. A second group gets a floor of its own.
- **Through the eyes of whoever is ahead.** A world of a game has no view from outside, so those who watch follow a player. It is one player for as long as they are in it, because a view that jumps is hard to follow. They are not told what the players are not told.
- **Emojis at the edges of the screen** and never more than a few, so that nobody loses a game because of a cheer. No free text from people who watch to those who play.
- **Names on a phone.** On the stand the server gives everybody the place where names cover each other least on screen (`seat` in `hall.ts`), with eight people on a phone in mind.

### Nothing of Space in a game

- `HudHandle.setElsewhere`, `goneElsewhere` (`client/src/main.ts`) and `hud--game` (`hall.css`): cards, messages, stars and achievements wait until the player is back. `membership.quietMoment` and the reload for a new version ask `connected.playing()`.
- A lost connection has a sign of its own in a game (`hud--lost`), and the window to reconnect is the only thing of Space that may come up. Both were hidden together with everything else at first, and the picture only stood still.
- Color Call lost its bar. It has a line of text, the line that runs out, and the X, and the floor takes the room that this gives.

### Playing without an account

- **Why.** People had to make a wallet before they could see what Nimiq Space is. See [docs/guests.md](../../../docs/guests.md) and [ADR 0034](../../../docs/adr/0034-guests-play-in-a-room-of-their-own.md).
- **A list of what is allowed** (`server/src/guests/rules.ts`): the server takes only these messages from a guest. For every HTTP route but `/api/guest/*` they have not signed in (`forgetGuestLogin`, before all other routes and as forgiving about the header as they are).
- **Who they are is known before Play and is no login yet:** the front page gets a session that has run out. The same signed session, however old, is how somebody comes back as the same guest.
- **The room is laid by the server** (`arcadeRoom.ts`) from the games that are open, and laid again when a switch changes. Its banners and the gateway are not saved either.
- **Lobbies:** guests and others wait in different ones until somebody lets guests in. `HallHost.letsGuests`, `op: "guests"`, `guests: true` on lobbies, invites and runs. The number of people who wait is counted for each side, so nobody is told about a game that they are not shown.
- **Numbers:** left out of the online list, of player statistics and of the rows of the hourly digest (`arcadeGuests` in the activity digest). `session_start` has the version of the terms.
- **Names in a crowd** (`client/src/guest/crowd.ts`): with 100 people the name tags covered all games. Only the nearest four guests have one then. Used `setPlayersWithoutNameTag`, which session replay had already.
- **Sign in without leaving:** a window over the game. The old page only goes away once the login has worked.
- **The gateway** (`client/src/guest/swirl.ts`) was two pillars and a beam. Rooms only keep blocks up to a height, so the pillars ended halfway, and the picture between them was gone from behind. It lies in the floor now, and nothing about it has a front or a back.
- **Signing in keeps the room** (`client/src/guest/stay.ts`): it led to the Hub, which took people out of what they had just begun to like. The guest's game stays as the picture of the login curtain until the new one has drawn the same room, and the server puts the player on the tile of the guest (`was`, `placeOfGuest`). The face turns over in between (`faceTurn.ts`), drawn by both games from one clock, so that the change itself is not seen. The old game stays in its frame: spread over the window, the black bars went and came back. Whoever signs in at the gateway still goes to the Hub.
- **One look for the front page and the login** (`client/src/ui/front.css`, `mainMenu.ts`). Names of accounts are kept in the browser (`client/src/auth/accountNames.ts`) and go with **Forget account**. The faces around the old card (`client/src/ambientCast/`) are gone; the route for them is still there.
- **Daily Challenge** instead of **Today** for the layout of the day (`hall.mode.daily`), in all six languages.

### Client

- **Color Call, less waiting:** when everybody has gone somewhere and stands still, the walk ends early (`close` in `colorCall.ts`): with simulated players the time in which somebody only stands there fell from 71 to 52 % alone and from 75 to 64 % with four. Colors differ in how light they are as well (`COLORS`). The round `luck` is out: nobody could do anything about it.
