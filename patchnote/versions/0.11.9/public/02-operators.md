# Public patch notes — operators (`0.11.9`)

**Audience:** self-hosters, deployers, infra — Docker, env vars, migrations, breaking ops changes.  
**Depth:** concrete steps, new/removed variables, compose profiles, backup/restart expectations.

---

- [PERF] **Event loop delay** on `/admin/system` drops sharply under load: in a 40-player hub test the median stall went from ~1.8 s to ~67 ms. No config changes.
- [OPS] **Deploy rebuilds payment-intent:** the GitHub deploy workflow now turns on the `payment` Compose profile whenever `PAYMENT_INTENT_API_SECRET` is set or the sidecar already exists, so `payment-intent` is rebuilt with the stack instead of staying on an old image (e.g. `Unknown featureKind: nspace.cosmetic.unlock`).

- [PERF] **/admin/chat** opens in well under a second on busy servers: chat is indexed in memory from the event log (last 7 days warmed shortly after start; older days on first use, kept up to ~32 days). No new env vars. The console now also shows whispers, text search, conversation context around a line, sender and room activity counts, live updates, and mute with undo.
