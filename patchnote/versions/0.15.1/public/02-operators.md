# Public patch notes — operators (`0.15.1`)

**Audience:** self-hosters, deployers, infra — Docker, env vars, migrations, breaking ops changes.  
**Depth:** concrete steps, new/removed variables, compose profiles, backup/restart expectations.

---

- The Terms/Privacy version changes, so every wallet has to accept again at its next sign-in. Sessions that are already signed in are not interrupted.
- The texts name the operator as a sole trader with an ABN. If a company takes over later, announce it at least 14 days before, then change the operator in both texts and the docs version.
- If you host your own copy, replace the operator, contact address and state in `client/src/termsPrivacy/content/` with your own.
- No new environment variables or migrations.
