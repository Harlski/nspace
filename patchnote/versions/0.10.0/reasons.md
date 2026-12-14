# Reasons — 0.10.0 (patch-notes version)

**Patch-notes version:** `0.10.0` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Wilds (alpha/beta): four server-authoritative zones with gathering, cooking, telegraphed PvE and roguelike runs. It is reachable only through admin-placed teleporters. Also, gold-block mining shows a world-space progress bar.

---

## By area

### Repo / docs

- _(none yet)_

### Client

- **Wilds dev zones UI** — new [client/src/wilds/](../../../client/src/wilds/): `WildsScene` (Three.js nodes incl. campfire / reeds / peat / iron / crystal / obsidian, nine enemy types with HP bars, wall decor per style, waystone, barrier gates that open per run, telegraph tiles, bags, target / build-range rings), `WildsHud` (zone chip, HP + ping, ability chips, activity chip, Eat / Bag / Build / Leave rail, ability-pick card, bottom sheets, placement strip, toasts, knocked-out and run-complete cards), `WildsController` (tap → `wildsEngage`, build / remove placement). Wired in `main.ts`; `ServerMessage` gains `WildsServerMsg`.
- **Wilds access: teleporter only (alpha)** — the dev button (`devButton.ts`, `VITE_WILDS_DEV_BUTTON`) is removed, Wilds rooms are filtered out of the rooms modal, and the knocked-out / summit cards lose their "Back to Wilds" / "New run" buttons (just OK).
- **Gold-block mining bar** — `hud.ts` / `Game.ts` show a world-space progress bar above the gold block being mined; the HUD NIM reward panel is only shown for mining denials / captcha.
- **Game hooks** — `Game` gains `setWorldTapInterceptor`, `addFrameHook`, `pickRayAt`, `pickFloorTileAt`, `pickPlacedBlockKeyAt`, `getAvatarWorldPosition`, `requestRenderFor` so feature modules can claim world taps and per-frame updates without editing `Game.ts` again.

### Server

- **Wilds engine** — new [server/src/wilds/](../../../server/src/wilds/) (`config`, `defs`, `layout`, `engine`, `run`, `world`, `store`): four zone rooms, each with two paid barriers and a waystone; `WildsWorld` owns one engine per zone plus shared player profiles (bag, HP, run). Roguelike runs: pick 1 of 3 abilities per zone, reset on knockout / leaving / summit. Gathering, campfire cooking + eating, resource-cost building, tick-based PvE with RTT-compensated telegraph dodges (cap 200 ms) and per-zone attack patterns (target, line, ring, cross, ranged, two-stage follow-ups), owner-locked loot, graves on knockout (barriers waived while you own a grave further on), 6 s combat lock. Store v2 with v1 migration. NIM reward is a seam (zone multiplier × `WILDS_NIM_REWARD_SCALE`, default 0) and only logs.
- **Voxel enemies** — `makeEnemyBody(kind, id)` builds every enemy from boxes on a 0.07 voxel grid; the id hash picks one of three variants per kind (palette + accessory) and a ±8% size jitter. Bat wings flap as pivoted groups. Dev hook `__wildsDebug.enemyGallery(x, z)` lays out all kinds x variants.
- **Wilds building off / combat HP** — `WILDS_BUILDING_ENABLED = false` (engine ignores place / remove; `wildsWelcome.building` hides the button; code kept for future temporary-block abilities); over-head `hp/max` labels for players in combat (self while fighting or hit in the last 6 s; others from `wildsHit` / `wildsHeal`).
- **Wilds feedback pass** — `Game.setWorldContextInterceptor` (right-click / touch long-press) and `Game.setHideSelfNameTag`; screen-space tap picking; world-space progress bar, enemy hp label, barrier cost labels, hit flash and telegraph "!" marker; build region fill + border instead of per-tile squares; HUD fitted vertically to the letterbox too; server `wildsSwing.cdMs` and `wildsGateShort` replace the gate cost notice.
- **Mobile fixes** — `Game` defers every tap to the world-tap interceptor when one is set (Wilds objects stand on no-walk tiles, so pointerdown dropped taps on their base); Wilds adds a ¾-tile near-pick fallback, a canvas-bounded HUD, build-tile outlines instead of a range ring, a compact build column, and shorter cards / notices. `.player-menu` on mobile is positioned absolute in the frame's bottom-right corner (was fixed, 64 px above the bottom inset and inset by the landscape rail); the name pill is hidden.
- **Wilds teleporter-only access** — the catalog skips Wilds rooms for non-admins (admins keep them for the teleporter destination picker); `canTeleporterDestinationRoom` allows `dev-wilds` for admins only; `joinRoom` into any Wilds room is `forbidden` for non-admins; `addClient` sends non-admins without an active run (`WildsWorld.hasActiveRun`) to the Hub; `enterPortal` lands on the zone spawn.
- **Rooms glue** — Wilds zone rooms in `roomLayouts.ts` (bounds, floor, door to the chamber); `rooms.ts` routes `wilds*` intents to the zone's engine, ticks all zones, server-walks players into range, moves players between zones on waystones, ends the run when leaving for a non-Wilds room, refuses `joinRoom` into unreached zones (and for non-admins) and during the combat lock, sends reconnects into unreached zones to zone 1, disables generic block editing / fake players in the Wilds.
- **Fix: stale `moveAbort` after a room change** — `teleportPlayer` now clears `moveAbortDup` on cross-room moves; the old room's abort was re-broadcast in the new room and snapped the avatar back to old coordinates.
- Tests: [server/test/wilds-engine.test.ts](../../../server/test/wilds-engine.test.ts).

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
