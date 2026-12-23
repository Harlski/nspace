# Public patch notes — developers (`0.12.0`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- [NEW] Land lives in `server/src/land/` and `client/src/land/`, with one `LandWorld` per room. `rules.ts` is the same file on both sides.
- [NEW] `PUT /api/admin/rooms/:id` accepts `landSales` and `landPricing`. The WebSocket message `createOfficialRoom` accepts `land: true`. `welcome.land` marks a room with land, and `landState` describes it.
- [NEW] `moveTo` accepts `nearest: true` and walks to the closest reachable tile.
- [NEW] Payment intents have a new feature kind, `nspace.land.grant`.
- [NEW] Admin WebSocket message `adminBots` limits bots per room.
- [PERF] Walked tiles for achievements are saved together every 4 seconds instead of on every step.
