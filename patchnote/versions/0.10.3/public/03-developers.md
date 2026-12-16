# Public patch notes — developers (`0.10.3`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- `wildsPickAbility` is refused outside the zone's safe camp (notice "Rest at a safe camp to choose").
- Client: `WildsHud.showIntro(zone)` (mist + zone title), hexagon picker replaces the offer modal, document-level `contextmenu` block for `.wilds-hud`, `.wilds-modal`, `.wilds-menu`.
- Client: `client/src/wilds/damageNumbers.ts` (screen-space DOM numbers, re-projected each frame) replaces `Game.showFloatingText` for Wilds hits; `client/src/wilds/avatarFx.ts` animates the identicon sprite (lunge / pulse / hurt) via new `Game.getAvatarIdenticonSprite` and `Game.avatarIdenticonDiameter`. Hit numbers, HP drop and the enemy reaction are delayed to the animation's impact (lunge ~115 ms, pulse ~380 ms); a killing blow keeps the enemy standing until then.
- Local dev (not production, Wilds on): a teal teleporter next to the spawn in `chamber` goes straight to the Wilds for any player. It is seeded on every start, flagged `devSeed`, and never written to the world save.
- Ability `reach` renamed to **Hex Pulse** (id unchanged, saved runs keep it).
- Client: `client/src/wilds/gatherFx.ts` draws your own gather cycle (tool swing with three hits per cycle, node wobble via `WildsScene.shakeNode`, chips, DOM gem pips; fishing rod, line, bobber, bite "!", fish leap on `catchFish`). The objective bar no longer shows for nodes. `DamageNumbers.pop` / `note` replace `Game.showFloatingText` for `wildsGain`. `WildsScene.nodeAnchor(id)` exposes a node's position, height and kind.
- Client: `Game.addFrameHook(fn, { afterCamera: true })` runs the hook after the frame's camera orbit / follow, with camera matrices updated. The Wilds frame hook uses it, so DOM overlays projected from world points (pips, damage numbers, item pops) and camera-facing labels match the rendered frame instead of trailing by one.
- Client: `Game.showFloatingText` keys add a sequence number, and `addFloatingTextFromCanvas` removes an existing entry before reusing its key. Before, two texts on one tile in the same millisecond shared a key; the map dropped the first entry while its sprite stayed in the scene, so it was never faded or removed.
