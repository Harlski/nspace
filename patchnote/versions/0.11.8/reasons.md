# Reasons — 0.11.8 (patch-notes version)

**Patch-notes version:** `0.11.8` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

_Add a one-line roll-up here when the buffer gets long._

---

## By area

### Repo / docs

- _(none yet)_

### Client

- **Floor tiles phase in with the blocks** — the room-entry Phase-in (`client/src/game/blockPhaseIn.ts`) now also holds the walkable floor batches (solid + portal glow, `rebuildWalkableFloorVisualMeshes`) hidden, and `main.ts` starts it before `applyWelcomeFloorPayload` instead of before `setObstacles`, so the ground no longer shows up before the blocks: floor and blocks grow in together in a ring from the player. `patchWalkableFloorSolidBatch` snaps a running phase-in to its end first (`finishIfAnimating`) so its matrix restore cannot overwrite an in-place floor patch.
- **Black-to-room transition** — players saw the black veil fade to an empty sky, then content grew in. `hud.setLoadingVisible(false, { onFadeStart })` now fires as the veil fade begins and `main.ts` releases the phase-in there, so blocks grow in under the fading veil. `BlockPhaseIn.skyMix` (0 while holding, smoothstep over `PHASE_IN_SKY_FADE_MS` once animating) drives `Game.syncPhaseInSky`, which shows a black-to-room blend of `roomSkyColor` as `scene.background`; `setRoomSceneBackground` now sets `roomSkyColor` rather than writing the background directly.

### Server

- _(none in this change set)_

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
