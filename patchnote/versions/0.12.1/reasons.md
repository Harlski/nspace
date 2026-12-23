# Reasons — 0.12.1 (patch-notes version)

**Patch-notes version:** `0.12.1` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Land admin page: default and per-room prices, sold land, names.

---

## By area

### Repo / docs

- _(none yet)_

### Client

- _(none in this change set)_

### Server

- **`/admin/land`:** full page in `adminLandPage.ts`; `LandWorld.adminView` and `LandStore.sales` feed it. The price form left `adminRoomsPage.ts`, which links there.
- **Default price:** `landDefaults` in the admin runtime settings. `land_pricing` holds only `since` while a room follows it, so sales still reset the discount per room.
- **Limit per player:** `maxTiles` in `LandPricing`, checked in `LandWorld.buy` (notice `tooMuchLand`).

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
