# Reasons — UNRELEASED (patch-notes version)

**Patch-notes version:** `UNRELEASED` (working bucket). Before merging to `main`, run `npm run prepare-merge` so this folder is frozen under a semver that matches [package.json](../../../package.json) (see [patchnote/README.md](../../README.md)).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

`/admin/cosmetics` redesigned around bulk publishing (one click publishes every Shaper draft), and the Shaper pedestal shows the deal price as its own tag above the head instead of squeezed into the name label.

---

## By area

### Repo / docs

- _(none yet)_

### Client

- [CHANGE] Shaper pedestal: the Daily Deal price is its own tag above the mannequin's head ("DEAL", the old price with a drawn strikethrough, the deal price in gold), kept at a constant on-screen size and placed above a chat-bubble preview when the deal is a bubble. The name label under the identicon now shows just the item name; before, the name and both prices shared it and long names cut the price off. `Game.makeGalleryPriceTag` / `layoutGalleryPriceTag`, wire field `CosmeticGalleryShowcaseWire.price`.

### Server

- [CHANGE] `/admin/cosmetics` rebuilt (`adminCosmeticsPage.ts`): every catalog entry as a card (name, slot, rarity colour, description, what the shop charges, status) grouped by collection, The Shaper first; status chips with counts, collection / slot / rarity filters and search; checkboxes with a sticky bulk bar (select all shown, publish selected drafts, archive selected published); a banner with "Publish all N" whenever Shaper drafts exist; editing in a side drawer (fields, publish, archive, grant, changelog); create-draft folded away. Bulk actions and archive ask for confirmation.
- [CHANGE] Removed the page's WebGL preview, camera buttons and Kenney particle library: the script behind them (`/assets/admin-cosmetic-preview.js`) was a placeholder that never rendered anything. The page now points to The Shaper, where every Shaper item is on a mannequin (drafts included) and can be tried on.
- [NEW] `POST /api/admin/cosmetics/catalog/bulk` `{ action: "publish" | "archive", skus }` (system admin, up to 500): same rules as the single routes; wrong-status SKUs come back in `skipped` instead of failing the batch.
- [CHANGE] `shaperAtelier.ts`: the pedestal showcase sends `price: { was, now }` instead of baking the prices into `label` (U+0336 strikethrough removed).
- [FIX] `test/shaperCatalog.test.ts`: opts The Shaper in with its own settings file. 0.11.2 made Shaper checkout require The Shaper to be open, and this test's Daily Deal checkout had been failing since.

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
