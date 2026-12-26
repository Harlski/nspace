# Split hosting and live deployment (today)

This document describes how **Nimiq Space** is structured for production-style hosting: static SPA, API/WebSocket backend, Docker, and persistence. For backlog ideas (extra-floor launch flags, richer replay APIs, CORS allowlists), see [brainstorm/live-service-future.md](brainstorm/live-service-future.md).

## Architecture

- **SPA (e.g. Vercel):** Build shared `@nspace/i18n` then the `client` workspace. Repo-root [`vercel.json`](../vercel.json) runs `npm run build --prefix packages/i18n && npm run build --prefix client` with `outputDirectory: client/dist` and rewrites `/api/*`, `/nim-chart-api/*`, and selected server HTML routes to the production API host (`https://api.nimiq.space/...` in this repo’s config). **Admin pages** use **`/admin`** plus **`/admin/:path*`** (covers `/admin/chat`, `/admin/rooms`, and any future admin HTML without listing each path). Other server HTML: `/analytics`, `/stats` (plus legacy `/payouts`), `/advertise`, `/advertise/how-it-works`, `/advertise/uploads/*`, `/pixels.png`, … **`/patchnotes`** (and `/patchnotes/`), **`/join/:slug`**, and **`/auth/qr/:ticket`** (QR Pay login phone landing) rewrite to **`/index.html`** so the static host does not 404 on those client-only routes. Player and admin JSON APIs (e.g. **`/api/feedback/*`**, **`/api/admin/chat`**) are covered by **`/api/:path*`** — only server-served HTML pages and static campaign uploads need explicit rewrites besides that catch-all. Keep [`vercel.json`](../vercel.json) and [`client/vercel.json`](../client/vercel.json) in sync; run **`npm run check-vercel-rewrites`** before merge to catch missing rewrites. If Vercel **Root Directory** is `client`, use [`client/vercel.json`](../client/vercel.json) instead and avoid conflicting dashboard overrides.
- **Backend:** Node `server` behind TLS (Caddy/Nginx). [`docker-compose.yml`](../docker-compose.yml) builds the app image from the repo root, publishes `nspace` on `127.0.0.1:3001`, runs **`payout`** (outgoing NIM sidecar) on `127.0.0.1:3091` by default, runs **`analytics`** (Event Log scans) on `127.0.0.1:3092` by default, and runs optional **`nim-chart`** on `127.0.0.1:3080` for price chart data (see [deploy-github-docker.md](deploy-github-docker.md)).
- **Payment intents (optional):** Compose service `payment-intent` (profile **`payment`**) builds [`payment-intent-service`](../payment-intent-service/) as its own image, listens on `127.0.0.1:3090`, and persists SQLite under host `./data/payment-intent/`. Details: [docker-deployment.md](docker-deployment.md).
- **Payouts (default):** Compose service **`payout`** builds [`payout-service`](../payout-service/) as its own image, listens on `127.0.0.1:3091`, persists the payout queue under host `./data/payout-service/`. The game server enqueues Pay-Intents via a durable Outbox and reads balance/admin data over HTTP (`PAYOUT_SERVICE_URL`, `PAYOUT_SERVICE_API_SECRET`). Signer key `NIM_PAYOUT_PRIVATE_KEY` lives **only** on the payout service. Cutover: [payout-cutover-runbook.md](payout-cutover-runbook.md).
- **Analytics (default):** Compose service **`analytics`** builds [`analytics-service`](../analytics-service/) as its own image, listens on `127.0.0.1:3092`, and mounts host `./data/events` read-only. The game thin-proxies `/api/analytics/overview`, daily-stats scans, and the admin dossier login history (`GET /api/admin/player/activity` to `GET /v1/player-activity`, `GET /api/admin/player/lifespan` to `GET /v1/player-lifespan`) (`ANALYTICS_SERVICE_URL`, `ANALYTICS_SERVICE_API_SECRET`). The game does **not** wait on this container to start. See [adr/0016-analytics-service-sidecar.md](adr/0016-analytics-service-sidecar.md).
- **Admin monitoring:** When `PAYMENT_INTENT_SERVICE_URL` is set on the game server, `GET /api/admin/system/snapshot` probes the payment-intent sidecar. When `PAYOUT_SERVICE_*` is set, it also probes the **payout** sidecar. When `ANALYTICS_SERVICE_URL` is set, it probes the **analytics** sidecar (`GET /health` only). `/admin/system` renders green/yellow/red status, error detail, and host log commands.
- **Data:** Compose mounts host `./data` → `/app/server/data` for `world-state.json`, `signboards.json`, `canvas-claims.json`, JSONL under `events/`, and the Pay-Intent **Outbox** (`payout-outbox/` under the same tree). The on-chain payout queue lives in **`./data/payout-service/`** on the host (see [docker-deployment.md](docker-deployment.md)). Override paths with `WORLD_STATE_DIR` / `EVENT_LOG_DIR` when not using defaults.

## Client ↔ API when origins differ

- **`VITE_API_BASE_URL`** — API origin; **leave empty on Vercel** (`nimiq.space`) so HTTP uses same-origin `/api/*` rewrites (see [`vercel.json`](../vercel.json)). The client forces same-origin on `nimiq.space` even if this env is set; WebSocket still uses `wss://api.nimiq.space` via `resolveWsApiOrigin`. Implemented in [`client/src/net/apiBase.ts`](../client/src/net/apiBase.ts) (`apiUrl()`).
- **`VITE_WS_BASE_URL`** — WebSocket origin override; otherwise derived from the page / API base. See [`client/src/net/ws.ts`](../client/src/net/ws.ts).
- **Build-time chart URL:** Docker build args / Vercel env may set `VITE_NIM_CHART_API_URL` (see compose `args` and deploy docs).

## Keeping open pages up to date

Each client build has an id, made from its content in [`client/vite.buildId.ts`](../client/vite.buildId.ts): the same code gives the same id, and a release that does not change the game page gives no new one. It is written into `index.html` (what is running) and `/version.json` (what is online). [`client/src/clientRefresh/`](../client/src/clientRefresh/) compares the two and reloads when it is safe.

- `/version.json` belongs to the **host of the SPA**, not to the API. It must be served as it is, with `Cache-Control: no-store`: both `vercel.json` files set the header, and Express has a route before the SPA fallback. `npm run check-vercel-rewrites` checks the Vercel side. Another static host needs the same, and should not cache `index.html` without revalidation.
- The ids of two hosts may differ (other `VITE_*` values, or patch notes missing from the Docker image). That is fine: a page only asks its own host.
- Before it reloads, the client fetches the page and looks for the new id in it. Offline, or with an old copy in a cache, it stays. Each tab reloads by itself at most once for each build (`sessionStorage`; if that is blocked, it only offers it).
- **New flow that a reload would spoil** (payment, signing, a form without text fields)? Wrap it in `holdReloadWhile(...)`, or add it to the guard in `main.ts`. Text fields and windows with `role="dialog"` are noticed by themselves.
- **Code loaded on demand:** a failed `import()` is reported by Vite (`vite:preloadError`) and handled the same way. Call `reportMissingChunk()` to learn whether a new release is the reason.
- The dev server has no build id, so all of this is off there.

## Auth and security (as implemented)

- **JWT:** In production, [`server/src/index.ts`](../server/src/index.ts) requires `JWT_SECRET` and rejects the dev placeholder. Development may use `JWT_SECRET=dev-insecure-change-me` with `npm run dev -w server` (see [server/.env.example](../server/.env.example)).
- **CORS:** Express uses `cors({ origin: true, credentials: true })` — permissive. Tightening with an allowlist is still recommended for hardened public deployments (tracked in [brainstorm/live-service-future.md](brainstorm/live-service-future.md)).
- **Admin HTTP:** `/api/admin/*` JSON routes require `requireSystemAdminWallet`. The former unauthenticated `POST /api/admin/random-layout` route was removed.

## Replay and telemetry

- **JSONL** append-only logs under `EVENT_LOG_DIR` (default `server/data/events`).
- **Replay HTTP API** (Bearer JWT): `GET /api/replay/players`, `GET /api/replay/sessions`, `GET /api/replay/session/:sessionId/events` in [`server/src/index.ts`](../server/src/index.ts).
- **Session replay UI** in the client main menu is shown only on localhost; see [process.md](process.md).

## Deploy automation

GitHub Actions workflow [`.github/workflows/deploy-docker.yml`](../.github/workflows/deploy-docker.yml): on push to `main`, SSH to the server; if **`DEPLOY_RESTART_HOOK_SECRET`** is in host `.env`, **`curl`** `POST /api/hooks/pre-deploy-restart` (no **`-f`**); on **HTTP 200**, **`sleep 60`**; on **404** (old image / hook disabled), skip the long wait; then `docker compose stop`, tarball of host `data/` under `backups/`, then `git fetch` + `git reset --hard origin/main`, `docker compose build`, and `docker compose up -d`. Setup: [deploy-github-docker.md](deploy-github-docker.md).

## Extra floor “launch policy”

There is **no** `ALLOW_EXTRA_FLOOR_PLACE` environment flag in server code yet. If product needs to block `placeExtraFloor` in production, implement the gate in `server/src/rooms.ts` and document the env in [process.md](process.md) — design notes live under [brainstorm/live-service-future.md](brainstorm/live-service-future.md).
