# Reasons — 0.11.19 (patch-notes version)

**Patch-notes version:** `0.11.19` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Return to Hub sits under the minimap, and the hide/show button is inside it.

---

## By area

### Repo / docs

- _(none yet)_

### Client

- **Map corner** ([client/src/ui/roomMinimap.ts](../../../client/src/ui/roomMinimap.ts), [client/src/ui/hud.ts](../../../client/src/ui/hud.ts), [client/src/style.css](../../../client/src/style.css)): the minimap is the first item of the `.hud-top` stack, so Return to Hub follows it in every layout (phone landscape no longer puts that button in the right rail). The hide/show button is an icon in the map's corner.

### Server

- _(none in this change set)_

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
