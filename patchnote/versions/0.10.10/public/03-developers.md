# Public patch notes — developers (`0.10.10`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- [NEW] Analytics 2.0 at `/analytics/v2` (analytics wallets only), backed by `GET /api/analytics/v2/stats?from=YYYY-MM-DD&to=YYYY-MM-DD` on the game server, which proxies sidecar `GET /v1/stats` (same params, max 400 days).
- Sidecar `statsV2.ts`: one cached summary per event-log day-file (keyed by size and mtime; today's file re-read at most every 30 s), merged per request with a range cache. Returns totals with previous-period comparison, daily points, a weekday × hour heatmap, top rooms, top 100 players and next-day / 7-day retention.
- [PERF] Overview snapshots: `forEachEventWithLookbackIndex` skips day-files that cannot affect the window and uses a per-file index of session-start addresses for first-time detection; identicons move to a top-level `identicons` map that clients hydrate (`hydrateIdenticons`).
