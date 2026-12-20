# Public patch notes — developers (`0.11.3`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- `GET /api/me/stats` (JWT): the signed-in player's earnings, Level, daily allowance, streak, achievements and activity counters. Cached per wallet for 30 s; built from existing stores, nothing new is written per player.
- Payout service: `GET /v1/wallet/earnings?wallet=` (bearer) returns lifetime total, per-source totals, 30 daily buckets, the last 5 sends (bulk jobs merged by tx), and the wallet's queued rewards, all from memory.
- `GET /api/admin/player/stats?q=` (system admin): `/api/me/stats` payload for any player, same 30 s cache. `playerStatsPage.ts` exports `playerStatsCss()` and `playerStatsSharedScript()` (section renderers `psHeroHtml`, `psEarningsHtml`, `psActivityHtml`, `psAchievementsAndPayoutsHtml`) so `/stats` and `/admin/user/:profile` share one layout.
- Analytics Service `GET /v1/player-lifespan?address=` (proxied as `GET /api/admin/player/lifespan?q=`, system admin) and `lifespan` / `players[].shortStay` on `GET /v1/stats`: all-time per-wallet totals from the cached day summaries; short stay = one day signed in, under 15 min active, not back for 3+ days.
- Main-site nav page id `payouts` is now `stats`. The unused client `payouts.html` / `pendingPayoutsStandalone.ts` entry is removed.
