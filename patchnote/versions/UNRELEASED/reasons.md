# Reasons — UNRELEASED (patch-notes version)

**Patch-notes version:** `UNRELEASED` (working bucket). Before merging to `main`, run `npm run prepare-merge` so this folder is frozen under a semver that matches [package.json](../../../package.json) (see [patchnote/README.md](../../README.md)).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Shop prices can follow the live NIM price: a USD price per Rarity (Common $0.25, Rare $0.50, Epic $0.75, Legendary $1.00), set from a phone-friendly `/admin/pricing` page.

Payment monitoring for hypercare: every Payment Intent is followed from start to finish with Telegram alerts, and a peer-to-peer light client independently checks the receiving wallets as a backup to the main confirmation path.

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
- [NEW] `server/src/paymentMonitor.ts`: follows every Payment Intent (all features) from create to completion. Observes every create / get / check / verify response via a new `setPaymentIntentObserver` hook in `paymentIntentClient.ts`; stores state in `payment_monitor_intents` / `payment_monitor_txs` (campaign SQLite). Sweep (30 s): still pending 5 min after expiry → re-asks the service, then alerts; confirmed but not delivered after 2 min → retries delivery, then alerts; backup saw the payment but main hasn't confirmed after 3 min → nudges `check`, then alerts; main confirmed but backup can't find a matching tx (recipient, amount, memo) after 10 min → alerts (possible false confirmation). Health (60 s): payment-intent `/health`, main RPC node reachable and not >120 blocks behind the network, backup light client in consensus; alert after 2 consecutive failures, recovery message when it clears. Every alert is sent at most once per intent and reason.
- [NEW] `server/src/paymentMonitorChain.ts`: backup = `@nimiq/core` light client in the game server (own worker thread), live transaction listener on watched wallets plus a history catch-up scan every 2 min. Flags: payment for an expired/failed checkout, underpaid, unknown intent memo, payment without its memo that matches an open checkout's amount. History from before the monitor started is a silent baseline.
- [NEW] `server/src/paymentAlerts.ts`: Telegram queue for payment messages (1 msg/s, 3 retries, everything also logged). Levels: `all` (hypercare: started / complete / expired-unpaid for every intent + issues) or `issues`.
- [CHANGE] `cosmeticFulfill.ts`: labels intents with the item name and reports delivered / not delivered (wrong payer, wrong amount, item gone, grant error) to the monitor; the monitor can call `confirmRecordedCosmeticUnlock` to retry delivery.
- [NEW] `GET /api/admin/payments/monitor` (status, active issues, last 25 intents), `POST /api/admin/payments/monitor/test-alert` (system admin).
- Tests: `server/test/paymentMonitor.test.ts`.

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- USD pricing is **on by default**: once the first rate loads after deploy, Shaper prices switch from the launch NIM prices to Common $0.25 / Rare $0.50 / Epic $0.75 / Legendary $1.00 in NIM. Turn it off or change tiers at `/admin/pricing`.
- The game server now makes an outbound HTTPS request to CoinGecko every 10 min.
- `docker-compose.yml`: the `nspace` service now gets `NIM_NETWORK` (same default as payment-intent / payout) for the backup light client.
- The game server now runs a Nimiq light client (~100–150 MB extra memory) and calls the payment RPC node once a minute.
