# Reasons — 0.16.0 (patch-notes version)

**Patch-notes version:** `0.16.0` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Friends, personal homes and player-built experiences now share room permissions and player navigation. Each has its own switch and starts off.

---

## By area

### Repo / docs

- Added guides for friends, homes and experiences. Recorded travel, ownership and participation rules in the larger system and reason 486392. Updated the process, feature and persistence guides.

### Client

- `client/src/connected/` implements the three windows, room rendering, game editor and shared notice area. The Player Menu, player actions and the build bar open them through the existing window and Back handlers.
- Added English messages for the three windows, translated the navigation controls and added matching Three.js type declarations for development.
- The experience editor was rebuilt after test runs in which AI agents built a game of their own through the screen, without instructions. In the first version, connecting parts went over eight lettered signals that had to be set on both sides, and a gate on open floor kept nobody out. Now a gate names what opens it, a new part connects by itself, walls exist as a part, and lines show what belongs together. `coursesPlan.ts` holds the guided tour, the examples and the tips.
- The tour only offers the part it asks for, takes a tap next to its arrow, and does not place what would not get it any further. Before that, a tap that was slightly off built something else and the step just stayed where it was.
- Only a gate goes into a wall. A plate on a wall tile left a hole that was hard to see.
- During a run an arrow points to the next goal while it is out of sight, because a phone shows only a small part of a room.
- `hud.ts`: the Room settings row in the build bar was always empty (`buildDockContextMods` stayed hidden). It is shown again, with labels in the size of the other options. The build bar has an **Experience** button.
- Updated the bundled privacy notice and aligned its client and server revision for acknowledgement at the next sign-in.

### Server

- `server/src/connected/` stores friendships, homes and experiences in SQLite. `rooms.ts` handles entry checks, presence and course movement. Room previews strip teleporter destinations and gate access lists.
- `connected/access.ts` and three modes in `adminRuntimeSettingsStore.ts` (`friendsMode`, `homesMode`, `coursesMode`, `off` by default). `rooms.ts` sends `connectedFeatures` after `welcome` and on a change, and ends parties and runs of who lost access. A private home keeps its door shut while homes are closed.
- Walls and shut gates of a run are part of path finding for its players only (`courses.blocked`), so they walk around a wall and stop in front of a gate.
- `courses` `look` also returns a `list` of what can be played in public rooms. Ids of private rooms never leave the server that way. A lobby starts at once when nobody else is there to wait for.
- Room creation and the membership overview include the same home allowance. Knocks respect friends-only availability and expire when the owner moves. An explicit room link takes priority over session resume on initial entry.
- A teleporter or link into a private home that turns somebody away shows its front door and does not send the room id, which is also the join code. Added to the entry rules of 0.15.5 (`isEnterableRoom`, `roomRefused`, `same_room`) in `rooms.ts`.
- `connected/database.ts`: a file that cannot be opened or read stops the start with a message that names it, as for the other data files. It is opened in `index.ts` after `.env` was read. `keepGoing` logs a failed write of visits, plays and results (a full disk) and lets the player or the run go on.
- Dice (0.15.6) roll onto the parts of an experience. `nothingBuiltAt` and the editor do not count them as built, or a die on the finish would stop everybody from starting. Pictures of a room draw them at their own size.
- `communityGames/engine.ts` rechecks both seats before starting a rematch. `test/realServer.ts` takes a free port with `PORT=0` and can restart its server on the same data; `test/isolatedServer.ts` adds login and joining a room for two-player tests.

### payment-intent-service

- No changes to incoming payments.

### Deploy / ops

- The game server uses the existing data volume, with an optional `CONNECTED_SQLITE_PATH`. Keep the database and the corresponding room saves together. Explicit `PORT=0` now supports concurrent test servers.
