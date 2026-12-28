# Public patch notes — developers (`0.15.5`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- `arrivesThroughDoor` in `server/src/rooms.ts` says whether a connection with `sx`/`sz` comes through a door. Without a door the server uses the room's start, or in some rooms the player's last place there (at most 10 minutes old).
- `isEnterableRoom` says whether there is such a room to enter. `joinRoom` for the room you are in answers `same_room` and moves nobody.
