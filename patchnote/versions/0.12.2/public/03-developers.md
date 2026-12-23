# Public patch notes — developers (`0.12.2`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- [FIX] `rotateObstacleProps` (server `designSnapshot.ts`, client `designFootprint.ts`) turns ramps and cube rotation along with `rotateDesignOffset`.
- [CHANGE] `landLink` and `landUnlink` are replaced by `landPreviewRoom`, `landPlaceRoom` (with `yaw`, quarter turns) and `landUndoRoom`.
- [CHANGE] `server/src/land/mirror.ts` is now `roomCopy.ts`. The `land_links` table is no longer read.
