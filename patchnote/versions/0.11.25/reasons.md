# Reasons — 0.11.25 (patch-notes version)

**Patch-notes version:** `0.11.25` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Temporary Christmas and New Year decorations in the Hub and the Commons, by date, with an admin switch.

---

## By area

### Repo / docs

- `docs/holiday-dressing.md`: how it works, how to add a season, how to remove it.

### Client

- **Holiday Dressing** (`client/src/holiday/`): `plan.ts` finds trees and long walls among the placed blocks, `layer.ts` draws snow, lights, stars, presents, snowfall and fireworks with shader-driven motion and shared draw calls. Never pickable, solid or saved. Loaded only when a room has something to show; an error switches it off.
- `Game.overlayView()`: read-only view of the room (scene, camera, blocks by chunk). `Game.ts` has no holiday code.
- Admin menu: **Holiday** tab; the tab row wraps.
- `?holiday=` previews a look in one browser.

### Server

- `holidayCalendar.ts`: yearly UTC dates. `holidayMode` in the admin runtime settings overrides them.
- `welcome.holiday` for `chamber` and `hub`; `holidayState` to players there when it changes (checked every minute and on save).

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
