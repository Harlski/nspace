# Public patch notes — operators (`0.18.4`)

**Audience:** self-hosters, deployers, infra — Docker, env vars, migrations, breaking ops changes.  
**Depth:** concrete steps, new/removed variables, compose profiles, backup/restart expectations.

---

## Games in a post on X

- No new environment variable and no new switch. `/play/<game>` is there for every game that guests can play: **Guests**, the **Experience Hall** and the game are on for everyone. For Big Bounce it is **Guests** and its own switch in Admin → Community → Games. Otherwise it leads to the front page.
- Both `vercel.json` files have a new rewrite, `/play/:path*`, and a `Content-Security-Policy` header with `frame-ancestors` for `/play.html`. Another static host needs the same, and no `X-Frame-Options` on that page.
- Switching a game off does not stop posts that are already out, because X keeps what it has read and the page is a plain file.
- X does not document this any more and can change it at any time.
