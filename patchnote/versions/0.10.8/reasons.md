# Reasons — 0.10.8 (patch-notes version)

**Patch-notes version:** `0.10.8` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Wilds progression made visible (level, XP bar, drop-off in outgrown zones, lasting levels after the summit) and combat readability (enemy wind-up bar, level-up effect and text, HP bar under the player, outlined enemy HP); patch-note draft markers cleaned up.

---

## By area

### Repo / docs

- `scripts/prepare-merge.cjs`: frozen notes lose the `_(Draft — not published.)_` marker and the untouched operators placeholder. `patchnote/versions/*/public/*.md`: removed those lines (and 0.3.1's "Not published" lines). Why: `/patchnotes` shows the files as written, so released notes read as drafts.
- `docs/features-checklist.md`: Wilds XP / level, lasting levels, wind-up bar, HP bar, FX lab, WS fields.

### Client

- `client/src/wilds/hud.ts`, `types.ts`, `controller.ts`: level + XP bar with "+N" gains; grey enemy HP when XP is reduced (`scene.setLowXp`). Why: XP and levels were hidden, so players could not tell they were progressing or that old zones were not worth farming.
- `client/src/wilds/controller.ts`: wind-up bar from telegraphs. Why: the bar over the enemy looped the player's own swing timer and said nothing useful; dodging needs to know when the hit lands.
- `client/src/wilds/scene.ts`, `playerFx.ts`, `fxLab.ts`: level-up looks + text, own HP bar, enemy HP number styles, dev picker. Why: level-ups were easy to miss and own HP only showed once a fight started; variants let the look be picked in play.
- `client/src/wilds/scene.ts`: level-up meshes split around the player, aimed at the live camera. Why: the identicon drew over the whole effect, so it always looked behind the player.
- `client/src/wilds/hud.ts`: knocked-out card ignores backdrop taps. Why: a stray tap closed it before the lost items could be read.

### Server

- `server/src/wilds/defs.ts`, `engine.ts`: `MAX_LEVEL` 15, zone XP levels and `xpMultiplier`; `wildsXp`; level fields on `wildsSelf.run`; level on `wildsFx`. Why: 20 levels needed far more XP than a run gives, and later players could farm zone 1.
- `server/src/wilds/world.ts`, `run.ts`: cleared wallets keep their run on leaving; ranked runs stash and restore the main run. Why: clearing the summit should leave a lasting reward, with a knockout as the price.
- `server/test/wilds-engine.test.ts`: drop-off, cap, persistence and ranked restore tests.

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
