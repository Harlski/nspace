# Public patch notes — developers (`0.13.0`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- [FIX] On field-like rooms the local avatar no longer rewinds to the last server snapshot on every tap or stick emit. `Game.predictSelfFieldMoveVelocity` now moves the extrapolation origin forward when it restarts the clock.
- [CHANGE] The snapshot extrapolation in `Game.tick` is now `Game.selfExtrapOffset`, shared with the pitch prediction. Grid rooms behave as before.
- No WebSocket or API changes.
