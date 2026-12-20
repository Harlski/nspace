# Reasons — UNRELEASED (patch-notes version)

**Patch-notes version:** `UNRELEASED` (working bucket). Before merging to `main`, run `npm run prepare-merge` so this folder is frozen under a semver that matches [package.json](../../../package.json) (see [patchnote/README.md](../../README.md)).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

The Shaper gets a live Off / Admin only / On setting in `/admin/settings`, so admins can test it in production while players are kept out, with no restart.

---

## By area

### Repo / docs

- [NEW] `scripts/check-deploy.sh`: post-deploy check run on the server from the repo root. Reads the config the running containers actually see (never prints secret values), checks container builds, payment-intent setup, then asks the live admin API (short-lived admin token minted inside the container) for the Shop, The Shaper mode, Shaper items by status, USD pricing, payment monitor health and the Telegram bot token. `--send-test` also sends a payment test alert.

### Client

- _(none in this change set)_

### Server

- [NEW] The Shaper mode: `off` / `admin` / `public`. `adminRuntimeSettingsStore.ts` stores `shaperMode` (`off` | `admin` | `on`, `null` = never set: follow `SHAPER_ENABLED`, which now also accepts `admin`). Read through a cached `getShaperModeSetting()` (re-read at most every 5 s, immediately after a save) because the room checks run on hot paths.
- [NEW] `cosmeticGallery.ts`: `shaperMode()`, `shaperModeFromEnv()`, `canEnterShaper(address)`. In admin mode the room exists (`isCosmeticGalleryRoom`) but `isShaperReachable()` is false, so the Chamber door, public achievements and players behave exactly as when off; system admins may enter and buy even while the Shop is closed.
- [CHANGE] Entry is checked on every path into The Shaper: `joinRoom` (room code `SPACER` and room id, `not_found` for players), `teleportPlayer` (doors, teleporters, return paths), reconnect resume and the WebSocket `?room=` connect, which falls back to the Chamber.
- [CHANGE] `validateUnlockIntent`: Shaper items sell only to wallets `canEnterShaper` allows. Before, a published Shaper item could be bought through the API while The Shaper was off. Other collections keep the plain Shop-open check.
- [CHANGE] `shopAccess` / welcome flags are per viewer: in admin mode admins get `shopOpen` + `shaperReachable` true so the client lets them through the whole flow; players get the real state.
- [NEW] `PUT /api/admin/settings` accepts `shaperMode` (400 on anything else); changing it or the Shop toggle sends everyone who is no longer allowed out of The Shaper (`evictShaperVisitorsWithoutAccess`, back to where they came from, Chamber fallback) and re-sends `shopAccess`. `GET` adds `shaperModeEffective`, `shaperModeEnv`, `shaperPublicReachable`.
- [NEW] `/admin/settings`: "The Shaper" panel with Off / Admin only / On, the env default and the live state.
- Tests: `cosmeticGallery.test.ts` (admin mode, setting overrides env), `cosmeticUsdPricing.test.ts` (admin-only checkout; the file now uses its own settings file and opts The Shaper in).

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- No env change needed. Until the mode is saved once in `/admin/settings`, `SHAPER_ENABLED` decides (`1` = on, `admin` = admin only, else off). After that the saved setting wins.
- Known: Chamber players who already have the room loaded keep seeing the Shaper door until they rejoin; walking through it while The Shaper is closed to them fails like an unknown room.
