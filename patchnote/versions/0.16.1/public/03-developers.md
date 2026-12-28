# Public patch notes — developers (`0.16.1`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- [NEW] `GET /api/forum/releases`, `GET /api/forum/releases/:version` and `PUT /api/forum/releases/:version/cards/:card/reaction` with `{ "reaction": "love" | "fun" | "unsure" | "no" | null }`.
- [NEW] A forum topic has `release` (its version, or null), and `GET /api/forum/threads/:id` adds `release` with the reactions to its cards and whether its comments are `locked`.
- [NEW] `client/src/forum/cards.ts` draws the reactions everywhere. `openUpdate` takes `feedback` to show them.
- [CHANGE] An update card has an `id`: its file name without the ending. Do not rename a card file after a release.
