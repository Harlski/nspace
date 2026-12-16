# Reasons — 0.10.5 (patch-notes version)

**Patch-notes version:** `0.10.5` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Wilds combat and polish: a drawn cooked-fish icon, sidesteps that keep the fight locked on, taps behind the engaged enemy that walk, and a 7 s grace before hurt enemies heal.

---

## By area

### Repo / docs

- _(none yet)_

### Client

- `client/src/wilds/itemIcons.ts` (new), `hud.ts`, `damageNumbers.ts`, `controller.ts`: drawn SVG cooked-fish icon wherever item icons show in the DOM. Why: there is no cooked-fish emoji and 🍤 read as shrimp.
- `client/src/wilds/controller.ts`, `scene.ts`: floor taps mid-fight keep the target; taps on the engaged enemy walk to the floor tile under the finger (`enemyTiles`); extra pick tolerance on other enemies (`pickScreen` bonus). Why: dodging meant re-tapping a moving enemy, and its body / bars covered the tiles behind it, so taps there re-targeted instead of walking.

### Server

- `server/src/wilds/engine.ts`: `sidestep` on manual moves during an enemy fight (no swings or chase while walking, resume on stop, drop when far or in camp, hold during a wind-up); `healAt` / `ENEMY_HEAL_GRACE_MS` replace the instant heal on reaching home. `server/src/wilds/defs.ts`: cooked fish text icon 🐟. `server/test/wilds-engine.test.ts`: three new tests. Why: dodge-and-fight felt fiddly, and big enemies reset as soon as you stepped out of range.

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
