# Public patch notes — developers (`0.15.3`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- `standsOrWalksTo` in `server/src/rooms.ts` says whether a player stands on a tile or is walking to it. Everything that builds on a tile or takes its floor away asks it.
- Deleting a single block and replacing it with a prefab share `blockRemovalProblem` and `takeOutBlock`. A prefab over something the player may not delete is refused as a whole with `protected_block`.
- `teleportPlayer` and `addClient` place everyone who enters the maze on `MAZE_START`.
- A message over `MAX_CLIENT_MESSAGE_BYTES` closes that connection with `1009`. The client then shows the Reconnect dialog.
