# Reasons — 0.10.10 (patch-notes version)

**Patch-notes version:** `0.10.10` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Make the admin analytics overview fast on months of logs, and add Analytics 2.0: a faster stats page with a shareable community card.

---

## By area

### Repo / docs

- `docs/process.md`, `analytics-service/.env.example`: document `ANALYTICS_OVERVIEW_CLOSED_WINDOW_TTL_MS`.
- `docs/features-checklist.md`: Analytics 2.0 entry.

### Client

- `client/src/analyticsStandalone.ts`: hydrate identicons from the snapshot's top-level `identicons` map. Why: per-row data-URL identicons made a month's response about 10 MB.

### Server

- `analytics-service/src/eventLogAnalytics.ts`: per-day-file lookback summary (`maxWindowTs`, session-start addresses) cached by size and mtime, `forEachEventWithLookbackIndex`, `warmLookbackIndex`; used by the overview snapshot and daily stats. Closed-window TTL (`analyticsOverviewClosedWindowTtlMs`, default 6 h) and a 64-entry overview cache cap. Identicons collected once into `identicons`. Why: every request rescanned up to 400 days of logs for first-time players, which is slow with eight months of live logs. Output verified identical by hash.
- `analytics-service/src/nimiqIdenticonServer.ts`: memoized identicon renders (max 20,000).
- `analytics-service/src/statsV2.ts` (new): per-day summaries (players, active time with the 5-minute idle cap, sessions, payouts, dead letters, blocks mined, build actions, chats, whispers, designs published, hourly players, peak concurrent players, rooms) and `getStatsV2(from, to)` with range caching. Why: any range is assembled from cached day summaries in milliseconds.
- `analytics-service/src/app.ts`: `GET /v1/stats`; startup warms the lookback index, then the 2.0 summaries.
- `server/src/analyticsServiceClient.ts`: `fetchAnalyticsStatsV2` (adds display names).
- `server/src/index.ts`: `GET /api/analytics/v2/stats` (analytics wallets) and `GET /analytics/v2`.
- `server/src/analyticsV2Page.ts` (new): the 2.0 page — range chips and custom dates, stat tiles with previous-period deltas, charts, heatmap, top rooms, sortable players table, daily table, and a community card (aggregates only) with copy-as-text and 1200×675 PNG export.
- `server/src/analyticsPublicPage.ts`: hydrate identicons from the top-level map.
- `server/src/mainSiteNav.ts`: "Analytics 2.0" nav item.
- Tests: `analytics-service/test/lookbackIndex.test.ts`, `analytics-service/test/statsV2.test.ts`.

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- New optional env `ANALYTICS_OVERVIEW_CLOSED_WINDOW_TTL_MS`. Startup now warms analytics in the background (two full log reads).
