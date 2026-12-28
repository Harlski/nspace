# Public patch notes — developers (`0.16.0`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- The `friends*`, `homes` and `courses` WebSocket messages use the current game connection. See the three feature guides linked from the documentation index.
- Party travel checks the destination token and room access on acceptance. Private home doors apply to direct entry, links, returns and teleporters, and a refusal never contains the room id. Room previews omit teleporter destinations and gate access lists.
- `connectedFeatures` tells a client which of the three are open to it. `server/src/connected/access.ts` is the only place that decides.
- Gates and finishes of an experience name the switches, plates and timers that open them. The guided tour, the examples and the tips are worked out from the plan alone (`client/src/connected/coursesPlan.ts`) and need no drawing to be tested.
- The server evaluates experience parts against real movement and time. Draft revisions protect against stale writes, test runs skip the leaderboard, and a community rematch rechecks both players.
- A two-player integration test runs on an isolated game server with a temporary data directory.
