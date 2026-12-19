# Reasons — 0.11.0 (patch-notes version)

**Patch-notes version:** `0.11.0` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

The Shaper cosmetics shop (Atelier room, 46 Looks incl. a Christmas set, Daily Deal, checkout with phone pay, payment-intent fixes), Pixel floor streaming performance and minimap, and dependency security cleanup.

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

- `shaperCatalog.ts`: 46 Shaper Catalog Entries (10 auras, 9 trails, 9 nameplates, 8 chat bubbles, 10 usables) with Rarity and launch price (10/25/50/100 NIM). `seedShaperCatalog()` at boot creates missing rows only; operator edits survive.
- `CatalogEntryPublic.rarity` from the Preset.

- The Shaper room is now the **Atelier** (`shaperAtelier.ts`): code-defined 29x23 layout (floor tint, furniture No-Walk, re-applied on welcome like Wilds zones), a mannequin or usable demo for every Shaper Look, and an `atelier` block in the `cosmeticGallery` welcome payload (Hexley NPC, stations, interaction spots). Spawn moves to the entry. New Hub (`chamber`) door at (6,0) into The Shaper, only while The Shaper is reachable; the Atelier entry arch is a door back to the Hub. The vendor NPC is Hexley (hexagon portrait in `client/public/assets/shaper/vendor-face.png`).

### Client (Atelier)

- `shaperAtelierScene.ts` draws the furniture (counter, back shelf, Fitting Mirror, featured pedestal with its mannequin on top, entry arch). Stations have no signs; they are told apart by floor tint. `shaperAtelierMarkers.ts` adds a stand-here marker at every try-on spot, Hexley's counter and the mirror, so the marker is the trigger. Markers are hexagon tiles that lift and glow when you stand on one. Hexley now stands in front of his counter. The try-on bar is restyled as a vendor-menu card (item picture, name, slot, Try on, gold Details & buy). Every mannequin, try-on spot and interaction sits on a tile centre and only the tile you stand on triggers (radius 0.6), so you are always on the hex that lights up. Player-facing text calls the room The Shaper, never the Atelier.. Game adds Hexley (avatar wearing Shaper Looks, greets you when you walk up) and Atelier interaction prompts on the existing try-on bar, plus "Details & buy" next to any mannequin.
- `shaperVendorPanel.ts`: Hexley's Vendor Menu (Featured / Auras / Trails / Nameplates / Bubbles / Usables / Earned) with Try on, Buy (Cosmetic Unlock checkout) and Equip.
- Dev-only `window.__nspaceDev` (`joinRoom`, `moveTo`, `openShaper`) for headless playtests; stripped from production builds.
- **Pixel floor performance** ([client/src/game/Game.ts](../../../client/src/game/Game.ts)). Measured with the real `Game` (WebGL mocked), Pixel, ~31k painted tiles, camera walked across ~18 chunk crossings: **~750–1030 ms → ~140 ms**; 100 paints outside the view **~95 ms → ~1 ms**. Causes found:
  - Every live floor tile allocated a hidden `THREE.Mesh` + `MeshStandardMaterial` used only as a data holder (~40% of chunk-crossing time). Now a plain `WalkableFloorTile` record.
  - In spatial rooms the single floor `InstancedMesh` was disposed and rebuilt from every live tile on every chunk crossing and on every paint whose tile was not already in the batch (any paint outside the view). Now patched in place with spare capacity (`patchWalkableFloorSolidBatch`); full rebuild only on overflow, portal tiles, or quad-size changes.
  - Server chunk loads (`baseFloorColorDelta.loadChunks`, which include an off-screen padding ring) and off-screen paints created floor tiles for non-resident chunks, which the next residency pass deleted again: two rebuilds per crossing. `syncWalkableFloorChunkKeys` / `syncWalkableFloorTiles` now only touch resident chunks.
  - Each rebuild created a new floor material and disposed the old one, which frees the compiled shader program when nothing else uses it, so the next frame recompiled. Floor materials are now shared and kept.
  - Rebuilt batches only disposed the material, not `InstancedMesh` instance buffers; now `mesh.dispose()`.
  - Test: [client/src/game/pixelFloorBatch.game.test.ts](../../../client/src/game/pixelFloorBatch.game.test.ts).
- **Pixel minimap** ([client/src/ui/pixelMinimap.ts](../../../client/src/ui/pixelMinimap.ts), [client/src/main.ts](../../../client/src/main.ts), [client/src/style.css](../../../client/src/style.css)): whole board from `/pixels.png` (30 s conditional poll while visible, seeded with the implicit checkerboard), live paints from `baseFloorColorDelta.add` (`remove` there means a chunk left view, so it is ignored), camera footprint via `Game.getGroundViewFootprint()`, click to toggle a 125-tile zoom, **Map** to collapse; both choices kept in `localStorage`. Hidden outside Pixel and in stream cinema.

### Server

- [server/src/pixelBoardImage.ts](../../../server/src/pixelBoardImage.ts): `/pixels.png` re-encode (1000×1000 `pngjs`, ~108 ms synchronous) throttled to once per 10 s after changes; stale image (and its ETag) served in between. Test: [server/test/pixelBoardImage.test.ts](../../../server/test/pixelBoardImage.test.ts).

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- New optional env `SHAPER_CATALOG_SEED` = `publish` | `draft` | `off`. Default **draft in production** (operators publish from `/admin/cosmetics`), publish elsewhere.

### Cosmetic Unlock payments
- Every Cosmetic Unlock intent is now recorded (`cosmetic_unlock_intents`) with its wallet, sku and quoted amount, and confirmation only grants that binding. Before, `/api/cosmetics/unlock-sync` trusted the sku in the request, so one paid intent could unlock any same-priced item (or several). Unknown intents, other payers and other skus are refused; the amount is checked against the quote, not today's price, and the idempotency key includes the amount so a price change never hands back a stale intent.
- The server watches pending intents in the background (`watchCosmeticUnlockIntent`, resumed on boot) and grants on confirmation, so a purchase lands even if the checkout is closed, the page reloads or the chain is slow. Whichever path grants first sends `cosmeticUnlockGranted` over WS and records Paid In Style once.
- Client: `shaperCheckout.ts` is the checkout screen (review → wallet → confirming → unlocked, with "Check again" after a slow confirmation). It uses the Reveal design (the item is a silhouette under a spotlight until the payment confirms), and one wide gold action with the way out as a text link underneath. A `cosmeticUnlockGranted` that arrives with no checkout open shows a toast.
- Phone Pay: the checkout's "Pay with Nimiq Pay on your phone" creates the same bound intent and shows a QR with a standard Nimiq payment link, `nimiq:<recipient>?amount=<NIM>&message=<intent memo>` (same shape as `@nimiq/utils` `createNimiqRequestLink` type URI). Nimiq Pay's in-app scanner rejects anything else ("only payment links for NIM and Bitcoin Lightning"), so the first version's `nimiqpay://miniapp?url=…` QR failed there. The payment link's message becomes the transaction's UTF-8 data, which is exactly what the Payment Intent service checks (memo `NSPACE:pi:<id>`, 46 bytes, under the 64-byte limit). The computer keeps watching the intent until it expires and plays the reveal; "Pay on this computer instead" pays the same intent with the local wallet. The phone page `/pay/shaper/:intent` (`shaperPhonePay.ts`, opened by `phonePay.payDeepLink` from outside Pay) still works as a fallback but is no longer what the QR encodes. Hidden when already inside Nimiq Pay.
- Any wallet can pay a Cosmetic Unlock: the Payment Intent service has a per-feature `anySender` flag, on only for `nspace.cosmetic.unlock`, which skips its sender == payerWallet check. The intent memo is unique per intent so it alone ties a payment to one intent, and the game server still grants to the wallet that opened checkout, so paying for someone else just gifts it. Other features (Unlock Pad, billboard slots) keep the strict sender check.
- Payment Intent auto-check no longer fails an intent because it saw another intent's payment. Its recipient scan treated "this tx already confirmed a different intent" as a hard failure, so two same-price cosmetic buys a few minutes apart killed the second intent before its own payment arrived (the payment then could never confirm). The scan now skips transactions bound to other intents, and an explicit verify with someone else's hash still fails. The scan also looks back 400 transactions instead of 160: the recipient doubles as the payout hot wallet (an outgoing send every ~10 s), so 160 covered only about 25 minutes of a 30-minute intent.
- Game server: a failed Cosmetic Unlock now reports `payment_failed` / `payment_expired` to the client instead of the service's free-text reason, so the checkout stops and says so instead of spinning until its timeout.
- `COSMETIC_DEV_PRICE_NIM` dev price override (see developer notes).
- The Shaper has its own wallet: `PAYMENT_INTENT_COSMETIC_RECIPIENT_ADDRESS` (optional) overrides the recipient for `nspace.cosmetic.unlock` intents only. Each intent stores its recipient, so verification and the recipient scan follow it with no other change, and existing intents keep paying the old address until they expire. Keeping shop income off the payout hot wallet also keeps that address's history short (no payouts), so the scan window covers far more than one intent TTL.
- Try-on fix: trying on a Chat Bubble said "Hello!" in the previously equipped bubble. The greeting was drawn before the try-on was applied to the avatar (the bubble reads its style from the avatar), so it now runs after the refresh. Covers both the mannequin try-on bar and Hexley's menu.
- Usables (Deployables) are centred on the player like the Wilds level-up: the server ignores the client's x/z on `deployCosmetic` and uses the player's own snapped tile from its pose (so the walkable and range checks always pass for that tile), and the Action Wheel fires the deploy immediately instead of arming a tile pick. The unreachable tile-tap branch in main.ts is gone. DEV-only `__nspaceDev.useItem(sku)` triggers the same message for testing.
- Usables now surround the player instead of drawing behind the identicon. Their particles are batched (one Points / InstancedMesh per effect), so per-object sorting can't split front from back; instead every avatar has a depth-only occluder sprite (child of the identicon, `attachAvatarDepthOccluder`, alphaTest so only the hexagon counts) drawn just after identicons, and effects draw after that with depth test on. Effect pixels in front of the player draw over the identicon, pixels behind are hidden by it. The occluder only writes depth while a usable is live and the avatar isn't faded, so nothing else changes the rest of the time; name labels and chat bubbles ignore depth and are unaffected.
- Auras use the same depth occluder: orbit sparks, rise/fall columns and the beam draw at `AROUND_AVATAR_RENDER_ORDER` with depth test on, and the occluder writes depth while any aura is in the scene (`auraEffectsActive`, cached 250 ms). Floor rings and sigils stay at the floor order.
- 15 more Shaper items, 3 per category: auras Tidecaller / Starfall / Encore, trails Starlight Steps / Bubble Wake / Hexwalk, nameplates Sakura / Cosmos / Tidal (new petal/star/drop ornaments), bubbles Blueprint / Sunset / Glacier (new grid/sun/frost decos), usables Snow Flurry / Sky Lanterns / Sparkler Fountain (new rigs in `deployableFx.ts`). The atelier stations were re-gridded to fit them (trail runway is two rows of four lanes).
- Royal Scroll removed: it read as a generic parchment and didn't match the rest of the set. Its row, look, deco and CSS are gone; `SHAPER_RETIRED_SKUS` makes the catalog seed archive the entry where it was already published, so existing owners keep their entitlement row but it no longer sells.
- Christmas set, one per Slot: aura Yuletide (`sigilWreath` + red ring sigil, red and green `bulb` orbits turning opposite ways, falling snow), trail Merry Steps (`bulb` decals in a red/green/gold palette), nameplate Holly (`holly` ornament with red berries painted over it, since glyphs take one tint), bubble Fairy Lights (`lights` deco: a light string along the top edge, clear of the text), usable Christmas Lights (`xmaslights` rig: 40 bulbs on a cone spiral light bottom to top, chase-twinkle, star on top). The rig writes colours through `THREE.Color` (sRGB to linear); the raw-hex `setRgb` used by older rigs washes saturated reds and greens out to pastel. Stations widened for the extra spots: trail runway has a 5th lane, the nameplate second row is staggered (5 spots), bubbles 4+4, usables a 4x3 grid.
- Shaper Daily Deal: `cosmeticStore.dailyShaperDealSku(dayKey)` picks one Published, priced Shaper entry per UTC day with the existing FNV-based `selectDailyFeatured` (seeded `deal:<day>`, so it is independent of the 5-item featured shelf). `withShopPricing` applies the dev price and then 50% off, and is used by both `listPublishedShop` (adds `listPriceLuna` + `dealPct` to the wire) and `validateUnlockIntent`, so the quote, the bound intent amount and the displayed price can't disagree. The deal leads `listDailyFeaturedShop`. The pedestal mannequin comes from `dailyShaperDealFeatured()`, passed in by rooms.ts on welcome (cosmeticGallery can't import cosmeticStore: that closes an import cycle through roomLayouts). It refreshes on the next room join after midnight. Prices show as the old price struck through, then the new price, with no percent text (the pedestal label strikes with U+0336, since canvas labels have no strikethrough).
- Atelier is 45x35 tiles (was 29x23) with every station re-spaced. The client used to zoom to the room's maximum on every join, which for a bigger room only shrinks everything; The Shaper now starts at `SHAPER_ENTRY_ZOOM_FRUSTUM` (16) and can still zoom out to the full room. Removed the in-room "THE SHAPER" shelf sign and the "Welcome to The Shaper" arch sign (the Hub door sign stays).

### Dependencies (security)

- Root `package.json`: removed ~390 `dependencies` entries added in 0.6.8 (a flattened copy of node_modules: web3, ethers@4, axios@0.21, elliptic, ethereumjs-*, ...). Nothing imported them; every used package is declared in its workspace. They shipped in the production image via `npm ci`.
- Bumped within majors: vite 6.4.6 (dev-server RCE with `host: true`), ws 8.23.4, express 4.22.3 (qs / body-parser / proxy-addr), follow-redirects, dev tooling (concurrently / shell-quote, cross-spawn, semver, source-map-js, pbkdf2).
- `npm audit`: 66 advisories to 4, all test-only (happy-dom, vitest, @vitest/mocker, tinypool), needing major bumps.

