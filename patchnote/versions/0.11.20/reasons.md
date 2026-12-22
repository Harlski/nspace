# Reasons — 0.11.20 (patch-notes version)

**Patch-notes version:** `0.11.20` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Admins see the whole map when zoomed far out.

---

## By area

### Repo / docs

- _(none yet)_

### Client

- The camera backs off as the view gets taller (`isoCameraReach.ts`), so ground near the bottom of the screen no longer falls behind it when admins zoom far out. That ground was clipped and could not be clicked. Position is unchanged at normal zoom, and distance does not alter an orthographic picture.
- With map overview unlocked, rooms that are not streamed by chunk load meshes for all the ground the tilted view covers, not only a rect the size of the screen, and zooming out loads them without having to move first.

### Server

- _(none in this change set)_

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
