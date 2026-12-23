# Public patch notes — developers (`0.12.5`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- `AchievementFeatureDependency` gains `wilds`, `land`, `dayNight`, `christmas`, `fireworks`; `isAchievementHidden` keeps unannounced features out of `GET /api/achievements/me`.
- `WildsWorldOptions.progress` and `LandHost.progress` report player progress; `ForumRouteDeps.onProgress` is called when a player's posts change.
- New achievement categories: `wilds`, `forum`, `land`.
- [FIX] On field-like rooms the local avatar no longer rewinds to the last server snapshot on every tap or stick emit. `Game.predictSelfFieldMoveVelocity` now moves the extrapolation origin forward when it restarts the clock.
- [CHANGE] The snapshot extrapolation in `Game.tick` is now `Game.selfExtrapOffset`, shared with the pitch prediction. Grid rooms behave as before.
