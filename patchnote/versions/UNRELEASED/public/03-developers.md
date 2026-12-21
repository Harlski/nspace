# Public patch notes — developers (`UNRELEASED`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

_(Draft — not published.)_

- **Admin chat API:** `GET /api/admin/chat` accepts `kind` (`chat` | `whisper` | `all`), `q`, `filtered=1` and `user` (username or wallet) and returns `total`, `facets` (rooms, senders), `people` and `roomNames` alongside the page. `GET /api/admin/chat/message` returns `context` lines. Both read from a cached incremental index of the event log instead of re-scanning day files.
