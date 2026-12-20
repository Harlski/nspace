# Public patch notes — operators (`UNRELEASED`)

**Audience:** self-hosters, deployers, infra — Docker, env vars, migrations, breaking ops changes.  
**Depth:** concrete steps, new/removed variables, compose profiles, backup/restart expectations.

---

_(Draft — not published.)_

- [NEW] **The Shaper: Off / Admin only / On** in **`/admin/settings`**, live, no restart. **Admin only**: system admins can enter (room code `SPACER`, or Wardrobe → Shop) and buy, even with the Shop closed, while players see it as closed and can't buy Shaper items. Switching to Off or Admin only sends anyone no longer allowed back out of the room. Until saved once, `SHAPER_ENABLED` is the default (`1`, `admin`, or off).
- [NEW] **`scripts/check-deploy.sh`**: run on the server from the repo root to see what's missing or misconfigured (containers, env as the app sees it, payment-intent, Shop, The Shaper mode, Shaper items, USD pricing, payment monitor, Telegram). Read-only; `--send-test` also sends a test payment alert.

- _Deploy / config deltas vs previous patch-notes version._
