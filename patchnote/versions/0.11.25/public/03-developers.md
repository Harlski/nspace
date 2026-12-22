# Public patch notes — developers (`0.11.25`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- `client/src/holiday/` draws the decorations over existing blocks; `server/src/holidayCalendar.ts` holds the dates. New: `welcome.holiday`, the `holidayState` message, and `Game.overlayView()`, a read-only view of the room for optional visual layers. See `docs/holiday-dressing.md`, including how to remove it.
