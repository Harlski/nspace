# Public patch notes — developers (`0.10.4`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

_(Draft — not published.)_
- Client: `WildsScene.setCampCall(on)` fades a gold additive light curtain around the safe camp (four open walls, vertex-alpha fade to the top); the controller turns it on while `self.run.offer` is set and the zone intro has finished (`WildsHud.introDone()`).
- Client: Wilds HUD restyle (`client/src/wilds/hud.ts` CSS): `.wilds-hexbox` frames, 10-segment HP bar, hex rail buttons, voxel bag with a selected-item footer, glass menu / cards / camp stone / board, voxel knocked-out card, one-line `.wilds-toast` (`toast(text, tone, long)` lets ability descriptions wrap).
- i18n: about 200 `wilds.*` keys in all six catalogs. New `client/src/wilds/i18n.ts`: `wt()`, `localizeDefs()` (item / ability / node / enemy names by id; verbs stay English ids), `zoneName`, `gateName`, `waystoneName`, `noticeText`. The HUD re-labels when the language changes (`WildsHud.relabel()`).
- WS: `wildsNotice` adds `key` and `params` (ids for `node`, `item`, `itemLower`, `ability`, `gate`, `waystone`, `recipe`); `text` stays as the English fallback. `wildsGain` adds `noteKey` (`nothingBit`, `nothing`, `recovered`). Templates: `server/src/wilds/notices.ts`. `World.startRanked` returns a notice key.
- Build: `client/vite.config.ts` aliases `@nspace/i18n` to this checkout's `packages/i18n/dist`, so git worktrees that share the main `node_modules` still get their own catalogs.
