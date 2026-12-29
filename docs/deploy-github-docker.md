# Deploy with GitHub Actions + Docker on your VPS

Pushing to `main` runs [.github/workflows/deploy-docker.yml](../.github/workflows/deploy-docker.yml): it SSHes into the server, fetches git, takes [`scripts/deploy-on-host.sh`](../scripts/deploy-on-host.sh) from the new commit, starts it **detached** and follows its log.

### Order of operations

The game is offline only during steps 6 to 9.

1. **Lock** (`.deploy/lock`). A second deploy on the host waits up to 30 minutes for the first. Then `git fetch`; the commit to deploy is fixed here.
2. **Checks:** tools, readable `data/`, at least 1.5 GB free memory (with swap), and free disk for a full copy of `data/` plus 5 GB.
3. **Build** from an export of the new commit in `.deploy/build`, one service at a time, tagged `:next`. The images that are running get the tag `:previous`. The checkout and `:latest` do not change.
4. **Copy `data/`** to `.deploy/staging` while the game writes to it. It is paced to about 50 MB/s so the game does not wait for the disk.
5. **Player countdown** (60 s, optional, see below). It starts only after build and copy succeeded.
6. **`docker compose stop`**, so the game server flushes. While the sidecars use their grace period, the copy is brought up to date a second time.
7. **Final sync** with everything stopped, including deletions. The result is checked against `data/` and becomes `backups/nspace-data-<UTC-timestamp>/`.
8. **Switch:** `git reset --hard` to the new commit, `:next` becomes `:latest`, then the payout data migration.
9. **`docker compose up -d --no-build`**, then wait until `/api/health` answers.
10. **Compress** the copy to `backups/nspace-data-<UTC-timestamp>.tar.gz`, remove `:next`, `docker image prune -f`, and check that every container runs steadily.

The final sync copies a file again when its size, mtime, **ctime** or inode differs from the listing taken before the previous copy. Any write changes the ctime, also one that keeps the size and restores the mtime. SQLite files (with `-wal` / `-shm`) are always copied again.

### When a deploy fails

| What fails | What happens |
|---|---|
| Checks, `git fetch`, build, first copy | Nothing was stopped. The game keeps running, checkout and `:latest` are unchanged. |
| Stop or final sync | The old containers are started again. |
| Migration, `up`, or the game does not answer within 3 minutes (or restarts 3 times) | Checkout and images go back to the previous version and the stack starts on the **current** `data/`. |
| Compressing the backup | The new version stays up. The backup stays as an uncompressed folder in `backups/`. |
| A sidecar does not run steadily, the game does | The new version stays up, the run fails with the container name. |
| GitHub run cancelled, SSH connection lost | The deploy finishes on the host. See the newest file in `.deploy/logs/`. |
| Host reboot or `kill -9` while stopped | The stack stays stopped. Deploy again, or run `docker compose up -d --no-build`. |

After a rollback `data/` is **not** restored, because the new version may already have migrated files or sent payouts, and an older payout queue could pay a claim twice. If the previous version cannot read the current data, fix forward or restore by hand from the backup named in the log. Never restore `data/payout-service/` without checking what was sent since.

Manual rollback to the version before the last deploy: `docker compose stop`, `git reset --hard <old commit>`, `docker tag <image>:previous <image>:latest` for each image, then `docker compose up -d --no-build`.

**Stop a running deploy** on the host with `kill -TERM -- -$(cat /opt/nspace/.deploy/pid)`. It undoes what it started, as in the table. **Deploy by hand:** `bash scripts/deploy-on-host.sh` in the checkout; it deploys the newest `origin/main`.

**Runs do not cancel each other** (`cancel-in-progress: false`). GitHub keeps one run waiting behind the running one, and a newer push replaces the waiting run. Every run deploys the newest `main`, so nothing is lost.

World state and logs live on the **host** at `./data` (Compose bind mount); the backup copies that tree from disk, not from inside a container.

The repository is expected at **`/opt/nspace`** on the host. Change `DEPLOY_ROOT` in the workflow if you use a different directory.

## What you need on the server

- Docker Engine + Docker Compose plugin (`docker compose version`).
- Git.
- A directory containing:
  - This repo (full clone).
  - A `.env` file next to `docker-compose.yml` (see [Environment](#environment) below).
  - A persistent data directory: create `data/` so the compose file can mount `./data` → world + event logs.

- Free disk for an uncompressed copy of `data/` plus 5 GB, and about 1.5 GB of free memory (or swap) for building next to the running game.

**Important:** The deploy script `cd`s to `/opt/nspace` and runs `git fetch`. That path must be a **full `git clone`**, not an empty folder. If you only `mkdir` without cloning, you get `fatal: not a git repository`.

```bash
sudo mkdir -p /opt/nspace
sudo chown -R deployer:deployer /opt/nspace
sudo -u deployer bash -c 'cd /opt/nspace && git clone git@github.com:YOUR_ORG/nspace.git .'
sudo -u deployer mkdir -p /opt/nspace/data
```

Replace `YOUR_ORG/nspace` with your repo (same as `github.com/<owner>/<name>`). After the [VPS → GitHub deploy key](#a-vps--github-deploy-key-so-the-server-can-git-pull) is configured, `git clone` must succeed.

## Two different SSH keys (do not mix them up)

| Purpose | Private key lives on | Public key goes on |
|--------|----------------------|---------------------|
| **GitHub Actions → your VPS** | GitHub Secret `DEPLOY_SSH_KEY` | VPS: `~/.ssh/authorized_keys` for the SSH user |
| **VPS → GitHub (`git pull`)** | VPS: e.g. `~/.ssh/nspace_git_ed25519` | GitHub: repo **Deploy keys** (read-only) |

### A) VPS → GitHub: deploy key (so the server can `git pull`)

On the **VPS**, generate a key used only for this repository:

```bash
ssh-keygen -t ed25519 -C "nspace-git-pull" -f ~/.ssh/nspace_git_ed25519 -N ""
chmod 600 ~/.ssh/nspace_git_ed25519
```

Show the **public** key and add it in GitHub:

**Repository → Settings → Deploy keys → Add deploy key**

- Title: e.g. `nspace production pull`
- Key: contents of `~/.ssh/nspace_git_ed25519.pub`
- Leave **Allow write** unchecked (read-only is enough).

Configure SSH to use this key for GitHub:

```bash
nano ~/.ssh/config
```

```sshconfig
Host github.com
  HostName github.com
  User git
  IdentityFile ~/.ssh/nspace_git_ed25519
  IdentitiesOnly yes
```

```bash
chmod 600 ~/.ssh/config
ssh -T git@github.com
# expect: "Hi YOUR_ORG/nspace! You've successfully authenticated..."
```

Clone or set remote with SSH:

```bash
cd /opt/nspace
git clone git@github.com:YOUR_ORG/nspace.git .
```

### B) GitHub Actions → VPS: deploy SSH key

Generate a **separate** key pair on a trusted machine (not the server’s git key):

```bash
ssh-keygen -t ed25519 -C "gha-deploy-nspace" -f ./gha_nspace_deploy_ed25519 -N ""
```

1. **Private key** (`gha_nspace_deploy_ed25519`, full file including `BEGIN/END`): add as repo secret  
   **Settings → Secrets and variables → Actions → New repository secret**

   - Name: `DEPLOY_SSH_KEY`
   - Value: paste entire private key

2. **Public key** (`gha_nspace_deploy_ed25519.pub`): append to the **deployment user** on the VPS:

```bash
# on VPS, as the user that will run docker (e.g. your login or `deploy`)
mkdir -p ~/.ssh
chmod 700 ~/.ssh
echo 'ssh-ed25519 AAAA...your-public-key... gha-deploy-nspace' >> ~/.ssh/authorized_keys
chmod 600 ~/.ssh/authorized_keys
```

That user must be able to run Docker:

```bash
sudo usermod -aG docker "$USER"
# log out and back in
```

3. Add repo **secrets** for the workflow (not “Variables”):

GitHub has two tabs: **Secrets** and **Variables**. This workflow reads **`secrets.DEPLOY_*`**. If you only create **Variables**, `secrets.DEPLOY_HOST` stays empty and the SSH step fails with **`Error: missing server host`**.

Go to **Repository → Settings → Secrets and variables → Actions → Secrets** (tab) → **New repository secret**.

| Secret | Example | Purpose |
|--------|---------|---------|
| `DEPLOY_HOST` | `203.0.113.50` or `vps.example.com` | SSH target |
| `DEPLOY_USER` | `ubuntu` or `deploy` | SSH login |
| `DEPLOY_SSH_KEY` | *(private key PEM)* | Auth from Actions |

**Spelling:** Names must be exactly `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_SSH_KEY` (all caps, underscores as shown).

**Same repository as the workflow:** Secrets are tied to the repo that runs the workflow. If the run is on a **fork** (`youruser/nspace`), you must add secrets on **that fork**, not only on `upstream/nspace`. Organization secrets must explicitly **allow** this repository.

**Variables vs secrets (host/user):** The workflow accepts **`DEPLOY_HOST` / `DEPLOY_USER` as either repository Secrets *or* repository Variables** (`secrets.* || vars.*`). The **private key must stay a Secret** — never put it in Variables.

**Debug log shows `secrets.DEPLOY_HOST => null`:** Those values were not in scope for the job. Common cases: wrong repo/fork, typo in names, or values stored only under **Settings → Environments → *name*** while the workflow job did not set `environment: *matching name*`. This repo’s workflow uses `environment: Production` — put `DEPLOY_HOST`, `DEPLOY_USER`, and `DEPLOY_SSH_KEY` under **Environments → Production** (secrets + variables as appropriate), **or** under **Actions → Secrets / Variables** at the repository level.

**Never store `DEPLOY_SSH_KEY` under Environment *variables*** (they are visible in the UI and in logs more easily). Use **Environment secrets** or **repository Actions secrets** for the private key only.

If the private key has a passphrase, the `appleboy/ssh-action` step can take `passphrase: ${{ secrets.DEPLOY_SSH_PASSPHRASE }}` (add that secret). Prefer **no passphrase** on this deploy key and restrict by `authorized_keys` + firewall.

**SSH not on port 22?** Add `port: YOUR_PORT` under `with:` in the workflow (see [appleboy/ssh-action](https://github.com/appleboy/ssh-action)).

## Environment

On the server, next to `docker-compose.yml`:

```bash
nano /opt/nspace/.env
```

At minimum (adjust for production):

```env
JWT_SECRET=use-a-long-random-secret
NODE_ENV=production
# Optional overrides:
# HOST=0.0.0.0
# PORT=3001
# EVENT_LOG_DIR=/app/server/data/events
# WORLD_STATE_DIR=/app/server/data
# Analytics Service (compose service `analytics` on 127.0.0.1:3092; same secret on analytics-service/.env):
# ANALYTICS_SERVICE_URL=http://analytics:3092
# ANALYTICS_SERVICE_API_SECRET=use-a-long-random-secret
```

Do **not** commit `.env`. The compose file binds `127.0.0.1:3001:3001`; put **Caddy or Nginx** in front for TLS and proxy `/`, `/api`, and **`/ws`** (WebSockets).

### Pre-stop player notice (optional, GitHub deploy)

When **`DEPLOY_RESTART_HOOK_SECRET`** is set in **`/opt/nspace/.env`** (same file Compose uses):

1. Generate a long random string (≥16 characters), e.g. `openssl rand -hex 24`.
2. Add a line: `DEPLOY_RESTART_HOOK_SECRET=<that value>` (no quotes unless your shell requires them for special characters).
3. Ensure the **`nspace`** container receives it: with the default `env_file: ./.env` in [docker-compose.yml](../docker-compose.yml), the key is passed into the Node process automatically after **`docker compose up -d`** (redeploy once after editing `.env`).

On each push to **`main`**, the deploy script **sources** `.env`, then **`curl`**s `http://127.0.0.1:3001/api/hooks/pre-deploy-restart` with **`Authorization: Bearer <DEPLOY_RESTART_HOOK_SECRET>`** and JSON **`{"etaSeconds":60,"message":"…"}`** (without **`curl -f`**). If the response is **HTTP 200**, the script **waits for the countdown** so clients can show the orange HUD banner, and stops the stack at about 58 seconds. (At 60 seconds the server exits by itself and Docker would start the old version again.)

- If the secret is **unset**, the script skips the hook and proceeds immediately (same behavior as before this feature).
- **HTTP 404** — the running container may be an **older image** (route not shipped yet) or the hook is **disabled** (`not_configured` when the process has no secret). 
- For **404 and any other error** (connection refused, **401**, 5xx) the script logs a warning, waits **5 seconds** instead of 60, then continues.

The hook is also documented in [docs/process.md](process.md). Manual test (inspect HTTP code; avoid **`-f`** if the server might return **404**): `curl -sS -o /dev/null -w "%{http_code}\n" -X POST http://127.0.0.1:3001/api/hooks/pre-deploy-restart -H "Authorization: Bearer $DEPLOY_RESTART_HOOK_SECRET" -H "Content-Type: application/json" -d '{"etaSeconds":60}'`.

### Reverse proxy (Caddy)

**Prerequisites:** DNS **A** record for `api.nimiq.space` (or your API hostname) → VPS public IP; firewall allows **80** and **443** (this repo’s UFW example already does). Docker stack is up and `curl -sS http://127.0.0.1:3001/api/health` returns `200`.

1. **Install Caddy** (Debian/Ubuntu — see [Caddy install](https://caddyserver.com/docs/install#debian-ubuntu-raspbian) if your OS differs):

```bash
sudo apt-get update
sudo apt-get install -y debian-keyring debian-archive-keyring apt-transport-https curl
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo apt-get update
sudo apt-get install -y caddy
```

2. **Configure** — example file in the repo: [`deploy/caddy/Caddyfile.example`](../deploy/caddy/Caddyfile.example). Minimal site block:

```caddyfile
api.nimiq.space {
	handle_path /nim-chart-api/* {
		reverse_proxy 127.0.0.1:3080
	}
	reverse_proxy 127.0.0.1:3001
}
```

**nim-chart:** run `docker compose up -d nim-chart` so `:3080` is listening; the block above forwards `https://api.nimiq.space/nim-chart-api/...` to the chart service (path prefix stripped). The Vercel SPA uses [`vercel.json`](../vercel.json) (repo root) or [`client/vercel.json`](../client/vercel.json) (when Vercel Root Directory is `client`) to rewrite `/nim-chart-api/*` to the same URL on `api.nimiq.space`. Set **`VITE_NIM_CHART_API_URL=https://nimiq.space/nim-chart-api`** in the Vercel project (rebuild) and in repo **`.env`** before **`docker compose build`** so the Docker-served client bundle includes it.

Replace `api.nimiq.space` with your API hostname if different. Copy to the system Caddyfile:

```bash
sudo nano /etc/caddy/Caddyfile
# paste the block above (or copy from deploy/caddy/Caddyfile.example), save
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl enable --now caddy
sudo systemctl status caddy
```

3. **Verify** from your laptop (not only on the server):

```bash
curl -sS -w "\nhttp_code=%{http_code}\n" https://api.nimiq.space/api/health
dig +short api.nimiq.space A   # should show the VPS public IP
```

First request may take a few seconds while **Let’s Encrypt** issues the certificate. If issuance fails, check DNS propagation, that **ports 80/443** reach this host, and `journalctl -u caddy -e`.

**Why Caddy:** Automatic HTTPS, no separate Certbot step, and `reverse_proxy` forwards **WebSocket** upgrades for `wss://api.nimiq.space/ws` by default.

**Access logs** are off in this file. The login of a game connection is in the header `Sec-WebSocket-Protocol`: a proxy has to pass it on, and should not write it to a log. [`deploy/caddy/Caddyfile.example`](../deploy/caddy/Caddyfile.example) shows how.

## First deploy (manual)

```bash
cd /opt/nspace
docker compose build
docker compose up -d
curl -sS http://127.0.0.1:3001/api/health
```

After GitHub secrets are set, merging or pushing to `main` will run the workflow and refresh the container.

## Pre-deploy backup (automated)

Each deploy creates **`/opt/nspace/backups/nspace-data-*.tar.gz`**. It holds the state of `data/` with the whole stack stopped (see [Order of operations](#order-of-operations)); only the compression runs later, when the game is back. Files in it belong to the deploy user; the containers run as root and read them either way. The tarball includes the full `data/` tree (world state, `events/`, `data/payout-service/`, optional `data/payment-intent/` if you use that sidecar).

**After** the final sync and `git reset`, the script runs [`scripts/migrate-payout-data-on-host.sh`](../scripts/migrate-payout-data-on-host.sh) to move any legacy `nim-payout-*` files from `data/` into `data/payout-service/` (idempotent; safe on every deploy). If host permissions block `mv` (Docker writes `data/` as root), the wrapper retries the same migration via a one-off `bash:5-alpine` container. See [payout-cutover-runbook.md](payout-cutover-runbook.md).

**`/admin/system`** (system admin wallet) shows state, release, running time, response time and uptime (24 hours, 7 days) of the game, **payment-intent**, **payout**, **analytics** and **nim-chart**, with probe error text and a `docker compose logs …` hint when one is not healthy. Check there after a deploy that every service runs the new release. The **Setup** list names variables and steps that new features still need. Analytics health is `GET /health` only (never overview).

**Disk:** A deploy needs free space for an uncompressed copy of `data/` plus 5 GB, and refuses to start without it. Monitor free space on the VPS; old archives are not pruned automatically. Remove or rotate archives on a schedule that fits your retention policy.

## Troubleshooting

- **`only … MB free, need … MB`** (disk or memory): nothing was stopped. Move old archives out of `backups/`, or free memory / add swap, and run the workflow again.
- **Payout migration `Permission denied` during deploy** (`mv … nim-payout-pending.json …`): legacy payout files or `data/payout-service/` were created by Docker as **root** while the SSH deploy user is not. Update to the latest workflow (uses [`scripts/migrate-payout-data-on-host.sh`](../scripts/migrate-payout-data-on-host.sh) with a Docker root retry). The deploy goes back to the previous version when the migration fails. To run it by hand:
  ```bash
  cd /opt/nspace
  docker compose stop
  bash scripts/migrate-payout-data-on-host.sh /opt/nspace
  docker compose up -d --no-build
  ```
  Or one-shot: `sudo bash scripts/migrate-payout-data-to-sidecar.sh /opt/nspace`
- **`docker: command not found`** (exit 127): Docker is not installed, or the **Compose v2** plugin is missing, or `deployer` was never added to the **`docker`** group (and did not start a new session after `usermod`). On the VPS as `deployer`, run `command -v docker && docker compose version`. Install example for Debian/Ubuntu: `sudo apt-get update && sudo apt-get install -y docker.io docker-compose-v2` then `sudo usermod -aG docker deployer` and **log out and back in** (or reboot) so group membership applies to SSH sessions.
- **Permission denied (publickey)** from Actions: check `DEPLOY_USER`, `DEPLOY_HOST`, and that the matching **public** key is in that user’s `authorized_keys`.
- **`git fetch` fails on server**: test `ssh -T git@github.com` on the VPS; fix deploy key / `~/.ssh/config`.
- **Docker permission denied** (`permission denied while trying to connect to the Docker daemon socket`): user must be in `docker` group and use a **new** login session; or prefix `docker` with `sudo` in the workflow (less ideal).
- **`https://nimiq.space/nim-chart-api/...` returns 404** on Vercel: deploy the [`vercel.json`](../vercel.json) / [`client/vercel.json`](../client/vercel.json) rewrite and reload Caddy with `handle_path /nim-chart-api/*` → `127.0.0.1:3080`. On the VPS run `curl -sS http://127.0.0.1:3080/health` and `curl -sS "https://api.nimiq.space/nim-chart-api/health"` (both should be `200`).
- **`/assets/main-*.js` or `nimiq-*.js` 404** on the SPA host: almost always a Vercel **output directory** mismatch (HTML from a build whose `client/dist` was not published). Set Root Directory to **`client`** *or* use repo-root [`vercel.json`](../vercel.json) with **`outputDirectory`: `client/dist`**, then redeploy. Hard-refresh the site (or disable cache in DevTools) once so the browser does not keep an old `index.html` pointing at removed hashes.
- **`/patchnotes` 404 on Vercel:** the path is handled only in client JS; the static host must rewrite **`/patchnotes`** and **`/patchnotes/`** to **`/index.html`** (see [`vercel.json`](../vercel.json) / [`client/vercel.json`](../client/vercel.json)), then redeploy.
- **`/admin/settings` 404 on Vercel:** the settings page is served by the game server; add the **`/admin/settings`** rewrite to the same `vercel.json` files (proxy to `https://api.nimiq.space/admin/settings`) and redeploy. **`GET/PUT /api/admin/settings`** is already covered by **`/api/:path*`** once you are on the page.
- **`/admin/feedback` 404 on Vercel:** same pattern — add **`/admin/feedback`** → API host in repo-root [`vercel.json`](../vercel.json) and [`client/vercel.json`](../client/vercel.json). Player **`/api/feedback/*`** and admin **`/api/admin/feedback/*`** are already proxied via **`/api/:path*`**.
- **`/advertise/uploads/...` 404 on Vercel:** campaign images are stored as same-origin paths on the SPA host; add **`/advertise/uploads/:path*`** (and **`/advertise`**, **`/advertise/how-it-works`**, **`/admin/campaign`**) rewrites to `https://api.nimiq.space/...` in both `vercel.json` files, then redeploy. Upload API **`POST /api/advertise/campaigns/upload-image`** is already covered by **`/api/:path*`**; only the static file GET needs the extra rewrite.
- **CORS + 502 on `/api/player-profile/username-prompt` (or other `/api/*`) from the SPA:** browsers often report **CORS** when the upstream API returns **502** without `Access-Control-Allow-Origin`. Prefer **same-origin** API calls on `nimiq.space` (leave **`VITE_API_BASE_URL` unset** on Vercel; client [`apiBase.ts`](../client/src/net/apiBase.ts) forces this on the SPA host). Confirm the game server is up: `curl -sS -w "\nhttp_code=%{http_code}\n" https://api.nimiq.space/api/health` and `curl -sS -H "Authorization: Bearer x" https://api.nimiq.space/api/player-profile/username-prompt` (expect **401**, not **502**). Deploy the latest server image if the route is missing (register **`username-prompt`** before **`/api/player-profile/:address`**).
