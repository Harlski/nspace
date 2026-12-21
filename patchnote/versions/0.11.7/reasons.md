# Reasons — 0.11.7 (patch-notes version)

**Patch-notes version:** `0.11.7` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Big-room performance: Block Phase-in on room entry, A* pathfinding with an unreachable early-out, a cached path line, and a Path Playback fix for looping routes.

---

## By area

### Repo / docs

- _(none yet)_

### Client

- **Block Phase-in on room entry** — `client/src/game/blockPhaseIn.ts` (+ test): on a room `welcome`, `Game.beginRoomBlockPhaseIn()` runs before `setObstacles`; every block group / plain-cube instanced batch built while holding stays invisible, and the mesh build queue runs on a ~12 ms/frame time budget instead of 48 keys/frame. `main.ts` calls `releaseRoomBlockPhaseIn()` after the loading veil fades; once the queue drains (or 3 s after release, 12 s hard cap) blocks grow and rise into place in a ring outward from the player (~1 s total; instant with `prefers-reduced-motion`). Fixes busy rooms (e.g. the Commons) filling in patch by patch after the veil lifted.
- **Long walks in big rooms no longer tank the frame rate** — `refreshPathLine` ran a full `pathfindTerrain` BFS every frame while walking; on the Commons (~37k walkable tiles) a far click cost 60–180 ms per frame. The path line now reuses the route (`Game.remainingTerrainPathForLine`: trims as the player walks, re-pathfinds on scene mutation or every 750 ms). `pathfindTerrain` (client + server `grid.ts`, kept identical) is now A* with a Manhattan heuristic over numeric node ids: every move is one cardinal step, so routes stay shortest (200/200 random Commons routes same length as the old BFS); median far-route search 65 ms → 4 ms. Unreachable goals: see the goal-side probe below.
- **Avatar froze mid-walk, then jumped to the end, on routes that loop back** — `remainingAlongPath` (`client/src/game/moveOrderPlayback.ts`) let the pose jump straight to any later waypoint, so on a route that curves back near its start the start looked almost finished; each real step then read as "behind" and the never-rewind guard (`shouldAdvancePlaybackSample`) dropped every Path Playback sample until the walk passed the loop. It now projects the pose onto the polyline (walk start → waypoints) and sums the remainder (also O(n) instead of O(n²)). Regression tests in `moveOrderPlayback.test.ts`.
- **Repeated clicks on unreachable spots stuttered the game** — clicking e.g. a block top with no ramp made `pathfindTerrain` drain every tile reachable from the player (~140 ms in the Commons) several times per click (press preview, release, server `moveTo` + `findRecoveryTerrainPath`). `pathfindTerrain` (client + server, identical) now steps a capped flood out from the goal (`PATHFIND_GOAL_PROBE_MAX` = 1024 nodes, same move rules) alongside the A*; if it runs dry without meeting the start, the goal is a closed pocket and the search returns `null` at once. Neighbor expansion moved into a shared `expand` helper. Commons: unreachable median 140 ms → 0.4 ms (max ~11 ms); 0 mismatches vs the original BFS over 500 server + 300 client cases incl. block-top goals.

### Server

- _(none in this change set)_

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
