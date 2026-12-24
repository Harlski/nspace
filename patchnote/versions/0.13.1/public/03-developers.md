# Public patch notes — developers (`0.13.1`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- `Game.revealedArea()` gives the ground a room change has already grown in; `LandScene` cuts its flat materials off there. The Room Warp reach comes from the camera edges and `walkBounds`, not `roomBounds`.
- Update cards: `patchnote/versions/<version>/cards/` holds WebP pictures and a `cards.json` (`date`, `cards[]` with `file`, `title`, `line`, optional `in`: `"game"` or `"patchnotes"`). `client/src/updates` bundles their addresses; pictures load when shown.
