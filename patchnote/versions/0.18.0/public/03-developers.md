# Public patch notes — developers (`0.18.0`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- **Seven games of the hall draw a world of their own** (`client/src/connected/worlds/`, `server/src/hall/world.ts`): a canvas over everything, hops with the time at which they happened (`hall` with `op: "act"`), and a server that judges 280 ms later what everybody has seen. What both sides work out is in `shared/` folders, checked by a test to be the same.
- **Guests:** `server/src/guests/` and `client/src/guest/`. A message that is not listed in `guestMay` is refused for them, so new ones need no check. `GET /api/guest/status`, `POST /api/guest/start`, error `guest_sign_in`, close code `4012`. See [docs/guests.md](../../../../docs/guests.md).
- **`was` in the address of `/ws`:** the guest somebody was until they signed in. The server puts them where that guest stood. `client/src/ambientCast/` is gone, and nothing in the client uses `GET /api/ambient-cast` any more.
- **Lobbies instead of lines:** `hall` messages `line` and `leaveLine` are gone. New are `lobby`, `invite` and `cheer` from the server and `join`, `quit`, `start`, `watch`, `unwatch` and `cheer` from the client. A run has `watching` for whoever only sees it, and its phase `choose` means that nobody plays on this floor. See [docs/experience-hall.md](../../../../docs/experience-hall.md#the-lobby).
- **Every game says what it counts** with `meters()` (points, lives, stage, what is left), and `HallMeter` draws it in the same place for whoever plays, watches or sees a replay. `hall.how.<id>.1` to `.3` explain a game in the lobby and in the run.
- **Session replay plays runs of the hall one to one:** `hallRun`, `hallNews`, `hallCheer` and `hallAct` lines in the recording, drawn by the game's own code. See [docs/experience-hall.md](../../../../docs/experience-hall.md#in-session-replay).
- **Nothing of Space in a run:** the class `hud--game`, now for Color Call as well. Anything that shows itself should ask `goneElsewhere` in `client/src/main.ts`.
