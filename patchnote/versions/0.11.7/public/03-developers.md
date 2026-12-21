# Public patch notes — developers (`0.11.7`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- `pathfindTerrain` (client and server `grid.ts`, kept identical) is now A* with a Manhattan heuristic over numeric node ids, plus a capped goal-side flood that returns `null` at once for closed pockets. Routes are unchanged in length (verified against the old BFS on Commons data); far searches drop from ~65 ms to ~7 ms median, unreachable ones from ~140 ms to under 1 ms.
- The client path line reuses its route and trims it as the player walks instead of re-pathfinding every frame.
- `remainingAlongPath` (Path Playback never-rewind check) projects the pose onto the route instead of allowing shortcut jumps to later waypoints, fixing frozen self playback on routes that loop back near their start.
- New `client/src/game/blockPhaseIn.ts`: room-entry Block Phase-in holds block meshes hidden while they build on a time budget, then grows them in from the player once the loading veil is gone.
