# Experiences

The owner of a room can build one experience in it: a race, a puzzle, a treasure hunt, a task to solve together, or a game between teams. They place parts on the floor, and connect what opens what. Nobody writes a script, and nothing in it costs or pays NIM. The games of the server itself are in [experience-hall.md](experience-hall.md).

| Part | Where |
|------|-------|
| Who it is open to | [`server/src/connected/access.ts`](../server/src/connected/access.ts) |
| Runs, lobbies, messages | [`server/src/connected/courses.ts`](../server/src/connected/courses.ts) |
| Parts, limits, checks before publishing | [`server/src/connected/coursesRules.ts`](../server/src/connected/coursesRules.ts) (the client copy is `coursesTypes.ts`; a test compares them) |
| Tables (`courses_rooms`, `courses_best`) | [`server/src/connected/coursesStore.ts`](../server/src/connected/coursesStore.ts), in the shared `connected` database (`CONNECTED_SQLITE_PATH`) |
| Room code: tiles, walking, putting a player somewhere | [`server/src/rooms.ts`](../server/src/rooms.ts) (search for `courses.`) |
| Invitation, information window, run display | [`client/src/connected/courses.ts`](../client/src/connected/courses.ts) |
| Editor | `coursesEditor.ts` next to it |
| Guided tour, examples, tips | `coursesPlan.ts` |
| The parts in the room | `coursesScene.ts` |
| Tests | `server/test/connectedCourses.test.ts`, `server/test/connectedCoursesRooms.test.ts`, `client/src/connected/courses.test.ts` |

## Switch

**Admin → Settings → Together → Experiences** has three positions: Off (default), Admins, Everyone. It takes effect at once, also for players who are online. When it closes, the entries disappear from the menus, nobody can build or join, and whoever is playing is taken out of the run. Everything built is kept.

## Principles

- **The room stays as it is.** No part changes floor or blocks. Walls and gates are rules for the players of a run. Everyone else walks through them.
- **Parts need a free tile.** An experience with a block on one of its parts does not start until the tile is free again. Dice do not count, because they roll onto any free tile by themselves.
- **Only who joins takes part.** Visitors choose to play, and can leave at any time. Nobody outside a run is moved, slowed down or shown its state.
- **The server decides.** Players move with the ordinary movement messages. The server sends them around walls and shut gates, looks at the tiles they arrive on, and works out points, checkpoints and results from those. The client draws and explains.
- **No way around a gate or a price of the room.** A start, checkpoint or platform does not take a player to a tile that only a room gate or an unlock pad keeps them from.
- **Everybody gets back.** Whoever ends a run in a spot without a way back on foot is put where they stood before it.
- **Say it where it happens.** The editor speaks of things in the room ("Switch A opens Gate 1"), never of signals or logic. A warning says what players can do, and shows it on the floor.

## Parts

| Group | Part | What it does | Settings |
|-------|------|--------------|----------|
| The way | Start | where players begin | team (in teams mode) |
| | Checkpoint | taken in order; **Back to checkpoint** returns there. Several with the same number count as one line | order |
| | Finish | ends the run for who has all checkpoints | what has to be on, points |
| | Wall | nobody of a run gets through. A straight line, or the four sides of a room | – |
| | Falling tile | shakes when a player of the run steps on it, then falls and comes back. Who still stands on it goes back to the last checkpoint | falls after 1 to 5 s, comes back after 1 to 60 s |
| Gates | Gate | a door, shut until what opens it is on | opened by, all or any of them, points, open at the beginning |
| | Switch | opens a gate when stepped on | stays on or turns over every time |
| | Pressure plate | opens a gate while enough people stand on it | 1 to 4 people, stays open for 0 to 60 s after |
| | Timer | opens and shuts a gate by itself, again and again | open and shut 1 to 60 s |
| Extras | Star | points | 1 to 100; one for each player or team, or only for the first |
| | Platform | goes back and forth in a straight line, also over missing floor. Who stands on it when it leaves is carried across | 2 to 12 tiles, 1 to 4 tiles per second, waits 1 to 10 s |
| | Scoreboard | shows points, time or the best result | which |
| | Random | a frame around stars, falling tiles or walls. Only some of them are there, others in every run | how many are there |

**What opens what.** Gates and finishes hold the ids of the switches, plates and timers that open them (`needs.by`). Each of those has a letter and a colour, in the order they were placed. The same letter stands on the gate, and lines on the floor connect them while building. A gate can also need points.

**Walls** are drawn with two taps, or one pull. Two far corners make a room. A gate stands in a wall. Other parts are refused there, because they would leave a hole. A wall drawn over a part that is there already goes around its tile.

**Random** is placed with two taps on opposite corners, and lies under other parts. It counts the stars, falling tiles and walls that are completely inside, and says so ("4 of 7"). The server chooses when a run starts, and again after **Again** in a test. While building, everything is visible. A target of points must be reachable with what is there in every run, so the check before publishing counts the lowest number of points. The tips look at several of the possible layouts.

**Who shares what:** in a race every player has their own gates, points and checkpoints. Playing together, everyone shares them. In teams, each team does.

**Rules of the whole:** everyone for themselves, all together, or teams (2 to 4); won by the finish or by points (with or without a target that ends it); everyone or one of the side through the finish; players; time.

## Building

Three ways in: **Experiences** in the Player Menu, **Experience** in the build bar of the own room, and the category menu next to it. Outside the own rooms the window lists them, and the editor opens on arrival.

The bar at the top has the name, undo, **Test** and **Publish**. The tray at the bottom has **Parts**, **Rules** and **Help**. With a part in hand or chosen it shows only that part. Messages appear under the bar, never over its buttons.

- **Placing.** Choose a part, tap the floor. A tap on a part opens its settings, and dragging moves it. A new gate offers **+ Switch**, **+ Plate** and **+ Timer**, which come connected. A new switch connects to the first gate that nothing opens yet. Ctrl+Z and the arrow take back up to 40 steps.
- **Saving.** Changes are saved by themselves as a draft that visitors do not see.
- **Test** starts a run for the owner alone, with the draft. It leaves no results, can be started over at once, and returns to the editor.
- **Publish** makes the draft what visitors play. It asks for a name and lists what is missing: no start, a gate that nothing opens, a part on a tile that is not free, and so on. The server refuses to publish until that list is empty. It checks the tiles again at the start of every run, so an experience whose floor was changed since does not start.
- **Take offline** removes it for visitors. The draft stays.
- Runs in progress keep the version they started with.
- Admins can edit and take offline in any player room.

### Help for who builds

- **Show me how** is a guided tour in seven steps: start, finish, wall, gate, switch, test, publish. The next button glows and arrows show where to tap. Parts that are not asked for wait. A tap next to an arrow counts. Something that would not get the tour any further is not placed, and the tour says why. It only looks at what stands in the room (`tourStep`), so undoing a step or building ahead is fine.
- **Examples**: Locked door, Race, Treasure hunt and For two. They can be played as they are and changed like anything else. They need a free spot of floor near the player.
- **Tips** (`courseTips`) are about things that may be a mistake: players can walk around a gate (dots show the way), get everywhere without it, cannot reach a part, or a switch opens nothing. They do not keep anybody from publishing.

Editor messages carry the room id so the server can discard changes sent during travel to another room. Each save names the draft revision it is based on. If somebody else saved in between, the server refuses and sends the current draft.

## Who can play

The window behind **Experiences** lists what can be played in public rooms, first where people are, then what was played most (20 at most). **Share** copies `/?room=<id>` for public rooms. An explicit room link takes priority over the last visit when entering the game.

In a private room only people with its code can play, and the owner gets **Copy room code**. In a private home they come in through its front door. The id of a private room is its code, so it is in no list and no message to people outside. The usual minimum of 50 builds applies before a room can be made public. Parts do not count as builds, and the publish view says how many are missing.

## Playing

1. A small invitation at the top of the room shows the name and **Play**. A tap on the name explains the goal and the parts used, and shows the ten best results.
2. The first player opens a lobby. It starts at once when nobody else is in the room or everybody there has joined, otherwise by itself after 20 s. **Start now** starts it earlier. With too few players it closes after 120 s.
3. Players are put on their start and count down for 3 s.
4. During a run the top shows time, points, checkpoints and what to do next. A shut gate says what opens it. An arrow at the edge of the screen points to the next checkpoint, an open finish or the nearest star while none is in sight.
5. In a race, the others have 60 s left once the first is through the finish. A run for points ends when everything is collected.
6. Results stay for 12 s. Each player's best counts. Results start over when a new version changes more than name, explanation or number of players.

A run ends for a player who does nothing for 90 s. A lost connection keeps its place for 20 s. Players in a match, a community game or Mosquito Tag cannot join, and players in a run cannot start those. A jump of more than 3 tiles during a run, such as with a teleporter, leads back to the last checkpoint.

## Limits

| What | Limit |
|------|-------|
| Parts | 80, one per tile (a platform takes its two ends, walls take none) |
| Wall | 40 tiles per side |
| Teams | 4 |
| Players | 12 per run |
| Time | 30 s to 15 min |
| Name, explanation | 40 and 160 characters, with the word filter of the chat |
| Runs at the same time | 4 per room and one test; 100 on the server |
| Messages per player | 12 at once, then 4 per second; 32 KiB each |
| Run state | to the players of the run only, at most 10 times per second, and every 5 s when nothing happens |

## Messages

`{ type: "courses", op }` from the client: `look`, `edit`, `save` `{ rev, course }`, `publish` `{ rev }`, `unpublish`, `test`, `join`, `begin`, `leave`, `reset` (back to the checkpoint), `restart`.

`{ type: "courses", kind }` from the server:

| `kind` | When |
|--------|------|
| `room` | on arrival, after publishing, and for `look`: the published experience, best results, and whether this player may edit |
| `list` | for `look`, from any room: what can be played in public rooms |
| `lobby` | when a lobby changes |
| `draft` | to who edits: draft, revision, what is missing, and whether this is a private home that only opens by its door |
| `run` | the state of the player's own run, with the parts that are there this time and the falling tiles that shake or are gone (`drops`); `run: null` when they are out |
| `note` | a short message such as "this gate is shut" or "you fell" |

`connectedFeatures` `{ friends, homes, courses, atlas, hall }` says which of them are open to this player. It is sent after `welcome` and when a switch changes.

Best results carry display names, never wallet addresses.
