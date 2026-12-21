# Reasons — 0.11.13 (patch-notes version)

**Patch-notes version:** `0.11.13` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Keep wandering NPCs in occupied public official rooms and bound the cost of each walk.

---

## By area

### Repo / docs

- _(none yet)_

### Client

- _(none in this change set)_

### Server

- NPCs previously searched for distant destinations and used only five steps. Choose up to five local steps directly, with at most eight candidates per step. Use live tile lookups for collisions, including both sides of diagonal moves.
- Check official status and visibility on entry and during play. Drop NPCs on privacy changes and last departures. Include wanderers in the destination welcome after a room transfer.
- Keep player terrain navigation, specialized characters and the existing NPC count setting unchanged.

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
