# Public patch notes — operators (`0.11.0`)

**Audience:** self-hosters, deployers, infra — Docker, env vars, migrations, breaking ops changes.  
**Depth:** concrete steps, new/removed variables, compose profiles, backup/restart expectations.

---

- [OPS] **The Shaper is opt-in.** Set `SHAPER_ENABLED=1` on the game server to open the room (the Shop must also be open).
- [OPS] **Catalog seeding.** The 46 Shaper Catalog Entries are created at boot. In production they start as **Draft**: review and publish them in `/admin/cosmetics`. `SHAPER_CATALOG_SEED=publish` publishes on boot; `off` skips seeding. Existing rows are never overwritten. A retired item (Royal Scroll) is archived if it was published.
- [OPS] **Redeploy the payment-intent service.** It now accepts phone payments from any wallet for cosmetics and no longer fails a purchase when another purchase of the same price lands first.
- [OPS] **The Shaper's wallet.** Set `PAYMENT_INTENT_COSMETIC_RECIPIENT_ADDRESS` (root `.env` or `server/.env`) to send cosmetic payments to their own wallet, then restart the payment-intent service. Its log should say `nspace.cosmetic.unlock pays to its own recipient`. Unset, cosmetics pay `PAYMENT_INTENT_RECIPIENT_ADDRESS` as before.
- [OPS] The Daily Deal needs no config; it only appears once at least one Shaper item is published.
- [PERF] `GET /pixels.png` re-encodes at most once every 10 s after paints instead of on the first request after every paint (which blocked the server for ~100 ms). The image can lag paints by up to 10 s.
- [SEC] **Dependencies:** about 390 unused packages removed from the root `package.json` (they shipped in the production image), and vite (dev-server RCE with `host: true`), ws, express and dev tooling bumped within their majors. `npm audit` goes from 66 advisories to 4, all in test-only packages. Rebuild images with `npm ci`.
