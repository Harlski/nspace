# Public patch notes — developers (`0.11.23`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- `createRoom` and `createOfficialRoom` accept sides of 5 to 100 tiles (was 30). Chunk streaming starts above 10,000 tiles instead of at 10,000.
- The create-room form is its own module (`client/src/ui/roomCreateForm.ts`, `roomCreatePreview.ts`). No WebSocket message shapes changed.
- `placeExtraFloor` now works in player rooms, until either side of the room would pass 100 tiles.
