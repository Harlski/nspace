# Public patch notes — developers (`0.11.0`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- **Cosmetics are data (Looks).** Aura and trail Looks live in `client/src/cosmetics/shaperPrefabs.ts`, nameplate, bubble and usable Looks in `cosmeticLooks.ts`, drawn from procedural glyphs (`procGlyphs.ts`). Add an item with a Look plus a row in `server/src/shaperCatalog.ts`; `shaperParity.test.ts` keeps both sides in sync. Retire items via `SHAPER_RETIRED_SKUS`.
- **The Shaper room** is defined in `server/src/shaperAtelier.ts` (45x35); the welcome payload's `cosmeticGallery.atelier` drives the furniture, Hexley and the Vendor Menu (`shaperVendorPanel.ts`).
- **Pricing:** shop entries can carry `listPriceLuna` and `dealPct` (today's Daily Deal). The server quotes and binds the discounted price (`withShopPricing` in `cosmeticStore.ts`), so clients just display what they get.
- **Cosmetic Unlock:** `POST /api/cosmetics/unlock-intent` also returns `phonePay { requestLink, spaUrl, payDeepLink }`; the QR encodes `requestLink`, a standard `nimiq:` payment link with the intent memo as `message`. New public `GET /api/cosmetics/unlock-intent/:intentId/pay`. Failures come back as `payment_failed` / `payment_expired`.
- **Payment Intent service:** feature handlers can set `anySender: true` (only `nspace.cosmetic.unlock` does); per-feature recipients via `PAYMENT_INTENT_COSMETIC_RECIPIENT_ADDRESS`.
- **Rendering:** `PointsMaterial.size` is in pixels under the orthographic camera; use `makePointsWorldSized`. Effects that should surround the player draw at `AROUND_AVATAR_RENDER_ORDER` against the avatar depth occluder (`attachAvatarDepthOccluder`).
- **Floor (all rooms):** walkable floor tiles are plain `WalkableFloorTile` records; in spatial rooms (Pixel) the floor batch is patched in place instead of rebuilt per chunk crossing, and only mesh-resident chunks get floor.
- **Pixel minimap:** `client/src/ui/pixelMinimap.ts`; new `Game.getGroundViewFootprint()`. Server: `getPixelBoardPngCached()` throttles `/pixels.png` re-encodes.
- `COSMETIC_DEV_PRICE_NIM` (ignored in production) sets every shop price for real-wallet testing.
