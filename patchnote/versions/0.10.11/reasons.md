# Reasons — 0.10.11 (patch-notes version)

**Patch-notes version:** `0.10.11` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Forward `/analytics/v2` through Vercel so the Analytics 2.0 page opens on the main site.

---

## By area

### Repo / docs

- _(none in this change set)_

### Client

- _(none in this change set)_

### Server

- _(none in this change set)_

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- `vercel.json`, `client/vercel.json`: rewrite `/analytics/v2` → `https://api.nimiq.space/analytics/v2`. Why: 0.10.10 added the server route but not the rewrite, so the main site returned Vercel's 404. `scripts/check-vercel-rewrites.cjs` flags this and now passes.
