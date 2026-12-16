# Reasons — 0.10.6 (patch-notes version)

**Patch-notes version:** `0.10.6` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Wilds arrival and navigation polish: zones reveal only once loaded, room changes keep the top bar, the top-bar identicon stops flickering, and the Wilds door goes back the way you came.

---

## By area

### Repo / docs

- _(none yet)_

### Client

- `client/src/wilds/hud.ts`, `controller.ts`: arrival cover on the room `welcome`, revealed after `wildsWelcome` content paints; four styles behind `?wildsEntry=`. Why: the room appeared empty for a moment before trees, enemies and the zone overlay popped in together.
- `client/src/ui/hud.ts`: loading overlay starts below the top strip. Why: room changes blanked the toolbar and marquee, which read as a full reload.
- `client/src/ui/hud.ts`: top bar identicon kept across room changes. Why: it cleared and redrew on every `welcome`, which looked broken.

### Server

- `server/src/rooms.ts`: per-wallet Wilds entry origin and per-wallet Wilds door (`wildsDoorTargetFor`). `server/src/wilds/layout.ts`: camp stone at (-16, 2). `server/test/wilds-engine.test.ts`: camp-stone standing tile on its east side. Why: the door always dropped players at the Hub spawn, and later zones' doors skipped straight to the Hub instead of the previous zone.

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
