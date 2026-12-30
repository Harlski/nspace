# Session replay is rebuilt from the Event Log, by the Analytics Service, for admins

We want to watch how people play so we can see where the game gets in their way. The first session replay was a text list in the main menu, shown on localhost only. Its three routes (`/api/replay/*`) read up to 30 day-files on the game thread and answered **any signed-in wallet**, chat and whispers included. The Event Log also missed what a replay needs: no route for a walk, nothing for a click that led nowhere, no arrival when a room changed.

## Decision

**Reading.** The Analytics Service owns all of it (`analytics-service/src/replay/`, `/v1/replay/*`), as ADR 0016 asks. It keeps a small index per day-file: one row per visit and the byte range of its lines. A visit is rebuilt from only those bytes. The game server adds display names and passes the rest through (`/api/admin/replay/*`, `/admin/replay`). System admins only. The old routes are gone. Private messages are never part of a replay.

**Visits, not sessions.** The log starts a session per connection, and the client connects again when a player takes a door to another room, reloads or loses the connection. Sessions of one player less than 30 seconds apart are shown as one visit. Without that, about one session in six is only somebody walking through a door, and each of those counts as leaving.

**Writing.** The log records what the server decided, not frames. `move_to` now carries the `route` as corners, and there are a few new kinds (`server/src/replayCapture.ts`): `player_arrive`, `walk_stop`, `walk_blocked`, `mine_empty`, `walk_auto`. A position at any moment follows from route, start time and speed, so scrubbing needs no extra data. The kinds avoid `move_`, `place_`, `set_` and similar, because Analytics 2.0 counts those as building.

**Clicks that lead nowhere.** The client works out most of these itself and used to stay silent unless an admin had Movement Watch on. It now always tells the server (`movementWatchClickIntent` with `no_path` or `mine_empty`), and the server thins repeats before it logs them. `mine` is still sent only for Movement Watch (ADR 0013).

**Snags.** A **Snag** is a moment where the game may have been in the way: a click with no way to it, the same tile clicked three times quickly, mining started and not finished, or a block with no NIM left. Visits can be filtered and sorted by them, and the player steps from one to the next. A Snag is a place to look, not a verdict.

**Watching.** `replay.html` draws the room with the game's own `Game` class, without a connection to the game server. What you see is the room as players see it, and there is no second renderer to keep up.

**In the world of a game.** A [community game with a world of its own](../process.md#community-games) fills the window of the player, so the room behind it says nothing. There the viewer opens the page of the game itself, in the same closed frame, over the picture of the room (`client/src/replay/gameReplay.ts`). It is fed with what the server said to the hall of the player then ([ADR 0032](0032-room-recording.md)) and runs on the clock of the viewer, so it can stand still, go faster and jump. A page knows that it is watched by `space.replay`: it takes nothing from the keys and draws the player from the news like everybody else. Its calls go nowhere. A line beside it says who is in the hall, how far they got, and when a room begins or is over. The time of a game from start to end counts as play, so **Skip idle time** leaves it in.

**From one player to the next.** Anybody in the room can become the one who is watched, at the same moment and without loading the page again: click them and press **Watch**, or `W`. Their visit is fetched first and swapped in when it can be drawn, so the picture never goes blank. **Visits** lists the other visits of the same player. Each step is in the browser's history, so Back returns to the one before.

## Considered options

- **Record the screen or the DOM (rrweb and the like).** Rejected: the game is a WebGL canvas, the recordings are large, and they capture far more about a person than we need.
- **Log positions every tick.** Rejected: much more data for the same picture, since the server already knows the route.
- **A database for sessions and heat.** Deferred: a cold index of two months takes seconds and is then kept in memory. The Analytics Service is still where such a store would go.
- **Keep a 2D top view.** Rejected: blocked clicks only make sense next to the blocks that are in the way.

## Consequences

- Rooms are drawn **as they are now** where they were not recorded ([ADR 0032](0032-room-recording.md)). Games in the Experience Hall always are. If a room was rebuilt since, a walk can pass through a wall.
- What happened in the world of a game is known only where it was recorded. It is drawn with the game **as it is now**, and the viewer says so when it has another version since. Best marks from before, earlier runs and the choice of a way to play are not shown.
- Walks logged before this change have no route. They are drawn as a dashed best guess. Older visits also have no blocked clicks, arrivals or device type, so do not compare Snag counts across the change.
- `session_start` keeps a coarse device type (`phone`, `tablet`, `desktop`). The User-Agent itself is not stored.
- The log grows by roughly 60 bytes per walk.
- Without the Analytics Service, replay answers `503` and play goes on.
