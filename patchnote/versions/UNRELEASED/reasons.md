# Reasons — UNRELEASED (patch-notes version)

**Patch-notes version:** `UNRELEASED` (working bucket). Before merging to `main`, run `npm run prepare-merge` so this folder is frozen under a semver that matches [package.json](../../../package.json) (see [patchnote/README.md](../../README.md)).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Wardrobe trail/aura dropdowns hide style lines and variants the wallet does not own.

---

## By area

### Repo / docs

- _(none yet)_

### Client

- `client/src/cosmetics/wardrobeStyleLines.ts`: `ownedStyleLineVariants()` keeps only owned variants of a style line.
- `client/src/cosmetics/wardrobePanel.ts`: the trail/aura list skips style lines with no owned variant, the colour picker shows owned variants only, and a line with one owned colour acts as a single row (no picker). Locked rows and tiles are gone from the Wardrobe; buying stays in the Shop tab. Nameplate and chat bubble already listed owned items only.
- `client/src/cosmetics/wardrobeStyleLines.test.ts`: covers the owned filter.

### Server

- _(none in this change set)_

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
