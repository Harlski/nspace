# Public patch notes — developers (`0.14.1`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- Feedback on sounds: `server/src/sound/` with `/api/sound-feedback/*` and `/api/admin/sound/*`. Changing a sound file needs its new `version` in `server/src/sound/catalog.ts`; a test names it. See `docs/sound.md`.
