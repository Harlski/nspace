# Reasons — 0.10.4 (patch-notes version)

**Patch-notes version:** `0.10.4` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Wilds polish: the safe camp glows while an ability pick waits, a full HUD and overlay restyle with one-line notices, and the whole Wilds in all six supported languages (server notices now travel as key + params).

---

## By area

### Repo / docs

- `packages/i18n/src/locales/*.json`: `wilds.*` keys (en source plus draft tr, pt-BR, vi, es, fil). `packages/i18n/test/i18n.test.ts`: every `wilds.*` key exists in every locale and formats with its values. `docs/localization.md`: Wilds listed as a localized surface. Why: players who choose another language saw the Wilds only in English.
- `client/vite.config.ts`: `@nspace/i18n` alias to the local `packages/i18n/dist`. Why: worktrees link the main checkout's `node_modules`, so the dev server served the main checkout's catalogs (new keys showed as raw ids).

### Client

- `client/src/wilds/scene.ts`: `makeCampCurtain`, `setCampCall`, fade and breathing animation in `update`. `client/src/wilds/hud.ts`: `introDone()`. `client/src/wilds/controller.ts`: camp call while an offer waits. Why: after a hidden level-up nothing told players a pick was waiting at camp.
- `client/src/wilds/hud.ts`: restyle (hex frame HUD with segmented HP, voxel bag and knocked-out card, glass menu / camp stone / leaderboard / summit, minimal one-line notices). Why: the old overlays were plain boxes and notices wrapped badly on phones.
- `client/src/wilds/i18n.ts` (new), `hud.ts`, `controller.ts`, `types.ts`: Wilds strings through `wt()`; server names swapped for localized names by id; notices built from `key` and `params`; re-label on language change. Why: localize the Wilds.

### Server

- `server/src/wilds/notices.ts` (new), `engine.ts`, `world.ts`: notices sent as `key` and `params` with an English `text` fallback; shorter notice wording; `wildsGain.noteKey`; `startRanked` returns a key. `server/test/wilds-engine.test.ts` checks the ranked notice by key. Why: the client shows notices in the player's language, and short text fits on one line.

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
