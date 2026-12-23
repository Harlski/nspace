# Reasons — 0.12.5 (patch-notes version)

**Patch-notes version:** `0.12.5` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

62 new achievements for what was added since 0.11. Includes the soccer pitch movement fix, which first went out numbered 0.13.0 by mistake; that version is folded in here and numbering continues from 0.12.4.

---

## By area

### Repo / docs

- Achievements sections in `docs/features-checklist.md` and `docs/process.md`.
- **i18n:** titles, descriptions and three category names in all six languages.

### Client

- `achievements/panelData.ts`: labels for the `wilds`, `forum` and `land` categories.
- **Pitch movement stutter:** the local avatar on the Free Play Field and Match Pitches is drawn at last snapshot + velocity × age. `predictSelfFieldMoveVelocity` reset the age on every tap and every 50 ms stick emit but left the position at the old snapshot, so each input pulled the avatar back and the next snapshot (about every 150 ms) threw it forward. It now carries the position forward before restarting the clock.
- **Shared limits:** the extrapolation in `tick` moved into `selfExtrapOffset` (same maths: age limit, walk goal, offset cap) and the prediction uses it too, so tapping again right at arrival cannot push the avatar past the goal. Callers predict before replacing `pathGoal` for the same reason.
- **Measured** in the running game at 60 fps with 80 ms round trip, speed error against a steady walk: joystick 74% to 2%, rapid taps 51% to 4%. Sharp zigzags on a slow connection are unchanged (a snapshot from before the turn still pulls the avatar briefly), and so is the small snap when stopping.
- **Tests:** `client/src/game/fieldSelfMovement.game.test.ts`.

### Server

- **Definitions:** 62 achievements, 1,175 points. The Player Level curve and daily NIM limits are unchanged, so these points raise levels like any others.
- **Availability:** `featureDependency` gains `wilds`, `land`, `dayNight`, `christmas`, `fireworks`. The first three are hidden (not listed, not in the total on the stats page) while off for that player; the seasonal ones show Temporarily unavailable. `dedupe_count` achievements now respect the dependency too.
- **Wilds:** `WildsWorldOptions.progress` reports zones, summit, levels, maxed abilities, Second Wind, barriers, kills (interrupted / shared / untouched), double kills, gathering, cooking, items, close calls, knockouts, recovered bags, ranked runs and podiums. A throw in the listener is logged and never reaches the game. Everyone who hurt a monster and is still there gets the kill.
- **Podium:** `sweepRanked` settles finished days; `settledBefore` is saved with the ranked board. The first run after deploy settles the 30 days still kept.
- **Batching:** `flushPendingProgress` now takes any counter or seen key, so kills, materials and items add one write per few seconds instead of one per hit.
- **Forum:** `forumAchievementFacts` counts public posts, topics, likers and accepted ideas; checked after a post, like, approval or status change, and when the list is opened.
- **Rooms:** hooks for Bag items, minimap walks, 3D texts, added floor, jackpots and their witnesses, and a 5 s check for Christmas, fireworks and night in the Hub and the Commons.
- **Land:** `LandHost.progress` for owning, naming, placing a room and visitors.
- **Deal Hunter** compares with the deal of the day the purchase was started.

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
