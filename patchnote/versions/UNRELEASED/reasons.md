# Reasons — UNRELEASED (patch-notes version)

**Patch-notes version:** `UNRELEASED` (working bucket). Before merging to `main`, run `npm run prepare-merge` so this folder is frozen under a semver that matches [package.json](../../../package.json) (see [patchnote/README.md](../../README.md)).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

_Add a one-line roll-up here when the buffer gets long._

---

## By area

### Repo / docs

- `CONTEXT.md`: **Look**, **Glyph**, **Rarity**, **Shaper Collection**; `docs/process.md`: `SHAPER_CATALOG_SEED`; features checklist updated.

### Client

- Procedural glyph textures (`cosmetics/procGlyphs.ts`) replace the Kenney pack for new designs; legacy presets keep their PNGs.
- Aura prefab layers: extra sigils, rising/falling particle columns, light beam, hue cycling. Trail prefab: palette / hue tint, footprints, scatter, motion-oriented decals, rising motes.
- Fix: `THREE.Points` sizes were pixels under the orthographic game camera (Magic Ring sparks rendered sub-pixel). `makePointsWorldSized` converts world units per draw.
- Nameplate, chat bubble and deployable **Looks** (`cosmetics/cosmeticLooks.ts`) drive the name pill, the in-world bubble sprite, chat-log classes and thumbnails; per-preset string branches removed.
- Deployable effect runtime (`cosmetics/deployableFx.ts`): confetti, firework, bubbles, raincloud, disco ball, hearts; ticked from the Game frame loop; replaces the placeholder ring. Items Wheel shows each item's emoji.
- Canvas thumbnails for every glyph Look (`cosmetics/cosmeticThumbnail.ts`) used by Wardrobe swatches.
- Wardrobe: Shaper auras/trails listed as Style Lines (locked until owned) with a shop vs achievement unlock hint.
- Dev-only `shaperLab.html` (not in the build) renders every Look for review.

### Server

- `shaperCatalog.ts`: 28 Shaper Catalog Entries (6 auras, 5 trails, 5 nameplates, 5 chat bubbles, 6 usables) with Rarity and launch price (10/25/50/100 NIM). `seedShaperCatalog()` at boot creates missing rows only; operator edits survive.
- `CatalogEntryPublic.rarity` from the Preset.

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- New optional env `SHAPER_CATALOG_SEED` = `publish` | `draft` | `off`. Default **draft in production** (operators publish from `/admin/cosmetics`), publish elsewhere.
