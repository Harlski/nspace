# Public patch notes — developers (`0.11.10`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- The client now computes walk bounds while indexing extra floor tiles and shares them across local and remote movement. Playback reads the bounds in constant time per walker.
