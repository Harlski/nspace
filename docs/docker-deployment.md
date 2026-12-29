# Docker Deployment Guide

## Quick Start with Docker Compose

### Prerequisites

- Docker and Docker Compose installed
- A secure JWT secret

### Setup

1. **Create environment file**
   
   ```bash
   # Generate a secure JWT secret
   echo "JWT_SECRET=$(openssl rand -base64 32)" > .env
   
   # Or copy from example and edit
   cp .env.example .env
   # Then edit .env and replace CHANGE_ME_TO_A_SECURE_RANDOM_STRING
   ```

2. **Build and start**
   
   ```bash
   docker compose build
   docker compose up -d
   ```

3. **View logs**
   
   ```bash
   docker compose logs -f
   ```

4. **Stop**
   
   ```bash
   docker compose down
   ```

### Configuration

Edit the `.env` file in the **repository root** (next to `docker-compose.yml`). The compose file also loads optional **`./server/.env`** if present — later keys override earlier ones on duplicates. Use one or both files; do not commit real secrets.

Example root `.env` entries:

```bash
# REQUIRED: Secure JWT secret
JWT_SECRET=<your-secure-random-string>

# Optional: Number of NPCs per room (0-32)
FAKE_PLAYER_COUNT=2

# DO NOT set these in production:
# DEV_AUTH_BYPASS=1
```

### Data Persistence

World state is persisted to `./data/` on your host machine (mapped to `/app/server/data` in container):

- `world-state.json` - Placed blocks, extra floors, spawn positions
- `signboards.json` - Player-created signposts
- `canvas-claims.json` - Canvas room tile claims
- `place-records.json` - Best results and earlier runs in open places of community games
- `events/` - Gameplay event logs

This volume ensures your data survives container restarts.

### Payment intent sidecar (optional)

The **`payment-intent`** service is a **separate** Node container from `nspace` and from the **`payout`** sidecar. It implements a small **payment intent ledger** plus **on-chain verification** for incoming NIM, so future product features (exclusive username, billboard slots, land, teleporters) can share one flow: quote → pay with memo → verify transaction.

- **Enable:** `docker compose --profile payment up -d` (the profile is required; the service is off by default).
- **Build context:** repository root; Dockerfile [`payment-intent-service/Dockerfile`](../payment-intent-service/Dockerfile).
- **Port:** `127.0.0.1:3090` → `3090` in the container.
- **Persistence:** host directory `./data/payment-intent` → `/data` (SQLite file `payment-intents.sqlite` via `PAYMENT_INTENT_SQLITE_PATH`).
- **Required env:** `PAYMENT_INTENT_API_SECRET`, `PAYMENT_INTENT_RECIPIENT_ADDRESS`, and `NIM_NETWORK` (place in root `.env` or `server/.env` like the main app). See [`payment-intent-service/.env.example`](../payment-intent-service/.env.example).

**HTTP API** (all `/v1/*` routes require `Authorization: Bearer <PAYMENT_INTENT_API_SECRET>`):

| Method | Path | Purpose |
|--------|------|--------|
| `GET` | `/health` | Liveness (no auth) |
| `GET` | `/v1/meta/features` | Lists registered `featureKind` strings, and the wallet each one is paid to (`recipients`) |
| `POST` | `/v1/intents` | Create intent: `featureKind`, `payerWallet`, optional `featurePayload`, optional `idempotencyKey` → `{ intent: { intentId, amountLuna, recipient, memo, … } }` |
| `GET` | `/v1/intents/:intentId` | Read status |
| `POST` | `/v1/intents/:intentId/verify` | Body `{ "txHash": "…" }` → `{ ok, intent, chainMessage? }`; checks recipient, sender = payer, value ≥ quoted amount, memo matches, confirmations |

**Extending:** register new `PaymentFeatureHandler` modules (see `payment-intent-service/src/features/`). Built-in kinds include `nspace.test.min` (integration tests), **`nspace.billboard.slot`** (paid Hub billboard campaigns — quote via `BILLBOARD_SLOT_NIM` or `BILLBOARD_SLOT_NIM_LUNA` on the payment-intent service), **`nspace.cosmetic.unlock`** (cosmetic shop — `featurePayload.amountLuna` + `cosmeticSku` from game server at intent create), **`nspace.unlock_pad`** (paid Unlock Pad crossing — `featurePayload.roomId`, `instanceId`, `amountLuna`). **`nspace.land.grant`** (land) and **`nspace.membership`** (`featurePayload.level`, `months`, `amountLuna`) are priced by the game server. After adding a feature kind, rebuild and recreate the `payment-intent` container so `/v1/intents` recognizes it.

**Billboard campaigns (game server):** set `PAYMENT_INTENT_SERVICE_URL` + `PAYMENT_INTENT_API_SECRET` on the game server; optional `BILLBOARD_SLOT_NIM` (default **10**), `BILLBOARD_SLOT_DURATION_DAYS` (default **7**), `CAMPAIGN_STORE_SQLITE_PATH` (default `server/data/campaigns.sqlite`). Players manage campaigns at **`/advertise`**.

**Local dev without Docker:** `npm run dev:payment-intent` from the repo root (set the same env vars first).

**Game server (`nspace` container) wiring:** `docker-compose.yml` passes through `PAYMENT_INTENT_SERVICE_URL` and `PAYMENT_INTENT_API_SECRET` from your `.env`. When you run `docker compose --profile payment up -d`, set e.g. `PAYMENT_INTENT_SERVICE_URL=http://payment-intent:3090` so `/admin/system` can reach the sidecar on the default Docker network.

### Payout sidecar (default)

Outgoing NIM rewards run in a dedicated **`payout`** container (not in the game-server process). It starts **by default** with `docker compose up` — no profile required.

- **Build context:** repository root; Dockerfile [`payout-service/Dockerfile`](../payout-service/Dockerfile).
- **Port:** `127.0.0.1:3091` → `3091` in the container (localhost-bound on the host).
- **Persistence:** host directory `./data/payout-service` → `/data` (`NIM_PAYOUT_DATA_DIR`).
- **Required env:** `PAYOUT_SERVICE_API_SECRET`, `NIM_PAYOUT_PRIVATE_KEY`, and `NIM_NETWORK` (root `.env` or `server/.env`). See [`payout-service/.env.example`](../payout-service/.env.example).
- **Game server wiring:** `PAYOUT_SERVICE_URL=http://payout:3091` (default in compose) and the same `PAYOUT_SERVICE_API_SECRET`. **`NIM_PAYOUT_PRIVATE_KEY` must not be set on `nspace`.**

**HTTP API** (all `/v1/*` routes require `Authorization: Bearer <PAYOUT_SERVICE_API_SECRET>`):

| Method | Path | Purpose |
|--------|------|--------|
| `GET` | `/health` | Liveness (no auth) |
| `POST` | `/v1/pay-intents` | Enqueue Pay-Intent (idempotent by `claimId`; optional `priority: true` for strict high lane) |
| `GET` | `/v1/balance` | Hot-wallet balance |
| `GET` | `/v1/pending/totals` | Pending queue totals (reporting) |
| `GET` | `/v1/pending/summary` | Public pending summary |
| `GET` | `/v1/pending/snapshot` | Pending + history snapshot |
| `POST` | `/v1/manual-bulk-payout` | Admin "Payout in full" for one recipient |
| `POST` | `/v1/flush` | End-of-day flush |

**Local dev without Docker:** `npm run dev:payout` from the repo root (configure `payout-service/.env` first).

**Production cutover** from in-process payouts: [payout-cutover-runbook.md](payout-cutover-runbook.md).

### Analytics sidecar (default)

Event Log scans for `/analytics` overview and the daily-stats aggregate run in a dedicated **`analytics`** container (not in the game-server process). It starts **by default** with `docker compose up`. The game container does **not** `depends_on` it: play continues if analytics is down.

- **Build context:** repository root; Dockerfile [`analytics-service/Dockerfile`](../analytics-service/Dockerfile).
- **Port:** `127.0.0.1:3092` → `3092` in the container (localhost-bound on the host).
- **Event Log:** host `./data/events` → `/data/events` (read-only). The game still **writes** JSONL under `./data/events`.
- **Required env:** `ANALYTICS_SERVICE_API_SECRET` (root `.env` or `server/.env` and `analytics-service/.env`). See [`analytics-service/.env.example`](../analytics-service/.env.example).
- **Game server wiring:** `ANALYTICS_SERVICE_URL=http://analytics:3092` (default in compose) and the same `ANALYTICS_SERVICE_API_SECRET`.

**HTTP API** (`/v1/*` requires `Authorization: Bearer <ANALYTICS_SERVICE_API_SECRET>`):

| Method | Path | Purpose |
|--------|------|--------|
| `GET` | `/health` | Liveness (no auth) |
| `GET` | `/v1/overview` | `/analytics` snapshot (`days`, `sessions`, `payouts`, optional `fromTs`/`toTs`) |
| `GET` | `/v1/daily-stats-aggregate` | Daily-stats aggregate (`dayStartMs`, `dayEndMs`, `lookbackDays`) |

**Local dev without Docker:** `npm run dev` starts the Analytics Service (or `npm run dev:analytics`). Configure `analytics-service/.env` first.

### Production Deployment

**For VPS deployment:**

1. Clone repository to your server
2. Create `.env` with secure values
3. Update `docker-compose.yml` if needed (ports, bind address)
4. Set up nginx/Caddy reverse proxy with SSL (recommended)
5. Run `docker compose up -d`

**Example nginx config:**
```nginx
server {
    listen 80;
    server_name nimiq.space;
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name nimiq.space;
    
    ssl_certificate /path/to/cert.pem;
    ssl_certificate_key /path/to/key.pem;
    
    location / {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

### Troubleshooting

**Container won't start:**
```bash
# Check logs
docker compose logs

# Common issues:
# - JWT_SECRET not set in .env
# - Port 3001 already in use
# - Permissions on ./data/ volume
```

**`nspace` keeps restarting with profile `payment`:** `NODE_ENV=production` rejects `JWT_SECRET=dev-insecure-change-me` from `server/.env`. Set a real secret (e.g. `openssl rand -base64 32`) in `./.env` and/or `./server/.env`, then `docker compose --profile payment up -d --force-recreate`.

**`payment-intent` keeps restarting:** The sidecar requires `PAYMENT_INTENT_API_SECRET` and `PAYMENT_INTENT_RECIPIENT_ADDRESS` (and usually `NIM_NETWORK`). Put them in the **repository root** `.env` so Compose can substitute them into the service, or define them in `server/.env` (loaded via `env_file`). Check: `docker compose logs payment-intent --tail 30`.

**`payout` keeps restarting:** The sidecar requires `PAYOUT_SERVICE_API_SECRET` and usually `NIM_PAYOUT_PRIVATE_KEY`. Put them in the **repository root** `.env`. Check: `docker compose logs payout --tail 30`. If the log says `Refusing to start`, a data file is damaged: follow "Unreadable data files" in [nim-payout-tracing.md](nim-payout-tracing.md) and do not delete the file.

**Update to latest code:**
```bash
git pull
docker compose build
docker compose up -d
```

**Reset world state:**
```bash
# Stop containers
docker compose down

# Backup (optional)
mv data data.backup

# Start fresh
docker compose up -d
```

### CI/CD Integration

See [docs/deploy-github-docker.md](../docs/deploy-github-docker.md) for GitHub Actions automated deployment setup. It runs [`scripts/deploy-on-host.sh`](../scripts/deploy-on-host.sh) on the host: build and copy `data/` while the stack runs, optional 60 s player countdown, then a short stop to finish the copy and switch version. The backup ends up in **`backups/nspace-data-<timestamp>.tar.gz`** (full `data/` tree).

`docker-compose.yml` reads `NSPACE_IMAGE_TAG` (default `latest`) for the image tags. Only the deploy script sets it, to build `:next` images beside the running ones. Do not put it in `.env`.

## Manual Docker Build (without Compose)

```bash
# Build image
docker build -t nspace:latest .

# Generate JWT secret
JWT_SECRET=$(openssl rand -base64 32)

# Run container
docker run -d \
  --name nspace \
  -p 127.0.0.1:3001:3001 \
  -e NODE_ENV=production \
  -e JWT_SECRET="$JWT_SECRET" \
  -e FAKE_PLAYER_COUNT=2 \
  -v $(pwd)/data:/app/server/data \
  nspace:latest

# View logs
docker logs -f nspace

# Stop
docker stop nspace
docker rm nspace
```

Payment intent image (from repo root):

```bash
docker build -f payment-intent-service/Dockerfile -t nspace-payment-intent:latest .
```

Payout service image (from repo root):

```bash
docker build -f payout-service/Dockerfile -t nspace-payout:latest .
```

## Security Checklist

Before deploying to production:

- [ ] Set a strong random `JWT_SECRET` in `.env`
- [ ] Never set `DEV_AUTH_BYPASS=1` in production
- [ ] Use a reverse proxy with SSL/TLS
- [ ] Restrict admin HTTP endpoints (or disable `VITE_ADMIN_ENABLED`)
- [ ] Keep `.env` file secure (never commit to git)
- [ ] Set up firewall rules
- [ ] Regular backups of `./data/` (included in each GitHub deploy tarball under `backups/`; rotate or copy off-box for long retention)
- [ ] Monitor logs for suspicious activity

---

**Need help?** See [getting-started.md](getting-started.md) or open an issue.
