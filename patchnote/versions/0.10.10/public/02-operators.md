# Public patch notes — operators (`0.10.10`)

**Audience:** self-hosters, deployers, infra — Docker, env vars, migrations, breaking ops changes.  
**Depth:** concrete steps, new/removed variables, compose profiles, backup/restart expectations.

---

- [PERF] The analytics sidecar indexes the event log once at startup (logged as `lookback index warm` and `stats 2.0 warm`). Overview requests no longer rescan the whole history, and responses send each identicon once (a month went from about 10 MB to 1.7 MB).
- [OPS] New optional env var `ANALYTICS_OVERVIEW_CLOSED_WINDOW_TTL_MS` (default 6 hours): how long overview results for ranges that ended before today stay cached. Ranges that include today keep the short cache.
- [OPS] After a restart, the sidecar reads the full event log twice in the background. Requests during that window are slower but correct.
- Optional: add `encode zstd gzip` to the Caddy site block to compress analytics responses.
