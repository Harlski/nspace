# Public patch notes — developers (`0.10.8`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- Server (Wilds): `MAX_LEVEL` 15; `ZONE_XP_LEVEL` and `xpMultiplier(level, zoneIndex)` scale kill XP (1 / 0.5 / 0.25 / 0.1 past 2 / 3 / 4 levels over, min 1). `gainXp` sends `wildsXp { amount }` and stops at the cap. `wildsSelf.run` adds `level`, `xp`, `xpNext` (0 at the cap) and `xpMult`; `wildsFx` `levelUp` adds `level`.
- Server: `endRun` keeps the run for a cleared wallet leaving the Wilds (not a knockout); `RankedRun.runStash` holds the main run during a ranked run and `finishRanked` restores it; `sweepRanked` resets only uncleared wallets.
- Client (Wilds): enemy wind-up bar driven by `wildsTelegraph` / `wildsTelegraphEnd` per enemy (`WINDUP_BAR_HOLD_MS` 150) instead of the own swing timer. HUD `.wilds-xp` strip and `xpGained`.
- Client: `WildsScene.levelUp(x, z, now, variant)` with five looks; effect meshes are clipped at a camera-facing plane through the player (`renderer.localClippingEnabled`): the far half draws before the identicon (renderOrder 1), a twin of the near half after it (3). New `playerFx.ts` (screen-space level-up text and own HP bar sized from the identicon's projected width) and `fxLab.ts` (variant picker: dev builds or `?wildsLab=1`; `?wildsLvFx`, `?wildsLvText`, `?wildsHpBar`, `?wildsEnemyHp`).
- Client: `WildsHud.showCard(..., tapOutside)`; the knocked-out card passes `false`.
- i18n: `wilds.hud.level`, `wilds.fx.levelUp` in all six locales.
- Repo: `prepare-merge` drops the `_(Draft — not published.)_` marker and the untouched operators placeholder when freezing; removed those lines from earlier versions.
