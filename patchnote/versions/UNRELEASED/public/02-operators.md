# Public patch notes — operators (`UNRELEASED`)

**Audience:** self-hosters, deployers, infra — Docker, env vars, migrations, breaking ops changes.  
**Depth:** concrete steps, new/removed variables, compose profiles, backup/restart expectations.

---

_(Draft — not published.)_

- [NEW] **USD pricing for the shop** (on by default). After deploy, Shaper items with a rarity are priced in USD and charged in NIM at the live rate. Manage it at **`/admin/pricing`** (system admin, works on a phone): on/off switch, USD per rarity, current rate, and a refresh button.
- [OPS] The game server fetches NIM/USD from CoinGecko every 10 minutes. Optional env: `COINGECKO_API_KEY` (Pro) or `COINGECKO_DEMO_API_KEY`, `COINGECKO_COIN_ID` (default `nimiq-2`), `NIM_USD_RATE_REFRESH_MS` (default 600000). `NIM_USD_RATE_OVERRIDE` pins a fixed rate (testing, or if CoinGecko is down for long). The last rate is stored, so a restart or a CoinGecko outage keeps the previous price.
- [CHANGE] `COSMETIC_DEV_PRICE_NIM` (dev only) still overrides every price, USD pricing included.
