# Public patch notes — developers (`0.11.16`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- [NEW] `/api/forum/*` routes and WebSocket message `forumActivity` `{ newThread: boolean }`.
- `client/src/forum/view.ts` holds the pieces shared by the in-game panel and the `/forum` page.
