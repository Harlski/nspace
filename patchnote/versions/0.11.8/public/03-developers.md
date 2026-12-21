# Public patch notes — developers (`0.11.8`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- Block Phase-in (`client/src/game/blockPhaseIn.ts`) now also holds the walkable floor batches, and starts when the loading veil begins fading (new `onFadeStart` option on `hud.setLoadingVisible`) rather than after it.
- During Phase-in the scene sky blends from veil black to the room colour (`BlockPhaseIn.skyMix`); `Game.setRoomSceneBackground` now stores the room colour instead of writing `scene.background` directly.
