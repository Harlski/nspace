# Public patch notes — operators (`0.11.3`)

**Audience:** self-hosters, deployers, infra — Docker, env vars, migrations, breaking ops changes.  
**Depth:** concrete steps, new/removed variables, compose profiles, backup/restart expectations.

---

- `/stats` is a new server-rendered page; `/payouts` and `/pending-payouts` now redirect (301) to it. Both `vercel.json` files rewrite all three to the API host.
- [NEW] **Admins:** player profiles (`/admin/user/<name>`) now open on the same stats layout players see, with moderation tools on top: mute, mining restriction with a note, mining challenge, username controls, tutorial reset, and a chat view where you can open any message to see the unfiltered text, who saw it, and the conversation around it.
- [NEW] **Analytics 2.0** has a "How long new players stay" panel (one short visit, one day, up to a week, longer) and a short-stay column in the players table. Player profiles show the same all-time lifespan above login history.
- The payout service builds an in-memory earnings index from `nim-payout-sent.jsonl` at startup (one streamed read; startup logs `earnings index: N sends, M wallets in Xms`). No new env vars or files.
