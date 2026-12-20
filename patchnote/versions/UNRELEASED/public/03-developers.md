# Public patch notes — developers (`UNRELEASED`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

_(Draft — not published.)_

- [NEW] `canEnterShaper(address)` / `shaperMode()` in `cosmeticGallery.ts` are the single gate for entering The Shaper and buying Shaper items. `isShaperReachable()` still means "open to players".
- [CHANGE] `shopAccess` and welcome Shop flags are computed per viewer.
