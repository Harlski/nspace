# Public patch notes — developers (`UNRELEASED`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

_(Draft — not published.)_

- [NEW] `client/src/clientRefresh/`: wrap a flow that a reload would spoil in `holdReloadWhile()`; `reportMissingChunk()` tells whether a failed `import()` is due to a new release. See `docs/live-service-implementation.md`.
