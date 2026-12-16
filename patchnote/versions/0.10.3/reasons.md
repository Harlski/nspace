# Reasons — 0.10.3 (patch-notes version)

**Patch-notes version:** `0.10.3` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Wilds feel pass: zone intro, ability picks only at camp (no "Return to camp" chip), plain right-click menu, combat animations and gold screen-space damage numbers, Hex Pulse, gathering tool / fishing animations with gem pips and item pops, sparkle loot bags, overlays that follow camera rotation, and a fix for floating text left stuck in the scene. Dev-only Wilds teleporter in the spawn room.

---

## By area

### Repo / docs

- `docs/features-checklist.md`: Wilds ability picks at camp, zone intro, combat feel, gathering feel, loot bags.

### Wilds (server)

- `server/src/wilds/engine.ts`: `wildsPickAbility` needs `playerInCamp`. Why: players were offered picks mid-fight; choosing at camp keeps fights uninterrupted.
- `server/test/wilds-engine.test.ts`: pick tests tick once so camp views exist; new test for the camp-only rule.

### Wilds (client)

- `client/src/wilds/hud.ts`: zone intro (mist, "WILDS" + zone name in a per-zone colour, Muli), HUD fades in after; rounded-hexagon picker with select-then-Confirm in place of the full-screen offer modal; user-select off and browser context menu blocked on Wilds HUD, cards and menus.
- `client/src/wilds/controller.ts`: right-click menu labels without emojis, no Stop entry, gate and waystone costs shown by item name; zone blurb toast replaced by `showIntro`.
- `client/src/wilds/damageNumbers.ts` (new): Nimiq-gold damage numbers in a DOM layer in the HUD root, fixed on-screen size at any zoom, tones per proc / attacker / damage taken. Why: world-space floating text shrank and grew with zoom and was hard to read.
- `client/src/wilds/avatarFx.ts` (new): identicon lunge, Hex Pulse swell and hurt shake on the avatar sprite, restored to rest pose afterwards. Why: the identicon has no limbs, so swings had no visible animation.
- `client/src/wilds/scene.ts`: `hitEnemy` (white flash, squash, knock-back), `holdEnemy` (death waits for the blow), `hexPulse` effect, `enemyTopY`.
- `client/src/wilds/controller.ts`: `playSwing` on `wildsSwing` picks lunge (adjacent) or Hex Pulse (2+ tiles); `wildsHit` lands at the animation's impact time.
- `client/src/game/Game.ts`: `getAvatarIdenticonSprite`, `avatarIdenticonDiameter` (public accessors only).
- `server/src/rooms.ts`, `server/src/grid.ts`, `server/src/worldPersistence.ts`: `seedDevWildsTeleporter` (dev only) puts a Wilds teleporter beside the `chamber` spawn; `devSeed` props are skipped when saving. Why: testing the Wilds locally needed an admin-placed teleporter.
- `server/src/wilds/defs.ts`: ability `reach` renamed Long Reach → Hex Pulse (icon and description). Why: matches the new ranged pulse animation.

### Client

- _(none in this change set)_

### Server

- _(none in this change set)_

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_

## Gathering feel and loot bags

- **Why:** gathering showed only a slider bar and a text line, fishing had no rod, and loot bags were easy to miss.
- **What:** the player chose gather style A (tool swing + gem pips), item text style 4 (icon pop) and loot bag style 2 (sparkle rise) from mockups.
- **Files:** `client/src/wilds/gatherFx.ts` (new), `client/src/wilds/damageNumbers.ts` (`pop`, `note`), `client/src/wilds/scene.ts` (`makeBag`, `shakeNode`, `nodeAnchor`, bag animation), `client/src/wilds/controller.ts` (`gatherState`, `wildsGain` handling, no bar over nodes).

## Overlay jitter while rotating

- **Why:** frame hooks ran before the camera orbit / follow update, and `camera.matrixWorld` was only refreshed inside `renderer.render`, so screen projections in the Wilds used the previous frame's camera and jumped while rotating.
- **What:** `Game.addFrameHook` takes `{ afterCamera: true }`; those hooks run after the camera update, right after `camera.updateMatrixWorld()`. The Wilds hook uses it; `GatherFx.project()` is split out from `update()`.

## No "Return to camp" chip

- **Why:** the chip looked like a button, but taps went through it to the world and only walked the player a step. Players should walk back to camp themselves.
- **What:** removed the chip from `client/src/wilds/hud.ts`, and the `run.waiting` count it read from `selfWire` / `SelfWire`.

## Stuck floating text

- **Why:** players saw old damage numbers frozen in the Wilds, still there after moving to a higher zone. `showFloatingText` keyed entries by tile + `Date.now()`; same-tick hits on one enemy (procs, cleave, echo) collided, `floatingTexts.set` overwrote the entry and the earlier sprite was orphaned in the scene.
- **What:** `client/src/game/Game.ts`: unique keys (`floatingTextSeq`) for `showFloatingText` and the self mining reward; `addFloatingTextFromCanvas` removes any entry already under the key first, so no sprite can be orphaned.

