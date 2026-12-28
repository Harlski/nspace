# Public patch notes — developers (`0.15.6`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- **[NEW]** WS message `placeDie {x, z}`; error `dice_limit` when there are 12 in the room, or on the plot on Land.
- **[NEW]** Obstacle tiles can carry `die: {face}`. While it cannot be rolled again it also has `roll: {address, displayName, leftMs}`; the `obstaclesDelta` that rolled it adds `roll.from: {x, z, ms}` once. Layout snapshots over HTTP have neither.
- **[NEW]** Event Log kind `place_die`.
- The panel of a community game folds the frame away in the phase `result` (`foldsAfter` in `client/src/communityGames/panel.ts`). A game needs no change for it. It should leave the last position in `result` and hide buttons that have nothing to do any more, as `addons/duel` does.
