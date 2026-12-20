# Public patch notes — operators (`UNRELEASED`)

**Audience:** self-hosters, deployers, infra — Docker, env vars, migrations, breaking ops changes.  
**Depth:** concrete steps, new/removed variables, compose profiles, backup/restart expectations.

---

_(Draft — not published.)_

- [NEW] **USD pricing for the shop** (on by default). After deploy, Shaper items with a rarity are priced in USD and charged in NIM at the live rate. Manage it at **`/admin/pricing`** (system admin, works on a phone): on/off switch, USD per rarity, current rate, and a refresh button.
- [OPS] The game server fetches NIM/USD from CoinGecko every 10 minutes. Optional env: `COINGECKO_API_KEY` (Pro) or `COINGECKO_DEMO_API_KEY`, `COINGECKO_COIN_ID` (default `nimiq-2`), `NIM_USD_RATE_REFRESH_MS` (default 600000). `NIM_USD_RATE_OVERRIDE` pins a fixed rate (testing, or if CoinGecko is down for long). The last rate is stored, so a restart or a CoinGecko outage keeps the previous price.
- [CHANGE] `COSMETIC_DEV_PRICE_NIM` (dev only) still overrides every price, USD pricing included.
- [NEW] **Payment monitor + Telegram alerts (hypercare).** On whenever the payment-intent service and Telegram are configured. Sends a message for every payment (started, complete, expired unpaid) and an alert the moment anything fails or looks wrong: checkout couldn't start, payment failed, paid but not delivered, paid after the checkout expired, underpaid, payment without its message, unknown checkout, still unresolved after expiry, main confirmation path stuck, confirmed payment not found on chain, payment-intent service / RPC node down or behind, backup down. Recoveries are announced.
- [NEW] **Backup check.** A Nimiq light client in the game server watches the receiving wallets directly on the peer-to-peer network, independent of the payment-intent service and its RPC node. Make sure the game server sees `PAYMENT_INTENT_COSMETIC_RECIPIENT_ADDRESS` (root `.env`) so it watches the Shaper wallet from boot; any other wallet is picked up from the first checkout that uses it. Extra wallets: `PAYMENT_MONITOR_ADDRESSES` (comma-separated).
- [OPS] Env: `PAYMENT_ALERTS_LEVEL=issues` once hypercare ends (only failures and recoveries); `PAYMENT_ALERTS_ENABLED=0` turns payment messages off; `PAYMENT_ALERTS_TELEGRAM_CHAT_ID` sends them to their own chat; `PAYMENT_MONITOR_BACKUP=off` disables the light client. `NIM_NETWORK` is now passed to the `nspace` container (must match payment-intent).
- [OPS] Test it: `POST /api/admin/payments/monitor/test-alert` (system admin) sends a test message; `GET /api/admin/payments/monitor` shows status. About 90 s after boot the monitor posts a "Payment monitor running" summary.
