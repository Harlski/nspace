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
- `client/src/cosmetics/wardrobePanel.ts`: the slot dropdown, style-line list, variant picker and pager are replaced by the Bag (`renderBag`): a tile grid of every owned passive cosmetic with All / per-slot filter chips (the character's slot buttons set the filter too), try-on preview, and Equip / Unequip / Cancel. It renders into `opts.bagHost`, a separate window, or under the character if no host is given.
- `client/src/ui/hud.ts`: adds the `.wardrobe-bag-window` beside the profile dialog and passes it as `bagHost`; a ResizeObserver keeps it the dialog's height. `setProfileTab` toggles `is-self-wardrobe` (Wardrobe/Shop) and `is-wardrobe-split` (Wardrobe).
- `client/src/style.css`: the self Wardrobe/Shop dialog starts below `--hud-below-top-wrap` and stays above the hanging tab bar. The preview (`--wd-canvas`) and slot squares (`--wd-slot`) scale with the height that's left, so the Wardrobe fits without scrolling down to a ~480px-tall page. Tablets in sheet mode (≥561px) get a centred window, and phones (≤560px) stack the Bag window above the bottom sheet.

### Server

- _(none in this change set)_

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
