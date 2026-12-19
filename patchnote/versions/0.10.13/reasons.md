# Reasons — 0.10.13 (patch-notes version)

**Patch-notes version:** `0.10.13` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Minor bug fix: Wilds open zones (Frostfell, Stormcrown) keep the normal zoom instead of fitting the whole map.

---

## By area

### Repo / docs

- _(none yet)_

### Client

- `client/src/game/Game.ts` `roomNeedsFrustumFit`: false for Wilds rooms. Why: Wilds zones use the custom-room zoom cap (18.7), and the 48 x 34 open zones (Frostfell, Stormcrown) are wider than 40 tiles, so any zoom past 65% of that cap (about 12.2, i.e. the usual view) switched on `tryExpandFrustumForRoomGround` and widened the projection to the whole map - on a phone in portrait Frostfell showed as a tiny diamond. The 32 x 24 earlier zones never qualified.

### Server

- _(none in this change set)_

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
