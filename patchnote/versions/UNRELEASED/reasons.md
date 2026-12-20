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
- `client/src/cosmetics/wardrobePanel.ts`: the slot dropdown became a persistent Bag (`renderBag`) beside the character (`.wardrobe-layout--split` → `.wardrobe-character` + `.wardrobe-bag`). A slot is always selected (default Nameplate); clicking the open slot no longer closes it; Equip/Cancel are pinned to the Bag's bottom; empty slots show a hint. The loading skeleton uses the same split.
- `client/src/ui/hud.ts`: `setProfileTab` toggles `is-self-wardrobe` (Wardrobe/Shop) and `is-wardrobe-split` (Wardrobe) on the profile overlay.
- `client/src/style.css`: with those classes the dialog starts below `--hud-below-top-wrap`, is capped to the play area (above the hanging tab bar) and scrolls inside; the Wardrobe tab widens to 720px. The Bag has a fixed floor height, and its list scrolls, so the dialog doesn't resize between slots. A container query (≤520px), the ≤560px media query and the Nimiq Pay host stack the Bag under the character; on narrow layouts Equip/Cancel are left-aligned so the floating player-menu button doesn't cover them.

### Server

- _(none in this change set)_

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
