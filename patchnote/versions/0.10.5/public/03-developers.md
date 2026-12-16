# Public patch notes — developers (`0.10.5`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

_(Draft — not published.)_
- Client: new `client/src/wilds/itemIcons.ts` (`itemIconNode`, `itemIconHtml`, `itemIconText`): drawn SVG icons for items with no fitting emoji (`cookedFish`), used in the bag, bag footer, `DamageNumbers.pop` (now takes `string | Node`), cost HTML and the knocked-out card. `WildsHud.toast(text, tone, long, icon?)`. Server `ITEMS.cookedFish.icon` is now the 🐟 text fallback.
- Client: `WildsScene.pickScreen(..., bonusPx)` per-pickable extra tolerance (+50% on enemies you are not fighting); `WildsScene.enemyTiles(id)`. A tap on the engaged enemy falls through to the normal floor walk unless it lands on the enemy's own tile; a floor tap mid-fight keeps the target ring.
- Server: `onManualMove` no longer clears an `enemy` engage; it sets `PlayerRec.sidestep`. `processFight` does nothing while the player moves, clears the fight if they stop more than `SIDESTEP_KEEP_TILES` (2.5) past melee reach or in camp, holds while the enemy winds up if out of reach, then resumes (swing or chase).
- Server: `EnemyState.healAt`; enemies no longer heal on reaching home but `ENEMY_HEAL_GRACE_MS` (7000) after losing their target, cancelled by re-acquiring a target or taking damage.
- Tests: sidestep keeps the fight and resumes, a far sidestep drops it, the heal grace.
