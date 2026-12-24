# Reasons — 0.13.2 (patch-notes version)

**Patch-notes version:** `0.13.2` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

_Add a one-line roll-up here when the buffer gets long._

---

## By area

### Repo / docs

- _(none yet)_

### Client

- **Smooth login** (`main.ts`, `ui/loginScene.ts`, `ui/enterCurtain.ts`, `ui/mainMenu.ts`): since 0.13.0 the login screen was removed at once and a flat blue cover hid the game until the first room was in. The login screen now stays up as a curtain over the loading game, with the live Hub behind the card. The first room is built whole, with its sky, before the curtain goes.
- `Game.sceneView` / `setSceneView`, `SkyLayer.continueFrom` and `appear`: line up the two pictures, clouds included.
- On close code `4010` the game goes to the login screen with a notice instead of reconnecting (`main.ts`, `ui/mainMenu.ts`, `mainMenu.openedElsewhere` in all languages).

### Server

- `GET /api/login-scene` (`loginScene.ts`): public Hub layout for the login screen, by allow-list.
- `claimAccountForWindow` (`rooms.ts`): players are kept by address, so a second connection replaced the first in the room while both sockets kept steering it, and closing the first removed the second's player. The old player now leaves before the new one is placed, once, and a socket only ever removes its own player. This also covers a reload whose old socket closes late.

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
