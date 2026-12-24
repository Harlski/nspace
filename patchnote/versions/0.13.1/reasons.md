# Reasons — 0.13.1 (patch-notes version)

**Patch-notes version:** `0.13.1` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

_Add a one-line roll-up here when the buffer gets long._

---

## By area

### Repo / docs

- _(none yet)_

### Client

- **Room Warp reach** (`Game.ts` `roomWarpMaxDist`, `roomReach`): capped by `roomBounds`, which leaves out extra floor (the Land's is only its plaza), so all tiles past ~10 started together mid-screen. Now uses `walkBounds` and the real ground distance to the view corners, old and new framing (`isoGroundReach`), which also covers portrait screens.
- **Zone outlines** (`land/scene.ts`): one group at the origin, so the warp mask showed all of them at once and nothing masked them on first login. The materials now discard beyond `Game.revealedArea()`; the step-in glow waits until the room has grown in.
- **Update splash and Updates tab** (`client/src/updates`, `forum/panel.ts`, `hud.ts` `showUpdateSplash`, `main.ts` first arrival): newest release with cards, once per release per browser (`nspace_updates_seen`), off for good with `nspace_updates_splash_off`. Not for guests, invite links, stream view or players in the tutorial. Only player-facing cards; admin cards (`in: "patchnotes"`) show on `/patchnotes` (`mountPatchnotesPage.ts`).

### Server

- _(none in this change set)_

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
