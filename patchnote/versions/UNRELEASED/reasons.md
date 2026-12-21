# Reasons — UNRELEASED (patch-notes version)

**Patch-notes version:** `UNRELEASED` (working bucket). Before merging to `main`, run `npm run prepare-merge` so this folder is frozen under a semver that matches [package.json](../../../package.json) (see [patchnote/README.md](../../README.md)).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Wardrobe trail/aura dropdowns hide style lines and variants the wallet does not own; the Wardrobe tab is split into character + Bag and fits inside the play area.

---

## By area

### Repo / docs

- _(none yet)_

### Client

- `client/src/cosmetics/wardrobeStyleLines.ts`: `ownedStyleLineVariants()` keeps only owned variants of a style line.
- `client/src/cosmetics/wardrobePanel.ts`: the trail/aura list skips style lines with no owned variant, the colour picker shows owned variants only, and a line with one owned colour acts as a single row (no picker). Locked rows and tiles are gone from the Wardrobe; buying stays in the Shop tab. Nameplate and chat bubble already listed owned items only.
- `client/src/cosmetics/wardrobeStyleLines.test.ts`: covers the owned filter.
- `client/src/cosmetics/wardrobePanel.ts`: the slot dropdown, style-line list, variant picker and pager are replaced by the Bag (`renderBag`), a paged icon grid of every owned passive cosmetic. A ResizeObserver measures how many tiles fit and resizes them slightly (−20% to +15%) so whole rows fill the window; the rest go on pages. It has one-line All / Name / Aura / Bubble / Trail filters (the character's slot buttons set the filter too), shows the picked item's name, and offers try-on plus Equip / Unequip / Cancel. It renders into `opts.bagHost`, a separate window. The character panel (`.wardrobe-character`) is a preview plus five slot cells placed by grid areas.
- `client/src/ui/hud.ts`: adds the `.wardrobe-bag-window` beside the profile dialog and passes it as `bagHost`; a ResizeObserver keeps it the dialog's height. `setProfileTab` toggles `is-self-wardrobe` (Wardrobe/Shop) and `is-wardrobe-split` (Wardrobe).
- `client/src/style.css`: the self Wardrobe/Shop dialog starts below `--hud-below-top-wrap` and stays above the hanging tab bar. On the character side a rail of slot icons runs beside a portrait 3:4 preview as tall as the rail; slot size comes from the height that's left (`--wd-h`), so it fits without scrolling down to a ~480px-tall page. On short viewports (≤640px tall) the slots go two abreast in three rows and the preview stretches to fill the width, so there's no empty space either side. Tablets and phones held sideways (sheet mode, ≥561px) get a centred window; portrait phones (≤560px) put the Wardrobe card on top and the Bag window below it.

### Server

- _(none in this change set)_

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
