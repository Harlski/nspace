# Reasons — 0.10.7 (patch-notes version)

**Patch-notes version:** `0.10.7` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Fix the stretched projection when zoomed far out in large rooms.

---

## By area

### Repo / docs

- _(none yet)_

### Client

- `client/src/game/Game.ts` `tryExpandFrustumForRoomGround`: keep the viewport aspect when widening the frustum to fit the room. Why: past 65% of max zoom in rooms over 40 tiles the projection scaled x and y differently, so the iso diamond turned into a skewed rectangle, worst near a room edge.

### Server

- _(none in this change set)_

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
