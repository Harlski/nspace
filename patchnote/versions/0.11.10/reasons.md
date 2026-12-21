# Reasons — 0.11.10 (patch-notes version)

**Patch-notes version:** `0.11.10` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Reuse room walk bounds to reduce client CPU time during movement.

---

## By area

### Repo / docs

- _(none yet)_

### Client

- `Game.ts` previously parsed every extra floor key per moving player per frame. Reuse the floor index pass to compute walk bounds for playback and prefab placement. Reset them on room entry and recompute on live resize. Pitch movement keeps its own margin.
- `meshResidency.game.test.ts` checks that starting and playing a walk never iterates extra floor keys and that bounds track replacements, deltas, resizes and room entry.

### Server

- _(none in this change set)_

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
