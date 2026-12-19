# Public patch notes — developers (`UNRELEASED`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

_(Draft — not published.)_

- Cosmetics are now **Looks**: data in `client/src/cosmetics/shaperPrefabs.ts` (aura/trail) and `cosmeticLooks.ts` (nameplate, bubble, usable), drawn from procedural glyphs (`procGlyphs.ts`). Add a design by adding a Look plus a row in `server/src/shaperCatalog.ts`; `shaperParity.test.ts` checks both sides. Review designs at `/shaperLab.html?view=auras|trails|usables|labels` on the dev server.
- `PointsMaterial.size` under an orthographic camera is in pixels; use `makePointsWorldSized` for world-unit particles.
- The Shaper room layout lives in `server/src/shaperAtelier.ts`; the welcome payload's `cosmeticGallery.atelier` drives the client furniture, Hexley and the Vendor Menu (`client/src/cosmetics/shaperVendorPanel.ts`).
- `COSMETIC_DEV_PRICE_NIM=0.001` (server env, ignored when `NODE_ENV=production`) makes every shop item cost that much for real-wallet checkout testing; the catalog keeps the real prices.
- `POST /api/cosmetics/unlock-intent` now also returns `phonePay { requestLink, spaUrl, payDeepLink }`. The checkout QR encodes `requestLink`, a standard `nimiq:` payment link (amount in NIM, the intent memo as `message`), because Nimiq Pay's scanner only reads payment links. New public `GET /api/cosmetics/unlock-intent/:intentId/pay` returns what the phone page pays (recipient, memo, amount, masked payer, status) for intents this server created. The phone page lives at `/pay/shaper/:intentId`.
- Payment Intent service: feature handlers can set `anySender: true` to accept a payment from any wallet (memo still has to match). Only `nspace.cosmetic.unlock` uses it. Redeploy the payment-intent service for phone QR payments from other wallets to verify.
- Payment Intent service: the auto-check no longer fails an intent when it finds another intent's payment to the same address (same-price purchases close together). Redeploy the payment-intent service.
- Payment Intent service: optional `PAYMENT_INTENT_COSMETIC_RECIPIENT_ADDRESS` sends Cosmetic Unlock payments to The Shaper's own wallet; everything else still pays `PAYMENT_INTENT_RECIPIENT_ADDRESS`. Put it in the root `.env` or `server/.env` on the server and restart the payment-intent service.
- **Client floor (all rooms):** walkable floor tiles are plain records (`WalkableFloorTile`), not a hidden `THREE.Mesh` with its own `MeshStandardMaterial` per tile. Floor batches share one solid and one portal material, and are disposed with `InstancedMesh.dispose()`.
- **Spatial rooms (Pixel):** the unified floor batch keeps spare capacity and is patched in place (swap-remove for tiles that leave, append for tiles that enter, recolor for paints) instead of being rebuilt on every chunk crossing. Floor tiles exist only for mesh-resident chunks; server chunk loads and paints outside them stay as data until the chunk enters.
- **Pixel minimap:** [client/src/ui/pixelMinimap.ts](../../../../client/src/ui/pixelMinimap.ts) (2D canvas; `/pixels.png` polled every 30 s with a conditional request, plus live `baseFloorColorDelta.add`). New `Game.getGroundViewFootprint()`.
- **Server:** `getPixelBoardPngCached()` throttles re-encodes (`PIXEL_BOARD_PNG_MIN_RENDER_INTERVAL_MS`).
