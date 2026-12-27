# Localization (i18n)

**Status:** Shared i18n infra is in place. Player Menu **Language** works end-to-end. Broader UI migration to Message Catalog keys is ongoing; many surfaces still hard-code English.

## What is implemented

| Piece | Detail |
|-------|--------|
| Package | Workspace [`packages/i18n`](../packages/i18n/) (`@nspace/i18n`), consumed by client (and available to server) |
| Stack | [`@formatjs/intl`](https://formatjs.io/) behind thin `t(key, values)` / `createTranslator` |
| Supported Locales | `en` (source of truth), `tr`, `pt-BR`, `vi`, `es`, `fil` |
| Locale Preference | `localStorage` + cookie key `nspace_locale`; resolve order: preference → browser / `Accept-Language` hints → `en` |
| Player control | Player Menu **Language** row (guest + full); updates preference, `document.documentElement.lang`, and subscribed chrome immediately |
| Fallback | Missing alternate-locale strings render the English catalog value (never raw keys when `en` has the string) |
| Catalogs | JSON under `packages/i18n/src/locales/` (`en.json`, `tr.json`, `pt-BR.json`, `vi.json`, `es.json`, `fil.json`) |
| Worktrees | `client/vite.config.ts` aliases `@nspace/i18n` to this checkout's `packages/i18n/dist`, so a worktree sharing the main `node_modules` serves its own catalogs (run `npm run build:i18n` after editing them) |
| Client boot | [`client/src/i18n/bootstrap.ts`](../client/src/i18n/bootstrap.ts) via `loadClientI18n()` in [`client/src/boot.ts`](../client/src/boot.ts): waits for the player's language, so nothing is drawn in English first |
| Loading | English is in the bundle. The game, terms and privacy pages fetch one other catalog when it is needed (`loadCatalog`); if that fails they show English and keep the preference. The server and the other pages (forum, admin, analytics) import `@nspace/i18n/all`, which has every catalog |

**Tracer surface today:** Player Menu labels / Language chooser ([`client/src/ui/playerMenu.ts`](../client/src/ui/playerMenu.ts)). **The Wilds** is fully localized under `wilds.*` (HUD, menus, cards, item / ability / enemy / zone / gate names and server notices): see [`client/src/wilds/i18n.ts`](../client/src/wilds/i18n.ts) and [`server/src/wilds/notices.ts`](../server/src/wilds/notices.ts). Server messages send a notice key plus id params, with English text as the fallback. Catalogs already hold keys for other product chrome (achievements, feedback, legal ack chrome, nav titles, …) ahead of full call-site migration.

The bar that offers a new version uses `clientRefresh.*` ([`client/src/clientRefresh/notice.ts`](../client/src/clientRefresh/notice.ts)).

## Scope rules (v1)

- **`/admin/*`** and admin-only overlays: English only; no catalog requirement.
- **Legal page bodies:** English; legal / ack **chrome** may use catalog keys.
- **User-authored** content (chat, usernames, signboards, voxel text, player campaign fields) and **third-party** chrome (Nimiq Hub, Pay SDK): not localized by product catalogs.
- **Draft translations:** Alternate-locale strings (`tr`, `pt-BR`, `vi`, `es`, `fil`) are agent drafts pending native review.

## Ongoing feature rule

New player-visible **product** strings go through Message Catalog keys in the **same change** as the UI. English (`en`) is required; alternate locales may lag with English fallback. See [THE-LARGER-SYSTEM.md](THE-LARGER-SYSTEM.md) (Principles) and the checklist note in [process.md](process.md).

## Spec and planning

- Normative working spec (AFK / implementation decisions): [`.scratch/localization/spec.md`](../.scratch/localization/spec.md)
- Historical brainstorm (non-normative): [brainstorm/localization-implementation-plan.md](brainstorm/localization-implementation-plan.md)

**Related:** [ui-styling.md](ui-styling.md), [process.md](process.md), [features-checklist.md](features-checklist.md).
