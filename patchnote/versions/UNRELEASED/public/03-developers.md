# Public patch notes — developers (`UNRELEASED`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

_(Draft — not published.)_

- [NEW] Shop price pipeline: USD price by Rarity → dev price → daily deal (`withShopPricing` in `cosmeticStore.ts`). Rate comes from `nimUsdRate.ts` (sync read of a background-refreshed cache). USD → NIM rounds to two significant figures.
- [NEW] Admin API: `GET/PUT /api/admin/cosmetics/pricing` (`{ enabled, usdByRarity }`), `POST /api/admin/cosmetics/pricing/refresh-rate`.
- [FIX] Admin menu label no longer clips descenders.
- [NEW] `setPaymentIntentObserver` in `paymentIntentClient.ts`: one observer sees every intent response, create failure and failed call. Used by `paymentMonitor.ts`.
- [NEW] Features that deliver something after payment register with `registerPaymentFulfilment(featureKind, retry)` and report with `reportPaymentFulfilment(intentId, ok, reason)`; label intents with `notePaymentIntentLabel`.
