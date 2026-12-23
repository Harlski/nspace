# Public patch notes — developers (`0.12.1`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- [NEW] `GET /api/admin/land`, `PUT /api/admin/land/defaults` and `PUT /api/admin/land/:roomId/zones/:zoneId`.
- [CHANGE] `landPricing` on `PUT /api/admin/rooms/:id` also takes `maxTiles`, or `useDefault: true` to follow the default price.
