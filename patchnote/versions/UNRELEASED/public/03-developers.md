# Public patch notes — developers (`UNRELEASED`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

_(Draft — not published.)_

- [NEW] `POST /api/admin/cosmetics/catalog/bulk` `{ action, skus }` returns `{ done, skipped }`.
- [CHANGE] Atelier showcase wire: optional `price: { was, now }` (NIM decimal strings) on the pedestal entry; `label` is the item name only.
