# Reasons — UNRELEASED (patch-notes version)

**Patch-notes version:** `UNRELEASED` (working bucket). Before merging to `main`, run `npm run prepare-merge` so this folder is frozen under a semver that matches [package.json](../../../package.json) (see [patchnote/README.md](../../README.md)).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Shop prices can follow the live NIM price: a USD price per Rarity (Common $0.25, Rare $0.50, Epic $0.75, Legendary $1.00), set from a phone-friendly `/admin/pricing` page.

---

## By area

### Repo / docs

- _(none yet)_

### Client

- _(none in this change set)_

### Server

- [NEW] `server/src/nimUsdRate.ts`: NIM/USD rate from CoinGecko `simple/price` (same `COINGECKO_COIN_ID` / `COINGECKO_API_KEY` / `COINGECKO_DEMO_API_KEY` env as nim-chart-service), refreshed every 10 min in the background (`NIM_USD_RATE_REFRESH_MS`, min 60 s); reads never wait on the network. Failed refreshes keep the last rate. `NIM_USD_RATE_OVERRIDE` pins the rate (tests, or a manual fallback).
- [NEW] `cosmeticStore.ts`: USD pricing settings (`cosmetic_meta` key `pricing_usd_v1`: on/off + USD per Rarity, $0.01–$100) and the last fetched rate (`nim_usd_rate_v1`, reloaded at boot). `withShopPricing` now applies USD price → dev price → daily deal, so the shop, the pedestal label and checkout (`validateUnlockIntent`) all charge the same amount. USD → NIM rounds to two significant figures. Only priced shop items with a Rarity follow USD; free items, achievement rewards and presets without a Rarity keep their catalog price; with no rate yet, everything keeps its catalog price. Stored catalog prices are never rewritten.
- [NEW] `GET/PUT /api/admin/cosmetics/pricing`, `POST /api/admin/cosmetics/pricing/refresh-rate` (system admin).
- [NEW] `adminPricingPage.ts` + `/admin/pricing` and a "Pricing" entry in the Admin menu.
- [FIX] `mainSiteNav.ts`: the current-page label in the menu pill clipped letters below the line (g, p, y).
- Checkout already binds each payment to the amount quoted when the intent was made, so a rate change mid-checkout doesn't fail the payment.
- Tests: `server/test/cosmeticUsdPricing.test.ts`.

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- USD pricing is **on by default**: once the first rate loads after deploy, Shaper prices switch from the launch NIM prices to Common $0.25 / Rare $0.50 / Epic $0.75 / Legendary $1.00 in NIM. Turn it off or change tiers at `/admin/pricing`.
- The game server now makes an outbound HTTPS request to CoinGecko every 10 min.
