# Reasons — 0.11.3 (patch-notes version)

**Patch-notes version:** `0.11.3` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

My Stats (`/stats`) replaces the Payouts page with earnings history, activity and a share card, backed by an in-memory earnings index in the payout service. Admin player profiles reuse that layout with moderation tools and a chat drill-down, and Analytics 2.0 shows how long new players stay.

---

## By area

### Repo / docs

- _(none yet)_

### Client

- `client/src/ui/mainSiteNav.ts`, `analyticsTopbar.ts`: nav entry `payouts` → `stats` (`/stats`, label key `nav.stats`).
- `client/src/ui/mainMenu.ts`, `hud.ts`: Payouts links point to `/stats` ("My Stats").
- Removed the client MPA entry `payouts.html` / `src/pendingPayoutsStandalone.ts` (production served the server page; the static one was never reached). `vite.config.ts` proxies `/stats`.
- `packages/i18n`: `stats.title`, `nav.stats` in all locales.

### Server

- `server/src/playerStatsPage.ts` (`GET /stats`) replaces `pendingPayoutsPublicPage.ts`. Loads once and refreshes only when the tab becomes visible again after 60 s away. The old page polled `/api/nim/payouts` every 15 s, and each signed-in poll made the payout service re-read up to 250k lines of the global sent log. "Since your last visit" baselines live in the viewer's `localStorage` (rolled forward when older than 6 h). The share card is drawn client-side on a canvas.
- `server/src/playerStats.ts` + `GET /api/me/stats`: combines `getPlayerActivitySnapshot` (new in `achievementStore.ts`; one query each on counters / completions / seen), login streak, `peekDailyEarnRemaining`, `getMazeBestMsForWallet` (new), owned rooms, identicon, and the payout service's wallet earnings. 30 s per-wallet cache (max 2,000 wallets) with in-flight dedupe.
- `payoutServiceClient.ts`: `fetchWalletEarningsFromService`.
- `adminUserPage.ts` rewritten on the shared stats layout: admin strip with player search, hero with presence and sanction pills, moderation rows with inline confirm forms (replacing `prompt`/`confirm`), shared stats sections (admin wording, held-by-restriction count, no last-visit deltas or share card), chat drill-down (client-side search/room/filtered filters over `/api/admin/chat?wallet=`; detail from `/api/admin/chat/message` plus room context from `/api/admin/chat?roomId=&from=&to=`), login history (same analytics data, restyled), identity and owned rooms. Admin-only cards use `--ps-admin` violet borders and an "Admin" tag. No new moderation endpoints; actions still go through `POST /api/admin/moderation`.
- `GET /api/admin/player/stats?q=` (`requireSystemAdminWallet`) → `getPlayerStats`.
- `GET /api/admin/player/lifespan?q=` (`requireSystemAdminWallet`) → `analyticsServiceClient.fetchPlayerLifespan`. Admin profile shows the all-time lifespan strip above login history; `/analytics/v2` adds the "How long new players stay" panel and a short-stay column. Not on the community card.
- `playerStatsPage.ts` split into exported `playerStatsCss()` / `playerStatsSharedScript()` and the `/stats`-only script. Maze source colour changed to cyan so violet stays reserved for admin UI.
- `/payouts`, `/pending-payouts` → 301 `/stats`. `/api/nim/payouts` is unchanged (admin panel and signed-out summary still use it).
- `vercel.json`, `client/vercel.json`: `/stats` rewrite; legacy paths rewrite to `/stats`.

### analytics-service

- `statsV2.ts`: `getPlayerLifespan` + `GET /v1/player-lifespan?address=`, `lifespan` and `players[].shortStay` on `/v1/stats`. Built from the cached per-day summaries, so no extra Event Log reads. Short stay = one day signed in, under 15 min active, not back for 3+ days; the 0–100 score weighs days signed in, active time, whether they did anything besides mining, and time since last visit. `test/statsV2.test.ts` covers it.

### payout-service

- `src/earningsIndex.ts`: per-wallet earnings index (lifetime luna, reward count, first/last sent, per-source totals by tile key, 30 UTC-day buckets, last 5 sends with bulk jobs merged by tx). Streams the sent log once at startup, reading only the bytes present when loading starts; `appendSentHistoryLine` folds every later send in live, so nothing is counted twice.
- `GET /v1/wallet/earnings?wallet=` (`queue.ts` `getWalletEarnings`) adds this wallet's payable pending count/luna and a mining-held count.
- `test/earnings.test.ts`.

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
