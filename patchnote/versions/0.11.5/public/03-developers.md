# Public patch notes — developers (`0.11.5`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- [NEW] `POST /api/admin/cosmetics/catalog/bulk` `{ action, skus }` returns `{ done, skipped }`.
- [CHANGE] Atelier showcase wire: optional `price: { was, now }` (NIM decimal strings) on the pedestal entry; `label` is the item name only.
